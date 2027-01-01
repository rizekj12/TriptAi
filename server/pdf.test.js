import { describe, test, expect, vi, afterEach } from "vitest";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";
import { buildTripPdf, clean } from "./pdf.js";
import { readyTrip } from "./test/fixtures.js";

// Builds the PDF and returns everything written in it, plus its page count
async function build(trip) {
  const text = vi.spyOn(PDFDocument.prototype, "text");
  const doc = await buildTripPdf(trip, {});
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise((resolve) => doc.on("end", resolve));
  const pages = doc.bufferedPageRange().count;
  doc.end();
  await done;
  return { written: text.mock.calls.map(([t]) => t), pages, bytes: Buffer.concat(chunks) };
}

afterEach(() => vi.restoreAllMocks());

describe("clean", () => {
  test("keeps accented letters and currency signs, and drops what the fonts can't draw", () => {
    expect(clean("Sensō-ji, Tōkyō")).toBe("Sensō-ji, Tōkyō");
    expect(clean("Kraków · Đà Nẵng · €10–₩500")).toBe("Kraków · Đà Nẵng · €10–₩500");
    expect(clean("Ueno Park (上野公園) 🌸")).toBe("Ueno Park");
    expect(clean("MCO → HND")).toBe("MCO to HND");
    expect(clean(null)).toBe("");
  });

  test("every character it keeps is in every embedded font", () => {
    const fontkit = createRequire(createRequire(import.meta.url).resolve("pdfkit"))("fontkit");
    const all = Array.from({ length: 0x2200 - 0x21 }, (_, i) => String.fromCodePoint(0x21 + i)).filter((c) => clean(c) === c);
    for (const name of ["Fraunces-Bold", "Nunito-Regular", "Nunito-Bold", "Nunito-ExtraBold"]) {
      const font = fontkit.openSync(fileURLToPath(new URL(`./pdfAssets/${name}.ttf`, import.meta.url)));
      // (soft hyphens are invisible)
      expect(all.filter((c) => c !== "\u00ad" && !font.hasGlyphForCodePoint(c.codePointAt(0)))).toEqual([]);
    }
  });
});

describe("buildTripPdf", () => {
  test("has the trip, its reservations and codes, and its days", async () => {
    const { written, bytes } = await build(readyTrip());
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    for (const t of ["Your Japan Trip", "United UA 123", "MCO to HND", "FLIGHT-CODE-1", "HOTEL-CODE-1", "Arrival", "Senso-ji"]) expect(written).toContain(t);
  });

  test("cities are listed with their state and country", async () => {
    const trip = readyTrip();
    trip.itinerary_data._form_data = { country: "United States", cities: [{ name: "Pensacola, FL" }, { name: "Austin, TX" }] };
    const { written } = await build({ ...trip, foodSpots: { "Austin, TX": [{ name: "Tacos" }] } });
    expect(written.filter((t) => t === "Pensacola, Florida, United States")).toHaveLength(2); // cover, stays
    expect(written).toContain("AUSTIN, TEXAS, UNITED STATES");
  });

  test("a normal day fits on one page", async () => {
    const day = { date: "Day 1", title: "Arrival", markers: ["s1", "s1", "s1", "s1"], notes: ["Bring cash.", "Buy a transit card."], rainyDayBackup: "Visit a museum.", hotel: { name: "Inn", address: "Ginza" } };
    const { pages } = await build(readyTrip({ days: [day] }));
    expect(pages).toBe(3); // cover, reservations, day
  });

  test("text too long for one page still prints in full", async () => {
    const notes = Array.from({ length: 80 }, (_, i) => `Tip ${i + 1}: keep some cash for small shops that don't take cards.`);
    const { written, pages } = await build(readyTrip({ days: [{ title: "Long", markers: [], notes }] }));
    expect(written).toContain(`• ${notes[79]}`);
    expect(pages).toBeGreaterThan(3);
  });

  test("works for a trip with hardly any details", async () => {
    const { written } = await build({ destination: null, itinerary_data: { days: [] } });
    expect(written).toContain("Your Trip");
  });
});
