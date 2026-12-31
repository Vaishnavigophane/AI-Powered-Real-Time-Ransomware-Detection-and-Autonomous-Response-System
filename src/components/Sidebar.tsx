import { NavLink, useNavigate } from "react-router-dom";
import {
  Avatar,
  Box,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
} from "@mui/material";
import DashboardIcon from "@mui/icons-material/DashboardOutlined";
import MonitorHeartIcon from "@mui/icons-material/MonitorHeartOutlined";
import MemoryIcon from "@mui/icons-material/MemoryOutlined";
import LanIcon from "@mui/icons-material/LanOutlined";
import SecurityIcon from "@mui/icons-material/SecurityOutlined";
import WarningAmberIcon from "@mui/icons-material/WarningAmberOutlined";
import LocalFireDepartmentIcon from "@mui/icons-material/LocalFireDepartmentOutlined";
import SmartToyIcon from "@mui/icons-material/SmartToyOutlined";
import AnalyticsIcon from "@mui/icons-material/AnalyticsOutlined";
import ForumIcon from "@mui/icons-material/ForumOutlined";
import AssessmentIcon from "@mui/icons-material/AssessmentOutlined";
import SettingsIcon from "@mui/icons-material/SettingsOutlined";
import ShieldIcon from "@mui/icons-material/Shield";
import ScienceIcon from "@mui/icons-material/ScienceOutlined";
import DnsIcon from "@mui/icons-material/DnsOutlined";
import LogoutIcon from "@mui/icons-material/Logout";
import { useAuth } from "../auth/AuthContext";

const DRAWER_WIDTH = 248;

const navItems = [
  { to: "/", label: "Dashboard", icon: <DashboardIcon fontSize="small" /> },
  { to: "/monitoring", label: "Live monitoring", icon: <MonitorHeartIcon fontSize="small" /> },
  { to: "/sandbox", label: "Sandbox & file activity", icon: <ScienceIcon fontSize="small" /> },
  { to: "/processes", label: "Process monitoring", icon: <MemoryIcon fontSize="small" /> },
  { to: "/network", label: "Network activity", icon: <LanIcon fontSize="small" /> },
  { to: "/detection", label: "Threat alerts", icon: <WarningAmberIcon fontSize="small" />, roles: ["Admin", "Security Analyst"] as const },
  { to: "/incidents", label: "Incidents", icon: <SecurityIcon fontSize="small" /> },
  { to: "/firewall", label: "Intelligent firewall", icon: <LocalFireDepartmentIcon fontSize="small" /> },
  { to: "/response", label: "Autonomous response", icon: <SmartToyIcon fontSize="small" /> },
  { to: "/explainability", label: "SHAP explainability", icon: <AnalyticsIcon fontSize="small" /> },
  { to: "/unnati", label: "Unnati server", icon: <DnsIcon fontSize="small" /> },
  { to: "/assistant", label: "AI assistant (RAG)", icon: <ForumIcon fontSize="small" />, roles: ["Admin", "Security Analyst"] as const },
  { to: "/reports", label: "Security reports", icon: <AssessmentIcon fontSize="small" />, roles: ["Admin", "Security Analyst"] as const },
  { to: "/settings", label: "Settings", icon: <SettingsIcon fontSize="small" /> },
];

export default function Sidebar({ open = false, onClose }: { open?: boolean; onClose?: () => void }) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const initials =
    user?.displayName
      .split(" ")
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() ?? "U";

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  const drawerContent = (
    <Box
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        bgcolor: "#0A1628",
        color: "#FFFFFF",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 2.5, py: 2.5 }}>
        <Box
          sx={{
            width: 34,
            height: 34,
            borderRadius: 1.5,
            bgcolor: "primary.main",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ShieldIcon sx={{ fontSize: 19, color: "#FFFFFF" }} />
        </Box>
        <Box>
          <Typography variant="subtitle2" sx={{ color: "#FFFFFF", lineHeight: 1.2 }}>
            Sentra AI
          </Typography>
          <Typography variant="caption" sx={{ color: "#94A6AF", fontSize: 11 }}>
            Ransomware Defense
          </Typography>
        </Box>
      </Box>

      <List sx={{ flex: 1, px: 1.5, py: 0, overflowY: "auto" }}>
        {navItems
          .filter((item) => !item.roles || (user && item.roles.some((role) => role === user.role)))
          .map((item) => (
            <ListItemButton
              key={item.to}
              component={NavLink}
              to={item.to}
              end={item.to === "/"}
              onClick={() => onClose?.()}
              sx={{
                borderRadius: 1.5,
                mb: 0.4,
                py: 0.85,
                px: 1.5,
                color: "#AEB9CC",
                "&:hover": { bgcolor: "#12243A", color: "#FFFFFF" },
                "&.active": {
                  bgcolor: "#0D9488",
                  color: "#FFFFFF",
                  "& .MuiListItemIcon-root": { color: "#FFFFFF" },
                },
              }}
            >
              <ListItemIcon sx={{ minWidth: 32, color: "inherit" }}>{item.icon}</ListItemIcon>
              <ListItemText
                primary={item.label}
                slotProps={{ primary: { sx: { fontSize: 13, fontWeight: 500 }, noWrap: true } }}
              />
            </ListItemButton>
          ))}
      </List>

      <Divider sx={{ borderColor: "#16263B" }} />
      <Box sx={{ p: 1.5, display: "flex", alignItems: "center", gap: 1.25 }}>
        <Avatar sx={{ width: 32, height: 32, bgcolor: "#18304A", fontSize: 12, fontWeight: 600 }}>
          {initials}
        </Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" noWrap sx={{ color: "#FFFFFF", fontWeight: 500, fontSize: 13 }}>
            {user?.displayName ?? "Account"}
          </Typography>
          <Typography variant="caption" noWrap sx={{ color: "#94A6AF", fontSize: 11 }}>
            {user?.role ?? "User"}
          </Typography>
        </Box>
        <IconButton size="small" onClick={handleLogout} title="Sign out" sx={{ color: "#94A6AF", "&:hover": { color: "#FFFFFF", bgcolor: "#12243A" } }}>
          <LogoutIcon fontSize="small" />
        </IconButton>
      </Box>
    </Box>
  );

  return (
    <>
      <Box
        component="nav"
        sx={{
          width: { lg: DRAWER_WIDTH },
          flexShrink: { lg: 0 },
          display: { xs: "none", lg: "block" },
        }}
      >
        <Drawer
          variant="permanent"
          open
          sx={{
            "& .MuiDrawer-paper": {
              width: DRAWER_WIDTH,
              boxSizing: "border-box",
              borderRight: "1px solid #16263B",
            },
          }}
        >
          {drawerContent}
        </Drawer>
      </Box>
      <Drawer
        variant="temporary"
        open={open}
        onClose={onClose}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: "block", lg: "none" },
          "& .MuiDrawer-paper": { width: DRAWER_WIDTH, boxSizing: "border-box" },
        }}
      >
        {drawerContent}
      </Drawer>
    </>
  );
}
