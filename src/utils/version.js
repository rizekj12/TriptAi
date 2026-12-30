// The app version (package.json's "version"), baked in at build time by Vite's `define`
// (see vite.config.js). Shown on the Profile page so testers can report which version
// they're on (issue #88).
export const APP_VERSION = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev";
