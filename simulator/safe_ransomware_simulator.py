"""
SentraSafeSimulator — Safe Ransomware-Behaviour Simulator for Sentra AI
------------------------------------------------------------------------
Strictly harmless, college-project demonstration utility for Windows 10/11.

Safety guarantees:
  * All file operations are confined strictly to ./Sentra_Test_Sandbox
  * Zero real encryption, zero file destruction, zero persistence, zero stealth
  * Zero external network calls (uses RFC 5737 test-net IP indicators only)
  * Zero termination or modification of real host processes or personal files
  * Real Watchdog monitoring + psutil metadata + deduplicated backend sync
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import queue
import random
import shutil
import socket
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import psutil
from watchdog.events import FileSystemEvent, FileSystemEventHandler
from watchdog.observers import Observer

APP_NAME = "SentraSafeSimulator"
SOURCE_ID = "sentra-safe-simulator"
SOURCE_TYPE = "simulation"
SIMULATED_IPS = [
    ("198.51.100.44", 4444, "relay-sim.example.test"),
    ("203.0.113.77", 8443, "c2-sim.example.test"),
    ("198.51.100.128", 443, "staging-sim.example.test"),
]
SAMPLE_EXTENSIONS = [".txt", ".docx", ".pdf", ".jpg"]
LOCKED_TEST_EXT = ".locked_test"


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def base_dir() -> Path:
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent


def load_env_token_fallback() -> str:
    token = os.environ.get("SENTRA_AGENT_TOKEN", "").strip()
    if token:
        return token
    candidates = [
        base_dir() / ".env",
        base_dir().parent / "backend" / ".env",
        Path.cwd() / "backend" / ".env",
    ]
    for path in candidates:
        if path.is_file():
            try:
                for line in path.read_text(encoding="utf-8", errors="ignore").splitlines():
                    if line.startswith("AGENT_API_TOKEN="):
                        val = line.split("=", 1)[1].strip()
                        if val:
                            return val
            except OSError:
                continue
    return ""


def safe_resolve(sandbox: Path, rel_name: str) -> Path:
    root = sandbox.resolve()
    target = (root / rel_name).resolve()
    if not target.is_relative_to(root):
        raise ValueError(f"Refused path outside Sentra_Test_Sandbox: {rel_name}")
    return target


def pseudo_high_entropy_bytes(seed_text: str, size: int = 2048) -> bytes:
    """Deterministic harmless byte buffer simulating encryption-like entropy."""
    buf = bytearray()
    i = 0
    while len(buf) < size:
        buf.extend(hashlib.sha256(f"{seed_text}:{i}".encode("utf-8")).digest())
        i += 1
    return bytes(buf[:size])


def current_process_meta() -> dict[str, Any]:
    proc = psutil.Process(os.getpid())
    try:
        cpu = proc.cpu_percent(interval=None)
        mem_mb = round(proc.memory_info().rss / (1024 * 1024), 2)
        status = proc.status()
        ctime = proc.create_time()
    except psutil.Error:
        cpu, mem_mb, status, ctime = 0.0, 0.0, "running", time.time()
    return {
        "pid": proc.pid,
        "processName": proc.name(),
        "cpuPercent": round(cpu, 2),
        "memoryMb": mem_mb,
        "status": status,
        "createTime": ctime,
        "isSimulatorProcess": True,
    }


class BackendClient:
    """Posts deduplicated events to the real Sentra AI NestJS backend."""

    def __init__(self, backend_url: str, agent_token: str) -> None:
        self.backend_url = backend_url.rstrip("/")
        self.agent_token = agent_token.strip()
        self.seen_event_ids: set[str] = set()
        self._lock = threading.Lock()
        self._no_proxy = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def _opener(self) -> urllib.request.OpenerDirector:
        host = urlparse(self.backend_url).hostname
        if host in {"127.0.0.1", "localhost", "::1"}:
            return self._no_proxy
        return urllib.request.build_opener()

    def check_health(self) -> tuple[str, str]:
        try:
            with self._opener().open(f"{self.backend_url}/api/health", timeout=3) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8", errors="replace"))
                    if data.get("mongodb") == "connected":
                        return "Connected", f"API OK | MongoDB: {data.get('mongodb')} | AI: {data.get('aiEngine')}"
                    return "Error", f"Backend reachable, MongoDB: {data.get('mongodb')}"
                return "Error", f"HTTP {resp.status}"
        except Exception as exc:
            return "Disconnected", str(exc)

    def post_json(self, path: str, payload: dict[str, Any], event_id: str | None = None) -> tuple[bool, int, str]:
        if event_id:
            with self._lock:
                if event_id in self.seen_event_ids:
                    return True, 200, "duplicate_skipped"
                self.seen_event_ids.add(event_id)

        headers = {"content-type": "application/json"}
        if self.agent_token:
            headers["x-agent-token"] = self.agent_token
        req = urllib.request.Request(
            f"{self.backend_url}/api{path}",
            data=json.dumps(payload).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        for attempt in range(3):
            try:
                with self._opener().open(req, timeout=6) as resp:
                    body = resp.read().decode("utf-8", errors="replace")
                    return True, resp.status, body
            except urllib.error.HTTPError as exc:
                try:
                    body = exc.read().decode("utf-8", errors="replace")
                except Exception:
                    body = ""
                if exc.code < 500 or attempt == 2:
                    return False, exc.code, body[:300]
            except (urllib.error.URLError, OSError) as exc:
                if attempt == 2:
                    return False, 0, str(exc)
            time.sleep(0.25 * (2 ** attempt))
        return False, 0, "retry_exhausted"


class SandboxWatchdogHandler(FileSystemEventHandler):
    """Real Watchdog file monitor restricted to Sentra_Test_Sandbox."""

    def __init__(self, engine: "SimulatorEngine") -> None:
        self.engine = engine

    def on_created(self, event: FileSystemEvent) -> None:
        if not event.is_directory:
            self.engine.on_watchdog_event("created", event.src_path, None)

    def on_modified(self, event: FileSystemEvent) -> None:
        if not event.is_directory:
            self.engine.on_watchdog_event("modified", event.src_path, None)

    def on_deleted(self, event: FileSystemEvent) -> None:
        if not event.is_directory:
            self.engine.on_watchdog_event("deleted", event.src_path, None)

    def on_moved(self, event: FileSystemEvent) -> None:
        if not event.is_directory:
            self.engine.on_watchdog_event("renamed", getattr(event, "dest_path", event.src_path), event.src_path)


class SimulatorEngine:
    def __init__(
        self,
        backend_url: str = "http://127.0.0.1:3000",
        agent_token: str | None = None,
        sandbox_dir: Path | None = None,
        log_cb: Any = None,
    ) -> None:
        self.hostname = socket.gethostname()
        self.sandbox_dir = (sandbox_dir or (base_dir() / "Sentra_Test_Sandbox")).resolve()
        self.sandbox_dir.mkdir(parents=True, exist_ok=True)
        self.client = BackendClient(backend_url, agent_token if agent_token is not None else load_env_token_fallback())
        self.log_cb = log_cb or (lambda msg: print(msg))

        self.running = False
        self.stop_event = threading.Event()
        self.observer: Observer | None = None
        self.worker_thread: threading.Thread | None = None

        self.connection_status = "Disconnected"
        self.events_generated = 0
        self.files_created = 0
        self.mod_count = 0
        self.rename_count = 0
        self.delete_count = 0
        self.ext_change_count = 0
        self.net_indicator_count = 0
        self.watchdog_counts: Counter[str] = Counter()
        self._lock = threading.Lock()
        self.log_lines: list[str] = []

    def log(self, message: str) -> None:
        line = f"[{datetime.now().strftime('%H:%M:%S')}] {message}"
        with self._lock:
            self.log_lines.append(line)
            if len(self.log_lines) > 400:
                self.log_lines = self.log_lines[-400:]
        try:
            self.log_cb(line)
        except Exception:
            pass

    def refresh_connection(self) -> tuple[str, str]:
        self.connection_status = "Connecting"
        status, detail = self.client.check_health()
        self.connection_status = status
        self.log(f"Connection: {status} ({detail})")
        return status, detail

    def start_watchdog(self) -> None:
        if self.observer is not None:
            return
        self.sandbox_dir.mkdir(parents=True, exist_ok=True)
        self.observer = Observer()
        self.observer.schedule(SandboxWatchdogHandler(self), str(self.sandbox_dir), recursive=True)
        self.observer.start()
        self.log(f"Watchdog monitoring active on: {self.sandbox_dir}")

    def stop_watchdog(self) -> None:
        if self.observer is not None:
            try:
                self.observer.stop()
                self.observer.join(timeout=3)
            except Exception:
                pass
            self.observer = None

    def _emit_event(
        self,
        event_type: str,
        severity: str,
        message: str,
        file_name: str | None = None,
        extra: dict[str, Any] | None = None,
    ) -> bool:
        event_id = f"SIM-{uuid.uuid4().hex[:8].upper()}"
        proc_meta = current_process_meta()
        payload = {
            "eventId": event_id,
            "eventType": event_type,
            "endpointId": SOURCE_ID,
            "severity": severity,
            "host": self.hostname,
            "message": f"[SentraSafeSimulator] {message}",
            "source": SOURCE_ID,
            "sourceType": SOURCE_TYPE,
            "metadata": {
                "eventId": event_id,
                "timestamp": utc_now(),
                "simulator": APP_NAME,
                "sandboxDirectory": str(self.sandbox_dir),
                "testFileName": file_name,
                "activityFrequency": round(self.events_generated / max(1.0, time.time() % 10 + 1), 2),
                "fileModificationCount": self.mod_count,
                "extensionChangeCount": self.ext_change_count,
                "process": proc_meta,
                "isSynthetic": True,
                **(extra or {}),
            },
        }
        ok, code, body = self.client.post_json("/monitoring/events", payload, event_id=event_id)
        with self._lock:
            self.events_generated += 1
        if ok:
            self.connection_status = "Connected"
        elif code == 401:
            self.connection_status = "Error"
            self.log("Auth error (401): Set SENTRA_AGENT_TOKEN to match backend AGENT_API_TOKEN.")
        elif code == 0:
            self.connection_status = "Disconnected"
        else:
            self.connection_status = "Error"
            self.log(f"Backend error HTTP {code}: {body[:120]}")
        return ok

    def on_watchdog_event(self, kind: str, target_path: str, old_path: str | None) -> None:
        with self._lock:
            self.watchdog_counts[kind] += 1
        fname = Path(target_path).name
        ext_changed = bool(old_path and Path(old_path).suffix.lower() != Path(target_path).suffix.lower())
        suspicious_ext = target_path.lower().endswith(LOCKED_TEST_EXT)
        sev = "high" if suspicious_ext else "medium" if ext_changed else "info"
        label = "simulated_suspicious_file" if (suspicious_ext or ext_changed) else "normal_file_activity"
        msg = f"Watchdog detected {kind}: {fname}" + (f" (from {Path(old_path).name})" if old_path else "")
        self._emit_event(
            f"file_{kind}",
            sev,
            msg,
            file_name=fname,
            extra={
                "classification": label,
                "oldPath": old_path,
                "extensionChanged": ext_changed,
                "collector": "watchdog",
            },
        )

    def generate_test_files(self, count: int = 8) -> int:
        self.sandbox_dir.mkdir(parents=True, exist_ok=True)
        created = 0
        for i in range(max(1, min(count, 40))):
            ext = SAMPLE_EXTENSIONS[i % len(SAMPLE_EXTENSIONS)]
            rel = f"sample_{i + 1:02d}{ext}"
            target = safe_resolve(self.sandbox_dir, rel)
            size_kb = random.randint(2, 32)
            header = (
                f"SentraSafeSimulator Synthetic Test File #{i + 1}\n"
                f"Extension label: {ext} (plain harmless text content)\n"
                f"Created: {utc_now()}\n"
            )
            content = (header * ((size_kb * 1024) // max(1, len(header)) + 1))[: size_kb * 1024]
            target.write_text(content, encoding="utf-8")
            created += 1
            with self._lock:
                self.files_created += 1
        self.log(f"Generated {created} harmless synthetic test files in {self.sandbox_dir}")
        return created

    def generate_test_activity(self, trigger_detection: bool = True) -> dict[str, Any]:
        """Executes one complete safe ransomware-like behavioral burst inside Sentra_Test_Sandbox."""
        self.start_watchdog()
        files = [
            p for p in self.sandbox_dir.iterdir()
            if p.is_file() and not p.name.startswith("READ_ME_SAFE_SIM")
        ]
        if len(files) < 4:
            self.generate_test_files(6)
            files = [p for p in self.sandbox_dir.iterdir() if p.is_file() and not p.name.startswith("READ_ME_SAFE_SIM")]

        t0 = time.perf_counter()
        burst_mods = 0
        burst_renames = 0
        burst_ext_changes = 0
        burst_net = 0

        # 1. Rapid file modifications + repeated renames + test extension changes (safe synthetic bytes)
        for p in files[:10]:
            if self.stop_event.is_set() and self.running:
                break
            blob = pseudo_high_entropy_bytes(f"{p.name}:{time.time_ns()}", size=4096)
            p.write_bytes(blob)
            burst_mods += 1
            with self._lock:
                self.mod_count += 1
            time.sleep(0.05)

            if not p.name.endswith(LOCKED_TEST_EXT):
                new_path = safe_resolve(self.sandbox_dir, f"{p.name}{LOCKED_TEST_EXT}")
                if new_path.exists():
                    new_path.unlink()
                p.rename(new_path)
                burst_renames += 1
                burst_ext_changes += 1
                with self._lock:
                    self.rename_count += 1
                    self.ext_change_count += 1
                time.sleep(0.04)

        # 2. Harmless ransom-note-style text file inside sandbox only
        note_path = safe_resolve(self.sandbox_dir, "READ_ME_SAFE_SIM_TEST_NOTE.txt")
        note_path.write_text(
            "SENTRA AI SAFE SIMULATION NOTE\n"
            "This harmless file was created inside Sentra_Test_Sandbox for academic testing.\n"
            "No real files were encrypted or harmed.\n",
            encoding="utf-8",
        )
        self._emit_event("ransom_note_sim", "critical", "Harmless ransom-note-style file dropped inside sandbox", file_name=note_path.name)

        # 3. Synthetic suspicious process indicator (no real process altered)
        proc_meta = current_process_meta()
        self._emit_event(
            "process_indicator_sim",
            "high",
            f"Synthetic suspicious process indicator attached to {proc_meta['processName']} (PID {proc_meta['pid']})",
            extra={"syntheticIndicator": True, "indicatorType": "rapid_file_burst"},
        )

        # 4. Synthetic local network indicators (RFC 5737 test-net IPs; zero external traffic)
        for ip, port, domain in SIMULATED_IPS:
            burst_net += 1
            with self._lock:
                self.net_indicator_count += 1
            self._emit_event(
                "network_indicator_sim",
                "high",
                f"Synthetic outbound C2 indicator (no traffic sent): {domain} ({ip}:{port})",
                extra={"syntheticNetworkIndicator": {"ip": ip, "port": port, "domain": domain, "externalContact": False}},
            )

        elapsed = max(1.0, time.perf_counter() - t0)

        # 5. Send real extracted window features to NestJS -> Python AI Detection Engine
        features_payload = {
            "host": self.hostname,
            "endpointId": SOURCE_ID,
            "featureVersion": "sentra.behavior.v1",
            "windowSeconds": round(elapsed, 2),
            "observedAt": utc_now(),
            "processName": current_process_meta()["processName"],
            "fileCreationRate": round(1.0 / elapsed, 3),
            "fileModificationRate": round(burst_mods / elapsed, 3),
            "fileDeletionRate": 0.0,
            "fileRenameRate": round(burst_renames / elapsed, 3),
            "fileOperationCount": burst_mods + burst_renames + 1,
            "processCreationCount": 3,
            "processTerminationCount": 0,
            "processCpuPercent": current_process_meta()["cpuPercent"],
            "processMemoryMb": current_process_meta()["memoryMb"],
            "networkConnections": len(SIMULATED_IPS),
            "networkConnectionEvents": burst_net,
            "networkConnectionRate": round(burst_net / elapsed, 3),
            "registryOperations": 1,
            "dnsRequests": burst_net,
            "suspiciousApiCalls": 8,
            "source": SOURCE_ID,
            "sourceType": SOURCE_TYPE,
            "raw": {
                "simulator": APP_NAME,
                "sandboxDirectory": str(self.sandbox_dir),
                "extensionChangeCount": burst_ext_changes,
                "networkIndicators": [{"ip": ip, "port": port, "domain": domain} for ip, port, domain in SIMULATED_IPS],
            },
        }

        detection_result: dict[str, Any] | None = None
        if trigger_detection:
            ok, code, body = self.client.post_json("/detection/analyze", features_payload)
            if ok:
                try:
                    detection_result = json.loads(body)
                except Exception:
                    detection_result = None
                risk = detection_result.get("riskLevel") if detection_result else "Analyzed"
                score = detection_result.get("modelScore") if detection_result else None
                self.log(f"AI Detection Result: {risk} (score={score}) — sent to Sentra AI")
            else:
                self.log(f"Detection submission returned HTTP {code}: {body[:120]}")

        self.log(f"Burst complete: {burst_mods} mods, {burst_renames} renames, {burst_net} synthetic network indicators.")
        return {
            "modified": burst_mods,
            "renamed": burst_renames,
            "extensionChanges": burst_ext_changes,
            "networkIndicators": burst_net,
            "durationSec": round(elapsed, 2),
            "detection": detection_result,
        }

    def start_simulation_loop(self, interval_sec: float = 5.0) -> None:
        if self.running:
            return
        self.running = True
        self.stop_event.clear()
        self.refresh_connection()
        self.start_watchdog()
        self.log("Simulation STARTED (safe sandbox mode).")

        def _loop() -> None:
            while not self.stop_event.is_set():
                try:
                    self.generate_test_activity(trigger_detection=True)
                except Exception as exc:
                    self.log(f"Simulation error: {exc}")
                if self.stop_event.wait(interval_sec):
                    break
            self.running = False
            self.log("Simulation STOPPED.")

        self.worker_thread = threading.Thread(target=_loop, daemon=True)
        self.worker_thread.start()

    def stop_simulation_loop(self) -> None:
        self.stop_event.set()
        self.running = False
        self.log("Stopping simulation...")

    def clear_sandbox(self) -> None:
        if self.sandbox_dir.exists():
            for child in self.sandbox_dir.iterdir():
                try:
                    if child.is_dir():
                        shutil.rmtree(child, ignore_errors=True)
                    else:
                        child.unlink()
                except OSError:
                    pass
        self.sandbox_dir.mkdir(parents=True, exist_ok=True)
        self.log("Cleared Sentra_Test_Sandbox directory.")


def launch_gui(backend_url: str) -> None:
    import tkinter as tk
    from tkinter import scrolledtext, ttk

    root = tk.Tk()
    root.title("SentraSafeSimulator — Safe Ransomware-Behaviour Simulator")
    root.geometry("820x620")
    root.minsize(720, 520)

    log_q: queue.Queue[str] = queue.Queue()
    engine = SimulatorEngine(backend_url=backend_url, log_cb=log_q.put)

    # Header
    hdr = ttk.Frame(root, padding=12)
    hdr.pack(fill="x")
    ttk.Label(hdr, text="SentraSafeSimulator", font=("Segoe UI", 16, "bold")).pack(anchor="w")
    ttk.Label(
        hdr,
        text="Safe academic ransomware-behaviour simulator (confined to Sentra_Test_Sandbox — zero real encryption or external traffic)",
        font=("Segoe UI", 9),
    ).pack(anchor="w")

    # Connection bar
    conn_frame = ttk.LabelFrame(root, text="Sentra AI Backend Connection", padding=8)
    conn_frame.pack(fill="x", padx=12, pady=4)
    url_var = tk.StringVar(value=backend_url)
    ttk.Label(conn_frame, text="Backend URL:").pack(side="left", padx=(0, 6))
    ttk.Entry(conn_frame, textvariable=url_var, width=36).pack(side="left", padx=(0, 8))
    conn_status_var = tk.StringVar(value="Disconnected")
    conn_lbl = ttk.Label(conn_frame, textvariable=conn_status_var, font=("Segoe UI", 9, "bold"))
    conn_lbl.pack(side="right", padx=6)

    def do_check_conn() -> None:
        engine.client.backend_url = url_var.get().strip().rstrip("/")
        conn_status_var.set("Connecting...")
        def _bg() -> None:
            st, _ = engine.refresh_connection()
            conn_status_var.set(st)
        threading.Thread(target=_bg, daemon=True).start()

    ttk.Button(conn_frame, text="Test Connection", command=do_check_conn).pack(side="left")

    # Status cards
    stats = ttk.LabelFrame(root, text="Live Simulation Status", padding=8)
    stats.pack(fill="x", padx=12, pady=4)
    sim_status_var = tk.StringVar(value="Idle")
    events_var = tk.StringVar(value="0")
    files_var = tk.StringVar(value="0")
    sandbox_var = tk.StringVar(value=str(engine.sandbox_dir))
    for col, (label, var) in enumerate([
        ("Simulation Status", sim_status_var),
        ("Events Generated", events_var),
        ("Files Created", files_var),
    ]):
        f = ttk.Frame(stats, padding=(8, 2))
        f.grid(row=0, column=col, sticky="w", padx=12)
        ttk.Label(f, text=label, font=("Segoe UI", 8)).pack(anchor="w")
        ttk.Label(f, textvariable=var, font=("Segoe UI", 12, "bold")).pack(anchor="w")
    ttk.Label(stats, text="Sandbox:").grid(row=1, column=0, sticky="w", padx=20, pady=(4, 0))
    ttk.Label(stats, textvariable=sandbox_var, font=("Consolas", 8)).grid(row=1, column=1, columnspan=2, sticky="w", pady=(4, 0))

    # Buttons
    btns = ttk.Frame(root, padding=(12, 8))
    btns.pack(fill="x")

    def on_start() -> None:
        engine.client.backend_url = url_var.get().strip().rstrip("/")
        engine.start_simulation_loop(interval_sec=6.0)

    def on_stop() -> None:
        engine.stop_simulation_loop()

    def on_gen_files() -> None:
        threading.Thread(target=engine.generate_test_files, args=(8,), daemon=True).start()

    def on_gen_activity() -> None:
        engine.client.backend_url = url_var.get().strip().rstrip("/")
        threading.Thread(target=engine.generate_test_activity, kwargs={"trigger_detection": True}, daemon=True).start()

    def on_clear() -> None:
        threading.Thread(target=engine.clear_sandbox, daemon=True).start()

    ttk.Button(btns, text="Start Simulation", command=on_start).pack(side="left", padx=4)
    ttk.Button(btns, text="Stop Simulation", command=on_stop).pack(side="left", padx=4)
    ttk.Button(btns, text="Generate Test Files", command=on_gen_files).pack(side="left", padx=4)
    ttk.Button(btns, text="Generate Test Activity", command=on_gen_activity).pack(side="left", padx=4)
    ttk.Button(btns, text="Clear Test Sandbox", command=on_clear).pack(side="left", padx=4)

    # Logs
    log_frame = ttk.LabelFrame(root, text="Activity Logs", padding=8)
    log_frame.pack(fill="both", expand=True, padx=12, pady=(4, 12))
    log_box = scrolledtext.ScrolledText(log_frame, height=16, font=("Consolas", 9), state="disabled")
    log_box.pack(fill="both", expand=True)

    def on_view_logs() -> None:
        log_box.see("end")

    ttk.Button(btns, text="View Activity Logs", command=on_view_logs).pack(side="left", padx=4)

    def tick() -> None:
        while not log_q.empty():
            line = log_q.get_nowait()
            log_box.configure(state="normal")
            log_box.insert("end", line + "\n")
            log_box.see("end")
            log_box.configure(state="disabled")
        conn_status_var.set(engine.connection_status)
        sim_status_var.set("Running" if engine.running else "Stopped / Idle")
        events_var.set(str(engine.events_generated))
        files_var.set(str(engine.files_created))
        root.after(250, tick)

    def on_close() -> None:
        engine.stop_simulation_loop()
        engine.stop_watchdog()
        root.destroy()

    root.protocol("WM_DELETE_WINDOW", on_close)
    engine.log(f"{APP_NAME} ready. Sandbox: {engine.sandbox_dir}")
    do_check_conn()
    root.after(250, tick)
    root.mainloop()


def main() -> None:
    parser = argparse.ArgumentParser(description="SentraSafeSimulator — Safe Ransomware-Behaviour Simulator")
    parser.add_argument("--backend", default="http://127.0.0.1:3000", help="Sentra AI NestJS backend base URL")
    parser.add_argument("--auto-demo", action="store_true", help="Run one safe headless simulation burst and exit")
    parser.add_argument("--files", type=int, default=6, help="Number of synthetic files to generate in auto-demo mode")
    args = parser.parse_args()

    if args.auto_demo:
        engine = SimulatorEngine(backend_url=args.backend)
        status, detail = engine.refresh_connection()
        if status != "Connected":
            print(f"[warn] Backend check: {status} ({detail})")
        engine.start_watchdog()
        engine.generate_test_files(args.files)
        time.sleep(0.5)
        result = engine.generate_test_activity(trigger_detection=True)
        time.sleep(0.5)
        engine.stop_watchdog()
        print(json.dumps({
            "connectionStatus": engine.connection_status,
            "sandboxDir": str(engine.sandbox_dir),
            "filesCreated": engine.files_created,
            "eventsGenerated": engine.events_generated,
            "watchdogCounts": dict(engine.watchdog_counts),
            "result": result,
        }, indent=2))
        return

    launch_gui(args.backend)


if __name__ == "__main__":
    main()
