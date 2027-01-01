# Sentra AI — Troubleshooting

## 1. Dashboard shows `ERR_CONNECTION_REFUSED` on `http://127.0.0.1:4173/`
Background services are not running. Run:
```powershell
cd C:\Users\admin\.gemini\antigravity\scratch\sentra-git-clone
powershell -ExecutionPolicy Bypass -File .\start-sentra.ps1
```

## 2. Live Monitoring shows `0`
Ensure `endpoint-agent/agent.py` is running with `SENTRA_AGENT_TOKEN` matching `AGENT_API_TOKEN` in `backend/.env`. (Note: `agent.py` automatically bypasses system HTTP proxies for `127.0.0.1`.)

## 3. `SentraSafeSimulator.exe` shows `Disconnected` or `401`
- Start the backend first (`http://127.0.0.1:3000/api/health`).
- Place `SentraSafeSimulator.exe` under `simulator/dist/` (or set `SENTRA_AGENT_TOKEN` env var matching `backend/.env`).

## 4. `MongoDB` wire version error
Mongoose 8 requires **MongoDB 4.2+**. Do not use MongoDB 3.6; use the bundled portable **MongoDB 7.0.16** or Docker `mongo:7`.

## 5. `Llama 3.1` shows offline
Ensure Ollama is running (`ollama serve`) and `llama3.1` is pulled (`ollama pull llama3.1`). RAG retrieval via LangChain + FAISS still works even when Ollama is stopped.

## 6. Real Windows Defender Firewall returns `403` / `503`
Live mode requires running PowerShell **as Administrator**, executing `.\enable-live-firewall.ps1`, restarting the backend, and providing the confirmation phrase `APPLY WINDOWS FIREWALL RULE`. Loopback targets (`127.0.0.1`, `::1`, `localhost`) are always blocked by safeguard.

## 7. Docker Compose fails on `nlpcomp07`
WSL 2 and Docker Desktop are not installed on `nlpcomp07`. In an **Administrator** PowerShell: run `wsl --install`, reboot, install Docker Desktop, then run `docker compose -f backend/docker-compose.yml up --build -d`.
