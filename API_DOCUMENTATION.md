# Sentra AI — API Documentation

Interactive Swagger docs when backend is running: **http://127.0.0.1:3000/api/docs**  
Python AI Engine Swagger docs: **http://127.0.0.1:8000/docs**

## Authentication
- `POST /api/auth/login` — returns JWT `accessToken` + user profile.
- Protected user routes require `Authorization: Bearer <token>`.
- Endpoint agent / simulator ingest routes require `x-agent-token: <AGENT_API_TOKEN>`.

## Core Endpoints
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Live status of MongoDB, AI Engine, PyTorch, Sklearn, SHAP, FAISS, Llama 3.1, and Firewall mode |
| `GET` | `/api/dashboard/summary` | JWT | Real MongoDB counts separating live vs simulated firewall blocks & actions + file event count |
| `GET` | `/api/monitoring/events` | JWT | Filtered live security events |
| `POST` | `/api/monitoring/events` | `x-agent-token` | Ingest file/process/network/simulator events |
| `GET` | `/api/monitoring/snapshot` | JWT | Latest OS snapshot (windows, files, processes, networks, outbound connections) |
| `POST` | `/api/monitoring/snapshot` | `x-agent-token` | Submit OS snapshot |
| `GET` | `/api/detection` | Analyst/Admin | Stored threat detections |
| `POST` | `/api/detection/analyze` | `x-agent-token` | Analyze live 15-feature telemetry window (`sentra-live-behavioral-engine`) |
| `POST` | `/api/detection/mlran/analyze` | Analyst/Admin | Run PyTorch MLP or Scikit-learn ExtraTrees on MLRan sample/features |
| `GET` | `/api/incidents` | JWT | List incidents |
| `GET` | `/api/explainability/:incidentId` | JWT | SHAP / attribution explanation for incident |
| `GET` | `/api/firewall/status` | JWT | Detailed firewall provider & admin status |
| `GET` | `/api/firewall/rules` | JWT | List rules with TTL, `expiresAt`, and `enforcementStatus` |
| `POST` | `/api/firewall/rules` | Admin | Create rule (supports `ttlSeconds`) |
| `POST` | `/api/firewall/rules/:id/rollback` | Analyst/Admin | Roll back active rule |
| `GET` | `/api/firewall/rules/:id/verify` | JWT | Verify rule state |
| `POST` | `/api/firewall/cleanup-expired` | Analyst/Admin | Expire and clean up TTL rules |
| `POST` | `/api/firewall/emergency-rollback` | Admin | Disable all active Sentra-created rules |
| `GET` | `/api/firewall/blocked-ips` | JWT | Aggregated blocked IPs |
| `GET` | `/api/firewall/recommendations` | JWT | AI-generated block recommendations |
| `POST` | `/api/firewall/recommendations/:id/approve` | Admin | Approve recommendation |
| `POST` | `/api/firewall/evaluate-connections` | Analyst/Admin | Score outbound connections via AI engine |
| `POST` | `/api/sandbox/run` | Analyst/Admin | Run isolated synthetic sandbox scenario |
| `GET` | `/api/sandbox/runs` | JWT | List sandbox runs |
| `GET` | `/api/sandbox/events` | JWT | List sandbox file/process/network events |
| `GET` | `/api/response/actions` | JWT | List autonomous response actions |
| `POST` | `/api/response/execute` | Analyst/Admin | Execute/queue response action |
| `POST` | `/api/response/actions/:id/authorize` | Admin | Authorize pending response action |
| `POST` | `/api/response/actions/:id/reject` | Admin | Reject pending response action |
| `POST` | `/api/assistant/chat` | Analyst/Admin | LangChain + FAISS + Ollama `llama3.1` RAG Q&A |
| `GET` | `/api/unnati/status` | JWT | VPKBIET Unnati Server integration status |
| `POST` | `/api/unnati/test-connection` | Analyst/Admin | Placeholder-safe connection test |
| `POST` | `/api/unnati/sync-report` | Analyst/Admin | Stage/sync incident report |
| `GET` | `/api/logs` | Analyst/Admin | MongoDB audit logs |
