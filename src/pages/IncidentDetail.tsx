import { useParams, useNavigate, Link } from "react-router-dom";
import { ChevronLeft, MessagesSquare, CheckCircle2 } from "lucide-react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import SeverityBadge from "../components/SeverityBadge";
import Button from "../components/Button";
import Alert from "../components/Alert";
import { incidents, responseActions } from "../data/mock";

export default function IncidentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const incident = incidents.find((i) => i.id === id) ?? incidents[0];
  const actions = responseActions.filter((a) => a.incidentId === incident.id);

  return (
    <Layout title={incident.id} description={incident.title}>
      <button onClick={() => navigate("/incidents")} className="mb-4 flex items-center gap-1 text-[13px] text-ink-500 hover:text-ink-200">
        <ChevronLeft size={14} /> Back to incidents
      </button>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <SeverityBadge severity={incident.severity} />
          <span className="text-[13px] capitalize text-ink-400">{incident.status}</span>
          <span className="font-mono text-[12px] text-ink-700">detected {incident.detectedAt}</span>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" icon={<MessagesSquare size={14} />} onClick={() => navigate("/assistant")}>
            Ask the AI assistant
          </Button>
          {incident.status !== "resolved" && (
            <Button variant="primary" size="sm" icon={<CheckCircle2 size={14} />}>
              Mark resolved
            </Button>
          )}
        </div>
      </div>

      {incident.severity === "critical" && (
        <div className="mb-4">
          <Alert kind="danger" title="Autonomous response engaged">
            The response engine acted automatically because model confidence exceeded the configured threshold for this severity.
          </Alert>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Summary" className="lg:col-span-2">
          <p className="text-[13px] leading-relaxed text-ink-300">{incident.description}</p>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-[13px]">
            <div><dt className="text-ink-700">Affected host</dt><dd className="font-mono text-ink-200">{incident.host}</dd></div>
            <div><dt className="text-ink-700">Attack vector</dt><dd className="text-ink-200">{incident.vector}</dd></div>
            <div><dt className="text-ink-700">Model confidence</dt><dd className="text-ink-200">{incident.confidence}%</dd></div>
            <div><dt className="text-ink-700">Assigned analyst</dt><dd className="text-ink-200">S. Achebe</dd></div>
          </dl>
        </Card>

        <Card title="Actions taken">
          <ul className="space-y-2.5">
            {incident.actionsTaken.map((a) => (
              <li key={a} className="flex items-start gap-2 text-[13px] text-ink-200">
                <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-safe" />
                {a}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="Response timeline" className="mt-4">
        <ol className="space-y-4">
          {actions.length === 0 && <p className="text-[13px] text-ink-500">No autonomous actions were required for this incident.</p>}
          {actions.map((a, idx) => (
            <li key={a.id} className="relative flex gap-3 pl-5">
              <span className="absolute left-0 top-1.5 h-2 w-2 rounded-full bg-accent" />
              {idx < actions.length - 1 && <span className="absolute left-[3px] top-3.5 h-full w-px bg-base-600" />}
              <div>
                <p className="text-[13px] text-ink-200">{a.action} — <span className="text-ink-400">{a.target}</span></p>
                <p className="mt-0.5 text-[11px] text-ink-700">Triggered by: {a.trigger} · <span className="font-mono">{a.time}</span></p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <p className="mt-4 text-center text-[12px] text-ink-700">
        Want the AI to walk through why this was flagged? <Link to="/assistant" className="text-accent hover:underline">Open the AI assistant</Link> or view the <Link to="/explainability" className="text-accent hover:underline">SHAP breakdown</Link>.
      </p>
    </Layout>
  );
}
