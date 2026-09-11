import { useState } from "react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import Table from "../components/Table";
import type { Column } from "../components/Table";
import SeverityBadge from "../components/SeverityBadge";
import Tabs from "../components/Tabs";
import { incidents } from "../data/mock";

interface Detection {
  id: string;
  host: string;
  model: string;
  technique: string;
  confidence: number;
  severity: "critical" | "high" | "medium" | "low" | "info";
  time: string;
}

const detections: Detection[] = incidents.map((i, idx) => ({
  id: `DET-${5510 + idx}`,
  host: i.host,
  model: idx % 2 === 0 ? "Behavioral (LSTM)" : "Static + heuristic",
  technique: i.vector,
  confidence: i.confidence,
  severity: i.severity,
  time: i.detectedAt,
}));

export default function ThreatDetection() {
  const [tab, setTab] = useState("All detections");

  const columns: Column<Detection>[] = [
    { header: "Detection", render: (d) => <span className="font-mono text-[12px] text-ink-500">{d.id}</span> },
    { header: "Host", render: (d) => d.host },
    { header: "Technique", render: (d) => <span className="text-ink-400">{d.technique}</span> },
    { header: "Model", render: (d) => <span className="text-ink-400">{d.model}</span> },
    {
      header: "Confidence",
      render: (d) => (
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-base-700">
            <div className="h-full bg-accent" style={{ width: `${d.confidence}%` }} />
          </div>
          <span className="font-mono text-[11px] text-ink-500">{d.confidence}%</span>
        </div>
      ),
    },
    { header: "Severity", render: (d) => <SeverityBadge severity={d.severity} /> },
    { header: "Detected", render: (d) => <span className="font-mono text-[12px] text-ink-500">{d.time}</span> },
  ];

  const filtered = tab === "All detections" ? detections : detections.filter((d) => d.severity === tab.toLowerCase());

  return (
    <Layout title="Threat detection" description="Model-flagged behaviors ranked by confidence">
      <Card className="p-0">
        <div className="px-4 pt-2">
          <Tabs tabs={["All detections", "Critical", "High", "Medium", "Low"]} active={tab} onChange={setTab} />
        </div>
        <Table columns={columns} rows={filtered} keyField={(d) => d.id} />
      </Card>
    </Layout>
  );
}
