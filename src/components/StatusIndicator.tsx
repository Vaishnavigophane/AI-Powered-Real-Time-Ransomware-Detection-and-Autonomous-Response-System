interface Props {
  label: string;
  state: "active" | "degraded" | "offline";
}

const dot = { active: "bg-safe", degraded: "bg-warn", offline: "bg-danger" };
const pulse = { active: "animate-pulse", degraded: "", offline: "" };

export default function StatusIndicator({ label, state }: Props) {
  return (
    <div className="flex items-center gap-2 text-xs text-ink-400">
      <span className={`relative flex h-2 w-2`}>
        <span className={`absolute inline-flex h-full w-full rounded-full ${dot[state]} opacity-75 ${pulse[state]}`} />
        <span className={`relative inline-flex h-2 w-2 rounded-full ${dot[state]}`} />
      </span>
      <span className="text-ink-400">{label}</span>
    </div>
  );
}
