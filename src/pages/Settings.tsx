import { useEffect, useState } from "react";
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
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import Layout from "../components/Layout";
import { useAuth } from "../auth/AuthContext";
import { apiRequest } from "../services/api";
import { listUsers, updateUserRole } from "../services/auth";
import type { AuthUser } from "../services/auth";
import { getSystemHealth } from "../services/health";
import type { SystemHealth } from "../services/health";
import { getMlranInfo, getPytorchInfo } from "../services/detections";
import type { MlranModelInfo, PytorchModelInfo } from "../services/detections";

interface BackendSettings {
  autoResponseEnabled: boolean;
  detectionSensitivity?: string;
}

export default function Settings() {
  const { user } = useAuth();
  const [autoResponseEnabled, setAutoResponseEnabled] = useState(false);
  const [detectionSensitivity, setDetectionSensitivity] = useState("balanced");
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [sklearnInfo, setSklearnInfo] = useState<MlranModelInfo | null>(null);
  const [pytorchInfo, setPytorchInfo] = useState<PytorchModelInfo | null>(null);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const isAdmin = user?.role === "Admin";

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiRequest<BackendSettings>("/settings"),
      getSystemHealth(),
      getMlranInfo().catch(() => null),
      getPytorchInfo().catch(() => null),
      isAdmin ? listUsers().catch(() => []) : Promise.resolve([]),
    ])
      .then(([settings, currentHealth, sk, pt, userList]) => {
        if (cancelled) return;
        setAutoResponseEnabled(settings.autoResponseEnabled);
        setDetectionSensitivity(settings.detectionSensitivity ?? "balanced");
        setHealth(currentHealth);
        setSklearnInfo(sk);
        setPytorchInfo(pt);
        setUsers(userList);
      })
      .catch(() => { if (!cancelled) setError("Settings could not be loaded."); });
    return () => { cancelled = true; };
  }, [isAdmin]);

  async function save() {
    setSaving(true); setError(""); setMessage("");
    try {
      await apiRequest("/settings", { method: "PATCH", body: JSON.stringify({ autoResponseEnabled, detectionSensitivity }) });
      setMessage("Policy settings saved.");
    } catch {
      setError("Settings could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRoleChange(userId: string, role: AuthUser["role"]) {
    setError(""); setMessage("");
    try {
      const updated = await updateUserRole(userId, role);
      setUsers((rows) => rows.map((r) => (r.id === userId ? { ...r, role: updated.role } : r)));
      setMessage(`Updated ${updated.username} to ${updated.role}.`);
    } catch {
      setError("Could not update user role.");
    }
  }

  return (
    <Layout title="Settings" description="Policy configuration, PPT stack providers, model provenance, and RBAC management">
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {message && <Alert severity="success" sx={{ mb: 2 }}>{message}</Alert>}

      <Stack spacing={2.5}>
        <Card>
          <CardHeader title="Autonomous decision policy" />
          <CardContent sx={{ pt: 0 }}>
            <FormControlLabel
              control={<Checkbox checked={autoResponseEnabled} disabled={!isAdmin} onChange={(e) => setAutoResponseEnabled(e.target.checked)} />}
              label="Automatically create incident, firewall block & simulated response record for High Risk detections"
            />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mt: 2, justifyContent: "space-between", alignItems: { sm: "center" } }}>
              <FormControl size="small" sx={{ minWidth: 200 }}>
                <InputLabel>Sensitivity profile</InputLabel>
                <Select label="Sensitivity profile" value={detectionSensitivity} disabled={!isAdmin} onChange={(e) => setDetectionSensitivity(e.target.value)}>
                  <MenuItem value="conservative">Conservative</MenuItem>
                  <MenuItem value="balanced">Balanced</MenuItem>
                  <MenuItem value="aggressive">Aggressive</MenuItem>
                </Select>
              </FormControl>
              {isAdmin && (
                <Button variant="contained" onClick={() => void save()} disabled={saving}>
                  {saving ? "Saving…" : "Save policy"}
                </Button>
              )}
            </Stack>
          </CardContent>
        </Card>

        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, lg: 6 }}>
            <Card sx={{ height: "100%" }}>
              <CardHeader title="Runtime providers" />
              <CardContent sx={{ pt: 0 }}>
                <Grid container spacing={2}>
                  {[
                    ["MongoDB", health?.mongodb ?? "Unknown"],
                    ["PyTorch MLP", health?.pytorchModelReady ? "Ready" : "Unavailable"],
                    ["Scikit-learn ExtraTrees", health?.mlranModelReady ? "Ready" : "Unavailable"],
                    ["SHAP Explainability", health?.shapReady ? "Ready" : "Unavailable"],
                    ["LangChain + FAISS RAG", health?.faissReady ? "Ready" : "Unavailable"],
                    ["Llama 3.1 (Ollama)", health?.llamaAvailable ? "Online" : "Offline (optional)"],
                    ["Windows Defender Firewall", health?.firewallMode ?? "Unknown"],
                    ["Autonomous Response", health?.responseMode ?? "Unknown"],
                  ].map(([k, v]) => (
                    <Grid key={k} size={{ xs: 6 }}>
                      <Typography variant="caption" color="text.secondary">{k}</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>{v}</Typography>
                    </Grid>
                  ))}
                </Grid>
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, lg: 6 }}>
            <Card sx={{ height: "100%" }}>
              <CardHeader title="MLRan models provenance (Zenodo 23403681)" />
              <CardContent sx={{ pt: 0 }}>
                <Stack spacing={1.5}>
                  <Box>
                    <Typography variant="caption" color="text.secondary">PyTorch Deep Learning MLP</Typography>
                    <Typography variant="body2">
                      {pytorchInfo?.ready
                        ? `${pytorchInfo.modelVersion} · ${((pytorchInfo.metrics?.held_out_test.accuracy ?? 0) * 100).toFixed(2)}% test acc · ROC-AUC ${pytorchInfo.metrics?.held_out_test.roc_auc.toFixed(4)}`
                        : "Unavailable"}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">Scikit-learn Ensemble + SHAP</Typography>
                    <Typography variant="body2">
                      {sklearnInfo?.ready
                        ? `${sklearnInfo.modelVersion} · ${((sklearnInfo.metrics?.held_out_test.accuracy ?? 0) * 100).toFixed(2)}% test acc · ROC-AUC ${sklearnInfo.metrics?.held_out_test.roc_auc.toFixed(4)}`
                        : "Unavailable"}
                    </Typography>
                  </Box>
                  <Chip size="small" variant="outlined" label="Dataset License: CC BY 4.0 (4,880 samples, 64 ransomware families)" sx={{ alignSelf: "flex-start" }} />
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {isAdmin && (
          <Card>
            <CardHeader title="User access & RBAC management" />
            <TableContainer>
              <Table size="small">
                <TableHead><TableRow><TableCell>User</TableCell><TableCell>Username</TableCell><TableCell>Email</TableCell><TableCell>Role</TableCell></TableRow></TableHead>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>{u.displayName}</TableCell>
                      <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{u.username}</TableCell>
                      <TableCell>{u.email}</TableCell>
                      <TableCell>
                        <Select size="small" value={u.role} onChange={(e) => void handleRoleChange(u.id, e.target.value as AuthUser["role"])} sx={{ minWidth: 160 }}>
                          <MenuItem value="Admin">Admin</MenuItem>
                          <MenuItem value="Security Analyst">Security Analyst</MenuItem>
                          <MenuItem value="Viewer">Viewer</MenuItem>
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        )}
      </Stack>
    </Layout>
  );
}
