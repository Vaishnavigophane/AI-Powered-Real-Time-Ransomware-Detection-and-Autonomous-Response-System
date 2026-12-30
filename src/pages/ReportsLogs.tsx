import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import Tabs from "../components/Tabs";
import Table from "../components/Table";
import type { Column } from "../components/Table";
import Select from "../components/Select";
import Input from "../components/Input";
import SeverityBadge from "../components/SeverityBadge";
import type { Incident, FirewallEvent, ResponseAction } from "../data/mock";
import { getIncidents } from "../services/incidents";
import { getFirewallEvents, getResponseActions } from "../services/security";
import { apiRequest } from "../services/api";

export default function ReportsLogs() {
  const [tab, setTab] = useState("Incidents");
  const [query, setQuery] = useState("");
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [firewallEvents, setFirewallEvents] = useState<FirewallEvent[]>([]);
  const [responseActions, setResponseActions] = useState<ResponseAction[]>([]);
  const [logs, setLogs] = useState<Array<{category:string;severity:Incident["severity"];message:string;timestamp:string}>>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    Promise.all([getIncidents(), getFirewallEvents(), getResponseActions(), apiRequest<Array<{category:string;severity:Incident["severity"];message:string;timestamp:string}>>("/logs?limit=200")])
      .then(([incidentRows, firewallRows, actionRows, logRows]) => {
        if (cancelled) return;
        setIncidents(incidentRows); setFirewallEvents(firewallRows); setResponseActions(actionRows); setLogs(logRows);
      }).catch(() => { if (!cancelled) setError("Reports and logs could not be loaded from Sentra API."); });
    return () => { cancelled = true; };
  }, []);

  const incidentCols: Column<(typeof incidents)[number]>[] = [
    { header: "Incident", render: (i) => <span className="font-mono text-[12px] text-ink-500">{i.id}</span> },
    { header: "Title", render: (i) => <span>{i.title}{i.sourceType === "seed" && <span className="ml-2 text-[10px] uppercase text-warn">Seed demo</span>}</span> },
    { header: "Severity", render: (i) => <SeverityBadge severity={i.severity} /> },
    { header: "Status", render: (i) => <span className="capitalize text-ink-400">{i.status}</span> },
    { header: "Time", render: (i) => <span className="font-mono text-[12px] text-ink-500">{i.detectedAt}</span> },
  ];

  const firewallCols: Column<(typeof firewallEvents)[number]>[] = [
    { header: "Event", render: (e) => <span className="font-mono text-[12px] text-ink-500">{e.id}</span> },
    { header: "Source", render: (e) => <span className="font-mono text-[12px]">{e.source}</span> },
    { header: "Destination", render: (e) => <span className="font-mono text-[12px]">{e.destination}:{e.port}</span> },
    { header: "Action", render: (e) => <span className={e.action === "blocked" ? "text-danger" : "text-safe"}>{e.action}</span> },
    { header: "Time", render: (e) => <span className="font-mono text-[12px] text-ink-500">{e.time}</span> },
  ];

  const responseCols: Column<(typeof responseActions)[number]>[] = [
    { header: "Action", render: (a) => <span className="font-mono text-[12px] text-ink-500">{a.id}</span> },
    { header: "Description", render: (a) => a.action },
    { header: "Target", render: (a) => <span className="text-ink-400">{a.target}</span> },
    { header: "Outcome", render: (a) => <span className="capitalize text-ink-400">{a.outcome}</span> },
    { header: "Time", render: (a) => <span className="font-mono text-[12px] text-ink-500">{a.time}</span> },
  ];

  const filterText = (s: string) => !query || s.toLowerCase().includes(query.toLowerCase());

  return (
    <Layout title="Reports & logs" description="Searchable history of incidents, firewall actions, and system activity">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Input placeholder="Search this log…" value={query} onChange={(e) => setQuery(e.target.value)} className="max-w-xs" />
        <Select defaultValue="7d">
          <option value="24h">Last 24 hours</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
        </Select>
      </div>
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}

      <Card className="p-0">
        <div className="px-4 pt-2">
          <Tabs tabs={["Incidents", "Firewall actions", "Autonomous response", "System activity"]} active={tab} onChange={setTab} />
        </div>

        {tab === "Incidents" && (
          <Table columns={incidentCols} rows={incidents.filter((i) => filterText(`${i.title} ${i.host}`))} keyField={(i) => i.id} />
        )}
        {tab === "Firewall actions" && (
          <Table columns={firewallCols} rows={firewallEvents.filter((e) => filterText(`${e.source} ${e.destination}`))} keyField={(e) => e.id} />
        )}
        {tab === "Autonomous response" && (
          <Table columns={responseCols} rows={responseActions.filter((a) => filterText(`${a.action} ${a.target}`))} keyField={(a) => a.id} />
        )}
        {tab === "System activity" && (
          <div className="space-y-1 px-4 py-4 font-mono text-[12.5px] text-ink-400">
            {logs.filter((log) => filterText(`${log.category} ${log.message}`)).map((log, index) => <p key={`${log.timestamp}-${index}`}>{log.timestamp} — [{log.severity}] {log.category}: {log.message}</p>)}
            {logs.length === 0 && <p>No system log records.</p>}
          </div>
        )}
      </Card>
    </Layout>
  );
}
