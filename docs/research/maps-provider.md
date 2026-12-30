# Map provider: should we leave Leaflet? (issue #125)

Prices and terms checked on 2026-12-30 (sources at the bottom). This is research only. No app code changed.

## Recommendation

**Before v1 (Jan 29): keep Leaflet, and change only where the map tiles come from.**

- Today the map pulls its images from the public OpenStreetMap tile server. Its policy offers no guarantee and lets it block apps without notice, so we need to move off it before launch whatever else we decide.
- Switch the one `TileLayer` in `src/components/DayMap.jsx` to **Stadia Maps** raster tiles (for example the "Alidade Smooth" or "OSM Bright" style, with `@2x` tiles so they look sharp on phones). Use the **Starter plan at $20/month**, because the free plan doesn't allow commercial use. Stadia checks our domain, so no key goes in the browser code. This is about half a day of work.
- Zero-cost fallback for the beta: Geoapify raster tiles on our current free plan, which allows commercial use. That needs a second Geoapify key in the browser, limited to our domain, because today's key is server-only. Tiles would also draw on the same 3,000 credits a day as our geocoding and food searches. It's fine for 10 people but costs more than Stadia at 1k users.
- **Keep Geoapify for places, geocoding, hotel lookups and PDF maps.** Moving to Google Places would cost about $1.3k/month at 1k users. Google also lets us keep its coordinates for only 30 days, and we store stop coordinates in trips permanently.

**After v1: look at MapLibre GL with vector tiles** (from the same Stadia account), ideally together with the Capacitor work (#87). It gives smooth pinch-zoom, sharp text and styles we can design ourselves, and it can show English labels. It costs about the same as the raster plan (about $20–80/month up to 10k users). Look at Google Maps only if we decide we want Google's ratings, hours and photos in the place card. Even then, start with Google's Places UI Kit, which may be shown next to a non-Google map, before changing the whole map.

## What we have today (on `dev`)

| Piece | Where | Provider |
|---|---|---|
| Interactive map (trip map, day map and food map are one component, mounted once at a time) | `src/components/DayMap.jsx`, rendered from `src/pages/TripPage.jsx` | Leaflet 1.9.4 + react-leaflet 4.2.1. Raster tiles from `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` |
| Pins | `DayMap.jsx` | Leaflet `DivIcon` HTML pins: numbered stops, 🍴 food, 🏨 hotel, a tooltip on each, a tap opens `MarkerInfoModal`, `FoodPlaceModal` or `HotelInfoModal` |
| Routes between stops | none | We don't draw lines. "Walk here" in `src/utils/foodPlace.js` links out to Google Maps and Apple Maps |
| City and venue geocoding, address checks | `server/geoapify.js` (`geocodeCity`, `geocodePlace`, `checkAddress`, `locateHomebase`, `searchPlaces`), used by `server/verifyStops.js`, `server/intakeChat.js`, `server/events.js` and `server/index.js` | Geoapify Geocoding API `v1/geocode/search` |
| Food nearby, hotel website, food details (hours, phone, site) | `foodPlacesNearby`, `hotelWebsite`, `foodPlaceDetails` in `server/geoapify.js`; `server/nearbyFood.js`, `server/foodSpots.js` | Geoapify Places API `v2/places` (OSM data) |
| PDF day maps | `staticMapImage` in `server/geoapify.js`, used by `server/pdf.js` | Geoapify Static Maps, `osm-bright` style |
| Photos | `server/placePhotos.js` | Wikimedia Commons (Unsplash for cities) |

Limits today: Geoapify free plan, 3,000 credits a day and 5 requests a second (the code spaces requests 250 ms apart). The OSM tile server is free but has no guarantee and isn't meant for production traffic. Labels on OSM tiles are in the local language and script (Tokyo shows Japanese), not in English.

## Comparison

| | Leaflet + better raster tiles (Stadia / Geoapify) | MapLibre GL + vector tiles (Stadia / MapTiler / Protomaps) | Mapbox GL JS | Google Maps JS (+ Places) | Apple MapKit JS |
|---|---|---|---|---|---|
| Look on phones | Image tiles. Fine and familiar, but zooming is steppy and text blurs between zoom levels | Smooth zoom and rotation, sharp text, any style we like | Same as MapLibre, very polished styles | The map everyone knows. Smooth, rich places layer | Polished, looks like Apple Maps (also on Android) |
| Label language | Fixed by the style, usually local language | Can switch to English where OSM has it | Can switch language | Follows the user's language automatically | Follows the user's language |
| Pins and tooltips like today | Already done | HTML markers, easy port | HTML markers | Advanced Markers (HTML) | Annotations |
| Routes between stops | Needs a routing API (Geoapify, Stadia) | Same | Mapbox Directions | Routes API | MapKit directions |
| Place details, photos, hours, ratings | From Geoapify/OSM (patchy hours, no ratings or reviews) | Same | Mapbox search (no reviews) | Best data: ratings, reviews, hours, photos | Apple POI data (search and details, no reviews) |
| Terms that bite | OSM attribution on the map | OSM + provider attribution | Mapbox logo and attribution; proprietary licence, needs a Mapbox token | Places data must not be shown on a non-Google map (Places UI Kit is the exception); keep Places lat/lng at most 30 days; Google attribution | Needs an Apple Developer membership ($99/yr) and a JWT from our server |
| Migration effort | ~0.5 day | ~1–2 days | ~1–2 days | Map ~2–3 days; also moving places ~1–2 weeks | ~2–3 days, less common React wrappers |
| Capacitor (#87) | Works in the webview | Works in the webview; also has native SDKs | Works; native SDKs billed by monthly users | Webview, or the native `@capacitor/google-maps` plugin (needs billing, limited options, no SVG pins on native) | Works in the webview. On iOS we could use native MapKit later |
| Lock-in | Low (swap a URL) | Low (open source, many tile hosts) | Medium | High once places move | Medium |

## Cost estimates

**Assumptions.** One monthly active user (MAU) opens a trip map about **30 times a month** while planning and travelling. Each map load fetches about **50 raster tiles** or about **15 vector tiles** (fitting to pins, panning, zooming). One user creates about **1.5 trips a month**. Each trip makes about **50 place lookups** (stop checks, food nearby, hotels), so about **75 lookups per user a month**. PDFs are rare and left out. These are rough guesses. Check them against real beta usage.

| Users a month | 10 (beta) | 100 | 1,000 | 10,000 |
|---|---|---|---|---|
| Map loads | 300 | 3k | 30k | 300k |
| **Leaflet + Stadia raster** (Starter $20: 1M tiles, then $0.03 per 1k; Standard $80: 7.5M, then $0.02 per 1k) | $20 | $20 | ~$35 | ~$230 |
| **Leaflet + Geoapify raster** (0.25 credit a tile, shared with our place lookups) | $0 | $0 | $109 (API 25 plan) | $609 (API 250 plan) |
| **MapLibre + Stadia vector** | $20 | $20 | $20 | $80 |
| **MapLibre + MapTiler** (Flex $30: 25k sessions, then $2.50 per 1k; Free is non-commercial) | $30 | $30 | ~$43 | ~$720 |
| **Mapbox GL JS** (50k loads free, then $5 per 1k) | $0 | $0 | $0 | ≤ $1,250 (less with volume tiers) |
| **Google Maps JS** (10k loads free, then $7 per 1k up to 100k) | $0 | $0 | ~$140 | ~$1.7–2.0k |
| **+ Google Places replacing Geoapify** (Nearby and Text Search Pro $32 per 1k after 5k free each) | ~$0 | ~$0 | ~$1.3k | ~$15k (before volume discounts) |
| **Apple MapKit JS** (250k map views and 25k service calls a day free) | $8 ($99/yr) | $8 | $8 | $8 |
| **Geoapify place lookups (today's setup)** | $0 | $0 | $0 to $59 (75k a month averages 2.5k a day, right at the 3k daily cap, so busy days go over) | $109 (API 25) |

What the numbers say: tiles from a tile host cost very little at our scale. A Google map costs real money from about 1k users, and Google Places is the expensive part. MapKit JS is very cheap if we're paying for the Apple Developer Program for the iOS app anyway.

## Migration effort in this codebase

- **Tile swap (recommended now):** `src/components/DayMap.jsx` changes the `TileLayer` URL, adds `{r}` for retina tiles and updates the attribution. Register the production domain (and later the Capacitor origin) with Stadia. If we use Geoapify tiles, we also add a browser key such as `VITE_GEOAPIFY_TILE_KEY`. Nothing else changes.
- **MapLibre later:** rewrite `DayMap.jsx` (about 190 lines) with `react-map-gl/maplibre` or plain `maplibre-gl`. Pins become HTML markers, `FitBounds` becomes `fitBounds`, and tooltips become popups or a small label. Remove the Leaflet CSS link from `index.html`, `leaflet` and `react-leaflet` from `package.json`, and `include: ["leaflet"]` from `vite.config.js`. Check the z-index notes in `src/components/Modal.jsx` and `src/pages/TripPage.jsx`. `src/pages/__tests__/TripView.test.jsx` already mocks `DayMap`, so its tests don't change. The three modals stay as they are.
- **Google map:** the same files, using `@vis.gl/react-google-maps`, plus a browser API key restricted by origin. Capacitor origins (`capacitor://localhost`, `https://localhost`) need their own key setup.
- **Google Places (not recommended):** `server/geoapify.js` and every caller (`verifyStops.js`, `nearbyFood.js`, `foodSpots.js`, `intakeChat.js`, `events.js`, `index.js`, `pdf.js`), `src/components/trip/FoodPlaceModal.jsx` and `src/utils/foodPlace.js`. We'd also need a job to refresh or delete stored Places coordinates every 30 days, and a Google map everywhere Places data appears, including the PDF.

## Risks

- **OSM public tiles at launch:** we could be blocked without notice. Fix before v1.
- **Free plans that don't allow commercial use:** Stadia Free, MapTiler Free and Protomaps' hosted API all bar it. We'd need a paid plan or self-hosted Protomaps files.
- **Geoapify's daily cap:** at around 1k users, busy days will go over 3,000 credits. Watch usage during the beta, and plan for API 10 ($59) or tile caching.
- **Google cost and terms:** billing grows with usage. Places data can't sit on our Leaflet map, and Places coordinates can't be kept past 30 days.
- **Label language:** raster OSM styles show local scripts, which can confuse travellers. Vector tiles, Google or Apple fix this.
- **Pricing changes:** all of these prices change. Recheck the pricing pages before committing to a plan.

## Decisions for the owner and the designer

1. Is $20/month for Stadia before v1 OK, or do we use free Geoapify tiles for the beta?
2. Which tile style should we use? The designer should pick from Stadia's styles (and match the PDF's `osm-bright` look, or change both).
3. After v1, do we want Google-quality place info (ratings, reviews, photos)? If not, MapLibre is the next step. If yes, look at the Places UI Kit first.

## Sources (checked 2026-12-30)

- OSM tile usage policy: https://operations.osmfoundation.org/policies/tiles/
- Google Maps Platform pricing: https://developers.google.com/maps/billing-and-pricing/pricing
- Google Maps Platform service-specific terms (Places on non-Google maps, 30-day lat/lng caching, Places UI Kit): https://cloud.google.com/maps-platform/terms/maps-service-terms
- Mapbox pricing: https://www.mapbox.com/pricing
- MapTiler Cloud pricing: https://www.maptiler.com/cloud/pricing/ and terms: https://www.maptiler.com/terms/cloud/
- Stadia Maps pricing: https://stadiamaps.com/pricing/ and authentication: https://docs.stadiamaps.com/authentication/
- Geoapify pricing: https://www.geoapify.com/pricing/ and credit details: https://www.geoapify.com/pricing-details/
- Protomaps: https://protomaps.com/
- Apple MapKit JS: https://developer.apple.com/maps/web/
- Capacitor Google Maps plugin: https://capacitorjs.com/docs/apis/google-maps
