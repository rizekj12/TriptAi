import React from "react";
import { Link } from "react-router-dom";
import { CalendarDays } from "lucide-react";
import Logo from "./Logo";
import HomeCountryMenu from "./HomeCountryMenu";
import ProfileMenu from "./ProfileMenu";
import NotificationBell from "./notifications/NotificationBell";
import NavSquiggle from "./NavSquiggle";

// Site header (white bar): TriptAi logo (links home) on the left; country setting,
// calendar, notifications and profile on the right. On phones the calendar and notifications live in the bottom tab bar.
export default function AppHeader({ sticky = false, quizStyle = false }) {
  const headerClassName = quizStyle
    ? "sticky top-0 z-30 isolate text-white"
    : `${sticky ? "sticky top-0" : "relative"} z-20 glass-strong border-b border-white/60 text-slate-900 shadow-sm`;

  return (
    <header className={headerClassName}>
      {quizStyle && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[76px] bg-white sm:h-[88px]"
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 1000 120"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[76px] w-full sm:h-[88px]"
          >
            <path d="M0 0 H1000 C860 38 640 52 420 62 C230 71 100 88 0 120 Z" fill="#2b4142" />
          </svg>
        </>
      )}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link to="/" className="flex min-w-0 items-center gap-2.5" aria-label="TriptAi home">
          {quizStyle ? (
            <img src="/illustrations/triptai-logo-day3.svg" alt="" className="h-9 w-auto" />
          ) : (
            <Logo markClassName="h-9 w-9" textClassName="text-xl sm:text-2xl" colors={{ ai: "#ff9f16" }} />
          )}
        </Link>

        <div className="flex flex-none items-center gap-2 sm:gap-3">
          <HomeCountryMenu tone={quizStyle ? "quiz" : "dark"} />
          <Link
            to="/calendar"
            className={`group relative hidden items-center gap-2 px-3 py-2 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:inline-flex ${
              quizStyle
                ? "text-[#2b4142] hover:text-brand-700"
                : "rounded-xl bg-slate-100 text-slate-800 ring-1 ring-slate-200 hover:bg-slate-200"
            }`}
          >
            <CalendarDays size={16} />
            Calendar
            {quizStyle && <NavSquiggle />}
          </Link>
          <div className="hidden sm:block">
            <NotificationBell tone={quizStyle ? "quiz" : "dark"} />
          </div>
          <ProfileMenu tone={quizStyle ? "quiz" : "dark"} />
        </div>
      </div>
    </header>
  );
}
