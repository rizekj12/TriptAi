import React from 'react';
import {
    GROUP_TYPES, BUDGET_PARTS, DINING_STYLES, LODGING_TYPES, AREA_VIBES, TRANSPORT_MODES,
    LANGUAGE_COMFORT, WEATHER, WALKING, SCALES, INTERESTS, INTEREST_WEIGHTS, OCCASIONS,
} from '../../../shared/tripPreferences.js';
import {
    Choices, MultiAnswer, CountryAnswer, CityAnswer, DatesAnswer, HotelAnswer, AddressAnswer,
    FlightsAnswer, BudgetAnswer, SplurgeSaveAnswer, InterestsAnswer, ComboAnswer,
} from './ChatAnswers';
import { formatTime } from '../TimeSelect';
import { allStaysBooked } from '../../../shared/stays.js';

// The chat questionnaire's script: the same questions as the old step-by-step form, in the
// same order, asked one at a time. Each question has a `key` (unique, per city where needed),
// the `group` it belongs to (the old step ids, which the review's Edit buttons use), the
// assistant's message, and `render(ctx)` for the answer controls. A question is asked when it
// hasn't been answered yet and its `when` (if any) holds.
//
// The traveler can also type to the AI trip planner (issue #113). When what they typed fills a
// question in, its `filled(f)` says so and it's skipped; questions without one (flights, hotel
// searches...) are always asked with their controls.
//
// bot(f, needs, chat): chat is { helpChoosing (they tapped "Help me choose"), afterAi (the AI
// just replied, so skip the small talk) }
// ctx: { f (form data), update, patchCity, setPref, skipPref, answer(text), forget(predicate), needs, setHelpChoosing,
//        comment({ kind, pick, country, after }) (an AI comment on a picked country or city),
//        ask(text) (sends `text` to the AI trip planner for them), canChat, note(text) }

export const GROUP_TITLES = {
    where: 'Where & when',
    flights: 'Flights',
    stay: "Where you'll stay",
    group: "Who's going & budget",
    style: 'Pace & style',
    interests: 'Interests & food',
    around: 'Getting around & extras',
    review: 'Review',
};

export const TRAVEL_STYLES = [
    ['early_bird', 'Early bird', 'Start early, relax evenings'],
    ['night_owl', 'Night owl', 'Slow mornings, active nights'],
    ['flexible', 'Flexible', 'A mix of both'],
];
export const VACATION_TYPES = [
    ['relaxation', 'Relaxation', 'Slow pace, unwind'],
    ['adventure', 'Adventure', 'Explore everything'],
    ['constant', 'Constantly moving', 'Packed schedule'],
    ['balanced', 'Balanced', 'Relaxing and exploring'],
];

const detailed = (f) => f.preferences.planDetail === 'detailed';
const has = (f, ...keys) => keys.every((key) => ans(f, key) != null);
const label = (list, id) => list.find(([k]) => k === id)?.[1] ?? id;
const fmtDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const indexOf = (key) => Number(key.match(/-(\d+)$/)?.[1]);
export const perCity = /^(city-name|city-dates|more-cities|stay|hotel|address|hotel-help|hotel-prefs)-\d+$/;

const YES_NO = [['yes', 'Yes'], ['no', 'No']];
// What the budget questions offer: lodging only while somewhere isn't booked yet
const budgetParts = (f) => (allStaysBooked(f.cities) ? BUDGET_PARTS.filter(([id]) => id !== 'lodging') : BUDGET_PARTS);
// Hotel suggestions for a stay that isn't booked yet: where in the city, and the price range
const HOTEL_AREAS = [['central', 'The center, near the sights'], ['quiet', 'Quiet, outside the center'], ['nightlife', 'Near nightlife']];
const HOTEL_PRICES = [['budget', 'Budget 💸'], ['mid', 'Mid-range'], ['luxury', 'Luxury ✨']];
const HOTEL_AREA_ASK = { central: 'in the center, near the main sights', quiet: 'in a quiet area outside the center', nightlife: 'near the nightlife' };
const HOTEL_PRICE_ASK = { budget: 'budget', mid: 'mid-range', luxury: 'luxury' };
const HOTEL_PRICE_ANSWER = { budget: 'Budget', mid: 'Mid-range', luxury: 'Luxury' };
const STAY_OPTIONS = [['hotel', 'A hotel'], ['rental', 'An Airbnb or rental'], ['friends', 'Friends or family'], ['skip', 'Not booked yet']];

// A 1–5 scale as three taps: one end, in between, the other end
const scaleOptions = (key) => {
    const [low, high] = SCALES[key];
    return [[1, low], [3, 'Somewhere in between'], [5, high]];
};
const scaleText = (key, v) => label(scaleOptions(key), v);

// The saved answer to an optional question, or null if it was skipped
const ans = (f, key) => (f.preferences[key] && !f.preferences[key].noPreference ? f.preferences[key].value : null);

// Saves a combined card's answers: a value is an answer, null is "No preference". `flags` are
// the yes/no extras (plain booleans).
const savePrefs = (ctx, values, flags = {}) => {
    ctx.update({
        preferences: {
            ...ctx.f.preferences,
            ...Object.fromEntries(
                Object.entries(values).map(([key, value]) => [
                    key,
                    value == null ? { ...ctx.f.preferences[key], noPreference: true } : { value, noPreference: false },
                ])
            ),
            ...flags,
        },
    });
};

// "Couple · 2 adults · with a pet", or "No preference" when nothing was answered
const summary = (parts) => {
    const text = parts.filter(Boolean).join(' · ');
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'No preference';
};

const travelersText = (t) =>
    Object.entries(t).filter(([, n]) => n).map(([k, n]) => `${n} ${n === 1 ? k.replace(/s$/, '') : k}`).join(', ');

const listText = (options, ids) => ids.map((id) => label(options, id)).join(', ');

// Not booked after all: the city's stay becomes "Not booked yet"
const notBooked = (ctx, i) => {
    ctx.patchCity(i, { homebaseType: 'skip', customKind: null, hotel: { name: '', address: '', coords: null, confirmationCode: '' }, customAddress: '', hotelAddressStatus: 'idle', customAddressStatus: 'idle' });
    ctx.answer('Not booked yet');
};

export function buildQuestions(f) {
    const q = [];
    const add = (question) => q.push(question);

    // ---- Where & when ----
    add({
        key: 'plan',
        group: 'where',
        bot: () => "Hi! I'm your TriptAi travel planner ✈️ Do you already know where you'd like to go? Tap an option, or just tell me about your trip.",
        render: (ctx) => (
            <Choices
                label="Getting started"
                options={[['know', 'I know where'], ['help', 'Help me choose'], ['quick', "I'm in a hurry: just the essentials"]]}
                onPick={(id, text) => {
                    // In a hurry: a Quick plan (only the essentials). Otherwise the detailed questions too.
                    ctx.update({ preferences: { ...ctx.f.preferences, planDetail: id === 'quick' ? 'quick' : 'detailed' } });
                    ctx.setHelpChoosing(id === 'help');
                    ctx.answer(id === 'quick' ? "I'm in a hurry" : text);
                }}
            />
        ),
    });
    add({
        key: 'country',
        group: 'where',
        filled: (x) => !!x.country,
        bot: (x, needs, chat = {}) =>
            chat.helpChoosing && !chat.afterAi
                ? "Happy to help! Tell me what you're after (the weather, food, beaches or cities, when you're going, your budget) and I'll suggest a few places. Or pick a country below if one comes to mind."
                : 'Where are you headed? 🌍',
        render: (ctx) => (
            <CountryAnswer
                initial={ctx.f.country}
                onSend={(country) => {
                    if (country !== ctx.f.country) {
                        // New destination: its cities and stays need asking again
                        ctx.update({ country, cities: ctx.f.cities.map((c) => ({ ...c, name: '', homebaseType: null, customKind: null, hotel: { name: '', address: '' }, customAddress: '', hotelAddressStatus: 'idle', customAddressStatus: 'idle' })) });
                        ctx.forget((k) => /^(city-name|stay|hotel|address|hotel-help|hotel-prefs)-\d+$/.test(k));
                    }
                    ctx.answer(country);
                    ctx.comment({ kind: 'country', pick: country, country });
                }}
            />
        ),
    });

    f.cities.forEach((city, i) => {
        add({
            key: `city-name-${i}`,
            group: 'where',
            filled: (x) => !!x.cities[i]?.name,
            bot: (x, needs, chat = {}) =>
                i > 0 ? 'Which city is next?' : chat.afterAi ? `Which city in ${f.country} are you starting in?` : `${f.country}, great choice! Which city are you starting in?`,
            render: (ctx) => (
                <CityAnswer
                    country={ctx.f.country}
                    initial={city.name}
                    onSend={(name) => {
                        ctx.patchCity(i, { name });
                        ctx.answer(name);
                        ctx.comment({ kind: 'city', pick: name, country: ctx.f.country, after: i > 0 ? ctx.f.cities[i - 1]?.name : null });
                    }}
                />
            ),
        });
        add({
            key: `city-dates-${i}`,
            group: 'where',
            filled: (x) => !!(x.cities[i]?.checkIn && x.cities[i]?.checkOut),
            bot: () => `When will you be in ${city.name}? 📅`,
            render: (ctx) => (
                <DatesAnswer
                    cities={ctx.f.cities}
                    index={i}
                    onSend={(dates) => { ctx.patchCity(i, dates); ctx.answer(`${fmtDate(dates.checkIn)} to ${fmtDate(dates.checkOut)}`); }}
                />
            ),
        });
        // Where they're staying, right after the city's dates. Addresses are optional.
        add({
            key: `stay-${i}`,
            group: 'stay',
            filled: (x) => !!x.cities[i]?.homebaseType,
            bot: () => `Where are you staying in ${city.name}? 🏨`,
            render: (ctx) => (
                <Choices
                    label="Where you're staying"
                    options={STAY_OPTIONS}
                    onPick={(id, text) => {
                        const custom = id === 'rental' || id === 'friends';
                        ctx.patchCity(i, {
                            homebaseType: custom ? 'custom' : id,
                            customKind: custom ? id : null,
                            wantsHotelIdeas: null,
                            ...(id !== 'hotel' ? { hotel: { name: '', address: '', coords: null, confirmationCode: '' }, hotelAddressStatus: 'idle', hotelAddressSkipped: false } : {}),
                            ...(!custom ? { customAddress: '', customAddressStatus: 'idle' } : {}),
                        });
                        ctx.forget((k) => [`hotel-${i}`, `address-${i}`, `hotel-help-${i}`, `hotel-prefs-${i}`].includes(k));
                        ctx.answer(text);
                    }}
                />
            ),
        });
        add({
            key: `hotel-${i}`,
            group: 'stay',
            when: () => city.homebaseType === 'hotel',
            // A hotel named in the chat (or chosen from its ideas) with its address found on the map,
            // or without one when they'd rather not give it
            filled: (x) => !!x.cities[i]?.hotel?.name && (x.cities[i].hotelAddressStatus === 'valid' || !!x.cities[i].hotelAddressSkipped),
            bot: (x, needs, chat = {}) =>
                !city.hotel?.name
                    ? `Which hotel in ${city.name}? Search for it, or just type its name.`
                    : chat.afterAi
                        ? 'You can add the address here too, or tap Send to skip it 👇'
                        : `Want to add ${city.hotel.name}'s address? Type it here or in the chat, or tap Send to skip it.`,
            render: (ctx) => (
                <HotelAnswer
                    city={city}
                    country={ctx.f.country}
                    onSend={(patch) => { ctx.patchCity(i, patch); ctx.answer(patch.hotel.name); }}
                    onSkip={() => notBooked(ctx, i)}
                />
            ),
        });
        add({
            key: `address-${i}`,
            group: 'stay',
            when: () => city.homebaseType === 'custom',
            bot: () =>
                city.customKind === 'friends'
                    ? "Want to add the address where you're staying? It's optional, but it helps me plan each day's route around it."
                    : "Want to add your Airbnb's address? It's optional, but it helps me plan each day's route around it.",
            render: (ctx) => (
                <AddressAnswer
                    initial={city.customAddress}
                    onSend={(patch) => { ctx.patchCity(i, patch); ctx.answer(patch.customAddress); }}
                    onSkip={() => { ctx.patchCity(i, { customAddress: '', customAddressStatus: 'idle', customCoords: null }); ctx.answer('Skip the address'); }}
                    skipLabel="Skip"
                />
            ),
        });
        // Not booked yet: hotel ideas from the AI trip planner, if they'd like some
        add({
            key: `hotel-help-${i}`,
            group: 'stay',
            when: () => city.homebaseType === 'skip',
            bot: () => `OK! Do you need some hotel suggestions for ${city.name}?`,
            render: (ctx) => (
                <Choices
                    label="Hotel suggestions"
                    options={[['yes', 'Yes, suggest some'], ['no', 'No thanks']]}
                    onPick={(id, text) => {
                        if (id === 'yes' && !ctx.canChat) {
                            ctx.answer(text);
                            ctx.note("Hotel suggestions aren't available right now, so I'll ask what you're looking for later on. You can also search for hotels when you book.");
                            return;
                        }
                        ctx.patchCity(i, { wantsHotelIdeas: id === 'yes' });
                        ctx.answer(text);
                    }}
                />
            ),
        });
        add({
            key: `hotel-prefs-${i}`,
            group: 'stay',
            when: () => city.homebaseType === 'skip' && city.wantsHotelIdeas === true,
            bot: () => `Great! What kind of hotel are you after in ${city.name}?`,
            render: (ctx) => (
                <ComboAnswer
                    label="Hotel ideas"
                    parts={[
                        { id: 'area', label: 'Where in the city?', kind: 'single', required: true, options: HOTEL_AREAS, initial: ans(ctx.f, 'areaVibe') },
                        { id: 'price', label: 'Price range', kind: 'single', required: true, options: HOTEL_PRICES, initial: null },
                    ]}
                    onDone={(v) => {
                        // Also the lodging preferences, so they aren't asked again later
                        savePrefs(ctx, { lodgingType: 'hotel', areaVibe: v.area });
                        ctx.answer(`${HOTEL_PRICE_ANSWER[v.price]} · ${label(HOTEL_AREAS, v.area)}`);
                        ctx.ask(`Can you suggest a few ${HOTEL_PRICE_ASK[v.price]} hotels in ${city.name}, ${HOTEL_AREA_ASK[v.area]}?`);
                    }}
                />
            ),
        });
        add({
            key: `more-cities-${i}`,
            group: 'where',
            filled: (x) => !!x.cities[i + 1]?.name,
            bot: () => 'Are you visiting any other cities on this trip?',
            render: (ctx) => (
                <Choices
                    label="More cities"
                    options={[['more', 'Add another city'], ['done', "No, that's all"]]}
                    onPick={(id, text) => {
                        if (id === 'more') {
                            if (!ctx.f.cities[i + 1]) {
                                ctx.update({
                                    cities: [...ctx.f.cities, { name: '', checkIn: '', checkOut: '', homebaseType: null, customKind: null, hotel: { name: '', address: '' }, customAddress: '', hotelAddressStatus: 'idle', customAddressStatus: 'idle' }],
                                });
                            }
                        } else {
                            // Drop any cities after this one, and what was asked about them
                            ctx.update({ cities: ctx.f.cities.slice(0, i + 1) });
                            ctx.forget((k) => perCity.test(k) && indexOf(k) > i);
                        }
                        ctx.answer(text);
                    }}
                />
            ),
        });
    });

    add({
        key: 'timing',
        group: 'where',
        when: detailed,
        filled: (x) => has(x, 'arrivalTime', 'departureTime'),
        bot: () => "A few quick details about your travel days, so day 1 isn't overpacked:",
        render: (ctx) => (
            <ComboAnswer
                label="Travel days"
                parts={[
                    { id: 'arrivalTime', label: 'Arrival time on day 1', kind: 'time', initial: ans(ctx.f, 'arrivalTime') },
                    { id: 'departureTime', label: 'Departure time on the last day', kind: 'time', initial: ans(ctx.f, 'departureTime') },
                    { id: 'homeAirport', label: 'Coming from', kind: 'text', maxLength: 100, placeholder: 'Home city or airport, e.g. Orlando (MCO)', initial: ans(ctx.f, 'homeAirport') },
                ]}
                onDone={(v) => {
                    savePrefs(ctx, v);
                    ctx.answer(summary([v.arrivalTime && `Arrive ${formatTime(v.arrivalTime)}`, v.departureTime && `leave ${formatTime(v.departureTime)}`, v.homeAirport && `from ${v.homeAirport}`]));
                }}
            />
        ),
    });

    // ---- Flights ----
    add({
        key: 'flights',
        group: 'flights',
        bot: () => "Do you have your flights booked? ✈️ Add them here to keep them with your trip, or skip and add them later from the Reservations tab.",
        render: (ctx) => (
            <FlightsAnswer
                initial={ctx.f.reservations?.flights || []}
                onDone={(flights) => {
                    ctx.update({ reservations: { hotels: [], ...ctx.f.reservations, flights } });
                    ctx.answer(flights.length ? `${flights.length} flight${flights.length === 1 ? '' : 's'} added` : 'Not yet');
                }}
            />
        ),
    });

    // ---- Who's going & budget ----
    add({
        key: 'who',
        group: 'group',
        when: detailed,
        filled: (x) => has(x, 'groupType', 'travelers'),
        bot: () => "Who's coming along? 👯",
        render: (ctx) => (
            <ComboAnswer
                label="Who's going"
                parts={[
                    { id: 'groupType', label: "Who's going?", kind: 'single', options: GROUP_TYPES, initial: ans(ctx.f, 'groupType') },
                    { id: 'travelers', label: 'How many travelers?', kind: 'travelers', initial: ans(ctx.f, 'travelers') },
                    { id: 'pets', label: 'Bringing a pet? 🐾', kind: 'single', options: YES_NO, initial: ctx.f.preferences.pets ? 'yes' : null },
                ]}
                onDone={(v) => {
                    const { pets, ...rest } = v;
                    savePrefs(ctx, rest, { pets: pets === 'yes' });
                    ctx.answer(summary([
                        v.groupType && label(GROUP_TYPES, v.groupType),
                        v.travelers && travelersText(v.travelers),
                        pets === 'yes' && 'with a pet',
                    ]));
                }}
            />
        ),
    });
    add({
        key: 'budget',
        group: 'group',
        when: detailed,
        filled: (x) => has(x, 'budget'),
        bot: (x) =>
            allStaysBooked(x.cities)
                ? "Your stays are sorted 🙌 What's your budget for the rest of the trip (food, activities, getting around)? A rough range is plenty 💸"
                : "What's your budget? A rough range is plenty 💸",
        render: (ctx) => (
            <BudgetAnswer
                parts={budgetParts(ctx.f)}
                initial={ctx.f.preferences.budget.value}
                initialCovers={ans(ctx.f, 'budgetCovers') || []}
                onDone={(v, covers) => {
                    ctx.setPref('budget', v);
                    if (covers.length) ctx.setPref('budgetCovers', covers);
                    else ctx.skipPref('budgetCovers');
                    const range = v.min !== '' && v.max !== '' ? `${v.min}–${v.max}` : v.min !== '' ? `From ${v.min}` : `Up to ${v.max}`;
                    ctx.answer(summary([`${range} ${v.currency} ${v.per === 'day' ? 'per day' : 'total'}`, covers.length && `covers ${listText(BUDGET_PARTS, covers).toLowerCase()}`]));
                }}
                onSkip={() => { ctx.skipPref('budget'); ctx.skipPref('budgetCovers'); ctx.answer('No preference'); }}
            />
        ),
    });
    const anySkipped = (x) => detailed(x) && x.cities.some((c) => c.homebaseType === 'skip');
    add({
        key: 'lodging',
        group: 'group',
        when: anySkipped,
        filled: (x) => has(x, 'lodgingType', 'areaVibe'),
        bot: () => "Since you haven't booked everywhere you're staying yet, what kind of place are you looking for?",
        render: (ctx) => (
            <ComboAnswer
                label="Lodging"
                parts={[
                    { id: 'lodgingType', label: 'Kind of place', kind: 'single', options: LODGING_TYPES, initial: ans(ctx.f, 'lodgingType') },
                    { id: 'areaVibe', label: 'Area', kind: 'single', options: AREA_VIBES, initial: ans(ctx.f, 'areaVibe') },
                ]}
                onDone={(v) => {
                    savePrefs(ctx, v);
                    ctx.answer(summary([v.lodgingType && label(LODGING_TYPES, v.lodgingType), v.areaVibe && `${label(AREA_VIBES, v.areaVibe).toLowerCase()} area`]));
                }}
            />
        ),
    });

    add({
        key: 'splurgeSave',
        group: 'group',
        when: detailed,
        bot: () => 'Anything you want to splurge or save on?',
        render: (ctx) => (
            <SplurgeSaveAnswer
                parts={budgetParts(ctx.f)}
                initial={ctx.f.preferences.splurgeSave.value}
                onDone={(v) => {
                    ctx.setPref('splurgeSave', v);
                    ctx.answer(summary([v.splurge.length && `Splurge on ${listText(BUDGET_PARTS, v.splurge).toLowerCase()}`, v.save.length && `save on ${listText(BUDGET_PARTS, v.save).toLowerCase()}`]));
                }}
                onSkip={() => { ctx.skipPref('splurgeSave'); ctx.answer('No preference'); }}
            />
        ),
    });

    // ---- Pace & style ----
    add({
        key: 'style',
        group: 'style',
        filled: (x) => !!(x.travelStyle && x.vacationType),
        bot: () => "Let's get your pace right. What's your travel style?",
        render: (ctx) => (
            <ComboAnswer
                label="Travel style"
                parts={[
                    { id: 'travelStyle', label: 'Your travel style', kind: 'single', required: true, options: TRAVEL_STYLES.map(([id, t]) => [id, t]), initial: ctx.f.travelStyle || null },
                    { id: 'vacationType', label: 'Kind of vacation', kind: 'single', required: true, options: VACATION_TYPES.map(([id, t]) => [id, t]), initial: ctx.f.vacationType || null },
                    ...(detailed(ctx.f)
                        ? [
                            { id: 'structure', label: 'How planned should each day be?', kind: 'single', options: scaleOptions('structure'), initial: ans(ctx.f, 'structure') },
                            { id: 'openAfternoons', label: 'Leave some afternoons open for whatever you find?', kind: 'single', options: YES_NO, initial: ctx.f.preferences.openAfternoons ? 'yes' : null },
                        ]
                        : []),
                ]}
                onDone={(v) => {
                    const { travelStyle, vacationType, openAfternoons, ...rest } = v;
                    ctx.update({ travelStyle, vacationType });
                    if (detailed(ctx.f)) savePrefs(ctx, rest, { openAfternoons: openAfternoons === 'yes' });
                    ctx.answer(summary([
                        label(TRAVEL_STYLES, travelStyle),
                        label(VACATION_TYPES, vacationType),
                        v.structure && scaleText('structure', v.structure),
                        openAfternoons === 'yes' && 'some open afternoons',
                    ]));
                }}
            />
        ),
    });

    // ---- Interests & food ----
    add({
        key: 'interests',
        group: 'interests',
        when: detailed,
        filled: (x) => has(x, 'interests'),
        bot: () => 'Now the fun part! What are you into? 🎉',
        render: (ctx) => (
            <InterestsAnswer
                initial={ctx.f.preferences.interests.value}
                onDone={(v) => {
                    ctx.setPref('interests', v);
                    ctx.answer(Object.entries(v).sort((x, y) => y[1] - x[1]).map(([k, w]) => `${label(INTERESTS, k)} (${label(INTEREST_WEIGHTS, w).toLowerCase()})`).join(', '));
                }}
                onSkip={() => { ctx.skipPref('interests'); ctx.answer('Surprise me'); }}
            />
        ),
    });
    add({
        key: 'sights',
        group: 'interests',
        when: detailed,
        filled: (x) => has(x, 'touristy', 'mustDo'),
        bot: () => 'What kind of sightseeing are you after?',
        render: (ctx) => (
            <ComboAnswer
                label="Sightseeing"
                parts={[
                    { id: 'touristy', label: 'Famous sights or hidden gems?', kind: 'single', options: scaleOptions('touristy'), initial: ans(ctx.f, 'touristy') },
                    { id: 'mustDo', label: 'Anything you must do?', kind: 'text', multiline: true, placeholder: 'e.g. sunrise at Fushimi Inari, a sumo match', initial: ans(ctx.f, 'mustDo') },
                    { id: 'avoid', label: 'Anything to avoid?', kind: 'text', multiline: true, placeholder: 'e.g. "no museums", "hate crowds"', initial: ans(ctx.f, 'avoid') },
                ]}
                onDone={(v) => {
                    savePrefs(ctx, v);
                    ctx.answer(summary([v.touristy && scaleText('touristy', v.touristy), v.mustDo && `must do: ${v.mustDo}`, v.avoid && `avoid: ${v.avoid}`]));
                }}
            />
        ),
    });
    add({
        key: 'food',
        group: 'interests',
        when: detailed,
        filled: (x) => has(x, 'diningStyle', 'foodAdventure'),
        bot: (x, needs) =>
            `Let's talk food 🍜${needs.dietary.length ? ` I'll keep your dietary needs from your profile in mind (${needs.dietary.join(', ')}).` : ''}`,
        render: (ctx) => (
            <ComboAnswer
                label="Food"
                parts={[
                    { id: 'diningStyle', label: 'How do you like to eat?', kind: 'single', options: DINING_STYLES, initial: ans(ctx.f, 'diningStyle') },
                    { id: 'foodAdventure', label: 'How adventurous are you with food?', kind: 'single', options: scaleOptions('foodAdventure'), initial: ans(ctx.f, 'foodAdventure') },
                    { id: 'foodExperiences', label: 'Want a food tour or cooking class?', kind: 'single', options: YES_NO, initial: ctx.f.preferences.foodExperiences ? 'yes' : null },
                ]}
                onDone={(v) => {
                    const { foodExperiences, ...rest } = v;
                    savePrefs(ctx, rest, { foodExperiences: foodExperiences === 'yes' });
                    ctx.answer(summary([
                        v.diningStyle && label(DINING_STYLES, v.diningStyle),
                        v.foodAdventure && scaleText('foodAdventure', v.foodAdventure),
                        foodExperiences === 'yes' && 'a food tour or cooking class',
                    ]));
                }}
            />
        ),
    });

    // ---- Getting around & extras ----
    add({
        key: 'gettingAround',
        group: 'around',
        when: detailed,
        filled: (x) => has(x, 'transport', 'maxWalking'),
        bot: (x, needs) =>
            `Almost done! ${needs.mobility.length ? `I'll plan around the accessibility needs on your profile (${needs.mobility.join(', ')}). ` : ''}How do you like to get around? 🚇`,
        render: (ctx) => (
            <ComboAnswer
                label="Getting around"
                parts={[
                    { id: 'transport', label: 'Getting around', kind: 'multi', options: TRANSPORT_MODES, initial: ans(ctx.f, 'transport') },
                    { id: 'maxWalking', label: 'Comfortable walking per day', kind: 'single', options: WALKING, initial: ans(ctx.f, 'maxWalking') },
                    { id: 'dayTrips', label: 'Day trips outside the cities?', kind: 'single', options: [['yes', 'Yes, happy to'], ['no', 'No, stay in the cities']], initial: ans(ctx.f, 'dayTrips') == null ? null : ans(ctx.f, 'dayTrips') ? 'yes' : 'no' },
                ]}
                onDone={(v) => {
                    savePrefs(ctx, { ...v, dayTrips: v.dayTrips == null ? null : v.dayTrips === 'yes' });
                    ctx.answer(summary([
                        v.transport && listText(TRANSPORT_MODES, v.transport),
                        v.maxWalking && `walk ${label(WALKING, v.maxWalking)}`,
                        v.dayTrips && (v.dayTrips === 'yes' ? 'day trips welcome' : 'no day trips'),
                    ]));
                }}
            />
        ),
    });
    add({
        key: 'extras',
        group: 'around',
        when: detailed,
        filled: (x) => has(x, 'language', 'weather'),
        bot: () => 'A few extras to make it feel like your trip:',
        render: (ctx) => {
            const occasion = ans(ctx.f, 'occasion');
            return (
                <ComboAnswer
                    label="Extras"
                    parts={[
                        { id: 'occasionType', label: 'A special occasion? 🎂', kind: 'single', options: OCCASIONS, initial: occasion?.type ?? null },
                        { id: 'occasionNote', label: 'Anything we should know about it?', kind: 'text', maxLength: 200, placeholder: 'e.g. Sam turns 30 on day 3', initial: occasion?.note || null },
                        { id: 'language', label: 'Language', kind: 'single', options: LANGUAGE_COMFORT, initial: ans(ctx.f, 'language') },
                        { id: 'weather', label: "Weather you're fine with", kind: 'multi', options: WEATHER, initial: ans(ctx.f, 'weather') },
                    ]}
                    onDone={(v) => {
                        const { occasionType, occasionNote, ...rest } = v;
                        savePrefs(ctx, { ...rest, occasion: occasionType || occasionNote ? { type: occasionType, note: occasionNote || '' } : null });
                        ctx.answer(summary([
                            occasionType && label(OCCASIONS, occasionType),
                            occasionNote,
                            v.language && label(LANGUAGE_COMFORT, v.language),
                            v.weather && `fine with ${listText(WEATHER, v.weather).toLowerCase()}`,
                        ]));
                    }}
                />
            );
        },
    });
    const OUTPUT = [['costs', 'Estimated costs'], ['bookingLinks', 'Booking links'], ['rainyDay', 'Rainy-day backups']];
    add({
        key: 'output',
        group: 'around',
        when: detailed,
        bot: () => 'Last one! Want me to add any of these to your itinerary?',
        render: (ctx) => (
            <MultiAnswer
                label="Add to my itinerary"
                options={OUTPUT}
                initial={Object.entries(ctx.f.preferences.output).filter(([, on]) => on).map(([k]) => k)}
                onDone={(v) => { ctx.update({ preferences: { ...ctx.f.preferences, output: Object.fromEntries(OUTPUT.map(([k]) => [k, v.includes(k)])) } }); ctx.answer(listText(OUTPUT, v)); }}
                onSkip={() => { ctx.update({ preferences: { ...ctx.f.preferences, output: { costs: false, bookingLinks: false, rainyDay: false } } }); ctx.answer('None of these'); }}
                skipLabel="None of these"
            />
        ),
    });

    add({ key: 'review', group: 'review' });
    return q.filter((question) => !question.when || question.when(f));
}
