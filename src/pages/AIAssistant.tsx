import { useEffect, useState } from "react";
import { Send, Bot, User, FileText } from "lucide-react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import SeverityBadge from "../components/SeverityBadge";
import Select from "../components/Select";
import { getIncidents } from "../services/incidents";
import { askAssistant } from "../services/security";
import type { Incident } from "../data/mock";

interface Message { id: string; role: "user" | "assistant"; text: string; sources?: string[]; provider?: string }
const suggested = ["What happened in this incident?", "What response is recorded?", "What should I investigate next?"];

export default function AIAssistant() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [incidentId, setIncidentId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    getIncidents().then((rows) => { if (!cancelled) { setIncidents(rows); if (rows[0]) setIncidentId(rows[0].id); } })
      .catch(() => { if (!cancelled) setError("Incident context could not be loaded."); });
    return () => { cancelled = true; };
  }, []);
  const incident = incidents.find((item) => item.id === incidentId);

  async function send(text: string) {
    if (!text.trim() || loading) return;
    setError(""); setInput(""); setLoading(true);
    setMessages((current) => [...current, { id: crypto.randomUUID(), role: "user", text }]);
    try {
      const result = await askAssistant(text, incidentId || undefined);
      setMessages((current) => [...current, { id: crypto.randomUUID(), role: "assistant", text: result.answer, sources: result.sources, provider: result.provider }]);
    } catch {
      setError("Assistant request failed. Check API access and service availability.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Layout title="Security assistant" description="Ask about an incident using the configured backend assistant">
      <div className="mb-3 flex items-center gap-3">
        <span className="text-sm text-ink-500">Incident context</span>
        <Select value={incidentId} onChange={(event) => setIncidentId(event.target.value)} className="w-80">
          <option value="">Latest incident</option>
          {incidents.map((item) => <option key={item.id} value={item.id}>{item.id} — {item.title}</option>)}
        </Select>
      </div>
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
        <Card title="Selected incident">
          {incident ? <div className="space-y-3"><SeverityBadge severity={incident.severity} /><p className="text-sm text-ink-100">{incident.title}</p><p className="text-xs text-ink-500">{incident.host} · {incident.status}</p><p className="text-xs text-ink-400">{incident.description}</p></div> : <p className="text-sm text-ink-500">No incident selected.</p>}
        </Card>
        <Card className="flex min-h-[560px] flex-col p-0">
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {messages.map((message) => <div key={message.id} className={`flex gap-2.5 ${message.role === "user" ? "flex-row-reverse" : ""}`}>
              <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${message.role === "assistant" ? "bg-accent/15 text-accent" : "bg-base-700 text-ink-300"}`}>{message.role === "assistant" ? <Bot size={14} /> : <User size={14} />}</div>
              <div className="max-w-[80%] rounded-md bg-base-700 px-3.5 py-2.5 text-[13px] leading-relaxed text-ink-200">
                <p>{message.text}</p>
                {message.provider && <p className="mt-2 text-[10px] text-ink-500">Provider: {message.provider}</p>}
                {message.sources?.map((source) => <span key={source} className="mt-2 mr-1 inline-flex items-center gap-1 rounded-sm bg-base-800 px-1.5 py-0.5 text-[10px] text-ink-500"><FileText size={10} />{source}</span>)}
              </div>
            </div>)}
            {loading && <p className="text-xs text-ink-500">Waiting for assistant…</p>}
            {!messages.length && !loading && <p className="text-sm text-ink-500">Ask a question to receive a response from the configured backend provider.</p>}
          </div>
          <div className="border-t border-base-600 px-4 py-3">
            <div className="mb-2 flex flex-wrap gap-1.5">{suggested.map((question) => <button key={question} onClick={() => void send(question)} className="rounded-full border border-base-600 px-2.5 py-1 text-[11px] text-ink-400 hover:border-accent hover:text-accent">{question}</button>)}</div>
            <form onSubmit={(event) => { event.preventDefault(); void send(input); }} className="flex items-center gap-2">
              <input value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask about this incident…" className="flex-1 rounded border border-base-600 bg-base-900 px-3 py-2 text-sm text-ink-200 placeholder:text-ink-700 focus:border-accent focus:outline-none" />
              <button type="submit" disabled={loading} className="flex h-9 w-9 items-center justify-center rounded bg-accent text-white disabled:opacity-50"><Send size={15} /></button>
            </form>
            <p className="mt-2 text-[11px] text-ink-700">The current backend assistant uses deterministic templates, not a configured language model.</p>
          </div>
        </Card>
      </div>
    </Layout>
  );
}
