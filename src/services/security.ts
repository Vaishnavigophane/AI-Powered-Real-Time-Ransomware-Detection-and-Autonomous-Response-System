import { firewallEvents, responseActions, shapFeatures } from "../data/mock";
import { apiRequest, withFallback } from "./api";

export const getFirewallEvents = () => withFallback(apiRequest("/firewall/events"), firewallEvents);
export const getResponseActions = () => withFallback(apiRequest("/response/actions"), responseActions);
export const getShapExplanation = (incidentId: string) => withFallback(apiRequest(`/explainability/${incidentId}`), { incidentId, features: shapFeatures });
export const askAssistant = (message: string, incidentId?: string) =>
  apiRequest<{ answer: string; sources: string[]; confidence: number }>("/assistant/chat", {
    method: "POST",
    body: JSON.stringify({ message, incidentId }),
  });
