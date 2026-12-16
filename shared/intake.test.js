// The AI chat's trip details (issue #113): only values the questionnaire would accept get in
import { describe, test, expect } from "vitest";
import { applyIntakeUpdates, matchCountry, questionTopic, describeTrip, INTAKE_RESPONSE_SCHEMA } from "./intake.js";
import { blankPreferences } from "./tripPreferences.js";

const blankCity = { name: "", checkIn: "", checkOut: "", homebaseType: null, hotel: { name: "", address: "" }, customAddress: "", hotelAddressStatus: "idle", customAddressStatus: "idle" };
const form = (extra = {}) => ({ country: "", cities: [blankCity], travelStyle: "", vacationType: "", reservations: { flights: [], hotels: [] }, preferences: blankPreferences(), ...extra });
const none = Object.fromEntries(Object.keys(INTAKE_RESPONSE_SCHEMA.properties.updates.properties).map((k) => [k, null]));
const apply = (updates, f = form()) => applyIntakeUpdates(f, { ...none, ...updates }, { today: "2027-01-10" });

describe("applyIntakeUpdates", () => {
  test("one message can fill several questions", () => {
    const { formData, changed, problems } = apply({
      country: "japan",
      cities: [{ name: "Tokyo", check_in: "2027-04-01", check_out: "2027-04-05", stay: null }, { name: "Kyoto", check_in: "2027-04-05", check_out: "2027-04-09", stay: "skip" }],
      group_type: "couple",
      travelers: { kids: 0, teens: 0, adults: 2, seniors: 0 },
      interests: [{ id: "food", weight: 3 }, { id: "history", weight: 1 }],
      budget: { min: 3000, max: 5000, per: "total", currency: "USD" },
      vacation_type: "balanced",
      pets: false,
    });
    expect(problems).toEqual([]);
    expect(formData.country).toBe("Japan");
    expect(formData.cities.map((c) => [c.name, c.checkIn, c.checkOut, c.homebaseType])).toEqual([
      ["Tokyo", "2027-04-01", "2027-04-05", null],
      ["Kyoto", "2027-04-05", "2027-04-09", "skip"],
    ]);
    expect(formData.preferences.groupType).toEqual({ value: "couple", noPreference: false });
    expect(formData.preferences.interests.value).toEqual({ food: 3, history: 1 });
    expect(formData.preferences.budget.value).toEqual({ min: 3000, max: 5000, per: "total", currency: "USD" });
    expect(formData.vacationType).toBe("balanced");
    expect(changed).toEqual(["country", "cities", "vacation_type", "group_type", "travelers", "budget", "interests"]);
  });

  test("values the questionnaire wouldn't accept are dropped", () => {
    const { formData, changed, problems } = apply({
      country: "Narnia",
      travel_style: "sleepy",
      food_adventure: 9,
      interests: [{ id: "food", weight: 7 }],
      budget: { min: 5000, max: 100, per: "total", currency: "USD" },
      arrival_time: "25:99",
    });
    expect(formData).toEqual(form());
    expect(changed).toEqual([]);
    expect(problems).toEqual(["unknown_country"]);
  });

  test("dates must be in order, not in the past, and the trip at most 14 days", () => {
    const f = form({ country: "Japan" });
    expect(apply({ cities: [{ name: "Tokyo", check_in: "2027-04-05", check_out: "2027-04-01", stay: null }] }, f).problems).toEqual(["bad_dates"]);
    expect(apply({ cities: [{ name: "Tokyo", check_in: "2026-12-01", check_out: "2026-12-05", stay: null }] }, f).problems).toEqual(["past_dates"]);
    // A start date on its own is kept, and its end date filled in later
    const start = apply({ cities: [{ name: "Tokyo", check_in: "2027-04-03", check_out: null, stay: null }] }, f).formData;
    expect(start.cities[0]).toMatchObject({ checkIn: "2027-04-03", checkOut: "" });
    expect(apply({ cities: [{ name: "Tokyo", check_in: "2027-04-03", check_out: "2027-04-07", stay: null }] }, start).formData.cities[0]).toMatchObject({ checkIn: "2027-04-03", checkOut: "2027-04-07" });
    const long = apply({ cities: [{ name: "Tokyo", check_in: "2027-04-01", check_out: "2027-04-20", stay: null }] }, f);
    expect(long.problems).toEqual(["too_long"]);
    expect(long.formData.cities[0]).toMatchObject({ name: "Tokyo", checkIn: "", checkOut: "" });
  });

  test("known cities keep their hotel; a new country starts the cities over", () => {
    const hotelCity = { ...blankCity, name: "Tokyo", checkIn: "2027-04-01", checkOut: "2027-04-05", homebaseType: "hotel", hotel: { name: "Gracery", address: "Shinjuku" }, hotelAddressStatus: "valid" };
    const f = form({ country: "Japan", cities: [hotelCity] });
    const more = apply({ cities: [{ name: "tokyo", check_in: null, check_out: null, stay: null }, { name: "Osaka", check_in: null, check_out: null, stay: null }] }, f);
    expect(more.formData.cities[0]).toMatchObject({ name: "Tokyo", hotel: { name: "Gracery", address: "Shinjuku" }, checkIn: "2027-04-01" });
    expect(more.formData.cities[1]).toMatchObject({ name: "Osaka", homebaseType: null });

    const moved = apply({ country: "Portugal" }, f);
    expect(moved.formData.cities).toEqual([blankCity]);
  });

  test("a hotel they chose becomes the city's stay, with the address the server found", () => {
    const f = form({ country: "Japan", cities: [{ ...blankCity, name: "Tokyo", homebaseType: "skip" }] });
    const city = (extra) => ({ name: "Tokyo", check_in: null, check_out: null, stay: null, ...extra });

    const found = apply({ cities: [city({ hotel: "Park Hyatt Tokyo", hotel_address: "3-7-1-2 Nishi-Shinjuku, Tokyo", hotel_coords: [35.685, 139.691] })] }, f);
    expect(found.formData.cities[0]).toMatchObject({
      homebaseType: "hotel",
      hotel: { name: "Park Hyatt Tokyo", address: "3-7-1-2 Nishi-Shinjuku, Tokyo", coords: [35.685, 139.691] },
      hotelAddressStatus: "valid",
    });

    // Not on the map: the name only (enough to plan with)
    const named = apply({ cities: [city({ hotel: "Hotel Nowhere" })] }, f);
    expect(named.formData.cities[0]).toMatchObject({ homebaseType: "hotel", hotel: { name: "Hotel Nowhere", address: "" }, hotelAddressStatus: "idle" });

    // The same hotel again keeps what's known
    const again = apply({ cities: [city({ hotel: "park hyatt tokyo" })] }, found.formData);
    expect(again.changed).toEqual([]);
  });

  test("a hotel's address can come later, or be skipped", () => {
    const f = form({ country: "Japan", cities: [{ ...blankCity, name: "Tokyo", homebaseType: "hotel", hotel: { name: "Hotel Nowhere", address: "" } }] });
    const city = (hotel_address, extra = {}) => ({ name: "Tokyo", check_in: null, check_out: null, stay: null, hotel: null, hotel_address, ...extra });
    const sent = apply({ cities: [city("1-2-3 Shinjuku, Tokyo", { hotel_coords: [35.69, 139.7] })] }, f).formData.cities[0];
    expect(sent).toMatchObject({ hotel: { name: "Hotel Nowhere", address: "1-2-3 Shinjuku, Tokyo", coords: [35.69, 139.7] }, hotelAddressStatus: "valid" });
    const skipped = apply({ cities: [city("skip")] }, f).formData.cities[0];
    expect(skipped).toMatchObject({ hotel: { name: "Hotel Nowhere", address: "" }, hotelAddressSkipped: true });
  });

  test("an Airbnb or friends' place is a custom stay of that kind", () => {
    const f = form({ country: "Japan", cities: [{ ...blankCity, name: "Tokyo" }] });
    const city = (stay) => ({ name: "Tokyo", check_in: null, check_out: null, stay, hotel: null });
    expect(apply({ cities: [city("rental")] }, f).formData.cities[0]).toMatchObject({ homebaseType: "custom", customKind: "rental" });
    const friends = apply({ cities: [city("friends")] }, f).formData;
    expect(friends.cities[0]).toMatchObject({ homebaseType: "custom", customKind: "friends" });
    expect(apply({ cities: [city("skip")] }, friends).formData.cities[0]).toMatchObject({ homebaseType: "skip", customKind: null });
  });

  test("no cities without a country, and nothing changes for nulls", () => {
    expect(apply({ cities: [{ name: "Tokyo", check_in: null, check_out: null, stay: null }] }).changed).toEqual([]);
    expect(apply({}).changed).toEqual([]);
  });
});

test("matchCountry knows aliases and ignores accents and case", () => {
  expect(matchCountry("usa")).toBe("United States");
  expect(matchCountry("curacao")).toBe("Curaçao");
  expect(matchCountry("Bali")).toBe("Indonesia");
  expect(matchCountry("Atlantis")).toBeNull();
});

test("questionTopic describes the questionnaire's questions, by key", () => {
  const f = form({ cities: [{ ...blankCity, name: "Tokyo" }] });
  expect(questionTopic("city-dates-0", f)).toContain("Tokyo");
  expect(questionTopic("budget", f)).toContain("budget");
  expect(questionTopic("drop table trips", f)).toBeNull();
});

test("describeTrip lists only what's known", () => {
  const { formData } = apply({ country: "Japan", cities: [{ name: "Tokyo", check_in: "2027-04-01", check_out: "2027-04-05", stay: "skip" }], group_type: "solo" });
  const text = describeTrip(formData);
  expect(text).toContain("Country: Japan");
  expect(text).toContain("City 1: Tokyo, 2027-04-01 to 2027-04-05, staying: Not booked yet");
  expect(text).toContain("Group: Solo");
  expect(text).not.toContain("No preference");
});
