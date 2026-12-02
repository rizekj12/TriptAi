import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, FileDown, Loader2 } from "lucide-react";
import CrewBubbles from "../crew/CrewBubbles";
import { getCountryFlagOnly } from "../../utils/countryFlags";
import { formatRange } from "../../utils/calendar";
import { countdown, waitProgress, beforeYouGo } from "../../utils/dashboard";
import { tripName, useHomeCountry } from "../../utils/tripName";

const RING = 2 * Math.PI * 62;

// The hero of the dashboard: next trip's photo, days to go, and a "Before you go" checklist
export default function NextTripCard({ entry, onDownloadPdf, downloading, isOwner = true }) {
  const homeCountry = useHomeCountry();
  const { trip, range, status } = entry;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const count = countdown(range, now);
  const progress = count.mode === "during" ? 1 : waitProgress(trip, range);
  const cities = trip.cities || [];
  const items = beforeYouGo(entry, { isOwner });

  return (
    <section className="col-span-full grid border-b border-slate-200 md:grid-cols-[4fr_1fr]">
      <div className="relative min-h-[340px] bg-slate-200 md:min-h-[400px] md:border-r md:border-slate-200">
        <img src="/destinations/spain.jpg" alt="Barcelona, Spain" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/5" />
        <span className="absolute left-3.5 top-3.5 rounded-full bg-white px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-700">
          {count.mode === "during" ? "On your trip" : "Next trip"}
        </span>
        <div className="absolute inset-x-5 bottom-5 sm:inset-x-6 sm:bottom-6">
          {/* Progress ring with the countdown */}
          <div className="flex items-center gap-4">
            <div className="relative h-36 w-36 flex-none">
              <svg width="144" height="144" viewBox="0 0 144 144" aria-hidden="true">
              <circle cx="72" cy="72" r="62" fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="10" />
              <circle
                cx="72" cy="72" r="62" fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round"
                strokeDasharray={RING} strokeDashoffset={RING * (1 - progress)} transform="rotate(-90 72 72)"
              />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              {count.mode === "before" ? (
                <>
                  <span className="text-5xl font-extrabold leading-none text-white">{count.days}</span>
                  <span className="mt-1 text-xs font-bold text-white/90">{count.days === 1 ? "day" : "days"}</span>
                </>
              ) : (
                <>
                  <span className="text-xs font-bold text-white/90">Day</span>
                  <span className="text-4xl font-extrabold leading-none text-white">{count.day}</span>
                  <span className="text-xs font-bold text-white/90">of {count.of}</span>
                </>
              )}
              </div>
            </div>
            {count.mode === "before" && (
              <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 text-center text-white">
              <div>
                <span className="block text-3xl font-extrabold leading-none tabular-nums sm:text-4xl">{String(count.hours).padStart(2, "0")}</span>
                <span className="mt-1 block text-xs font-bold text-white/90">hours</span>
              </div>
              <div>
                <span className="block text-3xl font-extrabold leading-none tabular-nums sm:text-4xl">{String(count.minutes).padStart(2, "0")}</span>
                <span className="mt-1 block text-xs font-bold text-white/90">minutes</span>
              </div>
              </div>
            )}
          </div>
          <div className="mt-3 min-w-0">
            <h1 className="text-xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl">
              {getCountryFlagOnly(trip.destination)} {tripName(trip, homeCountry)}
            </h1>
            {cities.length > 0 && <p className="mt-1 truncate font-medium text-white/90">{cities.join(" · ")}</p>}
            <p className="mt-0.5 text-sm font-semibold text-white/90">{formatRange(range)}</p>
          </div>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-5 px-5 py-5 sm:px-6 sm:py-6 md:px-6">
        <div>
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">Before you go</h2>
          <ul className="divide-y divide-slate-200">
            {items.map((item) => {
              const content = (
                <>
                  <span
                    className={`flex h-[22px] w-[22px] flex-none items-center justify-center rounded-full ${
                      item.done ? "bg-brand-100 text-brand-700" : "border border-slate-300 bg-white"
                    }`}
                  >
                    {item.done && <Check size={13} strokeWidth={3} />}
                    {item.key === "pdf" && downloading && <Loader2 size={13} className="animate-spin text-slate-500" />}
                  </span>
                  <span className={item.done ? "text-slate-900" : "text-slate-600"}>{item.label}</span>
                </>
              );
              const rowClass = "flex w-full items-center gap-2.5 px-1 py-2 text-left text-[15px] transition hover:bg-slate-50";
              return (
                <li key={item.key}>
                  {item.action === "pdf" ? (
                    <button onClick={onDownloadPdf} disabled={downloading} className={rowClass}>{content}</button>
                  ) : item.to ? (
                    <Link to={item.to} className={rowClass}>{content}</Link>
                  ) : (
                    <span className={rowClass}>{content}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-2.5">
          <Link to={`/trip/${trip.id}`} className="rounded-xl bg-orchid-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-orchid-700">
            Open itinerary
          </Link>
          {status === "ready" && (
            <button
              onClick={onDownloadPdf}
              disabled={downloading}
              aria-label={downloading ? "Preparing PDF" : "Download PDF"}
              title={downloading ? "Preparing PDF…" : "Download PDF"}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-900 transition hover:bg-slate-200 disabled:opacity-60"
            >
              {downloading ? <Loader2 size={18} className="animate-spin" /> : <FileDown size={18} />}
            </button>
          )}
          <div className="ml-auto">
            <CrewBubbles tripId={trip.id} destination={tripName(trip, homeCountry)} tone="light" />
          </div>
        </div>
      </div>
    </section>
  );
}
