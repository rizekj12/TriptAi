import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../utils/supabase";
import { deleteMyAccount } from "../../utils/profile";
import { APP_VERSION } from "../../utils/version";
import { SectionHeading, fieldClass } from "./ProfileUI";

const CONFIRM_WORD = "DELETE";

// Which build this is, small and quiet, so testers can include it in bug reports (issue #88)
function AppVersion() {
  return <p className="text-center text-xs text-slate-400">TriptAi v{APP_VERSION}</p>;
}

// "Account": the privacy page, and deleting the account with everything in it (issue #137)
export default function AccountSection() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirmed = typed.trim() === CONFIRM_WORD;

  const remove = async (e) => {
    e.preventDefault();
    if (!confirmed) return;
    setBusy(true);
    setError("");
    try {
      await deleteMyAccount(CONFIRM_WORD);
      qc.clear();
      // The login no longer exists; drop the session on this device (AuthGate shows sign-in)
      await supabase.auth.signOut({ scope: "local" });
    } catch (err) {
      setError(err.message || "Couldn't delete your account. Please try again.");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <SectionHeading title="Your data" description="What TriptAi stores about you, who can see it, and why." />
        <Link
          to="/privacy"
          className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-slate-200 bg-white px-4 text-sm font-bold text-slate-800 hover:border-orchid-300"
        >
          <ShieldCheck size={16} aria-hidden="true" /> Read the privacy page
        </Link>
      </div>

      <div className="rounded-2xl border-2 border-red-200 bg-red-50/60 p-5">
        <h3 className="text-lg font-extrabold text-red-900">Delete my account</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-700">
          Deletes your account, profile, trips, travel documents, photos and saved travelers. Trips you organized are deleted for
          your travel partners too. This can't be undone.
        </p>

        {!open ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-red-300 bg-white px-4 text-sm font-bold text-red-800 hover:bg-red-50"
          >
            <Trash2 size={16} aria-hidden="true" /> Delete my account…
          </button>
        ) : (
          <form onSubmit={remove} className="mt-4 space-y-3">
            <label htmlFor="confirm-delete" className="block text-sm font-bold text-slate-800">
              Type {CONFIRM_WORD} to confirm
            </label>
            <input
              id="confirm-delete"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              className={fieldClass}
            />
            {error && <p className="text-sm text-red-700">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={!confirmed || busy}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50"
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                {busy ? "Deleting…" : "Delete everything"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setOpen(false);
                  setTyped("");
                  setError("");
                }}
                className="min-h-[44px] rounded-xl border-2 border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      <AppVersion />
    </div>
  );
}
