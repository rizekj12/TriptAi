import { Lightbulb } from "lucide-react";
import { Link } from "react-router-dom";
import TripThumb from "./TripThumb";
import { getCountryFlagOnly } from "../../../shared/countryFlags";
import { FEATURED_DESTINATIONS } from "../../data/destinationImages";

// Small round badge for a section heading: a solid white icon in a dark slate circle. Line-only
// icons (like the history clock, which has no shape to fill) pass filled={false}.
// A slim, solid airliner seen from above, tilted to fly up and right (lucide's Plane is an
// outline icon and looks swollen when filled). Takes the same props as a lucide icon.
export function SlimPlane({ size = 24, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="2.5 2.5 19 19" className={className} aria-hidden="true" focusable="false">
      <path
        transform="rotate(45 12 12)"
        fill="currentColor"
        d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"
      />
    </svg>
  );
}

export function HeadingIcon({ icon: Icon, filled = true }) {
  return (
    <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-[#2d625e]" aria-hidden="true">
      <Icon size={17} className="text-white" fill={filled ? "currentColor" : "none"} strokeWidth={filled ? 2 : 2.5} />
    </span>
  );
}

export function TravelStats({ stats }) {
  const items = [
    { value: stats.trips, label: stats.trips === 1 ? "trip" : "trips" },
    { value: stats.countries, label: stats.countries === 1 ? "country" : "countries" },
    { value: stats.days, label: "days away" },
  ];
  return (
    <section className="border-b-2 border-brand-100 py-5">
      <h2 className="text-base font-extrabold">Your travels</h2>
      <div className="mt-4 grid grid-cols-3 divide-x-2 divide-brand-100 text-center">
        {items.map((i) => (
          <div key={i.label} className="px-1">
            <div className="text-4xl font-extrabold leading-none tracking-tight text-brand-700 tabular-nums sm:text-5xl">{i.value}</div>
            <div className="mt-1.5 text-sm font-semibold text-slate-600">{i.label}</div>
          </div>
        ))}
      </div>
      {stats.trips === 0 && <p className="mt-3 text-xs text-slate-600">Fills in as your trips wrap up.</p>}
    </section>
  );
}

// A few destinations with photos, skipping ones already planned; each starts a new trip
export function TripIdeas({ exclude = [] }) {
  const ideas = FEATURED_DESTINATIONS.filter((d) => !exclude.includes(d.name)).slice(0, 3);
  if (!ideas.length) return null;
  return (
    <section className="border-b-2 border-brand-100 py-5">
      <h2 className="flex items-center gap-2 text-base font-extrabold">
        <HeadingIcon icon={Lightbulb} />
        Ideas for your next trip
      </h2>
      <ul className="mt-3">
        {ideas.map((d) => (
          <li key={d.name} className="border-t-2 border-brand-100 py-3">
            <Link to={`/new?destination=${encodeURIComponent(d.name)}`} className="group flex items-center gap-3">
              <TripThumb country={d.name} className="h-14 w-14 flex-none rounded-xl" />
              <span className="min-w-0">
                <span className="block font-bold group-hover:text-orchid-700">{getCountryFlagOnly(d.name)} {d.name}</span>
                <span className="block truncate text-sm text-slate-600">{d.tag}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
