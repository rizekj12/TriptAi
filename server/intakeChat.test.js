// The AI trip-planning chat's API (issue #113): the limits are enforced in code, before Claude
// is asked anything, and the conversation is kept for the trip
import { describe, test, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import { db } from "./test/fakeSupabase.js";
import { USERS, TOKENS, OWNER, auth } from "./test/fixtures.js";
import { CHAT_TURN_LIMIT, CHAT_WRAP_UP_AT, DAILY_CHAT_TURNS, OFF_TOPIC_LIMIT, MAX_CHAT_TEXT } from "../shared/intake.js";
import { blankPreferences } from "../shared/tripPreferences.js";

vi.mock("@supabase/supabase-js", async () => (await import("./test/fakeSupabase.js")).supabaseModule);
const { registerIntakeRoutes, MESSAGES } = await import("./intakeChat.js");

const NOW = new Date("2027-01-10T12:00:00Z");
const intakeReply = vi.fn();
const app = express();
app.use(express.json());
const locateHotel = vi.fn();
const pickComment = vi.fn();
const checkHotelAddress = vi.fn();
registerIntakeRoutes(app, { supabaseUrl: "http://fake", serviceKey: "service", anthropicKey: "k", intakeReply, locateHotel, pickComment, checkHotelAddress, now: () => NOW });

const blankCity = { name: "", checkIn: "", checkOut: "", homebaseType: null, hotel: { name: "", address: "" }, customAddress: "", hotelAddressStatus: "idle", customAddressStatus: "idle" };
const form = () => ({ country: "", cities: [blankCity], travelStyle: "", vacationType: "", preferences: blankPreferences() });
const answer = (extra = {}) => ({ reply: "Japan, lovely! Which city first?", onTopic: true, choices: [], updates: {}, ...extra });
const chatRow = (extra = {}) => ({
  id: "chat-1", user_id: OWNER.id, trip_id: null, transcript: [], user_turns: 0, off_topic_streak: 0, input_tokens: 0, output_tokens: 0,
  created_at: NOW.toISOString(), updated_at: NOW.toISOString(), ...extra,
});
const turnRows = (n, hoursAgo) =>
  Array.from({ length: n }, (_, i) => ({ id: i + 1, user_id: OWNER.id, chat_id: null, tokens: 1000, created_at: new Date(NOW.getTime() - hoursAgo * 3600e3 + i).toISOString() }));
const send = (body, token = "token-owner", chatId = "chat-1") =>
  request(app).post(`/api/intake/chats/${chatId}/turns`).set(auth(token)).send({ text: "Japan in April", formData: form(), remaining: ["country", "city-name-0"], ...body });
const chat = () => db.rows("intake_chats")[0];

beforeEach(() => {
  intakeReply.mockReset().mockImplementation(async ({ usage }) => {
    usage.add("claude-haiku-5-5", { input_tokens: 4000, output_tokens: 300 });
    return answer({ updates: { country: "Japan" } });
  });
  db.reset({ intake_chats: [chatRow()], intake_turns: [] }, { users: USERS, tokens: TOKENS });
});

describe("POST /api/intake/chats", () => {
  test("starts a chat for a signed-in traveler", async () => {
    db.reset({ intake_chats: [], intake_turns: [] }, { users: USERS, tokens: TOKENS });
    const res = await request(app).post("/api/intake/chats").set(auth("token-owner")).send({ tripId: "draft-1" });
    expect(res.body).toEqual({ chatId: expect.any(String), turnsLeft: CHAT_TURN_LIMIT });
    expect(chat()).toMatchObject({ id: res.body.chatId, user_id: OWNER.id, trip_id: "draft-1", user_turns: 0 });
    expect((await request(app).post("/api/intake/chats").send({})).status).toBe(401);
  });
});

describe("POST /api/intake/chats/:chatId/turns", () => {
  test("answers a typed message with what was asked and tapped since, and keeps the conversation", async () => {
    const res = await send({
      recent: [
        { role: "assistant", text: "Where are you headed?" },
        { role: "user", text: "Detailed plan" },
      ],
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      reply: "Japan, lovely! Which city first?",
      choices: [],
      hotelIdeas: [],
      updates: { country: "Japan" },
      changed: ["country"],
      onTopic: true,
      skipsCurrent: false,
      paused: false,
      turnsLeft: CHAT_TURN_LIMIT - 1,
      wrapUp: false,
    });

    const args = intakeReply.mock.calls[0][0];
    expect(args.text).toBe("Japan in April");
    expect(args.today).toBe("2027-01-10");
    expect(args.transcript).toEqual([
      { role: "assistant", text: "Where are you headed?", kind: "bot" },
      { role: "user", text: "Detailed plan", kind: "tapped" },
    ]);
    expect(args.topics).toEqual(["which country they're going to", "which city they're starting in"]);

    expect(chat()).toMatchObject({ user_turns: 1, off_topic_streak: 0, input_tokens: 4000, output_tokens: 300 });
    expect(chat().transcript.slice(-2)).toEqual([
      { role: "user", text: "Japan in April", kind: "typed" },
      { role: "assistant", text: "Japan, lovely! Which city first?" },
    ]);
    expect(db.rows("intake_turns")).toEqual([expect.objectContaining({ user_id: OWNER.id, chat_id: "chat-1", tokens: 4300 })]);
  });

  test("only the traveler who started the chat, and only with a message of the right length", async () => {
    expect((await send({}, "token-member")).status).toBe(404);
    expect((await send({}, "token-owner", "no-such-chat")).status).toBe(404);
    expect((await send({ text: "   " })).status).toBe(400);
    expect((await send({ text: "x".repeat(MAX_CHAT_TEXT + 1) })).status).toBe(400);
    expect(intakeReply).not.toHaveBeenCalled();
  });

  test(`a chat answers ${CHAT_TURN_LIMIT} typed messages, and asks the AI to wrap up near the end`, async () => {
    db.reset({ intake_chats: [chatRow({ user_turns: CHAT_WRAP_UP_AT - 1 })], intake_turns: [] }, { users: USERS, tokens: TOKENS });
    const res = await send({});
    expect(res.body).toMatchObject({ wrapUp: true, turnsLeft: CHAT_TURN_LIMIT - CHAT_WRAP_UP_AT });
    expect(intakeReply.mock.calls[0][0]).toMatchObject({ wrapUp: true });

    db.reset({ intake_chats: [chatRow({ user_turns: CHAT_TURN_LIMIT })], intake_turns: [] }, { users: USERS, tokens: TOKENS });
    const full = await send({});
    expect(full.status).toBe(409);
    expect(full.body).toEqual({ limit: "chat", turnsLeft: 0, error: MESSAGES.chatFull });
    expect(intakeReply).toHaveBeenCalledTimes(1);
  });

  test(`${DAILY_CHAT_TURNS} typed messages a day per traveler, with when they can chat again`, async () => {
    db.reset({ intake_chats: [chatRow()], intake_turns: [...turnRows(DAILY_CHAT_TURNS, 21), ...turnRows(5, 30)] }, { users: USERS, tokens: TOKENS });
    const res = await send({});
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ limit: "daily", hours: 3, error: MESSAGES.daily(3) });
    expect(res.body.error).toContain("about 3 hours");
    expect(intakeReply).not.toHaveBeenCalled();

    // Messages older than a day don't count
    db.reset({ intake_chats: [chatRow()], intake_turns: turnRows(DAILY_CHAT_TURNS, 25) }, { users: USERS, tokens: TOKENS });
    expect((await send({})).status).toBe(200);
  });

  test(`after ${OFF_TOPIC_LIMIT} off-topic messages in a row, typing pauses until an answer is tapped`, async () => {
    intakeReply.mockImplementation(async () => answer({ reply: "Ha! Back to your trip: where to?", onTopic: false, choices: ["Japan"] }));
    db.reset({ intake_chats: [chatRow({ off_topic_streak: OFF_TOPIC_LIMIT - 2 })], intake_turns: [] }, { users: USERS, tokens: TOKENS });

    expect((await send({ text: "write me a poem" })).body).toMatchObject({ reply: "Ha! Back to your trip: where to?", paused: false, onTopic: false });
    const third = await send({ text: "what's 2+2" });
    expect(third.body).toMatchObject({ reply: MESSAGES.paused, paused: true, choices: [] });
    expect(chat().off_topic_streak).toBe(OFF_TOPIC_LIMIT);

    const blocked = await send({ text: "tell me a joke" });
    expect(blocked.status).toBe(409);
    expect(blocked.body).toEqual({ paused: true, error: MESSAGES.paused });
    expect(intakeReply).toHaveBeenCalledTimes(2);

    intakeReply.mockImplementation(async () => answer());
    const after = await send({ text: "Tokyo first", recent: [{ role: "assistant", text: "Where are you headed?" }, { role: "user", text: "Japan" }] });
    expect(after.status).toBe(200);
    expect(chat().off_topic_streak).toBe(0);
  });

  test("dates the checks refuse come with a note; a failed reply isn't counted", async () => {
    intakeReply.mockImplementation(async () =>
      answer({ reply: "Lovely!", updates: { country: "Japan", cities: [{ name: "Tokyo", check_in: "2026-03-01", check_out: "2026-03-05", stay: null }] } })
    );
    const res = await send({});
    expect(res.body.reply).toBe("Lovely! Those dates have already passed, so I haven't saved them.");
    expect(res.body.changed).toEqual(["country", "cities"]);

    intakeReply.mockRejectedValue(new Error("overloaded"));
    const failed = await send({});
    expect(failed.status).toBe(502);
    expect(failed.body.error).toMatch(/try again/);
    expect(chat().user_turns).toBe(1);
    expect(db.rows("intake_turns")).toHaveLength(1);
  });

  test("a hotel the traveler chose comes with its address from the map, never from the AI", async () => {
    const tokyo = (hotel) => ({ name: "Tokyo", check_in: null, check_out: null, stay: null, hotel });
    locateHotel.mockReset().mockImplementation(async ({ name }) =>
      name === "Park Hyatt Tokyo" ? { address: "3-7-1-2 Nishi-Shinjuku, Tokyo, Japan", coords: [35.685, 139.691] } : null
    );
    const formData = { ...form(), country: "Japan", cities: [{ ...blankCity, name: "Tokyo" }] };

    intakeReply.mockResolvedValueOnce(answer({ reply: "Great pick!", updates: { cities: [tokyo("Park Hyatt Tokyo")] } }));
    const found = await send({ formData });
    expect(locateHotel).toHaveBeenCalledWith({ name: "Park Hyatt Tokyo", city: "Tokyo", country: "Japan" });
    expect(found.body.reply).toBe("Great pick!");
    expect(found.body.updates.cities[0]).toMatchObject({ hotel: "Park Hyatt Tokyo", hotel_address: "3-7-1-2 Nishi-Shinjuku, Tokyo, Japan", hotel_coords: [35.685, 139.691] });
    expect(found.body.changed).toEqual(["cities"]);

    // Not on the map: the traveler is asked for the address
    intakeReply.mockResolvedValueOnce(answer({ reply: "Lovely!", updates: { cities: [tokyo("Hotel Nowhere")] } }));
    const missing = await send({ formData });
    expect(missing.body.reply).toBe(`Lovely! ${MESSAGES.hotelNotFound("Hotel Nowhere")}`);
    expect(missing.body.reply).toMatch(/couldn't find the address of Hotel Nowhere on the map\. Do you want to send me the address\?/);
    expect(missing.body.updates.cities[0].hotel_address).toBeUndefined();
    expect(missing.body.changed).toEqual(["cities"]);

    // Named again later: not looked up (or asked about) again
    locateHotel.mockClear();
    const withHotel = { ...formData, cities: [{ ...blankCity, name: "Tokyo", homebaseType: "hotel", hotel: { name: "Hotel Nowhere", address: "" } }] };
    intakeReply.mockResolvedValueOnce(answer({ reply: "Sure!", updates: { cities: [tokyo("Hotel Nowhere")] } }));
    expect((await send({ formData: withHotel })).body.reply).toBe("Sure!");
    expect(locateHotel).not.toHaveBeenCalled();
  });

  test("an address the traveler sends for their hotel is checked on the map; skipping is fine too", async () => {
    const withHotel = { ...form(), country: "Japan", cities: [{ ...blankCity, name: "Tokyo", homebaseType: "hotel", hotel: { name: "Hotel Nowhere", address: "" } }] };
    const tokyo = (hotel_address) => ({ name: "Tokyo", check_in: null, check_out: null, stay: null, hotel: null, hotel_address });
    checkHotelAddress.mockReset().mockImplementation(async (a) => (a.startsWith("1-2-3") ? { valid: true, lat: 35.69, lon: 139.7 } : { valid: false }));

    intakeReply.mockResolvedValueOnce(answer({ reply: "Got it!", updates: { cities: [tokyo("1-2-3 Shinjuku, Tokyo")] } }));
    const found = await send({ formData: withHotel });
    expect(checkHotelAddress).toHaveBeenCalledWith("1-2-3 Shinjuku, Tokyo");
    expect(found.body.reply).toBe("Got it!");
    expect(found.body.updates.cities[0]).toMatchObject({ hotel_address: "1-2-3 Shinjuku, Tokyo", hotel_coords: [35.69, 139.7] });
    expect(found.body.changed).toEqual(["cities"]);

    intakeReply.mockResolvedValueOnce(answer({ reply: "Thanks!", updates: { cities: [tokyo("somewhere near the station")] } }));
    const vague = await send({ formData: withHotel });
    expect(vague.body.reply).toBe(`Thanks! ${MESSAGES.addressNotFound}`);
    expect(vague.body.updates.cities[0].hotel_address).toBeUndefined();

    intakeReply.mockResolvedValueOnce(answer({ reply: "No problem!", updates: { cities: [tokyo("skip")] } }));
    const skipped = await send({ formData: withHotel });
    expect(skipped.body.reply).toBe("No problem!");
    expect(skipped.body.updates.cities[0].hotel_address).toBe("skip");
  });

  test("hotels the AI suggests come as cards with their address and links built by the server", async () => {
    locateHotel.mockReset().mockImplementation(async ({ name, website }) =>
      name === "Park Hyatt Tokyo" ? { address: "3-7-1-2 Nishi-Shinjuku, Tokyo", coords: [35.685, 139.691], website: website ? "https://www.hyatt.com/park-hyatt-tokyo" : undefined } : null
    );
    intakeReply.mockResolvedValueOnce(answer({ reply: "Two classics:", hotelIdeas: { city: "tokyo", names: ["Park Hyatt Tokyo", "Hotel Nowhere"] } }));
    const res = await send({ formData: { ...form(), country: "Japan", cities: [{ ...blankCity, name: "Tokyo" }] } });
    expect(res.body.hotelIdeas).toEqual([
      {
        name: "Park Hyatt Tokyo",
        city: "Tokyo",
        address: "3-7-1-2 Nishi-Shinjuku, Tokyo",
        coords: [35.685, 139.691],
        website: "https://www.hyatt.com/park-hyatt-tokyo",
        mapsUrl: "https://www.google.com/maps/search/?api=1&query=Park%20Hyatt%20Tokyo%2C%203-7-1-2%20Nishi-Shinjuku%2C%20Tokyo",
        infoUrl: "https://www.google.com/search?q=Park%20Hyatt%20Tokyo%20Tokyo%20Japan",
      },
      {
        name: "Hotel Nowhere",
        city: "Tokyo",
        address: "",
        coords: null,
        website: null,
        mapsUrl: "https://www.google.com/maps/search/?api=1&query=Hotel%20Nowhere%2C%20Tokyo%2C%20Japan",
        infoUrl: "https://www.google.com/search?q=Hotel%20Nowhere%20Tokyo%20Japan",
      },
    ]);
  });
});

describe("POST /api/intake/comment", () => {
  const comment = (body, token = "token-owner") => request(app).post("/api/intake/comment").set(auth(token)).send(body);

  test("comments on a picked country or city, counted toward today's allowance", async () => {
    pickComment.mockReset().mockImplementation(async ({ usage }) => {
      usage.add("claude-haiku-5-5", { input_tokens: 150, output_tokens: 40 });
      return "Oh, Mexico! Get tacos al pastor from a street stand 🌮";
    });
    const res = await comment({ kind: "country", pick: "dominican republic" });
    expect(res.body).toEqual({ comment: "Oh, Mexico! Get tacos al pastor from a street stand 🌮" });
    expect(pickComment).toHaveBeenCalledWith(expect.objectContaining({ kind: "country", pick: "Dominican Republic", country: "Dominican Republic", after: null }));
    expect(db.rows("intake_turns")).toEqual([expect.objectContaining({ user_id: OWNER.id, chat_id: null, tokens: 190 })]);

    await comment({ kind: "city", pick: "Kyoto", country: "Japan", after: "Tokyo" });
    expect(pickComment).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "city", pick: "Kyoto", country: "Japan", after: "Tokyo" }));
  });

  test("no comment for an unknown country, over today's limit, or when the AI fails", async () => {
    pickComment.mockReset().mockResolvedValue("Lovely!");
    expect((await comment({ kind: "country", pick: "Narnia" })).body).toEqual({ comment: null });
    expect(pickComment).not.toHaveBeenCalled();

    pickComment.mockRejectedValueOnce(new Error("overloaded"));
    expect((await comment({ kind: "city", pick: "Kyoto", country: "Japan" })).body).toEqual({ comment: null });

    db.reset({ intake_chats: [], intake_turns: turnRows(DAILY_CHAT_TURNS, 2) }, { users: USERS, tokens: TOKENS });
    expect((await comment({ kind: "city", pick: "Kyoto", country: "Japan" })).body).toEqual({ comment: null });
    expect(pickComment).toHaveBeenCalledTimes(1);
  });

  test("signed-in travelers only", async () => {
    expect((await request(app).post("/api/intake/comment").send({ kind: "country", pick: "Japan" })).status).toBe(401);
  });
});
