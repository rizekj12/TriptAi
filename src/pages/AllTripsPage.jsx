import React, { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Search, X, LayoutGrid, Plane, FilePen, History, Users } from "lucide-react";
import AppHeader from "../components/AppHeader";
import BottomTabBar from "../components/BottomTabBar";
import TripThumb from "../components/dashboard/TripThumb";
import TripCardMenu from "../components/dashboard/TripCardMenu";
import PdfErrorToast from "../components/dashboard/PdfErrorToast";
import { useTrips } from "../hooks/useTrips";
import { useTripList } from "../hooks/useTripList";
import { tripName, tripCities, joinCities, useHomeCountry } from "../utils/tripName";
import { BADGE_TONES } from "../utils/dashboard";
import {
  FILTERS,
  SORTS,
  EMPTY_MESSAGES,
  defaultSort,
  isFilter,
  isSort,
  tripEntries,
  filterCounts,
  listTrips,
  listBadge,
  tripDates,
} from "../utils/allTrips";

const EMPTY_ICONS = { all: LayoutGrid, upcoming: Plane, drafts: FilePen, past: History, shared: Users };

const newItineraryClassName =
  "inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-brand-700";

// Every trip the user has, in one place (/trips): tabs for All · Upcoming · Drafts · Past ·
// Shared with me, a sort and a search. ?filter=past opens a tab (the dashboard's "View all"
// links); ?sort= picks the order. Laid out like the dashboard: sky header, flat sections split
// by teal dividers. Phones get one trip per row; wider screens a grid of photo cards.
export default function AllTripsPage() {
  const homeCountry = useHomeCountry();
  const { data: trips = [], isLoading: loading } = useTrips();
  const { user, isShared, menuProps, openProps, pdf } = useTripList();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");

  const filter = isFilter(params.get("filter")) ? params.get("filter") : "all";
  const sort = isSort(params.get("sort")) ? params.get("sort") : defaultSort(filter);

  // Changing tab keeps a sort the user picked, otherwise uses the tab's own default
  const setParam = (key, value, fallback) => {
    const next = new URLSearchParams(params);
    if (value === fallback) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const entries = useMemo(() => tripEntries(trips, user?.id), [trips, user?.id]);
  const counts = useMemo(() => filterCounts(entries), [entries]);
  const shown = useMemo(
    () => listTrips(entries, { filter, sort, query, homeCountry }),
    [entries, filter, sort, query, homeCountry]
  );

  const empty = EMPTY_MESSAGES[filter];
  const EmptyIcon = EMPTY_ICONS[filter];

  return (
    <div className="min-h-screen overflow-x-clip bg-white pb-24 text-ink-800 sm:pb-10">
      <AppHeader sticky quizStyle />

      <div className="px-4 py-7 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-brand-100 pb-5">
          <div>
            <h1 className="text-2xl font-extrabold">All trips</h1>
            <p className="text-slate-600">Every trip you've planned, drafted or joined.</p>
          </div>
          <Link to="/new" className={newItineraryClassName}>
            <Plus size={16} />
            New itinerary
          </Link>
        </div>

        {/* Tabs, search and sort */}
        <div className="flex flex-col gap-3 border-b-2 border-brand-100 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div role="group" aria-label="Show" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0 lg:pb-0">
            {FILTERS.map(({ key, label }) => {
              const active = key === filter;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setParam("filter", key, "all")}
                  className={`inline-flex flex-none items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-3.5 py-1.5 text-sm font-bold transition ${
                    active
                      ? "border-[#2d625e] bg-[#2d625e] text-white"
                      : "border-brand-100 bg-white text-slate-700 hover:border-brand-300 hover:text-brand-800"
                  }`}
                >
                  {label}
                  <span className={`text-xs ${active ? "text-white/80" : "text-slate-500"}`}>{loading ? "" : counts[key]}</span>
                </button>
              );
            })}
          </div>

          <div className="flex gap-2">
            <label className="relative min-w-0 flex-1 lg:w-72 lg:flex-none">
              <span className="sr-only">Search trips</span>
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search trips"
                title="Search by trip name, city or country"
                className="w-full rounded-xl border-2 border-brand-100 bg-white py-2 pl-9 pr-3 text-base outline-none transition placeholder:text-slate-400 focus:border-brand-400 sm:text-sm"
              />
            </label>
            <label className="flex-none">
              <span className="sr-only">Sort by</span>
              <select
                value={sort}
                onChange={(e) => setParam("sort", e.target.value, defaultSort(filter))}
                className="h-full rounded-xl border-2 border-brand-100 bg-white px-2 py-2 text-base font-semibold text-slate-700 outline-none transition focus:border-brand-400 sm:max-w-none sm:text-sm"
              >
                {SORTS.map(({ key, label }) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {loading ? (
          <ul className="grid grid-cols-1 gap-x-5 sm:grid-cols-2 sm:gap-y-6 sm:pt-5 lg:grid-cols-3 xl:grid-cols-4" aria-label="Loading trips">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="flex items-center gap-4 border-b-2 border-brand-100 py-3 sm:block sm:border-0 sm:py-0">
                <div className="h-16 w-24 flex-none animate-pulse rounded-xl bg-slate-100 sm:aspect-[16/10] sm:h-auto sm:w-full" />
                <div className="h-4 flex-1 animate-pulse rounded bg-slate-100 sm:mt-3 sm:w-2/3" />
              </li>
            ))}
          </ul>
        ) : shown.length ? (
          <ul className="grid grid-cols-1 gap-x-5 sm:grid-cols-2 sm:gap-y-6 sm:pt-5 lg:grid-cols-3 xl:grid-cols-4">
            {shown.map((entry) => {
              const { trip, range, status, isPast } = entry;
              const badge = listBadge(entry);
              const cities = tripCities(trip);
              const name = tripName(trip, homeCountry) || "Untitled trip";
              return (
                <li
                  key={trip.id}
                  {...openProps(entry)}
                  className="group flex cursor-pointer items-center gap-4 border-b-2 border-brand-100 px-1 py-3 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600 sm:flex-col sm:items-stretch sm:gap-3 sm:rounded-2xl sm:border-0 sm:p-0 sm:hover:bg-transparent"
                >
                  <div className="relative flex-none overflow-hidden rounded-xl">
                    <TripThumb
                      country={trip.destination}
                      cities={cities}
                      alt={name}
                      muted={isPast}
                      className={`h-16 w-24 transition sm:aspect-[16/10] sm:h-auto sm:w-full sm:group-hover:scale-[1.03] ${status === "draft" ? "opacity-70" : ""}`}
                    />
                    <span className={`absolute left-2 top-2 hidden whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold shadow-sm sm:inline ${BADGE_TONES[badge.tone]}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 font-extrabold">
                        <span className="truncate">{name}</span>
                        {isShared(trip) && (
                          <span className="flex-none rounded-full bg-azure-100 px-2 py-0.5 text-[11px] font-bold text-azure-800">Shared</span>
                        )}
                      </p>
                      {cities.length > 0 && <p className="truncate text-sm text-slate-600">{joinCities(cities)}</p>}
                      <p className="truncate text-sm text-slate-600">{tripDates(range)}</p>
                      <span className={`mt-1 inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold sm:hidden ${BADGE_TONES[badge.tone]}`}>
                        {badge.label}
                      </span>
                    </div>
                    <TripCardMenu {...menuProps(entry)} />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : query.trim() ? (
          <div className="py-12 text-center">
            <Search className="mx-auto text-slate-300" size={32} aria-hidden="true" />
            <p className="mt-3 font-extrabold text-slate-800">No trips match “{query.trim()}”</p>
            <p className="text-sm text-slate-600">Try a different trip name, city or country.</p>
            <button type="button" onClick={() => setQuery("")} className="mt-4 inline-flex items-center gap-1.5 rounded-xl border-2 border-brand-100 px-4 py-2 text-sm font-bold text-slate-700 transition hover:border-brand-300">
              <X size={15} />
              Clear search
            </button>
          </div>
        ) : (
          <div className="py-12 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#2d625e]" aria-hidden="true">
              <EmptyIcon size={26} className="text-white" />
            </span>
            <p className="mt-3 font-extrabold text-slate-800">{empty.title}</p>
            <p className="text-sm text-slate-600">{empty.body}</p>
            <Link to="/new" className={`mt-4 ${newItineraryClassName}`}>
              <Plus size={16} />
              New itinerary
            </Link>
          </div>
        )}
      </div>

      <BottomTabBar />
      <PdfErrorToast pdf={pdf} />
    </div>
  );
}
