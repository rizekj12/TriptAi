import { describe, test, expect } from "vitest";
import { filterDayFood, ALL_STOPS } from "./foodMap";

const nearbyFood = {
  a: { spots: [{ name: "A1", km: 0.1 }, { name: "A2", km: 0.7 }] },
  b: { spots: [{ name: "B1", km: 0.3 }] },
};

describe("filterDayFood", () => {
  test("every stop by default, keeping each stop's number", () => {
    expect(filterDayFood(["a", "b", "c"], nearbyFood)).toEqual([
      { key: "a", n: 1, places: nearbyFood.a.spots },
      { key: "b", n: 2, places: nearbyFood.b.spots },
      { key: "c", n: 3, places: [] },
    ]);
  });

  test("one stop, within a distance", () => {
    expect(filterDayFood(["a", "b"], nearbyFood, { stop: "b", maxKm: null })).toEqual([{ key: "b", n: 2, places: nearbyFood.b.spots }]);
    expect(filterDayFood(["a", "b"], nearbyFood, { stop: ALL_STOPS, maxKm: 0.5 }).map((s) => s.places.map((p) => p.name))).toEqual([["A1"], ["B1"]]);
    expect(filterDayFood(["a", "b"], nearbyFood, { stop: "a", maxKm: 0.25 })[0].places.map((p) => p.name)).toEqual(["A1"]);
  });
});
