import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, User, ChevronDown, MessageSquareHeart } from "lucide-react";
import { supabase } from "../utils/supabase";
import { useAuth } from "../context/AuthContext";
import { useClickOutside } from "../hooks/useClickOutside";
import NavSquiggle from "./NavSquiggle";
import FeedbackDialog from "./FeedbackDialog";

// "Joshua Rizek" -> "Joshua R."; Google accounts use `name`; falls back to the email's username
function shortName(user) {
  const full = (user?.user_metadata?.full_name || user?.user_metadata?.name || "").trim();
  if (!full) return user?.email?.split("@")[0] || "";
  const [first, ...rest] = full.split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
}

export default function ProfileMenu({ tone = "dark" }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));

  const avatarUrl = user?.user_metadata?.avatar_url;
  const name = shortName(user);
  const quizStyle = tone === "quiz";

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className={
          quizStyle
            ? "group relative flex items-center gap-2 px-2 py-1 text-[#2b4142] transition hover:text-brand-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            : "flex items-center gap-2 group"
        }
        aria-label="Profile menu"
      >
        {/* Circle avatar */}
        <div
          className={`flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-full ring-2 transition ${
            quizStyle
              ? "bg-transparent text-[#2b4142] shadow-none ring-transparent group-hover:ring-brand-300"
              : "bg-brand-500 shadow-lg ring-brand-100 group-hover:ring-brand-300"
          }`}
        >
          {avatarUrl
            ? <img src={avatarUrl} alt="avatar" className="w-full h-full object-cover" />
            : <User size={20} className="text-white" />
          }
        </div>
        {name && (
          <span className={`hidden max-w-[8rem] truncate text-sm font-semibold sm:inline ${quizStyle ? "text-[#2b4142]" : "text-slate-800"}`}>
            {name}
          </span>
        )}
        <ChevronDown
          size={14}
          className={`transition ${quizStyle ? "text-[#2b4142]/80 group-hover:text-brand-700" : "text-slate-400 group-hover:text-slate-700"}`}
        />
        {quizStyle && <NavSquiggle />}
      </button>

      {open && (
        /* Use right-0 but cap it so it never goes off screen */
        <div
          className="absolute mt-2 w-48 glass-strong rounded-xl shadow-xl py-1 z-50 text-sm"
          style={{ right: 0, maxWidth: "calc(100vw - 1.5rem)" }}
        >
          {user?.email && (
            <div className="px-4 py-2 text-xs text-gray-400 truncate border-b border-gray-100">
              {user.email}
            </div>
          )}
          <button
            onClick={() => { setOpen(false); navigate("/profile"); }}
            className="w-full flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-brand-50 hover:text-brand-700 transition"
          >
            <User size={15} />
            My Profile
          </button>
          <button
            onClick={() => { setOpen(false); setFeedbackOpen(true); }}
            className="w-full flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-brand-50 hover:text-brand-700 transition"
          >
            <MessageSquareHeart size={15} />
            Send feedback
          </button>
          <button
            onClick={() => supabase.auth.signOut()}
            className="w-full flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-red-50 hover:text-red-600 transition"
          >
            <LogOut size={15} />
            Sign out
          </button>
        </div>
      )}
      <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}
