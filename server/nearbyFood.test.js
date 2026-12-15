// Food near each stop (issue #158): Claude's picks are kept only when the map finds them near
// their stop, topped up with real nearby places, sorted by distance
import { describe, test, expect, vi, beforeEach } from "vitest";

const claude = vi.hoisted(() => ({ reply: null, prompts: [] }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = {
      create: async ({ messages }) => {
        claude.prompts.push(messages[0].content);
        return { stop_reason: "end_turn", usage: { input_tokens: 10, output_tokens: 20 }, content: [{ type: "text", text: JSON.stringify(claude.reply) }] };
      },
    };
  },
}));
const geo = vi.hoisted(() => ({ geocodePlace: vi.fn(), foodPlacesNearby: vi.fn() }));
vi.mock("./geoapify.js", () => geo);

const { foodNearStops, buildPrompt, MAX_PER_STOP } = await import("./nearbyFood.js");

// About 100 m per 0.0009 degrees of latitude
const SENSOJI = { key: "a", title: "Senso-ji", address: "Asakusa", coords: [35.7148, 139.7967] };
const SKYTREE = { key: "b", title: "Tokyo Skytree", coords: [35.71, 139.8107] };
const north = ([lat, lon], meters) => [lat + (meters / 100) * 0.0009, lon];
const spot = (name) => ({ name, cuisine: "Ramen", price: "$", description: `Go to ${name}` });

beforeEach(() => {
  claude.prompts = [];
  geo.geocodePlace.mockReset();
  geo.foodPlacesNearby.mockReset().mockResolvedValue([]);
});

const run = (stops, traveler) =>
  foodNearStops({ stops, city: "Tokyo", country: "Japan", traveler, anthropicKey: "k", geoapifyKey: "g" });

describe("foodNearStops", () => {
  test("keeps Claude's picks the map finds near the stop, closest first, with distances", async () => {
    claude.reply = { stops: [{ stop: 1, spots: [spot("Far Ramen"), spot("Near Cafe"), spot("Ghost Diner")] }] };
    geo.geocodePlace.mockImplementation(async ({ name }) =>
      name === "Ghost Diner" ? null : { coords: north(SENSOJI.coords, name === "Near Cafe" ? 100 : 600), address: `${name} st` }
    );
    geo.foodPlacesNearby.mockResolvedValue([]);
    const result = await run([SENSOJI]);
    expect(result.a.map((s) => [s.name, s.source])).toEqual([["Near Cafe", "ai"], ["Far Ramen", "ai"]]);
    expect(result.a[0]).toMatchObject({ description: "Go to Near Cafe", address: "Near Cafe st" });
    expect(result.a[0].km).toBeCloseTo(0.1, 1);
    // Looked up within 1.5 km of the stop, not the whole city
    expect(geo.geocodePlace).toHaveBeenCalledWith(expect.objectContaining({ name: "Far Ramen", city: "Tokyo" }), { lat: 35.7148, lon: 139.7967 }, "g", { radius: 1500 });
  });

  test("tops a short list up with real places nearby, without repeats, up to the maximum", async () => {
    claude.reply = { stops: [{ stop: 1, spots: [spot("Near Cafe")] }] };
    geo.geocodePlace.mockResolvedValue({ coords: north(SENSOJI.coords, 200), address: "x" });
    geo.foodPlacesNearby.mockResolvedValue(
      ["near cafe", "Soba One", "Tempura Two", "Curry Three", "Gyoza Four", "Udon Five"].map((name, i) => ({
        name,
        cuisine: "Restaurant",
        address: "y",
        coords: north(SENSOJI.coords, 50 * (i + 1)),
      }))
    );
    const result = await run([SENSOJI]);
    expect(result.a).toHaveLength(MAX_PER_STOP);
    expect(result.a.filter((s) => s.name.toLowerCase() === "near cafe")).toHaveLength(1);
    expect(result.a.map((s) => s.km)).toEqual([...result.a.map((s) => s.km)].sort((x, y) => x - y));
  });

  test("passes dietary needs to Claude and to the nearby search", async () => {
    claude.reply = { stops: [{ stop: 1, spots: [] }] };
    await run([SENSOJI], { needs: ["Vegan", "Nut allergy"] });
    expect(claude.prompts[0]).toMatch(/Vegan/);
    expect(geo.foodPlacesNearby).toHaveBeenCalledWith(SENSOJI.coords, "g", expect.objectContaining({ conditions: ["vegan"] }));
  });

  test("one Claude call covers every stop of the day; stops without coordinates get an empty list", async () => {
    claude.reply = { stops: [{ stop: 1, spots: [spot("A")] }, { stop: 2, spots: [spot("B")] }] };
    geo.geocodePlace.mockImplementation(async ({ name }, center) => ({ coords: [center.lat, center.lon], address: name }));
    const result = await run([SENSOJI, { key: "c", title: "Somewhere", coords: null }, SKYTREE]);
    expect(claude.prompts).toHaveLength(1);
    expect(result.a.map((s) => s.name)).toEqual(["A"]);
    expect(result.b.map((s) => s.name)).toEqual(["B"]);
    expect(result.c).toEqual([]);
  });

  test("the prompt lists the stops in order with their coordinates", () => {
    const prompt = buildPrompt({ stops: [SENSOJI, SKYTREE], city: "Tokyo", country: "Japan" });
    expect(prompt).toMatch(/1\. Senso-ji \(Asakusa\) at 35\.71480, 139\.79670/);
    expect(prompt).toMatch(/2\. Tokyo Skytree at/);
  });
});
