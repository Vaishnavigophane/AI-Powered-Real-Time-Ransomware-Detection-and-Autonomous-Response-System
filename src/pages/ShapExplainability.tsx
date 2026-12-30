import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Alert,
  Box,
  Card,
  CardContent,
  CardHeader,
  Chip,
  FormControl,
  Grid,
  InputLabel,
  LinearProgress,
  MenuItem,
  Select,
  Stack,
  Typography,
} from "@mui/material";
import Layout from "../components/Layout";
import { getIncidents } from "../services/incidents";
import { getShapExplanation } from "../services/security";
import type { Incident } from "../data/mock";

interface ExplanationFeature {
  feature: string;
  category?: string;
  value?: number;
  shapValue?: number;
  impact?: number;
}

interface Explanation {
  incidentId: string;
  prediction: string;
  features: ExplanationFeature[];
}

export default function ShapExplainability() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [incidentId, setIncidentId] = useState(() => searchParams.get("incident") ?? "");
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    getIncidents()
      .then((rows) => {
        if (cancelled) return;
        setIncidents(rows);
        setIncidentId((cur) => cur || rows[0]?.id || "");
      })
      .catch(() => { if (!cancelled) setError("Incidents could not be loaded."); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!incidentId) return;
    let cancelled = false;
    setError("");
    getShapExplanation(incidentId)
      .then((res) => {
        if (!cancelled) { setExplanation(res as Explanation); setError(""); }
      })
      .catch(() => {
        if (!cancelled) { setExplanation(null); setError("No stored model explanation is available for this incident."); }
      });
    return () => { cancelled = true; };
  }, [incidentId]);

  const incident = incidents.find((item) => item.id === incidentId);
  const features = explanation?.features ?? [];
  const maxAbs = Math.max(0.0001, ...features.map((f) => Math.abs(f.shapValue ?? f.impact ?? 0)));

  return (
    <Layout title="SHAP explainability" description="Transparent feature contributions computed by SHAP TreeExplainer & PyTorch Input×Grad">
      <FormControl size="small" sx={{ minWidth: 320, mb: 2.5 }}>
        <InputLabel>Incident</InputLabel>
        <Select
          label="Incident"
          value={incidentId}
          onChange={(e) => {
            setIncidentId(e.target.value);
            if (e.target.value) setSearchParams({ incident: e.target.value });
          }}
        >
          {incidents.map((item) => <MenuItem key={item.id} value={item.id}>{item.id} — {item.title}</MenuItem>)}
        </Select>
      </FormControl>

      {error && <Alert severity="info" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Card sx={{ height: "100%" }}>
            <CardHeader
              title="Feature contributions"
              subheader={incident ? `${incident.host} — ${explanation?.prediction ?? incident.vector}` : undefined}
            />
            <CardContent sx={{ pt: 0 }}>
              {features.length > 0 ? (
                <Stack spacing={1.75}>
                  {features.map((f) => {
                    const val = f.shapValue ?? f.impact ?? 0;
                    const pos = val >= 0;
                    return (
                      <Box key={f.feature} sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                        <Box sx={{ width: 220, flexShrink: 0 }}>
                          <Typography variant="caption" noWrap title={f.feature} sx={{ display: "block", fontFamily: '"IBM Plex Mono", monospace' }}>
                            {f.feature}
                          </Typography>
                          {f.category && <Chip size="small" label={f.category} sx={{ height: 18, fontSize: 10, mt: 0.25 }} />}
                        </Box>
                        <LinearProgress
                          variant="determinate"
                          color={pos ? "error" : "success"}
                          value={Math.min(100, (Math.abs(val) / maxAbs) * 100)}
                          sx={{ flex: 1, height: 8, borderRadius: 4 }}
                        />
                        <Typography variant="caption" sx={{ width: 72, textAlign: "right", fontFamily: '"IBM Plex Mono", monospace', color: pos ? "error.main" : "success.main" }}>
                          {val >= 0 ? "+" : ""}{val.toFixed(4)}
                        </Typography>
                      </Box>
                    );
                  })}
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: "center" }}>
                  No feature contributions stored for this incident.
                </Typography>
              )}
              <Stack direction="row" spacing={2} sx={{ mt: 3 }}>
                <Chip size="small" color="error" variant="outlined" label="Positive = Pushes toward ransomware" />
                <Chip size="small" color="success" variant="outlined" label="Negative = Pushes toward benign" />
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, lg: 4 }}>
          <Card sx={{ height: "100%" }}>
            <CardHeader title="Model decision summary" />
            <CardContent sx={{ pt: 0 }}>
              <Stack spacing={2}>
                {[
                  ["Classification", explanation?.prediction ?? incident?.vector ?? "—"],
                  ["Risk level", incident?.riskLevel ?? "—"],
                  ["Model score", incident?.modelScore !== undefined ? `${(incident.modelScore * 100).toFixed(2)}%` : "—"],
                  ["Model version", incident?.modelVersion ?? "Unavailable"],
                  ["Top driving signal", features[0]?.feature ?? "Unavailable"],
                ].map(([k, v]) => (
                  <Box key={k}>
                    <Typography variant="caption" color="text.secondary">{k}</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500, wordBreak: "break-word" }}>{v}</Typography>
                  </Box>
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Layout>
  );
}
