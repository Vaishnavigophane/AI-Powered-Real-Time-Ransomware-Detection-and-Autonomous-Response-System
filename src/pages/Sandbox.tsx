import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Checkbox,
  Chip,
  FormControl,
  FormControlLabel,
  Grid,
  InputLabel,
  LinearProgress,
  MenuItem,
  Select,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import VerifiedUserIcon from "@mui/icons-material/VerifiedUserOutlined";
import FolderOpenIcon from "@mui/icons-material/FolderOpenOutlined";
import MemoryIcon from "@mui/icons-material/MemoryOutlined";
import LanIcon from "@mui/icons-material/LanOutlined";
import PsychologyIcon from "@mui/icons-material/PsychologyOutlined";
import Layout from "../components/Layout";
import SeverityBadge from "../components/SeverityBadge";
import type { Severity } from "../components/SeverityBadge";
import { useAuth } from "../auth/AuthContext";
import { connectSecurityEvents } from "../services/monitoring";
import {
  getSandboxEvents,
  getSandboxRuns,
  runSandboxScenario,
} from "../services/sandbox";
import type {
  SandboxEventRecord,
  SandboxRunRecord,
  SandboxScenario,
} from "../services/sandbox";

const SCENARIO_LABELS: Record<SandboxScenario, string> = {
  benign_office: "Benign Office Activity (Synthetic Baseline)",
  suspicious_burst: "Suspicious File Burst + Relay Beacon (Simulated)",
  ransomware_encryption_sim: "Ransomware Encryption + Rename + C2 (Simulated)",
  exfiltration_c2_sim: "Staging + High-Entropy Exfiltration + C2 (Simulated)",
};

export default function Sandbox() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [tab, setTab] = useState("runs");
  const [scenario, setScenario] = useState<SandboxScenario>("ransomware_encryption_sim");
  const [fileCount, setFileCount] = useState("12");
  const [targetName, setTargetName] = useState("sim_ransom_probe.synthetic");
  const [autoRespond, setAutoRespond] = useState(true);
  const [running, setRunning] = useState(false);

  const [runs, setRuns] = useState<SandboxRunRecord[]>([]);
  const [selectedRun, setSelectedRun] = useState<SandboxRunRecord | null>(null);
  const [fileEvents, setFileEvents] = useState<SandboxEventRecord[]>([]);
  const [processEvents, setProcessEvents] = useState<SandboxEventRecord[]>([]);
  const [networkEvents, setNetworkEvents] = useState<SandboxEventRecord[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const canRun = user?.role === "Admin" || user?.role === "Security Analyst";

  const loadData = useCallback(async () => {
    try {
      const [runList, fEvents, pEvents, nEvents] = await Promise.all([
        getSandboxRuns(30),
        getSandboxEvents("file", 100),
        getSandboxEvents("process", 100),
        getSandboxEvents("network", 100),
      ]);
      setRuns(runList);
      setFileEvents(fEvents);
      setProcessEvents(pEvents);
      setNetworkEvents(nEvents);
      if (runList.length > 0) {
        setSelectedRun((cur) => cur ?? runList[0]);
      }
      setError("");
    } catch {
      setError("Could not load sandbox runs or behavioral events.");
    }
  }, []);

  useEffect(() => {
    void loadData();
    return connectSecurityEvents((msg) => {
      if ((msg as { event?: string }).event === "sandbox:completed") {
        void loadData();
      }
    });
  }, [loadData]);

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    setRunning(true);
    setError("");
    setNotice("");
    try {
      const res = await runSandboxScenario({
        scenario,
        fileCount: Number(fileCount) || 12,
        targetName: targetName.trim() || undefined,
        autoRespond,
      });
      setSelectedRun(res.run);
      setNotice(
        `Sandbox ${res.run.runId} completed safely (${res.run.riskLevel ?? "Evaluated"}).` +
          (res.incidentId ? ` Incident ${res.incidentId} and ${res.recommendationIds.length} firewall recommendation(s) created.` : ""),
      );
      await loadData();
    } catch {
      setError("Sandbox execution failed. Check backend and AI engine status.");
    } finally {
      setRunning(false);
    }
  }

  const latest = selectedRun ?? runs[0] ?? null;
  const attributions = latest?.aiAnalysis?.contributingFeatures ?? [];
  const maxImpact = Math.max(0.0001, ...attributions.map((f) => Math.abs(f.impact ?? 0)));

  return (
    <Layout
      title="Sandbox monitoring"
      description="Isolated synthetic test environment for file, process, and network behavioral analysis (zero host impact)"
    >
      <Alert severity="info" sx={{ mb: 2 }}>
        <strong>Strict Isolation Guarantee:</strong> All sandbox scenarios run inside an ephemeral temporary directory using synthetic text/byte buffers and RFC 5737 test IPs. No real malware is executed, no personal files are touched, and zero host network sockets are opened.
      </Alert>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}

      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card>
            <CardContent>
              <Typography variant="caption" color="text.secondary">Total sandbox runs</Typography>
              <Typography variant="h5">{runs.length}</Typography>
              <Typography variant="caption" color="text.secondary">Isolated executions</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card>
            <CardContent>
              <Typography variant="caption" color="text.secondary">File activity events</Typography>
              <Typography variant="h5" color="warning.main">{fileEvents.length}</Typography>
              <Typography variant="caption" color="text.secondary">Renames, entropy writes &amp; notes</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card>
            <CardContent>
              <Typography variant="caption" color="text.secondary">Process events</Typography>
              <Typography variant="h5" color="info.main">{processEvents.length}</Typography>
              <Typography variant="caption" color="text.secondary">Virtual process telemetry</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card>
            <CardContent>
              <Typography variant="caption" color="text.secondary">Network events</Typography>
              <Typography variant="h5" color="error.main">{networkEvents.length}</Typography>
              <Typography variant="caption" color="text.secondary">Simulated C2 &amp; exfil probes</Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {canRun && (
        <Card sx={{ mb: 2.5 }}>
          <CardHeader
            title="Run isolated behavioral simulation"
            subheader="Generates synthetic files, measures Shannon entropy & rename rates, and sends features to the Python AI engine"
          />
          <CardContent component="form" onSubmit={handleRun} sx={{ pt: 0 }}>
            <Grid container spacing={1.5} sx={{ alignItems: "center" }}>
              <Grid size={{ xs: 12, md: 5 }}>
                <FormControl fullWidth size="small">
                  <InputLabel>Simulation scenario</InputLabel>
                  <Select
                    label="Simulation scenario"
                    value={scenario}
                    onChange={(e) => setScenario(e.target.value as SandboxScenario)}
                  >
                    {(Object.keys(SCENARIO_LABELS) as SandboxScenario[]).map((key) => (
                      <MenuItem key={key} value={key}>{SCENARIO_LABELS[key]}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  size="small"
                  fullWidth
                  label="Simulated sample name"
                  value={targetName}
                  onChange={(e) => setTargetName(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                <TextField
                  size="small"
                  fullWidth
                  type="number"
                  label="Synthetic files"
                  value={fileCount}
                  onChange={(e) => setFileCount(e.target.value)}
                  slotProps={{ htmlInput: { min: 3, max: 60 } }}
                />
              </Grid>
              <Grid size={{ xs: 12, md: 2 }}>
                <Button
                  type="submit"
                  fullWidth
                  variant="contained"
                  startIcon={<PlayArrowIcon />}
                  disabled={running}
                >
                  {running ? "Running…" : "Run sandbox"}
                </Button>
              </Grid>
            </Grid>
            <FormControlLabel
              sx={{ mt: 1 }}
              control={<Checkbox size="small" checked={autoRespond} onChange={(e) => setAutoRespond(e.target.checked)} />}
              label={
                <Typography variant="body2">
                  Trigger autonomous response simulation &amp; firewall block recommendations if High Risk (real firewall rules still require authorization)
                </Typography>
              }
            />
          </CardContent>
        </Card>
      )}

      {latest && (
        <Card sx={{ mb: 2.5 }}>
          <CardHeader
            title={`Latest inspection: ${latest.runId} — ${latest.targetName}`}
            subheader={`Scenario: ${latest.scenario} · Duration: ${latest.durationMs}ms · Scoring: ${latest.scoringMode ?? latest.aiAnalysis?.scoringMode ?? "heuristic"}`}
            action={
              <Stack direction="row" spacing={1}>
                {latest.incidentId && (
                  <Button size="small" variant="outlined" onClick={() => navigate(`/incidents/${latest.incidentId}`)}>
                    Incident {latest.incidentId}
                  </Button>
                )}
                {(latest.recommendationIds?.length ?? 0) > 0 && (
                  <Button size="small" variant="contained" onClick={() => navigate("/firewall")}>
                    Review Firewall ({latest.recommendationIds?.length})
                  </Button>
                )}
              </Stack>
            }
          />
          <CardContent sx={{ pt: 0 }}>
            <Grid container spacing={2.5}>
              <Grid size={{ xs: 12, md: 5 }}>
                <Stack spacing={1.25}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                    <Typography variant="subtitle2">Threat Score:</Typography>
                    <Typography variant="h6" sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>
                      {((latest.threatScore ?? latest.aiAnalysis?.modelScore ?? 0) * 100).toFixed(1)}%
                    </Typography>
                    <SeverityBadge severity={(latest.aiAnalysis?.severity ?? "info") as Severity} />
                    <Chip size="small" variant="outlined" label={latest.riskLevel ?? "Evaluated"} />
                  </Stack>
                  <Typography variant="body2" color="text.secondary">
                    {latest.aiAnalysis?.explanation ?? latest.scenarioDescription}
                  </Typography>
                  <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: "#F4F9F8", border: "1px solid", borderColor: "divider" }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.75 }}>
                      <VerifiedUserIcon fontSize="small" color={latest.isolation?.passed ? "success" : "error"} />
                      <Typography variant="subtitle2">
                        Isolation Check: {latest.isolation?.passed ? "PASSED" : "CHECK"}
                      </Typography>
                    </Stack>
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block", fontFamily: '"IBM Plex Mono", monospace' }}>
                      Traversal blocked: {String(latest.isolation?.pathTraversalBlocked)} · Outside writes: {latest.isolation?.filesOutsideWorkspace ?? 0} · Real sockets: {latest.isolation?.hostNetworkSocketsOpened ?? 0}
                    </Typography>
                  </Box>
                </Stack>
              </Grid>

              <Grid size={{ xs: 12, md: 7 }}>
                <Stack direction="row" spacing={1} sx={{ mb: 1, alignItems: "center" }}>
                  <PsychologyIcon fontSize="small" color="primary" />
                  <Typography variant="subtitle2">Behavioral feature contributions</Typography>
                </Stack>
                <Stack spacing={0.9}>
                  {attributions.slice(0, 6).map((f) => (
                    <Box key={f.feature} sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                      <Typography variant="caption" noWrap sx={{ width: 170, fontFamily: '"IBM Plex Mono", monospace' }}>
                        {f.feature}
                      </Typography>
                      <LinearProgress
                        variant="determinate"
                        color={f.impact > 0 ? "error" : "success"}
                        value={Math.min(100, (Math.abs(f.impact) / maxImpact) * 100)}
                        sx={{ flex: 1, height: 7, borderRadius: 4 }}
                      />
                      <Typography variant="caption" sx={{ width: 56, textAlign: "right", fontFamily: '"IBM Plex Mono", monospace' }}>
                        +{f.impact.toFixed(3)}
                      </Typography>
                    </Box>
                  ))}
                  {attributions.length === 0 && (
                    <Typography variant="body2" color="text.secondary">No attribution vector available for this run.</Typography>
                  )}
                </Stack>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      )}

      <Card>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: "1px solid", borderColor: "divider" }}>
          <Tab value="runs" label={`Sandbox Runs (${runs.length})`} />
          <Tab value="file" icon={<FolderOpenIcon fontSize="small" />} iconPosition="start" label={`File Activity (${fileEvents.length})`} />
          <Tab value="process" icon={<MemoryIcon fontSize="small" />} iconPosition="start" label={`Process Monitoring (${processEvents.length})`} />
          <Tab value="network" icon={<LanIcon fontSize="small" />} iconPosition="start" label={`Network Monitoring (${networkEvents.length})`} />
        </Tabs>

        {tab === "runs" && (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Run ID</TableCell>
                  <TableCell>Scenario</TableCell>
                  <TableCell>Target</TableCell>
                  <TableCell>Files Mod / Ren</TableCell>
                  <TableCell>Max Entropy</TableCell>
                  <TableCell>Threat Score</TableCell>
                  <TableCell>Risk Level</TableCell>
                  <TableCell>Isolation</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {runs.map((r) => (
                  <TableRow
                    key={r.runId}
                    hover
                    selected={latest?.runId === r.runId}
                    sx={{ cursor: "pointer" }}
                    onClick={() => setSelectedRun(r)}
                  >
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{r.runId}</TableCell>
                    <TableCell>{r.scenario}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{r.targetName}</TableCell>
                    <TableCell>{r.summary?.filesModified ?? 0} / {r.summary?.filesRenamed ?? 0}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{r.summary?.maxEntropy ?? 0}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{((r.threatScore ?? 0) * 100).toFixed(1)}%</TableCell>
                    <TableCell><Chip size="small" color={(r.threatScore ?? 0) >= 0.6 ? "error" : (r.threatScore ?? 0) >= 0.35 ? "warning" : "success"} label={r.riskLevel ?? "Benign"} /></TableCell>
                    <TableCell><Chip size="small" variant="outlined" color={r.isolation?.passed ? "success" : "error"} label={r.isolation?.passed ? "Isolated" : "Check"} /></TableCell>
                  </TableRow>
                ))}
                {runs.length === 0 && (
                  <TableRow><TableCell colSpan={8} align="center" sx={{ py: 4, color: "text.secondary" }}>No sandbox runs yet. Run a scenario above to test behavioral detection safely.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {tab !== "runs" && (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Time</TableCell>
                  <TableCell>Run ID</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell>Message</TableCell>
                  <TableCell>Severity</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(tab === "file" ? fileEvents : tab === "process" ? processEvents : networkEvents).map((ev) => (
                  <TableRow key={ev.eventId} hover>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{ev.timestamp.slice(11, 19)}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{ev.runId}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{ev.eventType}</TableCell>
                    <TableCell>{ev.message}</TableCell>
                    <TableCell><SeverityBadge severity={ev.severity} /></TableCell>
                  </TableRow>
                ))}
                {(tab === "file" ? fileEvents : tab === "process" ? processEvents : networkEvents).length === 0 && (
                  <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: "text.secondary" }}>No events captured in this category yet.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </Layout>
  );
}
