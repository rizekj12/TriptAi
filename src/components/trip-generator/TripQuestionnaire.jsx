import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Loader2, Home, Pencil, ArrowUp, MapPin, Globe, Map as MapIcon, Check } from 'lucide-react';

import ReviewStep from './ReviewStep';
import { buildQuestions, GROUP_TITLES, perCity } from './chatQuestions';
import { Choices } from './ChatAnswers';
import { startIntakeChat, sendIntakeTurn, commentOnPick } from '../../utils/intakeChat';
import { applyIntakeUpdates, MAX_CHAT_TEXT } from '../../../shared/intake.js';
import { LogoMark } from '../Logo';
import { useProfile } from '../../hooks/useProfile';
import { hasDetails } from '../../utils/reservations';
import { tripLengthDays, isAllowedTripLength } from '../../../shared/tripLength.js';
import { blankPreferences, formPreferences, normalizePreferences } from '../../../shared/tripPreferences.js';
import { DIETARY_NEEDS, MOBILITY_AND_ACCESS_NEEDS } from '../../../shared/accessibility.js';

const blankCity = () => ({
    name: '', checkIn: '', checkOut: '',
    homebaseType: null,
    customKind: null,
    hotel: { name: '', address: '' },
    customAddress: '',
    hotelAddressStatus: 'idle',
    customAddressStatus: 'idle',
});

const BLANK_FORM_DATA = {
    country: '',
    cities: [blankCity()],
    travelStyle: '',
    vacationType: '',
    reservations: { flights: [], hotels: [] },
    // The detailed, optional questions (issue #90), all "No preference" to start
    preferences: blankPreferences(),
};

// Saved drafts (and trips retried from the dashboard) may predate some fields
const withDefaults = (formData) => ({ ...formData, preferences: formPreferences(formData.preferences) });

// Everything an itinerary needs: destination, valid dates, a homebase per city and a style
function isComplete(f) {
    const cities = f.cities || [];
    const citiesOk = cities.length > 0 && cities.every((c) => {
        if (!c.name || !c.checkIn || !c.checkOut || c.checkOut <= c.checkIn) return false;
        // Addresses are optional, but one that's given has been checked
        if (c.homebaseType === 'hotel') return !!c.hotel?.name && (!c.hotel.address || c.hotelAddressStatus === 'valid');
        if (c.homebaseType === 'custom') return !c.customAddress || c.customAddressStatus === 'valid';
        return c.homebaseType === 'skip';
    });
    return !!f.country && citiesOk && isAllowedTripLength(tripLengthDays(cities)) && !!f.travelStyle && !!f.vacationType;
}

// The review card needs to know whether the detailed questions apply
const REVIEW_STEPS = { quick: [], detailed: [{ id: 'interests' }] };

// Paints a shape from one of our transparent PNGs in a flat color (the element's background)
const maskOf = (src) => ({
    WebkitMaskImage: `url(${src})`,
    maskImage: `url(${src})`,
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
});

function BotBubble({ children }) {
    return (
        <div className="flex items-end gap-2">
            <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-ink-50 shadow-sm ring-1 ring-ink-200">
                <LogoMark className="h-5 w-5" />
            </span>
            <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-slate-100 px-4 py-2.5 text-[15px] leading-relaxed text-slate-800 shadow-sm">
                {children}
            </div>
        </div>
    );
}

function UserBubble({ children, onEdit }) {
    return (
        <div className="flex items-center justify-end gap-1.5">
            {onEdit && (
                <button
                    type="button"
                    onClick={onEdit}
                    aria-label={`Change answer: ${children}`}
                    className="flex h-9 w-9 flex-none items-center justify-center rounded-full text-ink-600/60 transition hover:bg-white/40 hover:text-ink-700"
                >
                    <Pencil size={14} />
                </button>
            )}
            <div className="max-w-[80%] rounded-2xl rounded-br-md bg-[#44605e] px-4 py-2.5 text-[15px] font-medium leading-relaxed text-white shadow-sm">
                {children}
            </div>
        </div>
    );
}

// "2026-12-16" in the traveler's own time zone
const localToday = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// What was asked and tapped since the last typed message, for the AI's context
const toRecent = (entries) =>
    entries.flatMap((e) => {
        if (e.type === 'note' || e.type === 'ai') return [{ role: 'assistant', text: e.text }];
        if (e.type === 'typed') return [{ role: 'user', text: e.text }];
        if (e.type === 'qa') return [...(e.bot ? [{ role: 'assistant', text: e.bot }] : []), { role: 'user', text: e.user }];
        return [];
    });

// The message box under the answer controls, for typing to the AI trip planner
function Composer({ value, onChange, onSend, disabled, placeholder, status }) {
    const send = (e) => {
        e.preventDefault();
        if (value.trim() && !disabled) onSend(value);
    };
    return (
        <form onSubmit={send} className="flex-none border-t border-slate-100 pt-2.5">
            {status && <p className="pb-1.5 text-xs font-medium text-slate-500">{status}</p>}
            <div className="flex items-end gap-2">
                <textarea
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e);
                    }}
                    rows={1}
                    maxLength={MAX_CHAT_TEXT}
                    enterKeyHint="send"
                    disabled={disabled}
                    aria-label="Message your trip planner"
                    placeholder={placeholder}
                    className="max-h-32 min-h-[44px] flex-1 resize-none rounded-2xl bg-slate-50 px-4 py-2.5 text-base leading-snug text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-600/40 disabled:cursor-not-allowed disabled:opacity-60 [field-sizing:content]"
                />
                <button
                    type="submit"
                    aria-label="Send message"
                    disabled={disabled || !value.trim()}
                    className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-[#2b4142] text-white transition hover:bg-[#44605e] disabled:cursor-not-allowed disabled:opacity-40"
                >
                    <ArrowUp size={20} />
                </button>
            </div>
            {value.length > MAX_CHAT_TEXT - 100 && (
                <p className="pt-1 text-right text-xs text-slate-400">{`${value.length}/${MAX_CHAT_TEXT}`}</p>
            )}
        </form>
    );
}

// A hotel the AI suggested: its address, links to look it up, and a button to choose it
function HotelIdea({ idea, chosen, onChoose, disabled }) {
    const link = 'inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-sm font-semibold text-[#2b4142] transition hover:bg-slate-50';
    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <p className="font-semibold text-slate-900">{idea.name}</p>
            {idea.address && (
                <p className="mt-0.5 flex gap-1.5 text-sm text-slate-600">
                    <MapPin size={14} className="mt-0.5 flex-none" aria-hidden="true" />
                    {idea.address}
                </p>
            )}
            <div className="mt-2.5 flex flex-wrap gap-2">
                {idea.website && (
                    <a href={idea.website} target="_blank" rel="noopener noreferrer" className={link}>
                        <Globe size={14} aria-hidden="true" /> Website
                    </a>
                )}
                <a href={idea.mapsUrl} target="_blank" rel="noopener noreferrer" className={link}>
                    <MapIcon size={14} aria-hidden="true" /> Google Maps
                </a>
                {!idea.website && (
                    <a href={idea.infoUrl} target="_blank" rel="noopener noreferrer" className={link}>
                        <Globe size={14} aria-hidden="true" /> More info
                    </a>
                )}
                <button
                    type="button"
                    onClick={onChoose}
                    disabled={disabled || chosen}
                    aria-label={`Choose ${idea.name}`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#2b4142] px-3.5 text-sm font-semibold text-white transition hover:bg-[#44605e] disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {chosen ? <><Check size={14} aria-hidden="true" /> Chosen</> : 'Choose this hotel'}
                </button>
            </div>
        </div>
    );
}

function Typing() {
    return (
        <BotBubble>
            <span className="flex gap-1 py-1.5" aria-label="TriptAi is typing">
                {[0, 150, 300].map((d) => (
                    <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-ink-300" style={{ animationDelay: `${d}ms` }} />
                ))}
            </span>
        </BotBubble>
    );
}

// The trip questionnaire as a chat (like a messaging app): the assistant asks one question at
// a time, and each answer is a tap on a chip or a small inline card. It fills in the same form
// data the step-by-step form did, so drafts, generation and the review are unchanged.
// `botDelay` (ms) is how long the assistant "types" before each question.
//
// The traveler can also type, in their own words, to the AI trip planner (issue #113): it
// answers, and fills in whatever it understood (the questions it covers are skipped). The next
// question is still asked here, with its controls, so the trip can always be finished by
// tapping, even when the chat's limits are reached. `tripId`: the draft being continued, if any.
// `pickComments`: a short AI comment after a country or city is picked ("Oh, Kyoto! Go to Fushimi Inari at sunrise, before the crowds").
const COMMENT_WAIT_MS = 6000;
export default function TripQuestionnaire({ onComplete, isGenerating, initialFormData, initialCountry = '', onHome, botDelay = 600, tripId = null, pickComments = true }) {
    const [formData, setFormData] = useState(() =>
        initialFormData ? withDefaults(initialFormData) : { ...BLANK_FORM_DATA, cities: [blankCity()], preferences: blankPreferences(), country: initialCountry }
    );
    // A finished draft (or a trip retried from the dashboard) opens straight on the review
    const [answered, setAnswered] = useState(() =>
        initialFormData && isComplete(withDefaults(initialFormData))
            ? new Set(buildQuestions(withDefaults(initialFormData)).map((q) => q.key).filter((k) => k !== 'review'))
            : new Set()
    );
    // The transcript so far: { type: 'qa', key, group, bot, user }, { type: 'note', text },
    // { type: 'typed', text } (the traveler typed) or { type: 'ai', text, choices, key } (the AI's
    // reply, while question `key` was being asked)
    const [log, setLog] = useState([]);
    const [readyKey, setReadyKey] = useState(null);

    // The AI chat: started on the first typed message
    const [helpChoosing, setHelpChoosing] = useState(false);
    const [chatId, setChatId] = useState(null);
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);
    const [chatError, setChatError] = useState(null);
    // 'paused' (off topic: until an answer is tapped) or 'limit' (this chat's or today's)
    const [blocked, setBlocked] = useState(null);
    const [turnsLeft, setTurnsLeft] = useState(null);
    // Where the log was at the last typed message: what's after it goes along with the next one
    const sentUpTo = useRef(0);
    // A message to send to the AI for them, from a question's answer (e.g. asking for hotel ideas)
    const [pendingAsk, setPendingAsk] = useState(null);
    // Waiting for a comment on a pick (the latest one only)
    const [commenting, setCommenting] = useState(false);
    const commentId = useRef(0);

    const profile = useProfile();
    const savedNeeds = profile.data?.accessibility_needs || [];
    const needs = {
        dietary: savedNeeds.filter((n) => DIETARY_NEEDS.includes(n)),
        mobility: savedNeeds.filter((n) => MOBILITY_AND_ACCESS_NEEDS.includes(n)),
    };

    const questions = useMemo(() => buildQuestions(formData), [formData]);
    const current = questions.find((q) => !answered.has(q.key)) || questions[questions.length - 1];
    // Progress bar: one section per group of questions, filled by how many of its questions are answered
    const progress = useMemo(() => {
        const groups = [];
        const byGroup = {};
        for (const q of questions) {
            if (!byGroup[q.group]) groups.push((byGroup[q.group] = { group: q.group, total: 0, done: 0 }));
            byGroup[q.group].total += 1;
            if (answered.has(q.key)) byGroup[q.group].done += 1;
        }
        return groups;
    }, [questions, answered]);
    const last = log[log.length - 1];
    const afterAi = last?.type === 'ai';
    const chat = { helpChoosing, afterAi };
    // After the AI answers a side question, the question it interrupted isn't asked again
    const showQuestion = !(afterAi && last.key === current.key);
    const typing = sending || commenting || (botDelay > 0 && readyKey !== current.key);

    // The assistant "types" for a moment before each new question
    useEffect(() => {
        if (!botDelay) return undefined;
        const t = setTimeout(() => setReadyKey(current.key), botDelay);
        return () => clearTimeout(t);
    }, [current.key, botDelay, log.length]);

    // Keep the newest message in view
    const endRef = useRef(null);
    useEffect(() => {
        endRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
    }, [log.length, current.key, typing]);

    const update = (patch) => setFormData((prev) => ({ ...prev, ...patch }));
    const ctx = {
        f: formData,
        needs,
        update,
        patchCity: (i, patch) =>
            setFormData((prev) => ({
                ...prev,
                cities: prev.cities.map((c, j) => (j === i ? { ...c, ...patch, ...(patch.hotel ? { hotel: { ...c.hotel, ...patch.hotel } } : {}) } : c)),
            })),
        setPref: (key, value) => setFormData((prev) => ({ ...prev, preferences: { ...prev.preferences, [key]: { value, noPreference: false } } })),
        skipPref: (key) => setFormData((prev) => ({ ...prev, preferences: { ...prev.preferences, [key]: { ...prev.preferences[key], noPreference: true } } })),
        forget: (predicate) => setAnswered((prev) => new Set([...prev].filter((k) => !predicate(k)))),
        setHelpChoosing,
        canChat: blocked !== 'limit',
        ask: (text) => setPendingAsk(text),
        note: (text) => setLog((prev) => [...prev, { type: 'note', text }]),
        // A short AI comment on the country or city just picked, before the next question. Skipped
        // when it takes too long or fails: it's only a nicety.
        comment: (pick) => {
            if (!pickComments || blocked === 'limit') return;
            const id = ++commentId.current;
            setCommenting(true);
            const tooLong = new Promise((resolve) => setTimeout(() => resolve(null), COMMENT_WAIT_MS));
            Promise.race([commentOnPick(pick).then((r) => r?.comment || null), tooLong])
                .catch(() => null)
                .then((text) => {
                    if (commentId.current !== id) return;
                    if (text) setLog((prev) => [...prev, { type: 'ai', text, choices: [], key: null }]);
                    setCommenting(false);
                });
        },
        answer: (text) => {
            setLog((prev) => [...prev, { type: 'qa', key: current.key, group: current.group, bot: showQuestion ? current.bot(formData, needs, chat) : null, user: text }]);
            setAnswered((prev) => new Set(prev).add(current.key));
            // Answering with the controls ends an off-topic pause
            setBlocked((b) => (b === 'paused' ? null : b));
        },
    };

    // A hotel chosen from the AI's ideas: it's that city's stay, with the address found on the map
    const chooseHotel = (idea) => {
        const i = formData.cities.findIndex((c) => c.name && c.name.toLowerCase() === idea.city.toLowerCase());
        if (i < 0) return;
        setFormData((prev) => ({
            ...prev,
            cities: prev.cities.map((c, j) => (j === i
                ? {
                    ...c,
                    homebaseType: 'hotel',
                    customKind: null,
                    customAddress: '',
                    customAddressStatus: 'idle',
                    hotel: { name: idea.name, address: idea.address || '', ...(idea.coords ? { coords: idea.coords } : {}) },
                    hotelAddressStatus: idea.address ? 'valid' : 'idle',
                    hotelAddressSkipped: false,
                }
                : c)),
        }));
        setAnswered((prev) => new Set(prev).add(`stay-${i}`).add(`hotel-${i}`));
        setLog((prev) => [...prev, { type: 'typed', text: `Let's go with ${idea.name}` }]);
        setBlocked((b) => (b === 'paused' ? null : b));
    };

    // The traveler typed a message: the AI answers it and fills in what it understood.
    // `fromAnswer`: sent for them after an answer (no question was being asked)
    const sendMessage = async (raw, { fromAnswer = false } = {}) => {
        const text = raw.trim().slice(0, MAX_CHAT_TEXT);
        if (!text || sending || blocked === 'limit' || (blocked && !fromAnswer)) return;
        const askedKey = fromAnswer ? null : current.key;
        const asked = showQuestion && !fromAnswer ? (onReview ? reviewText : current.bot(formData, needs, chat)) : null;
        const recent = [...toRecent(log.slice(sentUpTo.current)), ...(asked ? [{ role: 'assistant', text: asked }] : [])];
        const sent = [...(asked ? [{ type: 'note', text: asked }] : []), { type: 'typed', text }];
        const logBefore = log.length;
        setLog((prev) => [...prev, ...sent]);
        setMessage('');
        setChatError(null);
        setSending(true);
        try {
            let id = chatId;
            if (!id) {
                id = (await startIntakeChat(tripId)).chatId;
                setChatId(id);
            }
            const remaining = questions.filter((q) => !answered.has(q.key)).map((q) => q.key);
            const res = await sendIntakeTurn(id, { text, formData, remaining, recent });

            const { formData: next, changed } = applyIntakeUpdates(formData, res.updates, { today: localToday() });
            setFormData(next);
            setAnswered((prev) => {
                const done = new Set(prev);
                // A new destination: its cities and stays need asking again
                if (changed.includes('country')) [...done].filter((k) => perCity.test(k)).forEach((k) => done.delete(k));
                // Talking about the trip instead of picking how to start is an answer too
                if (askedKey === 'plan' && res.onTopic) done.add('plan');
                // They said the question being asked doesn't apply, or they'd skip it ("we're driving"
                // to flights): move on, so its controls don't stay up
                if (askedKey && askedKey !== 'review' && res.skipsCurrent) done.add(askedKey);
                for (const q of buildQuestions(next)) if (q.filled?.(next)) done.add(q.key);
                return done;
            });
            setLog((prev) => [...prev, { type: 'ai', text: res.reply, choices: res.choices || [], hotelIdeas: res.hotelIdeas || [], key: askedKey }]);
            sentUpTo.current = logBefore + sent.length + 1;
            setTurnsLeft(res.wrapUp ? res.turnsLeft : null);
            if (res.paused) setBlocked('paused');
            else if (res.turnsLeft <= 0) setBlocked('limit');
        } catch (err) {
            if (err.data?.paused || err.data?.limit) {
                // The limits: say so, and carry on with the controls
                setLog((prev) => [...prev, { type: 'ai', text: err.message, choices: [], key: askedKey }]);
                sentUpTo.current = logBefore + sent.length + 1;
                setBlocked(err.data.paused ? 'paused' : 'limit');
            } else {
                // Anything else: take the message back so it can be sent again
                setLog((prev) => prev.slice(0, logBefore));
                setMessage(text);
                setChatError(err.status === 401 ? 'Please sign in again to chat with your trip planner.' : err.message || "The planner couldn't answer just now. Please try again.");
            }
        } finally {
            setSending(false);
        }
    };

    // Sends a message asked for by an answer, once the answer is in
    const sendRef = useRef(null);
    sendRef.current = sendMessage;
    useEffect(() => {
        if (!pendingAsk) return;
        setPendingAsk(null);
        sendRef.current(pendingAsk, { fromAnswer: true });
    }, [pendingAsk]);

    // Ask a whole group of questions again (from the review's Edit, or tapping an answer)
    const editGroup = (group) => {
        const keys = new Set(questions.filter((q) => q.group === group).map((q) => q.key));
        setAnswered((prev) => new Set([...prev].filter((k) => !keys.has(k))));
        setLog((prev) => [...prev, { type: 'note', text: `No problem, let's update ${GROUP_TITLES[group].toLowerCase()}.` }]);
    };

    const handleSubmit = () => {
        // Drop flights that were added but never filled in
        const reservations = { flights: [], hotels: [], ...formData.reservations };
        onComplete({
            ...formData,
            reservations: { ...reservations, flights: reservations.flights.filter(hasDetails) },
            // Only real answers are kept; a Quick plan keeps none
            preferences: normalizePreferences(formData.preferences),
        });
    };

    const onReview = current.key === 'review';
    const reviewText = log.length
        ? "That's all I need! 🎉 Here's your trip. Tap Edit to tweak anything, or let's build your itinerary."
        : "Hey, welcome back! 👋 Here's where we left off. Tap Edit to tweak anything, or let's build your itinerary.";

    const generateButton = (
        <button
            onClick={handleSubmit}
            disabled={isGenerating}
            className="flex w-full min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#ff9f16] px-6 text-base font-bold text-[#1f3a40] shadow-[0_0_12px_rgba(255,159,22,0.3)] transition hover:bg-[#ffb04a] disabled:cursor-not-allowed disabled:opacity-60"
        >
            {isGenerating ? <Loader2 size={20} className="animate-spin" /> : <Sparkles size={20} />}
            {isGenerating ? 'Starting…' : 'Generate Itinerary'}
        </button>
    );

    // Gemini-style: logo and title on top, then a bordered frame holding the
    // conversation and, pinned at its bottom, one big rounded box with the answer controls.
    return (
        <div className="relative isolate flex h-[100dvh] overflow-hidden bg-[#cdeae8] bg-[linear-gradient(to_bottom,#f6fbfb_0%,#f6fbfb_14%,#cdeae8_32%)] text-[#2b4142]">
            {/* Solid dark green wave across the top: deepest at the left edge, thinning to nothing at the right */}
            <svg aria-hidden="true" viewBox="0 0 1000 120" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[88px] w-full sm:h-[122px]">
                <path d="M0 0 H1000 C860 38 640 52 420 62 C230 71 100 88 0 120 Z" fill="#2b4142" />
            </svg>
            {/* Big near-white clouds half off each side (the left one lower), and a near-white plane (the clouds' color) with
                sparkles flying up out of the bottom-left corner toward the upper right, tucked behind the chat box
                (which is filled with the page color so the plane passes under it). Drawn with our artwork as a mask so
                they take this page's colors. */}
            <div aria-hidden="true" className="pointer-events-none absolute left-0 top-[30%] -z-10 aspect-[1200/756] w-[11rem] -translate-x-[38%] bg-[#e8f6f5] sm:w-[19rem] xl:w-[24rem]" style={maskOf('/illustrations/cloud.png')} />
            <div aria-hidden="true" className="pointer-events-none absolute right-0 top-[16%] -z-10 aspect-[1200/756] w-[11rem] translate-x-[30%] -scale-x-100 bg-[#e8f6f5] sm:w-[19rem] xl:w-[24rem]" style={maskOf('/illustrations/cloud.png')} />
            <div aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 -z-10 hidden aspect-[1231/1400] w-[25.5rem] -translate-x-[14%] translate-y-[14%] rotate-[18deg] bg-[#e8f6f5] lg:block xl:w-[33rem]" style={maskOf('/illustrations/plane-sparkles-solid.png')} />
        <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex flex-none items-center justify-between gap-3 px-4 pt-3 sm:gap-4 sm:px-10 sm:pt-6">
                <img src="/illustrations/triptai-logo-day3.svg" alt="TriptAi" className="h-9 w-auto sm:h-12" />
                <button
                    onClick={() => onHome(formData)}
                    disabled={isGenerating}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#2b4142] bg-[#2b4142] px-5 text-sm font-medium text-white shadow-sm transition hover:bg-[#44605e] disabled:cursor-not-allowed disabled:opacity-40"
                >
                    <Home size={16} />
                    Save & exit
                </button>
            </div>

            {/* On phones the headline makes way for the conversation once it has started */}
            <div className={`flex-none px-4 pb-5 sm:block sm:pb-8 ${log.length ? 'hidden' : ''}`}>
                <h1 className="whitespace-nowrap pt-8 text-center font-[Arial,Helvetica,sans-serif] text-[30px] font-normal leading-none tracking-tight sm:pt-14 sm:text-[60px]">
                    <span className="text-[#2b4142]">Plan <i className="italic">less</i>.</span> <span className="text-[#ff9f16]">Go <b className="font-bold">more.</b></span>
                </h1>
            </div>

            {/* Sectioned progress bar floating just above the chat, with the current step below it */}
            <div className={`mx-3 mb-3 flex-none sm:mx-auto sm:mt-0 sm:w-[calc(100%-3rem)] sm:max-w-3xl ${log.length ? 'mt-8' : ''}`}>
                <div
                    role="progressbar"
                    aria-label="Trip planning progress"
                    aria-valuemin={0}
                    aria-valuemax={progress.length}
                    aria-valuenow={progress.filter((p) => p.done === p.total).length}
                    aria-valuetext={`On ${GROUP_TITLES[current.group]}`}
                    className="flex gap-1.5 sm:gap-2"
                >
                    {progress.map((p) => (
                        <div
                            key={p.group}
                            title={GROUP_TITLES[p.group]}
                            className={`h-2.5 flex-1 overflow-hidden rounded-full transition-colors ${p.group === current.group ? 'bg-white' : 'bg-white/55'}`}
                        >
                            <div className="h-full rounded-full bg-brand-600 transition-[width] duration-500 ease-out" style={{ width: `${(p.done / p.total) * 100}%` }} />
                        </div>
                    ))}
                </div>
                <p className="pt-2 text-center text-xs font-medium text-[#44605e]">{`Planning your trip · ${GROUP_TITLES[current.group]}`}</p>
            </div>

            {/* The chat's bounds: conversation on top, input box at the bottom */}
            <section
                aria-label="Trip planning chat"
                className="mx-3 mb-[max(0.75rem,env(safe-area-inset-bottom))] flex min-h-0 flex-1 flex-col overflow-hidden rounded-[28px] border-2 border-[#44605e] bg-[#cdeae8] sm:mx-auto sm:mb-5 sm:w-[calc(100%-3rem)] sm:max-w-3xl"
            >
            <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain" aria-live="polite">
                <div className="space-y-3 px-4 pb-6 pt-5 sm:px-6">

                    {log.map((entry, i) =>
                        entry.type === 'note' ? (
                            <BotBubble key={i}>{entry.text}</BotBubble>
                        ) : entry.type === 'typed' ? (
                            <UserBubble key={i}>{entry.text}</UserBubble>
                        ) : entry.type === 'ai' ? (
                            <React.Fragment key={i}>
                                <BotBubble>{entry.text}</BotBubble>
                                {/* Suggestions from the AI (e.g. destinations): tapping one sends it */}
                                {entry.hotelIdeas?.length > 0 && (
                                    <div role="group" aria-label="Hotel ideas" className="space-y-2 pl-10">
                                        {entry.hotelIdeas.map((idea) => (
                                            <HotelIdea
                                                key={idea.name}
                                                idea={idea}
                                                chosen={formData.cities.some((c) => c.homebaseType === 'hotel' && c.hotel?.name === idea.name && c.name.toLowerCase() === idea.city.toLowerCase())}
                                                disabled={typing || isGenerating || !formData.cities.some((c) => c.name.toLowerCase() === idea.city.toLowerCase())}
                                                onChoose={() => chooseHotel(idea)}
                                            />
                                        ))}
                                    </div>
                                )}
                                {i === log.length - 1 && !typing && !blocked && entry.choices.length > 0 && (
                                    <div className="pl-10">
                                        <Choices label="Suggestions" options={entry.choices.map((c) => [c, c])} onPick={(c) => sendMessage(c)} />
                                    </div>
                                )}
                            </React.Fragment>
                        ) : (
                            <React.Fragment key={i}>
                                {entry.bot && <BotBubble>{entry.bot}</BotBubble>}
                                <UserBubble onEdit={isGenerating ? null : () => editGroup(entry.group)}>{entry.user}</UserBubble>
                            </React.Fragment>
                        )
                    )}

                    {typing ? (
                        <Typing />
                    ) : onReview ? (
                        <>
                            {showQuestion && <BotBubble>{reviewText}</BotBubble>}
                            <div className="glass rounded-3xl p-4 shadow-sm sm:p-6">
                                <ReviewStep formData={formData} steps={REVIEW_STEPS[formData.preferences.planDetail] || []} onEdit={editGroup} />
                            </div>
                        </>
                    ) : (
                        showQuestion && <BotBubble>{current.bot(formData, needs, chat)}</BotBubble>
                    )}
                    <div ref={endRef} />
                </div>
            </main>

            {/* The input box: answer chips and fields for the current question, and under them a
                message box for typing to the AI trip planner */}
            <div className="flex-none px-2.5 pb-2.5 sm:px-4 sm:pb-4">
                <div className="flex max-h-[45dvh] w-full flex-col gap-2.5 sm:max-h-[55dvh] rounded-[28px] border border-slate-200 bg-white px-4 py-3.5 text-slate-900 shadow-[0_4px_24px_rgba(15,23,42,0.08)] sm:px-5 sm:py-4">
                    <div className="min-h-0 overflow-y-auto">
                        {typing ? (
                            <p className="flex min-h-[44px] items-center text-[15px] text-slate-400">TriptAi is typing…</p>
                        ) : onReview ? (
                            generateButton
                        ) : (
                            <div key={`${current.key}-${log.length}`}>{current.render(ctx)}</div>
                        )}
                    </div>
                    {chatError && (
                        <p role="alert" className="text-sm text-red-600">{chatError}</p>
                    )}
                    <Composer
                        value={message}
                        onChange={setMessage}
                        onSend={sendMessage}
                        disabled={sending || commenting || !!blocked || isGenerating}
                        placeholder={
                            blocked === 'paused' ? 'Answer above to keep chatting'
                                : blocked ? 'Use the options above to finish'
                                : current.key === 'country' && helpChoosing ? 'e.g. somewhere warm in March with great food'
                                : log.length === 0 ? 'Or tell me about your trip…'
                                : 'Or type a message…'
                        }
                        status={turnsLeft != null && !blocked ? `${turnsLeft} message${turnsLeft === 1 ? '' : 's'} left in this chat` : null}
                    />
                </div>
            </div>
            </section>

        </div>

        </div>
    );
}
