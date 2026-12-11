// Shared by the browser's and the server's Sentry setup (issue #133). Guest and invite links
// carry their access token in the path, and query strings can carry tokens too, so neither
// may reach an error report.
const TOKEN_PATHS = /\/(guest|invites|join)\/[^/?#]+/g;

export function scrubUrl(url) {
  if (typeof url !== "string") return url;
  return url.split(/[?#]/)[0].replace(TOKEN_PATHS, "/$1/[token]");
}
