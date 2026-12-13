// City photos (issue #121): looked up once per city, stored, then reused
import { describe, test, expect, beforeEach, vi } from "vitest";
import express from "express";
import request from "supertest";
import { db } from "./test/fakeSupabase.js";
import { USERS, TOKENS, OWNER, auth } from "./test/fixtures.js";

vi.mock("@supabase/supabase-js", async () => (await import("./test/fakeSupabase.js")).supabaseModule);
const { createGuards } = await import("./limits.js");
const { registerCityImageRoutes, cityKey, pickPhoto, MAX_LOOKUPS_PER_REQUEST, RETRY_NONE_DAYS } = await import("./cityImages.js");

const TOKEN = Object.keys(TOKENS).find((t) => TOKENS[t] === OWNER.id);
const photo = (alt, id = 1) => ({
  id,
  alt,
  url: `https://www.pexels.com/photo/${id}/`,
  photographer: "Ana Lens",
  photographer_url: "https://www.pexels.com/@ana",
  src: { landscape: `https://images.pexels.com/${id}/landscape.jpg`, medium: `https://images.pexels.com/${id}/medium.jpg` },
});

let searches;
let results;
let clock;
function fakeFetch(url) {
  if (String(url).startsWith("https://api.pexels.com/")) {
    searches.push(new URL(url).searchParams.get("query"));
    const query = new URL(url).searchParams.get("query");
    return Promise.resolve({ ok: true, json: async () => ({ photos: results[query] ?? [photo(`Streets of ${query}`)] }) });
  }
  return Promise.resolve({ ok: true, arrayBuffer: async () => new TextEncoder().encode(`bytes of ${url}`).buffer });
}

function makeApp({ pexelsKey = "pexels-key" } = {}) {
  const guards = createGuards({ supabaseUrl: "http://fake", anonKey: "anon", serviceKey: "service" });
  const app = express();
  app.use(express.json());
  app.use("/api", guards.identify);
  registerCityImageRoutes(app, {
    supabaseUrl: "http://fake",
    serviceKey: "service",
    pexelsKey,
    requireUser: guards.requireUser,
    fetchImpl: fakeFetch,
    now: () => clock,
  });
  return app;
}
const ask = (app, places, token = TOKEN) => request(app).post("/api/city-images").set(auth(token)).send({ places });

beforeEach(() => {
  db.reset({ city_images: [] }, { users: USERS, tokens: TOKENS });
  searches = [];
  results = {};
  clock = Date.parse("2026-12-12T12:00:00Z");
});

describe("POST /api/city-images", () => {
  test("needs a signed-in user", async () => {
    const res = await request(makeApp()).post("/api/city-images").send({ places: [{ city: "Kyoto", country: "Japan" }] });
    expect(res.status).toBe(401);
  });

  test("looks a new city up, stores its photo and credits the photographer", async () => {
    const res = await ask(makeApp(), [{ city: "Kyoto", country: "Japan" }]);
    expect(res.status).toBe(200);
    expect(searches).toEqual(["Kyoto Japan"]);
    const image = res.body.images["kyoto|japan"];
    expect(image).toMatchObject({
      hero: expect.stringMatching(/^http:\/\/fake\/storage\/v1\/object\/public\/city-images\/\w+\/hero\.jpg$/),
      thumb: expect.stringMatching(/\/thumb\.jpg$/),
      photographer: "Ana Lens",
      photographerUrl: "https://www.pexels.com/@ana",
      sourceUrl: "https://www.pexels.com/photo/1/",
    });
    const files = db.files("city-images");
    expect(Object.keys(files)).toHaveLength(2);
    expect(Object.values(files).map((f) => f.body.toString()).sort()).toEqual([
      "bytes of https://images.pexels.com/1/landscape.jpg",
      "bytes of https://images.pexels.com/1/medium.jpg",
    ]);
    expect(db.rows("city_images")).toEqual([expect.objectContaining({ key: "kyoto|japan", status: "ok" })]);
  });

  test("reuses a stored city with no new lookup, whatever the spelling", async () => {
    const app = makeApp();
    const first = await ask(app, [{ city: "Kyoto", country: "Japan" }]);
    const again = await ask(app, [{ city: "  kyoto ", country: "JAPAN" }]);
    expect(searches).toHaveLength(1);
    expect(again.body.images["kyoto|japan"]).toEqual(first.body.images["kyoto|japan"]);
  });

  test("shares one lookup between cards asking for the same city at once", async () => {
    const app = makeApp();
    await Promise.all([ask(app, [{ city: "Lisbon", country: "Portugal" }]), ask(app, [{ city: "Lisbon", country: "Portugal" }])]);
    expect(searches).toEqual(["Lisbon Portugal"]);
  });

  test("remembers a city with no photo, and tries again after a while", async () => {
    results["Nowhereville Narnia"] = [];
    const app = makeApp();
    const res = await ask(app, [{ city: "Nowhereville", country: "Narnia" }]);
    expect(res.body.images["nowhereville|narnia"]).toBeNull();
    await ask(app, [{ city: "Nowhereville", country: "Narnia" }]);
    expect(searches).toHaveLength(1);

    clock += (RETRY_NONE_DAYS + 1) * 24 * 60 * 60 * 1000;
    await ask(app, [{ city: "Nowhereville", country: "Narnia" }]);
    expect(searches).toHaveLength(2);
  });

  test(`looks up at most ${MAX_LOOKUPS_PER_REQUEST} new cities per request; the rest are pending`, async () => {
    const places = ["Paris", "Nice", "Lyon", "Lille", "Nantes", "Dijon"].map((city) => ({ city, country: "France" }));
    const res = await ask(makeApp(), places);
    const values = Object.values(res.body.images);
    expect(searches).toHaveLength(MAX_LOOKUPS_PER_REQUEST);
    expect(values.filter((v) => v?.pending)).toHaveLength(places.length - MAX_LOOKUPS_PER_REQUEST);
  });

  test("without a Pexels key, only stored photos are returned", async () => {
    db.reset(
      { city_images: [{ key: "rome|italy", city: "Rome", country: "Italy", status: "ok", hero_path: "r/hero.jpg", thumb_path: "r/thumb.jpg" }] },
      { users: USERS, tokens: TOKENS }
    );
    const res = await ask(makeApp({ pexelsKey: null }), [{ city: "Rome", country: "Italy" }, { city: "Milan", country: "Italy" }]);
    expect(searches).toEqual([]);
    expect(res.body.images["rome|italy"].hero).toBe("http://fake/storage/v1/object/public/city-images/r/hero.jpg");
    expect(res.body.images["milan|italy"]).toBeNull();
  });

  test("a failed lookup falls back without saving, so it's tried again next time", async () => {
    const app = makeApp();
    const failing = (url) => (String(url).includes("pexels.com/v1") ? Promise.resolve({ ok: false, status: 500 }) : fakeFetch(url));
    const guards = createGuards({ supabaseUrl: "http://fake", anonKey: "anon", serviceKey: "service" });
    const broken = express();
    broken.use(express.json());
    broken.use("/api", guards.identify);
    registerCityImageRoutes(broken, { supabaseUrl: "http://fake", serviceKey: "service", pexelsKey: "k", requireUser: guards.requireUser, fetchImpl: failing });
    const res = await ask(broken, [{ city: "Oslo", country: "Norway" }]);
    expect(res.status).toBe(200);
    expect(res.body.images["oslo|norway"]).toBeNull();
    expect(db.rows("city_images")).toEqual([]);
    await ask(app, [{ city: "Oslo", country: "Norway" }]);
    expect(db.rows("city_images")).toHaveLength(1);
  });
});

describe("helpers", () => {
  test("cityKey ignores case and spacing", () => {
    expect(cityKey(" Denver,  CO ", "United States")).toBe("denver, co|united states");
  });
  test("pickPhoto prefers a photo whose description names the city", () => {
    expect(pickPhoto([photo("A beach", 1), photo("Old town of Porto at dusk", 2)], "Porto").id).toBe(2);
    expect(pickPhoto([photo("A beach", 1)], "Porto").id).toBe(1);
    expect(pickPhoto([], "Porto")).toBeNull();
  });
});
