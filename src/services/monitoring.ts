import type { Severity } from "../components/SeverityBadge";
import { apiRequest } from "./api";
import { io } from "socket.io-client";

export interface LiveEvent {
  id: string;
  time: string;
  host: string;
  message: string;
  severity: Severity;
  source?: string;
  sourceType?: "real" | "simulation" | "seed";
  endpointId?: string;
  timestamp?: string;
}

interface BackendEvent {
  eventId: string;
  timestamp: string;
  host: string;
  message: string;
  severity: Severity;
  source?: string;
  sourceType?: "real" | "simulation" | "seed";
  endpointId?: string;
}

export async function getMonitoringEvents() {
  const data = await apiRequest<BackendEvent[]>("/monitoring/events");
  return data.map((e) => ({
        id: e.eventId,
        time: e.timestamp.slice(11, 19),
        host: e.host,
        message: e.message,
        severity: e.severity,
        source: e.source,
        sourceType: e.sourceType,
        endpointId: e.endpointId,
        timestamp: e.timestamp,
      }));
}

export function connectSecurityEvents(onEvent: (event: unknown) => void, onStatus?: (connected: boolean) => void) {
  const url = import.meta.env.VITE_WS_URL ?? "ws://localhost:3000/ws/security-events";
  const endpoint = new URL(url);
  endpoint.protocol = endpoint.protocol === "wss:" ? "https:" : "http:";
  const socket = io(endpoint.toString(), {
    transports: ["websocket"],
    auth: (callback) => callback({ token: localStorage.getItem("sentra_access_token") }),
  });
  socket.on("connect", () => onStatus?.(true));
  socket.on("disconnect", () => onStatus?.(false));
  for (const event of ["security:event", "threat:detected", "incident:created", "incident:updated", "firewall:event", "response:started", "response:completed", "notification:new"]) {
    socket.on(event, (payload) => onEvent({ event, payload }));
  }
  socket.on("disconnect", (reason) => {
    if (reason === "io server disconnect" && localStorage.getItem("sentra_access_token")) {
      window.setTimeout(() => socket.connect(), 1000);
    }
  });
  return () => { socket.close(); };
}
