from __future__ import annotations

import argparse
import json
import os
import socket
import time
import urllib.request
from urllib.parse import urlparse
from datetime import datetime, timezone
from typing import Any


SOURCE = "windows-endpoint-agent"
SOURCE_TYPE = "simulation"
AGENT_TOKEN = os.environ.get("SENTRA_AGENT_TOKEN", "")


def post_json(base_url: str, path: str, payload: dict[str, Any]) -> None:
    request = urllib.request.Request(
        f"{base_url.rstrip('/')}/api{path}",
        data=json.dumps(payload).encode("utf-8"),
        headers={"content-type": "application/json", "x-agent-token": AGENT_TOKEN},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=5) as response:
        response.read()


def main() -> None:
    parser = argparse.ArgumentParser(description="Send safe synthetic telemetry through the real Sentra backend pipeline")
    parser.add_argument("--backend", default="http://localhost:3000")
    parser.add_argument("--host", default=socket.gethostname())
    args = parser.parse_args()
    if not AGENT_TOKEN:
        raise SystemExit("Set SENTRA_AGENT_TOKEN to the backend AGENT_API_TOKEN before starting the simulator.")
    backend_url = urlparse(args.backend)
    if backend_url.scheme != "https" and backend_url.hostname not in {"localhost", "127.0.0.1", "::1"}:
        raise SystemExit("Use HTTPS for non-local backend URLs so the agent token is not sent in plaintext.")

    now = datetime.now(timezone.utc).isoformat()
    events = [
        ("file_created", "Synthetic telemetry: rapid file creation pattern"),
        ("file_modified", "Synthetic telemetry: rapid file modification pattern"),
        ("process_created", "Synthetic telemetry: suspicious process burst"),
        ("network_connection", "Synthetic telemetry: outbound connection burst"),
    ]
    for event_type, message in events:
        post_json(args.backend, "/monitoring/events", {
            "eventType": event_type,
            "severity": "medium",
            "host": args.host,
            "message": message,
            "source": SOURCE,
            "sourceType": SOURCE_TYPE,
            "metadata": {"safeDemoMode": True, "timestamp": now},
        })
        time.sleep(0.2)

    post_json(args.backend, "/detection/analyze", {
        "host": args.host,
        "fileCreationRate": 85.0,
        "fileModificationRate": 112.0,
        "fileDeletionRate": 0.0,
        "processCreationCount": 5,
        "processTerminationCount": 0,
        "registryOperations": None,
        "networkConnections": 20,
        "dnsRequests": None,
        "suspiciousApiCalls": None,
        "source": SOURCE,
        "sourceType": SOURCE_TYPE,
        "raw": {"safeDemoMode": True, "note": "Synthetic telemetry only. No files/processes/firewall rules changed."},
    })
    print("Safe demo telemetry submitted.")


if __name__ == "__main__":
    main()
