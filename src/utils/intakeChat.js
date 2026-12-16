// The AI trip-planning chat's API (issue #113; the server side is server/intakeChat.js)
import { apiJson } from "./api";

// Starts a chat for the trip being planned: { chatId, turnsLeft }
export const startIntakeChat = (tripId) => apiJson("POST", "/api/intake/chats", { tripId: tripId || null }, { auth: true });

// The traveler typed `text`: { reply, choices, updates, changed, onTopic, paused, turnsLeft, wrapUp }.
// Limits come back as errors with `err.data.limit` ("chat" or "daily", with `hours`) or
// `err.data.paused`, and the message to show as `err.message`.
export const sendIntakeTurn = (chatId, { text, formData, remaining, recent }) =>
  apiJson("POST", `/api/intake/chats/${encodeURIComponent(chatId)}/turns`, { text, formData, remaining, recent }, { auth: true });

// A short, upbeat comment on a country or city picked with the controls: { comment } (null
// when there's none). kind: "country" | "city"; `after`: the city before this one.
export const commentOnPick = ({ kind, pick, country, after }) =>
  apiJson("POST", "/api/intake/comment", { kind, pick, country, after: after || null }, { auth: true });
