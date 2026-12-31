# Sentra Security AI

**AI-Powered Real-Time Ransomware Detection and Autonomous Response System**

Official implementation aligned with the project presentation (*Vidya Pratishthan's Kamalanayan Bajaj Institute of Engineering and Technology, A.Y. 2026-27*).

---

## Mandatory Technology Stack (PPT-Aligned)

| Layer | Technology |
| --- | --- |
| **Desktop Application** | Electron (`electron/main.cjs`) |
| **Frontend** | React 19 + TypeScript + **Material UI (MUI v9)** |
| **Backend** | **NestJS** (Node.js) + Socket.IO + Swagger |
| **AI Engine** | Python 3.12 + FastAPI |
| **ML / Deep Learning** | **PyTorch** (`RansomwareMLP`) + **Scikit-learn** (`ExtraTreesClassifier`) |
| **Explainable AI** | **SHAP** (`TreeExplainer`) + PyTorch `Input×Grad` attribution |
| **LLM + RAG** | **LangChain** + **FAISS** vector store + **Llama 3.1** (via Ollama when available) |
| **Database** | **MongoDB 7** |
| **Endpoint Monitoring** | `psutil`, `Watchdog`, `winreg` (Windows Registry Run keys), `Scapy` (optional DNS capture) |
| **Firewall** | **Windows Defender Firewall API** (`netsh advfirewall` adapter; safe simulation mode by default) |
| **Deployment** | **Docker** & Docker Compose |

---

## Verified Model Performance (MLRan Dataset — Zenodo 23403681, CC BY 4.0)

Dataset: *MLRan: A Behavioural Dataset for Ransomware Analysis and Detection* (4,880 samples, 64 ransomware families, 483 RFE-selected features, zero malware executables).

| Model | Framework | Held-Out Test Accuracy | Macro F1 | ROC-AUC | False Positive Rate |
| --- | --- | ---: | ---: | ---: | ---: |
| `mlran-pytorch-mlp-v1` | **PyTorch** (`MLP 483→256→128→64→1`) | **98.26%** | **98.25%** | **0.9950** | **1.37%** |
| `mlran-ransomware-v1` | **Scikit-learn** (`ExtraTreesClassifier`) | **97.23%** | **97.23%** | **0.9956** | **3.53%** |

*(Live 15-feature sliding-window endpoint rate endpoint `/api/detection/analyze` remains separate and honestly returns HTTP `503` until a window-level telemetry dataset is trained with `ai-engine/train_model.py`.)*

---

## Implemented Modules

1. **Dashboard Overview** (`/`) — PyTorch & Scikit-learn metrics cards, KPI tiles, hourly events area chart, severity bar chart, and live PPT stack status.
2. **Live Monitoring** (`/monitoring`) — Authenticated Socket.IO real-time event stream.
3. **Process Monitoring** (`/processes`) — Live `psutil` process creation/termination stream.
4. **Network Activity** (`/network`) — Outbound `psutil` connections, optional `Scapy` DNS queries, and firewall decisions.
5. **Threat Detection Lab** (`/detection`) — Switch between **PyTorch MLP** and **Scikit-learn ExtraTrees**, analyze real held-out MLRan samples, view attributions, and trigger safe containment.
6. **Incidents & Detail** (`/incidents`, `/incidents/:id`) — Search, filter, status workflow, and inline containment simulation.
7. **Firewall Management** (`/firewall`) — Windows Defender Firewall API adapter in safe simulation mode (real Cuckoo/VM enforcement deferred to future work).
8. **Autonomous Response** (`/response`) — Safe simulated `isolate_endpoint`, `terminate_process`, `quarantine_file`, `block_network`, `create_firewall_rule`, and `notify_user`.
9. **SHAP Explainability** (`/explainability`) — Feature contribution breakdown for every incident.
10. **AI Security Assistant (RAG)** (`/assistant`) — **LangChain + FAISS** retrieval over MITRE ATT&CK (`T1486`, `T1490`, `T1547.001`, `T1055`), NIST SP 800-83, and CISA `#StopRansomware` with optional **Llama 3.1** (Ollama) generation.
11. **Reports & Analytics** (`/reports`) — Time-range filtering and **CSV / JSON export**.
12. **Settings & RBAC** (`/settings`) — Policy toggles, runtime provider status, and Admin user-role management.
13. **Isolated Sandbox & Behavioral Monitoring** (`/sandbox`) — Safe ephemeral workspace for synthetic file, process, and network ransomware simulations with AI scoring.
14. **VPKBIET Unnati Server Integration** (`/unnati`) — Environment-driven placeholder integration for centralized monitoring and incident report sync.

See [docs/INTELLIGENT_FIREWALL_SANDBOX_UNNATI.md](docs/INTELLIGENT_FIREWALL_SANDBOX_UNNATI.md) for architecture, testing, and Unnati Server details.

---

## Quick Start (Docker Compose)

```bash
# 1. Configure backend/.env from backend/.env.example
cp backend/.env.example backend/.env

# 2. Start all 4 containers (MongoDB, AI Engine, NestJS Backend, React+MUI Frontend)
docker compose -f backend/docker-compose.yml up --build -d
```

- **Frontend (MUI):** http://localhost:4173
- **Backend API & Swagger:** http://localhost:3000/api · http://localhost:3000/api/docs
- **AI Engine Swagger:** http://localhost:8000/docs

### Optional: Enable Llama 3.1 Local Generation
Install [Ollama](https://ollama.com/) on Windows and pull Llama 3.1:
```powershell
ollama pull llama3.1
```
The `ai-engine` container automatically connects via `http://host.docker.internal:11434`.

### Optional: Connect to MongoDB Atlas
To store all incidents, detections, firewall rules, users, and logs in **MongoDB Atlas** instead of the local Docker MongoDB container:
1. In MongoDB Atlas → **Network Access**, allow your current IP address (or `0.0.0.0/0` for demo).
2. In `backend/.env`, set `MONGODB_URI` to your Atlas connection string:
   ```env
   MONGODB_URI=mongodb+srv://<username>:<url-encoded-password>@<cluster>.mongodb.net/sentra_security?retryWrites=true&w=majority&appName=Sentra
   ```
3. Recreate the backend container:
   ```powershell
   docker compose -f backend/docker-compose.yml up -d --force-recreate backend
   ```
4. Verify `mongodb: "connected"` at `http://localhost:3000/api/health`.

### Optional: Electron Desktop App
```powershell
npm run electron:dev
```
