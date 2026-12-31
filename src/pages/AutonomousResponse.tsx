import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import CheckIcon from "@mui/icons-material/Check";
import CloseIcon from "@mui/icons-material/Close";
import Layout from "../components/Layout";
import type { Incident } from "../data/mock";
import {
  authorizeResponseAction,
  executeResponseAction,
  getResponseActions,
  rejectResponseAction,
} from "../services/security";
import { getIncidents } from "../services/incidents";
import { connectSecurityEvents } from "../services/monitoring";
import { useAuth } from "../auth/AuthContext";

interface ResponseActionRow {
  id: string;
  time: string;
  timestamp: string;
  action: string;
  actionType: string;
  target: string;
  trigger: string;
  outcome: "success" | "pending" | "pending_authorization" | "failed" | "rejected";
  incidentId: string;
  requiresAuthorization: boolean;
  threatScore?: number;
  explanation?: string;
  result?: string;
  authorizedBy?: string;
}

const outcomeColor: Record<ResponseActionRow["outcome"], "success" | "warning" | "error" | "default"> = {
  success: "success",
  pending: "warning",
  pending_authorization: "warning",
  failed: "error",
  rejected: "default",
};

export default function AutonomousResponse() {
  const { user } = useAuth();
  const [responseActions, setResponseActions] = useState<ResponseActionRow[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [actionType, setActionType] = useState<
    "terminate_process" | "quarantine_file" | "isolate_network" | "block_network" | "isolate_endpoint" | "create_firewall_rule" | "notify_user"
  >("isolate_network");
  const [incidentId, setIncidentId] = useState("");
  const [target, setTarget] = useState("DEMO-WKS-01");
  const [reason, setReason] = useState("Safe response playbook verification");
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const canExecute = user?.role === "Admin" || user?.role === "Security Analyst";
  const isAdmin = user?.role === "Admin";

  const loadData = useCallback(async () => {
    try {
      const [actions, incRows] = await Promise.all([getResponseActions(), getIncidents()]);
      setResponseActions(actions as ResponseActionRow[]);
      setIncidents(incRows);
      if (incRows[0]) setIncidentId((cur) => cur || incRows[0].id);
      setError("");
    } catch {
      setError("Response records could not be loaded.");
    }
  }, []);

  useEffect(() => {
    void loadData();
    return connectSecurityEvents((msg) => {
      const name = (msg as { event?: string }).event;
      if (name === "response:completed" || name === "response:started") void loadData();
    });
  }, [loadData]);

  async function handleSimulate(e: React.FormEvent) {
    e.preventDefault();
    if (!target.trim()) return;
    setRunning(true); setError(""); setNotice("");
    try {
      await executeResponseAction({
        incidentId: incidentId || undefined,
        actionType,
        target: target.trim(),
        reason: reason.trim() || "Manual simulation",
      });
      setNotice(`Simulated "${actionType.replaceAll("_", " ")}" recorded for ${target.trim()}.`);
      await loadData();
    } catch {
      setError("Failed to execute simulated response action.");
    } finally {
      setRunning(false);
    }
  }

  async function handleAuthorize(id: string) {
    setError(""); setNotice("");
    try {
      await authorizeResponseAction(id, "Authorized via Autonomous Response console");
      setNotice(`Action ${id} authorized and executed.`);
      await loadData();
    } catch {
      setError("Could not authorize action (Admin role required).");
    }
  }

  async function handleReject(id: string) {
    setError(""); setNotice("");
    try {
      await rejectResponseAction(id, "Rejected by administrator");
      setNotice(`Action ${id} rejected.`);
      await loadData();
    } catch {
      setError("Could not reject action.");
    }
  }

  const pendingQueue = responseActions.filter((a) => a.outcome === "pending_authorization");

  return (
    <Layout title="Autonomous response" description="Automated containment actions: process termination, file quarantine, network isolation, and firewall authorization">
      <Alert severity="info" sx={{ mb: 2 }}>
        <strong>Safe simulation mode enabled:</strong> No real processes are terminated, no files are quarantined, and no host firewall settings are changed without explicit authorization.
      </Alert>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}

      {pendingQueue.length > 0 && (
        <Card sx={{ mb: 2.5, borderColor: "warning.main" }}>
          <CardHeader title={`Pending Authorization Queue (${pendingQueue.length})`} subheader="Actions requiring explicit administrator approval before applying firewall changes" />
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Action ID</TableCell><TableCell>Action</TableCell><TableCell>Target</TableCell><TableCell>Threat Score</TableCell><TableCell>Explanation / Reason</TableCell><TableCell>Decision</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pendingQueue.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{a.id}</TableCell>
                    <TableCell sx={{ textTransform: "capitalize", fontWeight: 500 }}>{a.action}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{a.target}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>
                      {a.threatScore !== undefined ? `${(a.threatScore * 100).toFixed(1)}%` : "—"}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{a.explanation || a.trigger}</Typography>
                    </TableCell>
                    <TableCell>
                      {isAdmin ? (
                        <Stack direction="row" spacing={1}>
                          <Button size="small" variant="contained" color="warning" startIcon={<CheckIcon />} onClick={() => void handleAuthorize(a.id)}>Authorize</Button>
                          <Button size="small" startIcon={<CloseIcon />} onClick={() => void handleReject(a.id)}>Reject</Button>
                        </Stack>
                      ) : (
                        <Chip size="small" label="Admin required" />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {canExecute && (
        <Card sx={{ mb: 2.5 }}>
          <CardHeader title="Run safe containment simulation" />
          <CardContent component="form" onSubmit={handleSimulate} sx={{ pt: 0 }}>
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <FormControl fullWidth size="small">
                  <InputLabel>Action</InputLabel>
                  <Select label="Action" value={actionType} onChange={(e) => setActionType(e.target.value as typeof actionType)}>
                    <MenuItem value="isolate_network">Isolate network</MenuItem>
                    <MenuItem value="isolate_endpoint">Isolate endpoint</MenuItem>
                    <MenuItem value="terminate_process">Terminate process</MenuItem>
                    <MenuItem value="quarantine_file">Quarantine file</MenuItem>
                    <MenuItem value="block_network">Block network</MenuItem>
                    <MenuItem value="create_firewall_rule">Create firewall rule</MenuItem>
                    <MenuItem value="notify_user">Notify user</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <FormControl fullWidth size="small">
                  <InputLabel>Incident</InputLabel>
                  <Select label="Incident" value={incidentId} onChange={(e) => setIncidentId(e.target.value)}>
                    <MenuItem value="">No linked incident</MenuItem>
                    {incidents.map((inc) => <MenuItem key={inc.id} value={inc.id}>{inc.id} — {inc.host}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField size="small" fullWidth required label="Target host / PID / file" value={target} onChange={(e) => setTarget(e.target.value)} />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField size="small" fullWidth required label="Reason / trigger" value={reason} onChange={(e) => setReason(e.target.value)} />
              </Grid>
              <Grid size={{ xs: 12 }} sx={{ display: "flex", justifyContent: "flex-end" }}>
                <Button type="submit" variant="contained" startIcon={<PlayArrowIcon />} disabled={running}>
                  {running ? "Executing…" : "Execute simulation"}
                </Button>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      )}

      <Card>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Action ID</TableCell><TableCell>Time</TableCell><TableCell>Action taken</TableCell><TableCell>Target</TableCell><TableCell>Reason</TableCell><TableCell>Outcome</TableCell><TableCell>Incident</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {responseActions.map((a) => (
                <TableRow key={a.id} hover>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{a.id}</TableCell>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{a.time}</TableCell>
                  <TableCell sx={{ textTransform: "capitalize", fontWeight: 500 }}>{a.action}</TableCell>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{a.target}</TableCell>
                  <TableCell>{a.trigger}</TableCell>
                  <TableCell><Chip size="small" color={outcomeColor[a.outcome]} label={a.outcome.replaceAll("_", " ")} sx={{ textTransform: "capitalize" }} /></TableCell>
                  <TableCell>
                    {a.incidentId !== "unlinked" ? (
                      <Link to={`/incidents/${a.incidentId}`} style={{ color: "#0D9488", fontFamily: '"IBM Plex Mono", monospace' }}>
                        {a.incidentId}
                      </Link>
                    ) : "—"}
                  </TableCell>
                </TableRow>
              ))}
              {responseActions.length === 0 && (
                <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4, color: "text.secondary" }}>No response actions recorded yet.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
    </Layout>
  );
}
