import { Bell } from "lucide-react";
import Dropdown from "./Dropdown";
import { notifications } from "../data/mock";
import type { Severity } from "./SeverityBadge";

const dot: Record<Severity, string> = {
  critical: "bg-danger", high: "bg-warn", medium: "bg-info", low: "bg-safe", info: "bg-ink-500",
};

export default function NotificationsPanel() {
  return (
    <Dropdown
      trigger={
        <button className="relative flex h-8 w-8 items-center justify-center rounded text-ink-400 hover:bg-base-800 hover:text-ink-200">
          <Bell size={16} />
          <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-danger" />
        </button>
      }
    >
      <div className="flex items-center justify-between border-b border-base-600 px-4 py-3">
        <p className="text-sm font-semibold text-ink-100">Notifications</p>
        <span className="text-xs text-ink-500">{notifications.length} recent</span>
      </div>
      <div className="max-h-96 overflow-y-auto">
        {notifications.map((n) => (
          <div key={n.id} className="flex gap-2.5 border-b border-base-700 px-4 py-3 last:border-b-0 hover:bg-base-700/40">
            <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${dot[n.severity]}`} />
            <div>
              <p className="text-[13px] text-ink-200">{n.message}</p>
              <p className="mt-0.5 text-[11px] text-ink-700">{n.time}</p>
            </div>
          </div>
        ))}
      </div>
    </Dropdown>
  );
}
