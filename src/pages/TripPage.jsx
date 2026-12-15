import React, { useMemo, useRef, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, RotateCcw, Loader2 } from "lucide-react";
import DayMap from "../components/DayMap";
import EventsPanel from "../components/EventsPanel";
import FoodSpotsPanel from "../components/FoodSpotsPanel";
import ReservationsPanel from "../components/reservations/ReservationsPanel";
import MyReservationsPanel from "../components/reservations/MyReservationsPanel";
import CrewPanel from "../components/crew/CrewPanel";
import PhotosPanel from "../components/photos/PhotosPanel";
import TripHeader, { TripSectionTabs } from "../components/trip/TripHeader";
import DayStrip from "../components/trip/DayStrip";
import DayDetails from "../components/trip/DayDetails";
import DayFoodPanel from "../components/trip/DayFoodPanel";
import FoodMapControls from "../components/trip/FoodMapControls";
import { ALL_STOPS, DEFAULT_FOOD_FILTER, filterDayFood } from "../utils/foodMap";
import { useAuth } from "../context/AuthContext";
import LoadingScreen from "../components/LoadingScreen";
import GeneratingScreen from "../components/GeneratingScreen";
import { useTrip, useStartGeneration, useDownloadPdf } from "../hooks/useTrips";
import { useCollab } from "../hooks/useCollab";
import { tripStatus } from "../utils/trips";
import { describeDays } from "../utils/itineraryDays";
import { todayIso } from "../utils/calendar";
import { placeName, useHomeCountry } from "../utils/tripName";
import FeedbackDialog from "../components/FeedbackDialog";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { useHideOnScroll } from "../hooks/useHideOnScroll";

const toMarker = (it, idx) =>
  it && it.coords
    ? { id: `m-${idx}`, title: it.title, coords: it.coords }
    : null;

export default function TripPage() {
  const { tripId } = useParams();
  const { user } = useAuth();
  // useTrip re-checks every few seconds while pending, so this flips to the itinerary on its own
  const { data: trip, isLoading, error } = useTrip(tripId);

  if (isLoading) return <LoadingScreen />;
  if (error || !trip) return <LoadingScreen message="Trip not found." />;

  const { _form_data, ...itinerary } = trip.itinerary_data || {};
  const formData = _form_data || { country: trip.destination, cities: [] };
  // Travel partners see shared trips without the organizer's private details; editors among
  // them can also change the itinerary (issue #38, see TripView)
  const viewer = trip.user_id === user?.id ? "owner" : "member";

  switch (tripStatus(trip)) {
    case "draft":
      return <Navigate to={`/drafts/${tripId}`} replace />;
    case "pending":
      return <GeneratingScreen />;
    case "failed":
      return <FailedScreen tripId={tripId} formData={formData} error={trip.error} canRetry={viewer === "owner"} />;
  }

  if (!itinerary.days?.length) return <LoadingScreen message="This trip has no itinerary." />;
  return (
    <TripView
      tripId={tripId}
      itinerary={itinerary}
      formData={formData}
      foodSpots={trip.foodSpots || {}}
      homebases={trip.homebases || {}}
      viewer={viewer}
    />
  );
}

function FailedScreen({ tripId, formData, error, canRetry }) {
  const retry = useStartGeneration();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-page px-6 text-center text-ink-800">
      <div className="w-full max-w-md glass rounded-3xl p-8 shadow-[0_10px_30px_rgba(15,23,42,0.08)]">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-700">
          <AlertTriangle size={28} />
        </div>
        <h1 className="text-2xl font-extrabold">We couldn't create this itinerary</h1>
        <p className="mt-2 text-sm text-slate-600">
          {error || "Something went wrong while generating your trip."}
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link
            to="/"
            className="flex-1 rounded-xl border-2 border-slate-200 px-4 py-3 font-bold transition hover:border-orchid-300"
          >
            Dashboard
          </Link>
          {canRetry && <button
            onClick={() => retry.mutate({ id: tripId, formData })}
            disabled={retry.isPending}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-orchid-700 px-4 py-3 font-bold text-white transition hover:bg-orchid-800 disabled:opacity-60"
          >
            {retry.isPending ? <Loader2 size={18} className="animate-spin" /> : <RotateCcw size={18} />}
            Try again
          </button>}
        </div>
      </div>
    </div>
  );
}

// viewer: "owner" (everything), "member" (a travel partner: the trip without the organizer's
// private details, plus their own private reservations; they vote and suggest stops, and an
// editor can change the itinerary, issue #38), or "guest" (no account: the same, opened from their personal link,
// `guestToken`). `crew` is the guest's copy of who's going (signed-in viewers load it themselves).
//
// Layout (mobile first): trip overview with the day strip, then the day's plan and map.
// Swiping the plan left or right also changes day.
// ?section=food (etc.) and ?day=3 open straight on a section or day; without ?day it opens on
// today if today is part of the trip.
export function TripView({ tripId, itinerary, formData, foodSpots, homebases, viewer = "owner", crew, guestToken }) {
  const pdf = useDownloadPdf();
  // Votes, suggestions and the viewer's role (signed-in viewers only)
  const { data: collab } = useCollab(tripId, { enabled: viewer !== "guest" });
  const canEdit = viewer === "owner" || collab?.role === "editor";
  const [searchParams, setSearchParams] = useSearchParams();
  const days = useMemo(() => describeDays(itinerary.days, formData), [itinerary.days, formData]);
  // "New York" for a trip in the viewer's own country, otherwise the country
  const name = placeName({ country: formData.country, cities: (formData.cities || []).map((c) => c.name) }, useHomeCountry());

  const sections = [
    { id: "days", label: "Itinerary" },
    { id: "events", label: "Local events" },
    { id: "food", label: "Food map" },
    { id: "reservations", label: viewer === "owner" ? "Reservations" : "My reservations" },
    { id: "photos", label: "Photos" },
    { id: "crew", label: "Travel crew" },
  ];
  const section = sections.some((s) => s.id === searchParams.get("section")) ? searchParams.get("section") : "days";
  const dayParam = Number(searchParams.get("day"));
  // Opens on today during the trip (by the device's date), otherwise on day 1. Kept for the
  // visit, so the plan doesn't jump if the page is left open past midnight.
  const [today] = useState(todayIso);
  const defaultDay = Math.max(0, days.findIndex((d) => d.iso === today));
  const dayIndex = Number.isInteger(dayParam) && dayParam >= 1 && dayParam <= days.length ? dayParam - 1 : defaultDay;
  const activeDay = itinerary.days[dayIndex];

  // Section and day live in the URL, so reloading, sharing a link or the back button keep them
  const setParams = (changes) =>
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params);
        Object.entries(changes).forEach(([k, v]) => (v == null ? next.delete(k) : next.set(k, v)));
        return next;
      },
      { replace: true }
    );
  const openSection = (id) => setParams({ section: id === "days" ? null : id });
  const dayTop = useRef(null);
  const stickyBar = useRef(null);
  const [showCityFood, setShowCityFood] = useState(false);
  // Food map filters, for one day at a time (a new day starts from all stops, any distance)
  const [foodFilter, setFoodFilter] = useState({ dayKey: null, ...DEFAULT_FOOD_FILTER });
  const [showFoodList, setShowFoodList] = useState(true);
  const selectDay = (i) => {
    if (i < 0 || i >= days.length) return;
    // Always in the URL, even day 1: without it the page would go back to today
    setParams({ day: String(i + 1) });
    // If the day's title is hidden under the sticky tabs and days (or above the screen), bring
    // the new day back into view just below them. The bar's own height and sticky offset are
    // used, since on phones it may be slid away at this moment.
    const bar = stickyBar.current;
    if (dayTop.current && bar) {
      const barBottom = (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight;
      const top = dayTop.current.getBoundingClientRect().top;
      if (top < barBottom) window.scrollBy({ top: top - barBottom - 8, behavior: "smooth" });
    }
  };
  const swipe = useSwipe({ onLeft: () => selectDay(dayIndex + 1), onRight: () => selectDay(dayIndex - 1) });

  // The day's stops, numbered as on the map and in the plan
  const dayStops = (activeDay.markers || []).filter((k) => itinerary.spots?.[k]);
  const appliedFoodFilter = foodFilter.dayKey === activeDay.key ? foodFilter : DEFAULT_FOOD_FILTER;

  // The day's city, for likes and comments on food and for map searches
  const dayCity = days[dayIndex]?.city || activeDay.city || (formData.cities || []).find((c) => c.name)?.name;

  const mapItems = useMemo(() => {
    // Food map: the chosen stops (all by default) and their places to eat within the distance
    if (section === "food") {
      const items = [];
      for (const { key, n, places } of filterDayFood(dayStops, itinerary.nearbyFood, appliedFoodFilter)) {
        const stop = itinerary.spots[key];
        if (stop?.coords) items.push({ id: `m-${key}`, title: stop.title, coords: stop.coords, number: n });
        const near = { title: stop?.title, coords: stop?.coords, n };
        for (const place of places) {
          if (place.coords) items.push({ id: `food-${key}-${place.name}`, title: place.name, coords: place.coords, type: "food", place, near, city: dayCity });
        }
      }
      // The hotel only with every stop, so picking one stop zooms in on it
      if (appliedFoodFilter.stop !== ALL_STOPS || !activeDay.hotel?.coords) return items;
      return [{ id: "hotel-main", title: activeDay.hotel.name || "Hotel", coords: activeDay.hotel.coords, isHotel: true, type: "hotel" }, ...items];
    }
    const items = (activeDay.markers || [])
      .map((k, i) => toMarker(itinerary.spots[k], i))
      .filter(Boolean);
    if (!activeDay.hotel) return items;
    const hotelMarker = {
      id: `hotel-${activeDay.hotel.key || 'main'}`,
      title: activeDay.hotel.name || "Hotel",
      coords: activeDay.hotel.coords,
      isHotel: true,
      type: "hotel",
    };
    return [hotelMarker, ...items];
  }, [activeDay, itinerary, section, appliedFoodFilter.stop, appliedFoodFilter.maxKm, dayCity]); // eslint-disable-line react-hooks/exhaustive-deps

  const meta = days[dayIndex];
  const renderSectionPanel = () => {
    if (section === "events") {
      return (
        <EventsPanel
          tripId={tripId}
          events={itinerary.events || []}
          source={itinerary._events_source}
          checkedAt={itinerary._events_checked_at}
          cities={(formData.cities || []).map((c) => c.name).filter(Boolean)}
          canRefresh={viewer === "owner"}
        />
      );
    }
    if (section === "reservations") {
      // Everyone sees only their own codes: the organizer's live with the trip, a
      // partner's in their own private list (server/memberReservations.js)
      return viewer === "owner" ? (
        <ReservationsPanel tripId={tripId} formData={formData} />
      ) : (
        <MyReservationsPanel tripId={tripId} guestToken={viewer === "guest" ? guestToken : undefined} />
      );
    }
    if (section === "photos") {
      return <PhotosPanel tripId={tripId} guestToken={viewer === "guest" ? guestToken : undefined} days={days} />;
    }
    if (section === "crew") {
      return <CrewPanel tripId={tripId} destination={name} crew={crew} />;
    }
    // Food near the day's stops (issue #158); the city-wide list is one tap away
    const cityNames = (formData.cities || []).map((c) => c.name).filter(Boolean);
    return (
      <>
        <DayFoodPanel
          tripId={tripId}
          day={activeDay}
          n={meta.n}
          city={dayCity}
          spots={itinerary.spots}
          nearbyFood={itinerary.nearbyFood}
          canLoad={viewer !== "guest" && canEdit}
          collab={collab}
          filter={appliedFoodFilter}
          showList={showFoodList}
        />
        {showFoodList && <div className="mt-6 border-t-2 border-slate-200 pt-4">
          <button
            type="button"
            onClick={() => setShowCityFood((v) => !v)}
            aria-expanded={showCityFood}
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-bold text-orchid-800 hover:underline"
          >
            {showCityFood ? "Hide" : "Show"} top food spots across {cityNames.length === 1 ? cityNames[0] : "the trip's cities"}
          </button>
          {showCityFood && (
            <div className="mt-2">
              <FoodSpotsPanel
                tripId={tripId}
                cities={cityNames}
                foodSpots={foodSpots}
                homebases={homebases}
                readOnly={viewer !== "owner"}
                collab={collab}
              />
            </div>
          )}
        </div>}
      </>
    );
  };
  const showMap = section !== "photos" && section !== "crew";
  // Phones: the map sits above the plan, under the tabs and days. Wider screens: beside it.
  const isWide = useMediaQuery("(min-width: 768px)");
  // Phones: the tabs and days slide away while scrolling down and come back on scrolling up
  const barHidden = useHideOnScroll(!isWide);
  const map = (heightClass) => <DayMap items={mapItems} edgeToEdge heightClass={heightClass} />;

  return (
    <div className="flex min-h-screen flex-col bg-page text-ink-800">
      <TripHeader
        tripId={tripId}
        formData={formData}
        days={days}
        viewer={viewer}
        crew={crew}
        pdf={{
          download: () => pdf.mutate({ id: tripId, destination: formData.country, name, isOwner: viewer === "owner" }),
          busy: pdf.isPending,
          error: pdf.error?.message,
        }}
      />

      {/* From xl up the plan column has a fixed width (47rem, 50rem at 2xl), wide enough to keep
          all six section tabs on one line; the map takes the rest */}
      <main className="flex w-full flex-1 flex-col">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${section}-${meta.key}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-5 xl:grid-cols-[47rem_minmax(0,1fr)] 2xl:grid-cols-[50rem_minmax(0,1fr)]"
          >
            <section
              aria-label={section === "days" ? "Day itinerary" : "Trip section"}
              className={`glass-strong px-4 pb-8 sm:px-6 md:px-8 xl:px-6 2xl:px-8 ${showMap ? "md:col-span-2 xl:col-span-1" : "md:col-span-5 xl:col-span-2"}`}
              {...(section === "days" ? swipe : {})}
            >
              <div
                ref={stickyBar}
                data-hidden={barHidden || undefined}
                className={`sticky top-[70px] z-30 -mx-4 bg-white/95 px-4 pb-3 pt-2 backdrop-blur sm:pt-4 transition-transform duration-200 ${
                  barHidden ? "pointer-events-none -translate-y-full" : ""
                } sm:top-[84px] sm:-mx-6 sm:px-6 md:top-[98px] md:-mx-8 md:px-8 xl:-mx-6 xl:px-6 2xl:-mx-8 2xl:px-8`}
              >
                <TripSectionTabs sections={sections} section={section} onSection={openSection} />
                {section !== "photos" && section !== "crew" && (
                  <div className="mt-3 sm:mt-4">
                    <DayStrip days={days} index={dayIndex} onSelect={selectDay} />
                  </div>
                )}
              </div>
              {section === "food" && (
                <FoodMapControls
                  key={activeDay.key}
                  stops={dayStops.map((key, i) => ({ key, n: i + 1, title: itinerary.spots[key].title }))}
                  value={appliedFoodFilter}
                  onApply={(filter) => setFoodFilter({ dayKey: activeDay.key, ...filter })}
                  showList={showFoodList}
                  onToggleList={() => setShowFoodList((v) => !v)}
                />
              )}
              {showMap && !isWide && (
                // Panning the map mustn't count as a swipe to the next day
                <div
                  aria-label={section === "days" ? "Day map" : "Trip map"}
                  role="region"
                  // isolate: Leaflet layers its panes at z-index 400+; keep them under the sticky bar
                  className="relative isolate z-0 -mx-4 mb-4 sm:-mx-6"
                  onTouchStart={(e) => e.stopPropagation()}
                  onTouchEnd={(e) => e.stopPropagation()}
                >
                  {map("h-64 sm:h-80")}
                </div>
              )}
              {section === "days" ? (
                <>
                  <div ref={dayTop} className="px-1 pb-3">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-brand-700 sm:text-[13px]">
                      Day {meta.n} of {days.length}
                      {meta.longDate && ` · ${meta.longDate}`}
                      {meta.city && ` · ${meta.city}`}
                    </p>
                    <h2 className="mt-1 text-[22px] font-extrabold leading-tight tracking-tight sm:text-[28px]">{meta.title}</h2>
                  </div>
                  <DayDetails
                    day={activeDay}
                    spots={itinerary.spots}
                    canEdit={canEdit}
                    tripId={tripId}
                    days={days}
                    country={formData.country}
                    collab={collab}
                    onFindFood={() => {
                      openSection("food");
                      // Start the day's food list from the top, not where the plan was scrolled to
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  />
                </>
              ) : (
                renderSectionPanel()
              )}
            </section>
            {showMap && isWide && (
              <section
                aria-label={section === "days" ? "Day map" : "Trip map"}
                className="md:col-span-3 xl:col-span-1"
              >
                <div className="md:sticky md:top-[98px] md:h-[calc(100vh-98px)]">
                  {map("h-full min-h-[360px]")}
                </div>
              </section>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Beta testers (issue #138); guests have no account to send it from */}
        {viewer !== "guest" && <FeedbackLink />}
      </main>
    </div>
  );
}

function FeedbackLink() {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-10 text-center text-sm text-slate-600">
      Something off with this trip?{" "}
      <button type="button" onClick={() => setOpen(true)} className="min-h-[44px] font-bold text-orchid-800 underline">
        Send feedback
      </button>
      <FeedbackDialog open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

// Horizontal swipe on touch screens: spread the returned handlers onto an element. Ignores
// mostly-vertical moves (scrolling) and short ones.
function useSwipe({ onLeft, onRight }, minDistance = 60) {
  const start = useRef(null);
  return {
    onTouchStart: (e) => {
      const t = e.touches[0];
      start.current = { x: t.clientX, y: t.clientY };
    },
    onTouchEnd: (e) => {
      if (!start.current) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.current.x;
      const dy = t.clientY - start.current.y;
      start.current = null;
      if (Math.abs(dx) < minDistance || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      (dx < 0 ? onLeft : onRight)();
    },
  };
}
