'use strict';

/* Foursquare Places — "Ask" API (natural-language place search), proxied
   through the Vercel relay:
     GET {RELAY}/fsq?query=…&location=…      → relay/api/fsq.js
   which calls  https://places-api.foursquare.com/places/ask
   with  Authorization: Bearer <token> + X-Places-Api-Version: 2025-06-17.

   Why the relay: Foursquare REQUIRES the X-Places-Api-Version header even on
   the CORS preflight (OPTIONS), and a browser never sends custom headers on a
   preflight — a direct call from this site fails the preflight every time
   (400 "Please provide a valid version" / "preflight request doesn't pass
   access control check"). Server-to-server has no CORS, so the relay adds the
   auth + version headers and answers with Access-Control-Allow-Origin. The
   browser therefore makes ONE plain GET with no custom headers → no preflight.
   The token lives in the relay (env FSQ_TOKEN / fallback constant) — the
   browser no longer needs it.

   Returns real businesses with address, phone, website, socials and a
   human-readable "justification". PRIMARY listing source for the city page;
   OpenStreetMap (osm.js) stays the automatic fallback if the relay/API fails. */
(function () {
  if (typeof window === 'undefined') return;

  // Same deployed relay as hm123.js's /email (RELAY_URL there).
  const RELAY = 'https://myhometown123githubio.vercel.app';

  // One natural-language search around a location.
  // Returns an array of { justifications: [..], place: {..} }.
  async function ask(query, location) {
    const url = RELAY + '/fsq?' + new URLSearchParams({ query: query, location: location }).toString();
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      let msg = 'Foursquare proxy HTTP ' + res.status;
      try { const j = await res.json(); if (j && j.error) msg = j.error; } catch (e) { /* keep default msg */ }
      throw new Error(msg);
    }
    const j = await res.json();
    return Array.isArray(j && j.results) ? j.results : [];
  }

  // Site contract (city.html renderer + hm123.js sample data):
  // social is an array of { label, url }.
  function socials(sm) {
    const out = [];
    if (sm && sm.facebook_id) out.push({ label: 'Facebook', url: 'https://www.facebook.com/' + sm.facebook_id });
    if (sm && sm.instagram) {
      out.push({ label: 'Instagram', url: /^https?:\/\//i.test(sm.instagram) ? sm.instagram : 'https://www.instagram.com/' + String(sm.instagram).replace(/^@/, '') });
    }
    if (sm && sm.twitter) {
      out.push({ label: 'X', url: /^https?:\/\//i.test(sm.twitter) ? sm.twitter : 'https://x.com/' + String(sm.twitter).replace(/^@/, '') });
    }
    return out;
  }

  // Normalize one Ask result into the card shape the site renders
  // (same as OSM items: name, chip, extra, detail, contact{...}).
  function toItem(entry) {
    const p = (entry && entry.place) || {};
    if (!p.name) return null;
    const loc = p.location || {};
    const phone = (p.tel || '').trim();
    let website = (p.website || '').trim();
    if (website && !/^https?:\/\//i.test(website)) website = 'https://' + website;
    return {
      name: p.name,
      chip: (p.categories && p.categories[0] && p.categories[0].name) || 'Local',
      extra: '',
      detail: (entry && entry.justifications && entry.justifications[0]) || 'Listed on Foursquare.',
      contact: {
        address: loc.formatted_address || [loc.address, loc.locality, loc.region, loc.postcode].filter(Boolean).join(', '),
        phone: phone,
        phoneHref: phone ? 'tel:' + phone.replace(/[^\d+]/g, '') : '',
        website: website,
        mapUrl: (typeof p.latitude === 'number' && typeof p.longitude === 'number')
          ? 'https://www.google.com/maps/search/?api=1&query=' + p.latitude + ',' + p.longitude
          : '',
        social: socials(p.social_media),
      },
    };
  }

  window.FSQ = {
    configured: () => Promise.resolve(true), // relay path — token lives server-side
    ask: ask,
    toItem: toItem,
  };
})();
