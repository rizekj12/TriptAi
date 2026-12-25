// The AI trip-planning chat (issue #113), shared by the server and the browser.
//
// The browser keeps the questionnaire's question list and its controls (date pickers,
// choices...). When the traveler types instead of tapping, the server asks Claude for a reply
// and for the trip details it understood (INTAKE_RESPONSE_SCHEMA). applyIntakeUpdates() is the
// only way those details reach the trip: each one is checked here, so the AI can never put
// anything into a trip that the questionnaire's own controls couldn't.
import { COUNTRIES, DESTINATION_ALIASES } from "./countriesAndCities.js";
import { tripLengthDays, MAX_TRIP_DAYS } from "./tripLength.js";
import { staySummary } from "./stays.js";
import {
  normalizePreferences, answered, preferenceSummary, PLAN_DETAIL, GROUP_TYPES, CURRENCIES, INTERESTS, DINING_STYLES,
  LODGING_TYPES, AREA_VIBES, TRANSPORT_MODES, LANGUAGE_COMFORT, OCCASIONS, WEATHER,
} from "./tripPreferences.js";

// ---- Limits (enforced by the server; the browser shows them) ----
export const MAX_CHAT_TEXT = 500; // characters in one typed message
export const CHAT_TURN_LIMIT = 40; // typed messages the AI answers in one trip's chat
export const CHAT_WRAP_UP_AT = 30; // from here the AI is asked to wrap up
export const DAILY_CHAT_TURNS = 150; // typed messages per account per rolling 24 hours
export const DAILY_CHAT_TOKENS = 1_500_000; // backstop on tokens per account per 24 hours
export const OFF_TOPIC_LIMIT = 3; // off-topic messages in a row before typing pauses
export const MAX_CITIES = 6;

export const TRAVEL_STYLE_IDS = ["early_bird", "night_owl", "flexible"];
export const VACATION_TYPE_IDS = ["relaxation", "adventure", "constant", "balanced"];
const HOMEBASE_TYPES = ["hotel", "custom", "skip"];
// What Claude can say about a stay: a custom place is an Airbnb/rental or friends/family
const STAYS = ["hotel", "rental", "friends", "skip"];
export const MAX_HOTEL_IDEAS = 3;

const ids = (list) => list.map(([id]) => id);
const str = { type: "string" };
const int = { type: "integer" };
// "" means "not given" (the API allows only a few nullable fields in a schema, so the response
// has none: "", 0 and [] stand for "not given", and fromResponse() turns them into nulls)
const pick = (values) => ({ type: "string", enum: ["", ...values] });
const yesNo = pick(["yes", "no"]);
const obj = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const list = (items) => ({ type: "array", items });

// What Claude answers each turn. A trip detail is "not given" ("", 0 or []) unless the
// traveler's messages give it.
// The trip details come first, so the reply is written knowing what was just filled in.
export const INTAKE_RESPONSE_SCHEMA = obj({
  updates: obj({
    plan_detail: pick(PLAN_DETAIL),
    country: str,
    cities: list(obj({ name: str, check_in: str, check_out: str, stay: pick(STAYS), hotel: str, hotel_address: str })),
    travel_style: pick(TRAVEL_STYLE_IDS),
    vacation_type: pick(VACATION_TYPE_IDS),
    group_type: pick(ids(GROUP_TYPES)),
    travelers: obj({ kids: int, teens: int, adults: int, seniors: int }),
    pets: yesNo,
    budget: obj({ min: int, max: int, per: { type: "string", enum: ["total", "day"] }, currency: { type: "string", enum: CURRENCIES } }),
    interests: list(obj({ id: { type: "string", enum: ids(INTERESTS) }, weight: int })),
    must_do: str,
    avoid: str,
    dining_style: pick(ids(DINING_STYLES)),
    food_adventure: int,
    food_experiences: yesNo,
    structure: int,
    open_afternoons: yesNo,
    touristy: int,
    lodging_type: pick(ids(LODGING_TYPES)),
    area_vibe: pick(ids(AREA_VIBES)),
    transport: list({ type: "string", enum: ids(TRANSPORT_MODES) }),
    max_walking: int,
    day_trips: yesNo,
    language: pick(ids(LANGUAGE_COMFORT)),
    occasion: obj({ type: pick(ids(OCCASIONS)), note: str }),
    weather: list({ type: "string", enum: ids(WEATHER) }),
    arrival_time: str,
    departure_time: str,
    home_airport: str,
  }),
  on_topic: { type: "boolean" },
  // Their message says the question the app just asked (the first topic in its list) doesn't
  // apply or they'd skip it ("we're driving" to the flights question)
  skips_current: { type: "boolean" },
  reply: str,
  choices: list(str),
  // Hotels suggested in this reply: the app shows each with its address and links, to choose
  hotel_ideas: obj({ city: str, names: list(str) }),
});

// Claude's `updates` with "not given" values ("", 0, [], all-zero travelers or budget) as
// null, and "yes"/"no" as booleans: the form applyIntakeUpdates() takes
export function fromResponse(updates) {
  const u = updates && typeof updates === "object" ? updates : {};
  const out = {};
  for (const [key, value] of Object.entries(u)) {
    if (value === "" || value === 0 || (Array.isArray(value) && !value.length)) out[key] = null;
    else if (value === "yes" || value === "no") out[key] = value === "yes";
    else out[key] = value;
  }
  if (u.travelers && !Object.values(u.travelers).some(Boolean)) out.travelers = null;
  if (u.budget && !u.budget.min && !u.budget.max) out.budget = null;
  else if (u.budget) out.budget = { ...u.budget, min: u.budget.min || null, max: u.budget.max || null };
  if (u.occasion && !u.occasion.type && !String(u.occasion.note || "").trim()) out.occasion = null;
  if (Array.isArray(u.cities)) {
    out.cities = u.cities.length
      ? u.cities.map((c) => ({
          name: c?.name,
          check_in: c?.check_in || null,
          check_out: c?.check_out || null,
          stay: c?.stay || null,
          hotel: cleanText(c?.hotel, 120) || null,
          hotel_address: cleanText(c?.hotel_address, 300) || null,
        }))
      : null;
  }
  return out;
}

// The country in our list that `name` means, aliases included ("japan", "USA", "Bali"), or
// null. Matched like the destination picker (src/utils/destinationSearch.js): without case,
// accents or periods.
const normalize = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\./g, "").toLowerCase().trim();
const COUNTRY_TERMS = COUNTRIES.map((name) => [name, [normalize(name), ...(DESTINATION_ALIASES[name] || []).map(normalize)]]);
export function matchCountry(name) {
  const q = normalize(name);
  return q ? COUNTRY_TERMS.find(([, terms]) => terms.includes(q))?.[0] ?? null : null;
}

const blankCity = () => ({
  name: "", checkIn: "", checkOut: "", homebaseType: null, hotel: { name: "", address: "" }, customAddress: "",
  hotelAddressStatus: "idle", customAddressStatus: "idle",
});
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const cleanText = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

// Preferences the AI may answer: [its name in the response, the questionnaire's key, how to
// turn its value into the questionnaire's]
const PREFERENCE_UPDATES = [
  ["group_type", "groupType"],
  ["travelers", "travelers"],
  ["budget", "budget", (v) => ({ min: v.min ?? "", max: v.max ?? "", per: v.per, currency: v.currency })],
  ["interests", "interests", (v) => Object.fromEntries(v.map((i) => [i.id, i.weight]))],
  ["must_do", "mustDo"],
  ["avoid", "avoid"],
  ["dining_style", "diningStyle"],
  ["food_adventure", "foodAdventure"],
  ["structure", "structure"],
  ["touristy", "touristy"],
  ["lodging_type", "lodgingType"],
  ["area_vibe", "areaVibe"],
  ["transport", "transport"],
  ["max_walking", "maxWalking"],
  ["day_trips", "dayTrips"],
  ["language", "language"],
  ["occasion", "occasion", (v) => ({ type: v.type || "other", note: v.note || "" })],
  ["weather", "weather"],
  ["arrival_time", "arrivalTime"],
  ["departure_time", "departureTime"],
  ["home_airport", "homeAirport"],
];
const FLAG_UPDATES = [["pets", "pets"], ["open_afternoons", "openAfternoons"], ["food_experiences", "foodExperiences"]];

// Applies the AI's `updates` to `formData` (the questionnaire's form), keeping only values the
// questionnaire itself would accept. `today` ("YYYY-MM-DD"): dates before it are ignored.
// Returns { formData, changed: [names of what changed], problems: ["too_long" | "past_dates" | ...] }.
export function applyIntakeUpdates(formData, updates, { today } = {}) {
  const f = { ...formData, cities: [...(formData.cities || [])], preferences: { ...formData.preferences } };
  const changed = [];
  const problems = [];
  const u = updates && typeof updates === "object" ? updates : {};

  if (PLAN_DETAIL.includes(u.plan_detail) && u.plan_detail !== f.preferences.planDetail) {
    f.preferences.planDetail = u.plan_detail;
    changed.push("plan_detail");
  }

  if (u.country != null) {
    const country = matchCountry(u.country);
    if (!country) problems.push("unknown_country");
    else if (country !== f.country) {
      f.country = country;
      // A new destination: its cities and stays need asking again (as in the questionnaire)
      f.cities = [blankCity()];
      changed.push("country");
    }
  }

  if (Array.isArray(u.cities) && f.country) {
    const before = f.cities;
    const next = u.cities
      .map((c) => ({ ...c, name: cleanText(c?.name, 80) }))
      .filter((c) => c.name)
      .slice(0, MAX_CITIES)
      .map((c, i) => {
        const same = before.find((b) => b.name && b.name.toLowerCase() === c.name.toLowerCase()) || (!before[i]?.name ? before[i] : null);
        const city = { ...blankCity(), ...(same || {}), name: same?.name || c.name };
        const checkIn = ISO_DATE.test(c.check_in || "") ? c.check_in : null;
        const checkOut = ISO_DATE.test(c.check_out || "") ? c.check_out : null;
        // A start date can come before the end date ("starting April 3rd")
        if (checkIn && today && checkIn < today) problems.push("past_dates");
        else if (checkIn && checkOut && checkOut <= checkIn) problems.push("bad_dates");
        else if (checkIn) Object.assign(city, { checkIn, checkOut: checkOut || (city.checkOut > checkIn ? city.checkOut : "") });
        // A hotel they named (or chose from the AI's ideas). Its address isn't from the AI: the
        // server looks the hotel up on the map and adds hotel_address and hotel_coords when found.
        const hotelName = cleanText(c.hotel, 120);
        if (hotelName) c.stay = "hotel";
        // An Airbnb/rental or friends/family is a custom place of that kind
        const customKind = c.stay === "rental" || c.stay === "friends" ? c.stay : null;
        const type = customKind ? "custom" : c.stay;
        if (HOMEBASE_TYPES.includes(type) && (type !== city.homebaseType || (customKind && customKind !== city.customKind))) {
          city.homebaseType = type;
          if (type !== "hotel") Object.assign(city, { hotel: { name: "", address: "" }, hotelAddressStatus: "idle" });
          if (type !== "custom") Object.assign(city, { customAddress: "", customAddressStatus: "idle", customKind: null });
          else city.customKind = customKind;
        }
        // hotel_address: one the server found or checked on the map, or "skip" (the traveler
        // would rather not give it: the itinerary works from the hotel's name)
        const skipAddress = c.hotel_address === "skip";
        const address = skipAddress ? "" : cleanText(c.hotel_address, 300);
        const coords = Array.isArray(c.hotel_coords) && c.hotel_coords.length === 2 && c.hotel_coords.every(Number.isFinite) ? c.hotel_coords : null;
        const sameHotel = !hotelName || city.hotel?.name?.toLowerCase() === hotelName.toLowerCase();
        if (city.homebaseType === "hotel" && (hotelName || city.hotel?.name)) {
          if (!sameHotel || (address && city.hotelAddressStatus !== "valid")) {
            city.hotel = {
              name: sameHotel ? city.hotel.name : hotelName,
              address,
              ...(coords ? { coords } : {}),
              ...(sameHotel && city.hotel?.confirmationCode ? { confirmationCode: city.hotel.confirmationCode } : {}),
            };
            city.hotelAddressStatus = address ? "valid" : "idle";
            city.hotelAddressSkipped = false;
          }
          if (skipAddress && city.hotelAddressStatus !== "valid") city.hotelAddressSkipped = true;
        }
        return city;
      });
    if (next.length) {
      const length = tripLengthDays(next);
      const tooLong = length !== null && length > MAX_TRIP_DAYS;
      if (tooLong) {
        problems.push("too_long");
        // Keep the cities, but not the new dates
        next.forEach((c, i) => {
          const old = before.find((b) => b.name === c.name) || before[i];
          Object.assign(c, { checkIn: old?.name === c.name ? old.checkIn : "", checkOut: old?.name === c.name ? old.checkOut : "" });
        });
      }
      if (JSON.stringify(next) !== JSON.stringify(before)) {
        f.cities = next;
        changed.push("cities");
      }
    }
  }

  if (TRAVEL_STYLE_IDS.includes(u.travel_style) && u.travel_style !== f.travelStyle) {
    f.travelStyle = u.travel_style;
    changed.push("travel_style");
  }
  if (VACATION_TYPE_IDS.includes(u.vacation_type) && u.vacation_type !== f.vacationType) {
    f.vacationType = u.vacation_type;
    changed.push("vacation_type");
  }

  for (const [name, key, convert = (v) => v] of PREFERENCE_UPDATES) {
    if (u[name] == null) continue;
    // The questionnaire's own validation decides what counts
    const checked = normalizePreferences({ planDetail: "detailed", [key]: { value: convert(u[name]), noPreference: false } })[key];
    if (!answered(checked)) continue;
    if (JSON.stringify(checked) !== JSON.stringify(f.preferences[key])) {
      f.preferences[key] = checked;
      changed.push(name);
    }
  }
  for (const [name, key] of FLAG_UPDATES) {
    if (typeof u[name] === "boolean" && u[name] !== f.preferences[key]) {
      f.preferences[key] = u[name];
      changed.push(name);
    }
  }
  return { formData: f, changed, problems: [...new Set(problems)] };
}

// What each question of the questionnaire (chatQuestions.jsx) is about, for telling the AI
// what to ask next. Keys the browser sends that aren't here are ignored.
export function questionTopic(key, formData = {}) {
  const i = Number(String(key).match(/-(\d+)$/)?.[1]);
  const city = formData.cities?.[i]?.name || `city ${i + 1}`;
  const base = String(key).replace(/-\d+$/, "");
  const topics = {
    plan: "whether they already know where they want to go (or want help choosing), and whether they want a quick or detailed plan",
    country: "which country they're going to",
    "city-name": i === 0 ? "which city they're starting in" : `which city comes next (city ${i + 1})`,
    "city-dates": `their dates in ${city} (check-in and check-out)`,
    "more-cities": `whether they're visiting another city after ${city}`,
    timing: "their arrival time on day 1, departure time on the last day, and where they're coming from",
    flights: "whether their flights are booked (they can add them with the form below)",
    stay: `where they're staying in ${city}: a hotel, an Airbnb or rental, with friends or family, or not booked yet`,
    hotel: `which hotel in ${city} (they can name it or search for it below; the address is optional, and "Not booked yet" is fine too)`,
    address: `the address of the place they're staying at in ${city} (optional: they can skip it)`,
    lodging: "what kind of place and area they'd like to stay in, for the cities they haven't booked yet",
    who: "who's going: the kind of group, how many travelers and their ages, and any pets",
    budget: "their budget (a rough range, total or per day)",
    splurgeSave: "anything they want to splurge or save on",
    style: "their travel style (early bird, night owl or flexible) and the kind of vacation (relaxing, adventure, constantly moving, or balanced)",
    interests: "what they're into (history, food, nature, nightlife, shopping...)",
    sights: "famous sights or hidden gems, must-dos, and anything to avoid",
    food: "how they like to eat and how adventurous they are with food",
    gettingAround: "how they'll get around, how much walking is comfortable, and whether day trips are welcome",
    extras: "a special occasion, language comfort, and weather they're fine with",
    output: "whether to add estimated costs, booking links or rainy-day backups to the itinerary",
    review: "nothing: everything needed is in, so invite them to check the summary and create their trip",
  };
  return topics[base] || null;
}

// The trip so far, one line per known detail, for the AI's context
export function describeTrip(formData = {}) {
  const lines = [];
  const p = formData.preferences || {};
  lines.push(`Plan: ${p.planDetail === "quick" ? "quick (essentials only)" : "detailed"}`);
  if (formData.country) lines.push(`Country: ${formData.country}`);
  (formData.cities || []).forEach((c, i) => {
    if (!c?.name) return;
    const dates = c.checkIn && c.checkOut ? `, ${c.checkIn} to ${c.checkOut}` : c.checkIn ? `, from ${c.checkIn} (check-out not set)` : ", dates not set";
    const stay = c.homebaseType ? `staying: ${staySummary(c)}` : "";
    lines.push(`City ${i + 1}: ${c.name}${dates}${stay ? `, ${stay}` : ""}`);
  });
  if (formData.travelStyle) lines.push(`Travel style: ${formData.travelStyle}`);
  if (formData.vacationType) lines.push(`Vacation type: ${formData.vacationType}`);
  const summary = preferenceSummary(p);
  for (const rows of Object.values(summary)) {
    for (const [label, value] of rows) if (value !== "No preference") lines.push(`${label}: ${value}`);
  }
  return lines.join("\n");
}
