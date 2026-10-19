from __future__ import annotations

import argparse
import json
import os
import platform
import socket
import threading
import time
import urllib.error
import urllib.request
from collections import Counter, deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import psutil
from watchdog.events import FileSystemEvent, FileSystemEventHandler
from watchdog.observers import Observer


SOURCE = "windows-endpoint-agent"
SOURCE_TYPE = "real"


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def post_json(base_url: str, path: str, payload: dict[str, Any]) -> None:
    data = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        f"{base_url.rstrip('/')}/api{path}",
        data=data,
        headers={"content-type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            response.read()
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        print(f"[warn] failed to post {path}: HTTP {exc.code} {exc.reason}: {body}")
        if path == "/detection/analyze":
            print(f"[debug] detection payload: {json.dumps(payload, default=str)}")
    except urllib.error.URLError as exc:
        print(f"[warn] failed to post {path}: {exc}")


@dataclass
class TelemetryWindow:
    seconds: int
    file_events: deque[tuple[float, str]] = field(default_factory=deque)
    process_created: int = 0
    process_terminated: int = 0
    network_connections: int = 0
    network_indicators: list[dict[str, Any]] = field(default_factory=list)

    def add_file(self, event_type: str) -> None:
        self.file_events.append((time.time(), event_type))
        self.prune()

    def prune(self) -> None:
        cutoff = time.time() - self.seconds
        while self.file_events and self.file_events[0][0] < cutoff:
            self.file_events.popleft()

    def features(self, hostname: str) -> dict[str, Any]:
        self.prune()
        counts = Counter(event_type for _, event_type in self.file_events)
        return {
            "host": hostname,
            "fileCreationRate": round(counts["created"] / self.seconds, 3),
            "fileModificationRate": round(counts["modified"] / self.seconds, 3),
            "fileDeletionRate": round(counts["deleted"] / self.seconds, 3),
            "processCreationCount": self.process_created,
            "processTerminationCount": self.process_terminated,
            "registryOperations": None,
            "networkConnections": self.network_connections,
            "dnsRequests": None,
            "suspiciousApiCalls": None,
            "source": SOURCE,
            "sourceType": SOURCE_TYPE,
            "raw": {
                "windowSeconds": self.seconds,
                "networkIndicators": self.network_indicators[:25],
                "limitations": {
                    "registryOperations": "unknown - registry real-time monitoring not implemented",
                    "dnsRequests": "unknown - DNS telemetry requires packet capture or ETW",
                    "suspiciousApiCalls": "unknown - API call telemetry requires ETW/kernel instrumentation",
                },
            },
        }

    def reset_counters(self) -> None:
        self.process_created = 0
        self.process_terminated = 0


class SentraFileHandler(FileSystemEventHandler):
    def __init__(self, backend: str, window: TelemetryWindow, hostname: str):
        self.backend = backend
        self.window = window
        self.hostname = hostname

    def on_created(self, event: FileSystemEvent) -> None:
        self.record("created", event)

    def on_modified(self, event: FileSystemEvent) -> None:
        self.record("modified", event)

    def on_deleted(self, event: FileSystemEvent) -> None:
        self.record("deleted", event)

    def on_moved(self, event: FileSystemEvent) -> None:
        self.record("renamed", event)

    def record(self, event_type: str, event: FileSystemEvent) -> None:
        if event.is_directory:
            return
        self.window.add_file(event_type)
        post_json(
            self.backend,
            "/monitoring/events",
            {
                "eventType": f"file_{event_type}",
                "severity": "info",
                "host": self.hostname,
                "message": f"File {event_type}: {event.src_path}",
                "source": SOURCE,
                "sourceType": SOURCE_TYPE,
                "metadata": {"path": event.src_path, "timestamp": utc_now()},
            },
        )


def process_loop(backend: str, window: TelemetryWindow, hostname: str, stop: threading.Event, interval: float) -> None:
    previous = snapshot_processes()
    while not stop.wait(interval):
        current = snapshot_processes()
        created = current.keys() - previous.keys()
        terminated = previous.keys() - current.keys()
        window.process_created += len(created)
        window.process_terminated += len(terminated)
        for pid in list(created)[:20]:
            proc = current[pid]
            post_json(backend, "/monitoring/events", {
                "eventType": "process_created",
                "severity": "info",
                "host": hostname,
                "message": f"Process created: {proc.get('name')} (PID {pid})",
                "source": SOURCE,
                "sourceType": SOURCE_TYPE,
                "metadata": proc,
            })
        for pid in list(terminated)[:20]:
            proc = previous[pid]
            post_json(backend, "/monitoring/events", {
                "eventType": "process_terminated",
                "severity": "info",
                "host": hostname,
                "message": f"Process terminated: {proc.get('name')} (PID {pid})",
                "source": SOURCE,
                "sourceType": SOURCE_TYPE,
                "metadata": proc,
            })
        previous = current


def snapshot_processes() -> dict[int, dict[str, Any]]:
    processes: dict[int, dict[str, Any]] = {}
    for proc in psutil.process_iter(["pid", "name", "ppid", "create_time", "cmdline"]):
        try:
            info = proc.info
            processes[int(info["pid"])] = {
                "pid": info["pid"],
                "name": info.get("name"),
                "parentPid": info.get("ppid"),
                "createTime": info.get("create_time"),
                "cmdline": info.get("cmdline") or [],
            }
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    return processes


def network_loop(window: TelemetryWindow, stop: threading.Event, interval: float) -> None:
    while not stop.wait(interval):
        indicators: list[dict[str, Any]] = []
        try:
            for conn in psutil.net_connections(kind="inet"):
                remote = conn.raddr
                if remote:
                    indicators.append({"ip": remote.ip, "port": remote.port, "status": conn.status, "pid": conn.pid})
        except psutil.AccessDenied:
            indicators = []
        window.network_connections = len(indicators)
        window.network_indicators = indicators


def detection_loop(backend: str, window: TelemetryWindow, hostname: str, stop: threading.Event) -> None:
    while not stop.wait(window.seconds):
        features = window.features(hostname)
        post_json(backend, "/detection/analyze", features)
        window.reset_counters()


def host_event(backend: str, hostname: str, watch_paths: list[Path]) -> None:
    post_json(backend, "/monitoring/events", {
        "eventType": "host_information",
        "severity": "info",
        "host": hostname,
        "message": f"Windows endpoint agent started on {hostname}",
        "source": SOURCE,
        "sourceType": SOURCE_TYPE,
        "metadata": {
            "hostname": hostname,
            "os": platform.platform(),
            "python": platform.python_version(),
            "watchPaths": [str(path) for path in watch_paths],
            "timestamp": utc_now(),
        },
    })


def main() -> None:
    parser = argparse.ArgumentParser(description="Sentra safe Windows endpoint telemetry agent")
    parser.add_argument("--backend", default="http://localhost:3000")
    parser.add_argument("--watch", action="append", default=[], help="Safe directory to monitor. Can be used more than once.")
    parser.add_argument("--window", type=int, default=10, help="Feature aggregation window in seconds.")
    parser.add_argument("--process-interval", type=float, default=2.0)
    parser.add_argument("--network-interval", type=float, default=5.0)
    args = parser.parse_args()

    watch_paths = [Path(path).expanduser().resolve() for path in args.watch]
    if not watch_paths:
        watch_paths = [Path.home() / "Documents"]
    watch_paths = [path for path in watch_paths if path.exists() and path.is_dir()]
    if not watch_paths:
        raise SystemExit("No valid watch directories. Pass --watch with a safe existing folder.")

    hostname = socket.gethostname()
    window = TelemetryWindow(seconds=args.window)
    stop = threading.Event()
    observer = Observer()

    host_event(args.backend, hostname, watch_paths)
    for path in watch_paths:
        observer.schedule(SentraFileHandler(args.backend, window, hostname), str(path), recursive=True)
    observer.start()

    threads = [
        threading.Thread(target=process_loop, args=(args.backend, window, hostname, stop, args.process_interval), daemon=True),
        threading.Thread(target=network_loop, args=(window, stop, args.network_interval), daemon=True),
        threading.Thread(target=detection_loop, args=(args.backend, window, hostname, stop), daemon=True),
    ]
    for thread in threads:
        thread.start()

    print(f"Sentra endpoint agent running. Backend={args.backend} watch={', '.join(map(str, watch_paths))}")
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        stop.set()
        observer.stop()
    observer.join()


if __name__ == "__main__":
    if os.name != "nt":
        print("[warn] This agent is intended for Windows telemetry, but will run with available psutil/watchdog signals.")
    main()
