import { apiRequest } from "./api";

interface ApiFirewallEvent {
  eventId: string;
  timestamp: string;
  source: string;
  destination: string;
  port: number;
  action: "blocked" | "allowed";
  reason: string;
  simulation: boolean;
}

interface ApiResponseAction {
  actionId: string;
  startedAt: string;
  actionType: string;
  target: string;
  reason: string;
  status: "success" | "pending" | "failed";
  incidentId?: string;
  simulation: boolean;
}

export async function getFirewallEvents() {
  const rows = await apiRequest<ApiFirewallEvent[]>("/firewall/events");
  return rows.map((e) => ({ id: e.eventId, time: e.timestamp.slice(11, 19), timestamp: e.timestamp, source: e.source, destination: e.destination, port: e.port, action: e.action, reason: `${e.reason}${e.simulation ? " (simulation)" : ""}` }));
}

export const getFirewallStatus = () => apiRequest<{ enabled: boolean; mode: string; simulation: boolean }>("/firewall/status");

export async function getResponseActions() {
  const rows = await apiRequest<ApiResponseAction[]>("/response/actions");
  return rows.map((a) => ({ id: a.actionId, time: a.startedAt.slice(11, 19), action: a.actionType.replaceAll("_", " "), target: a.target, trigger: `${a.reason}${a.simulation ? " (simulation)" : ""}`, outcome: a.status, incidentId: a.incidentId ?? "unlinked" }));
}
export const getShapExplanation = (incidentId: string) => apiRequest(`/explainability/${incidentId}`);
export const askAssistant = (message: string, incidentId?: string) =>
  apiRequest<{ answer: string; sources: string[]; confidence: number; provider: string }>("/assistant/chat", {
    method: "POST",
    body: JSON.stringify({ message, incidentId }),
  });
