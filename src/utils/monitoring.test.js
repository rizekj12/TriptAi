import { describe, test, expect } from "vitest";
import { scrubBrowserEvent, scrubBreadcrumb, monitoringEnabled } from "./monitoring";

describe("browser error reports", () => {
  test("keep only the user id and a token-free page address", () => {
    const event = scrubBrowserEvent({
      request: { url: "https://triptai.app/guest/abc#access_token=x", headers: { "User-Agent": "Safari", Referer: "https://x" } },
      user: { id: "u1", email: "a@example.com" },
    });
    expect(event.request).toEqual({ url: "https://triptai.app/guest/[token]", headers: { "User-Agent": "Safari" } });
    expect(event.user).toEqual({ id: "u1" });
  });

  test("breadcrumbs lose tokens, and console messages are dropped", () => {
    expect(scrubBreadcrumb({ category: "navigation", data: { from: "/join/abc", to: "/trip/1?x=1" } }).data).toEqual({ from: "/join/[token]", to: "/trip/1" });
    expect(scrubBreadcrumb({ category: "console", message: "passport X123" })).toBeNull();
  });

  test("is off in tests", () => {
    expect(monitoringEnabled).toBe(false);
  });
});
