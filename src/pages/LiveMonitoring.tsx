import { useEffect, useMemo, useState } from "react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import SeverityBadge from "../components/SeverityBadge";
import StatusIndicator from "../components/StatusIndicator";
import { connectSecurityEvents, getMonitoringEvents } from "../services/monitoring";
import type { LiveEvent } from "../services/monitoring";
import { getSystemHealth } from "../services/health";
import type { SystemHealth } from "../services/health";

export default function LiveMonitoring() {
  const [paused, setPaused] = useState(false);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [nextEvents, nextHealth] = await Promise.all([getMonitoringEvents(), getSystemHealth()]);
        if (!cancelled) {
          setEvents((current) => current.length ? current : nextEvents);
          setHealth(nextHealth);
          setError("");
        }
      } catch {
        if (!cancelled) setError("Monitoring data or health could not be loaded from Sentra API.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    if (paused) return () => { cancelled = true; };
    const interval = window.setInterval(() => { void load(); }, 5000);
    return () => { cancelled = true; window.clearInterval(interval); };
  }, [paused]);

  useEffect(() => {
    if (paused) return;
    return connectSecurityEvents((value) => {
      const message = value as { event?: string; payload?: { eventId?: string; timestamp?: string; host?: string; message?: string; severity?: LiveEvent["severity"]; source?: string; sourceType?: LiveEvent["sourceType"]; endpointId?: string } };
      const item = message.payload;
      if (!item) return;
      const next: LiveEvent = {
        id: item.eventId ?? `${message.event ?? "event"}-${Date.now()}`,
        time: item.timestamp?.slice(11, 19) ?? new Date().toLocaleTimeString(),
        timestamp: item.timestamp ?? new Date().toISOString(),
        host: item.host ?? "Sentra",
        message: item.message ?? message.event ?? "Security event",
        severity: item.severity ?? "info",
        source: item.source,
        sourceType: item.sourceType,
        endpointId: item.endpointId,
      };
      setEvents((current) => [next, ...current].slice(0, 200));
    }, setConnected);
  }, [paused]);

  const eventsPerMinute = useMemo(() => {
    const cutoff = Date.now() - 60_000;
    return events.filter((event) => event.timestamp && Date.parse(event.timestamp) >= cutoff).length;
  }, [events]);
  const endpointCount = new Set(events.map((event) => event.endpointId).filter((id): id is string => !!id)).size;
  const aiReady = health?.aiEngine === "healthy";
  const responseMode = health?.responseMode;

  return (
    <Layout title="Live monitoring" description="Endpoint events and service health reported by the Sentra API">
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="flex items-center justify-between">
          <div><p className="text-[13px] text-ink-500">Endpoints in recent events</p><p className="text-xl font-semibold text-ink-100">{loading ? "Loading…" : endpointCount}</p></div>
          <StatusIndicator label={connected ? "Stream connected" : "Stream offline"} state={connected ? "active" : "degraded"} />
        </Card>
        <Card className="flex items-center justify-between">
          <div><p className="text-[13px] text-ink-500">Events, last minute</p><p className="text-xl font-semibold text-ink-100">{loading ? "Loading…" : eventsPerMinute}</p></div>
          <StatusIndicator label={health?.aiEngine ?? "Unknown"} state={aiReady ? "active" : "degraded"} />
        </Card>
        <Card className="flex items-center justify-between">
          <div><p className="text-[13px] text-ink-500">Response provider</p><p className="text-xl font-semibold text-ink-100">{responseMode ?? "Unknown"}</p></div>
          <StatusIndicator label={responseMode === "simulation" ? "Simulation" : responseMode === "disabled_without_provider" ? "Unavailable" : "Unknown"} state={responseMode === "simulation" ? "degraded" : "offline"} />
        </Card>
      </div>

      <Card title="Live event stream" action={<button onClick={() => setPaused((value) => !value)} className="rounded border border-base-600 px-2.5 py-1 text-xs font-medium text-ink-400 hover:bg-base-700">{paused ? "Resume" : "Pause"}</button>}>
        <div className="max-h-[520px] space-y-1 overflow-y-auto font-mono text-[12.5px]">
          {loading && events.length === 0 && <p className="py-4 text-ink-500">Loading monitoring events…</p>}
          {!loading && events.length === 0 && <p className="py-4 text-ink-500">No monitoring events have been recorded.</p>}
          {events.map((event) => <div key={event.id} className="flex items-start gap-3 border-b border-base-700 py-2 last:border-b-0">
            <span className="w-16 shrink-0 text-ink-700">{event.time}</span><span className="w-28 shrink-0 truncate text-ink-500">{event.host}</span><span className="flex-1 text-ink-200">{event.message}</span>
            {event.sourceType && <span className="w-16 shrink-0 text-[10px] uppercase text-ink-700">{event.sourceType}</span>}<SeverityBadge severity={event.severity} />
          </div>)}
          {!paused && <div className="flex items-center gap-2 py-2 text-ink-700"><span className={`h-1.5 w-1.5 rounded-full ${connected ? "animate-pulse bg-safe" : "bg-warn"}`} />{connected ? "Listening for new events…" : "Waiting for authenticated event stream…"}</div>}
        </div>
      </Card>
    </Layout>
  );
}
