import { incidents, detectionEventsSeries, responseActions } from "../data/mock";
import { apiRequest, withFallback } from "./api";

export function getDashboardSummary() {
  return withFallback(
    apiRequest("/dashboard/summary"),
    {
      activeIncidents: incidents.filter((i) => i.status === "active" || i.status === "investigating").length,
      totalThreats: incidents.length,
      criticalThreats: incidents.filter((i) => i.severity === "critical").length,
      blockedThreats: 14,
      quarantinedFiles: 0,
      autonomousActions: responseActions.length,
    },
  );
}

export function getThreatStatistics() {
  return withFallback(apiRequest<typeof detectionEventsSeries>("/dashboard/threat-statistics"), detectionEventsSeries);
}
