import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import Logo from "../Logo";
import CrewBubbles from "../crew/CrewBubbles";
import { formatRange } from "../../utils/calendar";
import { getCountryFlagOnly } from "../../../shared/countryFlags";
import { placeName, useHomeCountry } from "../../utils/tripName";

// Trip overview: back link, travelers and actions, the trip's name, and dates.
export default function TripHeader({ tripId, formData, days, viewer, crew, pdf }) {
  const country = formData.country || "Your trip";
  const cities = (formData.cities || []).map((c) => c.name).filter(Boolean);
  // Its cities when the trip is in the viewer's own country ("3 days in New York")
  const name = placeName({ country: formData.country, cities }, useHomeCountry()) || country;
  const range = days[0]?.iso ? { start: days[0].iso, end: days[days.length - 1].iso } : null;

  return (
    <header
      className="sticky top-0 z-40 border-b border-slate-200 bg-brand-200 bg-cover bg-center text-slate-900"
      style={{
        backgroundImage:
          "linear-gradient(rgba(205, 234, 232, 0.58), rgba(205, 234, 232, 0.58)), url('/destinations/spain.jpg')",
      }}
    >
      <div className="w-full px-4 py-2 sm:px-6 md:px-8">
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 sm:gap-3">
          {viewer === "guest" ? (
            <Link to="/" className="flex items-center" aria-label="TriptAi home">
              <Logo className="h-9" alt="" />
            </Link>
          ) : (
            <Link
              to="/"
              className="-ml-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft size={18} />
              Dashboard
            </Link>
          )}

          <div className="min-w-0 text-center">
            {cities.length > 0 && (
              <p className="truncate text-[9px] font-bold uppercase tracking-[0.1em] text-brand-700 sm:text-xs sm:tracking-[0.14em]">
                {getCountryFlagOnly(country)} {country} · {cities.join(" & ")}
              </p>
            )}
            <h1 className="mt-0.5 truncate text-[17px] font-extrabold leading-tight tracking-tight text-brand-800 sm:text-2xl md:text-3xl lg:text-4xl">
              {days.length} days in {name}
            </h1>
            {range && (
              <p className="mt-0.5 truncate text-[10px] text-slate-600 sm:text-sm">
                {formatRange(range)} · {days.length} day{days.length === 1 ? "" : "s"}
                {cities.length > 1 && ` · ${cities.length} cities`}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <CrewBubbles tripId={tripId} destination={name} crew={crew} tone="light" />
            {viewer === "guest" ? (
              <Link to="/" className="rounded-xl bg-brand-600 px-3 py-2 text-sm font-bold text-white hover:bg-brand-700">
                Create a free account
              </Link>
            ) : (
              <button
                onClick={pdf.download}
                disabled={pdf.busy}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-bold text-slate-800 transition hover:border-orchid-300 disabled:opacity-60"
                title="Save this itinerary as a PDF for offline use"
                aria-label="Download PDF"
              >
                {pdf.busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                <span className="hidden sm:inline">{pdf.busy ? "Preparing…" : "PDF"}</span>
              </button>
            )}
          </div>
        </div>
        {pdf.error && <p className="mt-2 rounded-lg bg-red-500/90 px-3 py-1.5 text-sm text-white">{pdf.error}</p>}
      </div>
    </header>
  );
}

// One row on phones that scrolls sideways (wrapping took two rows of a small screen), with
// the open tab scrolled into view; wraps on wider screens.
export function TripSectionTabs({ sections, section, onSection }) {
  const active = useRef(null);
  useEffect(() => {
    active.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [section]);
  return (
    <nav
      aria-label="Trip sections"
      className="flex gap-1 overflow-x-auto border-b border-slate-300 [scrollbar-width:none] md:flex-wrap md:overflow-visible [&::-webkit-scrollbar]:hidden"
    >
      {sections.map((s) => (
        <button
          key={s.id}
          ref={section === s.id ? active : undefined}
          onClick={() => onSection(s.id)}
          aria-current={section === s.id ? "page" : undefined}
          className={`min-h-[44px] flex-none whitespace-nowrap border-b-[3px] px-3 text-[15px] font-bold transition sm:px-4 xl:px-3 2xl:px-4 ${
            section === s.id ? "border-coral-500 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          {s.label}
        </button>
      ))}
    </nav>
  );
}
