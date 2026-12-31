from __future__ import annotations

import argparse
import ctypes
import json
import os
import platform
import socket
import subprocess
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

try:
    import winreg
except ImportError:
    winreg = None  # type: ignore[assignment]

try:
    from scapy.all import DNSQR, IP, sniff  # type: ignore[import-untyped]
    SCAPY_AVAILABLE = True
except Exception:
    SCAPY_AVAILABLE = False

SOURCE = "windows-endpoint-agent"
SOURCE_TYPE = "real"
AGENT_TOKEN = os.environ.get("SENTRA_AGENT_TOKEN", "")

REGISTRY_RUN_KEYS = [
    ("HKCU", r"Software\Microsoft\Windows\CurrentVersion\Run"),
    ("HKLM", r"SOFTWARE\Microsoft\Windows\CurrentVersion\Run"),
]

FILE_TYPE_MAP = {
    ".pdf": "PDF Document",
    ".doc": "Word Document",
    ".docx": "Word Document",
    ".xls": "Spreadsheet",
    ".xlsx": "Spreadsheet",
    ".csv": "CSV Data",
    ".ppt": "Presentation",
    ".pptx": "Presentation",
    ".txt": "Text File",
    ".md": "Markdown",
    ".json": "JSON",
    ".py": "Python Script",
    ".ts": "TypeScript",
    ".tsx": "React TSX",
    ".js": "JavaScript",
    ".exe": "Executable",
    ".dll": "DLL Library",
    ".ps1": "PowerShell Script",
    ".bat": "Batch Script",
    ".zip": "Archive",
    ".png": "Image",
    ".jpg": "Image",
    ".jpeg": "Image",
    ".log": "Log File",
}


def classify_file_type(path_str: str) -> tuple[str, str]:
    ext = Path(path_str).suffix.lower()
    return ext or "(none)", FILE_TYPE_MAP.get(ext, f"{ext[1:].upper()} File" if ext else "File")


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


_NO_PROXY_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def post_json(base_url: str, path: str, payload: dict[str, Any]) -> bool:
    data = json.dumps(payload).encode("utf-8")
    parsed = urlparse(base_url)
    is_local = parsed.hostname in {"localhost", "127.0.0.1", "::1"}
    opener = _NO_PROXY_OPENER if is_local else urllib.request.build_opener()
    request = urllib.request.Request(
        f"{base_url.rstrip('/')}/api{path}",
        data=data,
        headers={"content-type": "application/json", "x-agent-token": AGENT_TOKEN},
        method="POST",
    )
    for attempt in range(3):
        try:
            with opener.open(request, timeout=5) as response:
                response.read()
            return True
        except urllib.error.HTTPError as exc:
            try:
                body = exc.read().decode("utf-8", errors="replace")
            except Exception:
                body = ""
            if exc.code != 503:
                print(f"[warn] failed to post {path}: HTTP {exc.code} {exc.reason}: {body[:200]}")
            if exc.code < 500 or attempt == 2:
                return False
        except (urllib.error.URLError, OSError) as exc:
            if attempt == 2:
                print(f"[warn] failed to post {path} after retries: {exc}")
                return False
        time.sleep(0.25 * (2 ** attempt))
    return False


@dataclass
class TelemetryWindow:
    seconds: int
    file_events: deque[tuple[float, str]] = field(default_factory=deque)
    process_created: int = 0
    process_terminated: int = 0
    registry_changes: int = 0
    dns_requests: int = 0
    dns_available: bool = False
    registry_available: bool = False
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
                "processCreationCount": self.process_created,
                "processTerminationCount": self.process_terminated,
                "processCpuPercent": self.process_cpu_percent,
                "processMemoryMb": self.process_memory_mb,
                "registryOperations": self.registry_changes if self.registry_available else None,
                "networkConnections": self.network_connections,
                "networkConnectionEvents": self.network_connection_events,
                "networkConnectionRate": round(self.network_connection_events / self.seconds, 3),
                "dnsRequests": self.dns_requests if self.dns_available else None,
                "suspiciousApiCalls": None,
                "source": SOURCE,
                "sourceType": SOURCE_TYPE,
                "raw": {
                    "networkIndicators": list(self.network_indicators[:25]),
                    "fileOperationCounts": dict(counts),
                    "collectors": {
                        "watchdog": True,
                        "psutil": True,
                        "winreg": self.registry_available,
                        "scapy": self.dns_available,
                    },
                },
            }

    def reset_counters(self) -> None:
        with self.lock:
            self.process_created = 0
            self.process_terminated = 0
            self.registry_changes = 0
            self.dns_requests = 0
            self.network_connection_events = 0


def get_wifi_info() -> dict[str, str] | None:
    if os.name != "nt":
        return None
    try:
        out = subprocess.check_output(
            ["netsh", "wlan", "show", "interfaces"],
            text=True,
            encoding="utf-8",
            errors="ignore",
            timeout=2,
        )
        info: dict[str, str] = {}
        for line in out.splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                info[k.strip().lower()] = v.strip()
        if info.get("state", "").lower() == "connected":
            return {
                "ssid": info.get("ssid", "Wi-Fi"),
                "signal": info.get("signal", ""),
                "radioType": info.get("radio type", ""),
                "bssid": info.get("ap bssid", info.get("bssid", "")),
                "adapter": info.get("name", "Wi-Fi"),
            }
    except Exception:
        pass
    return None


def get_connected_networks() -> list[dict[str, Any]]:
    wifi = get_wifi_info()
    stats = psutil.net_if_stats()
    addrs = psutil.net_if_addrs()
    networks: list[dict[str, Any]] = []
    for name, addr_list in addrs.items():
        st = stats.get(name)
        if not st or not st.isup:
            continue
        low = name.lower()
        if "loopback" in low or low == "lo":
            continue
        ipv4 = next((a.address for a in addr_list if a.family == socket.AF_INET and not a.address.startswith("169.254.")), None)
        if not ipv4:
            continue
        is_wifi = wifi is not None and (wifi.get("adapter", "").lower() == low or "wi-fi" in low or "wlan" in low or "wireless" in low)
        networks.append({
            "adapter": name,
            "ipv4": ipv4,
            "speedMbps": st.speed,
            "type": "Wi-Fi" if is_wifi else "Ethernet / Virtual",
            "ssid": wifi.get("ssid") if is_wifi and wifi else None,
            "signal": wifi.get("signal") if is_wifi and wifi else None,
            "radioType": wifi.get("radioType") if is_wifi and wifi else None,
        })
    return networks


def get_open_windows(pid_names: dict[int, str]) -> list[dict[str, Any]]:
    if os.name != "nt":
        return []
    user32 = ctypes.windll.user32
    fg_hwnd = user32.GetForegroundWindow()
    windows: list[dict[str, Any]] = []

    WNDENUMPROC = ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)

    def enum_cb(hwnd: int, _lparam: int) -> bool:
        if not user32.IsWindowVisible(hwnd):
            return True
        length = user32.GetWindowTextLengthW(hwnd)
        if length <= 0:
            return True
        buf = ctypes.create_unicode_buffer(length + 1)
        user32.GetWindowTextW(hwnd, buf, length + 1)
        title = buf.value.strip()
        if not title or title in {"Program Manager", "Settings", "Windows Input Experience"}:
            return True
        pid = ctypes.c_ulong()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        windows.append({
            "title": title[:160],
            "pid": int(pid.value),
            "processName": pid_names.get(int(pid.value), "unknown"),
            "active": hwnd == fg_hwnd,
        })
        return True

    try:
        user32.EnumWindows(WNDENUMPROC(enum_cb), 0)
    except Exception:
        return []
    # Active window first, deduplicated
    windows.sort(key=lambda w: (not w["active"], w["processName"], w["title"]))
    return windows[:40]


def get_opened_files_sample() -> list[dict[str, Any]]:
    opened: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()
    user_home = str(Path.home()).lower()
    for proc in psutil.process_iter(["pid", "name"]):
        try:
            pname = proc.info.get("name") or "unknown"
            for f in proc.open_files():
                p = f.path
                low = p.lower()
                # Focus on user files / documents / workspace rather than Windows system font/dll noise
                if not (low.startswith(user_home) or "\\desktop\\" in low or "\\documents\\" in low or "\\downloads\\" in low):
                    continue
                if "\\appdata\\local\\temp" in low or "\\cache" in low:
                    continue
                key = (pname, p)
                if key in seen:
                    continue
                seen.add(key)
                ext, ftype = classify_file_type(p)
                opened.append({
                    "pid": proc.info["pid"],
                    "processName": pname,
                    "path": p,
                    "fileName": Path(p).name,
                    "extension": ext,
                    "fileType": ftype,
                })
                if len(opened) >= 40:
                    return opened
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    return opened


def snapshot_processes() -> dict[int, dict[str, Any]]:
    processes: dict[int, dict[str, Any]] = {}
    for proc in psutil.process_iter(["pid", "name", "ppid", "create_time"]):
        try:
            info = proc.info
            cpu_percent = proc.cpu_percent(interval=None)
            memory_mb = proc.memory_info().rss / (1024 * 1024)
            processes[int(info["pid"])] = {
                "pid": info["pid"],
                "name": info.get("name") or "unknown",
                "parentPid": info.get("ppid"),
                "createTime": info.get("create_time"),
                "cpuPercent": round(cpu_percent, 2),
                "memoryMb": round(memory_mb, 2),
            }
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    return processes


def snapshot_loop(backend: str, hostname: str, device_id: str, stop: threading.Event, interval: float = 5.0) -> None:
    while not stop.is_set():
        try:
            procs = snapshot_processes()
            pid_names = {pid: str(p.get("name", "unknown")) for pid, p in procs.items()}
            top_processes = sorted(procs.values(), key=lambda p: (p.get("memoryMb", 0), p.get("cpuPercent", 0)), reverse=True)[:25]
            open_windows = get_open_windows(pid_names)
            networks = get_connected_networks()
            opened_files = get_opened_files_sample()

            # External connections with process names
            connections: list[dict[str, Any]] = []
            try:
                for conn in psutil.net_connections(kind="inet"):
                    if conn.raddr and conn.raddr.ip not in {"127.0.0.1", "::1"}:
                        connections.append({
                            "ip": conn.raddr.ip,
                            "port": conn.raddr.port,
                            "status": conn.status,
                            "pid": conn.pid,
                            "processName": pid_names.get(conn.pid or -1, "system"),
                        })
            except psutil.AccessDenied:
                pass

            post_json(backend, "/monitoring/snapshot", {
                "host": hostname,
                "endpointId": device_id,
                "observedAt": utc_now(),
                "networks": networks,
                "openWindows": open_windows,
                "openedFiles": opened_files,
                "topProcesses": top_processes,
                "externalConnections": connections[:40],
            })
        except Exception as exc:
            print(f"[warn] snapshot_loop error (recovering): {exc}")
        if stop.wait(interval):
            break


def snapshot_registry_run_keys() -> dict[str, str]:
    if winreg is None:
        return {}
    entries: dict[str, str] = {}
    hives = {"HKCU": winreg.HKEY_CURRENT_USER, "HKLM": winreg.HKEY_LOCAL_MACHINE}
    for hive_name, subkey in REGISTRY_RUN_KEYS:
        try:
            with winreg.OpenKey(hives[hive_name], subkey, 0, winreg.KEY_READ) as key:
                idx = 0
                while True:
                    try:
                        name, value, _ = winreg.EnumValue(key, idx)
                        entries[f"{hive_name}\\{subkey}\\{name}"] = str(value)
                        idx += 1
                    except OSError:
                        break
        except OSError:
            continue
    return entries


def registry_loop(backend: str, window: TelemetryWindow, hostname: str, device_id: str, stop: threading.Event, interval: float = 10.0) -> None:
    if winreg is None:
        return
    with window.lock:
        window.registry_available = True
    previous = snapshot_registry_run_keys()
    while not stop.wait(interval):
        current = snapshot_registry_run_keys()
        added = set(current.keys()) - set(previous.keys())
        removed = set(previous.keys()) - set(current.keys())
        changed = {k for k in set(current.keys()) & set(previous.keys()) if current[k] != previous[k]}
        total = len(added) + len(removed) + len(changed)
        if total > 0:
            with window.lock:
                window.registry_changes += total
            for key_path in list(added | changed)[:10]:
                post_json(backend, "/monitoring/events", {
                    "eventType": "registry_modified",
                    "severity": "medium",
                    "host": hostname,
                    "endpointId": device_id,
                    "message": f"Registry Run key change: {key_path}",
                    "source": SOURCE,
                    "sourceType": SOURCE_TYPE,
                    "metadata": {"key": key_path, "value": current.get(key_path), "change": "added" if key_path in added else "modified"},
                })
        previous = current


def scapy_dns_loop(backend: str, window: TelemetryWindow, hostname: str, device_id: str, stop: threading.Event) -> None:
    if not SCAPY_AVAILABLE:
        return

    def handle_packet(pkt: Any) -> None:
        if pkt.haslayer(DNSQR):
            qname = pkt[DNSQR].qname.decode("utf-8", errors="ignore").rstrip(".")
            with window.lock:
                window.dns_requests += 1
            post_json(backend, "/monitoring/events", {
                "eventType": "dns_query",
                "severity": "info",
                "host": hostname,
                "endpointId": device_id,
                "message": f"DNS query (Scapy): {qname}",
                "source": SOURCE,
                "sourceType": SOURCE_TYPE,
                "metadata": {
                    "domain": qname,
                    "src": pkt[IP].src if pkt.haslayer(IP) else None,
                    "dst": pkt[IP].dst if pkt.haslayer(IP) else None,
                    "collector": "scapy",
                },
            })

    try:
        with window.lock:
            window.dns_available = True
        sniff(filter="udp port 53", prn=handle_packet, store=False, stop_filter=lambda _: stop.is_set())
    except Exception as exc:
        with window.lock:
            window.dns_available = False
        print(f"[info] Scapy live packet capture unavailable (requires Npcap/Admin on Windows): {exc}")


def _safe_file_entropy(path_str: str, max_bytes: int = 8192) -> float | None:
    try:
        p = Path(path_str)
        if not p.is_file():
            return None
        with p.open("rb") as fh:
            data = fh.read(max_bytes)
        if not data:
            return 0.0
        import math
        counts = Counter(data)
        total = len(data)
        return round(-sum((c / total) * math.log2(c / total) for c in counts.values()), 4)
    except OSError:
        return None


SUSPICIOUS_EXTENSIONS = {
    ".locked", ".encrypted", ".enc", ".crypt", ".crypto", ".crypted", ".lockbit",
    ".ryuk", ".conti", ".wannacry", ".wncry", ".sentra_locked", ".pay", ".ransom",
}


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
        try:
            target_path = getattr(event, "dest_path", event.src_path) if event_type == "renamed" else event.src_path
            ext, ftype = classify_file_type(target_path)
            ext_changed = (
                Path(event.src_path).suffix.lower() != Path(target_path).suffix.lower()
                if event_type == "renamed"
                else False
            )
            suspicious_ext = ext.lower() in SUSPICIOUS_EXTENSIONS
            entropy = _safe_file_entropy(target_path) if event_type in {"created", "modified"} else None
            severity = "high" if (suspicious_ext or (entropy is not None and entropy >= 7.5)) else "medium" if ext_changed else "info"
            self.window.add_file(event_type)
            post_json(self.backend, "/monitoring/events", {
                "eventType": f"file_{event_type}",
                "severity": severity,
                "host": self.hostname,
                "endpointId": self.device_id,
                "message": f"File {event_type} [{ftype}]: {target_path}",
                "source": SOURCE,
                "sourceType": SOURCE_TYPE,
                "metadata": {
                    "path": target_path,
                    "fileName": Path(target_path).name,
                    "extension": ext,
                    "fileType": ftype,
                    "entropy": entropy,
                    "suspiciousExtension": suspicious_ext,
                    "oldPath": event.src_path if event_type == "renamed" else None,
                    "extensionChanged": ext_changed,
                    "timestamp": utc_now(),
                },
            })
        except Exception as exc:
            print(f"[warn] file handler error (recovering): {exc}")


def process_loop(backend: str, window: TelemetryWindow, hostname: str, device_id: str, stop: threading.Event, interval: float) -> None:
    previous = snapshot_processes()
    while not stop.wait(interval):
        try:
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
        except Exception as exc:
            print(f"[warn] process_loop error (recovering): {exc}")


def network_loop(backend: str, window: TelemetryWindow, hostname: str, device_id: str, stop: threading.Event, interval: float) -> None:
    suspicious_ports = {4444, 5555, 6667, 8443, 9001, 1337, 31337}
    while not stop.wait(interval):
        try:
            indicators: list[dict[str, Any]] = []
            pid_names = {p["pid"]: p["name"] for p in snapshot_processes().values()}
            try:
                for conn in psutil.net_connections(kind="inet"):
                    remote = conn.raddr
                    if remote and remote.ip not in {"127.0.0.1", "::1"}:
                        indicators.append({
                            "ip": remote.ip,
                            "port": remote.port,
                            "status": conn.status,
                            "pid": conn.pid,
                            "processName": pid_names.get(conn.pid or -1, "system"),
                        })
            except psutil.AccessDenied:
                indicators = []
            with window.lock:
                window.network_connections = len(indicators)
                window.network_indicators = indicators
                current_keys = {(item["ip"], item["port"], item["pid"]) for item in indicators}
                new_keys = current_keys - window.previous_network_keys
                window.network_connection_events += len(new_keys)
                window.previous_network_keys = current_keys
            for ip, port, pid in list(new_keys)[:10]:
                pname = pid_names.get(pid or -1, "system")
                severity = "medium" if port in suspicious_ports else "info"
                post_json(backend, "/monitoring/events", {
                    "eventType": "network_connection",
                    "severity": severity,
                    "host": hostname,
                    "endpointId": device_id,
                    "message": f"External connection: {pname} -> {ip}:{port}",
                    "source": SOURCE,
                    "sourceType": SOURCE_TYPE,
                    "metadata": {
                        "ip": ip,
                        "port": port,
                        "pid": pid,
                        "processName": pname,
                        "suspiciousPort": port in suspicious_ports,
                        "collector": "psutil",
                    },
                })
        except Exception as exc:
            print(f"[warn] network_loop error (recovering): {exc}")


def detection_loop(backend: str, window: TelemetryWindow, hostname: str, device_id: str, stop: threading.Event) -> None:
    while not stop.wait(window.seconds):
        try:
            features = window.features(hostname, device_id)
            if post_json(backend, "/detection/analyze", features):
                window.reset_counters()
        except Exception as exc:
            print(f"[warn] detection_loop error (recovering): {exc}")


def host_event(backend: str, hostname: str, watch_paths: list[Path], device_id: str) -> None:
    networks = get_connected_networks()
    net_summary = ", ".join(
        f"{n['ssid']} ({n['ipv4']})" if n.get("ssid") else f"{n['adapter']} ({n['ipv4']})"
        for n in networks
    ) or "no active adapter"
    post_json(backend, "/monitoring/events", {
        "eventType": "host_information",
        "severity": "info",
        "host": hostname,
        "endpointId": device_id,
        "message": f"Agent started on {hostname} | Network: {net_summary}",
        "source": SOURCE,
        "sourceType": SOURCE_TYPE,
        "metadata": {
            "hostname": hostname,
            "os": platform.platform(),
            "python": platform.python_version(),
            "watchPaths": [str(path) for path in watch_paths],
            "networks": networks,
            "timestamp": utc_now(),
        },
    })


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


def main() -> None:
    parser = argparse.ArgumentParser(description="Sentra Windows endpoint agent (psutil, Watchdog, winreg, Scapy)")
    parser.add_argument("--backend", default="http://localhost:3000")
    parser.add_argument("--watch", action="append", default=[])
    parser.add_argument("--window", type=int, default=10)
    parser.add_argument("--process-interval", type=float, default=2.0)
    parser.add_argument("--network-interval", type=float, default=5.0)
    parser.add_argument("--enable-scapy", action="store_true", help="Enable Scapy DNS sniffing (requires Npcap/Admin)")
    args = parser.parse_args()

    if not AGENT_TOKEN:
        raise SystemExit("Set SENTRA_AGENT_TOKEN to the backend AGENT_API_TOKEN before starting the agent.")
    backend_url = urlparse(args.backend)
    if backend_url.scheme != "https" and backend_url.hostname not in {"localhost", "127.0.0.1", "::1"}:
        raise SystemExit("Use HTTPS for non-local backend URLs.")

    watch_paths = [Path(path).expanduser().resolve() for path in args.watch] or [Path.home() / "Documents"]
    watch_paths = [path for path in watch_paths if path.exists() and path.is_dir()]
    if not watch_paths:
        raise SystemExit("No valid watch directories.")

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
        threading.Thread(target=snapshot_loop, args=(args.backend, hostname, device_id, stop, 5.0), daemon=True),
        threading.Thread(target=process_loop, args=(args.backend, window, hostname, device_id, stop, args.process_interval), daemon=True),
        threading.Thread(target=network_loop, args=(args.backend, window, hostname, device_id, stop, args.network_interval), daemon=True),
        threading.Thread(target=registry_loop, args=(args.backend, window, hostname, device_id, stop), daemon=True),
        threading.Thread(target=detection_loop, args=(args.backend, window, hostname, device_id, stop), daemon=True),
        threading.Thread(target=heartbeat_loop, args=(args.backend, hostname, device_id, stop), daemon=True),
    ]
    if args.enable_scapy:
        threads.append(threading.Thread(target=scapy_dns_loop, args=(args.backend, window, hostname, device_id, stop), daemon=True))
    for thread in threads:
        thread.start()

    print(f"Sentra agent running (psutil + watchdog + winreg={winreg is not None} + open-windows + wifi). Backend={args.backend}")
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        stop.set()
        observer.stop()
    observer.join()


if __name__ == "__main__":
    main()
