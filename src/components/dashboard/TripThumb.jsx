import React, { useState } from "react";
import { MapPin } from "lucide-react";
import { useTripPhoto } from "../../hooks/useTripPhoto";

const TILE_COLORS = [
  "from-brand-500 to-orchid-600",
  "from-coral-500 to-coral-600",
  "from-brand-500 to-aqua-400",
  "from-mango-500 to-mango-600",
  "from-aqua-500 to-azure-600",
  "from-orchid-500 to-coral-600",
];
const tileFor = (name = "") =>
  TILE_COLORS[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % TILE_COLORS.length];

// The trip's photo, or a colored tile while it loads or when there's none.
// `muted` greys it out (past trips); size and shape come from className.
export default function TripThumb({ country, cities, size = "thumb", alt, className = "", muted = false }) {
  const { src: photo, fallback, credit, loading } = useTripPhoto(country, cities, size);
  // A looked-up photo is a link to Unsplash; if it ever stops loading, use the bundled one
  const [broken, setBroken] = useState(null);
  const src = photo && photo === broken ? fallback : photo;
  const label = alt ?? ((cities || []).find(Boolean) || country || "");
  if (src) {
    return (
      <img
        src={src}
        alt={label}
        title={credit?.photographer && src === photo ? `Photo by ${credit.photographer} on Unsplash` : undefined}
        onError={() => src === photo && setBroken(photo)}
        loading="lazy"
        className={`bg-slate-200 object-cover ${muted ? "grayscale-[45%]" : ""} ${className}`}
      />
    );
  }
  return (
    <div
      className={`flex items-center justify-center bg-gradient-to-br ${tileFor(country)} ${loading ? "animate-pulse" : ""} ${muted ? "grayscale-[45%]" : ""} ${className}`}
      aria-hidden="true"
    >
      {!loading && <MapPin className="h-1/3 max-h-8 w-1/3 max-w-8 text-white/70" strokeWidth={2.2} />}
    </div>
  );
}
