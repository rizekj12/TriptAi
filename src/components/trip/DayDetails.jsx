import React, { useState } from "react";
import { BedDouble, MapPin, PlayCircle, Ticket, CloudRain, Check, Pencil, Utensils } from "lucide-react";
import EditDay from "./EditDay";
import VoteButton from "./VoteButton";
import StopComments from "./StopComments";
import DaySuggestions from "./DaySuggestions";
import { useEditItinerary } from "../../hooks/useTrips";
import { hasCrew } from "../../utils/collab";
import { gmaps } from "../../utils/helpers";

const section = "border-b border-slate-300 py-5 first:pt-0 last:border-b-0";

// One day's plan: the stops in order (numbered like the map's pins, joined by a line), tips,
// and where the travelers sleep that night. The organizer (`canEdit`, with `tripId`) can tick
// stops off during the trip by tapping their number, and edit the day (issue #37); everyone
// sees what's been ticked off. `days` (describeDays) and `country` are for editing.
// `collab` (useCollab's data, signed-in viewers; issue #38) adds a thumbs up and comments on
// each stop, and on a trip with a crew, the day's suggested stops. Editors get `canEdit` too.
// `onFindFood` adds a "Check local food spots" button that opens this day in the Food tab (issue #158).
export default function DayDetails({ day, spots, canEdit = false, tripId, days = [], country, collab, onFindFood }) {
  const [editing, setEditing] = useState(false);
  const crew = hasCrew(collab) ? collab : null;
  const edit = useEditItinerary(tripId);
  const keys = (day.markers || []).filter((k) => spots[k]);
  const stops = keys.map((k) => spots[k]);
  const done = new Set(day.done || []);
  const notes = day.notes || [];

  return (
    <div>
      <section className={section} aria-labelledby="day-plan">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 id="day-plan" className="text-lg font-extrabold">The plan</h3>
          {canEdit && (
            <button
              type="button"
              onClick={() => setEditing((e) => !e)}
              aria-pressed={editing}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-sm font-bold ${
                editing ? "bg-orchid-700 text-white hover:bg-orchid-800" : "text-orchid-800 ring-1 ring-orchid-200 hover:bg-orchid-50"
              }`}
            >
              {editing ? <Check size={15} /> : <Pencil size={15} />}
              {editing ? "Done editing" : "Edit day"}
            </button>
          )}
        </div>
        {editing ? (
          <EditDay tripId={tripId} day={day} spots={spots} days={days} country={country} />
        ) : stops.length ? (
          <ol>
            {stops.map((spot, i) => {
              const last = i === stops.length - 1;
              const links = spot.links || {};
              const key = keys[i];
              const isDone = done.has(key);
              const circle = `flex h-8 w-8 flex-none items-center justify-center rounded-full text-[13px] font-extrabold text-white ${
                isDone ? "bg-brand-600" : "bg-orchid-700"
              }`;
              return (
                <li key={key} className="flex gap-3.5">
                  <span className="flex flex-col items-center">
                    {canEdit ? (
                      // 44px target around the 32px circle
                      <button
                        type="button"
                        onClick={() => edit.mutate({ op: "toggleDone", dayKey: day.key, spotKey: key })}
                        aria-pressed={isDone}
                        aria-label={isDone ? `${spot.title}: done. Tap to undo` : `Mark ${spot.title} as done`}
                        className="-m-1.5 flex h-11 w-11 items-center justify-center rounded-full"
                      >
                        <span className={circle} aria-hidden="true">{isDone ? <Check size={16} strokeWidth={3} /> : i + 1}</span>
                      </button>
                    ) : (
                      <span className={circle} aria-hidden="true">{isDone ? <Check size={16} strokeWidth={3} /> : i + 1}</span>
                    )}
                    {!last && <span className="min-h-[18px] w-0.5 flex-1 bg-orchid-200" aria-hidden="true" />}
                  </span>
                  <div className={`min-w-0 flex-1 ${last ? "" : "pb-5"}`}>
                    <p className={`font-extrabold leading-snug ${isDone ? "text-slate-500 line-through" : "text-slate-900"}`}>
                      <span className="sr-only">Stop {i + 1}{isDone ? " (done)" : ""}: </span>
                      {spot.title}
                    </p>
                    {spot.address && <p className="mt-0.5 text-sm text-slate-600">{spot.address}</p>}
                    {spot.estimatedCost && (
                      <p className="mt-0.5 text-sm font-semibold text-brand-800">
                        <span className="sr-only">Estimated cost: </span>≈ {spot.estimatedCost}
                      </p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] font-bold">
                      <a
                        href={links.maps || gmaps(`${spot.title} ${spot.address || ""}`)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[32px] items-center gap-1 text-orchid-800 hover:underline"
                      >
                        <MapPin size={14} /> Directions
                      </a>
                      {links.booking && (
                        <a href={links.booking} target="_blank" rel="noreferrer" className="inline-flex min-h-[32px] items-center gap-1 text-orchid-800 hover:underline">
                          <Ticket size={14} /> Book
                        </a>
                      )}
                      {links.youtube && (
                        <a href={links.youtube} target="_blank" rel="noreferrer" className="inline-flex min-h-[32px] items-center gap-1 text-orchid-800 hover:underline">
                          <PlayCircle size={14} /> Videos
                        </a>
                      )}
                    </div>
                    {collab && tripId && (
                      <div className="mt-1.5">
                        <StopComments tripId={tripId} target="stop" commentKey={key} comments={collab.comments?.stop?.[key]} title={spot.title}>
                          <VoteButton tripId={tripId} target="stop" voteKey={key} voters={collab.votes?.stop?.[key]} title={spot.title} />
                        </StopComments>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-sm text-slate-600">No stops planned for this day.</p>
        )}
        {!editing && edit.isError && <p className="mt-3 text-sm text-red-600">Couldn't save that: {edit.error.message}</p>}
        {!editing && onFindFood && stops.length > 0 && (
          <button
            type="button"
            onClick={onFindFood}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 text-sm font-bold text-orchid-800 ring-1 ring-orchid-200 transition hover:bg-orchid-50"
          >
            <Utensils size={16} aria-hidden="true" /> Check local food spots
          </button>
        )}
      </section>

      {crew && !editing && <DaySuggestions tripId={tripId} day={day} country={country} collab={crew} />}

      {notes.length > 0 && (
        <section className={section} aria-labelledby="day-tips">
          <h3 id="day-tips" className="mb-2 text-lg font-extrabold">Tips</h3>
          <ul className="list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-slate-700">
            {notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </section>
      )}

      {day.rainyDayBackup && (
        <section className={section} aria-labelledby="day-rain">
          <h3 id="day-rain" className="mb-2 flex items-center gap-2 text-lg font-extrabold">
            <CloudRain size={18} className="text-azure-700" aria-hidden="true" /> If it rains
          </h3>
          <p className="text-[15px] leading-relaxed text-slate-700">{day.rainyDayBackup}</p>
        </section>
      )}

      {day.hotel?.name && (
        <section className={`${section} flex items-center gap-3.5`}>
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-brand-100 text-brand-700">
            <BedDouble size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-brand-700">Tonight</p>
            <p className="truncate font-extrabold text-slate-900">{day.hotel.name}</p>
            {day.hotel.address && <p className="truncate text-sm text-slate-600">{day.hotel.address}</p>}
          </div>
          <a
            href={gmaps(`${day.hotel.name} ${day.hotel.address || ""}`)}
            target="_blank"
            rel="noreferrer"
            className="flex-none rounded-xl px-3 py-2 text-sm font-bold text-brand-800 ring-1 ring-brand-200 hover:bg-brand-50"
          >
            Maps
          </a>
        </section>
      )}
    </div>
  );
}
