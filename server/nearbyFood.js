// Food near each stop of a day (issue #158): the Food tab shows, for the day being viewed, a
// few places to eat close to every stop, in the day's order, with how far each is.
//
// How a stop's list is made:
//   1. One Claude call per day suggests places to eat near each of its stops (curated, with a
//      line on why, respecting the traveler's dietary needs).
//   2. Every suggestion is looked up on the map (Geoapify) within MAX_KM of its stop. Ones the
//      map can't find there are dropped, so nothing made up or far away gets through, and every
//      spot has a real distance.
//   3. A stop left with fewer than MIN_PER_STOP is topped up with real places to eat nearby from
//      Geoapify's Places API (no description; filtered by dietary needs where the map knows them).
// Each list is sorted by distance and cut to MAX_PER_STOP.
//
// Lists are saved per stop (itinerary_data.nearbyFood[stopKey]), so they follow the stop when a
// day is edited, and a new or regenerated stop simply has none until the day is opened again.
import Anthropic from "@anthropic-ai/sdk";
import { foodPlacesNearby, geocodePlace } from "./geoapify.js";
import { needsForPrompt } from "../shared/accessibility.js";
import { logger } from "./logger.js";
import { UserFacingError } from "./errors.js";

export const SUGGESTIONS_PER_STOP = 4;
export const MIN_PER_STOP = 3;
export const MAX_PER_STOP = 5;
export const MAX_KM = 1.5;
const MODEL = "claude-sonnet-5";

// Geoapify's Places API conditions for the dietary needs it knows about (a nut allergy it doesn't)
export const FOOD_CONDITIONS = { "Gluten-free": "gluten_free", Vegetarian: "vegetarian", Vegan: "vegan" };

export function distanceKm([lat1, lon1], [lat2, lon2]) {
  const rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

const validCoords = (c) => Array.isArray(c) && c.length === 2 && c.every(Number.isFinite);

export function buildPrompt({ stops, city, country, traveler }) {
  const dietary = needsForPrompt(traveler, { dietaryOnly: true });
  const dietaryBlock = dietary ? `\nThe traveler has dietary needs; every place must have good options for them:\n${dietary}\n` : "";
  const list = stops
    .map((s, i) => `${i + 1}. ${s.title}${s.address ? ` (${s.address})` : ""} at ${s.coords[0].toFixed(5)}, ${s.coords[1].toFixed(5)}`)
    .join("\n");
  return `A traveler is spending a day in ${city}${country ? `, ${country}` : ""}, visiting these stops in order:
${list}

For each stop, suggest ${SUGGESTIONS_PER_STOP} places to eat or grab a coffee within about a 10-minute walk of it
(under 1 km), good for a meal or a break around that visit. Mix sit-down meals and quick bites.
Only include places you're confident are real, still operating and really that close to the stop.
${dietaryBlock}
Respond with ONLY valid JSON (no markdown):

{
  "stops": [
    {
      "stop": 1,
      "spots": [
        {
          "name": "Place name",
          "cuisine": "Cuisine or type, e.g. Ramen, Cafe, Bakery",
          "price": "$ | $$ | $$$ | $$$$",
          "description": "One sentence on why it's worth going and what to order."
        }
      ]
    }
  ]
}`;
}

// { stopNumber (1-based): [spots] } from Claude's reply
export function parseSuggestions(message) {
  const text = message.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("No JSON object in AI response");
  const { stops } = JSON.parse(text.slice(start, end + 1));
  if (!Array.isArray(stops)) throw new Error("AI response is missing the stops list");
  const byStop = {};
  for (const entry of stops) {
    const n = Number(entry?.stop);
    if (Number.isInteger(n) && Array.isArray(entry.spots)) byStop[n] = entry.spots.filter((s) => s?.name);
  }
  return byStop;
}

async function askClaude({ stops, city, country, traveler, anthropicKey, signal, usage }) {
  const client = new Anthropic({ apiKey: anthropicKey });
  const message = await client.messages.create(
    {
      model: MODEL,
      max_tokens: 8000,
      output_config: { effort: "low" },
      messages: [{ role: "user", content: buildPrompt({ stops, city, country, traveler }) }],
    },
    { signal }
  );
  usage?.add(MODEL, message.usage);
  logger.info({ city, stops: stops.length, stopReason: message.stop_reason, usage: message.usage }, "Nearby food response");
  if (message.stop_reason === "max_tokens") throw new UserFacingError("The list got cut off. Please try again.");
  if (message.stop_reason === "refusal") throw new UserFacingError("The AI declined to suggest places for this day.");
  return parseSuggestions(message);
}

const nameKey = (name) => String(name).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

// Food lists for `stops` ([{ key, title, address, coords }], in the day's order):
// { [stopKey]: [{ name, cuisine, price?, description?, address, coords, km, source }] }.
// source is "ai" (Claude's pick, found on the map) or "map" (Geoapify's nearby places).
// Stops without coordinates get an empty list. Throws if Claude fails.
export async function foodNearStops({ stops, city, country, traveler, anthropicKey, geoapifyKey, signal, usage }) {
  const located = stops.filter((s) => validCoords(s.coords));
  const result = Object.fromEntries(stops.map((s) => [s.key, []]));
  if (!located.length) return result;

  const suggestions = await askClaude({ stops: located, city, country, traveler, anthropicKey, signal, usage });
  const conditions = [...new Set((traveler?.needs || []).map((n) => FOOD_CONDITIONS[n]).filter(Boolean))];

  await Promise.all(
    located.map(async (stop, i) => {
      const center = { lat: stop.coords[0], lon: stop.coords[1] };
      const picks = (suggestions[i + 1] || []).slice(0, SUGGESTIONS_PER_STOP);
      const found = await Promise.all(
        picks.map(async (spot) => {
          const match = geoapifyKey
            ? await geocodePlace({ name: spot.name, city, country }, center, geoapifyKey, { radius: MAX_KM * 1000 }).catch(() => null)
            : null;
          if (!match) return null;
          return { ...spot, address: match.address, coords: match.coords, source: "ai" };
        })
      );
      let list = found.filter(Boolean);

      if (list.length < MIN_PER_STOP && geoapifyKey) {
        const nearby = await foodPlacesNearby(stop.coords, geoapifyKey, { radius: 800, conditions }).catch(() => []);
        const have = new Set(list.map((s) => nameKey(s.name)));
        for (const place of nearby) {
          if (list.length >= MAX_PER_STOP) break;
          if (have.has(nameKey(place.name))) continue;
          have.add(nameKey(place.name));
          list.push({ ...place, source: "map" });
        }
      }

      result[stop.key] = list
        .map((s) => ({ ...s, km: Math.round(distanceKm(stop.coords, s.coords) * 100) / 100 }))
        .filter((s) => s.km <= MAX_KM)
        .sort((a, b) => a.km - b.km || (a.source === "ai" ? -1 : 1))
        .slice(0, MAX_PER_STOP);
    })
  );
  return result;
}
