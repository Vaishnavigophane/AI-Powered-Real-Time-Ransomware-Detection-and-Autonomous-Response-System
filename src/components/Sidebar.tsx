import { NavLink, useNavigate } from "react-router-dom";
import {
  LayoutGrid,
  Activity,
  ShieldAlert,
  ListTree,
  FileWarning,
  Flame,
  BarChart3,
  MessagesSquare,
  FileClock,
  Settings as SettingsIcon,
  ShieldCheck,
  LogOut,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";

const nav = [
  { to: "/", label: "Dashboard", icon: LayoutGrid },
  { to: "/monitoring", label: "Live monitoring", icon: Activity },
  { to: "/detection", label: "Threat detection", icon: FileWarning, roles: ["Admin", "Security Analyst"] as const },
  { to: "/incidents", label: "Incidents", icon: ListTree },
  { to: "/firewall", label: "Firewall", icon: Flame },
  { to: "/response", label: "Autonomous response", icon: ShieldAlert },
  { to: "/explainability", label: "SHAP explainability", icon: BarChart3 },
  { to: "/assistant", label: "AI assistant", icon: MessagesSquare, roles: ["Admin", "Security Analyst"] as const },
  { to: "/reports", label: "Reports & logs", icon: FileClock, roles: ["Admin", "Security Analyst"] as const },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
];

export default function Sidebar() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const initials =
    user?.displayName
      .split(" ")
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() ?? "SA";

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-[#16263B] bg-[#0A1628]">
      {/* Logo */}
      <div className="flex items-center gap-2 px-5 py-5">
        <div className="flex h-7 w-7 items-center justify-center rounded bg-[#0D9488] text-white">
          <ShieldCheck size={16} />
        </div>

        <div className="leading-tight">
          <p className="text-sm font-semibold text-white">
            Sentra
          </p>

          <p className="text-[11px] text-[#94A6AF]">
            AI Security Operations
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 px-3">
        {nav.filter((item) => !item.roles || (user && item.roles.some((role) => role === user.role))).map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded px-3 py-2 text-[13px] font-medium transition-colors ${
                isActive
                  ? "bg-[#0D9488] text-white"
                  : "text-[#AEB9CC] hover:bg-[#12243A] hover:text-white"
              }`
            }
          >
            <Icon size={16} />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* User section */}
      <div className="border-t border-[#16263B] px-3 py-3">
        <div className="flex items-center gap-2 rounded px-2 py-1.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#18304A] text-xs font-medium text-white">
            {initials}
          </div>

          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-[13px] font-medium text-white">
              {user?.displayName ?? "S. Achebe"}
            </p>

            <p className="truncate text-[11px] text-[#94A6AF]">
              {user?.role ?? "SOC Analyst"}
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#94A6AF] hover:bg-[#12243A] hover:text-white"
          >
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </aside>
  );
}
