# Sentra AI — Final Verification Report

**Date:** 2027-01-01  
**Base Commit:** `b1821bc` (GitHub `main`)  
**Host Verified On:** `nlpcomp07` (Windows 11, 15.7 GB RAM, Node.js `v26.15.1`, Python `3.13.0`, MongoDB `7.0.16`, Ollama `v0.40.26`)

---

## 1. Demo / Seed Records Removed
A full MongoDB backup was saved **before** cleanup at:
`C:\Users\admin\.gemini\antigravity\scratch\sentra-mongo-backup\backup_1798762881688.json`

Cleanup script created & executed: `backend/scripts/clean-demo-data.js`

| Collection | Demo Records Removed | Remaining Real / Test Records |
| --- | ---: | ---: |
| `incidents` | `2` (`INC-4471`, `INC-4468`) | `15` |
| `securityevents` | `3` (`LE-1`, `LE-2`, `LE-7`) | `6,376` |
| `threatdetections` | `2` (`mock-behavioral-detector`) | `670` |
| `firewallrules` | `1` (`FWR-1`) | `7` |
| `firewallevents` | `2` (`FW-9931`, `FW-9929`) | `20` |
| `responseactions` | `1` (`RA-2210`) | `33` |
| `shapexplanations` | `1` (`INC-4471`) | `15` |
| `notifications` | `1` (`N-1`) | `15` |
| `systemlogs` | `1` (`Seed data loaded`) | `91` |

Also removed all dead dummy arrays from `src/data/mock.ts` (file now contains **TypeScript interfaces only**).  
Unnati Server remains **completely removed** from the frontend UI (`Sidebar.tsx`, `App.tsx`, `Dashboard.tsx`, deleted `UnnatiServer.tsx` & `services/unnati.ts`).

---

## 2. Training Datasets & Models Preserved
All dataset files (`5.9 MB`) and trained artifacts (`9.7 MB`) were preserved untouched:

- **Dataset (`ai-engine/datasets/mlran/`):** MLRan (Zenodo `23403681`, CC BY 4.0, MD5 verified) — `4,880` samples, `64` ransomware families, `483` RFE features.
- **PyTorch MLP (`mlran-pytorch-mlp-v1.pt`):** Held-out test (`n=975`): **97.85%** acc · **0.9968** ROC-AUC · **2.35%** FPR (`Input × Gradient` attribution).
- **Scikit-learn ExtraTrees (`mlran-ransomware-v1.joblib`):** 5-fold CV **98.95%**; held-out test (`n=975`): **97.23%** acc · **0.9956** ROC-AUC · **3.53%** FPR (**SHAP `TreeExplainer`**).
- **Live Endpoint Detector (`sentra-live-behavioral-v1`):** `ai-engine/app/live_detector.py` — performs continuous live inference on 10-second `sentra.behavior.v1` OS windows using behavioral rules, cross-domain correlation (`CORR-ENC-01`, `CORR-NET-01`), and per-host rolling z-score anomaly detection. Clearly separated from the MLRan benchmark models (never substitutes MLRan dataset rows for live telemetry).
- **Local LLM + RAG:** Ollama `llama3.1:latest` (`http://127.0.0.1:11434`) + LangChain + FAISS (`8` indexed MITRE/NIST/CISA docs).

---

## 3. Monitoring Sources Active
- **File Monitoring (`Watchdog`):** Active on configured directories + `Sentra_Test_Sandbox` with Shannon entropy and suspicious extension checks.
- **Process Monitoring (`psutil`):** Active (real PID, name, CPU %, memory MB, open windows/tabs, opened user files).
- **Network Monitoring (`psutil`):** Active for outbound connections (`externalConnections`). Optional `Scapy` packet capture requires Npcap + Windows Administrator privileges.

---

## 4. Safeguards & Automated Defensive Response
- **Incident Deduplication:** `DetectionService.createSafeDecisionFlow()` correlates repeat high-risk/critical detections for the same `host` + `threatType` within a 60-second window and appends to the existing incident timeline instead of creating duplicate incidents.
- **Protected / Reserved IP Allowlist:** `isProtectedOrReservedIp()` in `firewall.provider.ts` blocks live firewall rule creation targeting loopback (`127.0.0.0/8`, `::1`, `localhost`), private LAN (`10.0.0.0/8`, `192.168.0.0/16`, `172.16.0.0/12`), link-local (`169.254.0.0/16`), multicast (`224.0.0.0/4`), broadcast (`255.255.255.255`), and RFC 5737 documentation ranges (`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`).
- **Sentra-Owned Rule Prefixing:** Every live add/delete operation is strictly prefixed with `SentraBlock_` / `SentraAllow_`.
- **Automatic Response Mode:** Simulation mode is active by default (`FIREWALL_SIMULATION=true`, `RESPONSE_SIMULATION=true`). High-risk/critical detections automatically create the `Incident`, `ShapExplanation`, `FirewallRecommendation`, simulated `FirewallEvent`, and `ResponseAction` records in MongoDB.

---

## 5. Verification Results
- **Live Firewall Tested?** **No** — intentionally kept in simulation mode because this terminal is non-elevated (`IsAdmin: False`). All live safeguards (`isProtectedOrReservedIp`, confirmation phrase `APPLY WINDOWS FIREWALL RULE`, `SentraBlock_`/`SentraAllow_` prefixing, readback verification, emergency rollback) are implemented and unit-tested.
- **Backend Jest Suite:** `9/9` suites (`17/17` tests) passing (including new protected/reserved IP refusal test).
- **Backend Build:** `nest build` exited `0`.
- **Frontend Build:** `tsc -b && vite build` succeeded.
- **End-to-End Trace Verified:** `SentraSafeSimulator` → Watchdog → NestJS → MongoDB → `sentra-live-behavioral-v1` (`DET-7F8DEF56`, `High Risk`, `0.7033`) → MLRan Sklearn + SHAP (`cryptxxx`, `score=1.0`) & PyTorch MLP (`score=1.0`) → `INC-E01BD538` → `FWRQ-1C1F2558` → Dashboard real separated live/sim counts.
- **Database Persistence:** Verified across MongoDB restarts and cleanup; backup retained.

---

## 6. Known Limitations
1. Real Windows Defender Firewall writes require running `enable-live-firewall.ps1` from an **Administrator** PowerShell terminal + confirmation phrase.
2. Optional `Scapy` DNS sniffing requires Npcap + Windows Administrator privileges.
3. Docker Compose requires WSL 2 + Docker Desktop (not installed on `nlpcomp07`).
4. Optional 15-feature live-window ML model (`detector.py`) is not trained because no labeled 10-second live window CSV dataset is provided.
