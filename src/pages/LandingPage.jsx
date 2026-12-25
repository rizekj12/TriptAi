import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, FileDown, Hotel, MapPin, Send,
  Sparkles, Ticket, Users, UtensilsCrossed,
} from "lucide-react";
import { LogoMark } from "../components/Logo";

// Public landing page for signed-out visitors at "/": what TriptAi does, with a live-looking
// preview of the planning chat and of the itinerary it produces. "Get started" and "Sign in"
// go to the sign-up / sign-in screens. Colors and shapes follow the sign-in and quiz screens.

const CLOUD = "#e8f6f5";
const GOLD = "#ff9f16";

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
        <img src="/illustrations/triptai-logo-thin.svg" alt="TriptAi" className="h-9 w-auto sm:h-10" />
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
      <div className="mx-auto grid max-w-6xl items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
        <div>
          <PreviewLabel step="1" title="Tell us about your trip" text="A friendly chat, one question at a time. Tap an answer or type your own." />
          <ChatPreview />
        </div>
        <div>
          <PreviewLabel step="2" title="Get every day planned" text="Your itinerary, day by day, with the route on a map and tonight's hotel." />
          <ItineraryPreview />
        </div>
      </div>
    </section>
  );
}

function PreviewLabel({ step, title, text }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[#ff9f16] font-extrabold text-[#1f3a40]">{step}</span>
      <div>
        <h3 className="text-xl font-extrabold">{title}</h3>
        <p className="mt-0.5 text-[15px] text-slate-600">{text}</p>
      </div>
    </div>
  );
}

/* ---------- Chat preview: the quiz's look, playing a short conversation on a loop ---------- */

const CONVERSATION = [
  { from: "bot", text: "Hi! Where are you dreaming of going?" },
  { from: "you", text: "Spain 🇪🇸" },
  { from: "bot", text: "Oh, Spain is so good. Which cities, and when?" },
  { from: "you", text: "Barcelona, May 12 to 16" },
  { from: "bot", text: "What kind of trip is it?" },
  { from: "you", text: "Food, architecture and a little beach time" },
  { from: "bot", text: "Love it. Save room for tapas in El Born! Building your 5-day plan now…" },
];
const CHIPS = ["Relaxed pace", "Packed days", "A bit of both"];

function ChatPreview() {
  const reduceMotion = useReducedMotion();
  // How many messages are showing; plays through, pauses, then starts over
  const [shown, setShown] = useState(reduceMotion ? CONVERSATION.length : 1);
  useEffect(() => {
    if (reduceMotion) return undefined;
    const delay = shown >= CONVERSATION.length ? 4000 : 1300;
    const timer = setTimeout(() => setShown((n) => (n >= CONVERSATION.length ? 1 : n + 1)), delay);
    return () => clearTimeout(timer);
  }, [shown, reduceMotion]);

  const messages = CONVERSATION.slice(0, shown);
  const botIsNext = shown < CONVERSATION.length && CONVERSATION[shown].from === "bot";

  return (
    <div
      role="img"
      aria-label="Preview of the TriptAi planning chat: it asks where you're going, which cities and dates, and what kind of trip you want, then builds the plan."
      className="flex h-[440px] flex-col overflow-hidden rounded-[28px] border-2 border-[#44605e] bg-[#cdeae8] shadow-[0_12px_40px_rgba(43,65,66,0.15)] sm:h-[480px]"
    >
      {/* Progress bar, like the quiz */}
      <div className="flex gap-1.5 px-5 pt-4" aria-hidden="true">
        {[1, 1, Math.min(1, shown / CONVERSATION.length), 0, 0].map((fill, i) => (
          <div key={i} className="h-2 flex-1 overflow-hidden rounded-full bg-white/60">
            <div className="h-full rounded-full bg-brand-600 transition-[width] duration-700" style={{ width: `${fill * 100}%` }} />
          </div>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 flex-col justify-end gap-3 overflow-hidden px-4 py-4">
        {messages.map((m, i) => (
          <motion.div
            key={`${i}-${m.text}`}
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className={m.from === "bot" ? "flex items-end gap-2" : "flex justify-end"}
          >
            {m.from === "bot" && (
              <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-ink-50 shadow-sm ring-1 ring-ink-200">
                <LogoMark className="h-5 w-5" />
              </span>
            )}
            <div
              className={
                m.from === "bot"
                  ? "max-w-[85%] rounded-2xl rounded-bl-md bg-white px-4 py-2.5 text-[15px] leading-relaxed text-slate-800 shadow-sm"
                  : "max-w-[80%] rounded-2xl rounded-br-md bg-[#44605e] px-4 py-2.5 text-[15px] font-medium leading-relaxed text-white shadow-sm"
              }
            >
              {m.text}
            </div>
          </motion.div>
        ))}
        {botIsNext && !reduceMotion && (
          <div className="flex items-end gap-2">
            <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-ink-50 shadow-sm ring-1 ring-ink-200">
              <LogoMark className="h-5 w-5" />
            </span>
            <span className="flex gap-1 rounded-2xl rounded-bl-md bg-white px-4 py-3.5 shadow-sm">
              {[0, 150, 300].map((d) => (
                <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-ink-300" style={{ animationDelay: `${d}ms` }} />
              ))}
            </span>
          </div>
        )}
      </div>

      {/* The answer box */}
      <div className="flex-none px-2.5 pb-2.5">
        <div className="rounded-[24px] border border-slate-200 bg-white px-4 py-3 shadow-[0_4px_24px_rgba(15,23,42,0.08)]">
          <div className="flex flex-wrap items-center gap-2">
            {CHIPS.map((c, i) => (
              <span
                key={c}
                className={`rounded-full border-2 px-3.5 py-1.5 text-sm font-medium ${
                  i === 2 ? "border-[#44605e] bg-[#44605e] text-white" : "border-slate-300 bg-white text-slate-700"
                }`}
              >
                {c}
              </span>
            ))}
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#ff9f16] px-4 py-1.5 text-sm font-bold text-[#1f3a40]">
              Send <Send size={14} aria-hidden="true" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Itinerary preview: day strip, map and the day's plan ---------- */

const DAYS = [
  { n: 1, date: "Mon, May 12" },
  { n: 2, date: "Tue, May 13" },
  { n: 3, date: "Wed, May 14" },
  { n: 4, date: "Thu, May 15" },
];
const STOPS = [
  { time: "9:00", name: "Sagrada Família", note: "Book the 9am slot, before the crowds", x: 70, y: 30 },
  { time: "11:30", name: "Hospital de Sant Pau", note: "10 min walk · Modernist courtyards", x: 82, y: 18 },
  { time: "13:30", name: "Lunch at Mercat de la Boqueria", note: "Tapas at the counter bars", x: 40, y: 62 },
  { time: "16:00", name: "Gothic Quarter walk", note: "Cathedral, Plaça Reial, hidden squares", x: 50, y: 74 },
  { time: "19:30", name: "Sunset at Barceloneta", note: "Paella on the beachfront", x: 64, y: 88 },
];

function ItineraryPreview() {
  return (
    <div
      role="img"
      aria-label="Preview of a TriptAi itinerary: day 2 in Barcelona, with a map of five stops from the Sagrada Família to sunset at Barceloneta beach, and tonight's hotel."
      className="overflow-hidden rounded-[28px] border-2 border-[#44605e] bg-white shadow-[0_12px_40px_rgba(43,65,66,0.15)]"
    >
      {/* Trip header over the destination photo */}
      <div className="relative h-32 sm:h-36">
        <img src="/destinations/spain.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/30 to-transparent" />
        <div className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-3 text-white sm:inset-x-5">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-coral-300">5 days · Spain</p>
            <p className="font-logo text-2xl leading-tight [font-synthesis:none] sm:text-3xl">🇪🇸 Barcelona</p>
          </div>
          <span className="flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-xs font-bold text-[#2b4142]">
            <FileDown size={14} aria-hidden="true" /> PDF
          </span>
        </div>
      </div>

      {/* Day strip */}
      <div className="flex items-center gap-2 border-b-2 border-brand-100 px-3 py-3 sm:px-4">
        <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full text-slate-400"><ChevronLeft size={18} /></span>
        <div className="flex min-w-0 flex-1 gap-2 overflow-hidden">
          {DAYS.map((d) => (
            <span
              key={d.n}
              className={`min-w-[92px] flex-none rounded-xl border-2 px-3 py-1.5 ${
                d.n === 2 ? "border-[#2b4142] bg-[#2b4142] text-white" : "border-slate-200 bg-white text-slate-700"
              }`}
            >
              <span className={`block text-[10px] font-extrabold uppercase tracking-wider ${d.n === 2 ? "text-slate-300" : "text-slate-500"}`}>Day {d.n}</span>
              <span className="block text-sm font-extrabold">{d.date}</span>
            </span>
          ))}
        </div>
        <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full text-[#2b4142]"><ChevronRight size={18} /></span>
      </div>

      <div className="grid gap-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <MiniMap />

        {/* The plan */}
        <div className="px-4 py-4 sm:px-5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-brand-700">Day 2 · Gaudí & the Gothic Quarter</p>
          <ol className="mt-3">
            {STOPS.map((s, i) => (
              <li key={s.name} className="flex gap-3">
                <span className="flex flex-col items-center">
                  <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-brand-600 text-xs font-extrabold text-white">{i + 1}</span>
                  {i < STOPS.length - 1 && <span className="min-h-[12px] w-0.5 flex-1 bg-brand-200" />}
                </span>
                <div className={`min-w-0 ${i < STOPS.length - 1 ? "pb-3" : ""}`}>
                  <p className="text-sm font-extrabold leading-snug text-slate-900">
                    <span className="mr-1.5 font-bold text-slate-400 tabular-nums">{s.time}</span>
                    {s.name}
                  </p>
                  <p className="text-[13px] text-slate-600">{s.note}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-brand-50 px-3 py-2.5">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-brand-100 text-brand-700">
              <Hotel size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-brand-700">Tonight</p>
              <p className="truncate text-sm font-extrabold text-slate-900">Hotel Casa Fuster · Conf. #BCN4821</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// A drawn map of the day's route (not a real map): sea, coastline, a dashed path and numbered pins
function MiniMap() {
  const path = STOPS.map((s, i) => `${i ? "L" : "M"}${s.x} ${s.y}`).join(" ");
  return (
    <div className="relative min-h-[220px] border-b-2 border-brand-100 bg-[#eef6f2] sm:border-b-0 sm:border-r-2">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
        {/* Sea along the bottom right */}
        <path d="M0 100 L0 96 C25 92 45 95 60 93 C75 91 88 80 100 70 L100 100 Z" fill="#bfe3ec" />
        {/* Parks and blocks */}
        <rect x="8" y="10" width="18" height="12" rx="3" fill="#d4ead9" />
        <rect x="30" y="34" width="14" height="10" rx="3" fill="#e3ece9" />
        <rect x="76" y="44" width="16" height="12" rx="3" fill="#d4ead9" />
        <rect x="12" y="50" width="16" height="14" rx="3" fill="#e3ece9" />
        {/* Streets */}
        <path d="M0 40 L100 28 M0 70 L100 52 M30 0 L46 100 M62 0 L74 100" stroke="#ffffff" strokeWidth="1.6" fill="none" />
      </svg>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <path d={path} stroke={GOLD} strokeWidth="1.4" strokeDasharray="3 2.2" fill="none" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {STOPS.map((s, i) => (
        <span
          key={s.name}
          className="absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-brand-600 text-[11px] font-extrabold text-white shadow"
          style={{ left: `${s.x}%`, top: `${s.y}%` }}
        >
          {i + 1}
        </span>
      ))}
      <span className="absolute left-[30%] top-[22%] flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#ff9f16] text-[#1f3a40] shadow">
        <Hotel size={14} />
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
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-10 -left-16 -z-10 hidden aspect-[1231/1400] w-[18rem] rotate-[18deg] lg:block" style={{ ...maskOf("/illustrations/plane-sparkles-solid.png"), backgroundColor: CLOUD }} />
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

