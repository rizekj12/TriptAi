import { describe, expect, test } from "vitest";
import { destinationImage } from "./destinationImages";

describe("destinationImage", () => {
  test("uses a US state's photo when a city is in that state", () => {
    expect(destinationImage("United States", ["Denver, CO"])).toBe("/destinations/colorado.jpg");
    expect(destinationImage("United States", ["Austin, TX", "Telluride, Colorado"])).toBe("/destinations/colorado.jpg");
    expect(destinationImage("United States", ["Pensacola, FL"])).toBe("/destinations/florida.jpg");
  });

  test("prefers a city's photo over its state's", () => {
    expect(destinationImage("United States", ["Chattanooga, TN"])).toBe("/destinations/chattanooga.jpg");
    expect(destinationImage("United States", ["Nashville, TN", "chattanooga, Tennessee"])).toBe("/destinations/chattanooga.jpg");
    expect(destinationImage("Chattanooga")).toBe("/destinations/chattanooga.jpg");
  });

  test("falls back to the country's photo", () => {
    expect(destinationImage("United States", ["Austin, TX"])).toBe("/destinations/united-states.jpg");
    expect(destinationImage("Spain")).toBe("/destinations/spain.jpg");
  });

  test("looks up a state by name (calendar passes the trip's name)", () => {
    expect(destinationImage("Colorado")).toBe("/destinations/colorado.jpg");
  });
});
