// Where the traveler stays in each city: a hotel, an Airbnb or rental, friends or family, or
// not booked yet. On a form's city: homebaseType "hotel" | "custom" | "skip"; a custom place
// has customKind "rental" or "friends" (drafts from before it was asked have none). Addresses
// are optional: a hotel can be found on the map by its name.

export const CUSTOM_KINDS = { rental: "An Airbnb or rental", friends: "Friends or family" };

// "hotel", "rental", "friends", "custom" (an older draft's own address), "skip" or null
export function stayKind(city) {
  if (city?.homebaseType === "custom") return CUSTOM_KINDS[city.customKind] ? city.customKind : "custom";
  return city?.homebaseType || null;
}

// For prompts, the PDF and the review: "Park Hyatt Tokyo, 3-7-1 Nishi-Shinjuku", "An Airbnb or
// rental, 12 Main St", "Friends or family (address not given)", "Not booked yet"
export function staySummary(city) {
  const kind = stayKind(city);
  if (kind === "hotel") return [city.hotel?.name || "A hotel", city.hotel?.address].filter(Boolean).join(", ");
  if (kind === "skip") return "Not booked yet";
  if (!kind) return "";
  const label = CUSTOM_KINDS[kind] || "Their own place";
  return city.customAddress ? `${label}, ${city.customAddress}` : `${label} (address not given)`;
}

// The name of the homebase pin on the trip's map
export function homebaseName(city) {
  const kind = stayKind(city);
  if (kind === "hotel") return city.hotel?.name || "Your hotel";
  if (kind === "rental") return "Your Airbnb";
  if (kind === "friends") return "Where you're staying";
  return "Your homebase";
}

// Every city has somewhere to stay: lodging needn't come up in the budget questions
export const allStaysBooked = (cities = []) => cities.length > 0 && cities.every((c) => c.homebaseType === "hotel" || c.homebaseType === "custom");
