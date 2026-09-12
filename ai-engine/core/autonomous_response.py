"""
Autonomous Response Engine
Actions: process kill, file quarantine, network isolation, firewall block.
Uses Windows Defender Firewall API via subprocess/netsh.
"""

import os
import shutil
import subprocess
import psutil
from datetime import datetime
from typing import Dict, Any, List


QUARANTINE_DIR = os.path.join(os.path.expanduser("~"), "RansomwareQuarantine")


class AutonomousResponse:
    """
    Performs autonomous containment actions when ransomware is detected.
    All actions are logged and returned in the response dict.
    """

    def __init__(self):
        os.makedirs(QUARANTINE_DIR, exist_ok=True)

    def execute(self, detection_result: Dict[str, Any], events: List[Dict]) -> Dict[str, Any]:
        """
        Executes response actions based on detection result.
        Returns a dict summarizing what was done.
        """
        actions_taken = []
        timestamp = datetime.utcnow().isoformat()

        if not detection_result.get("is_ransomware", False):
            return {"actions": [], "status": "no_action_needed", "timestamp": timestamp}

        confidence = detection_result.get("confidence", 0)

        # --- Kill suspicious processes ---
        proc_events = [e for e in events if e.get("type") == "process_created" and e.get("suspicious", False)]
        for ev in proc_events:
            result = self.kill_process(ev.get("pid"))
            actions_taken.append(result)

        # --- Quarantine suspicious files ---
        file_events = [e for e in events if e.get("suspicious_extension", False)]
        for ev in file_events[:10]:  # limit to 10 files
            result = self.quarantine_file(ev.get("path", ""))
            actions_taken.append(result)

        # --- Block suspicious IPs ---
        net_events = [e for e in events if e.get("type") == "new_connection"]
        for ev in net_events[:5]:
            ip = ev.get("remote_addr", "").split(":")[0]
            if ip and not ip.startswith("127.") and not ip.startswith("192.168."):
                result = self.block_ip(ip)
                actions_taken.append(result)

        # --- Network isolation for high confidence ---
        if confidence > 0.85:
            result = self.isolate_network()
            actions_taken.append(result)

        return {
            "actions": actions_taken,
            "status": "contained",
            "timestamp": timestamp,
            "confidence": confidence
        }

    def kill_process(self, pid: int) -> Dict[str, Any]:
        """Terminates a process by PID."""
        if not pid:
            return {"action": "kill_process", "status": "skipped", "reason": "no_pid"}
        try:
            proc = psutil.Process(pid)
            name = proc.name()
            proc.kill()
            return {"action": "kill_process", "pid": pid, "name": name, "status": "success"}
        except psutil.NoSuchProcess:
            return {"action": "kill_process", "pid": pid, "status": "already_terminated"}
        except psutil.AccessDenied:
            return {"action": "kill_process", "pid": pid, "status": "access_denied"}
        except Exception as e:
            return {"action": "kill_process", "pid": pid, "status": "error", "detail": str(e)}

    def quarantine_file(self, file_path: str) -> Dict[str, Any]:
        """Moves a suspicious file to the quarantine directory."""
        if not file_path or not os.path.exists(file_path):
            return {"action": "quarantine_file", "path": file_path, "status": "not_found"}
        try:
            dest = os.path.join(QUARANTINE_DIR, os.path.basename(file_path) + ".quarantine")
            shutil.move(file_path, dest)
            return {"action": "quarantine_file", "original": file_path, "quarantined_to": dest, "status": "success"}
        except Exception as e:
            return {"action": "quarantine_file", "path": file_path, "status": "error", "detail": str(e)}

    def block_ip(self, ip: str) -> Dict[str, Any]:
        """Blocks an IP using Windows Defender Firewall (netsh)."""
        try:
            rule_name = f"RansomBlock_{ip.replace('.', '_')}"
            cmd = [
                "netsh", "advfirewall", "firewall", "add", "rule",
                f"name={rule_name}",
                "dir=out",
                "action=block",
                f"remoteip={ip}",
                "enable=yes"
            ]
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
            if result.returncode == 0:
                return {"action": "block_ip", "ip": ip, "rule": rule_name, "status": "success"}
            else:
                return {"action": "block_ip", "ip": ip, "status": "error", "detail": result.stderr}
        except Exception as e:
            return {"action": "block_ip", "ip": ip, "status": "error", "detail": str(e)}

    def isolate_network(self) -> Dict[str, Any]:
        """Blocks all outbound connections (emergency network isolation)."""
        try:
            cmd = [
                "netsh", "advfirewall", "firewall", "add", "rule",
                "name=RansomwareIsolation",
                "dir=out",
                "action=block",
                "remoteip=any",
                "enable=yes"
            ]
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
            if result.returncode == 0:
                return {"action": "network_isolation", "status": "success"}
            else:
                return {"action": "network_isolation", "status": "error", "detail": result.stderr}
        except Exception as e:
            return {"action": "network_isolation", "status": "error", "detail": str(e)}

    def remove_firewall_rule(self, rule_name: str) -> Dict[str, Any]:
        """Removes a firewall rule (undo action)."""
        try:
            cmd = ["netsh", "advfirewall", "firewall", "delete", "rule", f"name={rule_name}"]
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
            return {"action": "remove_rule", "rule": rule_name, "status": "success" if result.returncode == 0 else "error"}
        except Exception as e:
            return {"action": "remove_rule", "rule": rule_name, "status": "error", "detail": str(e)}


_response_engine = AutonomousResponse()


def get_response_engine() -> AutonomousResponse:
    return _response_engine
