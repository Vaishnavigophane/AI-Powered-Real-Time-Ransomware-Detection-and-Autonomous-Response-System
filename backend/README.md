# Sentra Security Backend

Backend foundation for the final-year project: **AI-Powered Real-Time Ransomware Detection and Autonomous Response System**.

The existing React/Electron frontend is preserved. This backend provides REST APIs, Socket.IO events, MongoDB persistence, Swagger docs, JWT authentication, safe firewall/response simulation, and a Python AI engine integration point.

## Architecture

React/Electron frontend calls `http://localhost:3000/api` and listens to `/ws/security-events`.

NestJS stores operational data in MongoDB and calls the Python AI engine at `AI_ENGINE_URL` for detection and SHAP-compatible explanations. Llama 3.1, LangChain, FAISS, and Windows Defender Firewall integrations are represented by clean provider boundaries and safe mock implementations until real providers are configured.

## Prerequisites

- Node.js 22+
- MongoDB 7+ or Docker
- Python 3.12+ for local AI engine

## Environment

Copy `.env.example` to `.env` and replace all placeholder secrets. Docker Compose requires a strong JWT secret, an agent token, and MongoDB credentials. Use URL-safe random values for MongoDB credentials because the Compose URI embeds them.

```bash
PORT=3000
MONGODB_URI=mongodb://localhost:27017/sentra_security
JWT_SECRET=replace-with-at-least-32-random-bytes
AGENT_API_TOKEN=replace-with-a-long-random-agent-token
MONGO_ROOT_USERNAME=sentra_admin
MONGO_ROOT_PASSWORD=replace-with-a-long-url-safe-random-password
FIREWALL_SIMULATION=true
RESPONSE_SIMULATION=true
AI_ENGINE_URL=http://localhost:8000
LLM_PROVIDER=mock
```

Never use the example JWT secret in a real deployment.

## Install And Run

```bash
cd security-ai-app/backend
npm install
npm run build
npm run seed
npm run start:dev
```

Swagger is available at:

```text
http://localhost:3000/api/docs
```

Health check:

```bash
curl http://localhost:3000/api/health
```

The seed command no longer deletes collections. It inserts sample records only when their stable identifiers are absent. Set `INITIAL_ADMIN_USERNAME`, `INITIAL_ADMIN_EMAIL`, and `INITIAL_ADMIN_PASSWORD` before running it to create the first administrator. Public registration always creates a Viewer.

## Python AI Engine

```bash
cd security-ai-app/ai-engine
python -m venv .venv
.venv/Scripts/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Endpoints:

- `GET /health`
- `POST /analyze`
- `POST /explain`

No trained model is committed. The service returns HTTP 503 for analysis until a reviewed model artifact exists. See `ai-engine/DATASET.md` and run `python train_model.py <reviewed-canonical.csv>` only after documenting a dataset mapping to `sentra.behavior.v1`.

## Docker

From `security-ai-app/backend`:

```bash
docker compose up --build
```

Services:

- `backend` on `3000`
- `mongodb` on `27017`
- `ai-engine` on `8000`

## REST API

Main routes:

- `POST /api/auth/login`
- `POST /api/auth/register`
- `GET /api/auth/me`
- `GET /api/dashboard/summary`
- `GET /api/dashboard/threat-statistics`
- `GET /api/dashboard/recent-incidents`
- `GET /api/monitoring/events`
- `POST /api/monitoring/events`
- `GET /api/detection`
- `POST /api/detection/analyze`
- `GET /api/incidents`
- `GET /api/incidents/:id`
- `POST /api/incidents`
- `PATCH /api/incidents/:id`
- `DELETE /api/incidents/:id`
- `GET /api/firewall/status`
- `GET /api/firewall/rules`
- `POST /api/firewall/block`
- `POST /api/firewall/unblock`
- `POST /api/response/execute`
- `GET /api/response/actions`
- `GET /api/explainability/:incidentId`
- `POST /api/assistant/chat`
- `GET /api/reports`
- `GET /api/logs`
- `GET /api/notifications`
- `PATCH /api/notifications/:id/read`
- `GET /api/settings`
- `PATCH /api/settings`
- `GET /api/health`

## WebSocket Events

Connect with an authenticated Socket.IO client to:

```text
http://localhost:3000/ws/security-events
```

Emitted events:

- `security:event`
- `threat:detected`
- `incident:created`
- `incident:updated`
- `firewall:event`
- `response:started`
- `response:completed`
- `notification:new`

## Simulation Modes

Both dangerous areas are safe by default:

- `FIREWALL_SIMULATION=true`
- `RESPONSE_SIMULATION=true`

In simulation mode the backend records actions and emits events, but does not change Windows firewall rules, terminate processes, delete files, quarantine files, or isolate hosts.

## Frontend Connection

The frontend can use:

```text
VITE_API_URL=http://localhost:3000/api
VITE_WS_URL=ws://localhost:3000/ws/security-events
```

The frontend API client surfaces service errors instead of silently replacing failed requests with mock data. Several untouched UI areas remain outside the supported live workflows.

## Tests

```bash
npm test
```

Focused tests cover detection provider storage, firewall simulation, autonomous response simulation, and SHAP fallback behavior.
