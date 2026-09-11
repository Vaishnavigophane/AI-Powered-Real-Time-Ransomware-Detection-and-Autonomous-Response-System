import { useState } from "react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import Select from "../components/Select";
import Input from "../components/Input";
import Button from "../components/Button";

function Toggle({ label, description, defaultChecked = true }: { label: string; description: string; defaultChecked?: boolean }) {
  const [on, setOn] = useState(defaultChecked);
  return (
    <div className="flex items-center justify-between py-3">
      <div>
        <p className="text-[13px] font-medium text-ink-200">{label}</p>
        <p className="text-[12px] text-ink-500">{description}</p>
      </div>
      <button
        onClick={() => setOn((v) => !v)}
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-accent" : "bg-base-600"}`}
      >
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${on ? "translate-x-4" : "translate-x-0.5"}`} />
      </button>
    </div>
  );
}

const sections = ["Monitoring", "Detection", "Firewall", "Response", "Notifications", "AI Assistant", "System"];

export default function Settings() {
  const [active, setActive] = useState("Monitoring");

  return (
    <Layout title="Settings" description="Configure how monitoring, detection, and response behave">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[200px_1fr]">
        <nav className="space-y-0.5">
          {sections.map((s) => (
            <button
              key={s}
              onClick={() => setActive(s)}
              className={`block w-full rounded px-3 py-2 text-left text-[13px] font-medium ${
                active === s ? "bg-accent/15 text-accent" : "text-ink-500 hover:bg-base-800 hover:text-ink-200"
              }`}
            >
              {s}
            </button>
          ))}
        </nav>

        <div className="space-y-4">
          {active === "Monitoring" && (
            <Card title="Monitoring">
              <div className="divide-y divide-base-700">
                <Toggle label="Endpoint monitoring" description="Collect process, file, and network telemetry from managed endpoints." />
                <Toggle label="Network traffic monitoring" description="Inspect east-west and north-south traffic for anomalies." />
                <Toggle label="Log forwarding" description="Forward monitoring events to the central log store." />
              </div>
            </Card>
          )}

          {active === "Detection" && (
            <Card title="Detection">
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-ink-400">Detection model</label>
                  <Select defaultValue="v3.2.1" className="w-64">
                    <option value="v3.2.1">Behavioral LSTM v3.2.1</option>
                    <option value="v3.1.0">Behavioral LSTM v3.1.0</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-ink-400">Detection sensitivity</label>
                  <Select defaultValue="balanced" className="w-64">
                    <option value="conservative">Conservative — fewer false positives</option>
                    <option value="balanced">Balanced</option>
                    <option value="aggressive">Aggressive — catch more, review more</option>
                  </Select>
                </div>
                <Toggle label="Retrain on analyst feedback" description="Incorporate resolved-incident labels into the next model refresh." />
              </div>
            </Card>
          )}

          {active === "Firewall" && (
            <Card title="Firewall">
              <div className="divide-y divide-base-700">
                <Toggle label="Adaptive rule set" description="Automatically add block rules for confirmed malicious destinations." />
                <Toggle label="Threat intelligence feed" description="Cross-reference outbound connections against known-bad indicators." />
              </div>
              <div className="mt-4">
                <label className="mb-1.5 block text-[13px] font-medium text-ink-400">Default action for unclassified traffic</label>
                <Select defaultValue="allow" className="w-64">
                  <option value="allow">Allow</option>
                  <option value="block">Block</option>
                </Select>
              </div>
            </Card>
          )}

          {active === "Response" && (
            <Card title="Response">
              <p className="mb-3 text-[13px] text-ink-500">Minimum confidence required before the response engine acts automatically.</p>
              <div className="space-y-3">
                {[["Critical", "90"], ["High", "85"], ["Medium", "95"]].map(([sev, val]) => (
                  <div key={sev} className="flex items-center justify-between">
                    <span className="text-[13px] text-ink-300">{sev} severity</span>
                    <div className="flex items-center gap-2">
                      <Input type="number" defaultValue={val} className="w-20 text-right" />
                      <span className="text-[12px] text-ink-500">%</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 divide-y divide-base-700">
                <Toggle label="Auto-isolate host on critical detection" description="Skip analyst confirmation for the highest-severity findings." />
                <Toggle label="Require confirmation below threshold" description="Queue lower-confidence findings for analyst review instead of acting." />
              </div>
            </Card>
          )}

          {active === "Notifications" && (
            <Card title="Notifications">
              <div className="divide-y divide-base-700">
                <Toggle label="Ransomware detected" description="Immediate notification for any ransomware classification." />
                <Toggle label="Process terminated" description="Notify when the response engine ends a process." />
                <Toggle label="File quarantined" description="Notify when a file is moved to quarantine." />
                <Toggle label="Network isolated" description="Notify when a host is isolated from the network." />
                <Toggle label="Firewall blocked a connection" description="Notify on high-confidence blocks." />
                <Toggle label="Incident resolved" description="Notify when an incident is closed." defaultChecked={false} />
              </div>
            </Card>
          )}

          {active === "AI Assistant" && (
            <Card title="AI assistant">
              <div className="space-y-4">
                <Toggle label="Enable AI security assistant" description="Let analysts ask questions about incidents in natural language." />
                <Toggle label="Include firewall logs as a source" description="Reference firewall event data when answering questions." />
                <Toggle label="Include SHAP explanations as a source" description="Reference feature-level model reasoning when answering questions." />
              </div>
            </Card>
          )}

          {active === "System" && (
            <Card title="System">
              <dl className="grid grid-cols-2 gap-4 text-[13px]">
                <div><dt className="text-ink-700">Application version</dt><dd className="font-mono text-ink-200">2.4.1</dd></div>
                <div><dt className="text-ink-700">Detection model</dt><dd className="font-mono text-ink-200">behavioral-lstm-v3.2.1</dd></div>
                <div><dt className="text-ink-700">Database</dt><dd className="text-ink-200">Connected</dd></div>
                <div><dt className="text-ink-700">Last sync</dt><dd className="text-ink-200">2 minutes ago</dd></div>
              </dl>
            </Card>
          )}

          <div className="flex justify-end">
            <Button variant="primary">Save changes</Button>
          </div>
        </div>
      </div>
    </Layout>
  );
}
