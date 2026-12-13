// City photos for trip cards (issue #121), from POST /api/city-images (server/cityImages.js).
//
// Kept in memory for the session: each city is asked for once, however many cards show it.
// Cards rendered together are sent in one request. A city the server hasn't looked up yet
// ({ pending: true }, it limits Unsplash lookups) is asked for again a few seconds later.
import { useEffect, useSyncExternalStore } from "react";
import { apiJson } from "./api";
import { cityKey } from "../../shared/cityKey.js";

export { cityKey };

// Where the credit on a photo links to, with the tags Unsplash asks for
export const UNSPLASH_URL = "https://unsplash.com/?utm_source=triptai&utm_medium=referral";

const MAX_PER_REQUEST = 30;
const RETRIES = 4;
const RETRY_MS = 4000;

// key -> { loading: true } | { image } (image null when there's no photo)
const cache = new Map();
const listeners = new Set();
let queue = new Map();
let timer = null;

const notify = () => listeners.forEach((fn) => fn());
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

function settle(key, image) {
  cache.set(key, { image: image || null });
}

async function flush() {
  timer = null;
  const places = [...queue.values()];
  queue = new Map();
  for (let i = 0; i < places.length; i += MAX_PER_REQUEST) {
    const batch = places.slice(i, i + MAX_PER_REQUEST);
    try {
      const { images = {} } = await apiJson("POST", "/api/city-images", { places: batch.map(({ city, country }) => ({ city, country })) }, { auth: true });
      for (const place of batch) {
        const image = images[place.key];
        if (image?.pending && place.attempt < RETRIES) {
          setTimeout(() => enqueue({ ...place, attempt: place.attempt + 1 }), RETRY_MS * (place.attempt + 1));
        } else {
          settle(place.key, image?.pending ? null : image);
        }
      }
    } catch {
      batch.forEach((place) => settle(place.key, null));
    }
  }
  notify();
}

function enqueue(place) {
  queue.set(place.key, place);
  if (!timer) timer = setTimeout(flush, 30);
}

function request(city, country) {
  const key = cityKey(city, country);
  if (cache.has(key)) return;
  cache.set(key, { loading: true });
  enqueue({ key, city, country, attempt: 0 });
}

// { loading, image } for a city; image is { hero, thumb, photographer, photographerUrl, sourceUrl } or null.
// No city: { loading: false, image: null }.
export function useCityImage(city, country) {
  const key = city ? cityKey(city, country) : null;
  const entry = useSyncExternalStore(subscribe, () => (key ? cache.get(key) : undefined));
  useEffect(() => {
    if (key) request(city, country);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!key) return { loading: false, image: null };
  return { loading: !entry || !!entry.loading, image: entry?.image || null };
}

// For tests
export function resetCityImages() {
  cache.clear();
  queue = new Map();
  clearTimeout(timer);
  timer = null;
}
