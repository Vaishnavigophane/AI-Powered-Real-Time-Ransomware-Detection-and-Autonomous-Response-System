import { Search } from "lucide-react";
import StatusIndicator from "./StatusIndicator";
import NotificationsPanel from "./NotificationsPanel";
import Input from "./Input";

export default function Header({ title, description }: { title: string; description?: string }) {
  return (
    <header className="flex items-center justify-between border-b border-base-600 bg-base-900 px-6 py-4">
      <div>
        <h1 className="text-lg font-semibold text-ink-100">{title}</h1>
        {description && <p className="mt-0.5 text-[13px] text-ink-500">{description}</p>}
      </div>

      <div className="flex items-center gap-5">
        <div className="hidden items-center gap-4 rounded-md border border-base-600 bg-base-800 px-3 py-1.5 lg:flex">
          <StatusIndicator label="Monitoring" state="active" />
          <StatusIndicator label="AI detection" state="active" />
          <StatusIndicator label="Firewall" state="active" />
          <StatusIndicator label="Response engine" state="active" />
        </div>

        <div className="relative hidden w-56 md:block">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-700" />
          <Input placeholder="Search incidents, hosts…" className="pl-8" />
        </div>

        <NotificationsPanel />
      </div>
    </header>
  );
}
