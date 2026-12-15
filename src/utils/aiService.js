import { days as mockDays } from "../data/days";
import { spots as mockSpots } from "../data/spots";
import { HOTELS } from "../data/hotels";
import { sampleEvents } from "../data/events";
import { apiJson, apiRequest } from "./api";
import { savePending, saveTrip, saveFailed } from "./trips";
import { usesMiles } from "./helpers";

// Mock itinerary generator
async function generateMockItinerary(_formData) {
  // Mock mode: sample data instead of calling the API. Don't log formData: it holds reservations.

  // Simulate API delay (long enough to see the loading screen)
  await new Promise((resolve) => setTimeout(resolve, 6000));

  // Return your existing Japan trip data with events
  const mockItinerary = {
    days: mockDays,
    spots: mockSpots,
    events: sampleEvents,
    hotels: {
      tokyo_akiba: HOTELS.tokyo_akiba,
      kyoto_rokujo: HOTELS.kyoto_rokujo,
      tokyo_tamachi: HOTELS.tokyo_tamachi,
    },
  };

  return mockItinerary;
}

// Saves the trip as pending and kicks off generation without waiting for it.
// The server builds the prompt, calls Claude and writes the itinerary back to the
// trip row, so it finishes even if the user leaves the page. Returns the saved row —
// pending, or failed (with _error) if generation couldn't be started.
export async function startGeneration({ id, formData }) {
  const row = await savePending({ id, formData });

  if (import.meta.env.VITE_USE_MOCK_DATA === "true") {
    generateMockItinerary(formData)
      .then((itinerary) => saveTrip({ id: row.id, country: formData.country, formData, itinerary }))
      .catch(console.error);
    return row;
  }

  try {
    await requestGeneration(row.id);
    return row;
  } catch (err) {
    console.error("Couldn't start generation:", err);
    // Don't leave the trip stuck on pending
    return saveFailed({ id: row.id, formData, error: err.message }).catch(() => row);
  }
}

function requestGeneration(tripId) {
  return postToServer("/api/generate-itinerary", { tripId });
}

// Returns { spots, homebase } for a city on this trip. spots is the full list: the first
// call generates 12, each later call adds 10 more. homebase is the hotel/address location
// ({ type, name, coords }) or null. homebaseOnly skips new spots and just fills in the
// homebase. The server saves both on the trip.
// Food near each stop of a day (issue #158, server/dayFood.js): { nearbyFood } for the whole trip
export const loadDayFood = (tripId, dayKey) =>
  apiJson("POST", `/api/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayKey)}/food`, null, { auth: true });

export function loadMoreFoodSpots({ tripId, city, homebaseOnly = false }) {
  return postToServer("/api/food-spots", { tripId, city, homebaseOnly });
}

// Replaces a trip's local events with real listings (owner only): { events, source, checkedAt }
export const refreshTripEvents = (tripId) => apiJson("POST", `/api/trips/${tripId}/events`, null, { auth: true });

// Downloads an offline PDF of a ready trip (day maps, stops, events, food spots)
export async function downloadTripPdf({ tripId, filename }) {
  const response = await authedPost("/api/trip-pdf", { tripId, miles: usesMiles() });
  const blob = await response.blob();

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// POSTs JSON to our Express API and returns the parsed JSON reply
async function postToServer(path, body) {
  const response = await authedPost(path, body);
  return response.json().catch(() => ({}));
}

const authedPost = (path, body) => apiRequest("POST", path, body, { auth: true });

// ---- Travel Crew (server/crew.js) ----

export const getCrew = (tripId) => apiJson("GET", `/api/trips/${tripId}/crew`, null, { auth: true });
// Gets the invite link and settings: { token, expiresAt, requireApproval, travelers, maxTravelers }.
// `options` can reset the link ({ reset: true }) or change { requireApproval }.
export const getInviteToken = (tripId, options = {}) =>
  apiJson("POST", `/api/trips/${tripId}/invite`, options, { auth: true });
export const removeCrewMember = (tripId, memberId) =>
  apiJson("DELETE", `/api/trips/${tripId}/crew/${memberId}`, null, { auth: true });
// Owner answers a join request; `decision` is "approve" or "deny"
export const answerJoinRequest = (tripId, memberId, decision) =>
  apiJson("POST", `/api/trips/${tripId}/crew/${memberId}/${decision}`, null, { auth: true });
// These work without signing in (the invite page and a guest's trip link)
export const getInvite = (token) => apiJson("GET", `/api/invites/${token}`);
export const joinTrip = (token, guest) => apiJson("POST", `/api/invites/${token}/join`, guest || {}, { auth: !guest });
export const getGuestTrip = (guestToken) => apiJson("GET", `/api/guest/${guestToken}`);

// ---- A travel partner's own reservations (server/memberReservations.js) ----
// Each person only ever gets their own back. Members use their sign-in; guests their link.
// `who` is { tripId } for a signed-in member or { guestToken } for a guest.
const myReservationsPath = ({ tripId, guestToken }) =>
  guestToken ? `/api/guest/${guestToken}/reservations` : `/api/trips/${tripId}/my-reservations`;
const asTraveler = (who) => ({ auth: !who.guestToken });

// Each returns the traveler's full list afterwards: { flights, hotels }
export const getMyReservations = (who) => apiJson("GET", myReservationsPath(who), null, asTraveler(who));
export const addMyReservation = (who, kind, details) =>
  apiJson("POST", myReservationsPath(who), { kind, details }, asTraveler(who));
export const updateMyReservation = (who, id, details) =>
  apiJson("PUT", `${myReservationsPath(who)}/${id}`, { details }, asTraveler(who));
export const deleteMyReservation = (who, id) =>
  apiJson("DELETE", `${myReservationsPath(who)}/${id}`, null, asTraveler(who));

// ---- Editing an itinerary (issue #37) ----

// Places near a city to add as a stop: [{ title, address, coords }]
export const searchPlaces = async (q, { city, country }) => {
  const params = new URLSearchParams({ q, city: city || "", country: country || "" });
  return (await apiJson("GET", `/api/places/search?${params}`, null, { auth: true })).places || [];
};

// Hours, website, phone and facilities of a place to eat, from the map (issue #158):
// { hours, website, phone, diet, features }, or null when the map doesn't have the place
export const getFoodPlaceDetails = async ({ name, coords }) => {
  const params = new URLSearchParams({ name, lat: String(coords[0]), lon: String(coords[1]) });
  return (await apiJson("GET", `/api/places/food-details?${params}`, null, { auth: true })).details ?? null;
};

// A new plan for one day (organizer only), with an optional note; resolves with the trip's
// new { days, spots }
export const regenerateTripDay = (tripId, dayKey, note) =>
  apiJson("POST", `/api/trips/${tripId}/days/${encodeURIComponent(dayKey)}/regenerate`, { note }, { auth: true });

// ---- Crew collaboration (issue #38, server/collaboration.js) ----
const tripPath = (tripId) => `/api/trips/${encodeURIComponent(tripId)}`;

// An itinerary edit ({ op, ... }, shared/itineraryEdits.js applyEdit) made by an editor: { days, spots }
export const editTripItinerary = (tripId, edit) => apiJson("POST", `${tripPath(tripId)}/itinerary/edits`, { edit }, { auth: true });
// The organizer makes a member an editor, or back: role "editor" | "member"
export const setCrewRole = (tripId, memberId, role) =>
  apiJson("POST", `${tripPath(tripId)}/crew/${memberId}/role`, { role }, { auth: true });
// { role, crewSize, votes: { stop: { key: [{ name, isYou }] }, food: {...} },
//   comments: { stop: { key: [{ id, name, isYou, body, createdAt, canDelete }] }, food: {...} }, suggestions: [...] }
export const getCollab = (tripId) => apiJson("GET", `${tripPath(tripId)}/collab`, null, { auth: true });
export const voteOn = (tripId, { target, key, up }) => apiJson("PUT", `${tripPath(tripId)}/votes`, { target, key, up }, { auth: true });
export const addComment = (tripId, { target, key, body }) =>
  apiJson("POST", `${tripPath(tripId)}/comments`, { target, key, body }, { auth: true });
export const deleteComment = (tripId, id) => apiJson("DELETE", `${tripPath(tripId)}/comments/${id}`, null, { auth: true });
export const suggestStop = (tripId, { dayKey, place, note }) =>
  apiJson("POST", `${tripPath(tripId)}/suggestions`, { dayKey, place, note }, { auth: true });
// decision: "accept" (replies with the trip's new { days, spots }) | "decline"
export const answerSuggestion = (tripId, id, decision) =>
  apiJson("POST", `${tripPath(tripId)}/suggestions/${id}/${decision}`, null, { auth: true });
export const withdrawSuggestion = (tripId, id) => apiJson("DELETE", `${tripPath(tripId)}/suggestions/${id}`, null, { auth: true });

// Signed-in GET to our API (hotel search, address checks), parsed as JSON
export const apiGet = (path) => apiJson("GET", path, null, { auth: true });
