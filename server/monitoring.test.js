// Error monitoring (issue #133): nothing personal leaves in a Sentry event
import { describe, test, expect } from "vitest";
import { scrubEvent, monitoringEnabled } from "./monitoring.js";

describe("scrubEvent", () => {
  test("keeps the method, path and browser; drops the body, query, cookies, other headers and IP", () => {
    const event = scrubEvent({
      request: {
        method: "POST",
        url: "https://triptai.app/api/guest/abc?token=secret",
        data: { passport: "X1234567" },
        cookies: { sb: "session" },
        query_string: "token=secret",
        headers: { authorization: "Bearer xyz", "user-agent": "Safari", cookie: "sb=session" },
        env: { REMOTE_ADDR: "1.2.3.4" },
      },
      user: { id: "user-1", email: "a@example.com", ip_address: "1.2.3.4" },
    });
    expect(event.request).toEqual({ method: "POST", url: "https://triptai.app/api/guest/[token]", headers: { "user-agent": "Safari" } });
    expect(event.user).toEqual({ id: "user-1" });
  });

  test("an event without request or user is left alone", () => {
    expect(scrubEvent({ message: "x" })).toEqual({ message: "x" });
  });
});

test("is off in tests", () => {
  expect(monitoringEnabled).toBe(false);
});
