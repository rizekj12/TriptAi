// Helpers for a place to eat's details on the Food map (issue #158).
import { gmaps } from "./helpers";

const DAYS = { Mo: "Mon", Tu: "Tue", We: "Wed", Th: "Thu", Fr: "Fri", Sa: "Sat", Su: "Sun", PH: "Holidays" };

// OpenStreetMap opening hours ("Mo-Fr 11:00-22:00; Sa,Su 12:00-23:00; Th off") as readable
// lines (["Mon–Fri 11:00 AM–10:00 PM", "Sat, Sun 12:00 PM–11:00 PM", "Thu closed"]), times in
// the reader's clock (`locale`). Unusual rules come through mostly as written.
export function formatHours(osm, locale) {
  if (!osm) return [];
  const time = (h, m) =>
    Number(h) >= 24 && m === "00"
      ? "midnight"
      : new Date(2000, 0, 1, Number(h) % 24, Number(m)).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  return String(osm)
    .split(";")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) =>
      line === "24/7"
        ? "Open 24 hours"
        : line
            .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (d) => DAYS[d])
            .replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h, m) => time(h, m))
            .replace(/\s*-\s*/g, "–")
            .replace(/,(?=\S)/g, ", ")
            .replace(/\b(off|closed)\b/gi, "closed")
            .replace(/^(?=\d)/, "Every day ")
    );
}

// Links for a place to eat `place` ({ name, address, coords }) near the stop `near`
// ({ coords }) in `city`, plus its `details` (server: foodPlaceDetails) when the map has them:
// [{ id, label, href }]. Walking directions start from the stop.
export function foodPlaceLinks({ place, near, city, details }) {
  const where = place.address ? `${place.name}, ${place.address}` : `${place.name} ${city || ""}`.trim();
  const links = [];
  if (Array.isArray(near?.coords)) {
    const params = new URLSearchParams({ api: "1", origin: near.coords.join(","), destination: where, travelmode: "walking" });
    links.push({ id: "walk", label: "Walk here", href: `https://www.google.com/maps/dir/?${params}` });
  }
  links.push({ id: "google", label: "Google Maps", href: gmaps(where) });
  const apple = new URLSearchParams({ q: place.name });
  if (Array.isArray(place.coords)) apple.set("ll", place.coords.join(","));
  links.push({ id: "apple", label: "Apple Maps", href: `https://maps.apple.com/?${apple}` });
  if (details?.website) links.push({ id: "website", label: "Website", href: details.website });
  if (details?.phone) links.push({ id: "call", label: "Call", href: `tel:${details.phone.replace(/[^\d+]/g, "")}` });
  return links;
}
