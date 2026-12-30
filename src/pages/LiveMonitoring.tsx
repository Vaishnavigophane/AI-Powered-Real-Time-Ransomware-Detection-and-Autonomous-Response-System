import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Grid,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from "@mui/material";
import PauseIcon from "@mui/icons-material/Pause";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import WifiIcon from "@mui/icons-material/Wifi";
import TabIcon from "@mui/icons-material/Tab";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import MemoryIcon from "@mui/icons-material/Memory";
import FiberManualRecordIcon from "@mui/icons-material/FiberManualRecord";
import Layout from "../components/Layout";
import SeverityBadge from "../components/SeverityBadge";
import StatusIndicator from "../components/StatusIndicator";
import { connectSecurityEvents, getMonitoringEvents, getMonitoringSnapshots } from "../services/monitoring";
import type { EndpointSnapshot, LiveEvent } from "../services/monitoring";
import { getSystemHealth } from "../services/health";
import type { SystemHealth } from "../services/health";

export default function LiveMonitoring() {
  const [tab, setTab] = useState("windows");
  const [paused, setPaused] = useState(false);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [snapshots, setSnapshots] = useState<EndpointSnapshot[]>([]);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [nextEvents, nextSnapshots, nextHealth] = await Promise.all([
          getMonitoringEvents(),
          getMonitoringSnapshots().catch(() => []),
          getSystemHealth(),
        ]);
        if (!cancelled) {
          setEvents(nextEvents);
          if (nextSnapshots.length) setSnapshots(nextSnapshots);
          setHealth(nextHealth);
          setError("");
        }
      } catch {
        if (!cancelled) setError("Monitoring data or health could not be loaded from Sentra API.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    if (paused) return () => { cancelled = true; };
    const interval = window.setInterval(() => { void load(); }, 5000);
    return () => { cancelled = true; window.clearInterval(interval); };
  }, [paused]);

  useEffect(() => {
    if (paused) return;
    return connectSecurityEvents((value) => {
      const message = value as { event?: string; payload?: unknown };
      if (message.event === "monitoring:snapshot" && message.payload) {
        const snap = message.payload as EndpointSnapshot;
        setSnapshots((cur) => {
          const others = cur.filter((s) => s.endpointId !== snap.endpointId);
          return [snap, ...others];
        });
        return;
      }
      if (message.event === "security:event" && message.payload) {
        const item = message.payload as {
          eventId?: string;
          timestamp?: string;
          host?: string;
          message?: string;
          severity?: LiveEvent["severity"];
          source?: string;
          sourceType?: LiveEvent["sourceType"];
          endpointId?: string;
        };
        const next: LiveEvent = {
          id: item.eventId ?? `event-${Date.now()}`,
          time: item.timestamp?.slice(11, 19) ?? new Date().toLocaleTimeString(),
          timestamp: item.timestamp ?? new Date().toISOString(),
          host: item.host ?? "Sentra",
          message: item.message ?? "Security event",
          severity: item.severity ?? "info",
          source: item.source,
          sourceType: item.sourceType,
          endpointId: item.endpointId,
        };
        setEvents((current) => [next, ...current].slice(0, 200));
      }
    }, setConnected);
  }, [paused]);

  const activeSnap = snapshots[0];
  const primaryNet = activeSnap?.networks.find((n) => n.ssid) ?? activeSnap?.networks[0];

  const eventsPerMinute = useMemo(() => {
    const cutoff = Date.now() - 60_000;
    return events.filter((event) => event.timestamp && Date.parse(event.timestamp) >= cutoff).length;
  }, [events]);

  return (
    <Layout title="Live monitoring" description="Open tabs & apps, opened file types, connected Wi-Fi/network, and real-time endpoint events">
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card sx={{ height: "100%" }}>
            <CardContent>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.5 }}>
                <WifiIcon fontSize="small" color="primary" />
                <Typography variant="caption" color="text.secondary">Connected network</Typography>
              </Stack>
              {primaryNet ? (
                <>
                  <Typography variant="subtitle1" noWrap sx={{ fontWeight: 600 }}>
                    {primaryNet.ssid ? `${primaryNet.ssid} (${primaryNet.signal || "Wi-Fi"})` : primaryNet.adapter}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>
                    {primaryNet.ipv4} · {primaryNet.type}
                  </Typography>
                </>
              ) : (
                <Typography variant="body2" color="text.secondary">Waiting for agent snapshot…</Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card sx={{ height: "100%" }}>
            <CardContent>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.5 }}>
                <TabIcon fontSize="small" color="info" />
                <Typography variant="caption" color="text.secondary">Open windows &amp; tabs</Typography>
              </Stack>
              <Typography variant="h5">{activeSnap ? activeSnap.openWindows.length : 0}</Typography>
              <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
                {activeSnap?.openWindows.find((w) => w.active)?.title ?? "No active window reported yet"}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card sx={{ height: "100%" }}>
            <CardContent>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.5 }}>
                <DescriptionOutlinedIcon fontSize="small" color="warning" />
                <Typography variant="caption" color="text.secondary">Opened user files</Typography>
              </Stack>
              <Typography variant="h5">{activeSnap ? activeSnap.openedFiles.length : 0}</Typography>
              <Typography variant="caption" color="text.secondary">
                {activeSnap ? `${activeSnap.externalConnections.length} external connections` : "Start agent.py"}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card sx={{ height: "100%" }}>
            <CardContent>
              <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", mb: 0.5 }}>
                <Typography variant="caption" color="text.secondary">Events / min</Typography>
                <StatusIndicator label={connected ? "Live" : "Offline"} state={connected ? "active" : "degraded"} />
              </Stack>
              <Typography variant="h5">{loading ? "…" : eventsPerMinute}</Typography>
              <Typography variant="caption" color="text.secondary">
                {activeSnap ? `Host: ${activeSnap.host}` : health?.aiEngine ?? "Ready"}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Card>
        <CardHeader
          title={activeSnap ? `Endpoint Telemetry — ${activeSnap.host}` : "Endpoint Telemetry"}
          subheader={activeSnap ? `Last snapshot: ${activeSnap.observedAt.replace("T", " ").slice(0, 19)} UTC` : "Run endpoint-agent/agent.py on your laptop to stream live tabs, open files, and Wi-Fi details"}
          action={
            <Button
              size="small"
              variant="outlined"
              startIcon={paused ? <PlayArrowIcon /> : <PauseIcon />}
              onClick={() => setPaused((v) => !v)}
            >
              {paused ? "Resume" : "Pause"}
            </Button>
          }
        />
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: "1px solid", borderColor: "divider" }}>
          <Tab value="windows" label={`Open windows & tabs (${activeSnap?.openWindows.length ?? 0})`} />
          <Tab value="files" label={`Opened files & types (${activeSnap?.openedFiles.length ?? 0})`} />
          <Tab value="processes" label={`Working processes (${activeSnap?.topProcesses.length ?? 0})`} />
          <Tab value="network" label={`Connected networks (${activeSnap?.networks.length ?? 0})`} />
          <Tab value="stream" label={`Event stream (${events.length})`} />
        </Tabs>

        {tab === "windows" && (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>State</TableCell>
                  <TableCell>Application</TableCell>
                  <TableCell>Window / Browser Tab Title</TableCell>
                  <TableCell>PID</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(activeSnap?.openWindows ?? []).map((w, idx) => (
                  <TableRow key={`${w.pid}-${idx}`} hover>
                    <TableCell>
                      <Chip size="small" color={w.active ? "success" : "default"} label={w.active ? "Active" : "Open"} sx={{ height: 22 }} />
                    </TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace', fontWeight: 500 }}>{w.processName}</TableCell>
                    <TableCell>{w.title}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{w.pid}</TableCell>
                  </TableRow>
                ))}
                {(activeSnap?.openWindows.length ?? 0) === 0 && (
                  <TableRow><TableCell colSpan={4} align="center" sx={{ py: 4, color: "text.secondary" }}>Waiting for agent snapshot (restart agent.py to stream open windows &amp; tabs).</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {tab === "files" && (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>File Name</TableCell>
                  <TableCell>File Type</TableCell>
                  <TableCell>Opened By</TableCell>
                  <TableCell>Path</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(activeSnap?.openedFiles ?? []).map((f, idx) => (
                  <TableRow key={`${f.path}-${idx}`} hover>
                    <TableCell sx={{ fontWeight: 500 }}>{f.fileName}</TableCell>
                    <TableCell><Chip size="small" variant="outlined" color="primary" label={`${f.fileType} (${f.extension})`} /></TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{f.processName} ({f.pid})</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 11.5, color: "text.secondary" }}>{f.path}</TableCell>
                  </TableRow>
                ))}
                {(activeSnap?.openedFiles.length ?? 0) === 0 && (
                  <TableRow><TableCell colSpan={4} align="center" sx={{ py: 4, color: "text.secondary" }}>No user files currently held open by processes (file create/modify/rename events still appear in Event stream).</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {tab === "processes" && (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Process</TableCell>
                  <TableCell>PID</TableCell>
                  <TableCell>CPU %</TableCell>
                  <TableCell>Memory (MB)</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(activeSnap?.topProcesses ?? []).map((p) => (
                  <TableRow key={p.pid} hover>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace', fontWeight: 500 }}>
                      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <MemoryIcon fontSize="small" color="action" />
                        <span>{p.name}</span>
                      </Stack>
                    </TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{p.pid}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{p.cpuPercent.toFixed(1)}%</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{p.memoryMb.toFixed(1)} MB</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {tab === "network" && (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Adapter</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell>Wi-Fi SSID / Signal</TableCell>
                  <TableCell>IPv4 Address</TableCell>
                  <TableCell>Speed</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(activeSnap?.networks ?? []).map((n) => (
                  <TableRow key={n.adapter} hover>
                    <TableCell sx={{ fontWeight: 500 }}>{n.adapter}</TableCell>
                    <TableCell><Chip size="small" color={n.type === "Wi-Fi" ? "primary" : "default"} label={n.type} /></TableCell>
                    <TableCell>{n.ssid ? `${n.ssid} · ${n.signal ?? ""} (${n.radioType ?? ""})` : "—"}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{n.ipv4}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{n.speedMbps ? `${n.speedMbps} Mbps` : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {tab === "stream" && (
          <CardContent>
            <Box sx={{ maxHeight: 460, overflowY: "auto", fontFamily: '"IBM Plex Mono", monospace', fontSize: 12.5 }}>
              {events.map((event) => (
                <Stack key={event.id} direction="row" spacing={1.5} sx={{ py: 1, borderBottom: "1px solid #EEF4F6", alignItems: "center" }}>
                  <Typography variant="caption" sx={{ width: 68, flexShrink: 0, color: "text.secondary", fontFamily: "inherit" }}>{event.time}</Typography>
                  <Typography variant="caption" noWrap sx={{ width: 130, flexShrink: 0, color: "text.secondary", fontFamily: "inherit" }}>{event.host}</Typography>
                  <Typography variant="body2" sx={{ flex: 1, fontFamily: "inherit", fontSize: 12.5 }}>{event.message}</Typography>
                  {event.sourceType && <Chip size="small" variant="outlined" label={event.sourceType.toUpperCase()} sx={{ fontSize: 10, height: 20 }} />}
                  <SeverityBadge severity={event.severity} />
                </Stack>
              ))}
              {!paused && (
                <Stack direction="row" spacing={1} sx={{ py: 1.5, color: "text.secondary", alignItems: "center" }}>
                  <FiberManualRecordIcon sx={{ fontSize: 10, color: connected ? "success.main" : "warning.main" }} />
                  <Typography variant="caption">{connected ? "Listening for new events…" : "Waiting for WebSocket stream…"}</Typography>
                </Stack>
              )}
            </Box>
          </CardContent>
        )}
      </Card>
    </Layout>
  );
}
