// City photos for trip cards (issue #121).
//
// POST /api/city-images { places: [{ city, country }] } answers with a photo for each place:
//   { images: { "kyoto|japan": { hero, thumb, photographer, photographerUrl, sourceUrl } | null | { pending: true } } }
//
// A city is looked up on Pexels (free; https://www.pexels.com/api/) only the first time any
// trip goes there. The photo is copied into the public "city-images" bucket and remembered in
// the city_images table, so every later trip to that city reuses it without another lookup,
// and a photo removed from Pexels never breaks our cards. A city Pexels has nothing for is
// remembered as "none" for RETRY_NONE_DAYS. Without PEXELS_API_KEY nothing is looked up and
// the cards use the photos bundled in public/destinations, then a plain tile.
//
// Pexels allows 200 searches an hour, so each request looks up at most MAX_LOOKUPS_PER_REQUEST
// new cities and the server at most MAX_LOOKUPS_PER_HOUR; the rest come back { pending: true }
// for the browser to ask again a little later.
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { logger } from "./logger.js";
import { cityKey } from "../shared/cityKey.js";

export { cityKey };

export const CITY_IMAGE_BUCKET = "city-images";
export const MAX_PLACES = 30;
export const MAX_LOOKUPS_PER_REQUEST = 4;
export const MAX_LOOKUPS_PER_HOUR = 150;
export const RETRY_NONE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const PEXELS_SEARCH = "https://api.pexels.com/v1/search";

const clean = (s) => String(s || "").replace(/\s+/g, " ").trim().slice(0, 100);

// The best of Pexels' results: one whose description names the city, else the first
export function pickPhoto(photos, city) {
  const name = clean(city).split(",")[0].toLowerCase();
  const list = (photos || []).filter((p) => p?.src?.landscape && p?.src?.medium);
  return list.find((p) => name && String(p.alt || "").toLowerCase().includes(name)) || list[0] || null;
}

export function registerCityImageRoutes(app, { supabaseUrl, serviceKey, pexelsKey, requireUser, fetchImpl = fetch, now = () => Date.now() }) {
  const admin =
    supabaseUrl && serviceKey
      ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
      : null;
  const publicUrl = (path) => (path ? `${supabaseUrl}/storage/v1/object/public/${CITY_IMAGE_BUCKET}/${path}` : null);
  const inFlight = new Map(); // key -> Promise, so two cards for the same city share one lookup
  let lookups = []; // timestamps of recent Pexels searches

  const toImage = (row) =>
    row?.status === "ok"
      ? {
          hero: publicUrl(row.hero_path),
          thumb: publicUrl(row.thumb_path),
          photographer: row.photographer,
          photographerUrl: row.photographer_url,
          sourceUrl: row.source_url,
        }
      : null;

  async function download(url) {
    const res = await fetchImpl(url);
    if (!res.ok) throw new Error(`Photo download failed (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }

  async function lookUp({ key, city, country }) {
    const query = `${clean(city).replace(/,/g, " ")} ${clean(country)}`.trim();
    const url = `${PEXELS_SEARCH}?${new URLSearchParams({ query, orientation: "landscape", per_page: "8" })}`;
    const res = await fetchImpl(url, { headers: { Authorization: pexelsKey } });
    if (!res.ok) throw new Error(`Pexels search failed (${res.status})`);
    const photo = pickPhoto((await res.json()).photos, city);

    const row = { key, city: clean(city), country: clean(country), fetched_at: new Date(now()).toISOString() };
    if (!photo) {
      Object.assign(row, { status: "none", hero_path: null, thumb_path: null, photographer: null, photographer_url: null, source_url: null });
    } else {
      // A hashed folder name: city names can hold any character
      const folder = crypto.createHash("sha256").update(key).digest("hex").slice(0, 20);
      const [hero, thumb] = await Promise.all([download(photo.src.landscape), download(photo.src.medium)]);
      for (const [name, body] of [["hero.jpg", hero], ["thumb.jpg", thumb]]) {
        const { error } = await admin.storage
          .from(CITY_IMAGE_BUCKET)
          .upload(`${folder}/${name}`, body, { upsert: true, contentType: "image/jpeg", cacheControl: "31536000" });
        if (error) throw new Error(`Couldn't store the photo: ${error.message}`);
      }
      Object.assign(row, {
        status: "ok",
        hero_path: `${folder}/hero.jpg`,
        thumb_path: `${folder}/thumb.jpg`,
        photographer: clean(photo.photographer) || null,
        photographer_url: photo.photographer_url || null,
        source_url: photo.url || null,
      });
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
    if (lookups.length >= MAX_LOOKUPS_PER_HOUR) return false;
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
      else if (!pexelsKey) images[place.key] = null;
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
