import type { Severity } from "../components/SeverityBadge";

export interface Incident {
  id: string;
  title: string;
  severity: Severity;
  status: "active" | "contained" | "resolved" | "investigating";
  detectedAt: string;
  host: string;
  vector: string;
  confidence?: number;
  modelScore?: number;
  riskLevel?: string;
  modelVersion?: string;
  sourceType?: "real" | "simulation" | "seed";
  assignedUser?: string;
  actionsTaken: string[];
  description: string;
}

export interface FirewallEvent {
  id: string;
  time: string;
  source: string;
  destination: string;
  port: number;
  action: "blocked" | "allowed";
  reason: string;
}

export interface ResponseAction {
  id: string;
  time: string;
  action: string;
  target: string;
  trigger: string;
  outcome: "success" | "pending" | "pending_authorization" | "failed" | "rejected";
  incidentId: string;
}

export interface NotificationItem {
  id: string;
  type: "ransomware" | "terminated" | "quarantined" | "isolated" | "blocked" | "resolved";
  message: string;
  time: string;
  severity: Severity;
}
