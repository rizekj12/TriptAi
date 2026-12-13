// City photos for trip cards (issue #121).
//
// POST /api/city-images { places: [{ city, country }] } answers with a photo for each place:
//   { images: { "kyoto|japan": { hero, thumb, photographer, photographerUrl, sourceUrl } | null | { pending: true } } }
//
// A city is looked up on Unsplash (free; https://unsplash.com/developers) only the first time
// any trip goes there, and remembered in the city_images table, so every later trip to that
// city reuses it without another lookup. A city Unsplash has nothing for is remembered as
// "none" for RETRY_NONE_DAYS. Without UNSPLASH_ACCESS_KEY nothing is looked up and the cards use
// the photos bundled in public/destinations, then a plain tile.
//
// Unsplash's API terms (https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines):
//   * show their image links (images.unsplash.com), not copies, so we store links, not files;
//   * tell Unsplash when a photo is used (its download_location), once, when we pick it;
//   * credit the photographer and Unsplash with links (the browser does that, see UTM below).
//
// A new Unsplash app ("demo") gets 50 searches an hour, a production-approved one 5,000. Each
// request looks up at most MAX_LOOKUPS_PER_REQUEST new cities and the server at most
// UNSPLASH_HOURLY_LIMIT (default 45); the rest come back { pending: true } for the browser to
// ask again a little later.
import { createClient } from "@supabase/supabase-js";
import { logger } from "./logger.js";
import { cityKey } from "../shared/cityKey.js";

export { cityKey };

export const MAX_PLACES = 30;
export const MAX_LOOKUPS_PER_REQUEST = 4;
export const DEFAULT_HOURLY_LIMIT = 45;
export const RETRY_NONE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const UNSPLASH_API = "https://api.unsplash.com";
// Unsplash asks for these on every link back to them
export const UTM = "utm_source=triptai&utm_medium=referral";

const clean = (s) => String(s || "").replace(/\s+/g, " ").trim().slice(0, 100);
const withParams = (url, params) => `${url}${url.includes("?") ? "&" : "?"}${params}`;

// The best of Unsplash's results: one whose description names the city, else the first
export function pickPhoto(photos, city) {
  const name = clean(city).split(",")[0].toLowerCase();
  const list = (photos || []).filter((p) => p?.urls?.raw);
  const text = (p) => `${p.alt_description || ""} ${p.description || ""}`.toLowerCase();
  return list.find((p) => name && text(p).includes(name)) || list[0] || null;
}

export function registerCityImageRoutes(app, { supabaseUrl, serviceKey, unsplashKey, hourlyLimit = DEFAULT_HOURLY_LIMIT, requireUser, fetchImpl = fetch, now = () => Date.now() }) {
  const admin =
    supabaseUrl && serviceKey
      ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
      : null;
  const unsplash = (url) => fetchImpl(url, { headers: { Authorization: `Client-ID ${unsplashKey}`, "Accept-Version": "v1" } });
  const inFlight = new Map(); // key -> Promise, so two cards for the same city share one lookup
  let lookups = []; // timestamps of recent Unsplash searches

  const toImage = (row) =>
    row?.status === "ok"
      ? {
          hero: row.hero_url,
          thumb: row.thumb_url,
          photographer: row.photographer,
          photographerUrl: row.photographer_url,
          sourceUrl: row.source_url,
        }
      : null;

  async function lookUp({ key, city, country }) {
    const query = `${clean(city).replace(/,/g, " ")} ${clean(country)}`.trim();
    const res = await unsplash(`${UNSPLASH_API}/search/photos?${new URLSearchParams({ query, orientation: "landscape", per_page: "10", content_filter: "high" })}`);
    if (!res.ok) throw new Error(`Unsplash search failed (${res.status})`);
    const photo = pickPhoto((await res.json()).results, city);

    const row = { key, city: clean(city), country: clean(country), fetched_at: new Date(now()).toISOString() };
    if (!photo) {
      Object.assign(row, { status: "none", hero_url: null, thumb_url: null, photographer: null, photographer_url: null, source_url: null });
    } else {
      Object.assign(row, {
        status: "ok",
        hero_url: withParams(photo.urls.raw, "w=1200&h=630&fit=crop&auto=format&q=75"),
        thumb_url: withParams(photo.urls.raw, "w=400&h=300&fit=crop&auto=format&q=70"),
        photographer: clean(photo.user?.name) || null,
        photographer_url: photo.user?.links?.html ? withParams(photo.user.links.html, UTM) : null,
        source_url: photo.links?.html ? withParams(photo.links.html, UTM) : null,
      });
      // Counts the photo as used, as Unsplash asks; it doesn't matter if this fails
      if (photo.links?.download_location) {
        unsplash(photo.links.download_location).catch(() => {});
      }
    }
    const { error } = await admin.from("city_images").upsert(row, { onConflict: "key" });
    if (error) throw new Error(`Couldn't save the city photo: ${error.message}`);
    return row;
  }

  // The lookup for this place, sharing one already running for the same city
  function lookUpOnce(place) {
    if (!inFlight.has(place.key)) {
      inFlight.set(
        place.key,
        lookUp(place)
          .catch((err) => {
            logger.warn({ err, city: place.city, country: place.country }, "City photo lookup failed");
            return null;
          })
          .finally(() => inFlight.delete(place.key))
      );
    }
    return inFlight.get(place.key);
  }

  function takeLookup() {
    const hourAgo = now() - 60 * 60 * 1000;
    lookups = lookups.filter((t) => t > hourAgo);
    if (lookups.length >= hourlyLimit) return false;
    lookups.push(now());
    return true;
  }

  app.post("/api/city-images", requireUser, async (req, res) => {
    const places = [];
    for (const p of Array.isArray(req.body?.places) ? req.body.places : []) {
      if (!clean(p?.city)) continue;
      const key = cityKey(p.city, p.country);
      if (!places.some((x) => x.key === key)) places.push({ key, city: p.city, country: p.country || "" });
    }
    if (places.length > MAX_PLACES) return res.status(400).json({ error: `At most ${MAX_PLACES} places at a time` });
    if (!admin || !places.length) return res.json({ images: Object.fromEntries(places.map((p) => [p.key, null])) });

    const { data: rows, error } = await admin.from("city_images").select("*").in("key", places.map((p) => p.key));
    if (error) {
      logger.warn({ err: error }, "Couldn't read city photos");
      return res.json({ images: Object.fromEntries(places.map((p) => [p.key, null])) });
    }
    const saved = new Map(rows.map((r) => [r.key, r]));

    const images = {};
    const toLookUp = [];
    for (const place of places) {
      const row = saved.get(place.key);
      const stale = row?.status === "none" && now() - Date.parse(row.fetched_at) > RETRY_NONE_DAYS * DAY_MS;
      if (row && !stale) images[place.key] = toImage(row);
      else if (!unsplashKey) images[place.key] = null;
      else toLookUp.push(place);
    }

    await Promise.all(
      toLookUp.map(async (place, i) => {
        if (inFlight.has(place.key) || (i < MAX_LOOKUPS_PER_REQUEST && takeLookup())) {
          images[place.key] = toImage(await lookUpOnce(place)) ?? null;
        } else {
          images[place.key] = { pending: true };
        }
      })
    );
    res.json({ images });
  });
}
