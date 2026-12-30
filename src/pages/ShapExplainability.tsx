import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import Select from "../components/Select";
import { getIncidents } from "../services/incidents";
import { getShapExplanation } from "../services/security";
import type { Incident } from "../data/mock";

interface ExplanationFeature { feature: string; value?: number; shapValue?: number; impact?: number }
interface Explanation { incidentId: string; prediction: string; features: ExplanationFeature[] }

export default function ShapExplainability() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [incidentId, setIncidentId] = useState("");
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    getIncidents().then((rows) => {
      if (cancelled) return;
      setIncidents(rows);
      if (rows[0]) setIncidentId(rows[0].id);
    }).catch(() => { if (!cancelled) setError("Incidents could not be loaded from Sentra API."); });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (!incidentId) return;
    let cancelled = false;
    getShapExplanation(incidentId).then((result) => { if (!cancelled) setExplanation(result as Explanation); })
      .catch(() => { if (!cancelled) { setExplanation(null); setError("No stored model explanation is available for this incident."); } });
    return () => { cancelled = true; };
  }, [incidentId]);
  const incident = incidents.find((item) => item.id === incidentId);
  const features = explanation?.features ?? [];
  const maxAbs = Math.max(0.0001, ...features.map((feature) => Math.abs(feature.shapValue ?? feature.impact ?? 0)));

  return (
    <Layout title="Model explainability" description="Feature contributions returned by the trained model">
      <div className="mb-4 flex items-center gap-3">
        <span className="text-[13px] text-ink-500">Incident</span>
        <Select value={incidentId} onChange={(event) => setIncidentId(event.target.value)} className="w-72">
          {incidents.map((item) => <option key={item.id} value={item.id}>{item.id} — {item.title}</option>)}
        </Select>
      </div>
      {error && <p role="status" className="mb-3 text-sm text-ink-500">{error}</p>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Feature contributions" className="lg:col-span-2">
          {incident && <p className="mb-4 text-[13px] text-ink-500">Model contributions for {incident.host}: {explanation?.prediction ?? incident.vector}.</p>}
          {features.length ? <div className="space-y-3">
            {features.map((feature) => {
              const value = feature.shapValue ?? feature.impact ?? 0;
              const positive = value >= 0;
              return <div key={feature.feature} className="flex items-center gap-3">
                <span className="w-56 shrink-0 truncate text-[13px] text-ink-300">{feature.feature}</span>
                <div className="flex h-5 flex-1 items-center"><div className="relative h-2 w-full rounded-full bg-base-700">
                  <div className={`absolute top-0 h-2 rounded-full ${positive ? "left-1/2 bg-danger" : "right-1/2 bg-safe"}`} style={{ width: `${Math.min(50, Math.abs(value) / maxAbs * 50)}%` }} />
                  <div className="absolute left-1/2 top-1/2 h-3 w-px -translate-x-1/2 -translate-y-1/2 bg-base-500" />
                </div></div>
                <span className="w-16 text-right font-mono text-[12px] text-ink-400">{value.toFixed(4)}</span>
              </div>;
            })}
          </div> : <p className="text-sm text-ink-500">No feature contributions are stored for this incident.</p>}
          <p className="mt-5 text-[11px] text-ink-700">Positive and negative values show direction of contribution for the stored model explanation.</p>
        </Card>
        <Card title="Model decision">
          <div className="space-y-4 text-[13px]">
            <div><p className="text-ink-700">Classification</p><p className="text-ink-100">{explanation?.prediction ?? incident?.vector ?? "—"}</p></div>
            <div><p className="text-ink-700">Risk level</p><p className="text-ink-100">{incident?.riskLevel ?? "—"}</p></div>
            <div><p className="text-ink-700">Uncalibrated model score</p><p className="text-ink-100">{incident?.modelScore?.toFixed(3) ?? "—"}</p></div>
            <div><p className="text-ink-700">Model version</p><p className="font-mono text-ink-200">{incident?.modelVersion ?? "Unavailable"}</p></div>
            <div><p className="text-ink-700">Top contribution</p><p className="text-ink-200">{features[0]?.feature ?? "Unavailable"}</p></div>
          </div>
        </Card>
      </div>
    </Layout>
  );
}
