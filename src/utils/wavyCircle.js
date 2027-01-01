// A circle with a gentle wave along its edge, as an SVG path in a 0-100 box (centre 50,50).
// Starts at 12 o'clock and runs clockwise. `portion` (0-1) draws only that much of the circle, for
// progress rings; a dashed stroke with a small pathLength breaks into pieces in Safari.
export function wavyCirclePath({ r = 44, waves = 7, amp = 1.3, cx = 50, cy = 50, steps = 360, portion = 1 } = {}) {
  if (portion <= 0) return "";
  const end = Math.min(1, portion);
  const count = Math.ceil(steps * end);
  const pts = [];
  for (let i = 0; i <= count; i++) {
    const t = (i / count) * end * 2 * Math.PI;
    const rad = r + amp * Math.sin(waves * t);
    pts.push(`${(cx + rad * Math.sin(t)).toFixed(2)} ${(cy - rad * Math.cos(t)).toFixed(2)}`);
  }
  return `M${pts.join("L")}${end === 1 ? "Z" : ""}`;
}
