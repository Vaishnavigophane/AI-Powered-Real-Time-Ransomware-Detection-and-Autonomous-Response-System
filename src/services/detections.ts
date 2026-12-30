import { apiRequest } from "./api";
import type { Severity } from "../components/SeverityBadge";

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
  contributingFeatures?: Array<{
    feature: string;
    value?: number;
    impact?: number;
    shapValue?: number;
    category?: string;
    direction?: string;
  }>;
}

export interface EvalMetrics {
  samples: number;
  benign_count: number;
  ransomware_count: number;
  accuracy: number;
  precision_macro: number;
  recall_macro: number;
  f1_macro: number;
  precision_ransomware: number;
  recall_ransomware: number;
  f1_ransomware: number;
  false_positive_rate: number;
  false_negative_rate: number;
  roc_auc: number;
  confusion_matrix: number[][];
  true_negatives: number;
  false_positives: number;
  false_negatives: number;
  true_positives: number;
}

export interface MlranModelInfo {
  ready: boolean;
  modelVersion: string | null;
  selectedModel?: string | null;
  featureVersion?: string | null;
  featureCount?: number;
  availableSamples?: number;
  message?: string;
  dataset?: { name: string; zenodoRecord: string; doi: string; license: string; source: string };
  metrics?: {
    feature_count: number;
    feature_groups: Record<string, number>;
    family_count: number;
    year_range: number[];
    split_samples: { train: number; train_benign: number; train_ransomware: number; test: number; test_benign: number; test_ransomware: number };
    held_out_test: EvalMetrics;
    top_global_features: Array<{ id: string; name: string; category: string; importance: number }>;
    method: string;
  };
}

export interface PytorchModelInfo {
  ready: boolean;
  modelVersion: string | null;
  framework?: string;
  architecture?: string;
  featureCount?: number;
  metrics?: {
    best_epoch: number;
    epochs_run: number;
    held_out_test: EvalMetrics;
  };
}

export interface MlranSample {
  sampleId: number;
  trueLabel: "ransomware" | "benign";
  family: string;
  ransomwareType: string;
  year: string;
  sha256Prefix: string;
  avDetections: string;
  activeFeatureCount: number;
  split: string;
}

export interface MlranAnalysisResponse {
  detection: DetectionRecord;
  analysis: {
    prediction: "ransomware" | "benign";
    modelScore: number;
    scoreMeaning: string;
    riskLevel: string;
    threatType: string;
    severity: Severity;
    contributingFeatures: Array<{
      featureId?: string;
      feature: string;
      category?: string;
      value: number;
      impact: number;
      shapValue: number;
      direction: string;
    }>;
    attributionMethod?: string;
    categoryBreakdown: Record<string, number>;
    activeFeatureCount: number;
    totalFeatureCount: number;
    recommendedResponse: string;
    modelVersion: string;
    selectedModel?: string;
    framework?: string;
    host: string;
    sampleMetadata?: MlranSample | null;
  };
  autonomousOutcome?: {
    incident?: { incidentId: string; status: string; title: string };
    firewallRule?: { ruleId: string; target: string; action: string } | null;
    firewallEvent?: { eventId: string; destination: string; action: string };
    responseAction?: { actionId: string; actionType: string; target: string; status: string } | null;
  } | null;
}

export function getDetections() {
  return apiRequest<DetectionRecord[]>("/detection?limit=200");
}

export function getMlranInfo() {
  return apiRequest<MlranModelInfo>("/detection/mlran/info");
}

export function getPytorchInfo() {
  return apiRequest<PytorchModelInfo>("/detection/pytorch/info");
}

export function getMlranSamples() {
  return apiRequest<MlranSample[]>("/detection/mlran/samples");
}

export function analyzeMlranSample(payload: {
  sampleId: number;
  host?: string;
  sourceType?: "real" | "simulation";
  triggerAutonomousResponse?: boolean;
  engine?: "sklearn" | "pytorch";
}) {
  return apiRequest<MlranAnalysisResponse>("/detection/mlran/analyze", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
