from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import shutil
import tempfile
import time
import urllib.error
import urllib.request
import uuid
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

# RFC 5737 TEST-NET addresses strictly reserved for documentation and safe simulation.
# No network sockets are ever opened by this sandbox.
SIMULATED_IPS = {
    "benign_cdn": ("192.0.2.10", 443, "updates.example.test"),
    "suspicious_relay": ("198.51.100.44", 4444, "relay-sim.example.test"),
    "c2_beacon": ("203.0.113.77", 8443, "c2-sim.example.test"),
    "exfil_endpoint": ("198.51.100.128", 443, "staging-sim.example.test"),
}

SCENARIO_DESCRIPTIONS = {
    "benign_office": "Safe synthetic document creation, edits, and normal local activity.",
    "suspicious_burst": "Moderate bulk file modifications, extension changes, and unusual relay beacons (simulated).",
    "ransomware_encryption_sim": "Synthetic rapid file renaming, high-entropy writes, ransom note drop, and simulated C2 traffic inside an isolated temp directory.",
    "exfiltration_c2_sim": "Synthetic data staging with elevated entropy archive write and repeated simulated outbound C2/exfiltration connections.",
}

ALLOWED_SCENARIOS = tuple(SCENARIO_DESCRIPTIONS.keys())


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def shannon_entropy(data: bytes) -> float:
    if not data:
        return 0.0
    counts = Counter(data)
    length = len(data)
    entropy = 0.0
    for count in counts.values():
        p = count / length
        entropy -= p * math.log2(p)
    return round(entropy, 4)


def pseudo_high_entropy_bytes(seed_text: str, size: int = 2048) -> bytes:
    """Deterministic harmless high-entropy byte buffer for safe encryption-like testing.
    Uses SHA-256 chaining only — no ransomware crypto or real key loss."""
    out = bytearray()
    counter = 0
    while len(out) < size:
        digest = hashlib.sha256(f"{seed_text}:{counter}".encode("utf-8")).digest()
        out.extend(digest)
        counter += 1
    return bytes(out[:size])


class IsolationViolationError(RuntimeError):
    """Raised when sandbox code attempts to touch a path outside its isolated workspace."""


class IsolatedSandboxWorkspace:
    """Confines every file operation to a dedicated temporary directory."""

    def __init__(self, run_id: str, base_dir: Path | None = None) -> None:
        self.run_id = run_id
        parent = Path(base_dir).resolve() if base_dir else Path(tempfile.gettempdir()).resolve() / "sentra_sandbox_runs"
        parent.mkdir(parents=True, exist_ok=True)
        self.root = Path(tempfile.mkdtemp(prefix=f"{run_id}_", dir=str(parent))).resolve()
        self.files_dir = (self.root / "synthetic_files").resolve()
        self.files_dir.mkdir(parents=True, exist_ok=True)

    def resolve_safe(self, relative_path: str) -> Path:
        if "\x00" in relative_path:
            raise IsolationViolationError("Null byte in sandbox path rejected")
        candidate = (self.files_dir / relative_path).resolve()
        if not candidate.is_relative_to(self.files_dir):
            raise IsolationViolationError(f"Blocked path escape outside sandbox: {relative_path}")
        return candidate

    def write_file(self, relative_path: str, content: bytes) -> Path:
        target = self.resolve_safe(relative_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
        return target

    def read_file(self, relative_path: str) -> bytes:
        target = self.resolve_safe(relative_path)
        return target.read_bytes()

    def rename_file(self, src_rel: str, dst_rel: str) -> Path:
        src = self.resolve_safe(src_rel)
        dst = self.resolve_safe(dst_rel)
        dst.parent.mkdir(parents=True, exist_ok=True)
        src.rename(dst)
        return dst

    def delete_file(self, relative_path: str) -> None:
        target = self.resolve_safe(relative_path)
        if target.exists():
            target.unlink()

    def cleanup(self) -> None:
        if self.root.exists():
            shutil.rmtree(self.root, ignore_errors=True)


class SandboxRunner:
    """Executes safe synthetic behavioral scenarios inside an isolated directory.
    Never executes external malware, never accesses personal files, never opens host network sockets."""

    def __init__(self, base_dir: Path | None = None) -> None:
        self.base_dir = base_dir

    def run(
        self,
        scenario: str = "ransomware_encryption_sim",
        file_count: int = 12,
        target_name: str | None = None,
        cleanup: bool = True,
    ) -> dict[str, Any]:
        if scenario not in ALLOWED_SCENARIOS:
            raise ValueError(f"Unsupported sandbox scenario '{scenario}'. Allowed: {', '.join(ALLOWED_SCENARIOS)}")
        file_count = max(3, min(int(file_count), 60))

        run_id = f"SBX-{uuid.uuid4().hex[:8].upper()}"
        host = f"SANDBOX-{run_id}"
        started_at = utc_now()
        t0 = time.perf_counter()

        workspace = IsolatedSandboxWorkspace(run_id=run_id, base_dir=self.base_dir)
        events: list[dict[str, Any]] = []
        file_events: list[dict[str, Any]] = []
        process_events: list[dict[str, Any]] = []
        network_events: list[dict[str, Any]] = []

        counts = Counter()
        entropy_deltas: list[float] = []
        max_entropy = 0.0
        extension_changes = 0
        ransom_note_dropped = False
        suspicious_api_sim_count = 0
        dns_sim_count = 0
        registry_sim_count = 0
        files_outside_workspace = 0
        traversal_blocked = False
        sockets_opened = 0  # Strictly zero; no network calls allowed in sandbox.

        def record_event(category: str, event_type: str, severity: str, message: str, metadata: dict[str, Any]) -> None:
            evt = {
                "eventId": f"SE-{uuid.uuid4().hex[:8].upper()}",
                "runId": run_id,
                "category": category,
                "eventType": event_type,
                "severity": severity,
                "message": message,
                "metadata": metadata,
                "timestamp": utc_now(),
                "simulated": True,
            }
            events.append(evt)
            if category == "file":
                file_events.append(evt)
            elif category == "process":
                process_events.append(evt)
            elif category == "network":
                network_events.append(evt)

        try:
            # 1. Verify isolation boundary before running scenario
            try:
                workspace.resolve_safe("../../sentra_escape_probe.txt")
            except IsolationViolationError:
                traversal_blocked = True
                record_event(
                    "process",
                    "isolation_verified",
                    "info",
                    "Path traversal probe blocked by sandbox workspace confinement.",
                    {"probe": "../../sentra_escape_probe.txt", "blocked": True},
                )

            # 2. Seed harmless synthetic documents strictly inside workspace
            original_files: list[tuple[str, float]] = []
            for idx in range(file_count):
                rel = f"docs/report_{idx + 1:02d}.txt"
                text = (
                    f"Sentra AI Sandbox Synthetic Document #{idx + 1}\n"
                    f"Scenario: {scenario} | Run: {run_id}\n"
                    "This is harmless dummy text used solely for safe behavioral monitoring.\n" * 6
                ).encode("utf-8")
                ent_before = shannon_entropy(text)
                p = workspace.write_file(rel, text)
                if not p.resolve().is_relative_to(workspace.files_dir):
                    files_outside_workspace += 1
                counts["file_created"] += 1
                original_files.append((rel, ent_before))
                max_entropy = max(max_entropy, ent_before)
                record_event(
                    "file",
                    "file_created",
                    "info",
                    f"Synthetic file created: {rel} (entropy {ent_before})",
                    {"path": rel, "sizeBytes": len(text), "entropy": ent_before, "extension": ".txt"},
                )

            # 3. Execute selected safe synthetic behavior
            sample_label = target_name or f"{scenario}.synthetic"
            record_event(
                "process",
                "process_started",
                "info",
                f"Simulated process spawned in sandbox: {sample_label} (PID 91010, virtual)",
                {"processName": sample_label, "virtualPid": 91010, "isolated": True},
            )
            counts["process_created"] += 1

            if scenario == "benign_office":
                for rel, ent_before in original_files[: max(2, file_count // 3)]:
                    updated = (f"Benign edit for {rel} at {utc_now()}\n" * 8).encode("utf-8")
                    ent_after = shannon_entropy(updated)
                    delta = round(ent_after - ent_before, 4)
                    workspace.write_file(rel, updated)
                    counts["file_modified"] += 1
                    entropy_deltas.append(delta)
                    max_entropy = max(max_entropy, ent_after)
                    record_event(
                        "file",
                        "file_modified",
                        "info",
                        f"Normal document edit: {rel} (entropy Δ {delta:+.3f})",
                        {"path": rel, "entropyBefore": ent_before, "entropyAfter": ent_after, "entropyDelta": delta},
                    )
                ip, port, domain = SIMULATED_IPS["benign_cdn"]
                dns_sim_count += 1
                counts["network_connection"] += 1
                record_event(
                    "network",
                    "network_connection",
                    "info",
                    f"Simulated benign HTTPS update check: {domain} ({ip}:{port})",
                    {"ip": ip, "port": port, "domain": domain, "protocol": "TCP", "bytesOut": 1240, "suspicious": False},
                )

            elif scenario == "suspicious_burst":
                record_event(
                    "process",
                    "process_created",
                    "medium",
                    "Simulated helper process burst: sim_archiver.exe (PID 91024, virtual)",
                    {"processName": "sim_archiver.exe", "virtualPid": 91024, "parentPid": 91010},
                )
                counts["process_created"] += 1
                suspicious_api_sim_count += 4
                registry_sim_count += 1
                for rel, ent_before in original_files[: max(4, int(file_count * 0.7))]:
                    blob = pseudo_high_entropy_bytes(f"{run_id}:{rel}", size=1024)
                    ent_after = shannon_entropy(blob)
                    delta = round(ent_after - ent_before, 4)
                    workspace.write_file(rel, blob)
                    counts["file_modified"] += 1
                    entropy_deltas.append(delta)
                    max_entropy = max(max_entropy, ent_after)
                    dst = rel.replace(".txt", ".bak_sim")
                    workspace.rename_file(rel, dst)
                    counts["file_renamed"] += 1
                    extension_changes += 1
                    record_event(
                        "file",
                        "file_renamed",
                        "medium",
                        f"Rapid rename & extension change: {rel} -> {dst} (entropy Δ {delta:+.3f})",
                        {"oldPath": rel, "path": dst, "extensionBefore": ".txt", "extensionAfter": ".bak_sim", "entropyDelta": delta},
                    )
                for key, count in [("suspicious_relay", 2), ("benign_cdn", 1)]:
                    ip, port, domain = SIMULATED_IPS[key]
                    for i in range(count):
                        dns_sim_count += 1
                        counts["network_connection"] += 1
                        is_susp = key != "benign_cdn"
                        record_event(
                            "network",
                            "network_connection",
                            "high" if is_susp else "info",
                            f"Simulated outbound connection #{i + 1}: {domain} ({ip}:{port})",
                            {"ip": ip, "port": port, "domain": domain, "protocol": "TCP", "bytesOut": 18400 if is_susp else 900, "suspicious": is_susp},
                        )

            elif scenario == "ransomware_encryption_sim":
                for proc_name, vpid, sev, msg in [
                    ("sim_encryptor.exe", 91041, "high", "Simulated child process spawned: sim_encryptor.exe (virtual)"),
                    ("vssadmin_sim", 91042, "critical", "Simulated shadow-copy deletion attempt intercepted (no host command executed)"),
                    ("powershell_sim", 91043, "high", "Simulated persistence registry probe intercepted (no host registry touched)"),
                ]:
                    counts["process_created"] += 1
                    suspicious_api_sim_count += 6
                    record_event("process", "process_created", sev, msg, {"processName": proc_name, "virtualPid": vpid, "parentPid": 91010, "hostCommandExecuted": False})
                registry_sim_count += 3

                for rel, ent_before in original_files:
                    blob = pseudo_high_entropy_bytes(f"enc:{run_id}:{rel}", size=2048)
                    ent_after = shannon_entropy(blob)
                    delta = round(ent_after - ent_before, 4)
                    workspace.write_file(rel, blob)
                    counts["file_modified"] += 1
                    entropy_deltas.append(delta)
                    max_entropy = max(max_entropy, ent_after)
                    record_event(
                        "file",
                        "file_encrypted_sim",
                        "high",
                        f"High-entropy overwrite detected: {rel} ({ent_before} -> {ent_after}, Δ {delta:+.3f})",
                        {"path": rel, "entropyBefore": ent_before, "entropyAfter": ent_after, "entropyDelta": delta, "highEntropy": ent_after >= 7.0},
                    )
                    dst = f"{rel}.sentra_locked"
                    workspace.rename_file(rel, dst)
                    counts["file_renamed"] += 1
                    extension_changes += 1
                    record_event(
                        "file",
                        "file_renamed",
                        "critical",
                        f"Suspicious rapid extension change: {rel} -> {dst}",
                        {"oldPath": rel, "path": dst, "extensionBefore": ".txt", "extensionAfter": ".sentra_locked", "extensionChanged": True},
                    )

                note_rel = "docs/README_SANDBOX_TEST_NOTE.txt"
                workspace.write_file(
                    note_rel,
                    b"SAFE SIMULATION NOTE: Generated inside Sentra isolated sandbox. No real files were affected.",
                )
                counts["file_created"] += 1
                ransom_note_dropped = True
                record_event(
                    "file",
                    "ransom_note_sim",
                    "critical",
                    f"Simulated ransom note dropped inside sandbox: {note_rel}",
                    {"path": note_rel, "ransomNote": True},
                )

                for key, repeats in [("c2_beacon", 3), ("suspicious_relay", 2), ("exfil_endpoint", 2)]:
                    ip, port, domain = SIMULATED_IPS[key]
                    for i in range(repeats):
                        dns_sim_count += 1
                        counts["network_connection"] += 1
                        record_event(
                            "network",
                            "network_c2_sim",
                            "critical" if key == "c2_beacon" else "high",
                            f"Simulated suspicious outbound beacon #{i + 1}: {domain} ({ip}:{port})",
                            {
                                "ip": ip,
                                "port": port,
                                "domain": domain,
                                "protocol": "TCP",
                                "bytesOut": 64200 if key == "exfil_endpoint" else 4096,
                                "suspicious": True,
                                "blockedBySandbox": True,
                            },
                        )

                counts["process_terminated"] += 1
                record_event(
                    "process",
                    "process_terminated",
                    "info",
                    "Simulated process sim_encryptor.exe halted after scenario completion.",
                    {"processName": "sim_encryptor.exe", "virtualPid": 91041},
                )

            elif scenario == "exfiltration_c2_sim":
                counts["process_created"] += 2
                suspicious_api_sim_count += 9
                record_event(
                    "process",
                    "process_created",
                    "high",
                    "Simulated staging compressor spawned: sim_stage.exe (virtual)",
                    {"processName": "sim_stage.exe", "virtualPid": 91061, "parentPid": 91010},
                )
                archive_rel = "staging/bundle_sim.enc"
                archive_blob = pseudo_high_entropy_bytes(f"stage:{run_id}", size=4096)
                ent_after = shannon_entropy(archive_blob)
                workspace.write_file(archive_rel, archive_blob)
                counts["file_created"] += 1
                entropy_deltas.append(round(ent_after - 3.8, 4))
                max_entropy = max(max_entropy, ent_after)
                record_event(
                    "file",
                    "file_staged_sim",
                    "high",
                    f"High-entropy staging archive created: {archive_rel} (entropy {ent_after})",
                    {"path": archive_rel, "entropy": ent_after, "sizeBytes": len(archive_blob)},
                )
                for rel, _ in original_files[: max(3, file_count // 2)]:
                    workspace.delete_file(rel)
                    counts["file_deleted"] += 1
                    record_event(
                        "file",
                        "file_deleted",
                        "medium",
                        f"Synthetic staged source removed: {rel}",
                        {"path": rel},
                    )
                for key, repeats in [("exfil_endpoint", 4), ("c2_beacon", 4)]:
                    ip, port, domain = SIMULATED_IPS[key]
                    for i in range(repeats):
                        dns_sim_count += 1
                        counts["network_connection"] += 1
                        record_event(
                            "network",
                            "network_exfil_sim",
                            "critical",
                            f"Simulated outbound exfiltration stream #{i + 1}: {domain} ({ip}:{port})",
                            {
                                "ip": ip,
                                "port": port,
                                "domain": domain,
                                "protocol": "TCP",
                                "bytesOut": 131072 if key == "exfil_endpoint" else 8192,
                                "suspicious": True,
                                "blockedBySandbox": True,
                            },
                        )

            # 4. Measure real elapsed runtime and compute behavioral rates
            elapsed_ms = max(1, int((time.perf_counter() - t0) * 1000))
            duration_sec = max(elapsed_ms / 1000.0, 0.25)
            total_file_ops = counts["file_created"] + counts["file_modified"] + counts["file_deleted"] + counts["file_renamed"]
            avg_entropy_delta = round(sum(entropy_deltas) / len(entropy_deltas), 4) if entropy_deltas else 0.0
            unique_ips = sorted({e["metadata"]["ip"] for e in network_events if e["metadata"].get("ip")})
            suspicious_ips = [
                {
                    "ip": ip,
                    "port": port,
                    "domain": domain,
                    "count": sum(1 for e in network_events if e["metadata"].get("ip") == ip),
                    "totalBytesOut": sum(int(e["metadata"].get("bytesOut", 0)) for e in network_events if e["metadata"].get("ip") == ip),
                    "suspicious": any(bool(e["metadata"].get("suspicious")) for e in network_events if e["metadata"].get("ip") == ip),
                }
                for ip in unique_ips
                for port, domain in [
                    next((e["metadata"]["port"], e["metadata"]["domain"]) for e in network_events if e["metadata"].get("ip") == ip)
                ]
            ]

            features = {
                "host": host,
                "endpointId": run_id,
                "featureVersion": "sentra.behavior.v1",
                "windowSeconds": round(duration_sec, 3),
                "observedAt": utc_now(),
                "processName": sample_label,
                "fileCreationRate": round(counts["file_created"] / duration_sec, 3),
                "fileModificationRate": round(counts["file_modified"] / duration_sec, 3),
                "fileDeletionRate": round(counts["file_deleted"] / duration_sec, 3),
                "fileRenameRate": round(counts["file_renamed"] / duration_sec, 3),
                "fileOperationCount": total_file_ops,
                "processCreationCount": counts["process_created"],
                "processTerminationCount": counts["process_terminated"],
                "processCpuPercent": round(min(98.0, 4.0 + counts["file_modified"] * 3.5 + counts["process_created"] * 8.0), 2),
                "processMemoryMb": round(32.0 + total_file_ops * 2.1 + counts["process_created"] * 18.0, 2),
                "networkConnections": len(unique_ips),
                "networkConnectionEvents": counts["network_connection"],
                "networkConnectionRate": round(counts["network_connection"] / duration_sec, 3),
                "registryOperations": registry_sim_count,
                "dnsRequests": dns_sim_count,
                "suspiciousApiCalls": suspicious_api_sim_count,
                # Extended sandbox indicators
                "avgEntropyDelta": avg_entropy_delta,
                "maxEntropy": max_entropy,
                "extensionChangeCount": extension_changes,
                "ransomNoteDropped": ransom_note_dropped,
            }

            isolation_report = {
                "isolatedWorkspace": True,
                "workspacePath": str(workspace.root),
                "cleanedUp": cleanup,
                "pathTraversalBlocked": traversal_blocked,
                "filesOutsideWorkspace": files_outside_workspace,
                "hostNetworkSocketsOpened": sockets_opened,
                "hostProcessesModified": 0,
                "personalFilesAccessed": 0,
                "passed": traversal_blocked and files_outside_workspace == 0 and sockets_opened == 0,
            }

            return {
                "runId": run_id,
                "scenario": scenario,
                "scenarioDescription": SCENARIO_DESCRIPTIONS[scenario],
                "targetName": sample_label,
                "host": host,
                "status": "completed",
                "simulation": True,
                "startedAt": started_at,
                "completedAt": utc_now(),
                "durationMs": elapsed_ms,
                "summary": {
                    "filesCreated": counts["file_created"],
                    "filesModified": counts["file_modified"],
                    "filesDeleted": counts["file_deleted"],
                    "filesRenamed": counts["file_renamed"],
                    "extensionChanges": extension_changes,
                    "ransomNoteDropped": ransom_note_dropped,
                    "avgEntropyDelta": avg_entropy_delta,
                    "maxEntropy": max_entropy,
                    "processEvents": len(process_events),
                    "networkEvents": len(network_events),
                    "suspiciousIpCount": sum(1 for item in suspicious_ips if item["suspicious"]),
                },
                "features": features,
                "networkSummary": suspicious_ips,
                "isolation": isolation_report,
                "events": events,
            }
        finally:
            if cleanup:
                workspace.cleanup()


def post_to_backend(base_url: str, token: str, payload: dict[str, Any]) -> dict[str, Any]:
    req = urllib.request.Request(
        f"{base_url.rstrip('/')}/api/sandbox/ingest",
        data=json.dumps(payload).encode("utf-8"),
        headers={"content-type": "application/json", "x-agent-token": token},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Backend ingest failed: HTTP {exc.code} {body[:300]}") from exc


def main() -> None:
    parser = argparse.ArgumentParser(description="Sentra AI Safe Isolated Sandbox Runner")
    parser.add_argument("--scenario", choices=ALLOWED_SCENARIOS, default="ransomware_encryption_sim")
    parser.add_argument("--files", type=int, default=12)
    parser.add_argument("--target", default=None)
    parser.add_argument("--keep-workspace", action="store_true")
    parser.add_argument("--post-backend", default=None, help="Optional NestJS backend base URL (e.g. http://localhost:3000)")
    parser.add_argument("--output", default=None, help="Optional path to write JSON report")
    args = parser.parse_args()

    runner = SandboxRunner()
    result = runner.run(
        scenario=args.scenario,
        file_count=args.files,
        target_name=args.target,
        cleanup=not args.keep_workspace,
    )

    if args.output:
        Path(args.output).write_text(json.dumps(result, indent=2), encoding="utf-8")

    if args.post_backend:
        token = os.environ.get("SENTRA_AGENT_TOKEN", "")
        if not token:
            raise SystemExit("Set SENTRA_AGENT_TOKEN before using --post-backend")
        ingested = post_to_backend(args.post_backend, token, result)
        print(json.dumps(ingested, indent=2))
    else:
        print(json.dumps({k: v for k, v in result.items() if k != "events"}, indent=2))


if __name__ == "__main__":
    main()
