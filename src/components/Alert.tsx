import type { ReactNode } from "react";
import { AlertTriangle, Info, CheckCircle2, ShieldAlert } from "lucide-react";

type Kind = "danger" | "warn" | "info" | "safe";

const styles: Record<Kind, { classes: string; icon: ReactNode }> = {
  danger: { classes: "bg-danger-soft border-danger/30 text-ink-200", icon: <ShieldAlert size={16} className="text-danger shrink-0 mt-0.5" /> },
  warn: { classes: "bg-warn-soft border-warn/30 text-ink-200", icon: <AlertTriangle size={16} className="text-warn shrink-0 mt-0.5" /> },
  info: { classes: "bg-info-soft border-info/30 text-ink-200", icon: <Info size={16} className="text-info shrink-0 mt-0.5" /> },
  safe: { classes: "bg-safe-soft border-safe/30 text-ink-200", icon: <CheckCircle2 size={16} className="text-safe shrink-0 mt-0.5" /> },
};

export default function Alert({ kind, title, children }: { kind: Kind; title: string; children?: ReactNode }) {
  const s = styles[kind];
  return (
    <div className={`flex gap-2.5 rounded-md border px-3.5 py-3 text-sm ${s.classes}`}>
      {s.icon}
      <div>
        <p className="font-medium text-ink-100">{title}</p>
        {children && <p className="mt-0.5 text-ink-400">{children}</p>}
      </div>
    </div>
  );
}
