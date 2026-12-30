import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AreaChart, Area, ResponsiveContainer, XAxis, YAxis, Tooltip as RTooltip } from "recharts";
import { ShieldAlert, Activity, Flame, Bot as BotIcon, ArrowRight } from "lucide-react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import SeverityBadge from "../components/SeverityBadge";
import Button from "../components/Button";
import type { Incident, ResponseAction } from "../data/mock";
import { getDashboardSummary, getThreatStatistics } from "../services/dashboard";
import { getIncidents } from "../services/incidents";
import { getResponseActions } from "../services/security";
import { getSystemHealth } from "../services/health";
import type { SystemHealth } from "../services/health";

function StatTile({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: string }) {
  return (
    <Card className="flex items-center gap-3.5">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded ${tone}`}>{icon}</div>
      <div>
        <p className="text-xl font-semibold text-ink-100">{value}</p>
        <p className="text-[13px] text-ink-500">{label}</p>
      </div>
    </Card>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<{activeIncidents:number; totalThreats:number; criticalThreats:number; blockedThreats:number; autonomousActions:number} | null>(null);
  const [series, setSeries] = useState<Array<{time:string;events:number}>>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [responseActions, setResponseActions] = useState<ResponseAction[]>([]);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    Promise.all([getDashboardSummary(), getThreatStatistics(), getIncidents(), getResponseActions(), getSystemHealth()])
      .then(([nextSummary, nextSeries, nextIncidents, nextActions, nextHealth]) => {
        if (cancelled) return;
        setSummary(nextSummary as typeof summary);
        setSeries(nextSeries);
        setIncidents(nextIncidents);
        setResponseActions(nextActions);
        setHealth(nextHealth);
      })
      .catch(() => { if (!cancelled) setError("Dashboard data could not be loaded from Sentra API."); });
    return () => { cancelled = true; };
  }, []);
  const active = incidents.filter((i) => i.status === "active" || i.status === "investigating");

  return (
    <Layout title="Dashboard" description="Real-time overview of system posture and recent activity">
      {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
      {incidents.some((incident) => incident.sourceType === "seed") && <p className="mb-4 rounded border border-warn/30 bg-warn/5 px-3 py-2 text-xs text-warn">Seed demonstration records are included in these API totals and are not live detections.</p>}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile icon={<ShieldAlert size={16} className="text-danger" />} label="Active incidents" value={String(summary?.activeIncidents ?? "—")} tone="bg-danger-soft" />
        <StatTile icon={<Activity size={16} className="text-info" />} label="Threat detections" value={String(summary?.totalThreats ?? "—")} tone="bg-info-soft" />
        <StatTile icon={<Flame size={16} className="text-warn" />} label="Recorded firewall blocks" value={String(summary?.blockedThreats ?? "—")} tone="bg-warn-soft" />
        <StatTile icon={<BotIcon size={16} className="text-safe" />} label="Response records" value={String(summary?.autonomousActions ?? "—")} tone="bg-safe-soft" />
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Detection events, last 24 hours" className="lg:col-span-2">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ left: -20, top: 8 }}>
                <defs>
                  <linearGradient id="ev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6E7BFF" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#6E7BFF" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" stroke="#5B6883" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#5B6883" fontSize={11} tickLine={false} axisLine={false} />
                <RTooltip contentStyle={{ background: "#121B2E", border: "1px solid #223047", borderRadius: 6, fontSize: 12 }} labelStyle={{ color: "#AEB9CC" }} />
                <Area type="monotone" dataKey="events" stroke="#6E7BFF" strokeWidth={2} fill="url(#ev)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="System status">
          <ul className="space-y-3 text-[13px]">
            {[
              ["MongoDB", health?.mongodb ?? "unknown", health?.mongodb === "connected" ? "safe" : "warn"],
              ["AI model", health?.aiEngine ?? "unknown", health?.aiEngine === "healthy" ? "safe" : "warn"],
              ["Firewall", health?.firewallMode ?? "unknown", "info"],
              ["Response", health?.responseMode ?? "unknown", "info"],
            ].map(([label, val]) => (
              <li key={label} className="flex items-center justify-between">
                <span className="text-ink-400">{label}</span>
                <span className="flex items-center gap-1.5 text-ink-200">
                  <span className={`h-1.5 w-1.5 rounded-full ${val === "connected" || val === "healthy" ? "bg-safe" : "bg-warn"}`} />
                  {val}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card
          title="Active & investigating incidents"
          action={
            <Button size="sm" variant="ghost" icon={<ArrowRight size={13} />} onClick={() => navigate("/incidents")}>
              View all
            </Button>
          }
        >
          <ul className="space-y-3">
            {active.map((inc) => (
              <li
                key={inc.id}
                onClick={() => navigate(`/incidents/${inc.id}`)}
                className="cursor-pointer rounded border border-base-600 px-3 py-2.5 hover:bg-base-700/40"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-ink-700">{inc.id}</span>
                  <SeverityBadge severity={inc.severity} />
                </div>
                <p className="mt-1 text-[13px] text-ink-200">{inc.title}</p>
                {inc.sourceType === "seed" && <span className="mt-1 inline-block text-[10px] uppercase text-warn">Seed demo</span>}
                <p className="mt-0.5 text-[11px] text-ink-700">{inc.host} · detected {inc.detectedAt}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card
          title="Recent autonomous actions"
          action={
            <Button size="sm" variant="ghost" icon={<ArrowRight size={13} />} onClick={() => navigate("/response")}>
              View all
            </Button>
          }
        >
          <ul className="space-y-3">
            {responseActions.slice(0, 4).map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 rounded border border-base-600 px-3 py-2.5">
                <div>
                  <p className="text-[13px] text-ink-200">{a.action}</p>
                  <p className="mt-0.5 text-[11px] text-ink-700">{a.target}</p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-ink-700">{a.time}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </Layout>
  );
}
