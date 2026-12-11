import { describe, test, expect } from "vitest";
import { scrubUrl } from "./monitoring.js";

describe("scrubUrl", () => {
  test("hides guest and invite tokens and drops query strings and fragments", () => {
    expect(scrubUrl("https://triptai.app/guest/1111-2222?x=1")).toBe("https://triptai.app/guest/[token]");
    expect(scrubUrl("/api/invites/abc/join")).toBe("/api/invites/[token]/join");
    expect(scrubUrl("/join/abc#access_token=xyz")).toBe("/join/[token]");
    expect(scrubUrl("/trip/123?tab=food")).toBe("/trip/123");
  });

  test("leaves anything that isn't a string alone", () => {
    expect(scrubUrl(undefined)).toBeUndefined();
  });
});
