import React, { useEffect, useRef, useState } from "react";
import { Info, Loader2, RotateCcw, Utensils } from "lucide-react";
import VoteButton from "./VoteButton";
import StopComments from "./StopComments";
import FoodPlaceModal from "./FoodPlaceModal";
import { useLoadDayFood } from "../../hooks/useTrips";
import { foodVoteKey } from "../../utils/collab";
import { formatDistance } from "../../utils/helpers";
import { DEFAULT_FOOD_FILTER, filterDayFood } from "../../utils/foodMap";

// The stops of a day that should have a food list: ones on the map
const stopsWithFood = (day, spots) => (day?.markers || []).filter((k) => spots?.[k]?.coords);

// Food near each stop of one day (issue #158), in the day's order: for every stop, the closest
// places to eat with their distance from it. Lists are made the first time the day is opened
// by someone who may (`canLoad`: the organizer and editors; it spends an AI call), and saved on
// the trip (itinerary_data.nearbyFood, server/dayFood.js) for everyone else.
// `n`: the day's number; `city`: the day's city (for likes and comments).
// `filter` ({ stop, maxKm }, utils/foodMap.js) narrows the list like the map. `showList: false`
// hides the list (the Food map's "Hide list") but keeps loading and status messages.
export default function DayFoodPanel({ tripId, day, n, city, spots, nearbyFood = {}, canLoad = false, collab, filter = DEFAULT_FOOD_FILTER, showList = true }) {
  const load = useLoadDayFood(tripId);
  const requested = useRef(new Set());
  const [openPlace, setOpenPlace] = useState(null);
  const keys = (day?.markers || []).filter((k) => spots?.[k]);
  const missing = stopsWithFood(day, spots).filter((k) => !nearbyFood[k]);
  const loadingThisDay = load.isPending && load.variables?.dayKey === day?.key;
  const failed = load.isError && load.variables?.dayKey === day?.key;

  // First visit to a day with stops lacking a list: look them up once (the ref stops a repeat
  // when StrictMode runs the effect twice, or after a failure, which offers "Try again")
  useEffect(() => {
    if (!canLoad || !day?.key || !missing.length || requested.current.has(day.key)) return;
    requested.current.add(day.key);
    load.mutate({ dayKey: day.key });
  }, [canLoad, day?.key, missing.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="w-full">
      <div className="border-b border-slate-300 pb-4">
        <h2 className="text-lg font-extrabold">Food near Day {n}&rsquo;s stops</h2>
        <p className="mt-1 text-sm text-slate-600">Places to eat a short walk from each stop, closest first.</p>
      </div>

      {!keys.length && (
        <p className="border-b border-slate-300 py-5 text-sm text-slate-600">No stops planned for this day.</p>
      )}

      {loadingThisDay && (
        <div className="border-b border-slate-300 py-5 text-center text-slate-600" role="status">
          <Loader2 size={26} className="mx-auto mb-2 animate-spin text-brand-600" />
          <p className="font-medium">Finding places to eat near today&rsquo;s stops…</p>
          <p className="mt-1 text-sm text-slate-500">This usually takes 20–30 seconds.</p>
        </div>
      )}

      {failed && (
        <div className="flex items-center justify-between gap-3 border-b border-slate-300 py-4 text-sm text-red-700">
          <span>{load.error.message}</span>
          <button onClick={() => load.mutate({ dayKey: day.key })} className="inline-flex flex-none items-center gap-1 font-semibold hover:underline">
            <RotateCcw size={14} /> Try again
          </button>
        </div>
      )}

      {!canLoad && missing.length > 0 && keys.length > 0 && (
        <div className="border-b border-slate-300 py-5 text-center text-sm text-slate-600">
          <Utensils size={32} className="mx-auto mb-2 text-slate-300" />
          Food spots for this day appear here once the organizer opens it.
        </div>
      )}

      {showList && (
      <ol>
        {filterDayFood(keys, nearbyFood, filter).map(({ key, n: number, places }) => {
          const stop = spots[key];
          const list = nearbyFood[key]?.spots;
          // A stop waiting for its list isn't shown yet (the message above explains why)
          if (!list && stop.coords && (loadingThisDay || !canLoad || failed)) return null;
          return (
            <li key={key} className="border-b border-slate-300 py-5 last:border-b-0">
              <h3 className="flex items-center gap-2.5 font-extrabold text-slate-900">
                <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-orchid-700 text-xs font-extrabold text-white">
                  {number}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold uppercase tracking-wider text-slate-500">Near</span>
                  {stop.title}
                </span>
              </h3>

              {!stop.coords ? (
                <p className="mt-2 pl-9 text-sm text-slate-500">This stop isn&rsquo;t on the map, so we can&rsquo;t tell what&rsquo;s nearby.</p>
              ) : places.length ? (
                <ul className="mt-3 space-y-3 pl-9" aria-label={`Places to eat near ${stop.title}`}>
                  {places.map((place) => (
                    <FoodPlace
                      key={`${key}-${place.name}`}
                      place={place}
                      city={city}
                      tripId={tripId}
                      collab={collab}
                      onOpen={() => setOpenPlace({ place, near: { title: stop.title, coords: stop.coords, n: number }, city })}
                    />
                  ))}
                </ul>
              ) : list?.length ? (
                <p className="mt-2 pl-9 text-sm text-slate-500">None this close. Try a longer distance.</p>
              ) : list ? (
                <p className="mt-2 pl-9 text-sm text-slate-500">No places to eat found within a short walk.</p>
              ) : null}
            </li>
          );
        })}
      </ol>
      )}
      <FoodPlaceModal open={openPlace} onClose={() => setOpenPlace(null)} />
    </div>
  );
}

function FoodPlace({ place, city, tripId, collab, onOpen }) {
  const voteKey = foodVoteKey(city, place.name);
  return (
    <li className="rounded-xl bg-white/70 p-3 ring-1 ring-slate-200">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold text-slate-900">{place.name}</p>
          <p className="text-xs text-slate-500">
            {[place.cuisine, place.price].filter(Boolean).join(" · ")}
            {place.source === "map" && <span> · nearby on the map</span>}
          </p>
        </div>
        {Number.isFinite(place.km) && (
          <span className="flex-none rounded-full bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-700">{formatDistance(place.km)}</span>
        )}
      </div>
      {place.description && <p className="mt-1.5 text-sm text-slate-700">{place.description}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex min-h-[32px] items-center gap-1 text-sm font-semibold text-orchid-800 hover:underline"
        >
          <Info size={14} /> Details &amp; links
        </button>
      </div>
      {collab && tripId && (
        <div className="mt-1">
          <StopComments tripId={tripId} target="food" commentKey={voteKey} comments={collab.comments?.food?.[voteKey]} title={place.name}>
            <VoteButton tripId={tripId} target="food" voteKey={voteKey} voters={collab.votes?.food?.[voteKey]} title={place.name} />
          </StopComments>
        </div>
      )}
    </li>
  );
}
