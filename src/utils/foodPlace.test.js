import { describe, test, expect } from "vitest";
import { formatHours, foodPlaceLinks } from "./foodPlace";

describe("formatHours", () => {
  test("OpenStreetMap hours as readable lines", () => {
    expect(formatHours("Mo-Fr 11:00-22:00; Sa,Su 12:00-15:00,17:00-24:00; Th off", "en-GB")).toEqual([
      "Mon–Fri 11:00–22:00",
      "Sat, Sun 12:00–15:00, 17:00–midnight",
      "Thu closed",
    ]);
    expect(formatHours("12:00-16:00", "en-GB")).toEqual(["Every day 12:00–16:00"]);
    expect(formatHours("24/7")).toEqual(["Open 24 hours"]);
    expect(formatHours(null)).toEqual([]);
  });

  test("times follow the reader's clock", () => {
    expect(formatHours("Mo-Su 09:30-23:00", "en-US")[0]).toMatch(/^Mon–Sun 9:30\sAM–11:00\sPM$/);
  });
});

describe("foodPlaceLinks", () => {
  const place = { name: "Tsushima", address: "Kannon Street, Asakusa", coords: [35.7116, 139.7972] };

  test("walking directions from the stop, Google and Apple Maps, and the place's own site and phone", () => {
    const links = foodPlaceLinks({ place, near: { coords: [35.7148, 139.7967] }, city: "Tokyo", details: { website: "https://tsushima.jp/", phone: "+81 3-1234-5678" } });
    expect(links.map((l) => l.label)).toEqual(["Walk here", "Google Maps", "Apple Maps", "Website", "Call"]);
    const walk = new URL(links[0].href);
    expect(walk.searchParams.get("origin")).toBe("35.7148,139.7967");
    expect(walk.searchParams.get("destination")).toBe("Tsushima, Kannon Street, Asakusa");
    expect(walk.searchParams.get("travelmode")).toBe("walking");
    expect(new URL(links[2].href).searchParams.get("ll")).toBe("35.7116,139.7972");
    expect(links[4].href).toBe("tel:+81312345678");
  });

  test("without a stop location or details, just the maps", () => {
    const links = foodPlaceLinks({ place: { name: "Soba Ya" }, city: "Kyoto" });
    expect(links.map((l) => l.id)).toEqual(["google", "apple"]);
    expect(decodeURIComponent(links[0].href)).toContain("Soba Ya Kyoto");
  });
});
