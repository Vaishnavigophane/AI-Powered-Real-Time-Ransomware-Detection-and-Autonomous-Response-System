import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppBar, Box, Chip, IconButton, InputAdornment, Stack, TextField, Toolbar, Typography } from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import SearchIcon from "@mui/icons-material/Search";
import NotificationsPanel from "./NotificationsPanel";
import { getSystemHealth } from "../services/health";
import type { SystemHealth } from "../services/health";

export default function Header({
  title,
  description,
  onMenuClick,
}: {
  title: string;
  description?: string;
  onMenuClick?: () => void;
}) {
  const navigate = useNavigate();
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let cancelled = false;
    function refresh() {
      getSystemHealth()
        .then((next) => { if (!cancelled) setHealth(next); })
        .catch(() => { if (!cancelled) setHealth(null); });
    }
    refresh();
    const timer = window.setInterval(refresh, 15000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = search.trim();
    navigate(q ? `/incidents?q=${encodeURIComponent(q)}` : "/incidents");
  }

  return (
    <AppBar
      position="sticky"
      elevation={0}
      color="inherit"
      sx={{ bgcolor: "background.paper", borderBottom: "1px solid", borderColor: "divider" }}
    >
      <Toolbar sx={{ gap: 2, minHeight: { xs: 62, sm: 68 } }}>
        <IconButton onClick={onMenuClick} edge="start" aria-label="Open navigation" sx={{ display: { lg: "none" } }}>
          <MenuIcon />
        </IconButton>

        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h6" noWrap sx={{ color: "text.primary", lineHeight: 1.25 }}>
            {title}
          </Typography>
          {description && (
            <Typography variant="caption" noWrap sx={{ color: "text.secondary", display: "block" }}>
              {description}
            </Typography>
          )}
        </Box>

        <Stack direction="row" spacing={1} sx={{ display: { xs: "none", xl: "flex" } }}>
          <Chip
            size="small"
            label={health?.mongodb === "connected" ? "MongoDB" : "DB offline"}
            color={health?.mongodb === "connected" ? "success" : "warning"}
            variant="outlined"
          />
          <Chip
            size="small"
            label={health?.mlranModelReady && health?.pytorchModelReady ? "Sklearn + PyTorch" : health?.mlranModelReady ? "Sklearn AI" : "AI pending"}
            color={health?.mlranModelReady ? "primary" : "warning"}
            variant="outlined"
          />
          <Chip
            size="small"
            label={health?.faissReady && health?.langchainReady ? "FAISS RAG" : "RAG offline"}
            color={health?.faissReady ? "info" : "default"}
            variant="outlined"
          />
        </Stack>

        <Box component="form" onSubmit={handleSearch} sx={{ display: { xs: "none", md: "block" }, width: 220 }}>
          <TextField
            size="small"
            fullWidth
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search incidents, hosts…"
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" sx={{ color: "text.secondary" }} />
                  </InputAdornment>
                ),
              },
            }}
          />
        </Box>

        <NotificationsPanel />
      </Toolbar>
    </AppBar>
  );
}
