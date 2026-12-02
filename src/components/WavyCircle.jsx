import React from "react";

// A circle with a gentle wave along its edge, as an SVG path in a 0-100 box (centre 50,50).
// Starts at 12 o'clock and runs clockwise, so a dashed stroke fills from the top.
export function wavyCirclePath({ r = 44, waves = 7, amp = 1.3, cx = 50, cy = 50, steps = 360 } = {}) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 2 * Math.PI;
    const rad = r + amp * Math.sin(waves * t);
    pts.push(`${(cx + rad * Math.sin(t)).toFixed(2)} ${(cy - rad * Math.cos(t)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

const SHAPE = wavyCirclePath();

// Fills its (relative) parent with a wavy circle; colour it with Tailwind fill-* / stroke-*
// classes. Put the parent's content after it so it sits on top.
export default function WavyCircle({ className = "" }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
      <path d={SHAPE} className={`transition-colors ${className}`} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
