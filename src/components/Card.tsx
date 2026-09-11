import type { ReactNode } from "react";

interface Props {
  children: ReactNode;
  className?: string;
  accent?: "danger" | "warn" | "safe" | "info" | "accent" | "none";
  title?: string;
  action?: ReactNode;
}

const accentBorder: Record<string, string> = {
  danger: "border-l-2 border-l-danger",
  warn: "border-l-2 border-l-warn",
  safe: "border-l-2 border-l-safe",
  info: "border-l-2 border-l-info",
  accent: "border-l-2 border-l-accent",
  none: "",
};

export default function Card({ children, className = "", accent = "none", title, action }: Props) {
  return (
    <div className={`rounded-md border border-base-600 bg-base-800 ${accentBorder[accent]} ${className}`}>
      {title && (
        <div className="flex items-center justify-between border-b border-base-600 px-4 py-3">
          <h3 className="text-[13px] font-medium text-ink-400">{title}</h3>
          {action}
        </div>
      )}
      <div className="p-4">{children}</div>
    </div>
  );
}
