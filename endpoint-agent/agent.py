from __future__ import annotations

import argparse
import json
import os
import platform
import socket
import threading
import time
import uuid
import urllib.error
import urllib.request
from urllib.parse import urlparse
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
AGENT_TOKEN = os.environ.get("SENTRA_AGENT_TOKEN", "")


def endpoint_id() -> str:
    state_dir = Path.home() / ".sentra"
    state_dir.mkdir(parents=True, exist_ok=True)
    identity_path = state_dir / "endpoint-id"
    if identity_path.exists():
        return identity_path.read_text(encoding="utf-8").strip()
    identity = str(uuid.uuid4())
    identity_path.write_text(identity, encoding="utf-8")
    return identity


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def post_json(base_url: str, path: str, payload: dict[str, Any]) -> bool:
    data = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        f"{base_url.rstrip('/')}/api{path}",
        data=data,
        headers={"content-type": "application/json", "x-agent-token": AGENT_TOKEN},
        method="POST",
    )
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=5) as response:
                response.read()
            return True
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="replace")
            print(f"[warn] failed to post {path}: HTTP {exc.code} {exc.reason}: {body}")
            if exc.code < 500 or attempt == 2:
                return False
        except urllib.error.URLError as exc:
            if attempt == 2:
                print(f"[warn] failed to post {path} after retries: {exc}")
                return False
        time.sleep(0.25 * (2 ** attempt))


@dataclass
class TelemetryWindow:
    seconds: int
    file_events: deque[tuple[float, str]] = field(default_factory=deque)
    process_created: int = 0
    process_terminated: int = 0
    network_connections: int = 0
    network_connection_events: int = 0
    network_indicators: list[dict[str, Any]] = field(default_factory=list)
    previous_network_keys: set[tuple[str, int, int | None]] = field(default_factory=set)
    process_cpu_percent: float = 0.0
    process_memory_mb: float = 0.0
    lock: threading.Lock = field(default_factory=threading.Lock, repr=False)

    def add_file(self, event_type: str) -> None:
        with self.lock:
            self.file_events.append((time.time(), event_type))
            self.prune()

    def prune(self) -> None:
        cutoff = time.time() - self.seconds
        while self.file_events and self.file_events[0][0] < cutoff:
            self.file_events.popleft()

    def features(self, hostname: str, device_id: str) -> dict[str, Any]:
        with self.lock:
            self.prune()
            counts = Counter(event_type for _, event_type in self.file_events)
            process_created = self.process_created
            process_terminated = self.process_terminated
            network_connections = self.network_connections
            network_events = self.network_connection_events
            network_indicators = list(self.network_indicators)
            cpu_percent = self.process_cpu_percent
            memory_mb = self.process_memory_mb
        return {
            "host": hostname,
            "endpointId": device_id,
            "featureVersion": "sentra.behavior.v1",
            "windowSeconds": self.seconds,
            "observedAt": utc_now(),
            "fileCreationRate": round(counts["created"] / self.seconds, 3),
            "fileModificationRate": round(counts["modified"] / self.seconds, 3),
            "fileDeletionRate": round(counts["deleted"] / self.seconds, 3),
            "fileRenameRate": round(counts["renamed"] / self.seconds, 3),
            "fileOperationCount": sum(counts.values()),
            "processCreationCount": process_created,
            "processTerminationCount": process_terminated,
            "processCpuPercent": cpu_percent,
            "processMemoryMb": memory_mb,
            "registryOperations": None,
            "networkConnections": network_connections,
            "networkConnectionEvents": network_events,
            "networkConnectionRate": round(network_events / self.seconds, 3),
            "dnsRequests": None,
            "suspiciousApiCalls": None,
            "source": SOURCE,
            "sourceType": SOURCE_TYPE,
            "raw": {
                "networkIndicators": network_indicators[:25],
                "fileOperationCounts": dict(counts),
                "limitations": {
                    "registryOperations": "unknown - registry real-time monitoring not implemented",
                    "dnsRequests": "unknown - DNS telemetry requires packet capture or ETW",
                    "suspiciousApiCalls": "unknown - API call telemetry requires ETW/kernel instrumentation",
                },
            },
        }

    def reset_counters(self) -> None:
        with self.lock:
            self.process_created = 0
            self.process_terminated = 0
            self.network_connection_events = 0


class SentraFileHandler(FileSystemEventHandler):
    def __init__(self, backend: str, window: TelemetryWindow, hostname: str, device_id: str):
        self.backend = backend
        self.window = window
        self.hostname = hostname
        self.device_id = device_id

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
                "endpointId": self.device_id,
                "message": f"File {event_type}: {event.src_path}",
                "source": SOURCE,
                "sourceType": SOURCE_TYPE,
                "metadata": {
                    "path": getattr(event, "dest_path", event.src_path) if event_type == "renamed" else event.src_path,
                    "oldPath": event.src_path if event_type == "renamed" else None,
                    "extensionChanged": Path(event.src_path).suffix.lower() != Path(getattr(event, "dest_path", event.src_path)).suffix.lower()
                    if event_type == "renamed" else False,
                    "timestamp": utc_now(),
                },
            },
        )


def process_loop(backend: str, window: TelemetryWindow, hostname: str, device_id: str, stop: threading.Event, interval: float) -> None:
    previous = snapshot_processes()
    while not stop.wait(interval):
        current = snapshot_processes()
        created = current.keys() - previous.keys()
        terminated = previous.keys() - current.keys()
        with window.lock:
            window.process_created += len(created)
            window.process_terminated += len(terminated)
            window.process_cpu_percent = round(sum(proc.get("cpuPercent", 0) for proc in current.values()), 2)
            window.process_memory_mb = round(sum(proc.get("memoryMb", 0) for proc in current.values()), 2)
        for pid in list(created)[:20]:
            proc = current[pid]
            post_json(backend, "/monitoring/events", {
                "eventType": "process_created",
                "severity": "info",
                "host": hostname,
                "endpointId": device_id,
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
                "endpointId": device_id,
                "message": f"Process terminated: {proc.get('name')} (PID {pid})",
                "source": SOURCE,
                "sourceType": SOURCE_TYPE,
                "metadata": proc,
            })
        previous = current


def snapshot_processes() -> dict[int, dict[str, Any]]:
    processes: dict[int, dict[str, Any]] = {}
    for proc in psutil.process_iter(["pid", "name", "ppid", "create_time"]):
        try:
            info = proc.info
            cpu_percent = proc.cpu_percent(interval=None)
            memory_mb = proc.memory_info().rss / (1024 * 1024)
            processes[int(info["pid"])] = {
                "pid": info["pid"],
                "name": info.get("name"),
                "parentPid": info.get("ppid"),
                "createTime": info.get("create_time"),
                "cpuPercent": round(cpu_percent, 2),
                "memoryMb": round(memory_mb, 2),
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
        with window.lock:
            window.network_connections = len(indicators)
            window.network_indicators = indicators
            current_keys = {(item["ip"], item["port"], item["pid"]) for item in indicators}
            window.network_connection_events += len(current_keys - window.previous_network_keys)
            window.previous_network_keys = current_keys


def detection_loop(backend: str, window: TelemetryWindow, hostname: str, device_id: str, stop: threading.Event) -> None:
    while not stop.wait(window.seconds):
        features = window.features(hostname, device_id)
        if post_json(backend, "/detection/analyze", features):
            window.reset_counters()


def host_event(backend: str, hostname: str, watch_paths: list[Path], device_id: str) -> None:
    post_json(backend, "/monitoring/events", {
        "eventType": "host_information",
        "severity": "info",
        "host": hostname,
        "endpointId": device_id,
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

    if not AGENT_TOKEN:
        raise SystemExit("Set SENTRA_AGENT_TOKEN to the backend AGENT_API_TOKEN before starting the agent.")
    if args.window < 1 or args.process_interval <= 0 or args.network_interval <= 0:
        raise SystemExit("Monitoring intervals must be greater than zero.")
    backend_url = urlparse(args.backend)
    if backend_url.scheme != "https" and backend_url.hostname not in {"localhost", "127.0.0.1", "::1"}:
        raise SystemExit("Use HTTPS for non-local backend URLs so the agent token is not sent in plaintext.")

    watch_paths = [Path(path).expanduser().resolve() for path in args.watch]
    if not watch_paths:
        watch_paths = [Path.home() / "Documents"]
    watch_paths = [path for path in watch_paths if path.exists() and path.is_dir()]
    if not watch_paths:
        raise SystemExit("No valid watch directories. Pass --watch with a safe existing folder.")

    hostname = socket.gethostname()
    device_id = endpoint_id()
    window = TelemetryWindow(seconds=args.window)
    stop = threading.Event()
    observer = Observer()

    host_event(args.backend, hostname, watch_paths, device_id)
    for path in watch_paths:
        observer.schedule(SentraFileHandler(args.backend, window, hostname, device_id), str(path), recursive=True)
    observer.start()

    threads = [
        threading.Thread(target=process_loop, args=(args.backend, window, hostname, device_id, stop, args.process_interval), daemon=True),
        threading.Thread(target=network_loop, args=(window, stop, args.network_interval), daemon=True),
        threading.Thread(target=detection_loop, args=(args.backend, window, hostname, device_id, stop), daemon=True),
        threading.Thread(target=heartbeat_loop, args=(args.backend, hostname, device_id, stop), daemon=True),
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


def heartbeat_loop(backend: str, hostname: str, device_id: str, stop: threading.Event) -> None:
    while not stop.wait(30):
        post_json(backend, "/monitoring/events", {
            "eventType": "endpoint_heartbeat",
            "severity": "info",
            "host": hostname,
            "endpointId": device_id,
            "message": "Endpoint agent heartbeat",
            "source": SOURCE,
            "sourceType": SOURCE_TYPE,
            "metadata": {"timestamp": utc_now()},
        })


if __name__ == "__main__":
    if os.name != "nt":
        print("[warn] This agent is intended for Windows telemetry, but will run with available psutil/watchdog signals.")
    main()
