// The Food map tab's filters (issue #158 follow-up): which of the day's stops to show food
// for, and how far from its stop a place may be. Shared by the map and the list so they agree.
import { usesMiles } from "./helpers";

export const ALL_STOPS = "all";
export const DEFAULT_FOOD_FILTER = { stop: ALL_STOPS, maxKm: null };

// Distance choices: [{ km, label }], in the units the traveler reads (miles for US English)
export function distanceOptions() {
  if (usesMiles()) {
    return [0.25, 0.5, 1].map((mi) => ({ km: mi * 1.609344, label: `Within ${mi} mi` }));
  }
  return [
    { km: 0.25, label: "Within 250 m" },
    { km: 0.5, label: "Within 500 m" },
    { km: 1, label: "Within 1 km" },
  ];
}

// The stops to show, each with its places to eat within the distance:
// [{ key, n (the stop's number in the day), places }]. Stops without a saved list get [].
export function filterDayFood(markers = [], nearbyFood = {}, { stop = ALL_STOPS, maxKm = null } = {}) {
  return markers
    .map((key, i) => ({ key, n: i + 1 }))
    .filter(({ key }) => stop === ALL_STOPS || key === stop)
    .map(({ key, n }) => ({
      key,
      n,
      places: (nearbyFood[key]?.spots || []).filter((p) => maxKm == null || (Number.isFinite(p.km) && p.km <= maxKm + 1e-9)),
    }));
}
