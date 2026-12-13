import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileDown, Loader2 } from "lucide-react";
import CrewBubbles from "../crew/CrewBubbles";
import TripThumb from "./TripThumb";
import { useTripPhoto } from "../../hooks/useTripPhoto";
import { UNSPLASH_URL } from "../../utils/cityImages";
import { formatRange } from "../../utils/calendar";
import { countdown, waitProgress, beforeYouGo } from "../../utils/dashboard";
import { tripName, tripCities, useHomeCountry } from "../../utils/tripName";
import { wavyCirclePath } from "../../utils/wavyCircle";

// The countdown ring: a wavy circle (radius 62 around 72,72), filling clockwise from the top
const WAVY_RING = wavyCirclePath({ r: 62, waves: 12, amp: 2.2, cx: 72, cy: 72 });

// A loose, hand-drawn tick that spills past the edge of its circle
function HandCheck() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 40"
      className="pointer-events-none absolute -left-1 -top-3.5 h-[43px] w-[43px] overflow-visible text-brand-700"
    >
      <path
        d="M6 21.5c2.2 1.1 4.6 3.6 6.4 6.6.5.8 1.3.9 1.8.1C18.6 20.4 25.3 11.6 35.5 4.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// The hero of the dashboard: next trip's photo, days to go, and a "Before you go" checklist
export default function NextTripCard({ entry, onDownloadPdf, downloading, isOwner = true }) {
  const homeCountry = useHomeCountry();
  const { trip, range, status } = entry;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const count = countdown(range, now);
  const progress = count.mode === "during" ? 1 : waitProgress(trip, range);
  const cities = trip.cities || [];
  const photoCities = tripCities(trip);
  const { credit } = useTripPhoto(trip.destination, photoCities, "hero");
  const items = beforeYouGo(entry, { isOwner });

  // The section breaks out of the page's max-width to span the whole screen; the photo runs to the
  // left edge (and the full width on phones), the checklist keeps its own padding
  return (
    <section className="col-span-full ml-[calc(50%-50vw)] grid w-screen border-b-2 border-brand-100 md:grid-cols-[4fr_1fr]">
      <div className="relative min-h-[440px] overflow-hidden bg-slate-200 [container-type:inline-size] md:min-h-[500px]">
        <TripThumb country={trip.destination} cities={photoCities} size="hero" className="absolute inset-0 h-full w-full" />
        {/* Darken the middle (where the countdown sits) and the bottom (where the trip name sits) */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(2,6,23,.62)_0%,rgba(2,6,23,.35)_45%,rgba(2,6,23,.1)_75%)]" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />

        {/* Top-left tag, its left edge lined up with the trip name at the bottom */}
        <span className="absolute left-5 top-5 z-10 rounded-full bg-white px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-700 sm:left-7 sm:top-6">
          {count.mode === "during" ? "On your trip" : "Next trip"}
        </span>

        {/* Credit for a looked-up city photo, as Unsplash asks */}
        {credit?.photographer && (
          <span className="absolute right-3 top-3 z-10 rounded-full bg-slate-950/35 px-2 py-0.5 text-[10.5px] font-semibold text-white/85 backdrop-blur-sm sm:right-4 sm:top-4">
            Photo by{" "}
            <a href={credit.photographerUrl || credit.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:text-white hover:underline">
              {credit.photographer}
            </a>{" "}
            on{" "}
            <a href={UNSPLASH_URL} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:text-white hover:underline">
              Unsplash
            </a>
          </span>
        )}

        <div className="absolute inset-0 flex flex-col items-center justify-center px-5 pb-20 pt-12 text-center text-white [text-shadow:0_2px_12px_rgba(0,0,0,.45)] sm:pb-16">
          {/* Progress ring with the countdown, flanked by hours on the left and minutes and seconds on the right.
              Sizes follow the photo's width (cqw = 1% of it) so the row always fits, up to the desktop sizes. */}
          <div className="flex items-center justify-center gap-[min(48px,4.5cqw)]">
            {count.mode === "before" && (
              <div className="w-[min(115px,14cqw)]">
                <span className="block text-[length:min(72px,9cqw)] font-extrabold leading-none tabular-nums">{String(count.hours).padStart(2, "0")}</span>
                <span className="mt-[min(8px,1cqw)] block text-[length:clamp(10px,2.1cqw,17px)] font-bold uppercase tracking-wider text-white/85"><span className="cd-short">hrs</span><span className="cd-full">hours</span></span>
              </div>
            )}
            <div className="relative h-[min(269px,33cqw)] w-[min(269px,33cqw)] flex-none">
              <svg viewBox="0 0 144 144" className="h-full w-full drop-shadow-[0_4px_18px_rgba(0,0,0,.35)]" aria-hidden="true">
                <path d={WAVY_RING} fill="rgba(2,6,23,.25)" stroke="rgba(255,255,255,.3)" strokeWidth="9" strokeLinejoin="round" />
                <path
                  d={WAVY_RING} pathLength="1" fill="none" stroke="#ff9f16" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"
                  strokeDasharray="1 1" strokeDashoffset={1 - progress}
                  className="transition-[stroke-dashoffset] duration-1000 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                {count.mode === "before" ? (
                  <>
                    <span className="text-[length:min(115px,14cqw)] font-extrabold leading-none tabular-nums">{count.days}</span>
                    <span className="mt-1 text-[length:clamp(10px,2.4cqw,19px)] font-extrabold uppercase tracking-wider text-coral-300">
                      {count.days === 1 ? "day to go" : "days to go"}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-[length:clamp(10px,2.4cqw,19px)] font-extrabold uppercase tracking-wider text-coral-300">Day</span>
                    <span className="text-[length:min(115px,14cqw)] font-extrabold leading-none tabular-nums">{count.day}</span>
                    <span className="text-[length:clamp(10px,2.4cqw,19px)] font-bold text-white/90">of {count.of}</span>
                  </>
                )}
              </div>
            </div>
            {count.mode === "before" && (
              <div className="w-[min(115px,14cqw)]">
                <span className="block text-[length:min(72px,9cqw)] font-extrabold leading-none tabular-nums">{String(count.minutes).padStart(2, "0")}</span>
                <span className="mt-[min(8px,1cqw)] block text-[length:clamp(10px,2.1cqw,17px)] font-bold uppercase tracking-wider text-white/85"><span className="cd-short">min</span><span className="cd-full">minutes</span></span>
              </div>
            )}
            {count.mode === "before" && (
              <div className="w-[min(115px,14cqw)]" aria-hidden="true">
                <span className="block text-[length:min(72px,9cqw)] font-extrabold leading-none tabular-nums text-coral-300">{String(count.seconds).padStart(2, "0")}</span>
                <span className="mt-[min(8px,1cqw)] block text-[length:clamp(10px,2.1cqw,17px)] font-bold uppercase tracking-wider text-white/85"><span className="cd-short">sec</span><span className="cd-full">seconds</span></span>
              </div>
            )}
          </div>

        </div>

        {/* Trip name, cities and dates on one line in the bottom-left corner */}
        <div className="absolute inset-x-5 bottom-5 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-left text-white [text-shadow:0_2px_12px_rgba(0,0,0,.5)] sm:inset-x-7 sm:bottom-6">
          <h1 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            {tripName(trip, homeCountry)}
          </h1>
          {cities.length > 0 && (
            <>
              <span aria-hidden="true" className="text-xl text-coral-300 sm:text-2xl">·</span>
              <span className="text-lg font-bold text-white/95 sm:text-2xl">{cities.join(", ")}</span>
            </>
          )}
          <span aria-hidden="true" className="text-xl text-coral-300 sm:text-2xl">·</span>
          <span className="text-lg font-bold text-white/95 sm:text-2xl">{formatRange(range)}</span>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6 md:border-l-2 md:border-brand-100 md:pl-6 lg:pr-8">
        <div>
          <h2 className="mb-2.5 text-[14.5px] font-bold uppercase tracking-wider text-slate-600">Before you go</h2>
          <ul className="divide-y-2 divide-brand-100">
            {items.map((item) => {
              const content = (
                <>
                  <span
                    className={`relative flex h-[26px] w-[26px] flex-none items-center justify-center rounded-full ${
                      item.done ? "bg-brand-100" : "border border-slate-300 bg-white"
                    }`}
                  >
                    {item.done && <HandCheck />}
                    {item.key === "pdf" && downloading && <Loader2 size={16} className="animate-spin text-slate-500" />}
                  </span>
                  <span className={item.done ? "text-slate-900" : "text-slate-600"}>{item.label}</span>
                </>
              );
              const rowClass = "flex w-full items-center gap-3 px-1 py-2.5 text-left text-[18px] transition hover:bg-slate-50";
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
          <Link to={`/trip/${trip.id}`} className="rounded-xl bg-[#ffb776] px-4 py-3 text-sm font-bold text-brand-800 transition hover:bg-[#ffa85c]">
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
