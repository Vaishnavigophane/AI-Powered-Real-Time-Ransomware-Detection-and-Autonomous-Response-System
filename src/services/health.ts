import { apiRequest } from './api';

export interface SystemHealth {
  status: string;
  mongodb: string;
  aiEngine: string;
  responseMode: string;
  firewallMode: string;
  timestamp: string;
}

export function getSystemHealth() {
  return apiRequest<SystemHealth>('/health');
}
