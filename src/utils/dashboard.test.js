import { describe, expect, test } from "vitest";
import { countdown } from "./dashboard";

describe("countdown", () => {
  test("returns the remaining days, hours, minutes, and seconds before a trip", () => {
    const now = new Date(2026, 1, 10, 12, 34, 30);

    expect(countdown({ start: "2026-02-13", end: "2026-02-15" }, now)).toEqual({
      mode: "before",
      days: 2,
      hours: 11,
      minutes: 25,
      seconds: 30,
    });
  });

  test("shows the current trip day after the start date", () => {
    const now = new Date(2026, 1, 13, 9);

    expect(countdown({ start: "2026-02-13", end: "2026-02-16" }, now)).toEqual({
      mode: "during",
      day: 1,
      of: 3,
    });
  });
});
