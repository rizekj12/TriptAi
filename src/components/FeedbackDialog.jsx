import React, { useState } from "react";
import { Check, Loader2, MessageSquareHeart, Send, X } from "lucide-react";
import Modal from "./Modal";
import { FEEDBACK_KINDS, FEEDBACK_MAX, sendFeedback } from "../utils/feedback";

// "Send feedback" (issue #138): what kind, what happened, sent with the page it came from
export default function FeedbackDialog({ open, onClose }) {
  const [kind, setKind] = useState("bug");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("idle"); // idle | sending | sent | error
  const [error, setError] = useState("");

  const close = () => {
    onClose();
    // Start fresh next time, once the closing animation is done
    setTimeout(() => {
      setStatus("idle");
      setMessage("");
      setError("");
    }, 200);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!message.trim()) return;
    setStatus("sending");
    try {
      await sendFeedback({ kind, message });
      setStatus("sent");
    } catch (err) {
      setError(err.message);
      setStatus("error");
    }
  };

  return (
    <Modal open={open} onClose={close}>
      <div className="p-5 sm:p-6" aria-labelledby="feedback-title">
        <div className="flex items-start justify-between gap-3">
          <h2 id="feedback-title" className="flex items-center gap-2 text-xl font-extrabold">
            <MessageSquareHeart size={20} className="text-orchid-700" aria-hidden="true" /> Send feedback
          </h2>
          <button type="button" onClick={close} aria-label="Close" className="-m-2 rounded-lg p-2 text-slate-500 hover:bg-slate-100">
            <X size={18} />
          </button>
        </div>

        {status === "sent" ? (
          <div className="py-6 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <Check size={24} aria-hidden="true" />
            </span>
            <p className="mt-3 font-bold">Thanks! We got it.</p>
            <p className="mt-1 text-sm text-slate-600">Every note helps make TriptAi better.</p>
            <button
              type="button"
              onClick={close}
              className="mt-5 min-h-[44px] rounded-xl bg-orchid-700 px-5 text-sm font-bold text-white hover:bg-orchid-800"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-4">
            <fieldset>
              <legend className="mb-2 text-sm font-bold text-slate-800">What's it about?</legend>
              <div className="flex flex-wrap gap-2">
                {FEEDBACK_KINDS.map((k) => (
                  <label
                    key={k.id}
                    className={`inline-flex min-h-[40px] cursor-pointer items-center rounded-full border-2 px-3.5 text-sm font-semibold transition ${
                      kind === k.id ? "border-orchid-600 bg-orchid-50 text-orchid-900" : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="feedback-kind"
                      value={k.id}
                      checked={kind === k.id}
                      onChange={() => setKind(k.id)}
                      className="sr-only"
                    />
                    {k.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <label htmlFor="feedback-message" className="mb-1.5 block text-sm font-bold text-slate-800">
                {kind === "bug" ? "What happened? What did you expect?" : "Tell us more"}
              </label>
              <textarea
                id="feedback-message"
                rows={5}
                maxLength={FEEDBACK_MAX}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-base focus:border-orchid-500 focus:outline-none"
              />
              <p className="mt-1 text-xs text-slate-500">We'll see which page you were on. Please don't include passport numbers or other private details.</p>
            </div>

            {status === "error" && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={!message.trim() || status === "sending"}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-orchid-700 px-4 text-sm font-bold text-white hover:bg-orchid-800 disabled:opacity-50"
            >
              {status === "sending" ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              {status === "sending" ? "Sending…" : "Send"}
            </button>
          </form>
        )}
      </div>
    </Modal>
  );
}
