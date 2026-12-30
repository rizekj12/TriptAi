import { describe, expect, test } from "vitest";
import { tripEntries, filterCounts, listTrips, listBadge, matchesSearch, defaultSort, tripDates } from "./allTrips";

const TODAY = "2026-10-13";

const trip = (id, destination, start, end, extra = {}) => ({
  id,
  user_id: "me",
  destination,
  cities: extra.cities || ["City"],
  status: "ready",
  created_at: extra.created_at || "2026-01-01T00:00:00Z",
  itinerary_data: { _form_data: { cities: start ? [{ name: "City", checkIn: start, checkOut: end }] : [] } },
  ...extra,
});

const trips = [
  trip("japan", "Japan", "2026-11-01", "2026-11-08", { cities: ["Tokyo", "Kyoto"], created_at: "2026-02-01T00:00:00Z" }),
  trip("italy", "Italy", "2026-10-10", "2026-10-20", { created_at: "2026-05-01T00:00:00Z" }), // in progress
  trip("peru", "Peru", "2025-04-01", "2025-04-10", { created_at: "2025-01-01T00:00:00Z" }),
  trip("chile", "Chile", "2026-06-01", "2026-06-05", { user_id: "friend", created_at: "2026-03-01T00:00:00Z" }), // shared, past
  trip("draft", "Brazil", null, null, { status: "draft", cities: ["São Paulo"], created_at: "2026-09-01T00:00:00Z" }),
  trip("shared-next", "Mexico", "2027-01-05", "2027-01-09", { user_id: "friend", created_at: "2026-08-01T00:00:00Z" }),
];

const ids = (list) => list.map((e) => e.trip.id);
const entries = tripEntries(trips, "me", TODAY);

describe("tripEntries / filterCounts", () => {
  test("marks shared trips and counts every tab", () => {
    expect(entries.find((e) => e.trip.id === "chile").shared).toBe(true);
    expect(entries.find((e) => e.trip.id === "japan").shared).toBe(false);
    expect(filterCounts(entries)).toEqual({ all: 6, upcoming: 3, drafts: 1, past: 2, shared: 2 });
  });
});

describe("listTrips", () => {
  test("each tab holds its own trips", () => {
    expect(ids(listTrips(entries, { filter: "upcoming" }))).toEqual(["italy", "japan", "shared-next"]);
    expect(ids(listTrips(entries, { filter: "drafts" }))).toEqual(["draft"]);
    expect(ids(listTrips(entries, { filter: "past" }))).toEqual(["chile", "peru"]);
    expect(ids(listTrips(entries, { filter: "shared" }))).toEqual(["shared-next", "chile"]);
  });

  test("soonest: upcoming by start date, undated after them, then past newest first", () => {
    expect(ids(listTrips(entries, { filter: "all", sort: "soonest" }))).toEqual(["italy", "japan", "shared-next", "draft", "chile", "peru"]);
  });

  test("most recent: latest trip dates first, undated last", () => {
    expect(ids(listTrips(entries, { filter: "all", sort: "latest" }))).toEqual(["shared-next", "japan", "italy", "chile", "peru", "draft"]);
  });

  test("recently created: newest created first", () => {
    expect(ids(listTrips(entries, { sort: "created" }))).toEqual(["draft", "shared-next", "italy", "chile", "japan", "peru"]);
  });

  test("the past tab defaults to most recent first, the others to soonest", () => {
    expect(defaultSort("past")).toBe("latest");
    expect(defaultSort("all")).toBe("soonest");
  });

  test("search finds trips by name, city or country, ignoring case and accents", () => {
    expect(ids(listTrips(entries, { query: "kyoto" }))).toEqual(["japan"]);
    expect(ids(listTrips(entries, { query: "  PERU " }))).toEqual(["peru"]);
    expect(ids(listTrips(entries, { query: "sao paulo" }))).toEqual(["draft"]);
    expect(ids(listTrips(entries, { query: "tokyo japan" }))).toEqual(["japan"]);
    expect(listTrips(entries, { query: "atlantis" })).toEqual([]);
    expect(ids(listTrips(entries, { filter: "past", query: "japan" }))).toEqual([]);
  });

  test("search uses the home-country trip name", () => {
    const home = tripEntries([trip("fl", "United States", "2026-12-01", "2026-12-03", { cities: ["Pensacola, FL"] })], "me", TODAY);
    expect(matchesSearch(home[0], "florida", "United States")).toBe(true);
  });

  test("does not change the list it was given", () => {
    const before = ids(entries);
    listTrips(entries, { sort: "created" });
    expect(ids(entries)).toEqual(before);
  });
});

describe("listBadge / tripDates", () => {
  const byId = (id) => entries.find((e) => e.trip.id === id);
  test("past trips say Past; others use the dashboard's badge", () => {
    expect(listBadge(byId("peru"), TODAY)).toEqual({ label: "Past", tone: "slate" });
    expect(listBadge(byId("italy"), TODAY).label).toBe("Happening now");
    expect(listBadge(byId("draft"), TODAY).label).toBe("Draft");
    expect(listBadge(byId("japan"), TODAY).label).toBe("In 19 days");
  });

  test("dates include the year", () => {
    expect(tripDates({ start: "2026-11-01", end: "2026-11-08" })).toBe("Nov 1 – 8, 2026");
    expect(tripDates(null)).toBe("Dates not set");
  });
});
