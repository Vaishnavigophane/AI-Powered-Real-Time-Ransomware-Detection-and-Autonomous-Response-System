import { apiRequest } from "./api";

export const REAL_FIREWALL_CONFIRMATION_PHRASE = "APPLY WINDOWS FIREWALL RULE";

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

export interface FirewallStatusDetailed {
  enabled: boolean;
  mode: string;
  simulation: boolean;
  providerApi?: string;
  platform?: string;
  isWindows?: boolean;
  isAdministrator?: boolean;
  enableRealEnv?: boolean;
  confirmationRequired?: boolean;
  confirmationPhrase?: string;
  activeBlockRules?: number;
  totalRules?: number;
  blockedEvents?: number;
  allowedEvents?: number;
  pendingRecommendations?: number;
}

export interface FirewallRuleItem {
  ruleId: string;
  name: string;
  action: "block" | "allow";
  target: string;
  port?: number;
  enabled: boolean;
  reason: string;
  ttlSeconds?: number;
  expiresAt?: string;
  enforcementStatus?: "verified_simulated" | "verified_live" | "expired_cleaned" | "rolled_back" | "failed";
  rolledBackAt?: string;
  rollbackReason?: string;
  createdAt?: string;
}

export interface BlockedIpItem {
  ip: string;
  ruleId?: string;
  ruleName?: string;
  port: number;
  reason: string;
  blockedCount: number;
  lastSeen: string;
  simulation: boolean;
  status: "active_rule" | "historical_block";
}

export interface FirewallRecommendationItem {
  recommendationId: string;
  ip: string;
  port: number;
  domain?: string;
  threatScore: number;
  severity: "critical" | "high" | "medium" | "low";
  reason: string;
  recommendedRuleName: string;
  status: "pending" | "approved_simulated" | "approved_live" | "dismissed";
  requiresAuthorizationForRealFirewall: boolean;
  incidentId?: string;
  sandboxRunId?: string;
  decidedBy?: string;
  decidedAt?: string;
  createdAtIso: string;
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
  status: "success" | "pending" | "pending_authorization" | "failed" | "rejected";
  incidentId?: string;
  simulation: boolean;
  requiresAuthorization?: boolean;
  threatScore?: number;
  explanation?: string;
  firewallRecommendationId?: string;
  authorizedBy?: string;
  authorizedAt?: string;
  result?: string;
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
  apiRequest<FirewallStatusDetailed>("/firewall/status");

export const getFirewallRules = () => apiRequest<FirewallRuleItem[]>("/firewall/rules");

export const getBlockedIps = () => apiRequest<BlockedIpItem[]>("/firewall/blocked-ips");

export const getFirewallRecommendations = () =>
  apiRequest<FirewallRecommendationItem[]>("/firewall/recommendations");

export const evaluateFirewallConnections = (payload: {
  connections: Array<{ ip: string; port?: number; domain?: string; count?: number; bytesOut?: number; suspicious?: boolean }>;
  incidentId?: string;
  sandboxRunId?: string;
}) =>
  apiRequest<{
    connections: Array<Record<string, unknown>>;
    recommendations: Array<Record<string, unknown>>;
    createdRecommendations: FirewallRecommendationItem[];
    maxThreatScore: number;
    suspiciousCount: number;
  }>("/firewall/evaluate-connections", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const approveFirewallRecommendation = (
  recommendationId: string,
  payload?: { confirmRealFirewall?: boolean; confirmationPhrase?: string; note?: string },
) =>
  apiRequest<{ recommendation: FirewallRecommendationItem; event: ApiFirewallEvent }>(
    `/firewall/recommendations/${recommendationId}/approve`,
    { method: "POST", body: JSON.stringify(payload ?? {}) },
  );

export const dismissFirewallRecommendation = (recommendationId: string, note?: string) =>
  apiRequest<FirewallRecommendationItem>(`/firewall/recommendations/${recommendationId}/dismiss`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });

export const createFirewallRule = (payload: {
  name: string;
  action: "block" | "allow";
  target: string;
  port?: number;
  reason: string;
  enabled?: boolean;
  ttlSeconds?: number;
  confirmRealFirewall?: boolean;
  confirmationPhrase?: string;
}) =>
  apiRequest<{ rule: FirewallRuleItem }>("/firewall/rules", { method: "POST", body: JSON.stringify(payload) });

export const rollbackFirewallRule = (
  ruleId: string,
  payload?: { reason?: string; confirmRealFirewall?: boolean; confirmationPhrase?: string },
) =>
  apiRequest<{ rule: FirewallRuleItem; rolledBack: boolean }>(`/firewall/rules/${ruleId}/rollback`, {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });

export const verifyFirewallRule = (ruleId: string) =>
  apiRequest<{
    ruleId: string;
    target: string;
    port: number;
    enabled: boolean;
    enforcementStatus: string;
    simulation: boolean;
    expiresAt: string | null;
    expired: boolean;
    verifiedAt: string;
  }>(`/firewall/rules/${ruleId}/verify`);

export const cleanupExpiredFirewallRules = () =>
  apiRequest<{ cleanedCount: number; ruleIds: string[] }>("/firewall/cleanup-expired", {
    method: "POST",
    body: JSON.stringify({}),
  });

export const updateFirewallRule = (
  ruleId: string,
  payload: {
    enabled?: boolean;
    name?: string;
    reason?: string;
    confirmRealFirewall?: boolean;
    confirmationPhrase?: string;
  },
) =>
  apiRequest<FirewallRuleItem>(`/firewall/rules/${ruleId}`, { method: "PATCH", body: JSON.stringify(payload) });

export const deleteFirewallRule = (
  ruleId: string,
  confirmRealFirewall?: boolean,
  confirmationPhrase?: string,
) => {
  const qs = new URLSearchParams();
  if (confirmRealFirewall) qs.set("confirmRealFirewall", "true");
  if (confirmationPhrase) qs.set("confirmationPhrase", confirmationPhrase);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<{ deleted: boolean; ruleId: string }>(`/firewall/rules/${ruleId}${suffix}`, {
    method: "DELETE",
  });
};

export const blockFirewallTarget = (payload: {
  ip: string;
  port?: number;
  reason: string;
  createRule?: boolean;
  ttlSeconds?: number;
  confirmRealFirewall?: boolean;
  confirmationPhrase?: string;
}) =>
  apiRequest<ApiFirewallEvent>("/firewall/block", { method: "POST", body: JSON.stringify(payload) });

export const unblockFirewallTarget = (payload: {
  ip: string;
  port?: number;
  reason: string;
  confirmRealFirewall?: boolean;
  confirmationPhrase?: string;
}) =>
  apiRequest<ApiFirewallEvent>("/firewall/unblock", { method: "POST", body: JSON.stringify(payload) });

export async function getResponseActions() {
  const rows = await apiRequest<ApiResponseAction[]>("/response/actions");
  return rows.map((a) => ({
    id: a.actionId,
    time: a.startedAt.slice(11, 19),
    timestamp: a.startedAt,
    action: a.actionType.replaceAll("_", " "),
    actionType: a.actionType,
    target: a.target,
    trigger: `${a.reason}${a.simulation ? " (simulation)" : ""}`,
    outcome: a.status,
    incidentId: a.incidentId ?? "unlinked",
    requiresAuthorization: Boolean(a.requiresAuthorization),
    threatScore: a.threatScore,
    explanation: a.explanation,
    result: a.result,
    authorizedBy: a.authorizedBy,
  }));
}

export const executeResponseAction = (payload: {
  incidentId?: string;
  actionType:
    | "terminate_process"
    | "quarantine_file"
    | "block_network"
    | "isolate_network"
    | "isolate_endpoint"
    | "create_firewall_rule"
    | "notify_user";
  target: string;
  reason: string;
  requiresAuthorization?: boolean;
  threatScore?: number;
  explanation?: string;
}) => apiRequest<ApiResponseAction>("/response/execute", { method: "POST", body: JSON.stringify(payload) });

export const authorizeResponseAction = (actionId: string, note?: string) =>
  apiRequest<ApiResponseAction>(`/response/actions/${actionId}/authorize`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });

export const rejectResponseAction = (actionId: string, note?: string) =>
  apiRequest<ApiResponseAction>(`/response/actions/${actionId}/reject`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });

export const getShapExplanation = (incidentId: string) => apiRequest(`/explainability/${incidentId}`);

export const getRagStatus = () => apiRequest<RagStatus>("/assistant/status");

export const askAssistant = (message: string, incidentId?: string) =>
  apiRequest<AssistantResponse>("/assistant/chat", { method: "POST", body: JSON.stringify({ message, incidentId }) });
