import { apiRequest } from "./api";

export interface UnnatiSyncLogItem {
  syncId: string;
  operation: "connection_test" | "report_sync";
  status: "staged_placeholder" | "success" | "skipped_disabled" | "failed";
  targetSummary: string;
  message: string;
  timestamp: string;
}

export interface UnnatiStatusResponse {
  institution: string;
  program: string;
  enabled: boolean;
  configured: boolean;
  status: "placeholder_disabled" | "placeholder_missing_host" | "configured_ready";
  server: {
    protocol: string;
    host: string;
    port: number;
    healthPath: string;
    syncPath: string;
  };
  authentication: {
    mode: string;
    apiKeyConfigured: boolean;
    campusVpnRequired: boolean;
  };
  capabilities: {
    centralizedMonitoring: string;
    incidentReportStorage: string;
    remoteBackendOrAiHosting: string;
    localSandboxIsolation: string;
  };
  securityPolicy: string;
  recentSyncs: UnnatiSyncLogItem[];
}

export const getUnnatiStatus = () => apiRequest<UnnatiStatusResponse>("/unnati/status");

export const testUnnatiConnection = () =>
  apiRequest<{ ok: boolean; mode: string; log: UnnatiSyncLogItem }>("/unnati/test-connection", {
    method: "POST",
    body: JSON.stringify({}),
  });

export const syncUnnatiReport = (payload?: { incidentId?: string; note?: string }) =>
  apiRequest<{ synced: boolean; mode: string; log: UnnatiSyncLogItem }>("/unnati/sync-report", {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
