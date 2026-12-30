import { Chip } from "@mui/material";
import FiberManualRecordIcon from "@mui/icons-material/FiberManualRecord";

export default function StatusIndicator({ label, state }: { label: string; state: "active" | "degraded" | "offline" }) {
  const color = state === "active" ? "success" : state === "degraded" ? "warning" : "error";
  return (
    <Chip
      size="small"
      variant="outlined"
      color={color}
      icon={<FiberManualRecordIcon sx={{ fontSize: "9px !important" }} />}
      label={label}
      sx={{ fontSize: 11.5, height: 24 }}
    />
  );
}
