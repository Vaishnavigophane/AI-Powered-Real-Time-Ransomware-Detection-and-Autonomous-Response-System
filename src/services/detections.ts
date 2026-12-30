import { apiRequest } from './api';
import type { Severity } from '../components/SeverityBadge';

export interface DetectionRecord {
  detectionId: string;
  host: string;
  model: string;
  modelVersion?: string;
  prediction: string;
  riskLevel?: string;
  modelScore?: number;
  threatType: string;
  severity: Severity;
  timestamp: string;
  sourceType?: "real" | "simulation" | "seed";
}

export function getDetections() {
  return apiRequest<DetectionRecord[]>('/detection?limit=200');
}
