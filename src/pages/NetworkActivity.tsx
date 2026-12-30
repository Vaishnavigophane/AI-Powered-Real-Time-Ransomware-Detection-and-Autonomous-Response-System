import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, Chip, Grid, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import Layout from "../components/Layout";
import SeverityBadge from "../components/SeverityBadge";
import { getMonitoringEvents } from "../services/monitoring";
import type { LiveEvent } from "../services/monitoring";
import { getFirewallEvents } from "../services/security";
import type { FirewallEvent } from "../data/mock";

export default function NetworkActivity() {
  const [netEvents, setNetEvents] = useState<LiveEvent[]>([]);
  const [fwEvents, setFwEvents] = useState<FirewallEvent[]>([]);

  useEffect(() => {
    let cancelled = false;
    function load() {
      Promise.all([getMonitoringEvents(), getFirewallEvents()])
        .then(([mon, fw]) => {
          if (cancelled) return;
          setNetEvents(
            mon.filter((e) => {
              const m = e.message.toLowerCase();
              return m.includes("network") || m.includes("dns") || m.includes("connection") || m.includes("scapy");
            }),
          );
          setFwEvents(fw);
        })
        .catch(() => undefined);
    }
    load();
    const timer = window.setInterval(load, 5000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);

  const blocked = fwEvents.filter((e) => e.action === "blocked").length;

  return (
    <Layout title="Network activity" description="Outbound connections (psutil), DNS capture (Scapy), and firewall evaluations">
      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card><CardContent><Typography variant="caption" color="text.secondary">Network / DNS events</Typography><Typography variant="h5">{netEvents.length}</Typography></CardContent></Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card><CardContent><Typography variant="caption" color="text.secondary">Firewall events</Typography><Typography variant="h5" color="info.main">{fwEvents.length}</Typography></CardContent></Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card><CardContent><Typography variant="caption" color="text.secondary">Blocked connections</Typography><Typography variant="h5" color="error.main">{blocked}</Typography></CardContent></Card>
        </Grid>
      </Grid>

      <Card sx={{ mb: 2.5 }}>
        <CardHeader title="Endpoint network & DNS stream (psutil / Scapy)" />
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Time</TableCell>
                <TableCell>Host</TableCell>
                <TableCell>Activity</TableCell>
                <TableCell>Source</TableCell>
                <TableCell>Severity</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {netEvents.map((e) => (
                <TableRow key={e.id} hover>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{e.time}</TableCell>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{e.host}</TableCell>
                  <TableCell>{e.message}</TableCell>
                  <TableCell><Chip size="small" variant="outlined" label={e.sourceType ?? "real"} /></TableCell>
                  <TableCell><SeverityBadge severity={e.severity} /></TableCell>
                </TableRow>
              ))}
              {netEvents.length === 0 && (
                <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: "text.secondary" }}>No network/DNS events recorded yet. Run agent.py (add --enable-scapy with Npcap/Admin for DNS packet capture).</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <Card>
        <CardHeader title="Firewall decisions (Windows Defender Firewall adapter)" />
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Time</TableCell>
                <TableCell>Source</TableCell>
                <TableCell>Destination</TableCell>
                <TableCell>Action</TableCell>
                <TableCell>Reason</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {fwEvents.slice(0, 15).map((e) => (
                <TableRow key={e.id} hover>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{e.time}</TableCell>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{e.source}</TableCell>
                  <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{e.destination}:{e.port}</TableCell>
                  <TableCell><Chip size="small" color={e.action === "blocked" ? "error" : "success"} label={e.action} /></TableCell>
                  <TableCell>{e.reason}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
    </Layout>
  );
}
