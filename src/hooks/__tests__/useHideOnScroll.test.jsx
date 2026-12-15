// @vitest-environment jsdom
// The trip page's tabs and days slide away while scrolling down on phones, and come back on scrolling up
import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useHideOnScroll } from "../useHideOnScroll";

const scrollTo = (y) =>
  act(() => {
    window.scrollY = y;
    window.dispatchEvent(new Event("scroll"));
  });

beforeEach(() => {
  window.scrollY = 0;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((fn) => (fn(), 0)) // runs at once; 0 = no frame left pending;
});
afterEach(() => vi.restoreAllMocks());

describe("useHideOnScroll", () => {
  test("hides while scrolling down past the top, shows on scrolling up", () => {
    const { result } = renderHook(() => useHideOnScroll(true));
    scrollTo(100);
    expect(result.current).toBe(false); // still near the top
    scrollTo(400);
    expect(result.current).toBe(true);
    scrollTo(404);
    expect(result.current).toBe(true); // tiny moves are ignored
    scrollTo(300);
    expect(result.current).toBe(false);
    scrollTo(600);
    expect(result.current).toBe(true);
    scrollTo(50);
    expect(result.current).toBe(false);
  });

  test("never hides when not enabled (wider screens)", () => {
    const { result } = renderHook(() => useHideOnScroll(false));
    scrollTo(800);
    expect(result.current).toBe(false);
  });
});
