import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  FormControl,
  InputLabel,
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
import DownloadIcon from "@mui/icons-material/Download";
import Layout from "../components/Layout";
import SeverityBadge from "../components/SeverityBadge";
import type { Incident, FirewallEvent, ResponseAction } from "../data/mock";
import { getIncidents } from "../services/incidents";
import { getFirewallEvents, getResponseActions } from "../services/security";
import { apiRequest } from "../services/api";

function downloadFile(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function toCsv(rows: Array<Record<string, unknown>>): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
}

export default function ReportsLogs() {
  const [tab, setTab] = useState("incidents");
  const [query, setQuery] = useState("");
  const [range, setRange] = useState("all");
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [firewallEvents, setFirewallEvents] = useState<Array<FirewallEvent & { timestamp?: string }>>([]);
  const [responseActions, setResponseActions] = useState<Array<ResponseAction & { timestamp?: string }>>([]);
  const [logs, setLogs] = useState<Array<{ category: string; severity: Incident["severity"]; message: string; timestamp: string }>>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getIncidents(),
      getFirewallEvents(),
      getResponseActions(),
      apiRequest<Array<{ category: string; severity: Incident["severity"]; message: string; timestamp: string }>>("/logs?limit=200"),
    ])
      .then(([inc, fw, act, lg]) => {
        if (cancelled) return;
        setIncidents(inc); setFirewallEvents(fw); setResponseActions(act); setLogs(lg);
      })
      .catch(() => { if (!cancelled) setError("Reports and logs could not be loaded."); });
    return () => { cancelled = true; };
  }, []);

  const inRange = (ts?: string) => {
    if (range === "all" || !ts) return true;
    const ms = Date.parse(ts);
    if (Number.isNaN(ms)) return true;
    const hours = range === "24h" ? 24 : range === "7d" ? 24 * 7 : 24 * 30;
    return ms >= Date.now() - hours * 3600 * 1000;
  };
  const filterText = (s: string) => !query || s.toLowerCase().includes(query.toLowerCase());

  const filteredIncidents = incidents.filter((i) => inRange(i.detectedAt) && filterText(`${i.id} ${i.title} ${i.host}`));
  const filteredFirewall = firewallEvents.filter((e) => inRange(e.timestamp) && filterText(`${e.id} ${e.source} ${e.destination} ${e.reason}`));
  const filteredResponses = responseActions.filter((a) => inRange(a.timestamp) && filterText(`${a.id} ${a.action} ${a.target} ${a.trigger}`));
  const filteredLogs = logs.filter((l) => inRange(l.timestamp) && filterText(`${l.category} ${l.message}`));

  function handleExport(format: "csv" | "json") {
    const activeData =
      tab === "incidents" ? filteredIncidents : tab === "firewall" ? filteredFirewall : tab === "response" ? filteredResponses : filteredLogs;
    if (format === "json") downloadFile(`sentra-${tab}.json`, JSON.stringify(activeData, null, 2), "application/json");
    else downloadFile(`sentra-${tab}.csv`, toCsv(activeData as unknown as Array<Record<string, unknown>>), "text/csv");
  }

  return (
    <Layout title="Reports & analytics" description="Searchable, exportable history of incidents, firewall actions, responses, and MongoDB logs">
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mb: 2, justifyContent: "space-between" }}>
        <Stack direction="row" spacing={1.5} sx={{ flexWrap: "wrap" }}>
          <TextField size="small" placeholder="Search logs…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <FormControl size="small" sx={{ minWidth: 140 }}>
            <InputLabel>Time range</InputLabel>
            <Select label="Time range" value={range} onChange={(e) => setRange(e.target.value)}>
              <MenuItem value="all">All time</MenuItem>
              <MenuItem value="24h">Last 24 hours</MenuItem>
              <MenuItem value="7d">Last 7 days</MenuItem>
              <MenuItem value="30d">Last 30 days</MenuItem>
            </Select>
          </FormControl>
        </Stack>
        <Stack direction="row" spacing={1}>
          <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={() => handleExport("csv")}>Export CSV</Button>
          <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={() => handleExport("json")}>Export JSON</Button>
        </Stack>
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Card>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: "1px solid", borderColor: "divider" }}>
          <Tab value="incidents" label="Incidents" />
          <Tab value="firewall" label="Firewall actions" />
          <Tab value="response" label="Autonomous response" />
          <Tab value="logs" label="System activity" />
        </Tabs>

        {tab === "incidents" && (
          <TableContainer><Table size="small"><TableHead><TableRow><TableCell>Incident</TableCell><TableCell>Title</TableCell><TableCell>Severity</TableCell><TableCell>Status</TableCell><TableCell>Time</TableCell></TableRow></TableHead>
            <TableBody>{filteredIncidents.map((i) => (
              <TableRow key={i.id} hover><TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{i.id}</TableCell><TableCell>{i.title}</TableCell><TableCell><SeverityBadge severity={i.severity} /></TableCell><TableCell sx={{ textTransform: "capitalize" }}>{i.status}</TableCell><TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{i.detectedAt.replace("T", " ").slice(0, 19)}</TableCell></TableRow>
            ))}</TableBody></Table></TableContainer>
        )}
        {tab === "firewall" && (
          <TableContainer><Table size="small"><TableHead><TableRow><TableCell>Event</TableCell><TableCell>Source</TableCell><TableCell>Destination</TableCell><TableCell>Action</TableCell><TableCell>Time</TableCell></TableRow></TableHead>
            <TableBody>{filteredFirewall.map((e) => (
              <TableRow key={e.id} hover><TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{e.id}</TableCell><TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{e.source}</TableCell><TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{e.destination}:{e.port}</TableCell><TableCell><Chip size="small" color={e.action === "blocked" ? "error" : "success"} label={e.action} /></TableCell><TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{e.time}</TableCell></TableRow>
            ))}</TableBody></Table></TableContainer>
        )}
        {tab === "response" && (
          <TableContainer><Table size="small"><TableHead><TableRow><TableCell>Action</TableCell><TableCell>Description</TableCell><TableCell>Target</TableCell><TableCell>Outcome</TableCell><TableCell>Time</TableCell></TableRow></TableHead>
            <TableBody>{filteredResponses.map((a) => (
              <TableRow key={a.id} hover><TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{a.id}</TableCell><TableCell sx={{ textTransform: "capitalize" }}>{a.action}</TableCell><TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{a.target}</TableCell><TableCell sx={{ textTransform: "capitalize" }}>{a.outcome}</TableCell><TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{a.time}</TableCell></TableRow>
            ))}</TableBody></Table></TableContainer>
        )}
        {tab === "logs" && (
          <Box sx={{ p: 2, fontFamily: '"IBM Plex Mono", monospace', fontSize: 12 }}>
            {filteredLogs.map((l, idx) => (
              <Typography key={`${l.timestamp}-${idx}`} variant="caption" sx={{ display: "block", py: 0.75, borderBottom: "1px solid #EEF4F6", fontFamily: "inherit" }}>
                {l.timestamp.replace("T", " ").slice(0, 19)} — [{l.severity}] <strong>{l.category}</strong>: {l.message}
              </Typography>
            ))}
            {filteredLogs.length === 0 && <Typography variant="body2" color="text.secondary">No system logs match filter.</Typography>}
          </Box>
        )}
      </Card>
    </Layout>
  );
}
