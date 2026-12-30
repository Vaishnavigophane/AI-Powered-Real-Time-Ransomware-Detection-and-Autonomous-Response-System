import { useEffect, useState } from "react";
import { Badge, Box, Button, Divider, IconButton, Popover, Stack, Typography } from "@mui/material";
import NotificationsOutlinedIcon from "@mui/icons-material/NotificationsOutlined";
import DoneAllIcon from "@mui/icons-material/DoneAll";
import type { Severity } from "./SeverityBadge";
import { apiRequest } from "../services/api";
import { connectSecurityEvents } from "../services/monitoring";

interface NotificationItem {
  notificationId: string;
  message: string;
  severity: Severity;
  timestamp: string;
  read: boolean;
}

const dotColor: Record<Severity, string> = {
  critical: "#E5484D",
  high: "#DB9B2A",
  medium: "#2F80ED",
  low: "#1C9F6C",
  info: "#718894",
};

export default function NotificationsPanel() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    apiRequest<NotificationItem[]>("/notifications")
      .then((rows) => { if (!cancelled) setNotifications(rows); })
      .catch(() => undefined);
    const disconnect = connectSecurityEvents((message) => {
      const msg = message as { event?: string; payload?: NotificationItem };
      if (msg.event === "notification:new" && msg.payload?.notificationId) {
        setNotifications((current) =>
          current.some((n) => n.notificationId === msg.payload!.notificationId)
            ? current
            : [msg.payload!, ...current].slice(0, 100),
        );
      }
    });
    return () => { cancelled = true; disconnect(); };
  }, []);

  async function markRead(id: string) {
    await apiRequest(`/notifications/${id}/read`, { method: "PATCH" }).catch(() => undefined);
    setNotifications((rows) => rows.map((row) => (row.notificationId === id ? { ...row, read: true } : row)));
  }

  async function markAllRead() {
    const unread = notifications.filter((n) => !n.read);
    await Promise.all(unread.map((n) => apiRequest(`/notifications/${n.notificationId}/read`, { method: "PATCH" }).catch(() => undefined)));
    setNotifications((rows) => rows.map((row) => ({ ...row, read: true })));
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <>
      <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label="Notifications" sx={{ border: "1px solid", borderColor: "divider", borderRadius: 1.5 }}>
        <Badge badgeContent={unreadCount} color="error" max={9}>
          <NotificationsOutlinedIcon fontSize="small" />
        </Badge>
      </IconButton>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { width: 340, maxHeight: 420, mt: 1, border: "1px solid", borderColor: "divider" } } }}
      >
        <Stack direction="row" sx={{ px: 2, py: 1.5, alignItems: "center", justifyContent: "space-between" }}>
          <Box>
            <Typography variant="subtitle2">Notifications</Typography>
            <Typography variant="caption" color="text.secondary">{unreadCount} unread</Typography>
          </Box>
          {unreadCount > 0 && (
            <Button size="small" startIcon={<DoneAllIcon fontSize="small" />} onClick={() => void markAllRead()}>
              Mark all read
            </Button>
          )}
        </Stack>
        <Divider />
        <Box sx={{ maxHeight: 330, overflowY: "auto" }}>
          {notifications.map((n) => (
            <Box
              key={n.notificationId}
              onClick={() => !n.read && void markRead(n.notificationId)}
              sx={{
                display: "flex",
                gap: 1.25,
                px: 2,
                py: 1.25,
                cursor: n.read ? "default" : "pointer",
                opacity: n.read ? 0.65 : 1,
                borderBottom: "1px solid #EEF4F6",
                "&:hover": { bgcolor: "action.hover" },
              }}
            >
              <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: dotColor[n.severity] ?? dotColor.info, mt: 0.75, flexShrink: 0 }} />
              <Box>
                <Typography variant="body2" sx={{ fontSize: 12.5 }}>{n.message}</Typography>
                <Typography variant="caption" sx={{ fontFamily: '"IBM Plex Mono", monospace', color: "text.secondary" }}>
                  {n.timestamp.replace("T", " ").slice(0, 19)}
                </Typography>
              </Box>
            </Box>
          ))}
          {notifications.length === 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ p: 3, textAlign: "center" }}>
              No notifications yet.
            </Typography>
          )}
        </Box>
      </Popover>
    </>
  );
}
