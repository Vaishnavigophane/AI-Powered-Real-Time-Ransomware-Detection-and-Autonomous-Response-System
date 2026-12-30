import { apiRequest } from "./api";

export interface SystemHealth {
  status: string;
  mongodb: string;
  aiEngine: string;
  mlranModelReady?: boolean;
  pytorchModelReady?: boolean;
  windowModelReady?: boolean;
  shapReady?: boolean;
  langchainReady?: boolean;
  faissReady?: boolean;
  llamaAvailable?: boolean;
  aiModelVersion?: string | null;
  aiDataset?: string | null;
  firewallApi?: string;
  responseMode: string;
  firewallMode: string;
  timestamp: string;
}

export function getSystemHealth() {
  return apiRequest<SystemHealth>("/health");
}
