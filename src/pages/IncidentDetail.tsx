import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Grid,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import AnalyticsIcon from "@mui/icons-material/AnalyticsOutlined";
import ForumIcon from "@mui/icons-material/ForumOutlined";
import ShieldIcon from "@mui/icons-material/ShieldOutlined";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import Layout from "../components/Layout";
import SeverityBadge from "../components/SeverityBadge";
import type { Incident, ResponseAction } from "../data/mock";
import { getIncident, updateIncidentStatus } from "../services/incidents";
import { executeResponseAction, getResponseActions } from "../services/security";
import { useAuth } from "../auth/AuthContext";

export default function IncidentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [incident, setIncident] = useState<Incident | undefined>();
  const [responseActions, setResponseActions] = useState<ResponseAction[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    if (!id) return;
    Promise.all([getIncident(id), getResponseActions()])
      .then(([item, actions]) => {
        if (cancelled) return;
        setIncident(item);
        setResponseActions(actions.filter((action) => action.incidentId === id));
      })
      .catch(() => {
        if (!cancelled) setError("Incident data could not be loaded.");
      });
    return () => { cancelled = true; };
  }, [id]);

  if (error) return <Layout title="Incident unavailable"><Alert severity="error">{error}</Alert></Layout>;
  if (!incident) return <Layout title="Incident"><Typography color="text.secondary">Loading incident…</Typography></Layout>;

  const canManage = user?.role === "Admin" || user?.role === "Security Analyst";

  async function setStatus(status: Incident["status"]) {
    setError(""); setNotice("");
    try {
      setIncident(await updateIncidentStatus(incident!.id, status));
      setNotice(`Incident status updated to ${status}.`);
    } catch {
      setError("Could not update incident status.");
    }
  }

  async function simulateIsolate() {
    setError(""); setNotice("");
    try {
      await executeResponseAction({
        incidentId: incident!.id,
        actionType: "isolate_endpoint",
        target: incident!.host,
        reason: `Analyst containment from ${incident!.id}`,
      });
      const actions = await getResponseActions();
      setResponseActions(actions.filter((a) => a.incidentId === incident!.id));
      setNotice(`Simulated endpoint isolation recorded for ${incident!.host}.`);
    } catch {
      setError("Could not execute simulated containment.");
    }
  }

  return (
    <Layout title={incident.id} description={incident.title}>
      <Button startIcon={<ArrowBackIcon />} onClick={() => navigate("/incidents")} sx={{ mb: 2 }}>
        Back to incidents
      </Button>

      {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}

      <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ mb: 2.5, justifyContent: "space-between", alignItems: { md: "center" } }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <SeverityBadge severity={incident.severity} />
          <Chip size="small" label={incident.status} sx={{ textTransform: "capitalize" }} />
          <Typography variant="caption" sx={{ fontFamily: '"IBM Plex Mono", monospace', color: "text.secondary" }}>
            detected {incident.detectedAt.replace("T", " ").slice(0, 19)}
          </Typography>
        </Stack>
        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
          <Button size="small" variant="outlined" startIcon={<AnalyticsIcon />} onClick={() => navigate(`/explainability?incident=${incident.id}`)}>
            SHAP explanation
          </Button>
          <Button size="small" variant="outlined" startIcon={<ForumIcon />} onClick={() => navigate("/assistant")}>
            Ask assistant
          </Button>
          {canManage && (
            <Button size="small" variant="outlined" startIcon={<ShieldIcon />} onClick={() => void simulateIsolate()}>
              Simulate isolate
            </Button>
          )}
          {canManage && incident.status !== "contained" && incident.status !== "resolved" && (
            <Button size="small" variant="outlined" onClick={() => void setStatus("contained")}>
              Mark contained
            </Button>
          )}
          {canManage && incident.status !== "resolved" && (
            <Button size="small" variant="contained" startIcon={<CheckCircleIcon />} onClick={() => void setStatus("resolved")}>
              Mark resolved
            </Button>
          )}
        </Stack>
      </Stack>

      <Grid container spacing={2.5} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Card sx={{ height: "100%" }}>
            <CardHeader title="Summary" />
            <CardContent sx={{ pt: 0 }}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5, lineHeight: 1.65 }}>
                {incident.description}
              </Typography>
              <Grid container spacing={2}>
                {[
                  ["Affected host", incident.host],
                  ["Attack vector", incident.vector],
                  ["Model score", incident.modelScore !== undefined ? `${(incident.modelScore * 100).toFixed(2)}%` : incident.confidence !== undefined ? `${incident.confidence}%` : "—"],
                  ["Risk level", incident.riskLevel ?? "—"],
                  ["Model version", incident.modelVersion ?? "—"],
                  ["Assigned analyst", incident.assignedUser ?? "Unassigned"],
                ].map(([k, v]) => (
                  <Grid key={k} size={{ xs: 6, sm: 4 }}>
                    <Typography variant="caption" color="text.secondary">{k}</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>{v}</Typography>
                  </Grid>
                ))}
              </Grid>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, lg: 4 }}>
          <Card sx={{ height: "100%" }}>
            <CardHeader title="Actions taken" />
            <CardContent sx={{ pt: 0 }}>
              <List dense disablePadding>
                {incident.actionsTaken.map((a) => (
                  <ListItem key={a} disableGutters>
                    <ListItemIcon sx={{ minWidth: 28 }}><CheckCircleIcon fontSize="small" color="success" /></ListItemIcon>
                    <ListItemText primary={a} slotProps={{ primary: { variant: "body2" } }} />
                  </ListItem>
                ))}
                {incident.actionsTaken.length === 0 && <Typography variant="body2" color="text.secondary">No actions recorded.</Typography>}
              </List>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Card>
        <CardHeader title="Autonomous response timeline" />
        <CardContent sx={{ pt: 0 }}>
          {responseActions.length === 0 && <Typography variant="body2" color="text.secondary">No autonomous actions recorded for this incident.</Typography>}
          <Stack spacing={1.5}>
            {responseActions.map((a) => (
              <Box key={a.id} sx={{ pl: 2, borderLeft: "2px solid", borderColor: "primary.main" }}>
                <Typography variant="body2" sx={{ textTransform: "capitalize", fontWeight: 500 }}>
                  {a.action} — <span style={{ fontFamily: '"IBM Plex Mono", monospace', fontWeight: 400 }}>{a.target}</span>
                </Typography>
                <Typography variant="caption" color="text.secondary">{a.trigger} · {a.time}</Typography>
              </Box>
            ))}
          </Stack>
        </CardContent>
      </Card>

      <Typography variant="caption" color="text.secondary" sx={{ display: "block", textAlign: "center", mt: 2 }}>
        Inspect <Link to={`/explainability?incident=${incident.id}`} style={{ color: "#0D9488", fontWeight: 500 }}>SHAP breakdown</Link> or ask the{" "}
        <Link to="/assistant" style={{ color: "#0D9488", fontWeight: 500 }}>LangChain + FAISS RAG assistant</Link>.
      </Typography>
    </Layout>
  );
}
