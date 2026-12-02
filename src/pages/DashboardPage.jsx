import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Trash2, MoreVertical, RotateCcw, Download, Loader2, Compass, LogOut, Plane, History } from "lucide-react";
import { useTrips, useDeleteTrip, useStartGeneration, useDownloadPdf } from "../hooks/useTrips";
import { useClickOutside } from "../hooks/useClickOutside";
import { useAuth } from "../context/AuthContext";
import { tripName, tripCities, useHomeCountry } from "../utils/tripName";
import AppHeader from "../components/AppHeader";
import BottomTabBar from "../components/BottomTabBar";
import TripThumb from "../components/dashboard/TripThumb";
import NextTripCard from "../components/dashboard/NextTripCard";
import FirstTripHero from "../components/dashboard/FirstTripHero";
import { TravelStats, TripIdeas, HeadingIcon } from "../components/dashboard/Sidebar";
import { getCountryFlagOnly } from "../utils/countryFlags";
import { formatRange } from "../utils/calendar";
import { describeTrips, tripBadge, travelStats, firstName, BADGE_TONES } from "../utils/dashboard";

// ⋮ menu; `actions` is a list of { label, icon, onClick, danger? }. `busy` swaps the dots
// for a spinner (e.g. while a PDF is being prepared). `onPhoto` styles it for use over an image.
function TripCardMenu({ actions, disabled, busy, onPhoto = false }) {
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

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const homeCountry = useHomeCountry();
  const { data: trips = [], isLoading: loading } = useTrips();
  const deleteMutation = useDeleteTrip();
  const deletingId = deleteMutation.isPending ? deleteMutation.variables : null;
  const retry = useStartGeneration();
  const pdf = useDownloadPdf();
  const pdfTripId = pdf.isPending ? pdf.variables?.id : null;

  const { upcoming, past, next } = useMemo(() => describeTrips(trips), [trips]);
  const stats = useMemo(() => travelStats(past), [past]);
  const name = firstName(user);

  // Trips friends invited the user to (supabase/migrations): view-only, so no Retry/Delete
  const isShared = (trip) => trip.user_id && trip.user_id !== user?.id;

  const menuActions = ({ trip, status }) => [
    ...(status === "ready" ? [{ label: "Download PDF", icon: Download, onClick: () => pdf.mutate(trip) }] : []),
    // Leaving happens on the trip's Travel Crew tab, which knows the membership to remove
    ...(isShared(trip) ? [{ label: "Leave trip…", icon: LogOut, danger: true, onClick: () => navigate(`/trip/${trip.id}?section=crew`) }] : []),
  ].concat(isShared(trip) ? [] : [

    ...(status === "failed"
      ? [{ label: "Retry", icon: RotateCcw, onClick: () => retry.mutate({ id: trip.id, formData: trip.itinerary_data?._form_data }) }]
      : []),
    { label: "Delete", icon: Trash2, danger: true, onClick: () => deleteMutation.mutate(trip.id) },
  ]);

  // Clicking a trip opens it: drafts go back to the questionnaire, everything else to the
  // trip page (which shows the itinerary, the loading screen, or the failed screen)
  const openProps = ({ trip, status }) => {
    const open = () => navigate(status === "draft" ? `/drafts/${trip.id}` : `/trip/${trip.id}`);
    return {
      role: "button",
      tabIndex: 0,
      onClick: open,
      onKeyDown: (e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          open();
        }
      },
    };
  };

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
          <p className="border-b-2 border-brand-100 pb-5 font-logo text-2xl font-extrabold tracking-normal [font-synthesis:none] lg:col-span-2">
            Welcome back{name ? `, ${name}` : ""}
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
              <span className="flex h-14 w-14 flex-none items-center justify-center bg-orchid-100 text-orchid-700">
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
                  <HeadingIcon icon={Plane} />
                  Upcoming trips
                  <span className="rounded-full bg-orchid-100 px-2.5 py-0.5 text-sm text-orchid-800">{upcoming.length}</span>
                </h2>
                <Link
                  to="/new"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-brand-700"
                >
                  <Plus size={16} />
                  New itinerary
                </Link>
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
                          flagSize="text-2xl"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 truncate font-extrabold">
                            <span className="truncate">{getCountryFlagOnly(trip.destination)} {tripName(trip, homeCountry) || "Untitled trip"}</span>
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
                        <TripCardMenu actions={menuActions(entry)} disabled={deletingId === trip.id} busy={pdfTripId === trip.id} />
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
              <h2 className="flex items-center gap-2 text-lg font-extrabold">
                <HeadingIcon icon={History} filled={false} />
                Past trips
                <span className="px-2.5 py-0.5 text-sm text-slate-700">{past.length}</span>
              </h2>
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
                        <TripThumb country={trip.destination} cities={tripCities(trip)} muted className="h-14 w-14 flex-none rounded-xl" flagSize="text-3xl" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold">
                            {getCountryFlagOnly(trip.destination)} {tripName(trip, homeCountry)}
                          </span>
                          <span className="block text-xs text-slate-600">
                            {new Date(`${range.start}T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" })}
                          </span>
                        </span>
                        <TripCardMenu actions={menuActions(entry)} disabled={deletingId === trip.id} busy={pdfTripId === trip.id} />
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

      {pdf.isError && (
        <div className="fixed bottom-24 left-1/2 z-50 flex max-w-md -translate-x-1/2 items-center gap-3 rounded-xl bg-red-500 px-4 py-3 text-sm text-white shadow-2xl sm:bottom-6">
          <span>Couldn't create the PDF: {pdf.error.message}</span>
          <button onClick={() => pdf.reset()} className="font-semibold underline">Dismiss</button>
        </div>
      )}
    </div>
  );
}
