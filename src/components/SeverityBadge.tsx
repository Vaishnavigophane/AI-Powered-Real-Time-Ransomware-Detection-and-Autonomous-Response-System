export type Severity = "critical" | "high" | "medium" | "low" | "info";

const map: Record<Severity, { label: string; classes: string; dot: string }> = {
  critical: { label: "Critical", classes: "bg-danger-soft text-danger border-danger/30", dot: "bg-danger" },
  high: { label: "High", classes: "bg-warn-soft text-warn border-warn/30", dot: "bg-warn" },
  medium: { label: "Medium", classes: "bg-info-soft text-info border-info/30", dot: "bg-info" },
  low: { label: "Low", classes: "bg-safe-soft text-safe border-safe/30", dot: "bg-safe" },
  info: { label: "Info", classes: "bg-base-700 text-ink-400 border-base-600", dot: "bg-ink-500" },
};

export default function SeverityBadge({ severity }: { severity: Severity }) {
  const s = map[severity];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-medium ${s.classes}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}
