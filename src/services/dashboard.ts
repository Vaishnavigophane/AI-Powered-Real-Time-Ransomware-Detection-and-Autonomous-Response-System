import { apiRequest } from "./api";

export interface DashboardSummary {
  activeIncidents: number;
  totalThreats: number;
  criticalThreats: number;
  blockedThreats: number;
  verifiedLiveBlocks?: number;
  simulatedBlocks?: number;
  quarantinedFiles: number;
  autonomousActions: number;
  executedLiveActions?: number;
  simulatedActions?: number;
  fileEvents?: number;
}

export function getDashboardSummary() {
  return apiRequest<DashboardSummary>("/dashboard/summary");
}

export function getThreatStatistics() {
  return apiRequest<Array<{ time: string; events: number }>>("/dashboard/threat-statistics");
}
