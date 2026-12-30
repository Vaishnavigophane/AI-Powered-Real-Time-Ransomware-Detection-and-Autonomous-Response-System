import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Alert,
  Card,
  Chip,
  FormControl,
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
import Layout from "../components/Layout";
import SeverityBadge from "../components/SeverityBadge";
import type { Incident } from "../data/mock";
import { getIncidents } from "../services/incidents";
import { connectSecurityEvents } from "../services/monitoring";

const statusColor: Record<Incident["status"], "error" | "warning" | "info" | "success"> = {
  active: "error",
  investigating: "warning",
  contained: "info",
  resolved: "success",
};

export default function Incidents() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [severity, setSeverity] = useState("all");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const paramQ = searchParams.get("q");
    if (paramQ !== null && paramQ !== query) setQuery(paramQ);
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadData = useCallback(async () => {
    try {
      setIncidents(await getIncidents());
      setError("");
    } catch {
      setError("Incidents could not be loaded from Sentra API.");
    }
  }, []);

  useEffect(() => {
    void loadData();
    return connectSecurityEvents((msg) => {
      const name = (msg as { event?: string }).event;
      if (name === "incident:created" || name === "incident:updated") void loadData();
    });
  }, [loadData]);

  const filtered = useMemo(() => {
    return incidents.filter((i) => {
      if (severity !== "all" && i.severity !== severity) return false;
      if (status !== "all" && i.status !== status) return false;
      if (query && !`${i.title} ${i.host} ${i.id} ${i.vector}`.toLowerCase().includes(query.toLowerCase())) return false;
      return true;
    });
  }, [incidents, severity, status, query]);

  return (
    <Layout title="Incidents" description="Security incidents logged in MongoDB by Sentra AI and analysts">
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mb: 2, alignItems: { sm: "center" } }}>
        <TextField
          size="small"
          placeholder="Search incidents, hosts, IDs…"
          value={query}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            if (val.trim()) setSearchParams({ q: val });
            else setSearchParams({});
          }}
          sx={{ minWidth: 240 }}
        />
        <FormControl size="small" sx={{ minWidth: 150 }}>
          <InputLabel>Severity</InputLabel>
          <Select label="Severity" value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <MenuItem value="all">All severities</MenuItem>
            <MenuItem value="critical">Critical</MenuItem>
            <MenuItem value="high">High</MenuItem>
            <MenuItem value="medium">Medium</MenuItem>
            <MenuItem value="low">Low</MenuItem>
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 150 }}>
          <InputLabel>Status</InputLabel>
          <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <MenuItem value="all">All statuses</MenuItem>
            <MenuItem value="active">Active</MenuItem>
            <MenuItem value="investigating">Investigating</MenuItem>
            <MenuItem value="contained">Contained</MenuItem>
            <MenuItem value="resolved">Resolved</MenuItem>
          </Select>
        </FormControl>
        <Typography variant="body2" color="text.secondary">
          {filtered.length} of {incidents.length} incidents
        </Typography>
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Card>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Incident</TableCell>
                <TableCell>Title</TableCell>
                <TableCell>Host</TableCell>
                <TableCell>Severity</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Detected</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filtered.map((i) => (
                <TableRow key={i.id} hover onClick={() => navigate(`/incidents/${i.id}`)} sx={{ cursor: "pointer" }}>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{i.id}</TableCell>
                  <TableCell>
                    {i.title}
                    {i.sourceType === "seed" && <Chip size="small" color="warning" label="Seed" sx={{ ml: 1, height: 18, fontSize: 10 }} />}
                  </TableCell>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{i.host}</TableCell>
                  <TableCell><SeverityBadge severity={i.severity} /></TableCell>
                  <TableCell><Chip size="small" color={statusColor[i.status]} label={i.status} sx={{ textTransform: "capitalize", height: 22 }} /></TableCell>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{i.detectedAt.replace("T", " ").slice(0, 19)}</TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow><TableCell colSpan={6} align="center" sx={{ py: 4, color: "text.secondary" }}>No matching incidents.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
    </Layout>
  );
}
