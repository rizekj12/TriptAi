import { homebaseName } from "../shared/stays.js";
import { countryCode } from "../shared/countryFlags.js";
import { placePhoto } from "./placePhotos.js";
// Geoapify geocoding helpers (https://apidocs.geoapify.com/docs/geocoding/)
const GEOCODE_URL = "https://api.geoapify.com/v1/geocode/search";

// Only pin a place when the match is an actual venue or building, not a street or district
const PLACE_RESULT_TYPES = new Set(["amenity", "building"]);
const SEARCH_RADIUS_M = 30000;
// Free tier allows 5 requests/second, so start at most one request every 250ms (4/sec).
// Requests overlap; only their start times are spaced, and the spacing is shared by every caller.
const REQUEST_GAP_MS = 250;
let nextSlot = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function rateLimitedFetch(url) {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  nextSlot = Math.max(now, nextSlot) + REQUEST_GAP_MS;
  if (wait) await sleep(wait);
  return fetch(url);
}

async function rateLimitedFetchJson(url) {
  return (await rateLimitedFetch(url)).json();
}

// Center of a city as { lat, lon }, or null if Geoapify can't find it
// Searched only within the trip's country when it's one we know: otherwise "San José, Costa
// Rica" finds San Jose, California.
export async function geocodeCity(city, country, apiKey) {
  const result = await findCity(city, country, apiKey);
  return result ? { lat: result.lat, lon: result.lon } : null;
}

// The state or region a city is in, in English ("Catalonia"), or null if there isn't one or the
// lookup fails
export async function cityState(city, country, apiKey) {
  if (!city || !apiKey) return null;
  const result = await findCity(city, country, apiKey, "&lang=en").catch(() => null);
  return result?.state || null;
}

async function findCity(city, country, apiKey, options = "") {
  const text = [city, country].filter(Boolean).join(", ");
  const code = countryCode(country);
  const url =
    `${GEOCODE_URL}?text=${encodeURIComponent(text)}&type=city&format=json` +
    (code ? `&filter=countrycode:${code.toLowerCase()}` : "") +
    `${options}&apiKey=${apiKey}`;
  const data = await rateLimitedFetchJson(url);
  return data.results?.[0] || null;
}

// Words that describe a kind of place rather than which one, and come and go between how
// Claude and the map name it ("Yoshikawa Inn" / "Tempura Yoshikawa", "Senso-ji Temple" /
// "Sensō Ji")
const GENERIC_WORDS = new Set([
  "restaurant", "restaurants", "cafe", "coffee", "bakery", "bar", "inn", "dining", "shop", "store",
  "ramen", "sushi", "soba", "udon", "tempura", "temple", "shrine", "the", "of", "and", "de", "la", "le", "el",
]);

// Distinctive words of a place name: lowercase, accents removed, without generic words and
// without the city or country (`exclude`)
export function nameWords(name, exclude = []) {
  const words = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
  const skip = new Set(exclude.flatMap(words));
  return new Set(words(name).filter((w) => !GENERIC_WORDS.has(w) && !skip.has(w)));
}

// Whether the map's result is the place we asked for: every distinctive word of one name
// appears in the other ("% Arabica" for "Arabica Kyoto Higashiyama", "Omen" for "Omen
// (Ponta-cho)"). The geocoder's own confidence can't tell: it rated Hilton Kyoto 1.0 for
// "Ippudo Kyoto" and a different restaurant 1.0 for "Gion Karyo".
export function sameName(asked, found, exclude = []) {
  const a = nameWords(asked, exclude);
  const b = nameWords(found, exclude);
  if (!a.size || !b.size) return false;
  const within = (x, y) => [...x].every((w) => y.has(w));
  return within(a, b) || within(b, a);
}

// The venue or building called `name` in `city` within `radius` meters (default
// SEARCH_RADIUS_M) of `center` ({ lat, lon }), as { coords: [lat, lon], address }, or null
// when the map doesn't have it. Searched by name and city only: neighborhoods and street
// addresses from Claude make the search land on other places.
export async function geocodePlace({ name, city, country }, center, apiKey, { radius = SEARCH_RADIUS_M } = {}) {
  const near = `${center.lon},${center.lat}`;
  const text = [name, city, country].filter(Boolean).join(", ");
  const url =
    `${GEOCODE_URL}?text=${encodeURIComponent(text)}&format=json&limit=1` +
    `&filter=circle:${near},${radius}&bias=proximity:${near}&apiKey=${apiKey}`;
  const data = await rateLimitedFetchJson(url);
  const result = data.results?.[0];
  const match =
    result && PLACE_RESULT_TYPES.has(result.result_type) && sameName(name, result.name, [city, country]);
  return match ? { coords: [result.lat, result.lon], address: result.formatted } : null;
}

// Adds `coords` ([lat, lon], or null when there's no confident match) and `address` to each
// spot that hasn't been looked up yet. Spots that already have a `coords` key are left alone.
export async function locatePlaces(spots, { city, country }, apiKey) {
  const todo = spots.filter((s) => !("coords" in s));
  if (!apiKey || !todo.length) return spots;

  const center = await geocodeCity(city, country, apiKey).catch(() => null);
  if (!center) return spots;

  const located = new Map();
  await Promise.all(
    todo.map(async (spot) => {
      // A failed request (undefined) is retried next time; "not found" (null) is final
      const match = await geocodePlace({ name: spot.name, city, country }, center, apiKey).catch(() => undefined);
      if (match !== undefined) located.set(spot, match || { coords: null });
    })
  );

  return spots.map((s) => (located.has(s) ? { ...s, ...located.get(s) } : s));
}

const validCoords = (c) => Array.isArray(c) && c.length === 2 && c.every(Number.isFinite);

// Coordinates of the traveler's hotel or custom address in one city, as { type, name, coords },
// or null when they skipped it or it can't be pinned. Tries, in order:
//   1. coordinates saved in the questionnaire (hotel search result or validated address)
//   2. geocoding the address
//   3. for a hotel, a venue search by its name around the city
// `country` narrows the city for (3). Throws on a network error.
export async function locateHomebase(cityForm, apiKey, { country } = {}) {
  const { homebaseType, hotel, customAddress, customCoords, name: cityName } = cityForm || {};
  if (homebaseType !== "hotel" && homebaseType !== "custom") return null;
  const isHotel = homebaseType === "hotel";
  const homebase = (coords) => ({ type: homebaseType, name: homebaseName(cityForm), coords });

  const saved = isHotel ? hotel?.coords : customCoords;
  if (validCoords(saved)) return homebase(saved);

  const address = isHotel ? hotel?.address : customAddress;
  if (!apiKey) return null;
  if (address) {
    const url = `${GEOCODE_URL}?text=${encodeURIComponent(address)}&format=json&limit=1&apiKey=${apiKey}`;
    const result = (await rateLimitedFetchJson(url)).results?.[0];
    // Same bar as address validation: precise enough to pin, not just a country or state
    const precise =
      result && !["country", "state"].includes(result.result_type) && (result.rank?.confidence ?? 0) >= 0.4;
    if (precise) return homebase([result.lat, result.lon]);
  }

  if (isHotel && hotel?.name && cityName) {
    const center = await geocodeCity(cityName, country, apiKey);
    const match = center && (await geocodePlace({ name: hotel.name, city: cityName, country }, center, apiKey));
    if (match) return homebase(match.coords);
  }
  return null;
}

// Checks an address typed by a traveler: { valid, lat, lon, formatted }. Valid means precise
// enough to pin (not just a country or state) with the geocoder's confidence at least 0.4.
export async function checkAddress(address, apiKey) {
  const url = `${GEOCODE_URL}?text=${encodeURIComponent(address)}&format=json&apiKey=${apiKey}`;
  const result = (await rateLimitedFetchJson(url)).results?.[0];
  const confidence = result?.rank?.confidence ?? 0;
  const tooVague = !result || ["country", "state"].includes(result.result_type);
  return { valid: !tooVague && confidence >= 0.4, lat: result?.lat, lon: result?.lon, formatted: result?.formatted };
}

// locateHomebase for every city in a trip: { [city]: homebase | null }. Never throws; a city
// whose lookup failed is left out so it can be retried later.
export async function homebasesForTrip(formData, apiKey) {
  const entries = await Promise.all(
    (formData.cities || [])
      .filter((c) => c.name)
      .map(async (c) => [c.name, await locateHomebase(c, apiKey, { country: formData.country }).catch(() => undefined)])
  );
  return Object.fromEntries(entries.filter(([, homebase]) => homebase !== undefined));
}

// Static map image (JPEG Buffer) that zooms to fit its markers, or null on failure.
// markers: [{ coords: [lat, lon], label?: "1", hotel?: true }]
// https://apidocs.geoapify.com/docs/maps/static/
export async function staticMapImage(markers, apiKey, { width = 800, height = 420 } = {}) {
  const valid = markers.filter((m) => Array.isArray(m.coords) && m.coords.every(Number.isFinite));
  if (!apiKey || !valid.length) return null;

  const marker = valid
    .map((m) =>
      [
        `lonlat:${m.coords[1]},${m.coords[0]}`,
        "type:awesome",
        `color:${encodeURIComponent(m.hotel ? "#e5870a" : "#44605e")}`,
        m.hotel ? "icon:hotel" : `text:${m.label}`,
        "size:large",
      ].join(";")
    )
    .join("|");

  const url =
    `https://maps.geoapify.com/v1/staticmap?style=osm-bright&width=${width}&height=${height}` +
    `&scaleFactor=2&marker=${marker}&apiKey=${apiKey}`;
  try {
    const response = await rateLimitedFetch(url);
    return response.ok ? Buffer.from(await response.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

// Places matching what a traveler typed, near a city, for adding a stop to their itinerary
// (issue #37): up to `limit` of { title, address, coords }. Countries, regions and whole cities
// are left out; venues, buildings, streets and neighborhoods are kept. Throws on a network error.
const NOT_A_STOP = new Set(["country", "state", "county", "city", "postcode"]);
export async function searchPlaces(query, { city, country }, apiKey, { limit = 6 } = {}) {
  const center = city ? await geocodeCity(city, country, apiKey) : null;
  const near = center && `${center.lon},${center.lat}`;
  const text = [query, city, country].filter(Boolean).join(", ");
  const url =
    `${GEOCODE_URL}?text=${encodeURIComponent(text)}&format=json&limit=${limit + 4}` +
    (near ? `&filter=circle:${near},${SEARCH_RADIUS_M}&bias=proximity:${near}` : "") +
    `&apiKey=${apiKey}`;
  const data = await rateLimitedFetchJson(url);
  const seen = new Set();
  return (data.results || [])
    .filter((r) => !NOT_A_STOP.has(r.result_type) && Number.isFinite(r.lat) && Number.isFinite(r.lon))
    .map((r) => ({ title: r.name || r.address_line1 || r.formatted, address: r.formatted || "", coords: [r.lat, r.lon] }))
    .filter((p) => p.title && !seen.has(`${p.title}|${p.address}`) && seen.add(`${p.title}|${p.address}`))
    .slice(0, limit);
}

// Places to eat within `radius` meters of `coords` ([lat, lon]), closest first, from
// Geoapify's Places API (https://apidocs.geoapify.com/docs/places/): up to `limit` of
// { name, cuisine, address, coords }. Only named places. `conditions` narrows them, e.g.
// ["vegan"] (see FOOD_CONDITIONS). Throws on a network error.
const FOOD_CATEGORIES = "catering.restaurant,catering.cafe,catering.fast_food,catering.food_court";
export async function foodPlacesNearby(coords, apiKey, { radius = 800, limit = 8, conditions = [] } = {}) {
  const [lat, lon] = coords;
  const url =
    `https://api.geoapify.com/v2/places?categories=${FOOD_CATEGORIES}` +
    `&filter=circle:${lon},${lat},${radius}&bias=proximity:${lon},${lat}&limit=${limit + 4}` +
    (conditions.length ? `&conditions=${conditions.join(",")}` : "") +
    `&apiKey=${apiKey}`;
  const data = await rateLimitedFetchJson(url);
  const cuisine = (p) => {
    const raw = p.catering?.cuisine || p.datasource?.raw?.cuisine;
    if (raw) return String(raw).split(/[;,]/)[0].replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
    if ((p.categories || []).includes("catering.cafe")) return "Cafe";
    if ((p.categories || []).includes("catering.fast_food")) return "Quick bite";
    return "Restaurant";
  };
  return (data.features || [])
    .map((f) => f.properties || {})
    .filter((p) => p.name && Number.isFinite(p.lat) && Number.isFinite(p.lon))
    // The English name when the map has one ("Starbucks" rather than "スターバックス")
    .map((p) => ({
      name: p.name_international?.en || p.datasource?.raw?.["name:en"] || p.name,
      cuisine: cuisine(p),
      address: p.formatted || p.address_line2 || "",
      coords: [p.lat, p.lon],
    }))
    .slice(0, limit);
}

// Hours, contact and facilities for one place to eat (the Food map's details, issue #158),
// from OpenStreetMap via Geoapify's Places API: the named place within 80 m of `coords`
// ([lat, lon]) whose name matches `name` in any language the map has. Returns null when the
// map has no such place, otherwise { hours, website, phone, diet, features, photo }: strings,
// lists or null when the map doesn't say. `photo` (server/placePhotos.js) is from Wikimedia
// Commons, for the few places that link to one. Throws on a network error.
const DIET_LABELS = { vegan: "Vegan options", vegetarian: "Vegetarian options", gluten_free: "Gluten-free options", halal: "Halal", kosher: "Kosher" };
const FEATURE_LABELS = { takeaway: "Takeaway", delivery: "Delivery", outdoor_seating: "Outdoor seating", wheelchair: "Wheelchair accessible" };
const webUrl = (w) => {
  const url = String(w || "").trim();
  if (!url) return null;
  try {
    const parsed = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
};
// A hotel's website from the map (the hotel at `coords` called `name`), or null
export async function hotelWebsite({ name, coords }, apiKey) {
  const [lat, lon] = coords;
  const url =
    `https://api.geoapify.com/v2/places?categories=accommodation` +
    `&filter=circle:${lon},${lat},100&bias=proximity:${lon},${lat}&limit=10&apiKey=${apiKey}`;
  const data = await rateLimitedFetchJson(url);
  const names = (p) => [p.name, p.name_international?.en, p.datasource?.raw?.["name:en"]].filter(Boolean);
  const p = (data.features || []).map((f) => f.properties || {}).find((x) => names(x).some((n) => sameName(name, n)));
  return webUrl(p?.website || p?.contact?.website || p?.datasource?.raw?.website);
}

export async function foodPlaceDetails({ name, coords }, apiKey) {
  const [lat, lon] = coords;
  const url =
    `https://api.geoapify.com/v2/places?categories=catering` +
    `&filter=circle:${lon},${lat},80&bias=proximity:${lon},${lat}&limit=20&apiKey=${apiKey}`;
  const data = await rateLimitedFetchJson(url);
  const names = (p) => [p.name, p.name_international?.en, p.datasource?.raw?.["name:en"]].filter(Boolean);
  const p = (data.features || []).map((f) => f.properties || {}).find((x) => names(x).some((n) => sameName(name, n)));
  if (!p) return null;
  const pick = (obj, labels) => Object.keys(labels).filter((k) => obj?.[k] === true).map((k) => labels[k]);
  return {
    hours: p.opening_hours || null,
    website: webUrl(p.website),
    phone: p.contact?.phone ? String(p.contact.phone).split(";")[0].trim() : null,
    diet: pick(p.catering?.diet, DIET_LABELS),
    features: pick(p.facilities, FEATURE_LABELS),
    photo: p.wiki_and_media ? await placePhoto(p.wiki_and_media) : null,
  };
}
