# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.10.0] - 2026-12-01

### Added
- **Share everything** — every level of content is shareable: the whole city, any section, or any single place. Native Web Share API on mobile (full share sheet), one-tap clipboard copy elsewhere (with `execCommand` fallback). Buttons: `↗ Share city` (header + mobile bar), `↗ Share section` (each section header), `↗` on every card (hover-reveal on desktop, always visible on touch).
- **Deep links to any card** — cards and sections get stable anchors (`city.html?city=…#c-music-5`, `#sec-locations`). Opening one scrolls to the target and flashes the card; shared links land exactly on that place.
- **Dark mode** — full light/dark theme with a header toggle (☀️/🌙), defaults to system preference, choice persisted in `localStorage`, `theme-color` meta follows the theme.
- **Mobile action bar** — sticky glass Share + Notify bar at the bottom of the city page (safe-area aware), so sharing is one thumb-reach away.
- **Open Graph tags** — `og:title/description/url/image` on all pages (per-city title/count on the city page), plus a brand `og.svg` preview image and `twitter:card`.
- **Modern UI kit** — animated aurora backdrop, sticky glass header, gradient brand accents, Inter + Space Grotesk type, hover-lift cards, sheen buttons, status pills with live dots, row-hover on the admin log, scroll-reveal sections (all honoring `prefers-reduced-motion`).

### Changed
- **`styles.css` fully redesigned** (v2 design system, light + dark tokens); `index.html` and `city.html` restructured around it (hero badge/gradient headline, section share headers, per-card share); `admin.html` picks up the new system plus the theme toggle.
- New shared behavior file `assets/js/app.js` (theme, share engine, reveal, header state) — pages register one share handler via `HMUI.setShareHandler`.

### Notes
- No logic changes to the finding pipeline — `hm123.js` / `osm.js` / `foursquare-client.js` untouched; sharing builds URLs from the existing query string + anchors.
- Static files only (GitHub Pages) — takes effect on refresh.

## [1.9.6] - 2026-12-01

### Added
- **Rank on each card** — every result card now shows its 1-based rank within its section (badge next to the title; the #1 pick is gold). Ranking follows the order the search returns results in.

### Notes
- Sections show **up to 10 cards** — as many as the search actually returns. A section that returns only 4 shows 4; a section with no results is skipped entirely (no empty grid).

## [1.9.5] - 2026-12-01

### Changed
- **Top 10 shown per section** (was 4–6) — every section cap in `osm.js` is now 10, on both the Foursquare and OpenStreetMap paths.
- **🎶 section now covers attractions too** — Silver Dollar City (Foursquare category: **Attraction**) never ranked under the old single query "Music venues, concert halls, live music stages, and family attractions" (it returned *only* music venues). `osm.js` `fq` can now be an **array of asks** whose results are merged and deduped by place id/name; the music section asks `["Music venues and concert halls", "Theme parks and family attractions"]`.

### Notes
- Verified against the live relay for Branson, MO: merged 🎶 section = Pierce Arrow Theatre, Legends In Concert, Clay Cooper's Country Music Express, Celebrity Theatre, then **Silver Dollar City** (#5), Fire in The Hole, Outlaw Run, Thunderation, The Flooded Mine, Fireman's Landing — 10 shown.
- Stub harness green (music's two asks dedupe correctly; relay-down / relay-404 still fall back to OSM; sample data still covers every agent).
- No relay changes — static files only.

## [1.9.4] - 2026-12-01

### Added
- **🎶 Music venue & attractions section** — sixth section on the city page: live music stages, concert halls, and family attractions (zoos, theme parks, aquariums, water parks). Wired into every data path: `osm.js` (new Foursquare ask "Music venues, concert halls, live music stages, and family attractions" + Overpass filters `amenity~music_venue|nightclub`, `tourism~attraction|zoo|theme_park|aquarium`, `leisure=water_park`, plus chip labels), `city.html` (section title/intro + the "N places found" count), and `hm123.js` (new **Music Scout** agent + sample music entries, required because the meeting reads `findings[agent.id]` unguarded).

### Fixed
- **"undefined" text in the social-link rows** — `foursquare-client.js` emitted social links as `{ name, url }`, but the renderer (`renderContact` in `city.html`) and the site's sample-data contract expect **`{ label, url }`**, so every Foursquare card printed the literal word "undefined" where Facebook / Instagram / X should have been. `socials()` now emits `label`.

### Notes
- No relay changes — `/fsq` is unchanged; this ships as static files only (GitHub Pages), so it takes effect on page refresh.
- Verified: stub harness green (Foursquare path now makes **6 asks** including the music ask; social entries carry `label`; relay-down / relay-404 still fall back to OSM; sample data returns a `music` key sized ≥ 3 for the Music Scout). Live relay answers the new query with real Branson music venues (e.g. Presleys' Country Jubilee — "Rated #7 for live music in Branson").

## [1.9.3] - 2026-12-01

### Fixed
- **Foursquare listings still not loading — the deployed relay was a stale custom server.** The Vercel relay project is deployed as a **legacy custom server** (`relay/server.js`, Vercel log line "Legacy server listening…") that serves **every** route, and the live app was still running **~2026-11-24-era code** (its health JSON `service: "myhometown123-email-relay"` matches the early `server.js`, before `/cities`). Its catch-all "any GET → 200 health JSON" branch answered the site's new `/fsq` calls with `{"ok":true,"service":"myhometown123-email-relay","configured":true}` — HTTP 200, but **no `results`** — so the page saw zero Foursquare listings and fell back to OpenStreetMap. The [1.9.2] `relay/api/fsq.js` function was never in the request path at all.
- **`/fsq` now lives in the custom server itself** (`relay/server.js`), sharing one proxy implementation with the function: new **`relay/lib/fsq.js`** (Bearer token + `X-Places-Api-Version: 2025-06-17`, pass-through upstream status/JSON, CORS headers). `relay/api/fsq.js` is now a thin wrapper around the same lib, so the function and the server can't drift.
- **Fake 200s on unknown routes** — the server's `GET → health JSON` branch caught *every* GET path (that is exactly what masked the missing `/fsq` route). It now answers **`GET /` only**; anything else gets a 405.

### Notes
- The live deployment predates a week of commits, so **a fresh Vercel deploy of current `main` is required** for this fix to take effect (it would also bring `/cities`-era code live). After the deploy, `GET https://myhometown123githubio.vercel.app/fsq?query=…&location=…` returns real Foursquare `results` JSON.
- Verified locally against the real API: `GET /fsq` (Branson, MO) → 200 with real restaurants (Tequilas 2, Thai Thai, Panera Bread, Denny's, …) and real monuments (Branson Cross, …); missing params → 400; unknown GET path → 405 (no more fake 200).

## [1.9.2] - 2026-12-01

### Fixed
- **Foursquare still failing in the browser — CORS preflight** — the Ask API requires the `X-Places-Api-Version` header even on the CORS preflight (OPTIONS), but a browser never sends custom headers on a preflight, so **every direct call from the site was blocked** ("Response to preflight request doesn't pass access control check" / preflight 400 "Please provide a valid version"). The earlier "CORS verified" note was wrong — that curl check had manually attached the version header to the OPTIONS request, which a browser never does. The site now calls the **Vercel relay** instead: new `relay/api/fsq.js` (`GET {relay}/fsq?query=…&location=…`) adds the Bearer token + version header server-side (server-to-server has no CORS) and answers with `Access-Control-Allow-Origin: *`. The browser makes one plain GET with no custom headers → no preflight at all.
- **Dead Overpass mirror** — `overpass.osm.jp` no longer exists (DNS: "Non-existent domain"), producing `ERR_NAME_NOT_RESOLVED` in visitor console logs. Removed from the mirror chain in `osm.js`.

### Changed
- **Token moves to the relay** — it now lives in `relay/api/fsq.js` (env var `FSQ_TOKEN` on Vercel, with the existing public token as fallback). The browser no longer carries or fetches a token (`foursquare.txt` is no longer read by the page). Fallback chain: relay → OpenStreetMap → labeled SAMPLE.
- Notes
  - Vercel redeploys the relay on push (same repo, `relay/` project). Until that deploy finishes, city pages automatically serve OpenStreetMap data — no blank state.
  - Verified: relay function smoke-tested (OPTIONS 204, upstream URL/Bearer/version header, pass-through status, `Access-Control-Allow-Origin: *`), and the stub harness (relay path, relay-down → OSM, relay-404 → OSM) all green.

## [1.9.1] - 2026-11-30

### Fixed
- **Foursquare integration was hitting a retired endpoint** — 1.9.0 called `api.foursquare.com/v20211005/places/search`, which returns **404 "Endpoint not found"**, so every page was silently falling back to OpenStreetMap. Rewrote `assets/js/foursquare-client.js` against the current **Ask** API (natural-language place search, per the live Foursquare docs): `GET https://places-api.foursquare.com/places/ask` with `Authorization: Bearer <token>` and the required `X-Places-Api-Version: 2025-06-17` header, one plain-English query per section (e.g. "Restaurants, cafés, bars, and stores nearby", "Monuments, memorials, historic buildings, and landmarks") with `location=City, State`.
- **Wrong rate-limit note** — the [1.9.0] notes said 100 requests/day; the API actually reports `X-RateLimit-Limit: 180000` with a burst of ~9/sec. At 5 asks per city load that's nowhere near a real limit for the site.
- Token handling now resolves from the `TOKEN` constant in `foursquare-client.js` first, then the committed `foursquare.txt` at the site root as a fallback (either can hold the key; the constant wins if set).
- Verified live with the real token: HTTP 200 with real listings for **Kimberling City, MO** (Subway, Big Buoys, Crazy Craig's Shipwreck Bar, …) and **Branson, MO** (Inspiration Tower, Veterans Memorial Museum, Table Rock Dam, …); CORS preflight from `https://myhometown123.github.io` returns 200 allowing both required headers. Stub harness re-run green: Foursquare path, Foursquare-down → OSM fallback, no-token → OSM.

## [1.9.0] - 2026-11-30

### Added
- **Foursquare Places as the primary listing source** — the city page now tries **Foursquare** first (new `assets/js/foursquare-client.js`): five quick searches per page (one per section, same 5/10/15 km radii and caps as before), returning **real businesses with street address, phone, website, and Facebook/Instagram/X links** — exactly the data the OpenStreetMap tags often lack. The API key lives in `foursquare.txt` at the site root (read at runtime, committed on purpose so the deployed page has it; swapping keys = editing that one file).
- **Three-layer fallback** — Foursquare → OpenStreetMap (Nominatim + Overpass, unchanged) → clearly-labeled **SAMPLE** data. A missing key, rate-limit, or network failure on Foursquare is caught and drops straight to the OSM path, so no failure mode leaves the page empty.
- **Source-accurate attribution** — the city-page subtitle and footer now show where the listings actually came from (Foursquare, OpenStreetMap, or sample) instead of hardcoding OpenStreetMap.

### Notes
- Foursquare free tier = **100 requests/day** (~5 per city load ≈ 20 loads/day), shared by all visitors of the public page. When the quota is hit the page automatically serves the OpenStreetMap results instead — the listings stay real either way.
- Verified with a stubbed test harness: Foursquare path (token from `foursquare.txt`, all five sections, phone/website/social normalization), Foursquare-down → OSM fallback, and no-token → OSM.

## [1.8.2] - 2026-11-30

### Fixed
- **Overpass requests still failing on the city page** (follow-up to 1.8.1). Live testing showed the public mirrors today were taking **13–20 s** just to compute the query (several were outright down: 406/502/timeout), so the old behavior was still discarding or never reaching a usable response:
  - **Lighter query** — the single combined query now keeps each section's own radius (food & shops 5 km, institutions & out-and-about 10 km, historic & stays 15 km) instead of widening everything to 15 km. Less scanning on the server = faster, less likely to 504.
  - **Longer request timeout** — 30 s → **60 s**. A busy mirror can spend 13–20 s computing a modest query; the old limit cut off responses that were seconds from arriving.
  - **Smarter mirror fallback** — a dead/5xx mirror is no longer re-polled 3 times with backoff (that wasted ~1.5 min per dead mirror). Now each mirror gets one shot; **only a 429** (mirror alive but rate-limiting) earns one short backoff + retry before moving on. Added a fifth mirror (`overpass.osm.jp`) to the chain.
  - Verified with a simulated failure cascade: `overpass-api.de` dead → `kumi` 429→504 → `private.coffee` 200 → data rendered, ~2.5 s total.

## [1.8.1] - 2026-11-30

### Fixed
- **Overpass timeouts / 504s on the city page** — the five **parallel** Overpass queries (one per section) each retried up to 3 times across 4 public mirrors, so a single page load could fire ~60 requests at the already-overloaded mirrors and every section 429/504'd out (page fell back to SAMPLE data). `osm.js` now sends **one** Overpass query per page — the union of all section filters over the widest radius — and classifies the results into the five sections client-side (each section's cap still prevents dense categories like shops from crowding out rare ones). A failure now means the whole findings panel falls back to the labeled sample data.
- **Hung mirror stalls** — `fetch()` has no timeout of its own, so a dead mirror (e.g. `overpass-api.de` dropping the connection) blocked a section for the browser's full ~90s TCP timeout before falling over. Requests now abort after **30 s** and are treated as transient so the next mirror is tried immediately.
- **Mirror stampede** — every client started on `overpass-api.de` (the most overloaded mirror). The mirror chain now starts at a **random** mirror, spreading load across the four public endpoints.

## [1.8.0] - 2026-11-30

### Added
- **Real city listings from OpenStreetMap** — the city page now shows **genuine** places for a city, pulled in the browser from the free, keyless **OpenStreetMap** APIs (Nominatim geocode + Overpass POI query) in a new module `assets/js/osm.js`. The five sections are now real, populated **only from mapped places**: **Eat, drink & shop**, **Local institutions** (chamber of commerce, city hall, library, post office, police), **Out & about** (theatres, cinemas, museums, parks, attractions), **Historic places** (monuments, memorials, historic buildings), and **Stay & outdoors** (hotels, campsites, viewpoints, nature reserves). Each listing shows the real name and — where OpenStreetMap has them — the street address, phone, website, and a Google Maps link. Nothing is invented.
- **Resilient Overpass client** — the query runs against a chain of public mirrors with retry/backoff on 429/5xx, so one rate-limited mirror doesn't take the whole feature down.
- **OpenStreetMap attribution** — shown in the city-page footer and result notes (ODbL license requirement).

### Changed
- **City page** (`city.html`) — findings now load asynchronously from OpenStreetMap behind a short "finding real listings…" state instead of being generated locally in the page. Section titles/intros were updated to match real content (they no longer imply a live events calendar or a fabricated founding story).
- **Offline / unreachable fallback** — if OpenStreetMap can't be reached (offline, or every mirror is rate-limited), the page falls back to the previous locally-generated sample data but **clearly labels it "SAMPLE"** in the subtitle and result notes so it is never mistaken for real listings.

### Notes
- No API key, no backend: everything runs client-side against free public endpoints, so it stays compatible with GitHub Pages.
- Each section keeps its own search radius (5 km for food & shopping · 10 km for institutions & out-and-about · 15 km for historic places & stays) and cap, so a high-density category (shops, parks) can't crowd out a rare-but-valuable one (museums, historic places, institutions). _Originally shipped as five parallel queries; [1.8.1] replaced that with a single combined query (mirrors were 504-ing under the load)._

## [1.7.1] - 2026-11-25

### Fixed
- **"Cities" not saving to Firebase** — the browser write used `firebase.firestore.FieldValue.arrayUnion(...)` / `arrayRemove(...)`, but that reference isn't exposed the way the modular SDK has it in the Firebase **compat (UMD)** SDK, so `saveCity` threw and the error was **silently swallowed** by the engine's offline `catch`. The site showed "Added to Cities" but nothing reached Firestore (the console stayed empty while reads worked). `saveCity`/`removeCity` in `assets/js/firebase-client.js` now use a plain read-modify-write `DocumentReference.set()` — the exact operation verified working against the live project over the Firestore REST API — and `assets/js/hm123.js` now logs write failures to the console instead of hiding them.

## [1.7.0] - 2026-11-25

### Added
- **Firebase Cloud Firestore as the cross-device "Cities" store** — the saved-cities list now reads/writes **Cloud Firestore directly from the browser** (`assets/js/firebase-client.js`), so a city saved on one PC/device shows up on every other **with no server deploy required**. The Firebase web config (not a secret) is pasted into `assets/js/firebase-client.js`.

### Changed
- **Cities persistence backend** (`assets/js/hm123.js`) — `loadCities`/`saveCity`/`removeCity` now use the Firebase client (`window.HM123DB`) when present, falling back to the browser's `localStorage` when Firebase isn't configured or is offline. The relay's `/cities` (Postgres) path is retired.
- **`index.html` / `city.html` / `admin.html`** — load the two Firebase `*-compat` SDK scripts and `firebase-client.js` before `hm123.js`.
- **Email on new city is unchanged** — still delivered via the Vercel relay's `/email` endpoint (which works), independent of where cities are stored.

### Notes
- Setup: create a Firebase project, enable **Cloud Firestore** (production mode), add a **Web app**, paste its `firebaseConfig` into `assets/js/firebase-client.js`, and set the Firestore rule to allow read/write on `/cities`. **No Vercel deploy is needed for this feature.**
- Until the config is pasted, the site automatically uses per-browser `localStorage` and keeps working (a warning is logged to the console).
- Firestore rules `allow read, write` on `/cities` are open by design (the list is a public, low-value list of city names). Lock it down with Firebase Auth later if you want stricter write control.

## [1.6.0] - 2026-11-25

### Added
- **Cross-device saved-cities list** — the "Cities" list now lives in a small **Postgres** database (Vercel Postgres / Neon) behind the relay, so a city you save on one PC/device shows up on every other. New relay endpoints: `GET/POST/DELETE /cities` (JSON), shared DB layer in `relay/lib/db.js` + `relay/lib/cities.js`, and the Vercel function `relay/api/cities.js`.
- **Offline fallback** — when the relay is unreachable, the site still works, using the browser's `localStorage` as a local cache; it syncs back to the database automatically once the relay is reachable.

### Changed
- **Site cities persistence** (`assets/js/hm123.js`) — `getCities()` now returns the shared (DB-backed) list, a new `loadCities()` fetches it on page load, and `saveCity`/`removeCity` persist through the relay's `/cities` (the DB decides whether a city is "new" for the add-email). `localStorage` is now a cache + offline fallback, not the source of truth.

### Notes
- Requires enabling **Vercel Postgres** on the relay project (this sets `DATABASE_URL`) and a re-deploy — see `relay/README.md` §2b. Until it's enabled, the site gracefully falls back to per-device `localStorage` and keeps working.

## [1.5.0] - 2026-11-25

### Added
- **Contact info on Vacation spots** — each spot now shows address + a Google **Map** link, phone, website, and social links (matching Locations and Events).

### Removed
- **"Example city" nav link** from the site navigation (homepage, city, and admin pages).

## [1.4.0] - 2026-11-25

### Fixed
- **Site crash on every page** — `Uncaught TypeError: HM123.renderCitiesNav is not a function` at load. `renderCitiesNav()` was defined inside the engine but never added to the `HM123` export object, so the auto-wire that renders the **Cities ▾** nav threw and the dropdown never appeared (and broke the page). It's now exported.

### Changed
- **Site wired to the live relay** — `RELAY_URL` in `assets/js/hm123.js` is now set to the deployed Vercel relay `https://myhometown123githubio.vercel.app`. Saving a brand-new city sends a real Gmail "city added" email via `POST …/email` (verified live: `200 {"ok":true,"city":…}`, `configured:true`). The **📧 Notify ckonkol** button remains the always-working, no-backend fallback.

## [1.3.0] - 2026-11-24

### Added
- **Gmail SMTP relay** (`relay/`) — a Vercel serverless function (nodemailer) that the site calls when a city is added. It sends a real Gmail email and keeps the Gmail **App Password in a Vercel env var**, never in the public site. (Also runnable as a plain Node server for local testing.)
  - `POST /email` `{ city, zip?, link? }` → sends the notification; CORS enabled. Shared send logic in `relay/lib/send.js`.

### Changed
- **Automatic "city added" email** now goes through the relay (real Gmail SMTP on Vercel) instead of FormSubmit.co. The site's JS POSTs to `RELAY_URL + /email`; a browser can't open a raw SMTP socket, so the relay does the sending.
- Set `RELAY_URL` in `assets/js/hm123.js` to your Vercel function base URL (e.g. `https://<project>.vercel.app`) to enable it (leave `''` to use only the **📧 Notify ckonkol** button, which still works with no backend).

### Notes
- The relay is a separate Vercel deployment (not served by GitHub Pages). Create a Gmail **App Password** (requires 2-Step Verification) and set `SMTP_USER` / `SMTP_PASSWORD` in Vercel — see `relay/README.md`.
- The **📧 Notify ckonkol** button (from 1.2.0) remains as the always-working, no-backend fallback.

## [1.2.0] - 2026-11-24

### Added
- **"📧 Notify ckonkol" button** — an always-working email path that opens the visitor's own mail app pre-filled (subject + city + page link) to `ckonkol@gmail.com`. No third party, no activation needed.
  - Shown in the **city page header** on every city.
  - Shown as a per-city **Notify** link in the **Admin → Cities** panel.

### Notes
- This is the reliable fallback for the "email when a city is added" feature: it works even while the [FormSubmit.co](https://formsubmit.co) **AJAX form** activation is pending.
- To enable the automatic (in-browser, no mail client) email, click the **latest "Activate Form"** link in the email FormSubmit sent to `ckonkol@gmail.com` (the AJAX endpoint `formsubmit.co/ajax/ckonkol@gmail.com` is separate from the one-time "Email Link" and needs its own activation).

## [1.1.0] - 2026-11-24

### Added
- **Cities sub-menu** in the site nav — every visited/saved city is stored (browser-local) and listed as a `city.html?city=…&zip=…` link under a **Cities ▾** dropdown on all pages.
- **Rich contact info on Locations** — each spot now shows address (with a Google **Map** link), phone (`tel:`), website, and social links (Facebook / Instagram / X) where available.
- **Rich contact info on Events** — each event now shows venue/address + Map link, phone, website, and social links.
- **Cities panel on Admin** — add a city + ZIP, and see per-city **"Today's find"** (`city.html?city=…&zip=…`) and **"Meeting"** (`…&meeting=yes`) links.
- **Email on city add** — adding a brand-new city triggers a notification email to `ckonkol@gmail.com` (one-time delivery via FormSubmit; see notes).

### Changed
- **City page default view** now shows only **Today's find** (the results) — the "8:00 AM meeting" board is hidden.
- **Meeting view** (the convening board) is now reached via **`?meeting=yes`** (linked from the Admin "Meeting" button) rather than shown on every city load.
- Nav "Example city" link now opens the plain findings page; the meeting is a deliberate action from Admin.

### Notes
- The "city added" email uses [FormSubmit.co](https://formsubmit.co) AJAX. It delivers to `ckonkol@gmail.com` only after clicking the one-time activation link FormSubmit sends to that address. Until activated, the site logs that the email wasn't delivered.
- All contact details (addresses, phones, websites, socials) are **illustrative demo data** generated locally — not real businesses.

## [1.0.0] - 2026-11-24

### Added
- **Homepage** (`index.html`) — ZIP code lookup that resolves the city (built-in dataset with zippopotam.us fallback) and opens the city page, plus demo city links.
- **City page** (`city.html?city=…`) — displays the city and the daily 8:00 AM agent meeting: a Master Agent convenes five sub-agents (Locations Scout, Contacts Finder, Events Watcher, History Researcher, Vacation Planner) with live status, then renders findings in five sections (locations, contacts, events, history, vacation spots).
- **`?meeting=yes`** parameter auto-convenes the meeting and generates findings on load.
- **Admin page** (`admin.html`) — enable/pause agents (disabled agents are skipped at meetings), convene a test meeting, view/export/clear the meeting log (last 50, browser-local), and configure meeting time and contact email (default `ckonkol@gmail.com`).
- **Shared engine** (`assets/js/hm123.js`) — deterministic seeded findings per city (stable across visits), agent state and meeting log persisted in `localStorage`.
- **Styles** (`assets/css/styles.css`) — shared responsive layout for all pages.
- **Changelog.md** — created with this entry.
