import { useState } from "react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import Table from "../components/Table";
import type { Column } from "../components/Table";
import Tabs from "../components/Tabs";
import StatusIndicator from "../components/StatusIndicator";
import { firewallEvents } from "../data/mock";
import type { FirewallEvent } from "../data/mock";

export default function Firewall() {
  const [tab, setTab] = useState("All connections");

  const filtered =
    tab === "All connections" ? firewallEvents : firewallEvents.filter((e) => e.action === (tab === "Blocked" ? "blocked" : "allowed"));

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
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-[13px] text-ink-500">Blocked, last 24h</p>
            <p className="text-xl font-semibold text-ink-100">14</p>
          </div>
        </Card>
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-[13px] text-ink-500">Allowed, last 24h</p>
            <p className="text-xl font-semibold text-ink-100">1,204</p>
          </div>
        </Card>
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-[13px] text-ink-500">Rule set</p>
            <p className="text-xl font-semibold text-ink-100">Adaptive</p>
          </div>
          <StatusIndicator label="Active" state="active" />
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
