import { usState } from "../../shared/tripName.js";

// Photos for the dashboard, served from public/destinations (Unsplash License: free to use,
// no attribution required). Trip cards try a photo of the trip's city first (issue #121,
// src/utils/cityImages.js); these are the fallback, and a plain tile after that.
const IMAGES = {
  "Japan": "/destinations/japan.jpg",
  "France": "/destinations/france.jpg",
  "Greece": "/destinations/greece.jpg",
  "Indonesia": "/destinations/indonesia.jpg",
  "Iceland": "/destinations/iceland.jpg",
  "Portugal": "/destinations/portugal.jpg",
  "Spain": "/destinations/spain.jpg",
  "United States": "/destinations/united-states.jpg",
  "Mexico": "/destinations/mexico.jpg",
  "Puerto Rico": "/destinations/puerto-rico.jpg",
  // US states: used for trips whose cities are in that state ("Denver, CO")
  "Colorado": "/destinations/colorado.jpg",
  "Florida": "/destinations/florida.jpg",
};

// Cities, matched on the name before any comma ("Chattanooga, TN" → "Chattanooga")
const CITY_IMAGES = {
  "Chattanooga": "/destinations/chattanooga.jpg",
};
const cityName = (city) => String(city).split(",")[0].trim().toLowerCase();
const CITY_LOOKUP = Object.fromEntries(Object.entries(CITY_IMAGES).map(([name, src]) => [name.toLowerCase(), src]));

// A hand-picked photo of one of these cities, or null. These win over looked-up city photos.
export function curatedCityImage(cities = []) {
  for (const city of cities || []) {
    const src = CITY_LOOKUP[cityName(city)];
    if (src) return src;
  }
  return null;
}

// A trip's photo, most specific first: one of its cities, then its US state, then its country
// (or the name passed, e.g. "Colorado" from the calendar)
export function destinationImage(country, cities = []) {
  for (const city of cities || []) {
    const src = CITY_LOOKUP[cityName(city)];
    if (src) return src;
  }
  if (CITY_LOOKUP[cityName(country || "")]) return CITY_LOOKUP[cityName(country)];
  if (country === "United States") {
    for (const city of cities || []) {
      const state = usState(city);
      if (state && IMAGES[state]) return IMAGES[state];
    }
  }
  return IMAGES[country] || null;
}

// Destinations we can show with a photo, for "ideas" and the first-trip screen
export const FEATURED_DESTINATIONS = [
  { name: "Greece", tag: "Island hopping · Santorini" },
  { name: "Japan", tag: "Temples & neon · Kyoto, Tokyo" },
  { name: "Indonesia", tag: "Temples & beaches · Bali" },
  { name: "Iceland", tag: "Road trip · waterfalls & canyons" },
  { name: "Puerto Rico", tag: "Beaches · Old San Juan" },
  { name: "Portugal", tag: "Trams & tiles · Lisbon" },
  { name: "France", tag: "Classic city break · Paris" },
  { name: "Mexico", tag: "Food & color · Mexico City" },
].map((d) => ({ ...d, image: IMAGES[d.name] }));
