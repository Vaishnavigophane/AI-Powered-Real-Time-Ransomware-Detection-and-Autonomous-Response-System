import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import Card from "../components/Card";
import Button from "../components/Button";
import { useAuth } from "../auth/AuthContext";
import { apiRequest } from "../services/api";
import { getSystemHealth } from "../services/health";
import type { SystemHealth } from "../services/health";

interface BackendSettings { autoResponseEnabled: boolean }

export default function Settings() {
  const { user } = useAuth();
  const [autoResponseEnabled, setAutoResponseEnabled] = useState(false);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const canEdit = user?.role === "Admin";

  useEffect(() => {
    let cancelled = false;
    Promise.all([apiRequest<BackendSettings>("/settings"), getSystemHealth()])
      .then(([settings, currentHealth]) => {
        if (cancelled) return;
        setAutoResponseEnabled(settings.autoResponseEnabled);
        setHealth(currentHealth);
      })
      .catch(() => { if (!cancelled) setError("Settings could not be loaded from Sentra API."); });
    return () => { cancelled = true; };
  }, []);

  async function save() {
    setSaving(true); setError(""); setMessage("");
    try {
      await apiRequest("/settings", { method: "PATCH", body: JSON.stringify({ autoResponseEnabled }) });
      setMessage("Settings saved.");
    } catch {
      setError("Settings could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Layout title="Settings" description="Configure supported Sentra policies">
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      {message && <p role="status" className="mb-3 text-sm text-safe">{message}</p>}
      <div className="space-y-4">
        <Card title="Automatic decision flow">
          <label className="flex items-center justify-between gap-4 py-2">
            <span>
              <span className="block text-sm font-medium text-ink-200">Create incident and simulated response record for high-risk detections</span>
              <span className="mt-1 block text-xs text-ink-500">This policy never terminates processes, quarantines files, or changes network state. It is disabled until an administrator enables it.</span>
            </span>
            <input type="checkbox" checked={autoResponseEnabled} disabled={!canEdit} onChange={(event) => setAutoResponseEnabled(event.target.checked)} />
          </label>
          {canEdit && <div className="mt-3 flex justify-end"><Button variant="primary" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save policy"}</Button></div>}
        </Card>
        <Card title="Runtime providers">
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-ink-500">MongoDB</dt><dd className="text-ink-200">{health?.mongodb ?? "Unknown"}</dd></div>
            <div><dt className="text-ink-500">AI model</dt><dd className="text-ink-200">{health?.aiEngine ?? "Unknown"}</dd></div>
            <div><dt className="text-ink-500">Firewall provider</dt><dd className="text-ink-200">{health?.firewallMode ?? "Unknown"}</dd></div>
            <div><dt className="text-ink-500">Response provider</dt><dd className="text-ink-200">{health?.responseMode ?? "Unknown"}</dd></div>
          </dl>
          <p className="mt-4 text-xs text-ink-500">A real firewall or endpoint response provider is not installed. Disabling simulation causes those operations to fail closed.</p>
        </Card>
      </div>
    </Layout>
  );
}
