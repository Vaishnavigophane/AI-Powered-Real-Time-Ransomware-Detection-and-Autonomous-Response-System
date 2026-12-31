# Sentra AI — Testing Guide

## 1. Backend Unit Tests (NestJS / Jest)
```powershell
cd backend
npm test
```

## 2. Isolated Python Sandbox Unit Tests
```powershell
cd ai-engine
.\.venv\Scripts\python.exe ..\sandbox\test_sandbox.py
```

## 3. Frontend TypeScript & Production Build
```powershell
npm run build
```

## 4. Safe Ransomware Simulator Headless E2E Test
```powershell
.\ai-engine\.venv\Scripts\python.exe .\simulator\safe_ransomware_simulator.py --backend http://127.0.0.1:3000 --auto-demo --files 6
```

## 5. Manual Verification Checklist
1. Start services with `.\start-sentra.ps1`.
2. Open `http://127.0.0.1:4173/` and log in (`admin` / `SentraAdmin!2026`).
3. Verify **Live monitoring** (`#/monitoring`) shows real windows, processes, files, and outbound connections.
4. Run `simulator\dist\SentraSafeSimulator.exe` → click **Start Simulation**.
5. Confirm Watchdog events appear in **Live monitoring** and **Threat alerts** receives a `Critical Threat` detection.
6. Confirm **Incidents** creates an incident, **Intelligent firewall** records a simulated block (and refuses `127.0.0.1`), and **Autonomous response** logs containment.
7. Test **SHAP explainability** (`#/explainability`), **AI assistant (RAG)** (`#/assistant`), and **Unnati server** (`#/unnati`).
