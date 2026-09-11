import type { ReactNode } from "react";

export default function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
      <div className="mb-1 text-ink-700">{icon}</div>
      <p className="text-sm font-medium text-ink-200">{title}</p>
      <p className="max-w-xs text-sm text-ink-500">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
