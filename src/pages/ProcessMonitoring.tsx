import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, Chip, Grid, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from "@mui/material";
import Layout from "../components/Layout";
import SeverityBadge from "../components/SeverityBadge";
import { getMonitoringEvents } from "../services/monitoring";
import type { LiveEvent } from "../services/monitoring";

export default function ProcessMonitoring() {
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    function load() {
      getMonitoringEvents()
        .then((rows) => {
          if (!cancelled) {
            setEvents(rows.filter((e) => e.message.toLowerCase().includes("process")));
          }
        })
        .catch(() => undefined);
    }
    load();
    const timer = window.setInterval(load, 5000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);

  const filtered = events.filter((e) => !query || `${e.host} ${e.message}`.toLowerCase().includes(query.toLowerCase()));
  const createdCount = events.filter((e) => e.message.toLowerCase().includes("created")).length;
  const terminatedCount = events.filter((e) => e.message.toLowerCase().includes("terminated")).length;

  return (
    <Layout title="Process monitoring" description="Live process creation and termination telemetry collected by psutil">
      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card><CardContent><Typography variant="caption" color="text.secondary">Total process events</Typography><Typography variant="h5">{events.length}</Typography></CardContent></Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card><CardContent><Typography variant="caption" color="text.secondary">Processes created</Typography><Typography variant="h5" color="info.main">{createdCount}</Typography></CardContent></Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card><CardContent><Typography variant="caption" color="text.secondary">Processes terminated</Typography><Typography variant="h5" color="warning.main">{terminatedCount}</Typography></CardContent></Card>
        </Grid>
      </Grid>

      <Card>
        <CardHeader
          title="Process activity stream (psutil)"
          action={<TextField size="small" placeholder="Filter host or process…" value={query} onChange={(e) => setQuery(e.target.value)} />}
        />
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Time</TableCell>
                <TableCell>Host</TableCell>
                <TableCell>Event</TableCell>
                <TableCell>Source</TableCell>
                <TableCell>Severity</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filtered.map((e) => (
                <TableRow key={e.id} hover>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{e.time}</TableCell>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{e.host}</TableCell>
                  <TableCell>{e.message}</TableCell>
                  <TableCell><Chip size="small" variant="outlined" label={e.sourceType ?? "real"} /></TableCell>
                  <TableCell><SeverityBadge severity={e.severity} /></TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: "text.secondary" }}>No process events yet. Start endpoint-agent/agent.py to stream live psutil telemetry.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
    </Layout>
  );
}
