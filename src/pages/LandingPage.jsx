import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft, ArrowRight, ArrowUp, BedDouble, CalendarDays, Check, ChevronLeft, ChevronRight, Download, FileDown, MapPin,
  Sparkles, Ticket, Users, UtensilsCrossed,
} from "lucide-react";
import Logo, { LogoMark } from "../components/Logo";

// Public landing page for signed-out visitors at "/": what TriptAi does, with a live-looking
// preview of the planning chat and of the itinerary it produces. "Get started" and "Sign in"
// go to the sign-up / sign-in screens. Colors and shapes follow the sign-in and quiz screens.

const CLOUD = "#e8f6f5";

const maskOf = (src) => ({
  WebkitMaskImage: `url(${src})`,
  maskImage: `url(${src})`,
  WebkitMaskSize: "contain",
  maskSize: "contain",
  WebkitMaskRepeat: "no-repeat",
  maskRepeat: "no-repeat",
});

const goldButton =
  "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#ff9f16] px-6 text-[15px] font-bold text-[#1f3a40] shadow-sm transition hover:bg-[#ffb04a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2b4142]";
export default function LandingPage() {
  return (
    <div className="landing min-h-screen overflow-x-clip bg-white text-[#2b4142]">
      <Hero />
      <Previews />
      <Features />
      <HowItWorks />
      <FinalCta />
      <footer className="border-t-2 border-brand-100 px-4 py-6 text-center text-sm text-slate-500 sm:px-6">
        © {new Date().getFullYear()} TriptAi · Plan less. Go more.
      </footer>
    </div>
  );
}

/* ---------- Hero: sky, clouds, headline and the two calls to action ---------- */

function Hero() {
  return (
    <header className="relative isolate overflow-hidden bg-[linear-gradient(to_bottom,#f6fbfb_0%,#cdeae8_55%,#ffffff_100%)] pb-16 sm:pb-24">
      {/* Clouds drifting off each side, like the sign-in screen */}
      <div aria-hidden="true" className="cloud-drift pointer-events-none absolute -left-[8%] top-[18%] -z-10 aspect-[1200/756] w-[45vw] max-w-[520px]" style={{ ...maskOf("/illustrations/cloud.png"), backgroundColor: CLOUD }} />
      <div aria-hidden="true" className="cloud-drift cloud-drift-alt pointer-events-none absolute -right-[10%] top-[4%] -z-10 aspect-[1200/756] w-[50vw] max-w-[600px] -scale-x-100" style={{ ...maskOf("/illustrations/cloud.png"), backgroundColor: CLOUD }} />

      <nav className="flex items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Logo className="h-9 sm:h-10" />
        <div className="flex items-center gap-2 sm:gap-3">
          <Link to="/signin" className="rounded-full px-4 py-2 text-sm font-bold text-[#2b4142] transition hover:bg-white/60">
            Sign in
          </Link>
          <Link to="/signup" className="hidden rounded-full bg-[#2b4142] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#44605e] sm:inline-flex">
            Get started
          </Link>
        </div>
      </nav>

      <div className="mx-auto max-w-4xl px-4 pt-10 text-center sm:pt-16">
        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="font-[Arial,Helvetica,sans-serif] text-[44px] font-normal leading-[1.05] tracking-tight sm:text-[76px]"
        >
          <span className="text-[#2b4142]">Plan <i className="italic">less</i>.</span>{" "}
          <span className="text-[#ff9f16]">Go <b className="font-bold">more.</b></span>
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mx-auto mt-5 max-w-2xl font-sans text-lg leading-relaxed text-[#44605e] sm:text-xl"
        >
          Answer a few quick questions and TriptAi plans every day of your trip: stops on a map,
          places to eat, local events, your bookings, and a PDF for when you're offline.
        </motion.p>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="mt-8 flex flex-wrap items-center justify-center gap-3"
        >
          <Link to="/signup" className={goldButton}>
            Plan my trip
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </motion.div>
      </div>
    </header>
  );
}

/* ---------- The two previews, side by side on wide screens ---------- */

function Previews() {
  return (
    <section id="preview" className="scroll-mt-6 px-4 sm:px-6" aria-labelledby="preview-title">
      <h2 id="preview-title" className="sr-only">A preview of planning a trip with TriptAi</h2>
      <div className="mx-auto grid max-w-2xl items-start gap-10 lg:max-w-6xl lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
        <div>
          <PreviewLabel step="1" title="Tell us about your trip" text="A friendly chat, one question at a time. Tap an answer or type your own." />
          <ChatPreview />
        </div>
        <div>
          <PreviewLabel step="2" title="Get every day planned" text="Every day mapped out, with directions to each stop and tonight's hotel." />
          <ItineraryPreview />
        </div>
      </div>
    </section>
  );
}

function PreviewLabel({ step, title, text }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-[#ff9f16] font-extrabold text-[#1f3a40] sm:h-9 sm:w-9">{step}</span>
      <div>
        <h3 className="text-lg font-extrabold sm:text-xl">{title}</h3>
        <p className="mt-0.5 text-sm text-slate-600 sm:text-[15px]">{text}</p>
      </div>
    </div>
  );
}

/* ---------- Chat preview: the planning chat's look (TripQuestionnaire), playing a short conversation on a loop ---------- */

// Lines from the real chat (chatQuestions.jsx), with the kind of tip it gives after each pick
const CONVERSATION = [
  { from: "bot", text: "Hi! I am happy to help plan your next trip. Do you already know where you'd like to go?", step: 0 },
  { from: "you", text: "I know where", step: 0 },
  { from: "bot", text: "So, where are we going? 🌍", step: 0 },
  { from: "you", text: "Spain", step: 0 },
  { from: "bot", text: "Spain, nice! Where are you starting?", step: 0 },
  { from: "you", text: "Barcelona", step: 0 },
  { from: "bot", text: "Barcelona! Book the Sagrada Família for first thing in the morning, before the crowds. When are you there? 📅", step: 0 },
  { from: "you", text: "May 12 to 16", step: 0 },
  { from: "bot", text: "Where are you staying in Barcelona? 🏨", step: 1 },
];
const CHAT_STEPS = ["Where & when", "Where you'll stay", "Flights", "Who's going & budget", "Pace & style", "Interests & food", "Getting around & extras"];
const CHIPS = ["A hotel", "An Airbnb or rental", "Friends or family", "Not booked yet"];

function ChatPreview() {
  const reduceMotion = useReducedMotion();
  // How many messages are showing; plays through, pauses, then starts over
  const [shown, setShown] = useState(reduceMotion ? CONVERSATION.length : 1);
  useEffect(() => {
    if (reduceMotion) return undefined;
    const delay = shown >= CONVERSATION.length ? 4500 : 1400;
    const timer = setTimeout(() => setShown((n) => (n >= CONVERSATION.length ? 1 : n + 1)), delay);
    return () => clearTimeout(timer);
  }, [shown, reduceMotion]);

  const messages = CONVERSATION.slice(0, shown);
  const botIsNext = shown < CONVERSATION.length && CONVERSATION[shown].from === "bot";
  const step = messages[messages.length - 1].step;
  const finished = shown >= CONVERSATION.length;
  // Steps before the current one are full; the first fills as the conversation goes
  const fills = CHAT_STEPS.map((_, i) => (i < step ? 1 : i === step && i === 0 ? Math.min(1, shown / 8) : 0));

  return (
    <div
      role="img"
      aria-label="Preview of the TriptAi planning chat: it asks where you're going, which city and when, with a tip about Barcelona, then where you're staying."
      className="flex h-[440px] flex-col rounded-[22px] bg-[#cdeae8]/40 p-2 sm:h-[500px] sm:rounded-[28px] sm:p-3"
    >
      {/* Sectioned progress bar with the current step under it */}
      <div aria-hidden="true" className="flex-none px-1 pb-2">
        <div className="flex gap-1 sm:gap-1.5">
          {fills.map((fill, i) => (
            <div key={i} className={`h-2 flex-1 overflow-hidden rounded-full ${i === step ? "bg-white" : "bg-white/55"}`}>
              <div className="h-full rounded-full bg-brand-600 transition-[width] duration-700" style={{ width: `${fill * 100}%` }} />
            </div>
          ))}
        </div>
        <p className="pt-1.5 text-center text-[11px] font-medium text-[#44605e] sm:text-xs">Planning your trip · {CHAT_STEPS[step]}</p>
      </div>

      {/* The chat's bounds: conversation on top, input box at the bottom */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[20px] border-2 border-[#44605e] bg-[#cdeae8] shadow-[0_12px_40px_rgba(43,65,66,0.15)] sm:rounded-[24px]">
        <div className="flex min-h-0 flex-1 flex-col justify-end gap-2.5 overflow-hidden px-3 py-3 sm:gap-3 sm:px-4 sm:py-4">
          {messages.map((m, i) => (
            <motion.div
              key={`${i}-${m.text}`}
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className={m.from === "bot" ? "flex items-end gap-2" : "flex justify-end"}
            >
              {m.from === "bot" && <BotAvatar />}
              <div
                className={
                  m.from === "bot"
                    ? "max-w-[85%] rounded-2xl rounded-bl-md bg-slate-100 px-3.5 py-2 text-sm leading-relaxed text-slate-800 shadow-sm sm:px-4 sm:py-2.5 sm:text-[15px]"
                    : "max-w-[80%] rounded-2xl rounded-br-md bg-[#44605e] px-3.5 py-2 text-sm font-medium leading-relaxed text-white shadow-sm sm:px-4 sm:py-2.5 sm:text-[15px]"
                }
              >
                {m.text}
              </div>
            </motion.div>
          ))}
          {botIsNext && !reduceMotion && (
            <div className="flex items-end gap-2">
              <BotAvatar />
              <span className="flex gap-1 rounded-2xl rounded-bl-md bg-slate-100 px-4 py-3.5 shadow-sm">
                {[0, 150, 300].map((d) => (
                  <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-ink-300" style={{ animationDelay: `${d}ms` }} />
                ))}
              </span>
            </div>
          )}
        </div>

        {/* The input box: the question's answer chips, and a message box under them */}
        <div className="flex-none px-2 pb-2 sm:px-2.5 sm:pb-2.5">
          <div className="rounded-[20px] border border-slate-200 bg-white px-3 py-2.5 shadow-[0_4px_24px_rgba(15,23,42,0.08)] sm:rounded-[24px] sm:px-4 sm:py-3">
            <div className="flex min-h-[34px] flex-wrap items-center gap-1.5 sm:gap-2">
              {finished ? (
                CHIPS.map((c, i) => (
                  <span
                    key={c}
                    className={`whitespace-nowrap rounded-full border-2 px-3 py-1 text-xs font-medium sm:px-3.5 sm:py-1.5 sm:text-sm ${
                      i === 0 ? "border-[#44605e] bg-[#44605e] text-white" : "border-slate-300 bg-white text-slate-700"
                    }`}
                  >
                    {c}
                  </span>
                ))
              ) : (
                <span className="text-sm text-slate-400">TriptAi is typing…</span>
              )}
            </div>
            <div className="mt-2 flex items-center gap-2 border-t border-slate-100 pt-2">
              <span className="flex min-h-[36px] flex-1 items-center rounded-2xl bg-slate-50 px-3.5 text-sm text-slate-400">Or type a message…</span>
              <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[#2b4142] text-white">
                <ArrowUp size={17} aria-hidden="true" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function BotAvatar() {
  return (
    <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-ink-50 shadow-sm ring-1 ring-ink-200 sm:h-8 sm:w-8">
      <LogoMark className="h-4 w-4 sm:h-5 sm:w-5" />
    </span>
  );
}

/* ---------- Itinerary preview: a small copy of the trip page (TripPage) ---------- */

const DAYS = [
  { n: 1, date: "May 12" },
  { n: 2, date: "May 13" },
  { n: 3, date: "May 14" },
  { n: 4, date: "May 15" },
  { n: 5, date: "May 16" },
];
const TABS = ["Itinerary", "Local events", "Food map", "Reservations"];
const STOPS = [
  { name: "Sagrada Família", address: "C/ de Mallorca, 401", cost: "€26", book: true, done: true, x: 70, y: 30 },
  { name: "Hospital de Sant Pau", address: "C/ de Sant Antoni Maria Claret, 167", cost: "€16", book: true, x: 82, y: 18 },
  { name: "Mercat de la Boqueria", address: "La Rambla, 91", x: 40, y: 62 },
  { name: "Gothic Quarter walk", address: "Plaça Nova", x: 50, y: 74 },
  { name: "Sunset at Barceloneta", address: "Passeig Marítim", x: 64, y: 88 },
];
const PIN = "#ee8d3b"; // the trip map's pin color (utils/theme.js)

function ItineraryPreview() {
  return (
    <div
      role="img"
      aria-label="Preview of a TriptAi itinerary: day 2 of 5 in Barcelona, with a map of five stops from the Sagrada Família to sunset at Barceloneta beach, directions for each stop, and tonight's hotel."
      className="overflow-hidden rounded-[22px] border-2 border-[#44605e] bg-brand-200 shadow-[0_12px_40px_rgba(43,65,66,0.15)] sm:rounded-[28px]"
    >
      {/* Trip header: aqua over the destination photo */}
      <div
        className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-slate-200 bg-cover bg-center px-3 py-2.5 sm:px-4"
        style={{ backgroundImage: "linear-gradient(rgba(205,234,232,0.58), rgba(205,234,232,0.58)), url('/destinations/spain.jpg')" }}
      >
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
          <ArrowLeft size={15} aria-hidden="true" />
          <span className="hidden sm:inline">Dashboard</span>
        </span>
        <div className="min-w-0 text-center">
          <p className="truncate text-[9px] font-bold uppercase tracking-[0.12em] text-brand-700 sm:text-[10px]">🇪🇸 Spain · Barcelona</p>
          <p className="truncate text-base font-extrabold leading-tight tracking-tight text-brand-800 sm:text-xl">5 days in Barcelona</p>
          <p className="truncate text-[10px] text-slate-600 sm:text-xs">May 12 – 16 · 5 days</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1.5 text-xs font-bold text-slate-800 ring-1 ring-slate-200">
          <Download size={13} aria-hidden="true" />
          <span className="hidden sm:inline">PDF</span>
        </span>
      </div>

      {/* Phones: tabs, days, map, then the plan. Wider: the plan beside the map. */}
      <div className="grid sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="min-w-0 bg-white/[0.88] px-3 pb-4 pt-1 sm:px-4">
          {/* Section tabs */}
          <div className="flex gap-1 overflow-hidden border-b border-slate-300 [mask-image:linear-gradient(to_right,black_85%,transparent)]">
            {TABS.map((t, i) => (
              <span
                key={t}
                className={`flex-none whitespace-nowrap border-b-[3px] px-2 py-2 text-[13px] font-bold ${
                  i === 0 ? "border-coral-500 text-slate-900" : "border-transparent text-slate-500"
                }`}
              >
                {t}
              </span>
            ))}
          </div>

          {/* Day strip */}
          <div className="glass mt-2.5 flex items-center gap-1.5 rounded-2xl p-1.5">
            <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg border-2 border-slate-200 bg-white text-slate-800">
              <ChevronLeft size={16} strokeWidth={2.5} />
            </span>
            <div className="flex min-w-0 flex-1 gap-1.5 overflow-hidden [mask-image:linear-gradient(to_right,black_80%,transparent)]">
              {DAYS.map((d) => (
                <span
                  key={d.n}
                  className={`min-w-[70px] flex-none rounded-xl border-2 px-2 py-1 ${
                    d.n === 2 ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 bg-white text-slate-900"
                  }`}
                >
                  <span className={`block text-[9px] font-extrabold uppercase tracking-wider ${d.n === 2 ? "text-slate-300" : "text-slate-500"}`}>Day {d.n}</span>
                  <span className="block text-xs font-extrabold">{d.date}</span>
                  <span className={`block text-[10px] ${d.n === 2 ? "text-slate-300" : "text-slate-600"}`}>Barcelona</span>
                </span>
              ))}
            </div>
            <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg border-2 border-slate-200 bg-white text-slate-800">
              <ChevronRight size={16} strokeWidth={2.5} />
            </span>
          </div>

          {/* Map above the plan on phones */}
          <div className="-mx-3 mt-3 sm:hidden">
            <MiniMap />
          </div>

          <div className="px-0.5 pt-3">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-brand-700 sm:text-[11px]">Day 2 of 5 · Tue, May 13 · Barcelona</p>
            <p className="mt-0.5 text-lg font-extrabold leading-tight tracking-tight sm:text-xl">Gaudí & the Gothic Quarter</p>
          </div>

          {/* The plan */}
          <div className="mt-3 border-b border-slate-300 pb-3">
            <p className="mb-2.5 text-sm font-extrabold">The plan</p>
            <ol>
              {STOPS.map((s, i) => {
                const last = i === STOPS.length - 1;
                return (
                  <li key={s.name} className="flex gap-2.5">
                    <span className="flex flex-col items-center">
                      <span
                        className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-[11px] font-extrabold text-white ${
                          s.done ? "bg-brand-600" : "bg-orchid-700"
                        }`}
                      >
                        {s.done ? <Check size={13} strokeWidth={3} /> : i + 1}
                      </span>
                      {!last && <span className="min-h-[10px] w-0.5 flex-1 bg-orchid-200" />}
                    </span>
                    <div className={`min-w-0 flex-1 ${last ? "" : "pb-2.5"}`}>
                      <p className={`text-[13px] font-extrabold leading-snug ${s.done ? "text-slate-500 line-through" : "text-slate-900"}`}>{s.name}</p>
                      <p className="truncate text-[11px] text-slate-600">
                        {s.address}
                        {s.cost && <span className="font-semibold text-brand-800"> · ≈ {s.cost}</span>}
                      </p>
                      <p className="mt-0.5 flex gap-3 text-[11px] font-bold text-orchid-800">
                        <span className="inline-flex items-center gap-0.5"><MapPin size={11} /> Directions</span>
                        {s.book && <span className="inline-flex items-center gap-0.5"><Ticket size={11} /> Book</span>}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Tonight */}
          <div className="flex items-center gap-2.5 pt-3">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-brand-100 text-brand-700">
              <BedDouble size={17} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-brand-700">Tonight</p>
              <p className="truncate text-[13px] font-extrabold text-slate-900">Hotel Casa Fuster</p>
              <p className="truncate text-[11px] text-slate-600">Passeig de Gràcia, 132</p>
            </div>
            <span className="flex-none rounded-lg px-2.5 py-1.5 text-xs font-bold text-brand-800 ring-1 ring-brand-200">Maps</span>
          </div>
        </div>

        {/* Map beside the plan from sm up */}
        <div className="hidden sm:block">
          <MiniMap />
        </div>
      </div>
    </div>
  );
}

// A drawn map of the day's route (not a real map): sea, streets, a dashed path, the trip map's
// orange numbered pins and its dark hotel pin
function MiniMap() {
  const path = STOPS.map((s, i) => `${i ? "L" : "M"}${s.x} ${s.y}`).join(" ");
  return (
    <div className="relative h-[200px] bg-[#f2efe9] sm:h-full sm:min-h-[220px]">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
        {/* Sea along the bottom right */}
        <path d="M0 100 L0 96 C25 92 45 95 60 93 C75 91 88 80 100 70 L100 100 Z" fill="#aad3df" />
        {/* Parks and blocks */}
        <rect x="8" y="10" width="18" height="12" rx="2" fill="#cdebb0" />
        <rect x="30" y="34" width="14" height="10" rx="2" fill="#e0dcd4" />
        <rect x="76" y="44" width="16" height="12" rx="2" fill="#cdebb0" />
        <rect x="12" y="50" width="16" height="14" rx="2" fill="#e0dcd4" />
        {/* Streets */}
        <path d="M0 40 L100 28 M0 70 L100 52 M30 0 L46 100 M62 0 L74 100" stroke="#ffffff" strokeWidth="1.8" fill="none" />
      </svg>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <path d={path} stroke={PIN} strokeWidth="1.6" strokeDasharray="3 2.2" fill="none" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {STOPS.map((s, i) => (
        <span
          key={s.name}
          className="absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white/70 text-[11px] font-bold text-white shadow"
          style={{ left: `${s.x}%`, top: `${s.y}%`, background: PIN }}
        >
          {i + 1}
        </span>
      ))}
      <span className="absolute left-[30%] top-[22%] flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md border-2 border-white/70 bg-[#111827] text-white shadow">
        <BedDouble size={13} />
      </span>
      <span className="absolute bottom-2 left-2 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-slate-600 shadow-sm">
        <MapPin size={11} className="mr-1 inline" aria-hidden="true" />5 stops · 6.2 km
      </span>
    </div>
  );
}

/* ---------- Features ---------- */

const FEATURES = [
  { icon: CalendarDays, title: "Day-by-day plans", text: "Stops in a sensible order, timed around your flights, with directions for each one." },
  { icon: UtensilsCrossed, title: "Where to eat", text: "The best food spots near your hotel in every city, sorted by how close they are." },
  { icon: Ticket, title: "What's on", text: "Real concerts, games and shows happening while you're there, with ticket links." },
  { icon: Users, title: "Plan with your crew", text: "Invite friends with a link. Everyone can vote on stops and suggest their own." },
  { icon: Check, title: "Bookings in one place", text: "Flights and hotels with their confirmation codes, one tap to copy." },
  { icon: FileDown, title: "Works offline", text: "Download the whole trip as a PDF: maps, stops, food and your codes." },
];

function Features() {
  return (
    <section className="mt-20 px-4 sm:mt-28 sm:px-6" aria-labelledby="features-title">
      <div className="mx-auto max-w-6xl">
        <h2 id="features-title" className="text-center text-3xl sm:text-4xl">Everything for the trip, in one place</h2>
        <ul className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-4">
              <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-coral-100 text-coral-800">
                <Icon size={22} aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-sans text-lg font-extrabold text-[#2b4142]">{title}</h3>
                <p className="mt-1 text-[15px] leading-relaxed text-slate-600">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------- How it works ---------- */

const STEPS = [
  { title: "Chat for two minutes", text: "Where, when, who's coming and what you love. Skip anything you don't mind about." },
  { title: "We plan every day", text: "TriptAi builds the itinerary in the background. Leave and come back when it's ready." },
  { title: "Tweak and go", text: "Reorder stops, regenerate a day, invite your crew, and take the PDF with you." },
];

function HowItWorks() {
  return (
    <section className="mt-20 bg-[#cdeae8]/60 px-4 py-16 sm:mt-28 sm:px-6 sm:py-20" aria-labelledby="how-title">
      <div className="mx-auto max-w-5xl">
        <h2 id="how-title" className="text-center text-3xl sm:text-4xl">How it works</h2>
        <ol className="mt-10 grid gap-6 sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-brand-100">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2b4142] font-extrabold text-white">{i + 1}</span>
              <h3 className="mt-4 font-sans text-lg font-extrabold text-[#2b4142]">{s.title}</h3>
              <p className="mt-1 text-[15px] leading-relaxed text-slate-600">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ---------- Closing call to action ---------- */

function FinalCta() {
  return (
    <section className="relative isolate overflow-hidden px-4 py-20 text-center sm:px-6 sm:py-28">
      <Sparkles size={28} className="mx-auto text-[#ff9f16]" aria-hidden="true" />
      <h2 className="mt-3 text-3xl sm:text-5xl">Where to next?</h2>
      <p className="mx-auto mt-3 max-w-xl text-lg text-[#44605e]">Tell us where you want to go. Your first plan takes about two minutes to start.</p>
      <Link to="/signup" className={`${goldButton} mt-8`}>
        Start planning
        <ArrowRight size={18} aria-hidden="true" />
      </Link>
    </section>
  );
}

