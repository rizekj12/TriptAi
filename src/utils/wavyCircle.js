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
