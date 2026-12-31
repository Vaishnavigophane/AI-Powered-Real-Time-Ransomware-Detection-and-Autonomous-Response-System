import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Divider,
  Grid,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import CloudDoneIcon from "@mui/icons-material/CloudDoneOutlined";
import CloudOffIcon from "@mui/icons-material/CloudOffOutlined";
import SyncIcon from "@mui/icons-material/Sync";
import NetworkCheckIcon from "@mui/icons-material/NetworkCheck";
import Layout from "../components/Layout";
import { useAuth } from "../auth/AuthContext";
import { getUnnatiStatus, syncUnnatiReport, testUnnatiConnection } from "../services/unnati";
import type { UnnatiStatusResponse } from "../services/unnati";

export default function UnnatiServer() {
  const { user } = useAuth();
  const [data, setData] = useState<UnnatiStatusResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const canAct = user?.role === "Admin" || user?.role === "Security Analyst";

  const load = useCallback(async () => {
    try {
      const res = await getUnnatiStatus();
      setData(res);
      setError("");
    } catch {
      setError("Could not load VPKBIET Unnati Server integration status.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleTest() {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const res = await testUnnatiConnection();
      setNotice(res.log.message);
      await load();
    } catch {
      setError("Connection check failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSync() {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const res = await syncUnnatiReport({ note: "Manual report sync from Sentra Dashboard" });
      setNotice(res.log.message);
      await load();
    } catch {
      setError("Report sync failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Layout
      title="Unnati Server — VPKBIET"
      description="Centralized monitoring & incident report integration for Vidya Pratishthan's Kamalnayan Bajaj Institute of Engineering and Technology, Baramati"
    >
      <Alert severity="info" sx={{ mb: 2 }}>
        <strong>Safe Placeholder Architecture:</strong> {data?.securityPolicy ?? "No unauthorized scanning, probing, or deployment is performed against VPKBIET infrastructure. All server details are configured via environment variables after IT Administrator approval."}
      </Alert>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}

      <Grid container spacing={2.25} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Card sx={{ height: "100%" }}>
            <CardHeader
              title="Unnati Server Connection Status"
              subheader={data?.institution ?? "VPKBIET, Baramati"}
              action={
                <Chip
                  size="small"
                  icon={data?.enabled && data?.configured ? <CloudDoneIcon /> : <CloudOffIcon />}
                  color={data?.enabled && data?.configured ? "success" : "warning"}
                  label={
                    data?.status === "configured_ready"
                      ? "Configured"
                      : "Placeholder Mode"
                  }
                />
              }
            />
            <CardContent sx={{ pt: 0 }}>
              <Stack divider={<Divider flexItem />} spacing={1.1}>
                {[
                  ["Endpoint", data ? `${data.server.protocol}://${data.server.host}:${data.server.port}` : "—"],
                  ["Sync Path", data?.server.syncPath ?? "/api/v1/security-reports"],
                  ["Auth Mode", data?.authentication.mode ?? "mtls_or_bearer_token"],
                  ["API Key / Token", data?.authentication.apiKeyConfigured ? "Configured (env)" : "Not set (placeholder)"],
                  ["Campus VPN Required", data?.authentication.campusVpnRequired ? "Yes (recommended)" : "No"],
                ].map(([label, val]) => (
                  <Stack key={String(label)} direction="row" sx={{ justifyContent: "space-between", gap: 2 }}>
                    <Typography variant="body2" color="text.secondary">{label}</Typography>
                    <Typography variant="body2" sx={{ fontFamily: '"IBM Plex Mono", monospace', fontWeight: 500 }}>
                      {val}
                    </Typography>
                  </Stack>
                ))}
              </Stack>

              {canAct && (
                <Stack direction="row" spacing={1.5} sx={{ mt: 2.5 }}>
                  <Button
                    variant="outlined"
                    startIcon={<NetworkCheckIcon />}
                    onClick={() => void handleTest()}
                    disabled={busy}
                  >
                    Test Connection
                  </Button>
                  <Button
                    variant="contained"
                    startIcon={<SyncIcon />}
                    onClick={() => void handleSync()}
                    disabled={busy}
                  >
                    Stage / Sync Incident Report
                  </Button>
                </Stack>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <Card sx={{ height: "100%" }}>
            <CardHeader title="Hybrid Deployment & Security Assessment" subheader="Recommended role of VPKBIET Unnati Server" />
            <CardContent sx={{ pt: 0 }}>
              <Stack spacing={1.5}>
                {data &&
                  Object.entries({
                    "Centralized Security Monitoring": data.capabilities.centralizedMonitoring,
                    "Incident Report Storage": data.capabilities.incidentReportStorage,
                    "Backend / AI Engine Hosting": data.capabilities.remoteBackendOrAiHosting,
                    "Sandbox Isolation Boundary": data.capabilities.localSandboxIsolation,
                  }).map(([k, v]) => (
                    <Box key={k} sx={{ p: 1.25, borderRadius: 1.5, border: "1px solid", borderColor: "divider" }}>
                      <Typography variant="subtitle2">{k}</Typography>
                      <Typography variant="body2" color="text.secondary">{v}</Typography>
                    </Box>
                  ))}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Card>
        <CardHeader title="Unnati Sync & Connection Audit Log" />
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Sync ID</TableCell>
                <TableCell>Time</TableCell>
                <TableCell>Operation</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Target</TableCell>
                <TableCell>Message</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(data?.recentSyncs ?? []).map((row) => (
                <TableRow key={row.syncId} hover>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{row.syncId}</TableCell>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{row.timestamp.replace("T", " ").slice(0, 19)}</TableCell>
                  <TableCell>{row.operation}</TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      color={row.status === "success" ? "success" : row.status === "failed" ? "error" : "warning"}
                      label={row.status}
                    />
                  </TableCell>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{row.targetSummary}</TableCell>
                  <TableCell>{row.message}</TableCell>
                </TableRow>
              ))}
              {(data?.recentSyncs.length ?? 0) === 0 && (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 4, color: "text.secondary" }}>
                    No Unnati sync or connection test logs yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
    </Layout>
  );
}
