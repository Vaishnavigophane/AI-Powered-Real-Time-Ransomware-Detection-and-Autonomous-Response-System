import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ShieldCheck, Lock, User } from "lucide-react";
import Input from "../components/Input";
import Button from "../components/Button";
import StatusIndicator from "../components/StatusIndicator";
import { useAuth } from "../auth/AuthContext";
import { login } from "../services/auth";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, setSession } = useAuth();
  const [loading, setLoading] = useState(false);
  const [username, setUsername] = useState("s.achebe");
  const [password, setPassword] = useState("SentraDemo!2026");
  const [error, setError] = useState("");

  const redirectTo = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? "/";

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const session = await login(username, password);
      setSession(session.accessToken, session.user);
      navigate(redirectTo, { replace: true });
    } catch {
      setError("Invalid username or password, or the backend is not reachable.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex h-screen w-full items-center justify-center bg-base-900 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-md bg-accent/15 text-accent">
            <ShieldCheck size={22} />
          </div>
          <h1 className="text-lg font-semibold text-ink-100">Sentra</h1>
          <p className="mt-1 text-[13px] text-ink-500">AI-driven security operations console</p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-md border border-base-600 bg-base-800 p-6">
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-ink-400">Username</label>
              <div className="relative">
                <User size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-700" />
                <Input required value={username} onChange={(e) => setUsername(e.target.value)} className="pl-8" />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-ink-400">Password</label>
              <div className="relative">
                <Lock size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-700" />
                <Input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="pl-8" />
              </div>
            </div>
          </div>

          {error && <p className="mt-4 text-[12px] text-danger">{error}</p>}

          <Button type="submit" variant="primary" className="mt-6 w-full justify-center" disabled={loading}>
            {loading ? "Verifying..." : "Sign in"}
          </Button>

          <p className="mt-4 text-center text-[11px] text-ink-700">
            Protected by hardware key or authenticator app on next step.
          </p>
        </form>

        <div className="mt-5 flex items-center justify-center gap-4 text-ink-700">
          <StatusIndicator label="System operational" state="active" />
          <span className="font-mono text-[11px] text-ink-700">v2.4.1</span>
        </div>
      </div>
    </div>
  );
}
