import { incidents } from "../data/mock";
import type { Incident } from "../data/mock";
import { apiRequest, withFallback } from "./api";

interface BackendIncident {
  incidentId: string;
  title: string;
  description: string;
  severity: Incident["severity"];
  status: Incident["status"] | "false_positive";
  threatType: string;
  confidence: number;
  detectedAt: string;
  affectedHost: string;
  responseActions: string[];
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
    actionsTaken: i.responseActions,
    description: i.description,
  };
}

export async function getIncidents() {
  const data = await withFallback(apiRequest<BackendIncident[]>("/incidents"), []);
  return data.length ? data.map(mapIncident) : incidents;
}

export async function getIncident(id: string) {
  const data = await withFallback(apiRequest<BackendIncident>(`/incidents/${id}`), undefined as unknown as BackendIncident);
  return data ? mapIncident(data) : incidents.find((i) => i.id === id) ?? incidents[0];
}
