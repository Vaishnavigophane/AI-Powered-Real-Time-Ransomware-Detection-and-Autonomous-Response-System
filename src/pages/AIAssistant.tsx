import { useState } from "react";
import { Send, Bot, User, FileText } from "lucide-react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import SeverityBadge from "../components/SeverityBadge";
import { incidents } from "../data/mock";

interface Message {
  id: string;
  role: "user" | "assistant";
  text: string;
  sources?: string[];
}

const suggested = [
  "What caused this ransomware alert?",
  "Why was this process flagged?",
  "What actions were taken?",
  "Explain the current incident.",
  "What should I investigate next?",
];

const initialMessages: Message[] = [
  {
    id: "m1",
    role: "assistant",
    text: "I'm looking at INC-4471 on FIN-WKS-014. Ask me what caused it, what the response engine did, or what to check next — I'll answer from the incident logs and detection model output.",
  },
];

export default function AIAssistant() {
  const incident = incidents[0];
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [input, setInput] = useState("");

  function send(text: string) {
    if (!text.trim()) return;
    const userMsg: Message = { id: crypto.randomUUID(), role: "user", text };
    const reply: Message = {
      id: crypto.randomUUID(),
      role: "assistant",
      text:
        text.toLowerCase().includes("caused") || text.toLowerCase().includes("why")
          ? `The model flagged ${incident.host} after a process began writing files at a rate and entropy pattern consistent with encryption. Confidence reached ${incident.confidence}% within 4 seconds, which crossed the automatic-response threshold for critical severity.`
          : text.toLowerCase().includes("action")
          ? `The response engine took three actions in sequence: it terminated the offending process, isolated the host from the network, and captured a forensic snapshot. All three completed successfully — see the response timeline on the incident page.`
          : `Based on the current incident data, I'd recommend checking whether the initial document was received by other users on the network, and reviewing DB-PROD-02's beaconing pattern (INC-4468) for a possible connection.`,
      sources: ["INC-4471 detection log", "Response engine action log", "Behavioral model v3.2.1 output"],
    };
    setMessages((m) => [...m, userMsg, reply]);
    setInput("");
  }

  return (
    <Layout title="AI security assistant" description="Ask questions about incidents, detections, and response actions">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr_260px]">
        <Card title="Incident context">
          <div className="space-y-3">
            <SeverityBadge severity={incident.severity} />
            <p className="text-[13px] font-medium text-ink-100">{incident.title}</p>
            <dl className="space-y-2 text-[12.5px]">
              <div><dt className="text-ink-700">Host</dt><dd className="font-mono text-ink-300">{incident.host}</dd></div>
              <div><dt className="text-ink-700">Vector</dt><dd className="text-ink-300">{incident.vector}</dd></div>
              <div><dt className="text-ink-700">Confidence</dt><dd className="text-ink-300">{incident.confidence}%</dd></div>
              <div><dt className="text-ink-700">Status</dt><dd className="capitalize text-ink-300">{incident.status}</dd></div>
            </dl>
          </div>
        </Card>

        <Card className="flex h-[560px] flex-col p-0">
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {messages.map((m) => (
              <div key={m.id} className={`flex gap-2.5 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
                <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${m.role === "assistant" ? "bg-accent/15 text-accent" : "bg-base-700 text-ink-300"}`}>
                  {m.role === "assistant" ? <Bot size={14} /> : <User size={14} />}
                </div>
                <div className={`max-w-[80%] rounded-md px-3.5 py-2.5 text-[13px] leading-relaxed ${m.role === "assistant" ? "bg-base-700 text-ink-200" : "bg-accent/15 text-ink-100"}`}>
                  <p>{m.text}</p>
                  {m.sources && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.sources.map((s) => (
                        <span key={s} className="flex items-center gap-1 rounded-sm bg-base-800 px-1.5 py-0.5 text-[10.5px] text-ink-500">
                          <FileText size={10} /> {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-base-600 px-4 py-3">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {suggested.map((q) => (
                <button
                  key={q}
                  onClick={() => send(q)}
                  className="rounded-full border border-base-600 px-2.5 py-1 text-[11.5px] text-ink-400 hover:border-accent hover:text-accent"
                >
                  {q}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => { e.preventDefault(); send(input); }}
              className="flex items-center gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about this incident…"
                className="flex-1 rounded border border-base-600 bg-base-900 px-3 py-2 text-sm text-ink-200 placeholder:text-ink-700 focus:border-accent focus:outline-none"
              />
              <button type="submit" className="flex h-9 w-9 items-center justify-center rounded bg-accent text-white hover:bg-accent/90">
                <Send size={15} />
              </button>
            </form>
            <p className="mt-2 text-[11px] text-ink-700">
              Explains and guides based on logged incident data — it doesn't take actions on its own.
            </p>
          </div>
        </Card>

        <Card title="Referenced sources">
          <ul className="space-y-2.5 text-[12.5px]">
            {["INC-4471 detection log", "Response engine action log", "Behavioral model v3.2.1 output", "Firewall event FW-9931"].map((s) => (
              <li key={s} className="flex items-center gap-2 text-ink-400">
                <FileText size={13} className="shrink-0 text-ink-700" />
                {s}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </Layout>
  );
}
