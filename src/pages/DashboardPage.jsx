import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { Plus, Compass, History, ChevronRight } from "lucide-react";
import { useTrips } from "../hooks/useTrips";
import { useTripList } from "../hooks/useTripList";
import { tripName, tripCities, useHomeCountry } from "../utils/tripName";
import AppHeader from "../components/AppHeader";
import BottomTabBar from "../components/BottomTabBar";
import TripThumb from "../components/dashboard/TripThumb";
import TripCardMenu from "../components/dashboard/TripCardMenu";
import PdfErrorToast from "../components/dashboard/PdfErrorToast";
import NextTripCard from "../components/dashboard/NextTripCard";
import FirstTripHero from "../components/dashboard/FirstTripHero";
import { TravelStats, TripIdeas, HeadingIcon, SlimPlane } from "../components/dashboard/Sidebar";
import { formatRange } from "../utils/calendar";
import { describeTrips, tripBadge, travelStats, firstName, BADGE_TONES } from "../utils/dashboard";

// "View all ›" link from a dashboard section to the All Trips page
function ViewAll({ to, label }) {
  return (
    <Link to={to} aria-label={label} className="inline-flex items-center gap-0.5 rounded-lg px-1 py-1 text-sm font-bold text-brand-700 transition hover:text-brand-800 hover:underline">
      View all
      <ChevronRight size={16} aria-hidden="true" />
    </Link>
  );
}

export default function DashboardPage() {
  const homeCountry = useHomeCountry();
  const { data: trips = [], isLoading: loading } = useTrips();
  const { user, isShared, menuProps, openProps, pdf, pdfTripId } = useTripList();

  const { upcoming, past, next } = useMemo(() => describeTrips(trips), [trips]);
  const stats = useMemo(() => travelStats(past), [past]);
  const name = firstName(user);

  return (
    <div className="min-h-screen overflow-x-clip bg-white pb-24 text-ink-800 sm:pb-0">
      <AppHeader sticky quizStyle />

      {loading ? (
        <div className="space-y-6 px-4 py-7 sm:px-6">
          <div className="h-8 w-64 animate-pulse bg-slate-100" />
          <div className="h-72 animate-pulse border-y border-slate-200 bg-slate-100" />
          <div className="h-48 animate-pulse border-y border-slate-200 bg-slate-100" />
        </div>
      ) : trips.length === 0 ? (
        <FirstTripHero name={name} />
      ) : (
        <div className="grid grid-cols-1 px-4 py-7 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <p className="border-b-2 border-brand-100 pb-5 font-serif text-2xl font-extrabold tracking-normal lg:col-span-2">
            Hi{name ? `, ${name}` : ""}!
          </p>

          {next ? (
            <NextTripCard
              entry={next}
              onDownloadPdf={() => pdf.mutate(next.trip)}
              downloading={pdfTripId === next.trip.id}
              isOwner={!isShared(next.trip)}
            />
          ) : (
            <section className="col-span-full flex flex-wrap items-center gap-5 border-b-2 border-brand-100 py-5">
              <span className="flex h-14 w-14 flex-none items-center justify-center rounded-full bg-orchid-100 text-orchid-700">
                <Compass size={28} />
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="text-xl font-extrabold">Nothing booked yet — where to next?</h1>
                <p className="text-slate-600">Plan your next trip and we'll count down the days with you.</p>
              </div>
              <Link to="/new" className="rounded-xl bg-orchid-600 px-5 py-3 font-bold text-white transition hover:bg-orchid-700">
                New itinerary
              </Link>
            </section>
          )}

          {/* Main column */}
          <main className="min-w-0 border-b-2 border-brand-100 lg:border-b-0 lg:border-r-2 lg:pr-6">
            {/* Upcoming trips */}
            <section className="border-b-2 border-brand-100 py-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-xl font-extrabold">
                  <HeadingIcon icon={SlimPlane} />
                  Upcoming trips
                  <span className="rounded-full bg-orchid-100 px-2.5 py-0.5 text-sm text-orchid-800">{upcoming.length}</span>
                </h2>
                <div className="ml-auto flex items-center gap-3">
                  <ViewAll to="/trips?filter=upcoming" label="View all upcoming trips" />
                  <Link
                    to="/new"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-brand-700"
                  >
                    <Plus size={16} />
                    New itinerary
                  </Link>
                </div>
              </div>
              {upcoming.length ? (
                <ul className="mt-3 border-t-2 border-brand-100">
                  {upcoming.map((entry) => {
                    const { trip, range, status } = entry;
                    const badge = tripBadge(entry);
                    const cities = trip.cities || [];
                    return (
                      <li
                        key={trip.id}
                        {...openProps(entry)}
                        className="flex cursor-pointer items-center gap-4 border-b-2 border-brand-100 px-1 py-3 transition hover:bg-slate-50"
                      >
                        <TripThumb
                          country={trip.destination}
                          cities={tripCities(trip)}
                          className={`h-16 w-24 flex-none rounded-xl ${status === "draft" ? "opacity-70" : ""}`}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 truncate font-extrabold">
                            <span className="truncate">{tripName(trip, homeCountry) || "Untitled trip"}</span>
                            {isShared(trip) && (
                              <span className="flex-none rounded-full bg-azure-100 px-2 py-0.5 text-[11px] font-bold text-azure-800">Shared</span>
                            )}
                          </span>
                          <span className="block truncate text-sm text-slate-600">
                            {[cities.join(", "), range ? formatRange(range) : "Dates not set"].filter(Boolean).join(" · ")}
                          </span>
                          <span className={`mt-1 inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold sm:hidden ${BADGE_TONES[badge.tone]}`}>
                            {badge.label}
                          </span>
                        </span>
                        <span className={`hidden whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold sm:inline ${BADGE_TONES[badge.tone]}`}>
                          {badge.label}
                        </span>
                        <TripCardMenu {...menuProps(entry)} />
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-4 border-t-2 border-brand-100 py-5 text-slate-600">
                  No upcoming trips. Start one with <span className="font-semibold">New itinerary</span>.
                </p>
              )}
            </section>
          </main>

          {/* Sidebar */}
          <aside className="flex min-w-0 flex-col lg:pl-6">
            <TravelStats stats={stats} />
            {/* Past trips */}
            <section className="border-b-2 border-brand-100 py-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-extrabold">
                  <HeadingIcon icon={History} filled={false} />
                  Past trips
                  <span className="px-2.5 py-0.5 text-sm text-slate-700">{past.length}</span>
                </h2>
                {past.length > 0 && <ViewAll to="/trips?filter=past" label="View all past trips" />}
              </div>
              {past.length ? (
                <ul className="mt-3">
                  {past.map((entry) => {
                    const { trip, range } = entry;
                    return (
                      <li
                        key={trip.id}
                        {...openProps(entry)}
                        className="flex cursor-pointer items-center gap-3 border-t-2 border-brand-100 py-3 transition hover:bg-slate-50"
                      >
                        <TripThumb country={trip.destination} cities={tripCities(trip)} muted className="h-14 w-14 flex-none rounded-xl" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold">
                            {tripName(trip, homeCountry)}
                          </span>
                          <span className="block text-xs text-slate-600">
                            {new Date(`${range.start}T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" })}
                          </span>
                        </span>
                        <TripCardMenu {...menuProps(entry)} />
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-3 border-t-2 border-brand-100 py-3 text-slate-600">Trips you've taken will show up here.</p>
              )}
            </section>
            <TripIdeas exclude={upcoming.map((t) => t.trip.destination)} />
          </aside>
        </div>
      )}

      <BottomTabBar />

      <PdfErrorToast pdf={pdf} />
    </div>
  );
}
