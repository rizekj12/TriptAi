import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Apple, Clock, ExternalLink, Footprints, Globe, Loader2, Map as MapIcon, MapPin, Phone, Utensils, X } from "lucide-react";
import Modal from "../Modal";
import { useAuth } from "../../context/AuthContext";
import { getFoodPlaceDetails } from "../../utils/aiService";
import { formatDistance } from "../../utils/helpers";
import { formatHours, foodPlaceLinks } from "../../utils/foodPlace";

const LINK_ICONS = { walk: Footprints, google: MapIcon, apple: Apple, website: Globe, call: Phone };

// A place to eat on the Food map (issue #158), opened from its 🍴 pin or its card in the list:
// what we know about it, its hours, phone and website when OpenStreetMap has them, and links to
// walk there from the stop or open it in Google or Apple Maps.
// `open`: { place, near: { title, coords, n }, city } or null when closed.
export default function FoodPlaceModal({ open, onClose }) {
  return (
    <Modal open={!!open} onClose={onClose} className="max-w-md max-h-[90vh] overflow-y-auto">
      {open && <FoodPlaceInfo {...open} onClose={onClose} />}
    </Modal>
  );
}

function FoodPlaceInfo({ place, near, city, onClose }) {
  const { user } = useAuth();
  const canLookUp = !!user && Array.isArray(place.coords);
  const details = useQuery({
    queryKey: ["foodPlaceDetails", place.name, place.coords?.join(",")],
    queryFn: () => getFoodPlaceDetails(place),
    enabled: canLookUp,
    staleTime: Infinity,
    retry: false,
  });
  const info = details.data;
  const hours = formatHours(info?.hours);
  const tags = [...(info?.diet || []), ...(info?.features || [])];
  const nothingOnMap = details.isSuccess && !hours.length && !info?.phone && !info?.website && !tags.length;
  const links = foodPlaceLinks({ place, near, city, details: info });

  return (
    <div aria-label={place.name}>
      {info?.photo && <PlacePhoto photo={info.photo} name={place.name} />}
      <div className="p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-white text-orchid-700 ring-2 ring-orchid-300">
            <Utensils size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-extrabold leading-tight text-slate-900">{place.name}</h2>
            {(place.cuisine || place.price) && (
              <p className="mt-0.5 text-sm text-slate-600">{[place.cuisine, place.price].filter(Boolean).join(" · ")}</p>
            )}
          </div>
          <button onClick={onClose} aria-label="Close" className="-mr-2 -mt-2 flex h-11 w-11 flex-none items-center justify-center rounded-full text-slate-500 hover:bg-slate-100">
            <X size={20} />
          </button>
        </div>

        {Number.isFinite(place.km) && near?.title && (
          <p className="mt-3 inline-flex flex-wrap items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-800">
            {formatDistance(place.km)} from {near.n ? `stop ${near.n}, ` : ""}
            {near.title}
          </p>
        )}

        {place.description && <p className="mt-3 text-sm text-slate-700">{place.description}</p>}
        {place.address && (
          <p className="mt-3 flex items-start gap-2 text-sm text-slate-600">
            <MapPin size={16} className="mt-0.5 flex-none text-slate-400" />
            {place.address}
          </p>
        )}

        {canLookUp && (
          <div className="mt-4 border-t border-slate-200 pt-4">
            {details.isPending && (
              <p className="flex items-center gap-2 text-sm text-slate-500" role="status">
                <Loader2 size={16} className="animate-spin" /> Checking the map for hours and contact info…
              </p>
            )}
            {hours.length > 0 && (
              <div className="flex items-start gap-2 text-sm">
                <Clock size={16} className="mt-0.5 flex-none text-slate-400" />
                <div>
                  <p className="font-bold text-slate-900">Hours</p>
                  <ul className="mt-0.5 text-slate-700">
                    {hours.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
            {tags.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="About this place">
                {tags.map((t) => (
                  <li key={t} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{t}</li>
                ))}
              </ul>
            )}
            {nothingOnMap && <p className="text-sm text-slate-500">The map has no hours or contact info for this place yet. Google or Apple Maps may.</p>}
            {details.isSuccess && !nothingOnMap && (
              <p className="mt-3 text-xs text-slate-500">
                From{" "}
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">
                  OpenStreetMap
                </a>
                , so check before you go.
              </p>
            )}
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          {links.map(({ id, label, href }) => {
            const Icon = LINK_ICONS[id] || ExternalLink;
            return (
              <a
                key={id}
                href={href}
                {...(id === "call" ? {} : { target: "_blank", rel: "noopener noreferrer" })}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold ${
                  id === "walk" ? "col-span-2 bg-brand-600 text-white hover:bg-brand-700" : "bg-white text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                <Icon size={16} /> {label}
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// A Wikimedia Commons photo with the credit its license asks for; gone if it doesn't load
function PlacePhoto({ photo, name }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <figure>
      <img src={photo.url} alt={name} onError={() => setFailed(true)} className="aspect-[16/9] w-full rounded-t-2xl bg-slate-100 object-cover" />
      <figcaption className="line-clamp-2 px-5 pt-1.5 text-[11px] text-slate-500">
        Photo{photo.credit ? `: ${photo.credit}` : ""}
        {photo.license ? `, ${photo.license}` : ""} ·{" "}
        <a href={photo.source || "https://commons.wikimedia.org/"} target="_blank" rel="noopener noreferrer" className="underline">
          Wikimedia Commons
        </a>
      </figcaption>
    </figure>
  );
}
