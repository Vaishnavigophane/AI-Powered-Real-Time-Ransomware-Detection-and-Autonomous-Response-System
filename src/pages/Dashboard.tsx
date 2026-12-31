import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Divider,
  Grid,
  Stack,
  Typography,
} from "@mui/material";
import WarningAmberIcon from "@mui/icons-material/WarningAmberOutlined";
import SecurityIcon from "@mui/icons-material/SecurityOutlined";
import LocalFireDepartmentIcon from "@mui/icons-material/LocalFireDepartmentOutlined";
import SmartToyIcon from "@mui/icons-material/SmartToyOutlined";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from "recharts";
import Layout from "../components/Layout";
import SeverityBadge from "../components/SeverityBadge";
import type { Incident, ResponseAction } from "../data/mock";
import { getDashboardSummary, getThreatStatistics } from "../services/dashboard";
import { getIncidents } from "../services/incidents";
import { getResponseActions } from "../services/security";
import { getSystemHealth } from "../services/health";
import type { SystemHealth } from "../services/health";
import { getMlranInfo, getPytorchInfo } from "../services/detections";
import type { MlranModelInfo, PytorchModelInfo } from "../services/detections";
import { getUnnatiStatus } from "../services/unnati";
import type { UnnatiStatusResponse } from "../services/unnati";
import { getSandboxRuns } from "../services/sandbox";
import { connectSecurityEvents } from "../services/monitoring";
import { useAuth } from "../auth/AuthContext";

const SEV_COLORS: Record<string, string> = {
  critical: "#E5484D",
  high: "#DB9B2A",
  medium: "#2F80ED",
  low: "#1C9F6C",
};

function StatCard({ icon, label, value, hint, bg }: { icon: React.ReactNode; label: string; value: string; hint: string; bg: string }) {
  return (
    <Card>
      <CardContent sx={{ display: "flex", alignItems: "center", gap: 2, p: 2.25, "&:last-child": { pb: 2.25 } }}>
        <Box sx={{ width: 44, height: 44, borderRadius: 2, bgcolor: bg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          {icon}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h5" sx={{ lineHeight: 1.15 }}>{value}</Typography>
          <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap>{label}</Typography>
          <Typography variant="caption" color="text.secondary" noWrap>{hint}</Typography>
        </Box>
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [summary, setSummary] = useState<{
    activeIncidents: number;
    totalThreats: number;
    criticalThreats: number;
    blockedThreats: number;
    verifiedLiveBlocks?: number;
    simulatedBlocks?: number;
    autonomousActions: number;
    executedLiveActions?: number;
    simulatedActions?: number;
    fileEvents?: number;
  } | null>(null);
  const [series, setSeries] = useState<Array<{ time: string; events: number }>>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [actions, setActions] = useState<ResponseAction[]>([]);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [sklearnInfo, setSklearnInfo] = useState<MlranModelInfo | null>(null);
  const [pytorchInfo, setPytorchInfo] = useState<PytorchModelInfo | null>(null);
  const [unnati, setUnnati] = useState<UnnatiStatusResponse | null>(null);
  const [sandboxCount, setSandboxCount] = useState<number>(0);
  const [connected, setConnected] = useState(false);

  const loadAll = useCallback(async () => {
    const [sum, ser, inc, act, h, sk, pt, unn, sbx] = await Promise.all([
      getDashboardSummary().catch(() => null),
      getThreatStatistics().catch(() => []),
      getIncidents().catch(() => []),
      getResponseActions().catch(() => []),
      getSystemHealth().catch(() => null),
      getMlranInfo().catch(() => null),
      getPytorchInfo().catch(() => null),
      getUnnatiStatus().catch(() => null),
      getSandboxRuns(10).catch(() => []),
    ]);
    if (sum) setSummary(sum);
    setSeries(ser);
    setIncidents(inc);
    setActions(act);
    setHealth(h);
    setSklearnInfo(sk);
    setPytorchInfo(pt);
    setUnnati(unn);
    setSandboxCount(sbx.length);
  }, []);

  useEffect(() => {
    void loadAll();
    return connectSecurityEvents((msg) => {
      const name = (msg as { event?: string }).event;
      if (name && ["threat:detected", "incident:created", "incident:updated", "firewall:event", "response:completed"].includes(name)) {
        void loadAll();
      }
    }, setConnected);
  }, [loadAll]);

  const severityData = (["critical", "high", "medium", "low"] as const).map((sev) => ({
    name: sev.charAt(0).toUpperCase() + sev.slice(1),
    count: incidents.filter((i) => i.severity === sev).length,
    color: SEV_COLORS[sev],
  }));

  const canDetect = user?.role === "Admin" || user?.role === "Security Analyst";

  return (
    <Layout title="Dashboard" description="Sentra Security AI — Electron + React + Material UI + NestJS + PyTorch + Scikit-learn">
      <Grid container spacing={2.25} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard icon={<SecurityIcon color="error" />} label="Active incidents" value={String(summary?.activeIncidents ?? "—")} hint={`${summary?.criticalThreats ?? 0} critical total`} bg="#FDEAEA" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard icon={<WarningAmberIcon color="info" />} label="Threat detections" value={String(summary?.totalThreats ?? "—")} hint={connected ? "Live WebSocket connected" : "REST polling"} bg="#EAF2FE" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard icon={<LocalFireDepartmentIcon color="warning" />} label="Firewall blocks" value={String(summary?.blockedThreats ?? "—")} hint={`${summary?.verifiedLiveBlocks ?? 0} live · ${summary?.simulatedBlocks ?? 0} sim`} bg="#FCF3E1" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard icon={<SmartToyIcon color="success" />} label="Autonomous actions" value={String(summary?.autonomousActions ?? "—")} hint={`${summary?.executedLiveActions ?? 0} live · ${summary?.simulatedActions ?? 0} sim`} bg="#E5F7EF" />
        </Grid>
      </Grid>

      <Grid container spacing={2.25} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Card sx={{ height: "100%", borderColor: "primary.light" }}>
            <CardHeader
              title="PyTorch Neural Network (RansomwareMLP)"
              subheader="MLRan RFE 483 features · held-out temporal test (n=975)"
              action={
                <Chip
                  size="small"
                  color={pytorchInfo?.ready ? "success" : "warning"}
                  icon={<CheckCircleIcon />}
                  label={pytorchInfo?.ready ? "Ready" : "Unavailable"}
                />
              }
            />
            <CardContent sx={{ pt: 0 }}>
              {pytorchInfo?.metrics?.held_out_test ? (
                <Grid container spacing={2}>
                  {[
                    ["Accuracy", `${(pytorchInfo.metrics.held_out_test.accuracy * 100).toFixed(2)}%`, "success.main"],
                    ["Macro F1", `${(pytorchInfo.metrics.held_out_test.f1_macro * 100).toFixed(2)}%`, "primary.main"],
                    ["ROC-AUC", pytorchInfo.metrics.held_out_test.roc_auc.toFixed(4), "info.main"],
                    ["False Pos Rate", `${(pytorchInfo.metrics.held_out_test.false_positive_rate * 100).toFixed(2)}%`, "text.primary"],
                  ].map(([k, v, c]) => (
                    <Grid key={k} size={{ xs: 6, sm: 3 }}>
                      <Typography variant="caption" color="text.secondary">{k}</Typography>
                      <Typography variant="h6" sx={{ fontFamily: '"IBM Plex Mono", monospace', color: c }}>{v}</Typography>
                    </Grid>
                  ))}
                </Grid>
              ) : (
                <Typography variant="body2" color="text.secondary">PyTorch model metrics unavailable.</Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <Card sx={{ height: "100%" }}>
            <CardHeader
              title="Scikit-learn ExtraTreesClassifier"
              subheader="MLRan RFE 483 features · SHAP TreeExplainer"
              action={
                canDetect ? (
                  <Button size="small" variant="contained" onClick={() => navigate("/detection")}>
                    Open Lab
                  </Button>
                ) : (
                  <Chip size="small" color={sklearnInfo?.ready ? "success" : "warning"} label={sklearnInfo?.ready ? "Ready" : "Pending"} />
                )
              }
            />
            <CardContent sx={{ pt: 0 }}>
              {sklearnInfo?.metrics?.held_out_test ? (
                <Grid container spacing={2}>
                  {[
                    ["Accuracy", `${(sklearnInfo.metrics.held_out_test.accuracy * 100).toFixed(2)}%`, "success.main"],
                    ["Recall", `${(sklearnInfo.metrics.held_out_test.recall_ransomware * 100).toFixed(2)}%`, "primary.main"],
                    ["ROC-AUC", sklearnInfo.metrics.held_out_test.roc_auc.toFixed(4), "info.main"],
                    ["False Pos Rate", `${(sklearnInfo.metrics.held_out_test.false_positive_rate * 100).toFixed(2)}%`, "text.primary"],
                  ].map(([k, v, c]) => (
                    <Grid key={k} size={{ xs: 6, sm: 3 }}>
                      <Typography variant="caption" color="text.secondary">{k}</Typography>
                      <Typography variant="h6" sx={{ fontFamily: '"IBM Plex Mono", monospace', color: c }}>{v}</Typography>
                    </Grid>
                  ))}
                </Grid>
              ) : (
                <Typography variant="body2" color="text.secondary">Scikit-learn model metrics unavailable.</Typography>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Grid container spacing={2.25} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Card sx={{ height: "100%" }}>
            <CardHeader title="Security events by hour (UTC)" />
            <CardContent sx={{ height: 260, pt: 0 }}>
              {series.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={series} margin={{ left: -16, top: 8, right: 8 }}>
                    <defs>
                      <linearGradient id="sentraMuiArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0D9488" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="#0D9488" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4ECEF" vertical={false} />
                    <XAxis dataKey="time" stroke="#718894" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#718894" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                    <RTooltip />
                    <Area type="monotone" dataKey="events" stroke="#0D9488" strokeWidth={2} fill="url(#sentraMuiArea)" />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <Box sx={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Typography variant="body2" color="text.secondary">No time-bucketed events recorded yet.</Typography>
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, lg: 4 }}>
          <Card sx={{ height: "100%" }}>
            <CardHeader title="Incident severity" />
            <CardContent sx={{ height: 260, pt: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={severityData} margin={{ left: -24, top: 8, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4ECEF" vertical={false} />
                  <XAxis dataKey="name" stroke="#718894" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#718894" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                  <RTooltip />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {severityData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Grid container spacing={2.25}>
        <Grid size={{ xs: 12, md: 4 }}>
          <Card sx={{ height: "100%" }}>
            <CardHeader title="PPT Technology Stack Status" />
            <CardContent sx={{ pt: 0 }}>
                <Stack divider={<Divider flexItem />} spacing={1.2}>
                {[
                  ["MongoDB", health?.mongodb ?? "unknown", health?.mongodb === "connected"],
                  ["Scikit-learn ExtraTrees", health?.mlranModelReady ? "ready" : "pending", Boolean(health?.mlranModelReady)],
                  ["PyTorch MLP", health?.pytorchModelReady ? "ready" : "pending", Boolean(health?.pytorchModelReady)],
                  ["SHAP Explainability", health?.shapReady ? "ready" : "pending", Boolean(health?.shapReady)],
                  ["LangChain + FAISS RAG", health?.langchainReady && health?.faissReady ? "ready" : "offline", Boolean(health?.faissReady)],
                  ["Llama 3.1 (Ollama)", health?.llamaAvailable ? "online" : "offline (optional)", Boolean(health?.llamaAvailable)],
                  ["Windows Firewall API", health?.firewallMode ?? "simulation", health?.firewallMode === "simulation"],
                  ["Isolated Sandbox", `${sandboxCount} runs`, true],
                  ["VPKBIET Unnati Server", unnati?.status === "configured_ready" ? "connected" : "placeholder", unnati?.status === "configured_ready"],
                ].map(([label, val, ok]) => (
                  <Stack key={String(label)} direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
                    <Typography variant="body2" color="text.secondary">{String(label)}</Typography>
                    <Chip size="small" variant="outlined" color={ok ? "success" : "warning"} label={String(val)} sx={{ fontSize: 11, height: 22 }} />
                  </Stack>
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 4 }}>
          <Card sx={{ height: "100%" }}>
            <CardHeader
              title="Recent incidents"
              action={<Button size="small" endIcon={<ArrowForwardIcon />} onClick={() => navigate("/incidents")}>View all</Button>}
            />
            <CardContent sx={{ pt: 0 }}>
              <Stack spacing={1.25}>
                {incidents.slice(0, 4).map((inc) => (
                  <Box
                    key={inc.id}
                    onClick={() => navigate(`/incidents/${inc.id}`)}
                    sx={{ p: 1.5, borderRadius: 1.5, border: "1px solid", borderColor: "divider", cursor: "pointer", "&:hover": { bgcolor: "action.hover" } }}
                  >
                    <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
                      <Typography variant="caption" sx={{ fontFamily: '"IBM Plex Mono", monospace', color: "text.secondary" }}>{inc.id}</Typography>
                      <SeverityBadge severity={inc.severity} />
                    </Stack>
                    <Typography variant="body2" noWrap sx={{ mt: 0.5, fontWeight: 500 }}>{inc.title}</Typography>
                    <Typography variant="caption" color="text.secondary">{inc.host} · {inc.status}</Typography>
                  </Box>
                ))}
                {incidents.length === 0 && <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: "center" }}>No incidents yet.</Typography>}
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 4 }}>
          <Card sx={{ height: "100%" }}>
            <CardHeader
              title="Autonomous response log"
              action={<Button size="small" endIcon={<ArrowForwardIcon />} onClick={() => navigate("/response")}>View all</Button>}
            />
            <CardContent sx={{ pt: 0 }}>
              <Stack spacing={1.25}>
                {actions.slice(0, 4).map((a) => (
                  <Box key={a.id} sx={{ p: 1.5, borderRadius: 1.5, border: "1px solid", borderColor: "divider" }}>
                    <Stack direction="row" sx={{ justifyContent: "space-between" }}>
                      <Typography variant="body2" sx={{ textTransform: "capitalize", fontWeight: 500 }}>{a.action}</Typography>
                      <Typography variant="caption" sx={{ fontFamily: '"IBM Plex Mono", monospace', color: "text.secondary" }}>{a.time}</Typography>
                    </Stack>
                    <Typography variant="caption" color="text.secondary" noWrap>{a.target}</Typography>
                  </Box>
                ))}
                {actions.length === 0 && <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: "center" }}>No actions recorded yet.</Typography>}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Layout>
  );
}
