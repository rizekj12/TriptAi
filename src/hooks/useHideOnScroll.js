import { useEffect, useState } from "react";

// True while the page is being scrolled down (past `minY`), false as soon as it's scrolled back
// up: for a sticky bar that gets out of the way while reading on a phone and comes back when
// wanted. Always false when not `enabled`.
export function useHideOnScroll(enabled, { threshold = 8, minY = 160 } = {}) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (!enabled) return undefined;
    let last = window.scrollY;
    let frame = null;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        const y = window.scrollY;
        const dy = y - last;
        if (y < minY) {
          setHidden(false);
          last = y;
        } else if (Math.abs(dy) > threshold) {
          setHidden(dy > 0);
          last = y;
        }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [enabled, threshold, minY]);
  return enabled && hidden;
}
