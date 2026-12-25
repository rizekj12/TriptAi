// The AI trip-planning chat's API (issue #113). The browser keeps the questionnaire (its
// questions and controls) and the trip's form; this keeps the conversation and enforces the
// limits, in code, before Claude is asked anything:
//
//   POST /api/intake/chats                 starts a chat: { chatId, turnsLeft }
//   POST /api/intake/comment               a destination was picked with the controls: a short,
//        body: { kind: "country" | "city", pick, country, after }   upbeat comment on it,
//        → { comment } (null when there's none: over today's limit, or the AI failed)
//   POST /api/intake/chats/:chatId/turns   the traveler typed a message
//        body: { text, formData, remaining: [question keys, in order], recent: [what was asked
//                and tapped since the last typed message: { role, text, kind: "bot" | "tapped" }] }
//        → { reply, choices, hotelIdeas, updates, changed, onTopic, skipsCurrent, paused, turnsLeft, wrapUp }
//        skipsCurrent: the message says the question being asked (the first of `remaining`)
//        doesn't apply or they'd skip it ("we're driving" to flights)
//        hotelIdeas: hotels Claude suggested, with their address and links, to choose from
//        `updates` are the trip details Claude understood; the browser applies them to its form
//        with applyIntakeUpdates() (shared/intake.js), which checks each one, as the server did
//        to work out `changed`.
//
// Limits: CHAT_TURN_LIMIT typed messages per chat (wrapping up from CHAT_WRAP_UP_AT),
// DAILY_CHAT_TURNS per account per rolling 24 hours (DAILY_CHAT_TOKENS as a backstop), and
// after OFF_TOPIC_LIMIT off-topic messages in a row, typing pauses until the traveler answers
// with the questionnaire's controls. Answers picked with the controls never call Claude, so
// they're free and the traveler can always finish the trip with them.
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import {
  CHAT_TURN_LIMIT, CHAT_WRAP_UP_AT, DAILY_CHAT_TOKENS, DAILY_CHAT_TURNS, MAX_CHAT_TEXT, MAX_CITIES, OFF_TOPIC_LIMIT,
  applyIntakeUpdates, matchCountry, questionTopic,
} from "../shared/intake.js";
import { formPreferences } from "../shared/tripPreferences.js";
import { intakeReply as defaultIntakeReply, pickComment as defaultPickComment } from "./intake.js";
import { createUsageTracker } from "./usage.js";
import { logger } from "./logger.js";
import { publicMessage } from "./errors.js";
import { checkAddress, geocodeCity, geocodePlace, hotelWebsite } from "./geoapify.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RECENT = 30; // entries of `recent` taken per turn
const CONTEXT_ENTRIES = 40; // transcript entries Claude sees
const MAX_TRANSCRIPT = 400; // entries kept per chat
const MAX_TOPICS = 6;

export const MESSAGES = {
  hotelNotFound: (name) =>
    `I couldn't find the address of ${name} on the map. Do you want to send me the address? No worries if not, I can plan around the hotel's name.`,
  addressNotFound: "Hmm, I couldn't find that address on the map. Mind checking it? Or skip it and I'll plan around the hotel's name.",
  paused: "Ha, let's get back to your trip! Answer this one with the options below, then you can type again.",
  chatFull: "We've covered a lot! Finish the last few questions with the options below and your trip's ready to create.",
  daily: (hours) =>
    `You've reached today's limit for chatting with your trip planner. Everything's saved, so we can pick this up in about ${hours} hour${hours === 1 ? "" : "s"}, or you can finish now with the options below.`,
};
const PROBLEM_NOTES = {
  past_dates: "Those dates have already passed, so I haven't saved them.",
  bad_dates: "Check-out needs to come after check-in, so I haven't saved those dates.",
  unknown_country: "I couldn't find that destination in our list. Can you pick the country below?",
};


// A hotel's address and coordinates from the map: { address, coords } or null. With `website`,
// its website too, when the map has one.
async function defaultLocateHotel({ name, city, country, website = false }, apiKey) {
  if (!apiKey) return null;
  const center = await geocodeCity(city, country, apiKey);
  const found = center ? await geocodePlace({ name, city, country }, center, apiKey) : null;
  if (!found || !website) return found;
  return { ...found, website: await hotelWebsite({ name, coords: found.coords }, apiKey).catch(() => null) };
}

// The hotels Claude suggested, as cards to choose from: { name, city, address, coords, website,
// mapsUrl, infoUrl }. Links are built here, never taken from Claude.
async function hotelIdeaCards(ideas, formData, locateHotel) {
  if (!ideas) return [];
  const known = (formData.cities || []).find((c) => c.name && c.name.toLowerCase() === ideas.city.toLowerCase());
  const city = known?.name || ideas.city;
  const country = formData.country;
  return Promise.all(
    ideas.names.map(async (name) => {
      const found = await locateHotel({ name, city, country, website: true }).catch(() => null);
      const query = [name, found?.address || [city, country].filter(Boolean).join(", ")].join(", ");
      return {
        name,
        city,
        address: found?.address || "",
        coords: found?.coords || null,
        website: found?.website || null,
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
        infoUrl: `https://www.google.com/search?q=${encodeURIComponent([name, city, country].filter(Boolean).join(" "))}`,
      };
    })
  );
}

// Hotel addresses for the cities in `updates`. A newly named hotel is looked up on the map; an
// address the traveler typed (Claude passes it on as hotel_address) is checked on the map, and
// dropped when it isn't found. Adds hotel_address and hotel_coords when found; "skip" (they'd
// rather not give one) is kept. Returns notes for the reply: when an address couldn't be found,
// the traveler is asked for it, or to check it.
async function addHotelAddresses(updates, formData, { locateHotel, checkHotelAddress }) {
  const notes = [];
  const country = formData.country || updates?.country;
  await Promise.all(
    (updates?.cities || []).map(async (c) => {
      if (!c?.name) return;
      const known = (formData.cities || []).find((k) => k.name?.toLowerCase() === c.name.toLowerCase());
      const sameHotel = !c.hotel || known?.hotel?.name?.toLowerCase() === c.hotel.toLowerCase();
      const hotel = c.hotel || (known?.homebaseType === "hotel" ? known.hotel?.name : "");
      const typed = c.hotel_address;

      if (typed && typed !== "skip") {
        const checked = hotel ? await checkHotelAddress(typed).catch(() => null) : null;
        if (checked?.valid) {
          Object.assign(c, { hotel_address: typed, hotel_coords: Number.isFinite(checked.lat) && Number.isFinite(checked.lon) ? [checked.lat, checked.lon] : null });
        } else {
          delete c.hotel_address;
          if (hotel) notes.push(MESSAGES.addressNotFound);
        }
        return;
      }
      // A hotel already named before was looked up then
      if (!c.hotel || sameHotel || typed === "skip") return;
      const found = await locateHotel({ name: c.hotel, city: c.name, country }).catch((err) => {
        logger.warn({ err }, "Hotel lookup failed");
        return null;
      });
      if (found?.address) Object.assign(c, { hotel_address: found.address, hotel_coords: found.coords || null });
      else notes.push(MESSAGES.hotelNotFound(c.hotel));
    })
  );
  return notes;
}

const cleanText = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

// What was asked and tapped since the last typed message, as transcript entries
function cleanRecent(recent) {
  return (Array.isArray(recent) ? recent : [])
    .slice(-MAX_RECENT)
    .map((e) => ({
      role: e?.role === "user" ? "user" : "assistant",
      text: cleanText(e?.text, 600),
      kind: e?.role === "user" ? "tapped" : "bot",
    }))
    .filter((e) => e.text);
}

// The parts of the browser's form the server reads (for Claude's context and `changed`)
function cleanForm(raw) {
  const f = raw && typeof raw === "object" ? raw : {};
  const city = (c) => ({
    name: cleanText(c?.name, 80),
    checkIn: typeof c?.checkIn === "string" ? c.checkIn.slice(0, 10) : "",
    checkOut: typeof c?.checkOut === "string" ? c.checkOut.slice(0, 10) : "",
    homebaseType: ["hotel", "custom", "skip"].includes(c?.homebaseType) ? c.homebaseType : null,
    hotel: { name: cleanText(c?.hotel?.name, 200), address: cleanText(c?.hotel?.address, 300) },
    customAddress: cleanText(c?.customAddress, 300),
    customKind: ["rental", "friends"].includes(c?.customKind) ? c.customKind : null,
    hotelAddressSkipped: c?.hotelAddressSkipped === true,
    hotelAddressStatus: cleanText(c?.hotelAddressStatus, 20) || "idle",
    customAddressStatus: cleanText(c?.customAddressStatus, 20) || "idle",
  });
  const cities = (Array.isArray(f.cities) ? f.cities : []).slice(0, MAX_CITIES).map(city);
  return {
    country: cleanText(f.country, 80),
    cities: cities.length ? cities : [city({})],
    travelStyle: cleanText(f.travelStyle, 20),
    vacationType: cleanText(f.vacationType, 20),
    preferences: formPreferences(f.preferences),
  };
}

export function registerIntakeRoutes(app, {
  supabaseUrl, serviceKey, anthropicKey, geoapifyKey, middleware = [], intakeReply = defaultIntakeReply, now = () => new Date(),
  locateHotel = (place) => defaultLocateHotel(place, geoapifyKey), pickComment = defaultPickComment,
  checkHotelAddress = (address) => (geoapifyKey ? checkAddress(address, geoapifyKey) : Promise.resolve(null)),
}) {
  const admin = serviceKey
    ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    : null;

  async function currentUser(req, res) {
    if (!admin) {
      res.status(500).json({ error: "The server isn't set up for this (SUPABASE_SERVICE_ROLE_KEY missing)" });
      return null;
    }
    const token = req.headers.authorization?.replace(/^Bearer /, "");
    const { data: { user } = {} } = token ? await admin.auth.getUser(token) : { data: {} };
    if (!user) res.status(401).json({ error: "Please sign in" });
    return user || null;
  }

  // Today's allowance (a rolling 24 hours): { over, hours (until they can chat again) }, or
  // { error } when it couldn't be read
  async function dailyAllowance(userId) {
    const since = new Date(now().getTime() - DAY_MS).toISOString();
    const { data: today, error } = await admin
      .from("intake_turns")
      .select("created_at, tokens")
      .eq("user_id", userId)
      .gte("created_at", since)
      .order("created_at");
    if (error) {
      logger.error({ err: error }, "Couldn't read the chat allowance");
      return { error };
    }
    const tokensToday = today.reduce((sum, t) => sum + (t.tokens || 0), 0);
    if (today.length < DAILY_CHAT_TURNS && tokensToday < DAILY_CHAT_TOKENS) return { over: false };
    // When enough of the oldest messages fall out of the last 24 hours
    const oldest = today[Math.max(0, today.length - DAILY_CHAT_TURNS)] || today[0];
    const hours = Math.max(1, Math.ceil((new Date(oldest.created_at).getTime() + DAY_MS - now().getTime()) / (60 * 60 * 1000)));
    return { over: true, hours };
  }

  app.post("/api/intake/comment", ...middleware, async (req, res) => {
    const user = await currentUser(req, res);
    if (!user) return;
    const kind = req.body?.kind === "city" ? "city" : "country";
    const country = matchCountry(cleanText(kind === "city" ? req.body?.country : req.body?.pick, 80));
    const pick = kind === "city" ? cleanText(req.body?.pick, 80) : country;
    if (!anthropicKey || !pick || !country) return res.json({ comment: null });

    const allowance = await dailyAllowance(user.id);
    if (allowance.error || allowance.over) return res.json({ comment: null });

    const usage = createUsageTracker();
    let comment = null;
    try {
      comment = await pickComment({ kind, pick, country, after: cleanText(req.body?.after, 80) || null, anthropicKey, usage });
    } catch (err) {
      logger.warn({ err }, "Pick comment failed");
    }
    const { input_tokens = 0, output_tokens = 0 } = usage.summary();
    // Counted toward today's allowance (not a chat's typed messages)
    if (input_tokens + output_tokens) {
      await admin.from("intake_turns").insert({ user_id: user.id, chat_id: null, tokens: input_tokens + output_tokens, created_at: now().toISOString() });
    }
    res.json({ comment });
  });

  app.post("/api/intake/chats", ...middleware, async (req, res) => {
    const user = await currentUser(req, res);
    if (!user) return;
    const at = now().toISOString();
    const chat = {
      id: crypto.randomUUID(),
      user_id: user.id,
      trip_id: req.body?.tripId ? String(req.body.tripId).slice(0, 64) : null,
      transcript: [],
      user_turns: 0,
      off_topic_streak: 0,
      input_tokens: 0,
      output_tokens: 0,
      created_at: at,
      updated_at: at,
    };
    const { error } = await admin.from("intake_chats").insert(chat);
    if (error) {
      logger.error({ err: error }, "Couldn't start an intake chat");
      return res.status(500).json({ error: "Something went wrong. Please try again." });
    }
    res.json({ chatId: chat.id, turnsLeft: CHAT_TURN_LIMIT });
  });

  app.post("/api/intake/chats/:chatId/turns", ...middleware, async (req, res) => {
    const user = await currentUser(req, res);
    if (!user) return;
    if (!anthropicKey) return res.status(500).json({ error: "The AI isn't set up on the server (ANTHROPIC_API_KEY missing)" });

    const { data: chat } = await admin.from("intake_chats").select("*").eq("id", req.params.chatId).maybeSingle();
    if (!chat || chat.user_id !== user.id) return res.status(404).json({ error: "Chat not found" });

    const text = cleanText(req.body?.text, MAX_CHAT_TEXT + 1);
    if (!text) return res.status(400).json({ error: "Type a message first" });
    if (text.length > MAX_CHAT_TEXT) return res.status(400).json({ error: `Messages can be up to ${MAX_CHAT_TEXT} characters` });

    const recent = cleanRecent(req.body?.recent);
    // Answering with the controls ends an off-topic pause
    const streak = recent.some((e) => e.role === "user") ? 0 : chat.off_topic_streak;
    if (streak >= OFF_TOPIC_LIMIT) return res.status(409).json({ paused: true, error: MESSAGES.paused });
    if (chat.user_turns >= CHAT_TURN_LIMIT) return res.status(409).json({ limit: "chat", turnsLeft: 0, error: MESSAGES.chatFull });

    const allowance = await dailyAllowance(user.id);
    if (allowance.error) return res.status(500).json({ error: "Something went wrong. Please try again." });
    if (allowance.over) {
      logger.warn({ userId: user.id }, "Daily chat limit reached");
      return res.status(429).json({ limit: "daily", hours: allowance.hours, error: MESSAGES.daily(allowance.hours) });
    }

    const formData = cleanForm(req.body?.formData);
    const topics = (Array.isArray(req.body?.remaining) ? req.body.remaining : [])
      .slice(0, 30)
      .map((key) => questionTopic(String(key), formData))
      .filter(Boolean)
      .slice(0, MAX_TOPICS);
    const turnsLeft = CHAT_TURN_LIMIT - chat.user_turns - 1;
    const wrapUp = chat.user_turns + 1 >= CHAT_WRAP_UP_AT;
    const todayIso = now().toISOString().slice(0, 10);
    // A day's grace for travelers in time zones behind the server
    const earliest = new Date(now().getTime() - DAY_MS).toISOString().slice(0, 10);
    const transcript = [...(chat.transcript || []), ...recent];

    const usage = createUsageTracker();
    let answer;
    try {
      answer = await intakeReply({
        transcript: transcript.slice(-CONTEXT_ENTRIES),
        text,
        formData,
        topics,
        today: todayIso,
        turnsLeft,
        wrapUp,
        anthropicKey,
        usage,
      });
    } catch (err) {
      logger.error({ err, chatId: chat.id }, "Intake chat reply failed");
      return res.status(502).json({ error: publicMessage(err, "The planner couldn't answer just now. Please try again, or use the options below.") });
    }

    const [hotelNotes, hotelIdeas] = await Promise.all([
      addHotelAddresses(answer.updates, formData, { locateHotel, checkHotelAddress }),
      hotelIdeaCards(answer.hotelIdeas, formData, locateHotel),
    ]);
    const applied = applyIntakeUpdates(formData, answer.updates, { today: earliest });
    const nextStreak = answer.onTopic ? 0 : streak + 1;
    const paused = nextStreak >= OFF_TOPIC_LIMIT;
    const notes = [...applied.problems.map((p) => PROBLEM_NOTES[p]), ...hotelNotes].filter(Boolean);
    const reply = paused ? MESSAGES.paused : [answer.reply, ...notes].join(" ");

    const { input_tokens = 0, output_tokens = 0 } = usage.summary();
    const at = now().toISOString();
    await admin
      .from("intake_chats")
      .update({
        transcript: [...transcript, { role: "user", text, kind: "typed" }, { role: "assistant", text: reply }].slice(-MAX_TRANSCRIPT),
        user_turns: chat.user_turns + 1,
        off_topic_streak: nextStreak,
        input_tokens: chat.input_tokens + input_tokens,
        output_tokens: chat.output_tokens + output_tokens,
        updated_at: at,
      })
      .eq("id", chat.id);
    await admin.from("intake_turns").insert({ user_id: user.id, chat_id: chat.id, tokens: input_tokens + output_tokens, created_at: at });

    res.json({
      reply,
      choices: paused ? [] : answer.choices,
      hotelIdeas: paused ? [] : hotelIdeas,
      updates: answer.updates,
      changed: applied.changed,
      onTopic: answer.onTopic,
      skipsCurrent: !paused && answer.skipsCurrent === true,
      paused,
      turnsLeft,
      wrapUp,
    });
  });
}
