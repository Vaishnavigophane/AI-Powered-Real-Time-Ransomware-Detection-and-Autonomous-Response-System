import { useState } from "react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import Select from "../components/Select";
import { incidents, shapFeatures } from "../data/mock";

export default function ShapExplainability() {
  const [incidentId, setIncidentId] = useState(incidents[0].id);
  const incident = incidents.find((i) => i.id === incidentId)!;
  const maxAbs = Math.max(...shapFeatures.map((f) => Math.abs(f.impact)));

  return (
    <Layout title="SHAP explainability" description="Feature-level reasoning behind a model's classification">
      <div className="mb-4 flex items-center gap-3">
        <span className="text-[13px] text-ink-500">Incident</span>
        <Select value={incidentId} onChange={(e) => setIncidentId(e.target.value)} className="w-72">
          {incidents.map((i) => (
            <option key={i.id} value={i.id}>{i.id} — {i.title}</option>
          ))}
        </Select>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Feature contributions" className="lg:col-span-2">
          <p className="mb-4 text-[13px] text-ink-500">
            How much each observed feature pushed the model toward or away from classifying {incident.host} as {incident.vector.toLowerCase()}.
          </p>
          <div className="space-y-3">
            {shapFeatures.map((f) => {
              const width = (Math.abs(f.impact) / maxAbs) * 100;
              const positive = f.direction === "positive";
              return (
                <div key={f.feature} className="flex items-center gap-3">
                  <span className="w-56 shrink-0 truncate text-[13px] text-ink-300">{f.feature}</span>
                  <div className="flex h-5 flex-1 items-center">
                    <div className="relative h-2 w-full rounded-full bg-base-700">
                      <div
                        className={`absolute top-0 h-2 rounded-full ${positive ? "left-1/2 bg-danger" : "right-1/2 bg-safe"}`}
                        style={{ width: `${width / 2}%` }}
                      />
                      <div className="absolute left-1/2 top-1/2 h-3 w-px -translate-x-1/2 -translate-y-1/2 bg-base-500" />
                    </div>
                  </div>
                  <span className={`w-14 shrink-0 text-right font-mono text-[12px] ${positive ? "text-danger" : "text-safe"}`}>
                    {positive ? "+" : ""}{f.impact.toFixed(2)}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-5 text-[11px] text-ink-700">
            Bars right of center increased the model's confidence that this was malicious; bars left of center decreased it.
          </p>
        </Card>

        <Card title="Model decision">
          <div className="space-y-4 text-[13px]">
            <div>
              <p className="text-ink-700">Classification</p>
              <p className="font-medium text-ink-100">{incident.vector}</p>
            </div>
            <div>
              <p className="text-ink-700">Confidence</p>
              <p className="font-medium text-ink-100">{incident.confidence}%</p>
            </div>
            <div>
              <p className="text-ink-700">Model version</p>
              <p className="font-mono text-ink-200">behavioral-lstm-v3.2.1</p>
            </div>
            <div>
              <p className="text-ink-700">Top driver</p>
              <p className="text-ink-200">{shapFeatures[0].feature}</p>
            </div>
          </div>
        </Card>
      </div>
    </Layout>
  );
}
