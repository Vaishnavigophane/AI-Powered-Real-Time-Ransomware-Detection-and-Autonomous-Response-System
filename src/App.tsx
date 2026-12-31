import { HashRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import ProtectedRoute from "./auth/ProtectedRoute";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import LiveMonitoring from "./pages/LiveMonitoring";
import ProcessMonitoring from "./pages/ProcessMonitoring";
import NetworkActivity from "./pages/NetworkActivity";
import ThreatDetection from "./pages/ThreatDetection";
import Incidents from "./pages/Incidents";
import IncidentDetail from "./pages/IncidentDetail";
import Firewall from "./pages/Firewall";
import AutonomousResponse from "./pages/AutonomousResponse";
import Sandbox from "./pages/Sandbox";
import UnnatiServer from "./pages/UnnatiServer";
import ShapExplainability from "./pages/ShapExplainability";
import AIAssistant from "./pages/AIAssistant";
import ReportsLogs from "./pages/ReportsLogs";
import Settings from "./pages/Settings";

export default function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/monitoring" element={<LiveMonitoring />} />
            <Route path="/processes" element={<ProcessMonitoring />} />
            <Route path="/network" element={<NetworkActivity />} />
            <Route path="/incidents" element={<Incidents />} />
            <Route path="/incidents/:id" element={<IncidentDetail />} />
            <Route path="/firewall" element={<Firewall />} />
            <Route path="/response" element={<AutonomousResponse />} />
            <Route path="/sandbox" element={<Sandbox />} />
            <Route path="/unnati" element={<UnnatiServer />} />
            <Route path="/explainability" element={<ShapExplainability />} />
            <Route path="/settings" element={<Settings />} />
            <Route element={<ProtectedRoute roles={["Admin", "Security Analyst"]} />}>
              <Route path="/detection" element={<ThreatDetection />} />
              <Route path="/assistant" element={<AIAssistant />} />
              <Route path="/reports" element={<ReportsLogs />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </HashRouter>
  );
}
