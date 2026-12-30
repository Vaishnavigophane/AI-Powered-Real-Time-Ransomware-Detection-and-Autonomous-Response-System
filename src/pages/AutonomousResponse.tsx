import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import Table from "../components/Table";
import type { Column } from "../components/Table";
import Alert from "../components/Alert";
import type { ResponseAction } from "../data/mock";
import { Link } from "react-router-dom";
import { getResponseActions } from "../services/security";

const outcomeStyle: Record<ResponseAction["outcome"], string> = {
  success: "text-safe",
  pending: "text-warn",
  failed: "text-danger",
};

export default function AutonomousResponse() {
  const [responseActions, setResponseActions] = useState<ResponseAction[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    getResponseActions().then((actions) => { if (!cancelled) setResponseActions(actions); })
      .catch(() => { if (!cancelled) setError("Response records could not be loaded from Sentra API."); });
    return () => { cancelled = true; };
  }, []);
  const columns: Column<ResponseAction>[] = [
    { header: "Action", render: (a) => <span className="font-mono text-[12px] text-ink-500">{a.id}</span> },
    { header: "Time", render: (a) => <span className="font-mono text-[12px] text-ink-500">{a.time}</span> },
    { header: "Action taken", render: (a) => <span className="text-ink-200">{a.action}</span> },
    { header: "Target", render: (a) => <span className="text-ink-400">{a.target}</span> },
    { header: "Trigger", render: (a) => <span className="text-ink-400">{a.trigger}</span> },
    { header: "Outcome", render: (a) => <span className={`text-[13px] font-medium capitalize ${outcomeStyle[a.outcome]}`}>{a.outcome}</span> },
    {
      header: "Incident",
      render: (a) => (
        <Link to={`/incidents/${a.incidentId}`} className="font-mono text-[12px] text-accent hover:underline">
          {a.incidentId}
        </Link>
      ),
    },
  ];

  return (
    <Layout title="Autonomous response" description="Actions the response engine has taken without waiting for an analyst">
      <div className="mb-4">
        <Alert kind="info" title="Response policy: contain first, ask questions second">
          This page lists response records. Current actions run in simulation mode and do not change endpoint or firewall state.
        </Alert>
      </div>

      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      <Card className="p-0">
        <Table columns={columns} rows={responseActions} keyField={(a) => a.id} />
      </Card>
    </Layout>
  );
}
