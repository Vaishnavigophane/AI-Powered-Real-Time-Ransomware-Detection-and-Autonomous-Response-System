import { Chip } from "@mui/material";

export type Severity = "critical" | "high" | "medium" | "low" | "info";

const map: Record<Severity, { label: string; color: "error" | "warning" | "info" | "success" | "default" }> = {
  critical: { label: "Critical", color: "error" },
  high: { label: "High", color: "warning" },
  medium: { label: "Medium", color: "info" },
  low: { label: "Low", color: "success" },
  info: { label: "Info", color: "default" },
};

export default function SeverityBadge({ severity }: { severity: Severity }) {
  const cfg = map[severity] ?? map.info;
  return <Chip size="small" label={cfg.label} color={cfg.color} variant="outlined" sx={{ fontSize: 11, height: 22 }} />;
}
