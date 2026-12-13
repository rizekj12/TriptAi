import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ShieldCheck } from "lucide-react";

// What TriptAi stores and why, in plain language (issue #137). Open without signing in, and
// linked from the sign-up screen and the profile page. Keep it in step with what the app
// really does: a new kind of data, or a new service it's sent to, belongs here.
const PRIVACY_UPDATED = "December 11, 2026";

const SECTIONS = [
  {
    title: "What we store",
    items: [
      ["Your account", "your name, email address and profile photo. If you sign in with Google, we get these from Google."],
      [
        "Your profile",
        "anything you choose to add: phone number, birthday, gender, a short bio, accessibility needs and an emergency contact.",
      ],
      [
        "Your trips",
        "the answers you give when planning (where, when, who's coming, budget, interests, hotels), the itinerary, food spots, events, reservations and confirmation codes.",
      ],
      [
        "Travel documents",
        "passport and other document details and files you upload. Document numbers and files are encrypted before they're stored, and the location data hidden inside photos is removed.",
      ],
      ["Trip photos", "photos you add to a trip's album, with their location data removed."],
      ["Travel partners", "the people on your trips, and the travelers you save for next time."],
      [
        "Usage",
        "how many itineraries and other AI requests you've made in the last day (to keep costs in check), and error reports so we can fix problems.",
      ],
    ],
  },
  {
    title: "Who can see it",
    items: [
      ["You", "everything above."],
      [
        "Your travel partners",
        "the trips you share with them, plus your name, photo and bio. Not your profile details, documents or the organizer's confirmation codes. Your emergency contact only if you turn on sharing it.",
      ],
      ["Nobody else", "we don't sell your data, show ads or share it with anyone other than the services below."],
    ],
  },
  {
    title: "Services that handle it for us",
    items: [
      ["Supabase", "stores your account, data and files, and handles signing in."],
      [
        "Anthropic (Claude)",
        "writes your itinerary and suggestions from your trip answers and the accessibility and dietary needs in your profile. Never your travel documents.",
      ],
      ["Geoapify", "finds places, hotels and addresses on the map."],
      ["Ticketmaster", "finds local events for your trip's cities and dates."],
      ["Unsplash", "provides the city photos on trip cards. We send it only city names, never who's going; your browser loads the photos from Unsplash, like any image on a web page."],
      ["Railway", "runs the TriptAi website and server."],
      ["Sentry", "receives a report when something breaks: the error, the page and your account id. Nothing you typed."],
    ],
  },
];

export default function PrivacyPage() {
  const navigate = useNavigate();
  const goBack = () => (window.history.length > 1 ? navigate(-1) : navigate("/"));

  return (
    <div className="min-h-screen bg-[#f6f3ee] text-slate-900">
      <main className="mx-auto max-w-2xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex min-h-[44px] items-center gap-2 text-sm font-bold text-orchid-800 hover:underline"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Back
        </button>

        <header className="mt-4">
          <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-orchid-700">
            <ShieldCheck size={16} aria-hidden="true" /> Privacy
          </p>
          <h1 className="mt-2 text-3xl font-extrabold leading-tight sm:text-4xl">Your data on TriptAi</h1>
          <p className="mt-3 text-base leading-relaxed text-slate-700">
            TriptAi is in a small private beta. Here's what we keep about you, why, and how to delete it. We only keep what we
            need to plan your trips.
          </p>
          <p className="mt-2 text-sm text-slate-500">Last updated {PRIVACY_UPDATED}</p>
        </header>

        {SECTIONS.map(({ title, items }) => (
          <section key={title} className="mt-8" aria-labelledby={`privacy-${title}`}>
            <h2 id={`privacy-${title}`} className="text-xl font-extrabold">
              {title}
            </h2>
            <ul className="mt-3 space-y-3">
              {items.map(([name, text]) => (
                <li key={name} className="rounded-2xl bg-white/80 p-4 leading-relaxed text-slate-700 ring-1 ring-slate-200">
                  <strong className="text-slate-900">{name}:</strong> {text}
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section className="mt-8" aria-labelledby="privacy-delete">
          <h2 id="privacy-delete" className="text-xl font-extrabold">
            Deleting your account
          </h2>
          <div className="mt-3 space-y-3 rounded-2xl bg-white/80 p-4 leading-relaxed text-slate-700 ring-1 ring-slate-200">
            <p>
              Go to <strong className="text-slate-900">Profile › Account &amp; privacy › Delete my account</strong>. It's immediate and can't be
              undone. We delete your account, profile, trips, travel documents, photos and saved travelers, and the files that go
              with them.
            </p>
            <p>
              Trips you organized are deleted for your travel partners too. On trips someone else organized, you're removed from
              the crew and your photos and reservations there are deleted. Stops you suggested stay on that trip.
            </p>
          </div>
        </section>

        <p className="mt-8 leading-relaxed text-slate-700">
          Questions, or want a copy of your data? Ask the person who invited you to the beta.
        </p>
        <p className="mt-6">
          <Link to="/" className="text-sm font-bold text-orchid-800 hover:underline">
            Go to TriptAi
          </Link>
        </p>
      </main>
    </div>
  );
}
