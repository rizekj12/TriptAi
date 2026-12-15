import React, { useState } from "react";
import { List, RefreshCw } from "lucide-react";
import { ALL_STOPS, distanceOptions } from "../../utils/foodMap";

const select =
  "min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-[16px] font-semibold text-slate-800 focus:border-orchid-500 focus:outline-none focus:ring-2 focus:ring-orchid-200 sm:text-sm";

// The Food map's filters: which stop, how far, then "Update map" to apply them to the map and
// the list; plus showing or hiding the list. `stops`: [{ key, n, title }] of the day.
// `value` / `onApply({ stop, maxKm })`: the applied filter. Remount (key) per day to reset.
export default function FoodMapControls({ stops, value, onApply, showList, onToggleList }) {
  const [stop, setStop] = useState(value.stop);
  const [maxKm, setMaxKm] = useState(value.maxKm);
  const options = distanceOptions();
  const changed = stop !== value.stop || maxKm !== value.maxKm;

  return (
    <form
      aria-label="Food map filters"
      className="mb-4 rounded-2xl bg-white/80 p-3 ring-1 ring-slate-200"
      onSubmit={(e) => {
        e.preventDefault();
        onApply({ stop, maxKm });
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        <label className="min-w-0">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500">Stops</span>
          <select className={select} value={stop} onChange={(e) => setStop(e.target.value)}>
            <option value={ALL_STOPS}>All stops</option>
            {stops.map((s) => (
              <option key={s.key} value={s.key}>
                Stop {s.n}: {s.title}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500">Distance</span>
          <select
            className={select}
            value={maxKm == null ? "" : String(maxKm)}
            onChange={(e) => setMaxKm(e.target.value === "" ? null : Number(e.target.value))}
          >
            <option value="">Any distance</option>
            {options.map((o) => (
              <option key={o.km} value={String(o.km)}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mt-2 flex gap-2">
        <button
          type="submit"
          disabled={!changed}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-orchid-700 px-4 text-sm font-bold text-white transition hover:bg-orchid-800 disabled:opacity-40"
        >
          <RefreshCw size={16} aria-hidden="true" /> Update map
        </button>
        <button
          type="button"
          onClick={onToggleList}
          aria-pressed={!showList}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-orchid-800 ring-1 ring-orchid-200 transition hover:bg-orchid-50"
        >
          <List size={16} aria-hidden="true" /> {showList ? "Hide list" : "Show list"}
        </button>
      </div>
    </form>
  );
}
