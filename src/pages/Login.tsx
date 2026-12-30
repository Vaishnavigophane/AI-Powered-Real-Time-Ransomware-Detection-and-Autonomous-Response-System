import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  InputAdornment,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import ShieldIcon from "@mui/icons-material/Shield";
import PersonIcon from "@mui/icons-material/Person";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import MailIcon from "@mui/icons-material/Mail";
import BadgeOutlinedIcon from "@mui/icons-material/BadgeOutlined";
import PsychologyIcon from "@mui/icons-material/Psychology";
import LocalFireDepartmentIcon from "@mui/icons-material/LocalFireDepartment";
import ForumIcon from "@mui/icons-material/Forum";
import { useAuth } from "../auth/AuthContext";
import { login, register } from "../services/auth";
import { getSystemHealth } from "../services/health";
import type { SystemHealth } from "../services/health";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, setSession } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [health, setHealth] = useState<SystemHealth | null>(null);

  const redirectTo = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? "/";

  useEffect(() => {
    getSystemHealth().then(setHealth).catch(() => setHealth(null));
  }, []);

  if (isAuthenticated) return <Navigate to="/" replace />;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const session =
        mode === "login"
          ? await login(username.trim(), password)
          : await register({ username: username.trim(), email: email.trim(), displayName: displayName.trim(), password });
      setSession(session.accessToken, session.refreshToken, session.user);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (mode === "register") {
        if (msg.includes("409") || msg.toLowerCase().includes("already exists")) setError("Username or email is already registered.");
        else if (msg.toLowerCase().includes("password")) setError("Password must be at least 10 characters.");
        else setError("Registration failed. Verify details and backend connectivity.");
      } else {
        setError("Invalid username or password, or backend is unreachable.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Box sx={{ minHeight: "100vh", display: "grid", gridTemplateColumns: { xs: "1fr", lg: "1.1fr 1fr" }, bgcolor: "background.default" }}>
      <Box
        sx={{
          display: { xs: "none", lg: "flex" },
          flexDirection: "column",
          justifyContent: "space-between",
          bgcolor: "#0A1628",
          color: "#FFFFFF",
          p: 6,
        }}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
          <Box sx={{ width: 40, height: 40, borderRadius: 2, bgcolor: "primary.main", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <ShieldIcon sx={{ color: "#FFFFFF" }} />
          </Box>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Sentra Security AI</Typography>
            <Typography variant="caption" sx={{ color: "#94A6AF" }}>Electron + React + MUI + NestJS + PyTorch + Scikit-learn</Typography>
          </Box>
        </Stack>

        <Stack spacing={3} sx={{ maxWidth: 500 }}>
          <Typography variant="h4" sx={{ fontWeight: 600, lineHeight: 1.25 }}>
            AI-Powered Real-Time Ransomware Detection &amp; Autonomous Response
          </Typography>
          <Typography variant="body2" sx={{ color: "#AEB9CC", lineHeight: 1.65 }}>
            Trained on the published MLRan behavioural dataset (4,880 samples, 64 families, CC BY 4.0) with dual Scikit-learn &amp; PyTorch models, SHAP explanations, and LangChain + FAISS RAG assistance.
          </Typography>
          <Stack spacing={1.5}>
            {[
              { icon: <PsychologyIcon sx={{ color: "#2DD4BF" }} />, title: "PyTorch MLP + Scikit-learn Extra Trees", desc: "Real held-out accuracy up to 98.26% with SHAP attribution" },
              { icon: <LocalFireDepartmentIcon sx={{ color: "#2DD4BF" }} />, title: "Windows Defender Firewall API", desc: "Adapter architecture with safe simulation mode by default" },
              { icon: <ForumIcon sx={{ color: "#2DD4BF" }} />, title: "Llama 3.1 + LangChain + FAISS RAG", desc: "MITRE ATT&CK, NIST & CISA retrieval-augmented guidance" },
            ].map((item) => (
              <Box key={item.title} sx={{ display: "flex", gap: 1.5, p: 2, borderRadius: 2, bgcolor: "#0F2036", border: "1px solid #1B2F4B" }}>
                {item.icon}
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600, color: "#FFFFFF" }}>{item.title}</Typography>
                  <Typography variant="caption" sx={{ color: "#94A6AF" }}>{item.desc}</Typography>
                </Box>
              </Box>
            ))}
          </Stack>
        </Stack>

        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Chip size="small" color={health?.mongodb === "connected" ? "success" : "warning"} label={health?.mongodb === "connected" ? "API & MongoDB connected" : "Waiting for backend"} />
          {health?.pytorchModelReady && <Chip size="small" variant="outlined" sx={{ color: "#5EEAD4", borderColor: "#0D9488" }} label="PyTorch Ready" />}
          {health?.faissReady && <Chip size="small" variant="outlined" sx={{ color: "#5EEAD4", borderColor: "#0D9488" }} label="FAISS RAG Ready" />}
        </Stack>
      </Box>

      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", p: 3 }}>
        <Card sx={{ width: "100%", maxWidth: 420 }}>
          <CardContent sx={{ p: 4 }}>
            <Stack sx={{ mb: 3, display: { lg: "none" }, alignItems: "center" }}>
              <Box sx={{ width: 42, height: 42, borderRadius: 2, bgcolor: "primary.main", display: "flex", alignItems: "center", justifyContent: "center", mb: 1 }}>
                <ShieldIcon sx={{ color: "#FFFFFF" }} />
              </Box>
              <Typography variant="h6">Sentra Security AI</Typography>
            </Stack>

            <Tabs
              value={mode}
              onChange={(_, v) => { setMode(v); setError(""); }}
              variant="fullWidth"
              sx={{ mb: 3, borderBottom: "1px solid", borderColor: "divider" }}
            >
              <Tab value="login" label="Sign in" />
              <Tab value="register" label="Create account" />
            </Tabs>

            <Box component="form" onSubmit={handleSubmit}>
              <Stack spacing={2}>
                <TextField
                  label="Username"
                  required
                  fullWidth
                  size="small"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  slotProps={{ input: { startAdornment: <InputAdornment position="start"><PersonIcon fontSize="small" /></InputAdornment> } }}
                />
                {mode === "register" && (
                  <>
                    <TextField
                      label="Full name"
                      required
                      fullWidth
                      size="small"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      slotProps={{ input: { startAdornment: <InputAdornment position="start"><BadgeOutlinedIcon fontSize="small" /></InputAdornment> } }}
                    />
                    <TextField
                      label="Email"
                      type="email"
                      required
                      fullWidth
                      size="small"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      slotProps={{ input: { startAdornment: <InputAdornment position="start"><MailIcon fontSize="small" /></InputAdornment> } }}
                    />
                  </>
                )}
                <TextField
                  label="Password"
                  type="password"
                  required
                  fullWidth
                  size="small"
                  helperText={mode === "register" ? "Minimum 10 characters" : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  slotProps={{ input: { startAdornment: <InputAdornment position="start"><LockOutlinedIcon fontSize="small" /></InputAdornment> } }}
                />
                {error && <Alert severity="error" sx={{ py: 0.5 }}>{error}</Alert>}
                <Button type="submit" variant="contained" size="large" fullWidth disabled={loading}>
                  {loading ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
                </Button>
                <Typography variant="caption" color="text.secondary" sx={{ textAlign: "center" }}>
                  {mode === "register"
                    ? "Public sign-up creates a Viewer account. Admins can manage roles in Settings."
                    : "Secured with bcrypt, JWT access tokens, and rotating refresh tokens."}
                </Typography>
              </Stack>
            </Box>
          </CardContent>
        </Card>
      </Box>
    </Box>
  );
}
