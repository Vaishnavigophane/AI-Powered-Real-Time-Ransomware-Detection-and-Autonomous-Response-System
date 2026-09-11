import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import SeverityBadge from "../components/SeverityBadge";
import StatusIndicator from "../components/StatusIndicator";
import { liveEvents } from "../data/mock";

export default function LiveMonitoring() {
  const [paused, setPaused] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setTick((v) => v + 1), 2000);
    return () => clearInterval(t);
  }, [paused]);

  return (
    <Layout title="Live monitoring" description="Streaming telemetry from endpoints, network, and the detection model">
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-[13px] text-ink-500">Endpoints reporting</p>
            <p className="text-xl font-semibold text-ink-100">312 / 318</p>
          </div>
          <StatusIndicator label="Monitoring" state="active" />
        </Card>
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-[13px] text-ink-500">Events per minute</p>
            <p className="text-xl font-semibold text-ink-100">{18 + (tick % 5)}</p>
          </div>
          <StatusIndicator label="AI detection" state="active" />
        </Card>
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-[13px] text-ink-500">Model latency</p>
            <p className="text-xl font-semibold text-ink-100">42ms</p>
          </div>
          <StatusIndicator label="Response engine" state="active" />
        </Card>
      </div>

      <Card
        title="Live event stream"
        action={
          <button
            onClick={() => setPaused((v) => !v)}
            className="rounded border border-base-600 px-2.5 py-1 text-xs font-medium text-ink-400 hover:bg-base-700"
          >
            {paused ? "Resume" : "Pause"}
          </button>
        }
      >
        <div className="max-h-[520px] space-y-1 overflow-y-auto font-mono text-[12.5px]">
          {liveEvents.map((e) => (
            <div key={e.id} className="flex items-start gap-3 border-b border-base-700 py-2 last:border-b-0">
              <span className="w-16 shrink-0 text-ink-700">{e.time}</span>
              <span className="w-28 shrink-0 truncate text-ink-500">{e.host}</span>
              <span className="flex-1 text-ink-200">{e.message}</span>
              <SeverityBadge severity={e.severity} />
            </div>
          ))}
          {!paused && (
            <div className="flex items-center gap-2 py-2 text-ink-700">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-safe" />
              Listening for new events…
            </div>
          )}
        </div>
      </Card>
    </Layout>
  );
}
