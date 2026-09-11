# Sentra — AI Security Operations Console

A 12-screen security operations app: Login, Dashboard, Live Monitoring, Threat
Detection, Incidents, Incident Detail, Firewall, Autonomous Response, SHAP
Explainability, AI Security Assistant, Reports/Logs, and Settings — built on a
shared design system and component library so every screen reads as one
product.

Stack: **React 19 + TypeScript + Vite + Tailwind CSS + React Router**, with
an **Electron** shell wired up and ready to run as a desktop app.

## Run it in VS Code (web preview)

1. Open this folder in VS Code.
2. In the integrated terminal:
   ```bash
   npm install
   npm run dev
   ```
3. Open the printed `http://localhost:5173` URL. Vite hot-reloads on save.

## Run it as a desktop app (Electron)

```bash
npm install
npm run electron:dev
```
This starts Vite and opens the same UI in a native window
(`electron/main.cjs`). To build an installable app:
```bash
npm run electron:build
```
Packaged output lands in `release/`.

## Project structure

```
src/
  components/      shared UI kit: Button, Card, Table, SeverityBadge,
                    StatusIndicator, Modal, Tooltip, Dropdown, Tabs, Alert,
                    EmptyState, Input, Select, Sidebar, Header, Layout,
                    NotificationsPanel
  pages/            one file per screen (see list above)
  data/mock.ts       mock incidents, firewall events, response actions,
                      SHAP feature data — swap for real API calls
  App.tsx            routes
  index.css          design tokens applied (fonts, scrollbars, focus states)
electron/
  main.cjs           Electron main process
  preload.cjs        contextBridge — extend this as you wire up real IPC
tailwind.config.js   color, type, radius, shadow tokens
```

## Design system

- **Color** — deep navy base (`base-900` `#0B1220` → `base-800`), an
  indigo-violet accent (`#6E7BFF`) reserved for interactivity and
  AI-related surfaces, and four semantic colors for status: `safe`
  (muted emerald), `warn` (amber), `danger` (muted red), `info` (steel
  blue). Severity and status always map to the same color everywhere in
  the app — a critical incident is the same red on the dashboard, the
  incident list, and the detail page.
- **Type** — IBM Plex Sans for UI text and headings, IBM Plex Mono for
  anything that's data: IDs, hosts, IPs, timestamps, log lines. Both are
  self-hosted via `@fontsource` so the Electron app works fully offline.
- **Layout** — persistent left sidebar + header with live system-status
  indicators, dense content area. Left-aligned, borders over shadows —
  built for fast scanning, the way an operator reads a console, not a
  marketing page.
- **Components** — every screen is built from the same `Card`, `Table`,
  `SeverityBadge`, `Button`, `Tabs`, `Alert`, etc. Change a token once in
  `tailwind.config.js` and it propagates everywhere.

## Wiring up real data

Everything currently reads from `src/data/mock.ts`. To connect it to your
actual LLM+RAG backend (Llama 3.1 / LangChain / FAISS) and detection
pipeline:

- Replace the mock arrays with `fetch`/WebSocket calls (a `services/`
  folder next to `data/` is a natural place for this).
- `AIAssistant.tsx`'s `send()` function is where you'd call your RAG
  endpoint instead of the canned responses — stream the answer in and
  keep populating the `sources` array from whatever your retriever
  returns, so the references panel keeps working as-is.
- `LiveMonitoring.tsx` is set up to poll/tick already; swap the `setInterval`
  for a WebSocket subscription to your event stream.
- `preload.cjs` is where you'd expose any native/IPC calls (e.g. reading
  local agent logs) to the renderer safely.

No invented analytics or capabilities beyond what's listed above are
implied anywhere in the UI copy — empty/loading states are included on the
table component and ready to extend to the rest.
