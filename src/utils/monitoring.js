// Error monitoring in the browser with Sentry (issue #133). Off unless VITE_SENTRY_DSN was
// set when the site was built. VITE_SENTRY_ENVIRONMENT ("dev" or "production") tells the two
// deployments apart. Only the user's id is attached, never their email or what they typed;
// tokens in URLs are hidden (shared/monitoring.js). No performance tracing or session replay.
import * as Sentry from "@sentry/react";
import { scrubUrl } from "../../shared/monitoring.js";

const dsn = import.meta.env.VITE_SENTRY_DSN;
export const monitoringEnabled = Boolean(dsn) && import.meta.env.MODE !== "test";

export function scrubBrowserEvent(event) {
  if (event.request) event.request = { url: scrubUrl(event.request.url), headers: event.request.headers?.["User-Agent"] ? { "User-Agent": event.request.headers["User-Agent"] } : undefined };
  if (event.user) event.user = event.user.id ? { id: event.user.id } : undefined;
  if (event.transaction) event.transaction = scrubUrl(event.transaction);
  return event;
}

export function scrubBreadcrumb(crumb) {
  if (crumb.data) {
    for (const key of ["url", "from", "to"]) if (crumb.data[key]) crumb.data[key] = scrubUrl(crumb.data[key]);
  }
  // Console messages can include anything the app logged
  if (crumb.category === "console") return null;
  return crumb;
}

export function startMonitoring() {
  if (!monitoringEnabled) return;
  Sentry.init({
    dsn,
    environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || import.meta.env.MODE,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend: scrubBrowserEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  });
}

// Called when the signed-in user changes (null when signed out)
export function setMonitoringUser(userId) {
  if (monitoringEnabled) Sentry.setUser(userId ? { id: userId } : null);
}

export const ErrorBoundary = Sentry.ErrorBoundary;
