// The All Trips page (/trips): filter tabs, sort and search over every trip the user has
import { describeTrips, tripBadge } from "./dashboard";
import { tripName, tripCities } from "../../shared/tripName.js";
import { todayIso, formatRange } from "./calendar";

export const FILTERS = [
  { key: "all", label: "All" },
  { key: "upcoming", label: "Upcoming" },
  { key: "drafts", label: "Drafts" },
  { key: "past", label: "Past" },
  { key: "shared", label: "Shared with me" },
];

export const SORTS = [
  { key: "soonest", label: "Soonest trips" },
  { key: "latest", label: "Latest trips" },
  { key: "created", label: "Recently created" },
];

// Past trips read best newest first; everything else soonest first
export const defaultSort = (filter) => (filter === "past" ? "latest" : "soonest");

export const isFilter = (key) => FILTERS.some((f) => f.key === key);
export const isSort = (key) => SORTS.some((s) => s.key === key);

// Trips friends invited the user to: view-only for them
export const isSharedTrip = (trip, userId) => !!trip.user_id && trip.user_id !== userId;

// Every trip as a dashboard entry ({ trip, range, status, isPast }) plus `shared`.
// Upcoming trips come first, soonest first, then past ones, most recent first.
export function tripEntries(trips, userId, today = todayIso()) {
  const { upcoming, past } = describeTrips(trips, today);
  return [...upcoming, ...past].map((entry) => ({ ...entry, shared: isSharedTrip(entry.trip, userId) }));
}

const FILTER_TESTS = {
  all: () => true,
  // Not over yet and not a draft: booked, in progress, generating or failed
  upcoming: (e) => !e.isPast && e.status !== "draft",
  drafts: (e) => e.status === "draft",
  past: (e) => e.isPast && e.status !== "draft",
  shared: (e) => e.shared,
};

export const matchesFilter = (entry, filter) => (FILTER_TESTS[filter] || FILTER_TESTS.all)(entry);

// How many trips each tab holds: { all, upcoming, drafts, past, shared }
export function filterCounts(entries) {
  return Object.fromEntries(FILTERS.map(({ key }) => [key, entries.filter((e) => matchesFilter(e, key)).length]));
}

// Lower case, without accents, so "sao paulo" finds "São Paulo"
const fold = (text) => (text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Does the trip's name, a city or the country contain the search text?
export function matchesSearch(entry, query, homeCountry = null) {
  const words = fold(query).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const { trip } = entry;
  const haystack = fold([tripName(trip, homeCountry), trip.destination, ...(trip.cities || []), ...tripCities(trip)].join(" "));
  return words.every((w) => haystack.includes(w));
}

const startOf = (e) => e.range?.start ?? null;

const SORTERS = {
  // Upcoming trips soonest first, then past trips newest first; undated ones after the upcoming
  soonest: (a, b) => {
    if (a.isPast !== b.isPast) return a.isPast ? 1 : -1;
    if (a.isPast) return b.range.end.localeCompare(a.range.end);
    return (startOf(a) ?? "9999").localeCompare(startOf(b) ?? "9999");
  },
  // Latest trip dates first; undated trips last
  latest: (a, b) => (startOf(b) ?? "").localeCompare(startOf(a) ?? ""),
  // Newest created first
  created: (a, b) => (b.trip.created_at || "").localeCompare(a.trip.created_at || ""),
};

// The entries on one tab, matching the search, in the chosen order (a new array)
export function listTrips(entries, { filter = "all", sort, query = "", homeCountry = null } = {}) {
  const compare = SORTERS[sort] || SORTERS[defaultSort(filter)];
  return entries
    .filter((e) => matchesFilter(e, filter) && matchesSearch(e, query, homeCountry))
    .sort(compare);
}

// The pill on a trip card: the dashboard's badge, or "Past" once a trip is over
export function listBadge(entry, today = todayIso()) {
  if (entry.isPast && entry.status === "ready") return { label: "Past", tone: "slate" };
  return tripBadge(entry, today);
}

// What an empty tab says
export const EMPTY_MESSAGES = {
  all: { title: "No trips yet", body: "Plan your first trip and it will show up here." },
  upcoming: { title: "No upcoming trips", body: "Where to next? Start a new itinerary." },
  drafts: { title: "No drafts", body: "Trips you start but don't finish are saved here." },
  past: { title: "No past trips yet", body: "Trips you've taken will show up here." },
  shared: { title: "Nothing shared with you", body: "Trips friends invite you to will show up here." },
};

// "Oct 20 – 27, 2026" (the year the trip ends), or "Dates not set"
export function tripDates(range) {
  return range ? `${formatRange(range)}, ${range.end.slice(0, 4)}` : "Dates not set";
}
