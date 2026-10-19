import { liveEvents } from "../data/mock";
import type { Severity } from "../components/SeverityBadge";
import { apiRequest, withFallback } from "./api";

export interface LiveEvent {
  id: string;
  time: string;
  host: string;
  message: string;
  severity: Severity;
  source?: string;
  sourceType?: "real" | "simulation" | "seed";
}

interface BackendEvent {
  eventId: string;
  timestamp: string;
  host: string;
  message: string;
  severity: Severity;
  source?: string;
  sourceType?: "real" | "simulation" | "seed";
}

export async function getMonitoringEvents() {
  const data = await withFallback(apiRequest<BackendEvent[]>("/monitoring/events"), []);
  return data.length
    ? data.map((e) => ({
        id: e.eventId,
        time: e.timestamp.slice(11, 19),
        host: e.host,
        message: e.message,
        severity: e.severity,
        source: e.source,
        sourceType: e.sourceType,
      }))
    : liveEvents;
}

export function connectSecurityEvents(onEvent: (event: unknown) => void) {
  const url = import.meta.env.VITE_WS_URL ?? "ws://localhost:3000/ws/security-events";
  const socket = new WebSocket(url);
  socket.onmessage = (message) => onEvent(message.data);
  return () => socket.close();
}
