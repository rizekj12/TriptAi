// Local development only (npm run dev, /preview/trip): a sample trip, shown as a guest sees it,
// for checking the trip page's layout and scrolling without signing in or generating a trip.
// Not part of the live site (App.jsx only loads it in development).
import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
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
// Food near the stops (issue #158), as server/dayFood.js saves it
const near = ([lat, lng], i) => [lat + 0.0012 * (i + 1), lng + 0.0008 * (i % 2 ? -1 : 1)];
const nearbyFood = Object.fromEntries(
  SIGHTS.map(([title, lat, lng], s) => [
    `s${s}`,
    {
      spots: ["Kissa Matsu", "Soba Hiroshi", "Tempura Daikoku"].map((name, i) => ({
        name: `${name} ${title.split(" ")[0]}`,
        cuisine: ["Cafe", "Soba", "Tempura"][i],
        price: ["$", "$$", "$$$"][i],
        description: i === 2 ? undefined : "A sample pick, with a line on what to order.",
        coords: near([lat, lng], i),
        km: 0.15 * (i + 1),
        source: i === 2 ? "map" : "ai",
      })),
    },
  ])
);

const itinerary = {
  nearbyFood,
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

// Sample details for the first place to eat, so its "Details & links" shows a photo (the
// preview is signed out, so it never looks details up itself)
const firstPlace = nearbyFood.s0.spots[0];
const SAMPLE_DETAILS = {
  hours: "Mo-Fr 11:00-21:00; Sa,Su 10:00-22:00; We off",
  website: null,
  phone: null,
  diet: ["Vegetarian options"],
  features: ["Takeaway"],
  photo: {
    url: "https://upload.wikimedia.org/wikipedia/commons/thumb/f/fe/Namiki_Yabusoba1.JPG/960px-Namiki_Yabusoba1.JPG",
    credit: "江戸村のとくぞう (Edomura no Tokuzo)",
    license: "CC BY-SA 4.0",
    source: "https://commons.wikimedia.org/wiki/File:Namiki_Yabusoba1.JPG",
  },
};

export default function TripPreviewPage() {
  const queryClient = useQueryClient();
  useState(() => queryClient.setQueryData(["foodPlaceDetails", firstPlace.name, firstPlace.coords.join(",")], SAMPLE_DETAILS));
  return <TripView tripId="preview" itinerary={itinerary} formData={formData} foodSpots={{}} homebases={{}} viewer="guest" guestToken="preview" />;
}
