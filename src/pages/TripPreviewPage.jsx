// Local development only (npm run dev, /preview/trip): a sample trip, shown as a guest sees it,
// for checking the trip page's layout and scrolling without signing in or generating a trip.
// Not part of the live site (App.jsx only loads it in development).
import React from "react";
import { TripView } from "./TripPage";

const SIGHTS = [
  ["Senso-ji", 35.7148, 139.7967], ["Nakamise Street", 35.7119, 139.7965], ["Tokyo Skytree", 35.71, 139.8107],
  ["Ueno Park", 35.7156, 139.7745], ["Ameyoko Market", 35.7101, 139.7745], ["Akihabara", 35.6984, 139.7731],
  ["Imperial Palace East Gardens", 35.6852, 139.7528], ["Ginza", 35.6717, 139.765],
];
const spot = ([title, lat, lng]) => ({
  title,
  coords: [lat, lng],
  address: `${title}, Tokyo`,
  description: "A sample stop with a couple of lines of description, so the page is about as long as a real day.",
  links: {},
});
const spots = Object.fromEntries(SIGHTS.map((s, i) => [`s${i}`, spot(s)]));
const keys = Object.keys(spots);
const day = (n, title, markers) => ({
  key: `d${n}`,
  date: `Day ${n} (Tokyo)`,
  title,
  markers,
  notes: ["Get a Suica card at the airport.", "Most shops open at 10am."],
  rainyDayBackup: "Spend the afternoon at the Tokyo National Museum instead.",
  hotel: { name: "Hotel Sakura", address: "Ginza, Tokyo", coords: [35.6717, 139.765] },
});
const itinerary = {
  days: [
    day(1, "Old Tokyo: Asakusa and Ueno", keys.slice(0, 5)),
    day(2, "Electric town and gardens", keys.slice(4, 8)),
    day(3, "A slow day in Ginza", keys.slice(6, 8)),
    day(4, "Day trip", keys.slice(0, 3)),
    day(5, "Departure", keys.slice(7, 8)),
  ],
  spots,
  events: [],
};
const formData = { country: "Japan", cities: [{ name: "Tokyo", checkIn: "2030-04-01", checkOut: "2030-04-06" }] };

export default function TripPreviewPage() {
  return <TripView tripId="preview" itinerary={itinerary} formData={formData} foodSpots={{}} homebases={{}} viewer="guest" guestToken="preview" />;
}
