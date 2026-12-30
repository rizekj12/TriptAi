import React from "react";
import { Link } from "react-router-dom";
import { CalendarDays, LayoutGrid } from "lucide-react";
import Logo from "./Logo";
import HomeCountryMenu from "./HomeCountryMenu";
import ProfileMenu from "./ProfileMenu";
import NotificationBell from "./notifications/NotificationBell";

// Near-white clouds like the sign-in screen's, drawn with the cloud artwork as a mask
const cloudStyle = {
  WebkitMaskImage: "url(/illustrations/cloud.png)",
  maskImage: "url(/illustrations/cloud.png)",
  WebkitMaskSize: "contain",
  maskSize: "contain",
  WebkitMaskRepeat: "no-repeat",
  maskRepeat: "no-repeat",
  backgroundColor: "#e8f6f5",
};

// Site header (white bar; on the dashboard a light aqua sky with clouds): TriptAi logo (links home) on the left; country setting,
// all trips, calendar, notifications and profile on the right. On phones the calendar and notifications live in the bottom tab bar.
export default function AppHeader({ sticky = false, quizStyle = false }) {
  const headerClassName = quizStyle
    ? "sticky top-0 z-30 isolate bg-[linear-gradient(to_bottom,#cdeae8_0%,#cdeae8_45%,#ffffff_100%)]"
    : `${sticky ? "sticky top-0" : "relative"} z-20 glass-strong border-b border-white/60 text-slate-900 shadow-sm`;

  const navLinkClassName = `group relative hidden items-center gap-2 px-3 py-2 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:inline-flex ${
    quizStyle
      ? "nav-btn text-[#2b4142]"
      : "rounded-xl bg-slate-100 text-slate-800 ring-1 ring-slate-200 hover:bg-slate-200"
  }`;

  return (
    <header className={headerClassName}>
      {quizStyle && (
        // Clouds drifting across the bar, clipped to it (menus still open below the header) and faded
        // out toward the bottom along with the bar's gradient, so no cloud edge cuts off sharply.
        // One sits right behind the logo; the others float in the middle and off the right edge.
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden [-webkit-mask-image:linear-gradient(to_bottom,#000_45%,transparent_100%)] [mask-image:linear-gradient(to_bottom,#000_45%,transparent_100%)]">
          <div className="relative h-full">
            <div className="cloud-drift absolute -left-4 top-1/2 aspect-[1200/756] w-[11rem] -translate-y-[42%] sm:left-0 sm:w-[12rem]" style={cloudStyle} />
          </div>
          <div className="cloud-drift cloud-drift-alt absolute left-[46%] top-[18%] hidden aspect-[1200/756] w-[7rem] opacity-80 md:block" style={cloudStyle} />
          <div className="cloud-drift cloud-drift-alt absolute -right-10 -top-6 aspect-[1200/756] w-[10rem] -scale-x-100 sm:w-[13rem]" style={cloudStyle} />
        </div>
      )}
      <div className={`flex items-center justify-between gap-3 px-4 py-3 sm:px-6 ${quizStyle ? "" : "mx-auto max-w-7xl"}`}>
        <Link to="/" className="flex min-w-0 items-center gap-2.5" aria-label="TriptAi home">
          {quizStyle ? (
            <img src="/illustrations/triptai-logo-thin.svg" alt="" className="h-9 w-auto" />
          ) : (
            <Logo markClassName="h-9 w-9" textClassName="text-xl sm:text-2xl" colors={{ ai: "#ff9f16" }} />
          )}
        </Link>

        <div className="flex flex-none items-center gap-2 sm:gap-3">
          <HomeCountryMenu tone={quizStyle ? "quiz" : "dark"} />
          <Link to="/trips" className={navLinkClassName}>
            <LayoutGrid size={16} />
            All trips
          </Link>
          <Link to="/calendar" className={navLinkClassName}>
            <CalendarDays size={16} />
            Calendar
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
