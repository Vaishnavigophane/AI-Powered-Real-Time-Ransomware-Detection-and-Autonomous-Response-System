# Sentra AI — Faculty Demonstration Guide

## Preparation (1 Minute)
```powershell
cd C:\Users\admin\.gemini\antigravity\scratch\sentra-git-clone
powershell -ExecutionPolicy Bypass -File .\start-sentra.ps1
```
Open **http://127.0.0.1:4173/** and log in with `admin` / `SentraAdmin!2026`.

## Live Demo Sequence (5–7 Minutes)
1. **Dashboard (`#/`):** Show real MongoDB statistics (live vs simulated blocks/actions separated), trained **PyTorch MLP (`97.85%`)**, and **Scikit-learn ExtraTrees (`97.23%`)** health status.
2. **Live Monitoring (`#/monitoring`):** Show real Windows telemetry from your laptop (open windows/tabs, running processes, active network adapter, opened user files, outbound connections).
3. **Run `SentraSafeSimulator.exe`:** Double-click `simulator\dist\SentraSafeSimulator.exe`, verify **Connection: Connected**, click **Generate Test Files**, then **Generate Test Activity** (or **Start Simulation**).
4. **Watch Real Detection & Containment:**
   - **Threat alerts (`#/detection`):** Show the real `Critical Threat` detection (`sentra-live-behavioral-v1`) AND test a held-out MLRan sample with **PyTorch MLP** or **Scikit-learn + SHAP**.
   - **Incidents (`#/incidents`):** Open the newly created incident and its timeline.
   - **SHAP explainability (`#/explainability`):** Explain positive (red) and negative (green) feature contributions.
   - **Intelligent firewall (`#/firewall`):** Show the automatic simulated block, TTL expiry, Verify/Rollback controls, and AI recommendations.
   - **Autonomous response (`#/response`):** Show executed containment logs and the Admin authorization queue.
5. **AI Assistant (`#/assistant`):** Ask a question about ransomware triage (`MITRE T1486` / `T1490`) — answered locally by **LangChain + FAISS + Ollama `llama3.1`**.
6. **Unnati Server (`#/unnati`):** Explain the safe `.env`-driven placeholder integration for VPKBIET Baramati.
7. **Security Reports (`#/reports`):** Export incidents/firewall logs as **CSV / JSON**.
