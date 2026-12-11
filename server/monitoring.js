// Error monitoring with Sentry (issue #133). Off unless SENTRY_DSN is set, and always off in
// tests. Every logger.error / logger.fatal is reported (server/logger.js), so errors the routes
// catch and log, and failed background generation jobs, all show up, not just crashes.
//
//   SENTRY_DSN           the server project's DSN (Sentry > Project settings > Client keys)
//   SENTRY_ENVIRONMENT   "dev" or "production", so the two deployments are told apart
//
// Privacy: no request bodies, cookies, headers (except the browser), IP addresses or log
// fields go to Sentry, only the error itself and a few ids (user, trip). Never travel documents.
import * as Sentry from "@sentry/node";
import { scrubUrl } from "../shared/monitoring.js";

const dsn = process.env.SENTRY_DSN;
export const monitoringEnabled = Boolean(dsn) && !process.env.VITEST && process.env.NODE_ENV !== "test";

// Log fields that are safe and useful to tag an event with
const TAG_FIELDS = ["userId", "tripId", "jobId", "kind", "type", "status"];

// Strips anything personal Sentry collects about the request
export function scrubEvent(event) {
  if (event.request) {
    const userAgent = event.request.headers?.["user-agent"];
    event.request = {
      method: event.request.method,
      // No query string, and no tokens from guest and invite links
      url: scrubUrl(event.request.url),
      headers: userAgent ? { "user-agent": userAgent } : undefined,
    };
  }
  if (event.user) event.user = event.user.id ? { id: event.user.id } : undefined;
  if (event.transaction) event.transaction = scrubUrl(event.transaction);
  return event;
}

if (monitoringEnabled) {
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || "development",
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
  });
}

// Reports one logged error. `fields` is the object passed to the logger; only TAG_FIELDS of it
// are sent.
export function reportError(err, message, fields = {}) {
  if (!monitoringEnabled) return;
  const tags = Object.fromEntries(
    TAG_FIELDS.filter((k) => fields[k] != null && typeof fields[k] !== "object").map((k) => [k, String(fields[k])])
  );
  Sentry.withScope((scope) => {
    scope.setTags(tags);
    if (fields.userId) scope.setUser({ id: String(fields.userId) });
    if (message) scope.setContext("log", { message });
    if (err instanceof Error) Sentry.captureException(err);
    else Sentry.captureMessage(message || "Error logged without a message", "error");
  });
}
