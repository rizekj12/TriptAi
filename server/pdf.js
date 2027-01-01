// Builds an offline-friendly PDF of a trip: cover, one page per day (map, stops, tips,
// hotel), up to 10 local events, and up to 10 food spots per city. Styled like the app: its
// palette (tailwind.config.js), Fraunces headings, Nunito text and the logo.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { staySummary } from "../shared/stays.js";
import PDFDocument from "pdfkit";
import { cityState, staticMapImage } from "./geoapify.js";
import { fullPlace, placeName, usState } from "../shared/tripName.js";

const MAX_EVENTS = 10;
const MAX_FOOD_SPOTS = 10;
const MAP_SIZE = { width: 800, height: 370 };

const COLORS = {
  text: "#2b4142", // brand-800
  muted: "#5d7b79", // brand-500
  accent: "#44605e", // brand-600
  marker: "#44605e", // same as the map pins (server/geoapify.js)
  rule: "#cdeae8", // brand-200
  sky: "#cdeae8",
  cloud: "#e8f6f5", // brand-100
  cream: "#fbedb6",
  gold: "#ff9f16",
};

// Embedded so the PDF looks the same everywhere (both under the Open Font License)
const asset = (name) => fileURLToPath(new URL(`./pdfAssets/${name}`, import.meta.url));
const FONTS = { heading: "Fraunces-Bold", regular: "Nunito-Regular", bold: "Nunito-Bold", heavy: "Nunito-ExtraBold" };

// The logo's shapes, from the same SVG the app uses: [path data, color]. Its "Ai" (.cls-3) is lighter.
const LOGO = { width: 1847.26, height: 520.14 };
const LOGO_PATHS = [...readFileSync(asset("logo.svg"), "utf8").matchAll(/<path class="(cls-\d)" d="([^"]+)"/g)]
  .map(([, cls, d]) => [d, cls === "cls-3" ? "#2d625e" : "#004444"]);

// The fonts cover Latin letters with any accents (Tōkyō, Kraków, Đà Nẵng) and common currency
// signs. Drop anything else (e.g. Japanese characters) so it can't print as empty boxes.
export function clean(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .normalize("NFC")
    .replace(/\s?→\s?/g, " to ")
    // Tab, newlines, Latin letters and accents, dashes, curly quotes, bullet, ellipsis, € ₹ ₩ ₫ ₺
    // eslint-disable-next-line no-control-regex
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\u0132\u0134-\u0148\u014A-\u017E\u01A0\u01A1\u01AF\u01B0\u0218-\u021B\u1EA0-\u1EF9\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20A9\u20AB\u20AC\u20B9\u20BA]/g, "")
    .replace(/\(\s*\)/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

// Joins the parts that are there: "Ramen · $$ · Ginza"
const dots = (...parts) => parts.filter(Boolean).join("  ·  ");

function formatDate(iso) {
  if (!iso) return "";
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// Straight-line distance, matching the app's estimate: "0.8 mi" or "350 m" / "2.4 km"
function formatDistance([lat1, lng1], [lat2, lng2], miles) {
  const rad = (d) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  const km = 6371 * 2 * Math.asin(Math.sqrt(a));
  if (miles) return `${Math.max(0.1, km * 0.621371).toFixed(1)} mi`;
  return km < 1 ? `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m` : `${km.toFixed(1)} km`;
}

// Flights and hotels with confirmation codes, mirroring src/utils/reservations.js:
// questionnaire hotels (per city) plus anything added in the Reservations tab
function reservationsFor(form) {
  const flights = [...(form.reservations?.flights || [])].sort((a, b) =>
    `${a.date || "9999"} ${a.time || ""}`.localeCompare(`${b.date || "9999"} ${b.time || ""}`)
  );
  const hotels = [
    ...(form.cities || [])
      .filter((c) => c.homebaseType === "hotel" && c.hotel?.name)
      .map((c) => ({ ...c.hotel, checkIn: c.checkIn, checkOut: c.checkOut })),
    ...(form.reservations?.hotels || []),
  ];
  return { flights, hotels };
}

function formatTime(hhmm) {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

// Stops (numbered) and hotel for one day, in the shape staticMapImage expects
function dayMarkers(day, spots) {
  const stops = (day.markers || []).map((key) => spots[key]).filter(Boolean);
  const markers = stops
    .map((s, i) => s.coords && { coords: s.coords, label: String(i + 1) })
    .filter(Boolean);
  if (day.hotel?.coords) markers.push({ coords: day.hotel.coords, hotel: true });
  return { stops, markers };
}

// `trip`: a trips row (itinerary_data with _form_data) plus its foodSpots and homebases
// ({ city: ... }, see shared/tripRow.js). `homeCountry`: the reader's, for the trip's name.
export async function buildTripPdf(trip, { geoapifyKey, miles = false, homeCountry = null }) {
  const { _form_data: form = {}, ...itinerary } = trip.itinerary_data || {};
  const { foodSpots = {}, homebases = {} } = trip;
  const days = itinerary.days || [];
  const spots = itinerary.spots || {};
  const country = form.country || trip.destination || "";
  // A trip in the reader's own country is named after its cities ("Your New York Trip")
  const name = placeName({ country, cities: (form.cities || []).map((c) => c.name) }, homeCountry);

  // Fetch every day's map up front (rate-limited), so a slow map can't stall the PDF midway
  const dayData = days.map((day) => dayMarkers(day, spots));
  // Also each city's state or region, unless it's a US city that already names it ("Miami, FL")
  const cityNames = [...new Set([...(form.cities || []).map((c) => c.name), ...Object.keys(foodSpots)].filter(Boolean))];
  const hasState = (city) => country === "United States" && usState(city);
  const [maps, states] = await Promise.all([
    Promise.all(dayData.map(({ markers }) => staticMapImage(markers, geoapifyKey, MAP_SIZE))),
    Promise.all(cityNames.map((city) => (hasState(city) ? null : cityState(city, country, geoapifyKey)))),
  ]);
  const place = (city) => fullPlace(city, country, states[cityNames.indexOf(city)]);

  const doc = new PDFDocument({
    size: "LETTER",
    margins: { top: 48, bottom: 56, left: 54, right: 54 },
    bufferPages: true,
    info: { Title: clean(`${name} trip itinerary`), Creator: "TriptAi" },
  });
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;

  for (const [name, file] of Object.entries(FONTS)) doc.registerFont(name, asset(`${file}.ttf`));
  const left = doc.page.margins.left;
  const pageBottom = () => doc.page.height - doc.page.margins.bottom;

  const heading = (text, size = 24) =>
    doc.font("heading").fontSize(size).fillColor(COLORS.text).text(clean(text), { lineGap: -1 });
  const label = (text) =>
    doc.font("heavy").fontSize(9.5).fillColor(COLORS.accent).text(clean(text).toUpperCase(), { characterSpacing: 0.9 });
  const muted = (text, opts = {}) =>
    doc.font("regular").fontSize(9.5).fillColor(COLORS.muted).text(clean(text), opts);
  const logo = (x, y, height) => {
    doc.save().translate(x, y).scale(height / LOGO.height);
    for (const [d, color] of LOGO_PATHS) doc.path(d).fill(color);
    doc.restore();
  };
  // Start a new page if fewer than `needed` points are left
  const ensureSpace = (needed) => {
    if (doc.y + needed > pageBottom()) doc.addPage();
  };

  // Lines of text: { text, font, size, color, gap (space above), spacing (between letters) }
  const lineStyle = (l) => doc.font(l.font || "regular").fontSize(l.size || 10.5);
  const lineOpts = (l, w) => ({ width: w, characterSpacing: l.spacing || 0 });
  const measure = (lines, w) =>
    lines.reduce((sum, l) => sum + (l.gap || 0) + lineStyle(l).heightOfString(clean(l.text), lineOpts(l, w)), 0);
  const write = (lines, x, w) => {
    for (const l of lines) {
      doc.y += l.gap || 0;
      lineStyle(l).fillColor(l.color || COLORS.text).text(clean(l.text), x, doc.y, lineOpts(l, w));
    }
    doc.x = left;
  };

  // A row of rounded cards like the app's, kept on one page. Each: { lines, fill, code }, where
  // `code` is a confirmation code shown on the right. Text too long for a page flows on without
  // the cards.
  const PAD = 13;
  const GAP = 10;
  const CODE_WIDTH = 170;
  const cardRow = (cards) => {
    const cardWidth = (width - GAP * (cards.length - 1)) / cards.length;
    const row = cards.map(({ lines, fill, code }) => {
      const shown = lines.filter((l) => clean(l.text));
      const textWidth = cardWidth - PAD * 2 - (code ? CODE_WIDTH + PAD : 0);
      const codeLines = code && [
        { text: "CONFIRMATION CODE", font: "heavy", size: 7.5, color: COLORS.accent, spacing: 0.7 },
        { text: String(code).toUpperCase(), font: "heavy", size: 15, spacing: 0.8 },
      ];
      const codeHeight = code ? measure(codeLines, CODE_WIDTH - 20) + 16 : 0;
      return { shown, fill, textWidth, codeLines, codeHeight, height: Math.max(measure(shown, textWidth), codeHeight) + PAD * 2 };
    });
    const height = Math.max(...row.map((c) => c.height));
    if (height > pageBottom() - doc.page.margins.top) {
      for (const c of row) {
        write([...c.shown, ...(c.codeLines || [])], left, width);
        doc.y += 12;
      }
      return;
    }
    ensureSpace(height);
    const top = doc.y;
    row.forEach((c, i) => {
      const x = left + i * (cardWidth + GAP);
      doc.roundedRect(x, top, cardWidth, height, 12);
      if (c.fill) doc.fill(c.fill);
      else doc.lineWidth(1.2).stroke(COLORS.rule);
      if (c.codeLines) {
        const codeX = x + cardWidth - PAD - CODE_WIDTH;
        doc.roundedRect(codeX, top + PAD, CODE_WIDTH, c.codeHeight, 8).fill(COLORS.cream);
        doc.y = top + PAD + 8;
        write(c.codeLines, codeX + 10, CODE_WIDTH - 20);
      }
      doc.y = top + PAD;
      write(c.shown, x + PAD, c.textWidth);
    });
    doc.y = top + height + GAP;
  };
  const card = (lines, options) => cardRow([{ lines, ...options }]);
  const title = (text, size = 12) => ({ text, font: "bold", size });
  const detail = (text) => ({ text, size: 9.5, color: COLORS.muted, gap: 1 });
  const eyebrow = (text) => ({ text: clean(text).toUpperCase(), font: "heavy", size: 9, color: COLORS.accent, spacing: 0.9 });

  // Numbered list item: colored number, bold title, then detail lines. Kept on one page.
  const numbered = (n, name, lines) => {
    const x = left + 30;
    const all = [
      title(name, 11.5),
      ...lines.filter(([line]) => clean(line)).map(([text, style]) => (style === "muted" ? detail(text) : { text, size: 10, gap: 2 })),
    ];
    ensureSpace(Math.min(measure(all, width - 30), 300));
    const top = doc.y;
    doc.circle(left + 10, top + 8, 10).fill(COLORS.marker);
    doc.font("heavy").fontSize(9.5).fillColor("#ffffff")
      .text(String(n), left, top + 1.6, { width: 20, align: "center", lineBreak: false });
    doc.y = top;
    write(all, x, width - 30);
    doc.y += 9;
  };

  // The cover's sky: clouds, a wavy lower edge like the countdown ring, and a thin gold line
  const sky = (height) => {
    const W = doc.page.width;
    const wave = (path) => {
      for (let x = W; x >= 0; x -= 4) path.lineTo(x, height + 5 * Math.sin((x / W) * Math.PI * 14));
      return path;
    };
    wave(doc.save().moveTo(0, 0).lineTo(W, 0)).closePath().clip();
    doc.rect(0, 0, W, height + 10).fill(COLORS.sky);
    for (const [x, y, r] of [[462, 88, 24], [500, 70, 36], [548, 80, 28], [-8, height - 34, 38], [36, height - 20, 34], [80, height - 6, 26]])
      doc.circle(x, y, r).fill(COLORS.cloud);
    doc.roundedRect(424, 78, 160, 38, 19).fill(COLORS.cloud); // the right cloud's rounded base
    doc.restore();
    wave(doc.moveTo(W, height + 5 * Math.sin(Math.PI * 14))).lineWidth(1.5).stroke(COLORS.gold);
  };

  // ---- Cover
  const cities = (form.cities || []).filter((c) => c.name);
  const first = cities[0]?.checkIn;
  const last = cities[cities.length - 1]?.checkOut;
  const cover = [
    eyebrow("Trip itinerary"),
    { text: name ? `Your ${name} Trip` : "Your Trip", font: "heading", size: 38, gap: 2 },
    // A line per city, or one wrapped line when there are many
    ...(cities.length > 4 ? [cities.map((c) => place(c.name)).join("  ·  ")] : [...new Set(cities.map((c) => place(c.name)))])
      .map((text, i) => ({ text, font: "bold", size: cities.length > 4 ? 12 : 14, gap: i ? 1 : 4 })),
    { text: first && last && dots(`${formatDate(first)} – ${formatDate(last)}`, `${days.length} day${days.length === 1 ? "" : "s"}`), size: 11, color: COLORS.accent, gap: 3 },
  ].filter((l) => l.text);
  const coverTop = 136;
  const skyHeight = coverTop + measure(cover, width) + 34;
  sky(skyHeight);
  logo(left, 46, 40);
  doc.y = coverTop;
  write(cover, left, width);
  doc.y = skyHeight + 34;

  if (cities.length) {
    label("Where you're staying");
    doc.moveDown(0.6);
    for (const c of cities) {
      const stay = c.homebaseType === "skip" || !c.homebaseType ? "No homebase set" : staySummary(c);
      card([
        title(place(c.name)),
        { text: stay, gap: 1 },
        detail(c.checkIn && c.checkOut && `${formatDate(c.checkIn)} – ${formatDate(c.checkOut)}`),
      ]);
    }
    doc.y += 8;
  }

  const { flights, hotels } = reservationsFor(form);
  card(
    [
      eyebrow("What's inside"),
      ...[
        (flights.length || hotels.length) && "Reservations and confirmation codes",
        `Day-by-day plan with maps (${days.length} day${days.length === 1 ? "" : "s"})`,
        itinerary.events?.length && `Local events (${Math.min(itinerary.events.length, MAX_EVENTS)})`,
        Object.keys(foodSpots).length && "Food spots",
      ].filter(Boolean).map((text) => ({ text: `•  ${text}`, gap: 3 })),
      { ...detail("Saved for offline use. Map pins match the numbered stops on each day."), gap: 8 },
    ],
    { fill: COLORS.cloud }
  );

  // ---- Reservations
  const reservation = (name, lines, code) => card([title(name), ...lines.map(detail)], { code });

  if (flights.length || hotels.length) {
    doc.addPage();
    heading("Reservations");
    muted("Flight and hotel details with confirmation codes");
    doc.moveDown(0.8);

    if (flights.length) {
      label("Flights");
      doc.moveDown(0.4);
      for (const f of flights) {
        reservation(
          [f.airline, f.flightNumber].filter(Boolean).join(" ") || "Flight",
          [
            (f.from || f.to) && `${f.from || "?"} to ${f.to || "?"}`,
            dots(formatDate(f.date), formatTime(f.time)),
            f.notes,
          ],
          f.confirmationCode
        );
      }
    }

    if (hotels.length) {
      if (flights.length) doc.moveDown(0.4);
      label("Hotels");
      doc.moveDown(0.4);
      for (const h of hotels) {
        reservation(
          h.name || "Hotel",
          [
            h.address,
            (h.checkIn || h.checkOut) && `${formatDate(h.checkIn) || "?"} – ${formatDate(h.checkOut) || "?"}`,
            h.notes,
          ],
          h.confirmationCode
        );
      }
    }
  }

  // ---- Days
  days.forEach((day, i) => {
    doc.addPage();
    // Claude's day labels usually already start with "Day N", so don't repeat it
    label(/^day\b/i.test(day.date || "") ? day.date : dots(`Day ${i + 1}`, day.date));
    doc.moveDown(0.2);
    heading(day.title || `Day ${i + 1}`);
    doc.moveDown(0.5);

    const map = maps[i];
    if (map) {
      const h = (width * MAP_SIZE.height) / MAP_SIZE.width;
      const top = doc.y;
      doc.save().roundedRect(left, top, width, h, 12).clip();
      doc.image(map, left, top, { width, height: h });
      doc.restore();
      doc.roundedRect(left, top, width, h, 12).lineWidth(1.2).stroke(COLORS.rule);
      doc.y = top + h + 16;
    } else {
      muted("Map unavailable for this day.");
      doc.moveDown(0.5);
    }

    const { stops } = dayData[i];
    if (stops.length) {
      label("Stops");
      doc.moveDown(0.4);
      stops.forEach((s, n) =>
        numbered(n + 1, s.title, [[dots(s.address, s.estimatedCost && `Estimated cost: ${s.estimatedCost}`), "muted"]])
      );
    }

    if (day.notes?.length) {
      card([eyebrow("Tips"), ...day.notes.map((note) => ({ text: `•  ${note}`, gap: 4 }))], { fill: COLORS.cloud });
    }
    const extras = [
      day.rainyDayBackup && { lines: [eyebrow("If it rains"), { text: day.rainyDayBackup, size: 10, gap: 3 }] },
      day.hotel && { lines: [eyebrow("Hotel"), { ...title(day.hotel.name, 11.5), gap: 3 }, detail(day.hotel.address)] },
    ].filter(Boolean);
    if (extras.length) cardRow(extras);
  });

  // ---- Local events
  const events = (itinerary.events || []).slice(0, MAX_EVENTS);
  if (events.length) {
    doc.addPage();
    heading("Local Events");
    muted(
      itinerary._events_source === "ticketmaster"
        ? "Happening during your trip, from Ticketmaster listings. Check details before you go."
        : "Suggested by AI when the trip was made. Dates and details may be wrong; check before you go."
    );
    doc.moveDown(0.8);
    events.forEach((e, i) =>
      numbered(i + 1, e.title, [
        [dots(e.date, e.time), "muted"],
        [[e.location, e.address].filter(Boolean).join(", "), "muted"],
        [dots(e.category, e.price), "muted"],
        [e.description],
      ])
    );
  }

  // ---- Food spots, per city
  const foodCities = Object.entries(foodSpots).filter(([, list]) => list?.length);
  foodCities.forEach(([city, list], ci) => {
    if (ci === 0) {
      doc.addPage();
      heading("Food Spots");
      muted("Top places to eat, picked for your trip");
      doc.moveDown(0.8);
    } else {
      ensureSpace(80);
      doc.moveDown(0.6);
    }
    label(place(city));
    doc.moveDown(0.4);
    const homebase = homebases[city];
    list.slice(0, MAX_FOOD_SPOTS).forEach((s, i) => {
      const distance =
        homebase?.coords && s.coords
          ? `${formatDistance(homebase.coords, s.coords, miles)} from ${homebase.type === "hotel" ? "hotel" : "homebase"}`
          : "";
      numbered(i + 1, s.name, [
        [dots(s.cuisine, s.price, s.neighborhood, distance), "muted"],
        [s.address, "muted"],
        [s.description],
      ]);
    });
  });

  // ---- Footer on every page
  const range = doc.bufferedPageRange();
  for (let p = range.start; p < range.start + range.count; p++) {
    doc.switchToPage(p);
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0; // let the footer sit in the margin without adding a page
    const y = doc.page.height - 36;
    doc.moveTo(left, y - 10).lineTo(left + width, y - 10).lineWidth(1).stroke(COLORS.rule);
    logo(left, y - 3, 15);
    doc.font("regular").fontSize(8.5).fillColor(COLORS.muted)
      .text(clean(`${name} trip`), left + 64, y, { width: width - 140, lineBreak: false })
      .text(`Page ${p + 1} of ${range.count}`, left, y, { width, align: "right" });
    doc.page.margins.bottom = bottom;
  }

  // The caller pipes the document somewhere, then calls doc.end()
  return doc;
}
