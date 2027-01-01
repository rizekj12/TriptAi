import { describe, it, expect } from "vitest";
import { wavyCirclePath } from "./wavyCircle";

const points = (d) => d.replace(/^M|Z$/g, "").split("L").map((p) => p.split(" ").map(Number));

describe("wavyCirclePath", () => {
  it("closes the full circle", () => {
    expect(wavyCirclePath()).toMatch(/^M.*Z$/);
  });

  it("draws an open part of the circle, clockwise from the top", () => {
    const d = wavyCirclePath({ r: 40, amp: 0, portion: 0.25 });
    expect(d).not.toMatch(/Z$/);
    expect(points(d)[0]).toEqual([50, 10]);
    expect(points(d).at(-1)).toEqual([90, 50]);
  });

  it("draws nothing at zero", () => {
    expect(wavyCirclePath({ portion: 0 })).toBe("");
  });
});
