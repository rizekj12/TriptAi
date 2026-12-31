import React, { useState } from "react";
import { MoreVertical, Loader2 } from "lucide-react";
import { useClickOutside } from "../../hooks/useClickOutside";

// ⋮ menu; `actions` is a list of { label, icon, onClick, danger? }. `busy` swaps the dots
// for a spinner (e.g. while a PDF is being prepared). `onPhoto` styles it for use over an image.
export default function TripCardMenu({ actions, disabled, busy, onPhoto = false }) {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));

  return (
    <div ref={ref} className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        onClick={() => setOpen((o) => !o)}
        disabled={disabled || busy}
        aria-label={busy ? "Preparing PDF" : "Trip options"}
        className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
          onPhoto ? "bg-black/35 text-white hover:bg-black/55" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        }`}
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <MoreVertical size={16} />}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-1 w-44 glass-strong rounded-xl py-1 text-sm shadow-xl">
          {actions.map(({ label, icon: Icon, onClick, danger }) => (
            <button
              key={label}
              onClick={() => { setOpen(false); onClick(); }}
              className={`flex w-full items-center gap-2 px-4 py-2 text-gray-700 transition ${danger ? "hover:bg-red-50 hover:text-red-600" : "hover:bg-brand-50 hover:text-brand-700"}`}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
