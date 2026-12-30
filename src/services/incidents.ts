import type { Incident } from "../data/mock";
import { apiRequest } from "./api";

interface BackendIncident {
  incidentId: string;
  title: string;
  description: string;
  severity: Incident["severity"];
  status: Incident["status"] | "false_positive";
  threatType: string;
  confidence?: number;
  modelScore?: number;
  riskLevel?: string;
  modelVersion?: string;
  sourceType?: "real" | "simulation" | "seed";
  detectedAt: string;
  affectedHost: string;
  responseActions: string[];
  assignedUser?: string;
}

function mapIncident(i: BackendIncident): Incident {
  return {
    id: i.incidentId,
    title: i.title,
    severity: i.severity,
    status: i.status === "false_positive" ? "resolved" : i.status,
    detectedAt: i.detectedAt,
    host: i.affectedHost,
    vector: i.threatType,
    confidence: i.confidence,
    modelScore: i.modelScore,
    riskLevel: i.riskLevel,
    modelVersion: i.modelVersion,
    sourceType: i.sourceType,
    assignedUser: i.assignedUser,
    actionsTaken: i.responseActions,
    description: i.description,
  };
}

export function updateIncidentStatus(id: string, status: Incident["status"]) {
  return apiRequest<BackendIncident>(`/incidents/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  }).then(mapIncident);
}

export async function getIncidents() {
  const data = await apiRequest<BackendIncident[]>("/incidents");
  return data.map(mapIncident);
}

export async function getIncident(id: string) {
  const data = await apiRequest<BackendIncident | null>(`/incidents/${id}`);
  return data ? mapIncident(data) : undefined;
}
