# Sentra AI — System Architecture

## Technology Stack (PPT-Aligned)
- **Desktop Application:** Electron (`electron/main.cjs`, sandboxed renderer)
- **Frontend:** React 19 + TypeScript + Material UI (`src/`)
- **Backend:** NestJS (Node.js) + Socket.IO + Swagger (`backend/`)
- **AI Engine:** Python 3.13 + FastAPI (`ai-engine/`)
- **Deep Learning:** PyTorch (`RansomwareMLP`, `mlran-pytorch-mlp-v1.pt`)
- **Machine Learning:** Scikit-learn (`ExtraTreesClassifier`, `mlran-ransomware-v1.joblib`)
- **Explainable AI:** SHAP (`TreeExplainer`) + PyTorch `Input × Gradient`
- **LLM + RAG:** Ollama `llama3.1:latest` + LangChain + FAISS
- **Database:** MongoDB 7 (`sentra_security`)
- **Monitoring:** Watchdog (file), psutil (process & outbound connections), Scapy (optional DNS sniffing), `winreg` (Windows Registry Run keys)
- **Firewall:** Windows Defender Firewall API (`netsh advfirewall`, simulation default + gated live mode)
- **Deployment:** Docker Compose (`backend/docker-compose.yml`)

## Data & Control Flow
```text
SentraSafeSimulator.exe / endpoint-agent/agent.py
        │  (Watchdog + psutil + optional Scapy, x-agent-token)
        ▼
NestJS Backend (:3000/api) ◄──► MongoDB 7 (:27017)
   │        │          │
   │        │          └──► Socket.IO (/ws/security-events) ──► React + MUI Dashboard (:4173)
   │        └──► Python AI Engine (:8000)
   │                ├── /analyze  (LiveBehavioralDetector: rules + z-score)
   │                ├── /mlran/analyze  (ExtraTrees + SHAP)
   │                ├── /pytorch/analyze (PyTorch MLP + Input×Grad)
   │                ├── /sandbox/run & /sandbox/analyze
   │                ├── /network/evaluate
   │                └── /rag/chat  (LangChain + FAISS + Ollama llama3.1)
   ├── FirewallModule (Simulation default; gated netsh advfirewall + TTL + rollback)
   ├── ResponseModule (Safe containment + Admin pending_authorization queue)
   └── UnnatiModule (Env-driven placeholder for VPKBIET Baramati)
```

## Isolation & Safety Boundaries
- `SentraSafeSimulator.exe` confines all file ops strictly to `Sentra_Test_Sandbox` with `safe_resolve()`.
- `sandbox/sandbox_runner.py` creates an ephemeral `%TEMP%\sentra_sandbox_runs\<runId>_*` folder, blocks path traversal, opens zero real sockets, and cleans up after each run.
- `FirewallService` refuses loopback targets (`127.0.0.1`, `::1`, `localhost`) with HTTP `403`, supports TTL auto-expiry, readback verification, and emergency rollback of Sentra-owned rules only (`SentraBlock_*`, `SentraAllow_*`).
