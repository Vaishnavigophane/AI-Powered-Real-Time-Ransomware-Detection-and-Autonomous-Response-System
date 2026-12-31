# Intelligent Firewall, Isolated Sandbox & VPKBIET Unnati Server Integration

This document describes the **Intelligent Firewall and Sandbox Module** integrated into **Sentra Security AI** (*AI-Powered Real-Time Ransomware Detection and Autonomous Response System*).

---

## 1. Architecture Overview (PPT-Aligned Stack)

| Layer | Technology | Role in This Module |
| --- | --- | --- |
| **Desktop Application** | Electron (`electron/main.cjs`) | Sandboxed desktop shell (`contextIsolation: true`, `nodeIntegration: false`) |
| **Frontend** | React 19 + TypeScript + Material UI | Sandbox Monitoring, File/Process/Network Activity, Intelligent Firewall, Blocked IPs, Rules, Threat Alerts, Autonomous Response, Unnati Status, Security Reports |
| **Backend** | NestJS (Node.js) + Socket.IO + Swagger | `SandboxModule`, `FirewallModule`, `ResponseModule`, `UnnatiModule`, `LogsModule` |
| **AI Engine** | Python + FastAPI + PyTorch + Scikit-learn | `/sandbox/run`, `/sandbox/analyze`, `/network/evaluate`, plus existing MLRan PyTorch MLP & Scikit-learn ExtraTrees |
| **Database** | MongoDB | Persists `SandboxRun`, `SandboxEvent`, `FirewallRule`, `FirewallEvent`, `FirewallRecommendation`, `ResponseAction`, `Incident`, `ThreatDetection`, `SystemLog`, `UnnatiSyncLog` |
| **Firewall** | Windows Defender Firewall API (`netsh advfirewall`) | Simulation adapter by default; authorized live mode requires `FIREWALL_SIMULATION=false`, `FIREWALL_ENABLE_REAL=true`, Windows Administrator privileges, and explicit confirmation phrase |
| **Deployment** | Docker & Docker Compose | 4-service stack (`mongodb`, `ai-engine`, `backend`, `frontend`) |

---

## 2. Isolated Sandbox Environment

- **Location:** `sandbox/sandbox_runner.py`, `backend/src/sandbox/`, `ai-engine/app/sandbox_scorer.py`, `src/pages/Sandbox.tsx`
- **Isolation Controls:**
  - Every run creates a dedicated temporary directory under `<system-temp>/sentra_sandbox_runs/<runId>_*`.
  - Path traversal probes (`../../`, absolute paths, null bytes) are rejected by `IsolatedSandboxWorkspace.resolve_safe()`.
  - Uses synthetic text files and deterministic SHA-256 high-entropy byte buffers (`pseudo_high_entropy_bytes`) — no real malware is ever executed.
  - Zero host network sockets are opened; outbound C2/exfiltration indicators use RFC 5737 test-net IPs (`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`).
  - Temporary workspace is automatically deleted after each run.
- **Supported Scenarios:**
  1. `benign_office` — normal synthetic document edits and benign update check.
  2. `suspicious_burst` — moderate bulk edits, `.bak_sim` renames, and relay beacons.
  3. `ransomware_encryption_sim` — rapid high-entropy overwrites, `.sentra_locked` extension changes, synthetic ransom note, and C2/exfil beacons.
  4. `exfiltration_c2_sim` — high-entropy staging archive, source file deletions, and outbound exfiltration streams.
- **AI Scoring Transparency:**
  - When `sentra-ransomware-v1` (15-feature window ML model) is trained and installed, `/sandbox/analyze` uses it.
  - Otherwise, `/sandbox/analyze` runs `score_sandbox_features()` (`scoringMode: "behavioral_heuristic"`, `modelTrained: false`) so scores are computed from real measured sandbox metrics (entropy delta, extension changes, rename/modification/deletion rates, ransom note presence, network threat score) without ever faking ML output.

---

## 3. Intelligent Firewall & Windows Defender Firewall API

- **Location:** `backend/src/firewall/`, `src/pages/Firewall.tsx`
- **Simulation Mode (Default):**
  - `FIREWALL_SIMULATION=true` (and `FIREWALL_ENABLE_REAL=false`).
  - All block/unblock/rule operations are validated, persisted in MongoDB, logged to `SystemLog`, and broadcast over Socket.IO without altering the host Windows Defender Firewall.
- **Authorized Live Mode (Windows Host Only):**
  - Requires `FIREWALL_SIMULATION=false`, `FIREWALL_ENABLE_REAL=true`, running on Windows with Administrator privileges (`net session` check), and passing `confirmRealFirewall: true` with `confirmationPhrase: "APPLY WINDOWS FIREWALL RULE"` on mutating requests.
  - Executes `netsh advfirewall firewall add/delete rule` via `execFile` (no shell interpolation) with strict target validation (`isSafeFirewallTarget`).
- **AI Connection Scoring & Recommendations:**
  - `POST /api/firewall/evaluate-connections` sends connection telemetry to `POST /network/evaluate` in the Python AI engine.
  - Suspicious connections generate `FirewallRecommendation` records (`pending` status) that require analyst/admin approval before creating rules.

---

## 4. Autonomous Response Integration

When suspicious sandbox or endpoint activity is detected (`threatScore >= 0.35` / `>= 0.60`):
1. A `ThreatDetection` and `Incident` (with `ShapExplanation` feature attributions) are created in MongoDB.
2. A security alert notification is emitted over WebSocket.
3. AI-generated `FirewallRecommendation` items are queued for review.
4. Safe simulated containment actions (`terminate_process`, `quarantine_file`, `isolate_network`) are recorded in `ResponseAction` and `SystemLog`.
5. Any `create_firewall_rule` action is created with `status: "pending_authorization"` (`requiresAuthorization: true`) and must be explicitly authorized or rejected by an Administrator in `/response`.

---

## 5. VPKBIET Unnati Server Integration Plan

**Institution:** Vidya Pratishthan's Kamalnayan Bajaj Institute of Engineering and Technology (VPKBIET), Baramati  
**Facility:** Intel® Unnati Lab / Unnati Server

### Discovery & Constraints
- Public institutional references identify VPKBIET's **Intel Unnati Lab** as an on-campus AI/ML/Data Science compute facility.
- Actual server IP/hostname, OS, open ports, authentication credentials, and campus VPN/firewall rules are **not publicly exposed** and were **not probed or scanned** in compliance with security policy.

### Recommended Hybrid Integration Architecture
```
[Endpoint Agent + Local Isolated Sandbox + Windows Firewall]
                         │  (Local containment & telemetry)
                         ▼
         [Local NestJS Backend + MongoDB]
                         │
        HTTPS (TLS 1.3) + mTLS / Bearer Token (via Campus VPN)
                         ▼
      [VPKBIET Unnati Server (Placeholder / Future Target)]
       ├── Centralized Incident Report Storage (/api/v1/security-reports)
       ├── Centralized Security Monitoring & Health (/health)
       └── Optional: Heavy AI Training / Inference Offload (pending IT admin)
```

### Environment Variables (`backend/.env`)
```env
UNNATI_SERVER_ENABLED=false
UNNATI_SERVER_PROTOCOL=https
UNNATI_SERVER_HOST=
UNNATI_SERVER_PORT=443
UNNATI_SERVER_AUTH_MODE=mtls_or_bearer_token
UNNATI_SERVER_API_KEY=
UNNATI_CAMPUS_VPN_REQUIRED=true
UNNATI_HEALTH_PATH=/health
UNNATI_REPORT_SYNC_PATH=/api/v1/security-reports
```
While `UNNATI_SERVER_ENABLED=false` or `UNNATI_SERVER_HOST` is empty, `UnnatiService` operates in **safe placeholder mode**: connection tests and report syncs are staged locally in MongoDB (`UnnatiSyncLog`) without sending any outbound campus traffic.

---

## 6. Feature Status Matrix

| Feature | Status | Notes |
| --- | --- | --- |
| Live Windows Endpoint Agent (`endpoint-agent/agent.py`) | **Working (Live OS Data)** | Streams real `watchdog` file events (with Shannon entropy & suspicious extension checks), `psutil` processes/windows/files, and outbound network connections; localhost proxy bypass & thread recovery |
| Live Behavioral + Statistical Detection Engine (`ai-engine/app/live_detector.py`) | **Working (Live)** | Correlates real file/process/network/registry windows with rolling per-host z-score anomaly detection into `Normal` / `Low Risk` / `Medium Risk` / `High Risk` / `Critical Threat` |
| Isolated Python Sandbox (`sandbox_runner.py` + `SandboxService`) | **Working** | Verified with `test_sandbox.py` (6/6 tests passing) and live backend E2E run (`isolated=True`, `sockets=0`) |
| MLRan PyTorch MLP & Scikit-learn ExtraTrees + SHAP | **Working (Trained Locally)** | Dataset downloaded from Zenodo `23403681` (MD5 verified) and trained (`mlran-ransomware-v1`: `97.23%`, `mlran-pytorch-mlp-v1`: `97.85%`) |
| LangChain + FAISS RAG Security Assistant | **Working** | Ready in AI Engine (`langchainReady: true`, `faissReady: true`); Llama 3.1 via Ollama is optional |
| Intelligent Firewall (Simulation + TTL + Rollback) | **Working (Safe Simulation)** | Full CRUD, blocked IPs, AI recommendations, TTL auto-expiration cleanup, verification, rollback, and loopback safeguard (`403` on `127.0.0.1`) |
| Windows Defender Firewall API (`netsh advfirewall`) | **Implemented (Gated)** | Requires Windows Admin + `FIREWALL_SIMULATION=false` + `FIREWALL_ENABLE_REAL=true` + confirmation phrase `APPLY WINDOWS FIREWALL RULE` |
| Autonomous Response & Authorization Queue | **Working (Safe Simulation)** | Safe simulation for process/file/network containment; Admin approval gate for firewall rule changes |
| VPKBIET Unnati Server Integration | **Placeholder Ready** | Env-driven HTTPS/Bearer client + audit log (`staged_placeholder`); awaiting IT admin server host & credentials |
| Dashboard UI (React + TypeScript + Material UI) | **Working** | Production build (`tsc -b && vite build`) passed; live HTTP `200` on `http://127.0.0.1:4173/` |
| NestJS Backend Build & Tests | **Working** | `9/9` Jest suites (`16/16` tests) passed; `nest build` succeeded; MongoDB `7.0.16` connected |
| One-Command Startup (`start-sentra.ps1`) | **Working** | Starts MongoDB 7, AI Engine, NestJS Backend, React Frontend, and Live Windows Endpoint Agent |
| Docker Compose Verification | **Pending Host Runtime** | Docker Desktop is not installed on `nlpcomp07` |
