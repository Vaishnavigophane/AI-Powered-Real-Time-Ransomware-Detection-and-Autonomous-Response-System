import type { ReactNode } from "react";
import { X } from "lucide-react";

export default function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
      <div className="w-full max-w-lg rounded-lg border border-base-600 bg-base-850 shadow-modal">
        <div className="flex items-center justify-between border-b border-base-600 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-ink-100">{title}</h2>
          <button onClick={onClose} className="text-ink-500 hover:text-ink-200">
            <X size={18} />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
