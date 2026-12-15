// Cost- and privacy-critical API routes (issue #34): only the organizer can spend Claude
// calls on a trip (#26), and a travel partner's PDF never includes the organizer's codes.
import { describe, test, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import { db } from "./test/fakeSupabase.js";
import { OWNER, USERS, TOKENS, TRIP_ID, auth, readyTrip, members, leaksSecrets } from "./test/fixtures.js";

const mocks = vi.hoisted(() => {
  process.env.ANTHROPIC_API_KEY = "test-anthropic";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service";
  process.env.GEOAPIFY_API_KEY = "test-geoapify";
  return {
    jobs: { startSweeper: () => {}, isRunning: async () => false, start: async () => {} },
    addFoodSpots: async () => [{ name: "New spot" }],
    eventsForTrip: async () => ({ events: [], source: "ticketmaster", checkedAt: "now" }),
    pdfTrips: [],
    regenerateDay: async () => ({ title: "New day", notes: ["Tip"], rainyDayBackup: null, markers: ["new_spot"], spots: { new_spot: { title: "New spot", coords: [1, 2] } } }),
    searchPlaces: async () => [{ title: "Place", address: "Somewhere", coords: [1, 2] }],
    foodPlaceDetails: async () => null,
  };
});

vi.mock("@supabase/supabase-js", async () => (await import("./test/fakeSupabase.js")).supabaseModule);
vi.mock("./generationJobs.js", () => ({ createGenerationJobs: () => mocks.jobs }));
vi.mock("./foodSpots.js", () => ({ addFoodSpots: (...args) => mocks.addFoodSpots(...args), foodSpotsForTrip: async () => ({}) }));
vi.mock("./events.js", () => ({ eventsForTrip: (...args) => mocks.eventsForTrip(...args) }));
vi.mock("./geoapify.js", () => ({
  geocodeCity: async () => null,
  locateHomebase: async () => null,
  homebasesForTrip: async () => ({}),
  searchPlaces: (...args) => mocks.searchPlaces(...args),
  foodPlaceDetails: (...args) => mocks.foodPlaceDetails(...args),
}));
vi.mock("./regenerateDay.js", () => ({ MAX_NOTE: 300, regenerateDay: (...args) => mocks.regenerateDay(...args) }));
vi.mock("./pdf.js", () => ({
  buildTripPdf: async (trip, options) => {
    mocks.pdfTrips.push(trip);
    mocks.pdfOptions = options;
    return { pipe: (res) => res.end("%PDF-fake"), end: () => {} };
  },
}));

const { default: app } = await import("./index.js");

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.jobs.start = vi.fn(async () => {});
  mocks.addFoodSpots = vi.fn(async () => [{ name: "New spot" }]);
  mocks.pdfTrips.length = 0;
  db.reset({ trips: [readyTrip()], trip_members: members(), trip_generations: [], profiles: [] }, { users: USERS, tokens: TOKENS });
});

const pendingTrip = () => {
  db.rows("trips")[0].status = "pending";
};

describe("POST /api/generate-itinerary", () => {
  const generate = (token) => request(app).post("/api/generate-itinerary").set(token ? auth(token) : {}).send({ tripId: TRIP_ID });

  test("a travel partner can't start a generation on the organizer's trip", async () => {
    pendingTrip();
    const res = await generate("token-member");
    expect(res.status).toBe(403);
    expect(mocks.jobs.start).not.toHaveBeenCalled();
    expect(db.rows("trip_generations")).toHaveLength(0);
  });

  test("strangers and signed-out callers are refused", async () => {
    pendingTrip();
    expect((await generate("token-stranger")).status).toBe(403);
    expect((await generate()).status).toBe(400);
    expect(mocks.jobs.start).not.toHaveBeenCalled();
  });

  test("a ready trip can't be regenerated, even by its owner", async () => {
    const res = await generate("token-owner");
    expect(res.status).toBe(409);
    expect(mocks.jobs.start).not.toHaveBeenCalled();
  });

  test("the owner can generate a pending trip, which uses one of their daily generations", async () => {
    pendingTrip();
    const res = await generate("token-owner");
    expect(res.status).toBe(202);
    expect(mocks.jobs.start).toHaveBeenCalledWith(expect.objectContaining({ tripId: TRIP_ID, userId: OWNER.id }));
    expect(db.rows("trip_generations")).toHaveLength(1);
  });

  test("the daily cap stops the owner too", async () => {
    pendingTrip();
    const recent = new Date().toISOString();
    db.rows("trip_generations").push(...Array.from({ length: 4 }, (_, i) => ({ id: `g${i}`, user_id: OWNER.id, created_at: recent })));
    const res = await generate("token-owner");
    expect(res.status).toBe(429);
    expect(mocks.jobs.start).not.toHaveBeenCalled();
  });

  test("trips over the length limit are refused before any AI work", async () => {
    pendingTrip();
    db.rows("trips")[0].itinerary_data._form_data.cities[0].checkOut = "2030-05-30";
    expect((await generate("token-owner")).status).toBe(400);
    expect(mocks.jobs.start).not.toHaveBeenCalled();
  });
});

describe("POST /api/food-spots", () => {
  const more = (token, city = "Tokyo") =>
    request(app).post("/api/food-spots").set(auth(token)).send({ tripId: TRIP_ID, city });

  test("a travel partner can't trigger a Claude call", async () => {
    const res = await more("token-member");
    expect(res.status).toBe(403);
    expect(mocks.addFoodSpots).not.toHaveBeenCalled();
  });

  test("only cities on the trip are allowed, so it can't be used for arbitrary prompts", async () => {
    const res = await more("token-owner", "Paris");
    expect(res.status).toBe(400);
    expect(mocks.addFoodSpots).not.toHaveBeenCalled();
  });

  test("the owner gets more spots, saved on the trip", async () => {
    const res = await more("token-owner");
    expect(res.status).toBe(200);
    expect(mocks.addFoodSpots).toHaveBeenCalledTimes(1);
    expect(db.rows("trip_food_spots")).toMatchObject([{ trip_id: TRIP_ID, city: "Tokyo", spots: [{ name: "New spot" }] }]);
    // Saved in the city's own row; the trip itself wasn't rewritten
    expect(db.rows("trips")[0].revision).toBe(0);
  });
});

describe("POST /api/trips/:tripId/events", () => {
  const refresh = (token) => request(app).post(`/api/trips/${TRIP_ID}/events`).set(token ? auth(token) : {});
  const EVENT = { id: "tm_1", title: "Real show", source: "ticketmaster" };

  test("only the organizer can spend a refresh", async () => {
    mocks.eventsForTrip = vi.fn();
    expect((await refresh("token-member")).status).toBe(403);
    expect((await refresh()).status).toBe(401);
    expect(mocks.eventsForTrip).not.toHaveBeenCalled();
  });

  test("replaces the trip's events with real listings and records where they came from", async () => {
    mocks.eventsForTrip = vi.fn(async () => ({ events: [EVENT], source: "ticketmaster", checkedAt: "2030-01-01T00:00:00Z" }));
    const res = await refresh("token-owner");
    expect(res.status).toBe(200);
    expect(res.body.events).toEqual([EVENT]);
    expect(db.rows("trips")[0].itinerary_data).toMatchObject({ events: [EVENT], _events_source: "ticketmaster" });
    // Searched with the trip's own answers
    expect(mocks.eventsForTrip.mock.calls[0][0].country).toBe("Japan");
  });

  test("listings unavailable: an error, and the trip is left alone", async () => {
    db.rows("trips")[0].itinerary_data.events = [{ id: "old" }];
    mocks.eventsForTrip = vi.fn(async () => ({ events: [], source: "unavailable", checkedAt: "now" }));
    expect((await refresh("token-owner")).status).toBe(503);
    expect(db.rows("trips")[0].itinerary_data.events).toEqual([{ id: "old" }]);
  });

  test("checked in the last few minutes: returns what's there without searching again", async () => {
    Object.assign(db.rows("trips")[0].itinerary_data, { events: [EVENT], _events_source: "ticketmaster", _events_checked_at: new Date().toISOString() });
    mocks.eventsForTrip = vi.fn();
    const res = await refresh("token-owner");
    expect(res.body.events).toEqual([EVENT]);
    expect(mocks.eventsForTrip).not.toHaveBeenCalled();
  });
});

describe("POST /api/trip-pdf", () => {
  const pdf = (token) => request(app).post("/api/trip-pdf").set(auth(token)).send({ tripId: TRIP_ID });

  test("a travel partner's PDF leaves out the organizer's reservations and codes", async () => {
    const res = await pdf("token-member");
    expect(res.status).toBe(200);
    expect(mocks.pdfTrips).toHaveLength(1);
    expect(leaksSecrets(mocks.pdfTrips[0])).toEqual([]);
  });

  test("a partner's PDF never triggers Claude calls for missing food spots", async () => {
    await pdf("token-member");
    expect(mocks.addFoodSpots).not.toHaveBeenCalled();
  });

  test("the PDF is told the reader's home country, to name a home trip after its cities", async () => {
    await pdf("token-owner");
    expect(mocks.pdfOptions).toMatchObject({ homeCountry: null });
    const owner = { ...OWNER, user_metadata: { ...OWNER.user_metadata, home_country: "Japan" } };
    const users = USERS.map((u) => (u.id === OWNER.id ? owner : u));
    db.reset({ trips: [readyTrip()], trip_members: members(), trip_generations: [], profiles: [] }, { users, tokens: TOKENS });
    await pdf("token-owner");
    expect(mocks.pdfOptions.homeCountry).toBe("Japan");
  });

  test("the organizer's own PDF keeps their codes", async () => {
    db.rows("trip_food_spots").push({ trip_id: TRIP_ID, city: "Tokyo", spots: [{ name: "Saved" }], homebase: null, homebase_checked_at: "2030-01-01T00:00:00Z" });
    await pdf("token-owner");
    expect(leaksSecrets(mocks.pdfTrips[0])).not.toEqual([]);
  });
});

describe("POST /api/trips/:tripId/days/:dayKey/regenerate (issue #37)", () => {
  const regenerate = (token, dayKey = "d1", body = {}) =>
    request(app).post(`/api/trips/${TRIP_ID}/days/${dayKey}/regenerate`).set(token ? auth(token) : {}).send(body);

  test("the organizer gets a new plan for the day, saved on the trip", async () => {
    let seen;
    mocks.regenerateDay = async (input) => ((seen = input), { title: "New day", notes: ["Tip"], rainyDayBackup: null, markers: ["new_spot"], spots: { new_spot: { title: "New spot", coords: [1, 2] } } });
    const res = await regenerate("token-owner", "d1", { note: "  more food  " });
    expect(res.status).toBe(200);
    expect(seen).toMatchObject({ dayIndex: 0, note: "more food" });
    const saved = db.rows("trips")[0].itinerary_data;
    expect(saved.days[0]).toMatchObject({ title: "New day", markers: ["new_spot"], done: [] });
    expect(saved.spots).toEqual({ new_spot: { title: "New spot", coords: [1, 2] } });
    expect(res.body.days[0].title).toBe("New day");
  });

  test("an editor can re-plan a day too, with the organizer's profile needs (issue #38)", async () => {
    db.rows("trip_members").find((m) => m.id === "m-approved").role = "editor";
    db.rows("profiles").push({ id: "user-owner", accessibility_needs: ["wheelchair"], accessibility_notes: "" });
    let seen;
    mocks.regenerateDay = async (input) => ((seen = input), { title: "New day", notes: [], rainyDayBackup: null, markers: ["new_spot"], spots: { new_spot: { title: "New spot", coords: [1, 2] } } });
    expect((await regenerate("token-member")).status).toBe(200);
    expect(seen.traveler.needs).toEqual(["wheelchair"]);
  });

  test("only the organizer and editors, only days on the trip", async () => {
    mocks.regenerateDay = vi.fn();
    expect((await regenerate("token-member")).status).toBe(403);
    expect((await regenerate("token-pending")).status).toBe(404);
    expect((await regenerate()).status).toBe(401);
    expect((await regenerate("token-owner", "d99")).status).toBe(404);
    expect(mocks.regenerateDay).not.toHaveBeenCalled();
  });

  test("a failed attempt leaves the trip as it was", async () => {
    const before = structuredClone(db.rows("trips")[0].itinerary_data);
    mocks.regenerateDay = async () => {
      throw new Error("boom");
    };
    expect((await regenerate("token-owner")).status).toBe(502);
    expect(db.rows("trips")[0].itinerary_data).toEqual(before);
  });
});

describe("GET /api/places/search (issue #37)", () => {
  test("signed-in travelers search near a city", async () => {
    let args;
    mocks.searchPlaces = async (...a) => ((args = a), [{ title: "Fushimi Inari", address: "Kyoto", coords: [34.9, 135.7] }]);
    const res = await request(app).get("/api/places/search?q=fushimi&city=Kyoto&country=Japan").set(auth("token-owner"));
    expect(res.body.places[0].title).toBe("Fushimi Inari");
    expect(args.slice(0, 2)).toEqual(["fushimi", { city: "Kyoto", country: "Japan" }]);
  });

  test("needs an account, and ignores one-letter searches", async () => {
    expect((await request(app).get("/api/places/search?q=fushimi")).status).toBe(401);
    expect((await request(app).get("/api/places/search?q=f").set(auth("token-owner"))).body).toEqual({ places: [] });
  });
});

describe("GET /api/places/food-details (issue #158)", () => {
  test("signed-in travelers get a place's details, looked up once per place", async () => {
    const calls = [];
    mocks.foodPlaceDetails = async (...a) => (calls.push(a), { hours: "Mo-Su 11:00-22:00", website: null, phone: null, diet: [], features: [] });
    const path = "/api/places/food-details?name=Tsushima&lat=35.7116&lon=139.7972";
    const res = await request(app).get(path).set(auth("token-owner"));
    expect(res.body).toEqual({ details: { hours: "Mo-Su 11:00-22:00", website: null, phone: null, diet: [], features: [] } });
    expect(calls).toEqual([[{ name: "Tsushima", coords: [35.7116, 139.7972] }, "test-geoapify"]]);
    expect((await request(app).get(path).set(auth("token-member"))).body.details.hours).toBe("Mo-Su 11:00-22:00");
    expect(calls).toHaveLength(1);
  });

  test("needs an account, a name and real coordinates", async () => {
    expect((await request(app).get("/api/places/food-details?name=A&lat=1&lon=2")).status).toBe(401);
    expect((await request(app).get("/api/places/food-details?lat=1&lon=2").set(auth("token-owner"))).status).toBe(400);
    expect((await request(app).get("/api/places/food-details?name=A&lat=x&lon=2").set(auth("token-owner"))).status).toBe(400);
    expect((await request(app).get("/api/places/food-details?name=A&lat=91&lon=2").set(auth("token-owner"))).status).toBe(400);
  });
});
