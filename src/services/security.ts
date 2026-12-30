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

export interface FirewallRuleItem {
  ruleId: string;
  name: string;
  action: "block" | "allow";
  target: string;
  enabled: boolean;
  reason: string;
  createdAt?: string;
}

export interface RagStatus {
  langchain: boolean;
  faiss: boolean;
  indexedDocuments?: number;
  embeddingBackend?: string;
  llamaModel?: string;
  ollamaUrl?: string;
  llamaAvailable: boolean;
  llamaState?: string;
  knowledgeSources?: string[];
}

export interface AssistantResponse {
  answer: string;
  sources: string[];
  confidence: number;
  provider: string;
  llamaUsed?: boolean;
  llamaState?: string;
  retrievedChunks?: Array<{ source: string; excerpt: string }>;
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
  return rows.map((e) => ({
    id: e.eventId,
    time: e.timestamp.slice(11, 19),
    timestamp: e.timestamp,
    source: e.source,
    destination: e.destination,
    port: e.port,
    action: e.action,
    reason: `${e.reason}${e.simulation ? " (simulation)" : ""}`,
  }));
}

export const getFirewallStatus = () =>
  apiRequest<{ enabled: boolean; mode: string; simulation: boolean }>("/firewall/status");

export const getFirewallRules = () => apiRequest<FirewallRuleItem[]>("/firewall/rules");

export const createFirewallRule = (payload: { name: string; action: "block" | "allow"; target: string; reason: string; enabled?: boolean }) =>
  apiRequest<{ rule: FirewallRuleItem }>("/firewall/rules", { method: "POST", body: JSON.stringify(payload) });

export const updateFirewallRule = (ruleId: string, payload: { enabled?: boolean; name?: string; reason?: string }) =>
  apiRequest<FirewallRuleItem>(`/firewall/rules/${ruleId}`, { method: "PATCH", body: JSON.stringify(payload) });

export const deleteFirewallRule = (ruleId: string) =>
  apiRequest<{ deleted: boolean; ruleId: string }>(`/firewall/rules/${ruleId}`, { method: "DELETE" });

export const blockFirewallTarget = (payload: { ip: string; port?: number; reason: string; createRule?: boolean }) =>
  apiRequest<ApiFirewallEvent>("/firewall/block", { method: "POST", body: JSON.stringify(payload) });

export const unblockFirewallTarget = (payload: { ip: string; port?: number; reason: string }) =>
  apiRequest<ApiFirewallEvent>("/firewall/unblock", { method: "POST", body: JSON.stringify(payload) });

export async function getResponseActions() {
  const rows = await apiRequest<ApiResponseAction[]>("/response/actions");
  return rows.map((a) => ({
    id: a.actionId,
    time: a.startedAt.slice(11, 19),
    timestamp: a.startedAt,
    action: a.actionType.replaceAll("_", " "),
    target: a.target,
    trigger: `${a.reason}${a.simulation ? " (simulation)" : ""}`,
    outcome: a.status,
    incidentId: a.incidentId ?? "unlinked",
  }));
}

export const executeResponseAction = (payload: {
  incidentId?: string;
  actionType: "terminate_process" | "quarantine_file" | "block_network" | "isolate_endpoint" | "create_firewall_rule" | "notify_user";
  target: string;
  reason: string;
}) => apiRequest<ApiResponseAction>("/response/execute", { method: "POST", body: JSON.stringify(payload) });

export const getShapExplanation = (incidentId: string) => apiRequest(`/explainability/${incidentId}`);

export const getRagStatus = () => apiRequest<RagStatus>("/assistant/status");

export const askAssistant = (message: string, incidentId?: string) =>
  apiRequest<AssistantResponse>("/assistant/chat", { method: "POST", body: JSON.stringify({ message, incidentId }) });
