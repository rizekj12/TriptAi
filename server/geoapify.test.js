// Locating the traveler's hotel or homebase (issue #35): saved coordinates first, then the
// address, then (for hotels) the hotel's name. fetch is mocked.
import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { locateHomebase, geocodePlace, geocodeCity, cityState, sameName, foodPlacesNearby, foodPlaceDetails } from "./geoapify.js";

const answers = [];
const fetchMock = vi.fn(async (url) => ({ json: async () => answers.shift()?.(url) ?? { results: [] } }));
const result = (extra) => ({ results: [{ lat: 35.69, lon: 139.70, result_type: "amenity", rank: { confidence: 0.9 }, formatted: "x", ...extra }] });

beforeEach(() => {
  answers.length = 0;
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const hotel = (extra = {}) => ({ name: "Tokyo", homebaseType: "hotel", hotel: { name: "Hotel Gracery", address: "1-19-1 Kabukicho", ...extra } });

describe("locateHomebase", () => {
  test("uses coordinates saved in the questionnaire without any lookup", async () => {
    expect(await locateHomebase(hotel({ coords: [35.69, 139.70] }), "key")).toEqual({ type: "hotel", name: "Hotel Gracery", coords: [35.69, 139.70] });
    expect(await locateHomebase({ homebaseType: "custom", customAddress: "x", customCoords: [1, 2] }, "key")).toMatchObject({ name: "Your homebase", coords: [1, 2] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("geocodes the address when nothing is saved", async () => {
    answers.push(() => result({ result_type: "building" }));
    expect((await locateHomebase(hotel(), "key")).coords).toEqual([35.69, 139.70]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("for a hotel whose address can't be pinned, searches by its name around the city", async () => {
    answers.push(
      () => result({ rank: { confidence: 0.2 } }), // address: not precise enough
      (url) => (expect(decodeURIComponent(url)).toContain("text=Tokyo, Japan"), result({ lat: 35.68, lon: 139.76 })), // city center
      (url) => (expect(decodeURIComponent(url)).toContain("text=Hotel Gracery, Tokyo, Japan"), result({ name: "Hotel Gracery Shinjuku", lat: 35.6946, lon: 139.7016 }))
    );
    expect((await locateHomebase(hotel(), "key", { country: "Japan" })).coords).toEqual([35.6946, 139.7016]);
  });

  test("a custom address that can't be pinned stays unpinned (no name to search)", async () => {
    answers.push(() => result({ rank: { confidence: 0.1 } }));
    expect(await locateHomebase({ name: "Tokyo", homebaseType: "custom", customAddress: "somewhere" }, "key")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("no homebase, or no key and nothing saved", async () => {
    expect(await locateHomebase({ homebaseType: "none" }, "key")).toBeNull();
    expect(await locateHomebase(hotel(), undefined)).toBeNull();
  });
});

// Real results from Geoapify for restaurants Claude suggested in Kyoto (issue #47 follow-up)
describe("sameName", () => {
  const kyoto = ["Kyoto", "Japan"];
  test.each([
    ["Kikunoi", "Kikunoi"],
    ["Honke Owariya", "Honke Owariya"],
    ["Katsukura", "katsukura"],
    ["Omen", "Omen (Ponta-chō)"],
    ["Yoshikawa Inn", "Tempura Yoshikawa (iK)"],
    ["Nishin Soba Matsuba", "総本家にしんそば松葉本店 Soba Matsuba"],
    ["Arabica Kyoto Higashiyama", "% Arabica"],
    ["Senso-ji Temple", "Sensō Ji"],
  ])("%s is %s", (asked, found) => expect(sameName(asked, found, kyoto)).toBe(true));

  test.each([
    ["Gion Karyo", "Gion Misen"],
    ["Ippudo Kyoto", "Hilton Kyoto"],
    ["Kyoto Ramen Koji", "Kyoto Ramen Zenkichi"],
    ["Ganko Sushi", "Sushi"],
    ["Tenkaippin Kyoto Kawaramachi", "R&B Hotel Kyoto Shijo Kawaramachi"],
    ["Pontocho Alley Restaurants", "Beef Cutlet Kyoto"],
    ["Kikunoi", undefined],
  ])("%s is not %s", (asked, found) => expect(sameName(asked, found, kyoto)).toBe(false));
});

describe("geocodePlace", () => {
  const center = { lat: 35.01, lon: 135.77 };
  test("searches by name and city, and trusts the name over the confidence score", async () => {
    answers.push((url) => (expect(decodeURIComponent(url)).toContain("text=Omen, Kyoto, Japan"), result({ name: "Omen (Ponta-chō)", rank: { confidence: 0 } })));
    expect(await geocodePlace({ name: "Omen", city: "Kyoto", country: "Japan" }, center, "key")).toMatchObject({ coords: [35.69, 139.70] });
    answers.push(() => result({ name: "Hilton Kyoto", rank: { confidence: 1 } }));
    expect(await geocodePlace({ name: "Ippudo Kyoto", city: "Kyoto", country: "Japan" }, center, "key")).toBeNull();
  });

  test("only venues and buildings, not streets or districts", async () => {
    answers.push(() => result({ name: "Arashiyama", result_type: "city" }));
    expect(await geocodePlace({ name: "Arashiyama", city: "Kyoto" }, center, "key")).toBeNull();
  });
});

describe("foodPlacesNearby (issue #158)", () => {
  test("named places to eat around a point, English names first, with a cuisine and dietary filter", async () => {
    answers.push(() => ({
      features: [
        { properties: { name: "スターバックス", name_international: { en: "Starbucks" }, categories: ["catering.cafe"], lat: 35.7, lon: 139.7, formatted: "Ueno" } },
        { properties: { name: "Soba Ya", catering: { cuisine: "japanese;noodle" }, lat: 35.71, lon: 139.71, address_line2: "Taito" } },
        { properties: { categories: ["catering.restaurant"], lat: 35.7, lon: 139.7 } },
      ],
    }));
    const places = await foodPlacesNearby([35.7156, 139.7745], "key", { radius: 600, conditions: ["vegan"] });
    expect(places).toEqual([
      { name: "Starbucks", cuisine: "Cafe", address: "Ueno", coords: [35.7, 139.7] },
      { name: "Soba Ya", cuisine: "Japanese", address: "Taito", coords: [35.71, 139.71] },
    ]);
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.pathname).toBe("/v2/places");
    expect(url.searchParams.get("filter")).toBe("circle:139.7745,35.7156,600");
    expect(url.searchParams.get("conditions")).toBe("vegan");
  });
});

describe("foodPlaceDetails (issue #158)", () => {
  const nyc = {
    name: "Mr. Taka Ramen",
    lat: 40.72,
    lon: -73.98,
    opening_hours: "Mo-Su 12:00-23:00",
    website: "www.mrtakaramen.net",
    contact: { phone: "+1-212-254-1508;+1-212-000-0000" },
    facilities: { takeaway: true, outdoor_seating: false, internet_access: true },
    catering: { cuisine: "ramen", diet: { vegan: true, vegetarian: false } },
  };

  test("the matching place's hours, website, phone, diet options and facilities", async () => {
    answers.push((url) => {
      const u = new URL(url);
      expect(u.searchParams.get("filter")).toBe("circle:-73.98,40.72,80");
      return { features: [{ properties: { name: "Other Place" } }, { properties: nyc }] };
    });
    expect(await foodPlaceDetails({ name: "Mr Taka Ramen", coords: [40.72, -73.98] }, "key")).toEqual({
      hours: "Mo-Su 12:00-23:00",
      website: "https://www.mrtakaramen.net/",
      phone: "+1-212-254-1508",
      diet: ["Vegan options"],
      features: ["Takeaway"],
      photo: null,
    });
  });

  test("matches the English name of a place named in another script", async () => {
    answers.push(() => ({ features: [{ properties: { name: "つし馬", name_international: { en: "Tsushima" } } }] }));
    expect(await foodPlaceDetails({ name: "Tsushima", coords: [35.7, 139.8] }, "key")).toEqual({
      hours: null, website: null, phone: null, diet: [], features: [], photo: null,
    });
  });

  test("null when no place nearby has that name; unsafe websites are dropped", async () => {
    answers.push(() => ({ features: [{ properties: { name: "Somewhere Else" } }] }));
    expect(await foodPlaceDetails({ name: "Tsushima", coords: [35.7, 139.8] }, "key")).toBeNull();
    answers.push(() => ({ features: [{ properties: { name: "Tsushima", website: "javascript:alert(1)" } }] }));
    expect((await foodPlaceDetails({ name: "Tsushima", coords: [35.7, 139.8] }, "key")).website).toBeNull();
  });
});

describe("geocodeCity", () => {
  test("searches only within the trip's country (San José, Costa Rica isn't San Jose, California)", async () => {
    answers.push(() => ({ results: [{ lat: 9.933, lon: -84.08 }] }));
    expect(await geocodeCity("San José", "Costa Rica", "key")).toEqual({ lat: 9.933, lon: -84.08 });
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.searchParams.get("filter")).toBe("countrycode:cr");
    expect(url.searchParams.get("type")).toBe("city");
  });

  test("a country we don't know isn't filtered", async () => {
    answers.push(() => ({ results: [] }));
    expect(await geocodeCity("Somewhere", "Atlantis", "key")).toBeNull();
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get("filter")).toBeNull();
  });
});

describe("cityState", () => {
  test("the state in English, or null when there isn't one or the lookup fails", async () => {
    answers.push(() => ({ results: [{ state: "Catalonia" }] }));
    expect(await cityState("Barcelona", "Spain", "key")).toBe("Catalonia");
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get("lang")).toBe("en");
    answers.push(() => ({ results: [] }));
    expect(await cityState("Nowhere", "Spain", "key")).toBeNull();
    answers.push(() => { throw new Error("offline"); });
    expect(await cityState("Barcelona", "Spain", "key")).toBeNull();
    expect(await cityState("Barcelona", "Spain", undefined)).toBeNull();
  });
});
