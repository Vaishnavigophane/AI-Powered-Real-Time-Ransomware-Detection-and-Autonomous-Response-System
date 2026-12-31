import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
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
import CheckIcon from "@mui/icons-material/Check";
import CloseIcon from "@mui/icons-material/Close";
import RadarIcon from "@mui/icons-material/Radar";
import Layout from "../components/Layout";
import SeverityBadge from "../components/SeverityBadge";
import StatusIndicator from "../components/StatusIndicator";
import type { FirewallEvent } from "../data/mock";
import {
  REAL_FIREWALL_CONFIRMATION_PHRASE,
  approveFirewallRecommendation,
  blockFirewallTarget,
  cleanupExpiredFirewallRules,
  createFirewallRule,
  deleteFirewallRule,
  dismissFirewallRecommendation,
  evaluateFirewallConnections,
  getBlockedIps,
  getFirewallEvents,
  getFirewallRecommendations,
  getFirewallRules,
  getFirewallStatus,
  rollbackFirewallRule,
  unblockFirewallTarget,
  updateFirewallRule,
} from "../services/security";
import type {
  BlockedIpItem,
  FirewallRecommendationItem,
  FirewallRuleItem,
  FirewallStatusDetailed,
} from "../services/security";
import { connectSecurityEvents } from "../services/monitoring";
import { useAuth } from "../auth/AuthContext";

export default function Firewall() {
  const { user } = useAuth();
  const [tab, setTab] = useState("recommendations");
  const [firewallEvents, setFirewallEvents] = useState<Array<FirewallEvent & { timestamp: string }>>([]);
  const [rules, setRules] = useState<FirewallRuleItem[]>([]);
  const [blockedIps, setBlockedIps] = useState<BlockedIpItem[]>([]);
  const [recommendations, setRecommendations] = useState<FirewallRecommendationItem[]>([]);
  const [firewallStatus, setFirewallStatus] = useState<FirewallStatusDetailed | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [blockIp, setBlockIp] = useState("");
  const [blockPort, setBlockPort] = useState("443");
  const [blockReason, setBlockReason] = useState("Suspicious C2 traffic");
  const [blockTtl, setBlockTtl] = useState("3600");
  const [submitting, setSubmitting] = useState(false);

  const [ruleName, setRuleName] = useState("");
  const [ruleTarget, setRuleTarget] = useState("");
  const [ruleAction, setRuleAction] = useState<"block" | "allow">("block");
  const [ruleReason, setRuleReason] = useState("");
  const [ruleTtl, setRuleTtl] = useState("3600");

  const [evalIp, setEvalIp] = useState("203.0.113.77");
  const [evalPort, setEvalPort] = useState("8443");
  const [evalBytes, setEvalBytes] = useState("131072");

  // Confirmation modal for real Windows Defender Firewall mode
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmPhrase, setConfirmPhrase] = useState("");
  const [pendingAction, setPendingAction] = useState<((phrase?: string) => Promise<void>) | null>(null);
  const [pendingLabel, setPendingLabel] = useState("");

  const canBlock = user?.role === "Admin" || user?.role === "Security Analyst";
  const isAdmin = user?.role === "Admin";

  const loadData = useCallback(async () => {
    try {
      const [events, status, ruleRows, blockedRows, recRows] = await Promise.all([
        getFirewallEvents(),
        getFirewallStatus(),
        getFirewallRules(),
        getBlockedIps(),
        getFirewallRecommendations(),
      ]);
      setFirewallEvents(events);
      setFirewallStatus(status);
      setRules(ruleRows);
      setBlockedIps(blockedRows);
      setRecommendations(recRows);
      setError("");
    } catch {
      setError("Firewall status, rules, or events could not be loaded.");
    }
  }, []);

  useEffect(() => {
    void loadData();
    return connectSecurityEvents((msg) => {
      const ev = (msg as { event?: string }).event;
      if (ev === "firewall:event" || ev === "firewall:recommendation") void loadData();
    });
  }, [loadData]);

  function runWithOptionalRealConfirmation(label: string, fn: (phrase?: string) => Promise<void>) {
    if (firewallStatus && !firewallStatus.simulation) {
      setPendingLabel(label);
      setPendingAction(() => fn);
      setConfirmPhrase("");
      setConfirmOpen(true);
      return;
    }
    void fn();
  }

  async function handleConfirmSubmit() {
    if (!pendingAction) return;
    setConfirmOpen(false);
    await pendingAction(confirmPhrase.trim());
    setPendingAction(null);
  }

  async function handleBlock(e: React.FormEvent) {
    e.preventDefault();
    if (!blockIp.trim()) return;
    runWithOptionalRealConfirmation(`Block ${blockIp.trim()}:${blockPort}`, async (phrase) => {
      setSubmitting(true);
      setError("");
      setNotice("");
      try {
        await blockFirewallTarget({
          ip: blockIp.trim(),
          port: Number(blockPort) || 443,
          reason: blockReason.trim() || "Manual analyst block",
          createRule: true,
          ttlSeconds: Number(blockTtl) >= 10 ? Number(blockTtl) : undefined,
          confirmRealFirewall: Boolean(phrase),
          confirmationPhrase: phrase,
        });
        setNotice(`Windows Defender Firewall block recorded for ${blockIp.trim()}.`);
        setBlockIp("");
        await loadData();
      } catch {
        setError("Could not block target. Check role, simulation/live mode, and administrator privileges.");
      } finally {
        setSubmitting(false);
      }
    });
  }

  async function handleUnblock(target: string, port = 443) {
    runWithOptionalRealConfirmation(`Unblock ${target}:${port}`, async (phrase) => {
      setError("");
      setNotice("");
      try {
        await unblockFirewallTarget({
          ip: target,
          port,
          reason: "Analyst released block",
          confirmRealFirewall: Boolean(phrase),
          confirmationPhrase: phrase,
        });
        setNotice(`Unblock recorded for ${target}.`);
        await loadData();
      } catch {
        setError("Could not unblock target.");
      }
    });
  }

  async function handleCreateRule(e: React.FormEvent) {
    e.preventDefault();
    if (!ruleName.trim() || !ruleTarget.trim() || !ruleReason.trim()) return;
    runWithOptionalRealConfirmation(`Create rule "${ruleName.trim()}"`, async (phrase) => {
      setSubmitting(true);
      setError("");
      setNotice("");
      try {
        await createFirewallRule({
          name: ruleName.trim(),
          action: ruleAction,
          target: ruleTarget.trim(),
          reason: ruleReason.trim(),
          enabled: true,
          ttlSeconds: Number(ruleTtl) >= 10 ? Number(ruleTtl) : undefined,
          confirmRealFirewall: Boolean(phrase),
          confirmationPhrase: phrase,
        });
        setNotice(`Firewall rule "${ruleName.trim()}" created.`);
        setRuleName("");
        setRuleTarget("");
        setRuleReason("");
        await loadData();
      } catch {
        setError("Could not create firewall rule (Admin role required).");
      } finally {
        setSubmitting(false);
      }
    });
  }

  async function handleEvaluateConnection(e: React.FormEvent) {
    e.preventDefault();
    if (!evalIp.trim()) return;
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const res = await evaluateFirewallConnections({
        connections: [
          {
            ip: evalIp.trim(),
            port: Number(evalPort) || 443,
            domain: "sim-probe.example.test",
            count: 4,
            bytesOut: Number(evalBytes) || 0,
            suspicious: true,
          },
        ],
      });
      setNotice(
        `AI evaluated connection ${evalIp.trim()}:${evalPort} (max score ${(res.maxThreatScore * 100).toFixed(1)}%). Created ${res.createdRecommendations.length} firewall recommendation(s).`,
      );
      setTab("recommendations");
      await loadData();
    } catch {
      setError("Failed to evaluate connection with AI engine.");
    } finally {
      setSubmitting(false);
    }
  }

  const pendingRecs = recommendations.filter((r) => r.status === "pending");
  const filteredEvents = tab === "blocked_events"
    ? firewallEvents.filter((e) => e.action === "blocked")
    : tab === "allowed_events"
      ? firewallEvents.filter((e) => e.action === "allowed")
      : firewallEvents;

  const blockedCount = firewallEvents.filter((e) => e.action === "blocked").length;
  const allowedCount = firewallEvents.filter((e) => e.action === "allowed").length;

  return (
    <Layout title="Intelligent firewall" description="AI-assisted Windows Defender Firewall API adapter, blocked IPs, rules, and recommendations">
      <Alert severity={firewallStatus?.simulation === false ? "warning" : "info"} sx={{ mb: 2 }}>
        {firewallStatus?.simulation === false ? (
          <>
            <strong>Authorized Live Windows Defender Firewall Mode:</strong> Admin privileges detected: <strong>{firewallStatus.isAdministrator ? "Yes" : "No"}</strong>. Every rule change requires explicit confirmation.
          </>
        ) : (
          <>
            <strong>Safe simulation mode active:</strong> Blocking, unblocking, and rule edits are persisted in MongoDB and broadcast over WebSocket without altering host Windows Defender Firewall rules. Real mode requires <code>FIREWALL_SIMULATION=false</code>, <code>FIREWALL_ENABLE_REAL=true</code>, Windows Administrator privileges, and explicit confirmation.
          </>
        )}
      </Alert>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}

      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card><CardContent><Typography variant="caption" color="text.secondary">Blocked / Allowed events</Typography><Typography variant="h5"><span style={{ color: "#E5484D" }}>{blockedCount}</span> / <span style={{ color: "#1C9F6C" }}>{allowedCount}</span></Typography></CardContent></Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card><CardContent><Typography variant="caption" color="text.secondary">Blocked IP addresses</Typography><Typography variant="h5" color="error.main">{blockedIps.length}</Typography></CardContent></Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card><CardContent><Typography variant="caption" color="text.secondary">Pending AI recommendations</Typography><Typography variant="h5" color="warning.main">{pendingRecs.length}</Typography></CardContent></Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card>
            <CardContent sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <Typography variant="caption" color="text.secondary">Provider mode</Typography>
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>{firewallStatus?.mode ?? "Unavailable"}</Typography>
                <Typography variant="caption" color="text.secondary">Admin: {firewallStatus?.isAdministrator ? "Yes" : "No"}</Typography>
              </div>
              <StatusIndicator label={firewallStatus?.enabled ? (firewallStatus.simulation ? "Simulation" : "Live") : "Offline"} state={firewallStatus?.enabled ? "active" : "offline"} />
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {canBlock && (
        <Grid container spacing={2} sx={{ mb: 2.5 }}>
          <Grid size={{ xs: 12, lg: 4 }}>
            <Card sx={{ height: "100%" }}>
              <CardHeader title="AI Connection Threat Scorer" subheader="Score a simulated connection & generate recommendation" />
              <CardContent component="form" onSubmit={handleEvaluateConnection} sx={{ pt: 0 }}>
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12, sm: 7 }}><TextField size="small" fullWidth required label="Remote IP (RFC 5737 test)" value={evalIp} onChange={(e) => setEvalIp(e.target.value)} /></Grid>
                  <Grid size={{ xs: 12, sm: 5 }}><TextField size="small" fullWidth type="number" label="Port" value={evalPort} onChange={(e) => setEvalPort(e.target.value)} /></Grid>
                  <Grid size={{ xs: 12 }}><TextField size="small" fullWidth type="number" label="Outbound bytes" value={evalBytes} onChange={(e) => setEvalBytes(e.target.value)} /></Grid>
                  <Grid size={{ xs: 12 }} sx={{ display: "flex", justifyContent: "flex-end" }}>
                    <Button type="submit" variant="outlined" startIcon={<RadarIcon />} disabled={submitting}>Evaluate with AI</Button>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, lg: 4 }}>
            <Card sx={{ height: "100%" }}>
              <CardHeader title="Quick block IP / Host" />
              <CardContent component="form" onSubmit={handleBlock} sx={{ pt: 0 }}>
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12, sm: 8 }}><TextField size="small" fullWidth required label="IP or hostname" value={blockIp} onChange={(e) => setBlockIp(e.target.value)} /></Grid>
                  <Grid size={{ xs: 12, sm: 4 }}><TextField size="small" fullWidth type="number" label="Port" value={blockPort} onChange={(e) => setBlockPort(e.target.value)} /></Grid>
                  <Grid size={{ xs: 12, sm: 8 }}><TextField size="small" fullWidth required label="Reason" value={blockReason} onChange={(e) => setBlockReason(e.target.value)} /></Grid>
                  <Grid size={{ xs: 12, sm: 4 }}><TextField size="small" fullWidth type="number" label="TTL (s)" value={blockTtl} onChange={(e) => setBlockTtl(e.target.value)} /></Grid>
                  <Grid size={{ xs: 12 }} sx={{ display: "flex", justifyContent: "flex-end" }}>
                    <Button type="submit" variant="contained" startIcon={<BlockIcon />} disabled={submitting}>
                      {firewallStatus?.simulation === false ? "Block target (live)" : "Block target (simulate)"}
                    </Button>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>

          {isAdmin && (
            <Grid size={{ xs: 12, lg: 4 }}>
              <Card sx={{ height: "100%" }}>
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
                    <Grid size={{ xs: 12, sm: 8 }}><TextField size="small" fullWidth required label="Policy reason" value={ruleReason} onChange={(e) => setRuleReason(e.target.value)} /></Grid>
                    <Grid size={{ xs: 12, sm: 4 }}><TextField size="small" fullWidth type="number" label="TTL (s)" value={ruleTtl} onChange={(e) => setRuleTtl(e.target.value)} /></Grid>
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
          <Tab value="recommendations" label={`AI Recommendations (${pendingRecs.length})`} />
          <Tab value="blocked_ips" label={`Blocked IP Addresses (${blockedIps.length})`} />
          <Tab value="rules" label={`Firewall Rules (${rules.length})`} />
          <Tab value="all_events" label="All Connections" />
          <Tab value="blocked_events" label="Blocked Logs" />
          <Tab value="allowed_events" label="Allowed Logs" />
        </Tabs>

        {tab === "recommendations" && (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>ID</TableCell><TableCell>IP : Port</TableCell><TableCell>Threat Score</TableCell><TableCell>Severity</TableCell><TableCell>Status</TableCell><TableCell>Reason</TableCell><TableCell>Authorization</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {recommendations.map((rec) => (
                  <TableRow key={rec.recommendationId} hover>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{rec.recommendationId}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{rec.ip}:{rec.port}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{(rec.threatScore * 100).toFixed(1)}%</TableCell>
                    <TableCell><SeverityBadge severity={rec.severity} /></TableCell>
                    <TableCell><Chip size="small" color={rec.status === "pending" ? "warning" : rec.status === "dismissed" ? "default" : "success"} label={rec.status} /></TableCell>
                    <TableCell>{rec.reason}</TableCell>
                    <TableCell>
                      {rec.status === "pending" && (
                        <Stack direction="row" spacing={1}>
                          {isAdmin && (
                            <Button
                              size="small"
                              variant="contained"
                              color="error"
                              startIcon={<CheckIcon />}
                              onClick={() => runWithOptionalRealConfirmation(`Approve block for ${rec.ip}:${rec.port}`, async (phrase) => {
                                await approveFirewallRecommendation(rec.recommendationId, {
                                  confirmRealFirewall: Boolean(phrase),
                                  confirmationPhrase: phrase,
                                });
                                setNotice(`Approved firewall block for ${rec.ip}:${rec.port}.`);
                                await loadData();
                              })}
                            >
                              Approve
                            </Button>
                          )}
                          {canBlock && (
                            <Button
                              size="small"
                              startIcon={<CloseIcon />}
                              onClick={() => void dismissFirewallRecommendation(rec.recommendationId).then(loadData)}
                            >
                              Dismiss
                            </Button>
                          )}
                        </Stack>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {recommendations.length === 0 && (
                  <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4, color: "text.secondary" }}>No firewall recommendations yet. Run a sandbox scenario or evaluate a connection above.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {tab === "blocked_ips" && (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>IP Address</TableCell><TableCell>Port</TableCell><TableCell>Status</TableCell><TableCell>Events</TableCell><TableCell>Reason</TableCell><TableCell>Last Seen</TableCell><TableCell>Manage</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {blockedIps.map((b) => (
                  <TableRow key={b.ip} hover>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace', fontWeight: 600 }}>{b.ip}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{b.port}</TableCell>
                    <TableCell><Chip size="small" color={b.status === "active_rule" ? "error" : "default"} label={b.status} /></TableCell>
                    <TableCell>{b.blockedCount}</TableCell>
                    <TableCell>{b.reason}</TableCell>
                    <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{b.lastSeen.replace("T", " ").slice(0, 19)}</TableCell>
                    <TableCell>
                      {canBlock && (
                        <Button size="small" startIcon={<LockOpenIcon />} onClick={() => void handleUnblock(b.ip, b.port)}>Unblock</Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {blockedIps.length === 0 && (
                  <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4, color: "text.secondary" }}>No blocked IP addresses recorded yet.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {tab === "rules" && (
          <>
            {canBlock && (
              <Stack direction="row" spacing={1} sx={{ px: 2, py: 1.25, justifyContent: "flex-end", borderBottom: "1px solid", borderColor: "divider" }}>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => void cleanupExpiredFirewallRules().then((r) => {
                    setNotice(`Cleaned up ${r.cleanedCount} expired temporary firewall rule(s).`);
                    return loadData();
                  })}
                >
                  Cleanup Expired Rules
                </Button>
              </Stack>
            )}
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Rule ID</TableCell><TableCell>Name</TableCell><TableCell>Target</TableCell><TableCell>Action</TableCell><TableCell>Status</TableCell><TableCell>Enforcement</TableCell><TableCell>Expires</TableCell><TableCell>Reason</TableCell><TableCell>Manage</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rules.map((r) => (
                    <TableRow key={r.ruleId} hover>
                      <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{r.ruleId}</TableCell>
                      <TableCell>{r.name}</TableCell>
                      <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace' }}>{r.target}{r.port ? `:${r.port}` : ""}</TableCell>
                      <TableCell><Chip size="small" color={r.action === "block" ? "error" : "success"} label={r.action} /></TableCell>
                      <TableCell><Chip size="small" variant="outlined" color={r.enabled ? "success" : "default"} label={r.enabled ? "Enabled" : "Disabled"} /></TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          variant="outlined"
                          color={
                            r.enforcementStatus === "verified_live" || r.enforcementStatus === "verified_simulated"
                              ? "info"
                              : r.enforcementStatus === "failed"
                                ? "error"
                                : "default"
                          }
                          label={r.enforcementStatus ?? "verified_simulated"}
                        />
                      </TableCell>
                      <TableCell sx={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 11.5 }}>
                        {r.expiresAt ? r.expiresAt.replace("T", " ").slice(0, 19) : "Persistent"}
                      </TableCell>
                      <TableCell>{r.reason}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5}>
                          {canBlock && r.enabled && (
                            <Button
                              size="small"
                              color="warning"
                              onClick={() => runWithOptionalRealConfirmation(`Rollback rule ${r.ruleId}`, async (phrase) => {
                                await rollbackFirewallRule(r.ruleId, {
                                  reason: "Analyst rollback from dashboard",
                                  confirmRealFirewall: Boolean(phrase),
                                  confirmationPhrase: phrase,
                                });
                                setNotice(`Rolled back rule ${r.ruleId}.`);
                                await loadData();
                              })}
                            >
                              Rollback
                            </Button>
                          )}
                          {isAdmin && (
                            <>
                              <Button
                                size="small"
                                onClick={() => runWithOptionalRealConfirmation(`${r.enabled ? "Disable" : "Enable"} rule ${r.ruleId}`, async (phrase) => {
                                  await updateFirewallRule(r.ruleId, {
                                    enabled: !r.enabled,
                                    confirmRealFirewall: Boolean(phrase),
                                    confirmationPhrase: phrase,
                                  });
                                  await loadData();
                                })}
                              >
                                {r.enabled ? "Disable" : "Enable"}
                              </Button>
                              <Button
                                size="small"
                                color="error"
                                startIcon={<DeleteIcon />}
                                onClick={() => runWithOptionalRealConfirmation(`Delete rule ${r.ruleId}`, async (phrase) => {
                                  await deleteFirewallRule(r.ruleId, Boolean(phrase), phrase);
                                  await loadData();
                                })}
                              >
                                Delete
                              </Button>
                            </>
                          )}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        )}

        {(tab === "all_events" || tab === "blocked_events" || tab === "allowed_events") && (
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
                        <Button size="small" startIcon={<LockOpenIcon />} onClick={() => void handleUnblock(e.destination, e.port)}>Unblock</Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Authorize Real Windows Defender Firewall Change</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            Action: <strong>{pendingLabel}</strong>
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.5 }}>
            Type <code>{REAL_FIREWALL_CONFIRMATION_PHRASE}</code> to confirm modifying the live Windows Defender Firewall.
          </Typography>
          <TextField
            fullWidth
            size="small"
            label="Confirmation phrase"
            value={confirmPhrase}
            onChange={(e) => setConfirmPhrase(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            color="error"
            disabled={confirmPhrase.trim() !== REAL_FIREWALL_CONFIRMATION_PHRASE}
            onClick={() => void handleConfirmSubmit()}
          >
            Authorize &amp; Apply
          </Button>
        </DialogActions>
      </Dialog>
    </Layout>
  );
}
