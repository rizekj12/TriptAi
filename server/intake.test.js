// One turn of the AI trip-planning chat (issue #113), with a fake Claude client
import { describe, test, expect, vi } from "vitest";
import { intakeReply, toMessages, contextNote, INTAKE_MODEL, SYSTEM_PROMPT } from "./intake.js";
import { INTAKE_RESPONSE_SCHEMA } from "../shared/intake.js";
import { blankPreferences } from "../shared/tripPreferences.js";
import { createUsageTracker } from "./usage.js";

const form = { country: "Japan", cities: [{ name: "Tokyo", checkIn: "", checkOut: "" }], travelStyle: "", vacationType: "", preferences: blankPreferences() };
const notGiven = Object.fromEntries(
  Object.entries(INTAKE_RESPONSE_SCHEMA.properties.updates.properties).map(([k, s]) =>
    [k, s.type === "array" ? [] : s.type === "integer" ? 0 : s.type === "object" ? Object.fromEntries(Object.entries(s.properties).map(([p, ps]) => [p, ps.type === "integer" ? 0 : ps.enum ? ps.enum[0] : ""])) : ""]
  )
);
const fakeClient = (message) => {
  const create = vi.fn(async () => ({ stop_reason: "end_turn", usage: { input_tokens: 10, output_tokens: 5 }, ...message }));
  return { messages: { create }, create };
};
const json = (body) => ({ content: [{ type: "text", text: JSON.stringify(body) }] });
const ask = (client, extra = {}) =>
  intakeReply({ transcript: [], text: "April, 5 days", formData: form, topics: ["their dates in Tokyo"], today: "2027-01-10", turnsLeft: 39, wrapUp: false, client, ...extra });

describe("intakeReply", () => {
  test("asks Haiku with the instructions, the conversation and the app's note last; reads the reply", async () => {
    const client = fakeClient(json({
      reply: " Lovely! ", on_topic: true, choices: ["Not sure yet", "", 7, "x".repeat(60), "a", "b", "c"],
      updates: { ...notGiven, cities: [{ name: "Tokyo", check_in: "2027-04-01", check_out: "2027-04-06", stay: "" }], pets: "yes", food_adventure: 4 },
    }));
    const usage = createUsageTracker();
    const result = await ask(client, { usage, transcript: [{ role: "assistant", text: "When in Tokyo?" }] });

    expect(result.reply).toBe("Lovely!");
    expect(result.choices).toEqual(["Not sure yet", "x".repeat(40), "a", "b"]);
    expect(result.updates).toMatchObject({
      cities: [{ name: "Tokyo", check_in: "2027-04-01", check_out: "2027-04-06", stay: null }],
      pets: true,
      food_adventure: 4,
      country: null,
      travelers: null,
      budget: null,
      interests: null,
      occasion: null,
    });
    expect(usage.summary().calls).toBe(1);

    const params = client.create.mock.calls[0][0];
    expect(params.model).toBe(INTAKE_MODEL);
    expect(params.system[0].text).toBe(SYSTEM_PROMPT);
    expect(params.output_config).toEqual({ effort: "low", format: { type: "json_schema", schema: INTAKE_RESPONSE_SCHEMA } });
    expect(params.messages.map((m) => m.role)).toEqual(["user", "assistant", "user", "system"]);
    expect(params.messages[2].content).toBe("April, 5 days");
    expect(params.messages[3].content).toContain("Today is 2027-01-10.");
    expect(params.messages[3].content).toContain("1. their dates in Tokyo");
  });

  test("a refusal becomes a gentle off-topic reply; cut-off or broken replies are errors", async () => {
    expect(await ask(fakeClient({ stop_reason: "refusal", content: [] }))).toMatchObject({ onTopic: false, updates: {} });
    await expect(ask(fakeClient({ stop_reason: "max_tokens", ...json({}) }))).rejects.toThrow(/cut off/);
    await expect(ask(fakeClient({ content: [{ type: "text", text: "not json" }] }))).rejects.toThrow(/try again/);
    await expect(ask(fakeClient(json({ reply: "  ", on_topic: true, choices: [], updates: notGiven })))).rejects.toThrow(/try again/);
  });
});

test("toMessages starts with the traveler, merges neighbours and marks tapped answers", () => {
  expect(
    toMessages(
      [
        { role: "assistant", text: "Hi! Know where you're going?" },
        { role: "assistant", text: "Where are you headed?" },
        { role: "user", text: "Japan", kind: "tapped" },
      ],
      "In April"
    )
  ).toEqual([
    { role: "user", content: "(The traveler opened the trip planner.)" },
    { role: "assistant", content: "Hi! Know where you're going?\nWhere are you headed?" },
    { role: "user", content: "(picked in the form) Japan\nIn April" },
  ]);
});

test("contextNote asks to wrap up near the chat's limit, and to finish when nothing is left", () => {
  const note = contextNote({ today: "2027-01-10", formData: form, topics: [], turnsLeft: 5, wrapUp: true });
  expect(note).toContain("Country: Japan");
  expect(note).toContain("Everything needed is in");
  expect(note).toContain("Only 5 typed messages are left");
});
