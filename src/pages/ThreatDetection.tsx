import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import Table from "../components/Table";
import type { Column } from "../components/Table";
import SeverityBadge from "../components/SeverityBadge";
import Tabs from "../components/Tabs";
import { getDetections } from "../services/detections";

interface Detection {
  id: string;
  host: string;
  model: string;
  technique: string;
  modelScore?: number;
  riskLevel?: string;
  sourceType?: "real" | "simulation" | "seed";
  severity: "critical" | "high" | "medium" | "low" | "info";
  time: string;
}

export default function ThreatDetection() {
  const [tab, setTab] = useState("All detections");
  const [detections, setDetections] = useState<Detection[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    getDetections().then((items) => {
      if (!cancelled) setDetections(items.map((d) => ({ id: d.detectionId, host: d.host, model: `${d.modelVersion ?? d.model}${d.sourceType === "seed" ? " (seed)" : ""}`, technique: d.threatType, modelScore: d.modelScore, riskLevel: d.riskLevel, sourceType: d.sourceType, severity: d.severity, time: d.timestamp })));
    }).catch(() => { if (!cancelled) setError("Detections could not be loaded from Sentra API."); });
    return () => { cancelled = true; };
  }, []);

  const columns: Column<Detection>[] = [
    { header: "Detection", render: (d) => <span className="font-mono text-[12px] text-ink-500">{d.id}</span> },
    { header: "Host", render: (d) => d.host },
    { header: "Technique", render: (d) => <span className="text-ink-400">{d.technique}</span> },
    { header: "Model", render: (d) => <span className="text-ink-400">{d.model}</span> },
    {
      header: "Model score (uncalibrated)",
      render: (d) => (
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-base-700">
            <div className="h-full bg-accent" style={{ width: `${(d.modelScore ?? 0) * 100}%` }} />
          </div>
          <span className="font-mono text-[11px] text-ink-500">{d.modelScore === undefined ? "n/a" : d.modelScore.toFixed(3)}</span>
        </div>
      ),
    },
    { header: "Severity", render: (d) => <SeverityBadge severity={d.severity} /> },
    { header: "Detected", render: (d) => <span className="font-mono text-[12px] text-ink-500">{d.time}</span> },
  ];

  const filtered = tab === "All detections" ? detections : detections.filter((d) => d.severity === tab.toLowerCase());

  return (
    <Layout title="Threat detection" description="Behavior classifications and uncalibrated model scores">
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      <Card className="p-0">
        <div className="px-4 pt-2">
          <Tabs tabs={["All detections", "Critical", "High", "Medium", "Low"]} active={tab} onChange={setTab} />
        </div>
        <Table columns={columns} rows={filtered} keyField={(d) => d.id} />
      </Card>
    </Layout>
  );
}
