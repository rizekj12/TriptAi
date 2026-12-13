import { useSyncExternalStore } from "react";

// Whether a CSS media query matches, updating when it changes (e.g. rotating a phone).
// False where matchMedia doesn't exist (tests, old browsers), i.e. the phone layout.
export function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === "undefined" || !window.matchMedia) return () => {};
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(query).matches : false),
    () => false
  );
}
