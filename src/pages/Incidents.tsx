import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../components/Layout";
import Card from "../components/Card";
import Table from "../components/Table";
import type { Column } from "../components/Table";
import SeverityBadge from "../components/SeverityBadge";
import Select from "../components/Select";
import Input from "../components/Input";
import { incidents } from "../data/mock";
import type { Incident } from "../data/mock";

const statusStyle: Record<Incident["status"], string> = {
  active: "text-danger",
  investigating: "text-warn",
  contained: "text-info",
  resolved: "text-safe",
};

export default function Incidents() {
  const navigate = useNavigate();
  const [severity, setSeverity] = useState("all");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    return incidents.filter((i) => {
      if (severity !== "all" && i.severity !== severity) return false;
      if (status !== "all" && i.status !== status) return false;
      if (query && !`${i.title} ${i.host} ${i.id}`.toLowerCase().includes(query.toLowerCase())) return false;
      return true;
    });
  }, [severity, status, query]);

  const columns: Column<Incident>[] = [
    { header: "Incident", render: (i) => <span className="font-mono text-[12px] text-ink-500">{i.id}</span> },
    { header: "Title", render: (i) => <span className="text-ink-200">{i.title}</span> },
    { header: "Host", render: (i) => <span className="text-ink-400">{i.host}</span> },
    { header: "Severity", render: (i) => <SeverityBadge severity={i.severity} /> },
    { header: "Status", render: (i) => <span className={`text-[13px] font-medium capitalize ${statusStyle[i.status]}`}>{i.status}</span> },
    { header: "Detected", render: (i) => <span className="font-mono text-[12px] text-ink-500">{i.detectedAt}</span> },
  ];

  return (
    <Layout title="Incidents" description="Every incident the AI model and analysts have raised">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Input placeholder="Search incidents, hosts, IDs…" value={query} onChange={(e) => setQuery(e.target.value)} className="max-w-xs" />
        <Select value={severity} onChange={(e) => setSeverity(e.target.value)}>
          <option value="all">All severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="investigating">Investigating</option>
          <option value="contained">Contained</option>
          <option value="resolved">Resolved</option>
        </Select>
        <span className="text-[13px] text-ink-500">{filtered.length} of {incidents.length} incidents</span>
      </div>

      <Card className="p-0">
        <Table columns={columns} rows={filtered} keyField={(i) => i.id} onRowClick={(i) => navigate(`/incidents/${i.id}`)} />
      </Card>
    </Layout>
  );
}
