import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import Table from "../components/Table";
import type { Column } from "../components/Table";
import Tabs from "../components/Tabs";
import StatusIndicator from "../components/StatusIndicator";
import type { FirewallEvent } from "../data/mock";
import { getFirewallEvents, getFirewallStatus } from "../services/security";

export default function Firewall() {
  const [tab, setTab] = useState("All connections");
  const [firewallEvents, setFirewallEvents] = useState<Array<FirewallEvent & { timestamp: string }>>([]);
  const [error, setError] = useState("");
  const [firewallStatus, setFirewallStatus] = useState<{ enabled: boolean; mode: string; simulation: boolean } | null>(null);
  useEffect(() => {
    let cancelled = false;
    Promise.all([getFirewallEvents(), getFirewallStatus()]).then(([events, status]) => {
      if (!cancelled) { setFirewallEvents(events); setFirewallStatus(status); }
    }).catch(() => { if (!cancelled) setError("Firewall status and events could not be loaded from Sentra API."); });
    return () => { cancelled = true; };
  }, []);

  const filtered =
    tab === "All connections" ? firewallEvents : firewallEvents.filter((e) => e.action === (tab === "Blocked" ? "blocked" : "allowed"));
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  const recentEvents = firewallEvents.filter((event) => Date.parse(event.timestamp) >= cutoff);
  const blockedCount = recentEvents.filter((event) => event.action === "blocked").length;
  const allowedCount = recentEvents.filter((event) => event.action === "allowed").length;

  const columns: Column<FirewallEvent>[] = [
    { header: "Event", render: (e) => <span className="font-mono text-[12px] text-ink-500">{e.id}</span> },
    { header: "Time", render: (e) => <span className="font-mono text-[12px] text-ink-500">{e.time}</span> },
    { header: "Source", render: (e) => <span className="font-mono text-[12px] text-ink-200">{e.source}</span> },
    { header: "Destination", render: (e) => <span className="font-mono text-[12px] text-ink-200">{e.destination}:{e.port}</span> },
    {
      header: "Action",
      render: (e) => (
        <span className={`text-[13px] font-medium ${e.action === "blocked" ? "text-danger" : "text-safe"}`}>
          {e.action === "blocked" ? "Blocked" : "Allowed"}
        </span>
      ),
    },
    { header: "Reason", render: (e) => <span className="text-ink-400">{e.reason}</span> },
  ];

  return (
    <Layout title="Firewall" description="Connections evaluated and enforced by the firewall engine">
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-[13px] text-ink-500">Blocked in recent events</p>
            <p className="text-xl font-semibold text-ink-100">{blockedCount}</p>
          </div>
        </Card>
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-[13px] text-ink-500">Allowed in recent events</p>
            <p className="text-xl font-semibold text-ink-100">{allowedCount}</p>
          </div>
        </Card>
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-[13px] text-ink-500">Rule set</p>
            <p className="text-xl font-semibold text-ink-100">{firewallStatus?.mode ?? "Unavailable"}</p>
          </div>
          <StatusIndicator label={firewallStatus?.enabled ? (firewallStatus.simulation ? "Simulation" : "Active") : "Unavailable"} state={firewallStatus?.enabled ? "active" : "offline"} />
        </Card>
      </div>

      <Card className="p-0">
        <div className="px-4 pt-2">
          <Tabs tabs={["All connections", "Blocked", "Allowed"]} active={tab} onChange={setTab} />
        </div>
        <Table columns={columns} rows={filtered} keyField={(e) => e.id} />
      </Card>
    </Layout>
  );
}
