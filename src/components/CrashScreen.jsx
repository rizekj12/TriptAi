import React from "react";

// Shown if the app crashes while drawing a page (issue #133). The error has already been
// reported, when monitoring is on. Plain markup only: the rest of the app may be what broke.
export default function CrashScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f3ee] px-4">
      <div className="max-w-sm text-center">
        <h1 className="text-2xl font-extrabold text-slate-900">Something went wrong</h1>
        <p className="mt-2 text-slate-600">Sorry about that. Reloading usually fixes it.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 min-h-[44px] rounded-xl bg-orchid-700 px-5 text-sm font-bold text-white hover:bg-orchid-800"
        >
          Reload
        </button>
      </div>
    </div>
  );
}
