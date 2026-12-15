// POST /api/trips/:tripId/days/:dayKey/food (issue #158): makes the food lists for the stops of
// one day that don't have one yet (server/nearbyFood.js) and saves them on the trip, in
// itinerary_data.nearbyFood: { [stopKey]: { spots, at } }. Replies with the trip's whole
// nearbyFood map.
//
// The organizer and the trip's editors only, since it spends a Claude call (counted in the
// daily AI allowance, see index.js); uses the organizer's dietary needs, whoever asks. Lists
// of stops no longer in the itinerary are dropped at the same time.
import { createClient } from "@supabase/supabase-js";
import { canEditRole } from "../shared/collab.js";
import { toTrip } from "../shared/tripRow.js";
import { updateTrip } from "./tripData.js";
import { travelerNeeds } from "./travelerProfile.js";
import { foodNearStops as defaultFoodNearStops } from "./nearbyFood.js";
import { createUsageTracker } from "./usage.js";
import { logger } from "./logger.js";
import { publicMessage } from "./errors.js";

export function registerDayFoodRoutes(app, { supabaseUrl, serviceKey, anthropicKey, geoapifyKey, middleware = [], foodNearStops = defaultFoodNearStops }) {
  const admin = serviceKey
    ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    : null;

  app.post("/api/trips/:tripId/days/:dayKey/food", ...middleware, async (req, res) => {
    if (!admin) return res.status(500).json({ error: "The server isn't set up for this (SUPABASE_SERVICE_ROLE_KEY missing)" });
    if (!anthropicKey) return res.status(500).json({ error: "The AI isn't set up on the server (ANTHROPIC_API_KEY missing)" });
    const token = req.headers.authorization?.replace(/^Bearer /, "");
    const { data: { user } = {} } = token ? await admin.auth.getUser(token) : { data: {} };
    if (!user) return res.status(401).json({ error: "Please sign in" });

    const { data: row } = await admin.from("trips").select("id, user_id, itinerary_data").eq("id", req.params.tripId).maybeSingle();
    const trip = row && toTrip(row);
    const data = trip?.itinerary_data;
    if (!data?.days?.length) return res.status(404).json({ error: "Trip not found" });

    let role = trip.user_id === user.id ? "owner" : null;
    if (!role) {
      const { data: membership } = await admin
        .from("trip_members")
        .select("role, status")
        .eq("trip_id", trip.id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (membership?.status !== "approved") return res.status(404).json({ error: "Trip not found" });
      role = membership.role;
    }
    if (!canEditRole(role)) return res.status(403).json({ error: "Only the organizer and the trip's editors can look up food spots" });

    const day = data.days.find((d) => d.key === req.params.dayKey);
    if (!day) return res.status(404).json({ error: "That day isn't part of this trip" });

    const have = data.nearbyFood || {};
    const stops = (day.markers || [])
      .filter((key) => data.spots?.[key] && !have[key])
      .map((key) => ({ key, title: data.spots[key].title, address: data.spots[key].address, coords: data.spots[key].coords }));
    if (!stops.length) return res.json({ nearbyFood: have });

    const cityForm = (data._form_data?.cities || []).find((c) => c.name === day.city);
    const city = cityForm?.name || day.city || data._form_data?.cities?.[0]?.name || "";
    const country = data._form_data?.country || trip.destination || "";
    const usage = createUsageTracker();
    try {
      const lists = await foodNearStops({
        stops,
        city,
        country,
        traveler: await travelerNeeds(admin, trip.user_id),
        anthropicKey,
        geoapifyKey,
        usage,
      });
      const at = new Date().toISOString();
      const saved = await updateTrip(admin, trip.id, {
        patch: (current) => {
          // Keep lists only for stops still in the itinerary
          const kept = Object.fromEntries(Object.entries(current.nearbyFood || {}).filter(([key]) => current.spots?.[key]));
          for (const [key, spots] of Object.entries(lists)) kept[key] = { spots, at };
          return { nearbyFood: kept };
        },
      });
      res.json({ nearbyFood: saved.nearbyFood });
    } catch (err) {
      logger.error({ err, tripId: trip.id, dayKey: day.key }, "Day food spots failed");
      res.status(502).json({ error: publicMessage(err, "Couldn't find food spots for this day. Please try again.") });
    } finally {
      const summary = usage.summary();
      if (summary.calls) logger.info({ tripId: trip.id, what: "day food spots", ...summary }, "AI cost");
    }
  });
}
