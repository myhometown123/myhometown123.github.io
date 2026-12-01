'use strict';

/* Real city listings from OpenStreetMap — no API key, no backend.
   Geocodes the city (Nominatim), then queries nearby real places (Overpass),
   one light query per section. Runs entirely in the browser, so it works on
   the static site.

   Returns the same section shape the site already renders:
     { locations, contacts, events, history, vacation, meta }
   so city.html can show real data without touching its renderers.

   Design notes
   - ONE Overpass query for the whole page (union of all section filters,
     widest radius), not five in parallel. Firing five at once at the
     rate-limited public mirrors was the main cause of 504/timeout failures;
     a single modest query is far likelier to get through. Elements are
     sorted into sections client-side, and each section's cap still prevents
     dense categories (lots of shops) from crowding out rare-but-valuable
     ones (historic places, museums, institutions).
   - The mirrors are tried in order with backoff; if all of them fail,
     findings() rejects and the page falls back to the labeled sample data.
   - Only real, named places are shown — nothing is invented here.

   Data is © OpenStreetMap contributors (ODbL); `meta.attribution` must be
   displayed, and we link to the source. */
(function () {
  if (typeof window === 'undefined') return;

  const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
  const OVERPASS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  ];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const ATTRIBUTION = '© OpenStreetMap contributors';

  const title = (s) => (s ? String(s).replace(/[_-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '');

  async function geocode(city, state) {
    const q = (city || '') + (state ? ', ' + state : '') + ', United States';
    const url = NOMINATIM + '?' + new URLSearchParams({ q, format: 'jsonv2', limit: '1' }).toString();
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('geocode failed: HTTP ' + res.status);
    const arr = await res.json();
    if (!arr || !arr.length) throw new Error('city not found: ' + city);
    const row = arr[0];
    const lat = parseFloat(row.lat), lon = parseFloat(row.lon);
    if (!isFinite(lat) || !isFinite(lon)) throw new Error('bad geocode for ' + city);
    return { lat, lon, name: row.display_name };
  }

  // Six sections. `radius` is in meters (used as the single query radius);
  // `cap` is how many we ultimately show (we ask the server for a few extra
  // in case some lack a name); `match` classifies a fetched element into this
  // section. `fq` is one Ask query, or an array of queries whose results are
  // merged (deduped by place) — the Ask API skews hard toward whichever
  // category dominates a single sentence, so multi-category sections split.
  const SECTIONS = [
    {
      key: 'locations', cap: 10, radius: 5000,
      fq: 'Restaurants, cafés, bars, and stores nearby',
      filters: [
        'nwr["amenity"~"^(restaurant|cafe|bar|pub|fast_food)$"]',
        'nwr["shop"~"^(supermarket|bakery|butcher|greengrocer|convenience|boutique|florist|hardware|shoes|clothes|optician|jewelry|antique|furniture)$"]',
      ],
      match: (t) => /^(restaurant|cafe|bar|pub|fast_food)$/.test(t.amenity || '') ||
        /^(supermarket|bakery|butcher|greengrocer|convenience|boutique|florist|hardware|shoes|clothes|optician|jewelry|antique|furniture)$/.test(t.shop || ''),
    },
    {
      key: 'contacts', cap: 10, radius: 10000,
      fq: 'Chamber of commerce, city hall, library, post office, and police',
      filters: [
        'nwr["office"~"^(chamber|city_hall|municipality|government)$"]',
        'nwr["amenity"~"^(townhall|library|post_office|police)$"]',
      ],
      match: (t) => /^(chamber|city_hall|municipality|government)$/.test(t.office || '') ||
        /^(townhall|library|post_office|police)$/.test(t.amenity || ''),
    },
    {
      key: 'events', cap: 10, radius: 10000,
      fq: 'Theatres, cinemas, museums, parks, and attractions',
      filters: [
        'nwr["amenity"~"^(theatre|cinema|gallery)$"]',
        'nwr["tourism"~"^(attraction|museum)$"]',
        'nwr["leisure"="park"]',
      ],
      match: (t) => /^(theatre|cinema|gallery)$/.test(t.amenity || '') ||
        /^(attraction|museum)$/.test(t.tourism || '') ||
        t.leisure === 'park',
    },
    {
      key: 'music', cap: 10, radius: 15000,
      // TWO asks, merged and deduped. A single sentence can't mix both
      // intents: "…and family attractions" returned only music venues (no
      // Silver Dollar City) and "Attractions, theme parks, and music venues"
      // only small attractions — verified against Branson, MO (2026-12-01).
      fq: ['Music venues and concert halls', 'Theme parks and family attractions'],
      filters: [
        'nwr["amenity"~"^(music_venue|nightclub)$"]',
        'nwr["tourism"~"^(attraction|zoo|theme_park|aquarium)$"]',
        'nwr["leisure"="water_park"]',
      ],
      match: (t) => /^(music_venue|nightclub)$/.test(t.amenity || '') ||
        /^(attraction|zoo|theme_park|aquarium)$/.test(t.tourism || '') ||
        t.leisure === 'water_park',
    },
    {
      key: 'history', cap: 10, radius: 15000,
      fq: 'Monuments, memorials, historic buildings, and landmarks',
      filters: ['nwr["historic"]'],
      match: (t) => Boolean(t.historic),
    },
    {
      key: 'vacation', cap: 10, radius: 15000,
      fq: 'Hotels, guest houses, campgrounds, and viewpoints',
      filters: [
        'nwr["tourism"~"^(hotel|guest_house|camp_site|caravan_site|viewpoint)$"]',
        'nwr["leisure"="nature_reserve"]',
      ],
      match: (t) => /^(hotel|guest_house|camp_site|caravan_site|viewpoint)$/.test(t.tourism || '') ||
        t.leisure === 'nature_reserve',
    },
  ];

  // ONE query for the whole page: the union of all section filters, each kept
  // at its own (smaller) radius. A single query is far likelier to get through
  // the overloaded public mirrors than five parallel ones, and per-section
  // radii keep it light — scanning 15 km around 10 filters is the part that
  // pushes mirrors into 504s; food/shops only need 5 km, so let them stay 5 km.
  function allQuery(lat, lon) {
    const budget = SECTIONS.reduce((n, s) => n + s.cap + 4, 0);
    const lines = [];
    for (const s of SECTIONS) {
      const b = '(around:' + s.radius + ',' + lat + ',' + lon + ')';
      for (const f of s.filters) lines.push('  ' + f + b + ';');
    }
    return ['[out:json][timeout:20];', '(', lines.join('\n'), ');', 'out center ' + budget + ';'].join('\n');
  }

  // fetch() has no timeout of its own — a hung mirror (e.g. overpass-api.de
  // dropping the connection) would stall the whole page until the browser's
  // TCP timeout (~90s). Abort after REQUEST_TIMEOUT_MS. Generous on purpose:
  // busy mirrors routinely take 13–20 s just to compute a modest query, so a
  // tight limit discards responses that were seconds from arriving.
  const REQUEST_TIMEOUT_MS = 60000;
  async function fetchWithTimeout(url, options) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
    try {
      return await fetch(url, Object.assign({}, options, { signal: ctrl.signal }));
    } catch (e) {
      // AbortError and network errors (TypeError: Failed to fetch) are both
      // transient — a dead/slow mirror, not a problem with the query.
      throw Object.assign(
        e && e.name === 'AbortError' ? new Error('Overpass request timed out') : e,
        { transient: true }
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async function overpass(query) {
    let lastErr;
    // Start from a random mirror so all clients don't pile onto the first one
    // (the most common way overpass-api.de gets overloaded in the first place).
    const start = Math.floor(Math.random() * OVERPASS.length);
    const mirrors = OVERPASS.slice(start).concat(OVERPASS.slice(0, start));
    for (const base of mirrors) {
      try {
        const res = await fetchWithTimeout(base, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'data=' + encodeURIComponent(query),
        });
        // 429 = the mirror is alive but rate-limiting — it may be seconds
        // from having capacity, so one short backoff + retry is worth it.
        if (res.status === 429) {
          await sleep(2500);
          const res2 = await fetchWithTimeout(base, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: 'data=' + encodeURIComponent(query),
          });
          if (res2.ok) {
            const j2 = await res2.json();
            if (j2 && Array.isArray(j2.elements)) return j2.elements;
          }
          throw new Error('Overpass HTTP ' + res2.status);
        }
        // 5xx / other non-ok: the mirror is overloaded or broken — don't burn
        // another minute polling it, go straight to the next mirror.
        if (!res.ok) throw new Error('Overpass HTTP ' + res.status);
        const j = await res.json();
        if (j && Array.isArray(j.elements)) return j.elements;
        throw new Error('Overpass: unexpected payload');
      } catch (e) {
        lastErr = e;
        // fall through to the next mirror
      }
    }
    throw lastErr || new Error('Overpass request failed');
  }

  function position(el) {
    if (typeof el.lat === 'number' && typeof el.lon === 'number') return { lat: el.lat, lon: el.lon };
    if (el.center && typeof el.center.lat === 'number' && typeof el.center.lon === 'number') return { lat: el.center.lat, lon: el.center.lon };
    return null;
  }

  function contact(el) {
    const t = el.tags || {};
    const p = position(el);
    const phone = (t.phone || t['contact:phone'] || '').trim();
    let website = (t.website || t['contact:website'] || t.url || '').trim();
    if (website && !/^[a-z][a-z0-9+.-]*:\/\//i.test(website)) website = 'https://' + website;
    const street = [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ');
    const postcode = t['addr:postcode'] || t.postcode || '';
    return {
      address: [street, postcode].filter(Boolean).join(', '),
      phone: phone,
      phoneHref: phone ? 'tel:' + phone.replace(/[^\d+]/g, '') : '',
      website: website,
      mapUrl: p ? ('https://www.google.com/maps/search/?api=1&query=' + p.lat + ',' + p.lon) : '',
      social: [],
    };
  }

  function detail(t, fallback) {
    if (t && t.opening_hours) return 'Hours: ' + t.opening_hours;
    if (t && t.description) return t.description;
    return fallback;
  }

  const CHIPS = {
    contacts: { chamber: 'Chamber of commerce', city_hall: 'City hall', municipality: 'City office', government: 'Government', townhall: 'City hall', library: 'Library', post_office: 'Post office', police: 'Police' },
    events: { theatre: 'Theatre', cinema: 'Cinema', gallery: 'Gallery', attraction: 'Attraction', museum: 'Museum', park: 'Park' },
    music: { music_venue: 'Music venue', nightclub: 'Live music', attraction: 'Attraction', zoo: 'Zoo', theme_park: 'Theme park', aquarium: 'Aquarium', water_park: 'Water park' },
    vacation: { hotel: 'Stay', guest_house: 'Stay', camp_site: 'Camping', caravan_site: 'Camping', viewpoint: 'Viewpoint', nature_reserve: 'Nature reserve' },
    locations: { restaurant: 'Restaurant', cafe: 'Café', bar: 'Bar', pub: 'Pub', fast_food: 'Fast food', supermarket: 'Groceries', bakery: 'Bakery', butcher: 'Butcher', greengrocer: 'Produce', convenience: 'Corner shop', boutique: 'Boutique', florist: 'Florist', hardware: 'Hardware', shoes: 'Shoes', clothes: 'Clothing', optician: 'Optician', jewelry: 'Jewelry', antique: 'Antiques', furniture: 'Furniture' },
  };
  function chipFor(section, t) {
    if (section === 'history') return 'Historic ' + title(t.historic || 'landmark');
    const raw = t.office || t.amenity || t.shop || t.leisure || t.tourism || '';
    return (CHIPS[section] && CHIPS[section][raw]) || (title(raw) || 'Local');
  }

  function toItem(el, section) {
    const t = el.tags || {};
    if (!t.name) return null; // only real, named places — never invent one
    return {
      name: t.name,
      chip: chipFor(section, t),
      extra: (section === 'locations' && t.cuisine) ? title(t.cuisine) : '',
      detail: detail(t, 'Listed on OpenStreetMap.'),
      contact: contact(el),
    };
  }

  // Foursquare path — real businesses with addresses, phones, websites and
  // socials. The Ask API geocodes `location` itself, so no Nominatim call is
  // needed on this path; 5 natural-language asks (one per section), and any
  // failure drops through to the OpenStreetMap path below.
  async function findingsFoursquare(city, state) {
    const location = city + (state ? ', ' + state : '');
    const sections = {};
    for (const spec of SECTIONS) {
      const queries = Array.isArray(spec.fq) ? spec.fq : [spec.fq];
      const merged = [];
      const seen = new Set();
      for (const q of queries) {
        const results = await window.FSQ.ask(q, location);
        for (const r of results) {
          const key = (r && r.place && (r.place.fsq_place_id || r.place.name)) || '';
          if (key && seen.has(key)) continue; // same place from both asks
          seen.add(key);
          merged.push(r);
        }
      }
      const items = [];
      for (const r of merged) {
        const item = window.FSQ.toItem(r);
        if (item) items.push(item);
        if (items.length >= spec.cap) break;
      }
      sections[spec.key] = items;
    }
    const total = SECTIONS.reduce((n, s) => n + sections[s.key].length, 0);
    if (!total) throw new Error('no Foursquare listings near ' + location);
    return Object.assign(sections, {
      meta: { source: 'Foursquare', attribution: 'Data © Foursquare', placeName: location, offline: false },
    });
  }

  async function findings(city, state) {
    // Foursquare first (when a token is configured) — real businesses with
    // phones/websites, and none of the Overpass mirror flakiness. Any failure
    // (missing token, network, rate limit) drops through to OpenStreetMap.
    if (window.FSQ && (await window.FSQ.configured())) {
      try {
        return await findingsFoursquare(city, state);
      } catch (e) {
        console.warn('[osm] Foursquare unavailable, falling back to OpenStreetMap:', (e && e.message) || e);
      }
    }
    const geo = await geocode(city, state);
    // One request for everything (see allQuery); classify elements into the
    // five sections here. If the single query fails, findings() rejects and
    // the page falls back to its labeled sample data.
    const elements = await overpass(allQuery(geo.lat, geo.lon));
    const sections = {};
    for (const spec of SECTIONS) {
      const items = [];
      for (const el of elements) {
        const t = el.tags || {};
        if (!spec.match(t)) continue;
        const item = toItem(el, spec.key);
        if (item) items.push(item);
        if (items.length >= spec.cap) break;
      }
      sections[spec.key] = items;
    }
    const total = SECTIONS.reduce((n, s) => n + sections[s.key].length, 0);
    if (!total) throw new Error('no real listings found near ' + city);
    return Object.assign(sections, {
      meta: { source: 'OpenStreetMap', attribution: ATTRIBUTION, placeName: geo.name, offline: false },
    });
  }

  window.OSM = { findings, attribution: ATTRIBUTION };
})();
