# Sentra Windows Endpoint Agent

Collects real, safe Windows laptop telemetry and posts it to the existing NestJS backend.

Real telemetry:

- File create/modify/delete/rename events from selected directories only
- Process creation/termination by comparing `psutil.process_iter()` snapshots
- Active TCP/UDP connection count and destination samples via `psutil.net_connections()`
- Hostname, OS, and timestamp metadata
- Stable local endpoint ID, heartbeat, process CPU/memory samples, and versioned behavior windows

The agent sends a shared `x-agent-token` configured by `AGENT_API_TOKEN` in the backend and `SENTRA_AGENT_TOKEN` in the agent environment. Use HTTPS for non-local backends. Per-endpoint enrollment/credentials and durable offline buffering are not implemented yet; the agent retries each request in memory up to three times.

Known limitations:

- Registry real-time monitoring is not implemented. Python has no simple, reliable, safe standard watcher for Windows registry changes without platform-specific APIs and elevated permissions, so the agent reports `registryOperations: null`.
- DNS request telemetry is not collected without packet capture/ETW. The agent reports `dnsRequests: null`.
- Suspicious API calls are not collected without kernel/ETW instrumentation. The agent reports `suspiciousApiCalls: null`.

Safe demo mode:

`simulator.py` sends synthetic ransomware-like telemetry through the same backend pipeline. It does not create, encrypt, delete, corrupt, quarantine, or modify real files.

## Commands

```powershell
cd C:\Users\USER\Downloads\sentra-security-app\security-ai-app\endpoint-agent
$env:SENTRA_AGENT_TOKEN = "<same strong value as backend AGENT_API_TOKEN>"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python .\agent.py --backend http://localhost:3000 --watch "$env:USERPROFILE\Documents" --window 10
```

Safe demo:

```powershell
python .\simulator.py --backend http://localhost:3000
```
