import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import Dropdown from "./Dropdown";
import type { Severity } from "./SeverityBadge";
import { apiRequest } from "../services/api";

interface NotificationItem { notificationId: string; message: string; severity: Severity; timestamp: string; read: boolean }

const dot: Record<Severity, string> = {
  critical: "bg-danger", high: "bg-warn", medium: "bg-info", low: "bg-safe", info: "bg-ink-500",
};

export default function NotificationsPanel() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    apiRequest<NotificationItem[]>("/notifications").then(setNotifications)
      .catch(() => setError("Notifications unavailable"));
  }, []);
  async function markRead(id: string) {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: "PATCH" });
      setNotifications((rows) => rows.map((row) => row.notificationId === id ? { ...row, read: true } : row));
    } catch {
      setError("Could not mark notification as read");
    }
  }
  return (
    <Dropdown
      trigger={
        <button className="relative flex h-8 w-8 items-center justify-center rounded text-ink-400 hover:bg-base-800 hover:text-ink-200">
          <Bell size={16} />
          {notifications.some((notification) => !notification.read) && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-danger" />}
        </button>
      }
    >
      <div className="flex items-center justify-between border-b border-base-600 px-4 py-3">
        <p className="text-sm font-semibold text-ink-100">Notifications</p>
        <span className="text-xs text-ink-500">{notifications.filter((item) => !item.read).length} unread</span>
      </div>
      {error && <p role="alert" className="px-4 py-2 text-xs text-danger">{error}</p>}
      <div className="max-h-96 overflow-y-auto">
        {notifications.map((n) => (
          <button key={n.notificationId} onClick={() => !n.read && markRead(n.notificationId)} className="flex w-full gap-2.5 border-b border-base-700 px-4 py-3 text-left last:border-b-0 hover:bg-base-700/40">
            <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${dot[n.severity]}`} />
            <div className={n.read ? "opacity-60" : ""}>
              <p className="text-[13px] text-ink-200">{n.message}</p>
              <p className="mt-0.5 text-[11px] text-ink-700">{n.timestamp}</p>
            </div>
          </button>
        ))}
        {notifications.length === 0 && !error && <p className="px-4 py-3 text-xs text-ink-500">No notifications.</p>}
      </div>
    </Dropdown>
  );
}
