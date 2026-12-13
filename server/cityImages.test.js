// City photos (issue #121): looked up once per city on Unsplash, remembered, then reused
import { describe, test, expect, beforeEach, vi } from "vitest";
import express from "express";
import request from "supertest";
import { db } from "./test/fakeSupabase.js";
import { USERS, TOKENS, OWNER, auth } from "./test/fixtures.js";

vi.mock("@supabase/supabase-js", async () => (await import("./test/fakeSupabase.js")).supabaseModule);
const { createGuards } = await import("./limits.js");
const { registerCityImageRoutes, cityKey, pickPhoto, MAX_LOOKUPS_PER_REQUEST, RETRY_NONE_DAYS } = await import("./cityImages.js");

const TOKEN = Object.keys(TOKENS).find((t) => TOKENS[t] === OWNER.id);
const photo = (alt, id = "abc") => ({
  id,
  alt_description: alt,
  urls: { raw: `https://images.unsplash.com/photo-${id}?ixid=x` },
  links: { html: `https://unsplash.com/photos/${id}`, download_location: `https://api.unsplash.com/photos/${id}/download?ixid=x` },
  user: { name: "Ana Lens", links: { html: "https://unsplash.com/@ana" } },
});

let calls; // every Unsplash request: { url, headers }
let results; // query -> results, else one photo per query
let failSearch;
let clock;
function fakeFetch(url, { headers } = {}) {
  calls.push({ url: String(url), headers });
  const u = new URL(url);
  if (u.pathname === "/search/photos") {
    if (failSearch) return Promise.resolve({ ok: false, status: 500 });
    const query = u.searchParams.get("query");
    return Promise.resolve({ ok: true, json: async () => ({ results: results[query] ?? [photo(`Streets of ${query}`)] }) });
  }
  return Promise.resolve({ ok: true, json: async () => ({}) });
}
const searches = () => calls.filter((c) => c.url.includes("/search/photos")).map((c) => new URL(c.url).searchParams.get("query"));

function makeApp({ unsplashKey = "access-key", hourlyLimit } = {}) {
  const guards = createGuards({ supabaseUrl: "http://fake", anonKey: "anon", serviceKey: "service" });
  const app = express();
  app.use(express.json());
  app.use("/api", guards.identify);
  registerCityImageRoutes(app, {
    supabaseUrl: "http://fake",
    serviceKey: "service",
    unsplashKey,
    hourlyLimit,
    requireUser: guards.requireUser,
    fetchImpl: fakeFetch,
    now: () => clock,
  });
  return app;
}
const ask = (app, places, token = TOKEN) => request(app).post("/api/city-images").set(auth(token)).send({ places });

beforeEach(() => {
  db.reset({ city_images: [] }, { users: USERS, tokens: TOKENS });
  calls = [];
  results = {};
  failSearch = false;
  clock = Date.parse("2026-12-12T12:00:00Z");
});

describe("POST /api/city-images", () => {
  test("needs a signed-in user", async () => {
    const res = await request(makeApp()).post("/api/city-images").send({ places: [{ city: "Kyoto", country: "Japan" }] });
    expect(res.status).toBe(401);
  });

  test("looks a new city up, keeps Unsplash's sized links and credits the photographer", async () => {
    const res = await ask(makeApp(), [{ city: "Kyoto", country: "Japan" }]);
    expect(res.status).toBe(200);
    expect(searches()).toEqual(["Kyoto Japan"]);
    expect(calls[0].headers.Authorization).toBe("Client-ID access-key");
    expect(res.body.images["kyoto|japan"]).toEqual({
      hero: "https://images.unsplash.com/photo-abc?ixid=x&w=1200&h=630&fit=crop&auto=format&q=75",
      thumb: "https://images.unsplash.com/photo-abc?ixid=x&w=400&h=300&fit=crop&auto=format&q=70",
      photographer: "Ana Lens",
      photographerUrl: "https://unsplash.com/@ana?utm_source=triptai&utm_medium=referral",
      sourceUrl: "https://unsplash.com/photos/abc?utm_source=triptai&utm_medium=referral",
    });
    expect(db.rows("city_images")).toEqual([expect.objectContaining({ key: "kyoto|japan", status: "ok" })]);
  });

  test("tells Unsplash the photo was used, once", async () => {
    const app = makeApp();
    await ask(app, [{ city: "Kyoto", country: "Japan" }]);
    await ask(app, [{ city: "Kyoto", country: "Japan" }]);
    expect(calls.filter((c) => c.url.includes("/download"))).toEqual([
      { url: "https://api.unsplash.com/photos/abc/download?ixid=x", headers: expect.objectContaining({ Authorization: "Client-ID access-key" }) },
    ]);
  });

  test("reuses a stored city with no new lookup, whatever the spelling", async () => {
    const app = makeApp();
    const first = await ask(app, [{ city: "Kyoto", country: "Japan" }]);
    const again = await ask(app, [{ city: "  kyoto ", country: "JAPAN" }]);
    expect(searches()).toHaveLength(1);
    expect(again.body.images["kyoto|japan"]).toEqual(first.body.images["kyoto|japan"]);
  });

  test("shares one lookup between cards asking for the same city at once", async () => {
    const app = makeApp();
    await Promise.all([ask(app, [{ city: "Lisbon", country: "Portugal" }]), ask(app, [{ city: "Lisbon", country: "Portugal" }])]);
    expect(searches()).toEqual(["Lisbon Portugal"]);
  });

  test("remembers a city with no photo, and tries again after a while", async () => {
    results["Nowhereville Narnia"] = [];
    const app = makeApp();
    const res = await ask(app, [{ city: "Nowhereville", country: "Narnia" }]);
    expect(res.body.images["nowhereville|narnia"]).toBeNull();
    await ask(app, [{ city: "Nowhereville", country: "Narnia" }]);
    expect(searches()).toHaveLength(1);

    clock += (RETRY_NONE_DAYS + 1) * 24 * 60 * 60 * 1000;
    await ask(app, [{ city: "Nowhereville", country: "Narnia" }]);
    expect(searches()).toHaveLength(2);
  });

  test(`looks up at most ${MAX_LOOKUPS_PER_REQUEST} new cities per request; the rest are pending`, async () => {
    const places = ["Paris", "Nice", "Lyon", "Lille", "Nantes", "Dijon"].map((city) => ({ city, country: "France" }));
    const res = await ask(makeApp(), places);
    expect(searches()).toHaveLength(MAX_LOOKUPS_PER_REQUEST);
    expect(Object.values(res.body.images).filter((v) => v?.pending)).toHaveLength(places.length - MAX_LOOKUPS_PER_REQUEST);
  });

  test("stays under the hourly limit, then looks up again the next hour", async () => {
    const app = makeApp({ hourlyLimit: 2 });
    const res = await ask(app, ["Paris", "Nice", "Lyon"].map((city) => ({ city, country: "France" })));
    expect(searches()).toHaveLength(2);
    expect(res.body.images["lyon|france"]).toEqual({ pending: true });

    clock += 61 * 60 * 1000;
    await ask(app, [{ city: "Lyon", country: "France" }]);
    expect(searches()).toHaveLength(3);
  });

  test("without an Unsplash key, only stored photos are returned", async () => {
    db.reset(
      { city_images: [{ key: "rome|italy", city: "Rome", country: "Italy", status: "ok", hero_url: "https://images.unsplash.com/r", thumb_url: "https://images.unsplash.com/r-t" }] },
      { users: USERS, tokens: TOKENS }
    );
    const res = await ask(makeApp({ unsplashKey: null }), [{ city: "Rome", country: "Italy" }, { city: "Milan", country: "Italy" }]);
    expect(calls).toEqual([]);
    expect(res.body.images["rome|italy"].hero).toBe("https://images.unsplash.com/r");
    expect(res.body.images["milan|italy"]).toBeNull();
  });

  test("a failed lookup falls back without saving, so it's tried again next time", async () => {
    const app = makeApp();
    failSearch = true;
    const res = await ask(app, [{ city: "Oslo", country: "Norway" }]);
    expect(res.status).toBe(200);
    expect(res.body.images["oslo|norway"]).toBeNull();
    expect(db.rows("city_images")).toEqual([]);

    failSearch = false;
    await ask(app, [{ city: "Oslo", country: "Norway" }]);
    expect(db.rows("city_images")).toHaveLength(1);
  });
});

describe("helpers", () => {
  test("cityKey ignores case and spacing", () => {
    expect(cityKey(" Denver,  CO ", "United States")).toBe("denver, co|united states");
  });
  test("pickPhoto prefers a photo whose description names the city", () => {
    expect(pickPhoto([photo("A beach", "1"), photo("Old town of Porto at dusk", "2")], "Porto").id).toBe("2");
    expect(pickPhoto([photo("A beach", "1")], "Porto").id).toBe("1");
    expect(pickPhoto([], "Porto")).toBeNull();
  });
});
