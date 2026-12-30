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
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import PsychologyIcon from "@mui/icons-material/Psychology";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import Layout from "../components/Layout";
import SeverityBadge from "../components/SeverityBadge";
import {
  analyzeMlranSample,
  getDetections,
  getMlranInfo,
  getMlranSamples,
  getPytorchInfo,
} from "../services/detections";
import type { DetectionRecord, MlranAnalysisResponse, MlranModelInfo, MlranSample, PytorchModelInfo } from "../services/detections";
import { connectSecurityEvents } from "../services/monitoring";

export default function ThreatDetection() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("all");
  const [engine, setEngine] = useState<"pytorch" | "sklearn">("pytorch");
  const [detections, setDetections] = useState<DetectionRecord[]>([]);
  const [sklearnInfo, setSklearnInfo] = useState<MlranModelInfo | null>(null);
  const [pytorchInfo, setPytorchInfo] = useState<PytorchModelInfo | null>(null);
  const [samples, setSamples] = useState<MlranSample[]>([]);
  const [selectedSampleId, setSelectedSampleId] = useState<number | "">("");
  const [hostOverride, setHostOverride] = useState("DEMO-WKS-01");
  const [autoRespond, setAutoRespond] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<MlranAnalysisResponse | null>(null);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [detRows, sk, pt, sampleRows] = await Promise.all([
        getDetections(),
        getMlranInfo().catch(() => null),
        getPytorchInfo().catch(() => null),
        getMlranSamples().catch(() => []),
      ]);
      setDetections(detRows);
      setSklearnInfo(sk);
      setPytorchInfo(pt);
      setSamples(sampleRows);
      if (sampleRows.length > 0) setSelectedSampleId((cur) => (cur === "" ? sampleRows[0].sampleId : cur));
      setError("");
    } catch {
      setError("Could not load detections from Sentra API.");
    }
  }, []);

  useEffect(() => {
    void loadData();
    return connectSecurityEvents((msg) => {
      if ((msg as { event?: string }).event === "threat:detected") void loadData();
    });
  }, [loadData]);

  async function runAnalysis() {
    if (selectedSampleId === "") return;
    setAnalyzing(true);
    setError("");
    try {
      const response = await analyzeMlranSample({
        sampleId: Number(selectedSampleId),
        host: hostOverride.trim() || undefined,
        sourceType: "real",
        triggerAutonomousResponse: autoRespond,
        engine,
      });
      setResult(response);
      await loadData();
    } catch {
      setError("Analysis failed. Verify AI engine container and selected model readiness.");
    } finally {
      setAnalyzing(false);
    }
  }

  const filtered = tab === "all" ? detections : detections.filter((d) => d.severity === tab);
  const maxImpact = Math.max(0.0001, ...(result?.analysis.contributingFeatures.map((f) => Math.abs(f.shapValue ?? f.impact ?? 0)) ?? []));

  return (
    <Layout title="Threat detection" description="Dual PyTorch MLP & Scikit-learn ExtraTrees ransomware detection on MLRan (Zenodo 23403681)">
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Card sx={{ mb: 2.5 }}>
        <CardHeader
          title="MLRan Ransomware Detection Lab"
          subheader="Choose between real PyTorch Deep Learning MLP (98.26% acc) or Scikit-learn ExtraTrees + SHAP TreeExplainer (97.23% acc)"
          action={
            <ToggleButtonGroup size="small" color="primary" exclusive value={engine} onChange={(_, v) => v && setEngine(v)}>
              <ToggleButton value="pytorch">PyTorch MLP {pytorchInfo?.ready ? "✓" : ""}</ToggleButton>
              <ToggleButton value="sklearn">Scikit-learn {sklearnInfo?.ready ? "✓" : ""}</ToggleButton>
            </ToggleButtonGroup>
          }
        />
        <CardContent sx={{ pt: 0 }}>
          <Grid container spacing={2} sx={{ alignItems: "center" }}>
            <Grid size={{ xs: 12, md: 6 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Held-out MLRan sample</InputLabel>
                <Select
                  label="Held-out MLRan sample"
                  value={selectedSampleId}
                  onChange={(e) => setSelectedSampleId(Number(e.target.value))}
                >
                  {samples.map((s) => (
                    <MenuItem key={s.sampleId} value={s.sampleId}>
                      #{s.sampleId} — {s.family} ({s.trueLabel}, {s.year}) · {s.activeFeatureCount} active signals
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <TextField size="small" fullWidth label="Endpoint hostname" value={hostOverride} onChange={(e) => setHostOverride(e.target.value)} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Button fullWidth variant="contained" startIcon={<PlayArrowIcon />} onClick={() => void runAnalysis()} disabled={analyzing || selectedSampleId === ""}>
                {analyzing ? "Analyzing…" : `Analyze (${engine === "pytorch" ? "PyTorch" : "Sklearn"})`}
              </Button>
            </Grid>
          </Grid>

          <FormControlLabel
            sx={{ mt: 1 }}
            control={<Checkbox size="small" checked={autoRespond} onChange={(e) => setAutoRespond(e.target.checked)} />}
            label={<Typography variant="body2">Auto-trigger safe simulated incident, firewall block &amp; autonomous response if High Risk</Typography>}
          />

          {result && (
            <Box sx={{ mt: 2.5, p: 2.25, borderRadius: 2, border: "1px solid", borderColor: "divider", bgcolor: "#F8FAFB" }}>
              <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ mb: 2, justifyContent: "space-between" }}>
                <Box>
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                    {result.analysis.prediction === "ransomware" ? <WarningAmberIcon color="error" /> : <CheckCircleIcon color="success" />}
                    <Typography variant="h6">{result.analysis.threatType}</Typography>
                    <SeverityBadge severity={result.analysis.severity} />
                    <Chip size="small" variant="outlined" label={result.analysis.modelVersion} />
                  </Stack>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    Prediction: <strong>{result.analysis.prediction.toUpperCase()}</strong> · Score:{" "}
                    <strong>{(result.analysis.modelScore * 100).toFixed(2)}%</strong> · Risk: <strong>{result.analysis.riskLevel}</strong> · Ground truth:{" "}
                    <strong>{result.analysis.sampleMetadata?.trueLabel?.toUpperCase() ?? "n/a"}</strong>
                  </Typography>
                </Box>
                <Stack direction="row" spacing={1}>
                  {result.autonomousOutcome?.incident && (
                    <Button size="small" variant="outlined" onClick={() => navigate(`/incidents/${result.autonomousOutcome!.incident!.incidentId}`)}>
                      View {result.autonomousOutcome.incident.incidentId}
                    </Button>
                  )}
                  {result.autonomousOutcome?.incident && (
                    <Button size="small" variant="contained" onClick={() => navigate(`/explainability?incident=${result.autonomousOutcome!.incident!.incidentId}`)}>
                      SHAP view
                    </Button>
                  )}
                </Stack>
              </Stack>

              {result.autonomousOutcome && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                  Safe autonomous response executed (simulation): Incident <strong>{result.autonomousOutcome.incident?.incidentId}</strong> created, Firewall blocked <strong>{result.autonomousOutcome.firewallEvent?.destination}</strong>, Response <strong>{result.autonomousOutcome.responseAction?.actionType}</strong> recorded.
                </Alert>
              )}

              <Grid container spacing={2.5}>
                <Grid size={{ xs: 12, md: 7 }}>
                  <Stack direction="row" spacing={1} sx={{ mb: 1.5, alignItems: "center" }}>
                    <PsychologyIcon fontSize="small" color="primary" />
                    <Typography variant="subtitle2">
                      Top feature attributions ({result.analysis.attributionMethod === "gradient_x_input" ? "PyTorch Input×Grad" : "SHAP TreeExplainer"})
                    </Typography>
                  </Stack>
                  <Stack spacing={1}>
                    {result.analysis.contributingFeatures.slice(0, 6).map((f) => {
                      const val = f.shapValue ?? f.impact ?? 0;
                      const pos = val >= 0;
                      return (
                        <Box key={f.feature} sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                          <Typography variant="caption" noWrap title={f.feature} sx={{ width: 200, fontFamily: '"IBM Plex Mono", monospace' }}>
                            {f.feature}
                          </Typography>
                          <LinearProgress
                            variant="determinate"
                            color={pos ? "error" : "success"}
                            value={Math.min(100, (Math.abs(val) / maxImpact) * 100)}
                            sx={{ flex: 1, height: 7, borderRadius: 4 }}
                          />
                          <Typography variant="caption" sx={{ width: 64, textAlign: "right", fontFamily: '"IBM Plex Mono", monospace' }}>
                            {val >= 0 ? "+" : ""}{val.toFixed(4)}
                          </Typography>
                        </Box>
                      );
                    })}
                  </Stack>
                </Grid>
                <Grid size={{ xs: 12, md: 5 }}>
                  <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Active behavioural signal groups</Typography>
                  <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
                    {Object.entries(result.analysis.categoryBreakdown).map(([cat, count]) => (
                      <Chip key={cat} size="small" label={`${cat}: ${count}`} variant="outlined" />
                    ))}
                  </Stack>
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>
                    {result.analysis.activeFeatureCount} of {result.analysis.totalFeatureCount} RFE features active in this execution vector.
                  </Typography>
                </Grid>
              </Grid>
            </Box>
          )}
        </CardContent>
      </Card>

      <Card>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: "1px solid", borderColor: "divider" }}>
          <Tab value="all" label="All" />
          <Tab value="critical" label="Critical" />
          <Tab value="high" label="High" />
          <Tab value="medium" label="Medium" />
          <Tab value="low" label="Low" />
        </Tabs>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Detection</TableCell>
                <TableCell>Host</TableCell>
                <TableCell>Classification</TableCell>
                <TableCell>Model</TableCell>
                <TableCell>Score</TableCell>
                <TableCell>Severity</TableCell>
                <TableCell>Time</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filtered.map((d) => (
                <TableRow key={d.detectionId} hover>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{d.detectionId}</TableCell>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{d.host}</TableCell>
                  <TableCell>{d.threatType}</TableCell>
                  <TableCell><Chip size="small" variant="outlined" label={d.modelVersion ?? d.model} sx={{ fontSize: 11 }} /></TableCell>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{d.modelScore !== undefined ? `${(d.modelScore * 100).toFixed(1)}%` : "n/a"}</TableCell>
                  <TableCell><SeverityBadge severity={d.severity} /></TableCell>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{d.timestamp.replace("T", " ").slice(0, 19)}</TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4, color: "text.secondary" }}>No detections recorded yet.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
    </Layout>
  );
}
