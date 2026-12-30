import { useEffect, useState } from "react";
import {
  Alert,
  Avatar,
  Box,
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
  TextField,
  Typography,
} from "@mui/material";
import SendIcon from "@mui/icons-material/Send";
import SmartToyIcon from "@mui/icons-material/SmartToy";
import PersonIcon from "@mui/icons-material/Person";
import Layout from "../components/Layout";
import SeverityBadge from "../components/SeverityBadge";
import { getIncidents } from "../services/incidents";
import { askAssistant, getRagStatus } from "../services/security";
import type { RagStatus } from "../services/security";
import type { Incident } from "../data/mock";

interface Message {
  id: string;
  role: "user" | "assistant";
  text: string;
  sources?: string[];
  provider?: string;
}

const suggested = [
  "Why was this incident flagged and what is MITRE ATT&CK T1486?",
  "What containment response actions are recorded?",
  "What are the NIST and CISA recommended recovery steps?",
];

export default function AIAssistant() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [incidentId, setIncidentId] = useState("");
  const [ragStatus, setRagStatus] = useState<RagStatus | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([getIncidents().catch(() => []), getRagStatus().catch(() => null)]).then(([rows, rag]) => {
      setIncidents(rows);
      if (rows[0]) setIncidentId(rows[0].id);
      setRagStatus(rag);
    });
  }, []);

  const incident = incidents.find((item) => item.id === incidentId);

  async function send(text: string) {
    if (!text.trim() || loading) return;
    setError("");
    setInput("");
    setLoading(true);
    setMessages((cur) => [...cur, { id: crypto.randomUUID(), role: "user", text }]);
    try {
      const res = await askAssistant(text, incidentId || undefined);
      setMessages((cur) => [...cur, { id: crypto.randomUUID(), role: "assistant", text: res.answer, sources: res.sources, provider: res.provider }]);
    } catch {
      setError("RAG assistant request failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Layout title="AI security assistant (RAG)" description="LangChain + FAISS retrieval over MITRE ATT&CK, NIST & CISA guidance with optional Llama 3.1">
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mb: 2, alignItems: { sm: "center" } }}>
        <FormControl size="small" sx={{ minWidth: 280 }}>
          <InputLabel>Incident context</InputLabel>
          <Select label="Incident context" value={incidentId} onChange={(e) => setIncidentId(e.target.value)}>
            <MenuItem value="">Latest incident</MenuItem>
            {incidents.map((item) => <MenuItem key={item.id} value={item.id}>{item.id} — {item.title}</MenuItem>)}
          </Select>
        </FormControl>
        <Chip size="small" color={ragStatus?.langchain ? "success" : "warning"} label={ragStatus?.langchain ? "LangChain Active" : "LangChain Offline"} />
        <Chip size="small" color={ragStatus?.faiss ? "success" : "warning"} label={ragStatus?.faiss ? `FAISS (${ragStatus.indexedDocuments ?? 0} docs)` : "FAISS Offline"} />
        <Chip size="small" color={ragStatus?.llamaAvailable ? "success" : "default"} variant="outlined" label={ragStatus?.llamaAvailable ? "Llama 3.1 Online" : "Llama 3.1 Offline (Ollama)"} />
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 3.5 }}>
          <Card>
            <CardHeader title="Selected incident" />
            <CardContent sx={{ pt: 0 }}>
              {incident ? (
                <Stack spacing={1.25}>
                  <Box><SeverityBadge severity={incident.severity} /></Box>
                  <Typography variant="subtitle2">{incident.title}</Typography>
                  <Typography variant="caption" color="text.secondary">{incident.host} · {incident.status}</Typography>
                  <Typography variant="body2" color="text.secondary">{incident.description}</Typography>
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary">No incident selected.</Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, lg: 8.5 }}>
          <Card sx={{ display: "flex", flexDirection: "column", minHeight: 540 }}>
            <CardContent sx={{ flex: 1, overflowY: "auto", maxHeight: 460 }}>
              <Stack spacing={2}>
                {messages.map((m) => (
                  <Stack key={m.id} direction={m.role === "user" ? "row-reverse" : "row"} spacing={1.25} sx={{ alignItems: "flex-start" }}>
                    <Avatar sx={{ width: 30, height: 30, bgcolor: m.role === "assistant" ? "primary.main" : "secondary.main" }}>
                      {m.role === "assistant" ? <SmartToyIcon sx={{ fontSize: 17 }} /> : <PersonIcon sx={{ fontSize: 17 }} />}
                    </Avatar>
                    <Box sx={{ maxWidth: "82%", p: 1.75, borderRadius: 2, bgcolor: m.role === "user" ? "#E6F7F5" : "#F8FAFB", border: "1px solid", borderColor: "divider" }}>
                      <Typography variant="body2" sx={{ whiteSpace: "pre-line", lineHeight: 1.6 }}>{m.text}</Typography>
                      {m.provider && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>Engine: {m.provider}</Typography>}
                      {m.sources && m.sources.length > 0 && (
                        <Stack direction="row" sx={{ mt: 1, flexWrap: "wrap", gap: 0.5 }}>
                          {m.sources.map((src) => <Chip key={src} size="small" variant="outlined" label={src} sx={{ fontSize: 10, height: 20 }} />)}
                        </Stack>
                      )}
                    </Box>
                  </Stack>
                ))}
                {loading && <Typography variant="caption" color="text.secondary">Retrieving FAISS knowledge base &amp; generating answer…</Typography>}
                {!messages.length && !loading && (
                  <Typography variant="body2" color="text.secondary" sx={{ py: 6, textAlign: "center" }}>
                    Ask about the selected incident, MITRE ATT&amp;CK tactics, NIST/CISA recovery, or SHAP indicators.
                  </Typography>
                )}
              </Stack>
            </CardContent>
            <Box sx={{ p: 2, borderTop: "1px solid", borderColor: "divider" }}>
              <Stack direction="row" sx={{ mb: 1.5, flexWrap: "wrap", gap: 1 }}>
                {suggested.map((q) => (
                  <Chip key={q} size="small" label={q} onClick={() => void send(q)} clickable variant="outlined" />
                ))}
              </Stack>
              <Box component="form" onSubmit={(e) => { e.preventDefault(); void send(input); }} sx={{ display: "flex", gap: 1 }}>
                <TextField fullWidth size="small" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask the LangChain + FAISS RAG security assistant…" />
                <Button type="submit" variant="contained" disabled={loading} endIcon={<SendIcon />}>Send</Button>
              </Box>
            </Box>
          </Card>
        </Grid>
      </Grid>
    </Layout>
  );
}
