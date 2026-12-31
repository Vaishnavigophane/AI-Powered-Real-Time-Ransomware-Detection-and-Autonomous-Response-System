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

export const incidents: Incident[] = [
  {
    id: "INC-4471",
    title: "Ransomware behavior on FIN-WKS-014",
    severity: "critical",
    status: "active",
    detectedAt: "2026-09-10 06:41:12",
    host: "FIN-WKS-014",
    vector: "Process injection → mass file encryption",
    confidence: 97,
    actionsTaken: ["Process terminated", "Host isolated", "Snapshot captured"],
    description:
      "A process spawned from a macro-enabled document began rapid sequential writes across user directories, consistent with encryption behavior. The AI model flagged the entropy signature within 4 seconds of onset.",
  },
  {
    id: "INC-4468",
    title: "Anomalous outbound beacon from DB-PROD-02",
    severity: "high",
    status: "investigating",
    detectedAt: "2026-09-10 05:58:03",
    host: "DB-PROD-02",
    vector: "C2 beaconing over DNS",
    confidence: 84,
    actionsTaken: ["Network isolated", "Alert escalated"],
    description:
      "Periodic DNS queries to a newly registered domain with high entropy subdomains were detected, matching known C2 beaconing patterns.",
  },
  {
    id: "INC-4460",
    title: "Credential dumping attempt on AD-DC-01",
    severity: "high",
    status: "contained",
    detectedAt: "2026-09-09 22:14:51",
    host: "AD-DC-01",
    vector: "LSASS memory access",
    confidence: 91,
    actionsTaken: ["Process terminated", "User session revoked"],
    description: "A non-standard process attempted to read LSASS process memory, a common precursor to credential theft.",
  },
  {
    id: "INC-4452",
    title: "Suspicious PowerShell encoded command",
    severity: "medium",
    status: "resolved",
    detectedAt: "2026-09-09 14:02:37",
    host: "HR-LT-221",
    vector: "Obfuscated script execution",
    confidence: 76,
    actionsTaken: ["Process terminated"],
    description: "A base64-encoded PowerShell command with obfuscated flags was executed from a user's temp directory.",
  },
  {
    id: "INC-4449",
    title: "Port scan from internal subnet",
    severity: "low",
    status: "resolved",
    detectedAt: "2026-09-09 09:47:19",
    host: "10.20.4.0/24",
    vector: "Internal reconnaissance",
    confidence: 62,
    actionsTaken: ["Logged, no action required"],
    description: "Sequential TCP connection attempts across a subnet range were observed, below the threshold for automatic response.",
  },
];

export interface FirewallEvent {
  id: string;
  time: string;
  source: string;
  destination: string;
  port: number;
  action: "blocked" | "allowed";
  reason: string;
}

export const firewallEvents: FirewallEvent[] = [
  { id: "FW-9931", time: "06:41:14", source: "192.168.4.14", destination: "185.220.101.9", port: 443, action: "blocked", reason: "Known C2 infrastructure (threat intel match)" },
  { id: "FW-9930", time: "06:39:02", source: "10.20.4.55", destination: "51.15.88.2", port: 8080, action: "blocked", reason: "Outbound to newly registered domain" },
  { id: "FW-9929", time: "06:12:47", source: "10.20.1.10", destination: "10.20.1.1", port: 53, action: "allowed", reason: "Standard DNS resolution" },
  { id: "FW-9928", time: "05:58:11", source: "10.20.2.02", destination: "94.142.241.12", port: 443, action: "blocked", reason: "DNS beaconing pattern" },
  { id: "FW-9927", time: "05:40:00", source: "10.20.1.44", destination: "140.82.121.4", port: 443, action: "allowed", reason: "Verified GitHub endpoint" },
];

export interface ResponseAction {
  id: string;
  time: string;
  action: string;
  target: string;
  trigger: string;
  outcome: "success" | "pending" | "pending_authorization" | "failed" | "rejected";
  incidentId: string;
}

export const responseActions: ResponseAction[] = [
  { id: "RA-2210", time: "06:41:13", action: "Process terminated", target: "svchost32.exe (PID 4821) on FIN-WKS-014", trigger: "Encryption entropy signature", outcome: "success", incidentId: "INC-4471" },
  { id: "RA-2209", time: "06:41:16", action: "Host isolated", target: "FIN-WKS-014", trigger: "Ransomware confidence ≥ 95%", outcome: "success", incidentId: "INC-4471" },
  { id: "RA-2208", time: "05:58:05", action: "Network isolated", target: "DB-PROD-02", trigger: "C2 beaconing detected", outcome: "success", incidentId: "INC-4468" },
  { id: "RA-2207", time: "22:14:53", action: "Session revoked", target: "svc_backup on AD-DC-01", trigger: "LSASS memory access", outcome: "success", incidentId: "INC-4460" },
  { id: "RA-2206", time: "14:02:39", action: "Process terminated", target: "powershell.exe (PID 2290) on HR-LT-221", trigger: "Obfuscated command pattern", outcome: "success", incidentId: "INC-4452" },
];

export interface NotificationItem {
  id: string;
  type: "ransomware" | "terminated" | "quarantined" | "isolated" | "blocked" | "resolved";
  message: string;
  time: string;
  severity: Severity;
}

export const notifications: NotificationItem[] = [
  { id: "N-1", type: "ransomware", message: "Ransomware detected on FIN-WKS-014", time: "2 min ago", severity: "critical" },
  { id: "N-2", type: "isolated", message: "FIN-WKS-014 isolated from network", time: "2 min ago", severity: "critical" },
  { id: "N-3", type: "terminated", message: "Malicious process terminated on FIN-WKS-014", time: "2 min ago", severity: "high" },
  { id: "N-4", type: "blocked", message: "Firewall blocked outbound connection to 185.220.101.9", time: "3 min ago", severity: "high" },
  { id: "N-5", type: "isolated", message: "DB-PROD-02 network isolated", time: "46 min ago", severity: "high" },
  { id: "N-6", type: "resolved", message: "INC-4452 marked resolved by S. Achebe", time: "3 hr ago", severity: "low" },
];

export const detectionEventsSeries = [
  { time: "00:00", events: 4 }, { time: "02:00", events: 2 }, { time: "04:00", events: 3 },
  { time: "06:00", events: 11 }, { time: "08:00", events: 6 }, { time: "10:00", events: 5 },
  { time: "12:00", events: 7 }, { time: "14:00", events: 9 }, { time: "16:00", events: 4 },
  { time: "18:00", events: 3 }, { time: "20:00", events: 2 }, { time: "22:00", events: 3 },
];

export const shapFeatures = [
  { feature: "File write rate (files/sec)", impact: 0.34, direction: "positive" as const },
  { feature: "Shannon entropy of writes", impact: 0.28, direction: "positive" as const },
  { feature: "Parent process reputation", impact: 0.19, direction: "positive" as const },
  { feature: "Process signed status", impact: 0.11, direction: "positive" as const },
  { feature: "Known-good hash match", impact: -0.08, direction: "negative" as const },
  { feature: "User active session", impact: 0.05, direction: "positive" as const },
  { feature: "Time since last patch", impact: 0.03, direction: "positive" as const },
];

export const liveEvents = [
  { id: "LE-1", time: "06:41:12", host: "FIN-WKS-014", message: "Process svchost32.exe began sequential encrypted writes to \\Users\\jchen\\Documents", severity: "critical" as Severity },
  { id: "LE-2", time: "06:41:13", host: "FIN-WKS-014", message: "AI model classified behavior as ransomware, confidence 97%", severity: "critical" as Severity },
  { id: "LE-3", time: "06:41:13", host: "FIN-WKS-014", message: "Response engine terminated PID 4821", severity: "high" as Severity },
  { id: "LE-4", time: "06:41:16", host: "FIN-WKS-014", message: "Host isolated from network by autonomous response policy", severity: "high" as Severity },
  { id: "LE-5", time: "06:39:02", host: "10.20.4.55", message: "Outbound connection to 51.15.88.2:8080 blocked by firewall", severity: "high" as Severity },
  { id: "LE-6", time: "06:12:47", host: "10.20.1.10", message: "Standard DNS resolution, no action taken", severity: "info" as Severity },
  { id: "LE-7", time: "05:58:03", host: "DB-PROD-02", message: "DNS beaconing pattern detected, confidence 84%", severity: "high" as Severity },
  { id: "LE-8", time: "05:40:00", host: "10.20.1.44", message: "Outbound connection to verified endpoint allowed", severity: "info" as Severity },
];
