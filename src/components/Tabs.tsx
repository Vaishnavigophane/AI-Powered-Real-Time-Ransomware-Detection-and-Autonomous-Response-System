interface Props {
  tabs: string[];
  active: string;
  onChange: (tab: string) => void;
}

export default function Tabs({ tabs, active, onChange }: Props) {
  return (
    <div className="flex gap-1 border-b border-base-600">
      {tabs.map((t) => (
        <button
          key={t}
          onClick={() => onChange(t)}
          className={`relative px-3 py-2.5 text-sm font-medium transition-colors ${
            active === t ? "text-ink-100" : "text-ink-500 hover:text-ink-300"
          }`}
        >
          {t}
          {active === t && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-accent" />}
        </button>
      ))}
    </div>
  );
}
