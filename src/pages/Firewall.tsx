import { useCallback, useEffect, useState } from "react";
import {
  Alert,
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
import BlockIcon from "@mui/icons-material/Block";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import LockOpenIcon from "@mui/icons-material/LockOpen";
import Layout from "../components/Layout";
import StatusIndicator from "../components/StatusIndicator";
import type { FirewallEvent } from "../data/mock";
import {
  blockFirewallTarget,
  createFirewallRule,
  deleteFirewallRule,
  getFirewallEvents,
  getFirewallRules,
  getFirewallStatus,
  unblockFirewallTarget,
  updateFirewallRule,
} from "../services/security";
import type { FirewallRuleItem } from "../services/security";
import { connectSecurityEvents } from "../services/monitoring";
import { useAuth } from "../auth/AuthContext";

export default function Firewall() {
  const { user } = useAuth();
  const [tab, setTab] = useState("all");
  const [firewallEvents, setFirewallEvents] = useState<Array<FirewallEvent & { timestamp: string }>>([]);
  const [rules, setRules] = useState<FirewallRuleItem[]>([]);
  const [firewallStatus, setFirewallStatus] = useState<{ enabled: boolean; mode: string; simulation: boolean } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [blockIp, setBlockIp] = useState("");
  const [blockPort, setBlockPort] = useState("443");
  const [blockReason, setBlockReason] = useState("Suspicious C2 traffic");
  const [submitting, setSubmitting] = useState(false);

  const [ruleName, setRuleName] = useState("");
  const [ruleTarget, setRuleTarget] = useState("");
  const [ruleAction, setRuleAction] = useState<"block" | "allow">("block");
  const [ruleReason, setRuleReason] = useState("");

  const canBlock = user?.role === "Admin" || user?.role === "Security Analyst";
  const isAdmin = user?.role === "Admin";

  const loadData = useCallback(async () => {
    try {
      const [events, status, ruleRows] = await Promise.all([getFirewallEvents(), getFirewallStatus(), getFirewallRules()]);
      setFirewallEvents(events);
      setFirewallStatus(status);
      setRules(ruleRows);
      setError("");
    } catch {
      setError("Firewall status, rules, or events could not be loaded.");
    }
  }, []);

  useEffect(() => {
    void loadData();
    return connectSecurityEvents((msg) => {
      if ((msg as { event?: string }).event === "firewall:event") void loadData();
    });
  }, [loadData]);

  async function handleBlock(e: React.FormEvent) {
    e.preventDefault();
    if (!blockIp.trim()) return;
    setSubmitting(true); setError(""); setNotice("");
    try {
      await blockFirewallTarget({ ip: blockIp.trim(), port: Number(blockPort) || 443, reason: blockReason.trim() || "Manual analyst block", createRule: true });
      setNotice(`Simulated Windows Defender Firewall block recorded for ${blockIp.trim()}.`);
      setBlockIp("");
      await loadData();
    } catch {
      setError("Could not block target.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUnblock(target: string) {
    setError(""); setNotice("");
    try {
      await unblockFirewallTarget({ ip: target, port: 443, reason: "Analyst released block" });
      setNotice(`Simulated unblock recorded for ${target}.`);
      await loadData();
    } catch {
      setError("Could not unblock target.");
    }
  }

  async function handleCreateRule(e: React.FormEvent) {
    e.preventDefault();
    if (!ruleName.trim() || !ruleTarget.trim() || !ruleReason.trim()) return;
    setSubmitting(true); setError(""); setNotice("");
    try {
      await createFirewallRule({ name: ruleName.trim(), action: ruleAction, target: ruleTarget.trim(), reason: ruleReason.trim(), enabled: true });
      setNotice(`Firewall rule "${ruleName.trim()}" created.`);
      setRuleName(""); setRuleTarget(""); setRuleReason("");
      await loadData();
    } catch {
      setError("Could not create firewall rule (Admin role required).");
    } finally {
      setSubmitting(false);
    }
  }

  const filteredEvents = tab === "all" ? firewallEvents : firewallEvents.filter((e) => e.action === tab);
  const blockedCount = firewallEvents.filter((e) => e.action === "blocked").length;
  const allowedCount = firewallEvents.filter((e) => e.action === "allowed").length;
  const activeRules = rules.filter((r) => r.enabled && r.action === "block").length;

  return (
    <Layout title="Firewall" description="Windows Defender Firewall API adapter & policy management (safe simulation mode)">
      <Alert severity="info" sx={{ mb: 2 }}>
        <strong>Safe simulation mode active:</strong> Blocking, unblocking, and rule edits are persisted in MongoDB and broadcast over WebSocket without altering host Windows Defender Firewall rules (real Cuckoo/VM enforcement is deferred to future work).
      </Alert>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}

      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}><Card><CardContent><Typography variant="caption" color="text.secondary">Blocked events</Typography><Typography variant="h5" color="error.main">{blockedCount}</Typography></CardContent></Card></Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}><Card><CardContent><Typography variant="caption" color="text.secondary">Allowed events</Typography><Typography variant="h5" color="success.main">{allowedCount}</Typography></CardContent></Card></Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}><Card><CardContent><Typography variant="caption" color="text.secondary">Active block rules</Typography><Typography variant="h5">{activeRules}</Typography></CardContent></Card></Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card>
            <CardContent sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div><Typography variant="caption" color="text.secondary">Provider mode</Typography><Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{firewallStatus?.mode ?? "Unavailable"}</Typography></div>
              <StatusIndicator label={firewallStatus?.enabled ? (firewallStatus.simulation ? "Simulation" : "Active") : "Offline"} state={firewallStatus?.enabled ? "active" : "offline"} />
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {canBlock && (
        <Grid container spacing={2} sx={{ mb: 2.5 }}>
          <Grid size={{ xs: 12, lg: 6 }}>
            <Card>
              <CardHeader title="Quick block IP / Host" />
              <CardContent component="form" onSubmit={handleBlock} sx={{ pt: 0 }}>
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12, sm: 8 }}><TextField size="small" fullWidth required label="IP or hostname" value={blockIp} onChange={(e) => setBlockIp(e.target.value)} /></Grid>
                  <Grid size={{ xs: 12, sm: 4 }}><TextField size="small" fullWidth type="number" label="Port" value={blockPort} onChange={(e) => setBlockPort(e.target.value)} /></Grid>
                  <Grid size={{ xs: 12 }}><TextField size="small" fullWidth required label="Reason" value={blockReason} onChange={(e) => setBlockReason(e.target.value)} /></Grid>
                  <Grid size={{ xs: 12 }} sx={{ display: "flex", justifyContent: "flex-end" }}>
                    <Button type="submit" variant="contained" startIcon={<BlockIcon />} disabled={submitting}>Block target (simulate)</Button>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>

          {isAdmin && (
            <Grid size={{ xs: 12, lg: 6 }}>
              <Card>
                <CardHeader title="Create firewall policy rule" />
                <CardContent component="form" onSubmit={handleCreateRule} sx={{ pt: 0 }}>
                  <Grid container spacing={1.5}>
                    <Grid size={{ xs: 12, sm: 8 }}><TextField size="small" fullWidth required label="Rule name" value={ruleName} onChange={(e) => setRuleName(e.target.value)} /></Grid>
                    <Grid size={{ xs: 12, sm: 4 }}>
                      <FormControl fullWidth size="small">
                        <InputLabel>Action</InputLabel>
                        <Select label="Action" value={ruleAction} onChange={(e) => setRuleAction(e.target.value as "block" | "allow")}>
                          <MenuItem value="block">Block</MenuItem>
                          <MenuItem value="allow">Allow</MenuItem>
                        </Select>
                      </FormControl>
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField size="small" fullWidth required label="Target IP / host" value={ruleTarget} onChange={(e) => setRuleTarget(e.target.value)} /></Grid>
                    <Grid size={{ xs: 12, sm: 6 }}><TextField size="small" fullWidth required label="Policy reason" value={ruleReason} onChange={(e) => setRuleReason(e.target.value)} /></Grid>
                    <Grid size={{ xs: 12 }} sx={{ display: "flex", justifyContent: "flex-end" }}>
                      <Button type="submit" variant="outlined" startIcon={<AddIcon />} disabled={submitting}>Add rule</Button>
                    </Grid>
                  </Grid>
                </CardContent>
              </Card>
            </Grid>
          )}
        </Grid>
      )}

      <Card>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: "1px solid", borderColor: "divider" }}>
          <Tab value="all" label="All connections" />
          <Tab value="blocked" label="Blocked" />
          <Tab value="allowed" label="Allowed" />
          <Tab value="rules" label={`Rules (${rules.length})`} />
        </Tabs>

        {tab === "rules" ? (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Rule ID</TableCell><TableCell>Name</TableCell><TableCell>Target</TableCell><TableCell>Action</TableCell><TableCell>Status</TableCell><TableCell>Reason</TableCell><TableCell>Manage</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rules.map((r) => (
                  <TableRow key={r.ruleId} hover>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{r.ruleId}</TableCell>
                    <TableCell>{r.name}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{r.target}</TableCell>
                    <TableCell><Chip size="small" color={r.action === "block" ? "error" : "success"} label={r.action} /></TableCell>
                    <TableCell><Chip size="small" variant="outlined" color={r.enabled ? "success" : "default"} label={r.enabled ? "Enabled" : "Disabled"} /></TableCell>
                    <TableCell>{r.reason}</TableCell>
                    <TableCell>
                      {isAdmin && (
                        <Stack direction="row" spacing={1}>
                          <Button size="small" onClick={() => void updateFirewallRule(r.ruleId, { enabled: !r.enabled }).then(loadData)}>{r.enabled ? "Disable" : "Enable"}</Button>
                          <Button size="small" color="error" startIcon={<DeleteIcon />} onClick={() => void deleteFirewallRule(r.ruleId).then(loadData)}>Delete</Button>
                        </Stack>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Event</TableCell><TableCell>Time</TableCell><TableCell>Source</TableCell><TableCell>Destination</TableCell><TableCell>Action</TableCell><TableCell>Reason</TableCell><TableCell>Manage</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredEvents.map((e) => (
                  <TableRow key={e.id} hover>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{e.id}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{e.time}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{e.source}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{e.destination}:{e.port}</TableCell>
                    <TableCell><Chip size="small" color={e.action === "blocked" ? "error" : "success"} label={e.action} /></TableCell>
                    <TableCell>{e.reason}</TableCell>
                    <TableCell>
                      {canBlock && e.action === "blocked" && (
                        <Button size="small" startIcon={<LockOpenIcon />} onClick={() => void handleUnblock(e.destination)}>Unblock</Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </Layout>
  );
}
