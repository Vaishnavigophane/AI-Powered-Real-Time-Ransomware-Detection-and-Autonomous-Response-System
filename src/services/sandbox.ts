import { apiRequest } from "./api";

export type SandboxScenario =
  | "benign_office"
  | "suspicious_burst"
  | "ransomware_encryption_sim"
  | "exfiltration_c2_sim";

export interface SandboxRunRecord {
  runId: string;
  scenario: SandboxScenario;
  scenarioDescription?: string;
  targetName: string;
  host: string;
  status: "completed" | "failed";
  simulation: boolean;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  summary: {
    filesCreated?: number;
    filesModified?: number;
    filesDeleted?: number;
    filesRenamed?: number;
    extensionChanges?: number;
    ransomNoteDropped?: boolean;
    avgEntropyDelta?: number;
    maxEntropy?: number;
    processEvents?: number;
    networkEvents?: number;
    suspiciousIpCount?: number;
  };
  features: Record<string, unknown>;
  networkSummary: Array<{
    ip: string;
    port: number;
    domain?: string;
    count: number;
    totalBytesOut: number;
    suspicious: boolean;
  }>;
  isolation: {
    isolatedWorkspace: boolean;
    workspacePath: string;
    cleanedUp: boolean;
    pathTraversalBlocked: boolean;
    filesOutsideWorkspace: number;
    hostNetworkSocketsOpened: number;
    hostProcessesModified: number;
    personalFilesAccessed: number;
    passed: boolean;
  };
  aiAnalysis?: {
    prediction?: string;
    modelScore?: number;
    scoringMode?: string;
    modelTrained?: boolean;
    modelVersion?: string;
    riskLevel?: string;
    severity?: string;
    explanation?: string;
    recommendedResponse?: string;
    contributingFeatures?: Array<{
      feature: string;
      value: unknown;
      impact: number;
      note?: string;
    }>;
  };
  threatScore?: number;
  riskLevel?: string;
  scoringMode?: string;
  incidentId?: string;
  detectionId?: string;
  recommendationIds?: string[];
  responseActionIds?: string[];
}

export interface SandboxEventRecord {
  eventId: string;
  runId: string;
  category: "file" | "process" | "network";
  eventType: string;
  severity: "critical" | "high" | "medium" | "low" | "info";
  message: string;
  metadata: Record<string, unknown>;
  simulated: boolean;
  timestamp: string;
}

export const getSandboxRuns = (limit = 30) =>
  apiRequest<SandboxRunRecord[]>(`/sandbox/runs?limit=${limit}`);

export const getSandboxRunDetail = (runId: string) =>
  apiRequest<{ run: SandboxRunRecord; events: SandboxEventRecord[] }>(`/sandbox/runs/${runId}`);

export const getSandboxEvents = (category?: "file" | "process" | "network", limit = 150) => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (category) params.set("category", category);
  return apiRequest<SandboxEventRecord[]>(`/sandbox/events?${params.toString()}`);
};

export const runSandboxScenario = (payload: {
  scenario: SandboxScenario;
  fileCount?: number;
  targetName?: string;
  autoRespond?: boolean;
}) =>
  apiRequest<{
    run: SandboxRunRecord;
    aiAnalysis: Record<string, unknown>;
    incidentId?: string;
    recommendationIds: string[];
    responseActionIds: string[];
  }>("/sandbox/run", {
    method: "POST",
    body: JSON.stringify(payload),
  });
