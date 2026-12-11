// Tester feedback (issue #138), saved straight to the feedback table. Row-level security
// fills in and checks the sender; read it in Supabase > Table Editor > feedback.
import { supabase } from "./supabase";

export const FEEDBACK_KINDS = [
  { id: "bug", label: "Something's broken" },
  { id: "idea", label: "An idea" },
  { id: "other", label: "Something else" },
];
export const FEEDBACK_MAX = 2000;

export async function sendFeedback({ kind, message, page = window.location.pathname }) {
  const { error } = await supabase.from("feedback").insert({
    kind,
    message: message.trim().slice(0, FEEDBACK_MAX),
    page: page.slice(0, 300),
    user_agent: navigator.userAgent.slice(0, 300),
  });
  if (error) throw new Error("Couldn't send your feedback. Please try again.");
}
