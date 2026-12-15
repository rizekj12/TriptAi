// Food near a day's stops (issue #158): who may look them up, that only stops without a list
// are asked for, and that lists of removed stops are dropped
import { describe, test, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import { db } from "./test/fakeSupabase.js";
import { USERS, TOKENS, TRIP_ID, auth, readyTrip, members } from "./test/fixtures.js";

vi.mock("@supabase/supabase-js", async () => (await import("./test/fakeSupabase.js")).supabaseModule);
const { registerDayFoodRoutes } = await import("./dayFood.js");

const foodNearStops = vi.fn();
const app = express();
app.use(express.json());
registerDayFoodRoutes(app, { supabaseUrl: "http://fake", serviceKey: "service", anthropicKey: "k", geoapifyKey: "g", foodNearStops });

const ask = (token, dayKey = "d1") => request(app).post(`/api/trips/${TRIP_ID}/days/${dayKey}/food`).set(auth(token));
const ramen = { name: "Ramen Ya", cuisine: "Ramen", coords: [35.711, 139.79], km: 0.1, source: "ai" };
const itinerary = () => db.rows("trips")[0].itinerary_data;

beforeEach(() => {
  foodNearStops.mockReset().mockImplementation(async ({ stops }) => Object.fromEntries(stops.map((s) => [s.key, [ramen]])));
  db.reset(
    {
      trips: [
        readyTrip({
          days: [{ key: "d1", date: "Day 1 (Tokyo)", city: "Tokyo", title: "Arrival", markers: ["s1", "s2"], notes: [] }],
          spots: { s1: { title: "Senso-ji", coords: [35.71, 139.79] }, s2: { title: "Skytree", coords: [35.71, 139.81] } },
        }),
      ],
      trip_members: members(),
      profiles: [],
    },
    { users: USERS, tokens: TOKENS }
  );
});

describe("POST /api/trips/:tripId/days/:dayKey/food", () => {
  test("the organizer gets lists for the day's stops, saved on the trip", async () => {
    const res = await ask("token-owner");
    expect(res.status).toBe(200);
    expect(foodNearStops).toHaveBeenCalledWith(
      expect.objectContaining({
        city: "Tokyo",
        country: "Japan",
        stops: [
          { key: "s1", title: "Senso-ji", address: undefined, coords: [35.71, 139.79] },
          { key: "s2", title: "Skytree", address: undefined, coords: [35.71, 139.81] },
        ],
      })
    );
    expect(res.body.nearbyFood.s1.spots).toEqual([ramen]);
    expect(itinerary().nearbyFood.s2.spots).toEqual([ramen]);
  });

  test("only stops without a list are looked up; nothing to do means no AI call", async () => {
    db.rows("trips")[0].itinerary_data.nearbyFood = { s1: { spots: [ramen], at: "2030-01-01" } };
    await ask("token-owner");
    expect(foodNearStops.mock.calls[0][0].stops.map((s) => s.key)).toEqual(["s2"]);

    foodNearStops.mockClear();
    const again = await ask("token-owner");
    expect(again.status).toBe(200);
    expect(foodNearStops).not.toHaveBeenCalled();
  });

  test("lists of stops that were removed from the itinerary are dropped", async () => {
    db.rows("trips")[0].itinerary_data.nearbyFood = { gone: { spots: [ramen], at: "2030-01-01" } };
    await ask("token-owner");
    expect(Object.keys(itinerary().nearbyFood).sort()).toEqual(["s1", "s2"]);
  });

  test("editors can, members and strangers can't", async () => {
    expect((await ask("token-member")).status).toBe(403);
    expect((await ask("token-stranger")).status).toBe(404);
    expect((await ask("token-pending")).status).toBe(404);
    expect((await request(app).post(`/api/trips/${TRIP_ID}/days/d1/food`)).status).toBe(401);
    expect(foodNearStops).not.toHaveBeenCalled();

    db.rows("trip_members").find((m) => m.id === "m-approved").role = "editor";
    expect((await ask("token-member")).status).toBe(200);
  });

  test("an unknown day is a 404, and a failure isn't saved", async () => {
    expect((await ask("token-owner", "nope")).status).toBe(404);
    foodNearStops.mockRejectedValue(new Error("boom"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await ask("token-owner")).status).toBe(502);
    expect(itinerary().nearbyFood).toBeUndefined();
  });
});
