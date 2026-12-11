import React, { useState } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import ScrapbookBackground from "./ScrapbookBackground";

// Shared shell for the sign-in, sign-up and password screens: a pale aqua sky with clouds, palms and
// a hill (ScrapbookBackground), the logo in the top-left corner, a huge "Plan less. Go more." headline
// on the left with a plane and a squiggle, and the slate form card on the right with the sun rising
// behind it. On phones the headline shrinks and stacks above the card.
export default function AuthLayout({ children, backHome = false }) {
  const logo = (
    <span className="flex items-center gap-2">
      <span className="flex h-[48px] w-[48px] flex-none items-center justify-center rounded-full bg-white shadow-sm sm:h-[58px] sm:w-[58px]">
        <img src="/illustrations/plane-mark-night.png" alt="" className="h-[32px] w-[32px] -rotate-45 object-contain sm:h-[38px] sm:w-[38px]" />
      </span>
      <img src="/illustrations/triptai-wordmark-day2.svg" alt="TriptAi" className="h-[46px] w-auto sm:h-[58px]" />
    </span>
  );

  return (
    <div className="relative flex min-h-screen flex-col px-4 pb-16 pt-4 text-white sm:px-6 sm:pt-6 lg:px-[4vw]">
      <ScrapbookBackground />

      {/* Logo in the top-left corner; on the sign-in screens it leads back to the landing page */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="relative z-10">
        {backHome ? (
          <Link to="/" aria-label="TriptAi home" className="inline-flex rounded-full transition hover:opacity-90">
            {logo}
          </Link>
        ) : (
          <h1 className="inline-flex">{logo}</h1>
        )}
      </motion.div>

      <div className="flex flex-1 flex-col items-center justify-center gap-8 pt-6 lg:flex-row lg:items-center lg:justify-between lg:gap-[4vw] lg:pt-0">
        {/* Headline with the plane between the lines and a squiggle under "more." */}
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.05 }}
          className="relative z-10 text-center font-[Arial,Helvetica,sans-serif] text-[clamp(52px,11vw,80px)] font-black leading-[0.9] tracking-[-0.05em] text-[#273b3e] lg:-mt-[6vh] lg:text-left lg:text-[min(13vw,calc((100vw-500px)/4.5),200px)]"
        >
          <span className="block">Plan less.</span>
          <span className="relative block">
            Go <span className="text-[#f2b45a]">more</span>.
            <svg
              aria-hidden="true"
              viewBox="0 0 400 40"
              className="pointer-events-none absolute -bottom-[0.32em] left-[34%] hidden h-[0.3em] w-[62%] text-[#2f4346] lg:block"
            >
              <path
                d="M2 26 C40 14 70 12 110 20 C150 30 160 38 200 22 C230 10 250 8 270 22 C290 36 310 18 335 16 C360 14 380 30 398 28"
                fill="none"
                stroke="currentColor"
                strokeWidth="6"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-[53%] top-[38%] hidden aspect-[1231/1400] w-[0.5em] rotate-[44deg] lg:block"
            style={{
              WebkitMaskImage: "url(/illustrations/plane-sparkles-solid.png)",
              maskImage: "url(/illustrations/plane-sparkles-solid.png)",
              WebkitMaskSize: "contain",
              maskSize: "contain",
              WebkitMaskRepeat: "no-repeat",
              maskRepeat: "no-repeat",
              backgroundColor: "#4a605e",
            }}
          />
        </motion.p>

        {/* Form card, with the sun rising from behind its top edge */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="relative w-full max-w-sm lg:mt-[10vh] lg:flex-none"
        >
          <div
            aria-hidden="true"
            className="absolute -top-[150px] left-1/2 hidden aspect-square w-[200px] -translate-x-1/2 rounded-full bg-[#f4b75c] lg:block"
          />
          <div className="relative rounded-[32px] bg-[#4a5a5f] p-6 shadow-2xl sm:p-8">{children}</div>
        </motion.div>
      </div>
    </div>
  );
}

const inputClass =
  "w-full rounded-xl bg-white/90 py-3 pl-10 pr-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-400";

// Labelled input with a leading icon. type="password" gets a show/hide toggle.
export function AuthInput({ label, icon: Icon, type = "text", ...props }) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";

  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-white/70">{label}</span>
      <span className="relative block">
        <Icon size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type={isPassword && visible ? "text" : type}
          className={`${inputClass} ${isPassword ? "pr-10" : ""}`}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            aria-label={visible ? "Hide password" : "Show password"}
          >
            {visible ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </span>
    </label>
  );
}

// Error (red) or success (green) message inside the card
export function AuthMessage({ type = "error", children }) {
  if (!children) return null;
  return (
    <div
      className={`rounded-xl px-4 py-2.5 text-sm ${
        type === "success" ? "bg-brand-500/30 text-brand-50" : "bg-red-500/30 text-red-50"
      }`}
    >
      {children}
    </div>
  );
}

export function AuthButton({ busy, busyLabel, children }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="w-full rounded-xl bg-[#eba94f] py-3 text-[18px] font-bold leading-tight text-[#1f3a40] shadow-[0_0_14px_rgba(235,169,79,0.35)] transition hover:bg-[#f2b864] disabled:opacity-60"
    >
      {busy ? busyLabel : children}
    </button>
  );
}
