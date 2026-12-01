'use strict';

/* Foursquare Places — current "Ask" API (natural-language place search):
     GET https://places-api.foursquare.com/places/ask?query=…&location=…
     Headers: Authorization: Bearer <token>, X-Places-Api-Version: 2025-06-17

   Returns real businesses with address, phone, website, socials, category
   and a human-readable "justification". Used as the PRIMARY listing source
   for the city page; OpenStreetMap (osm.js) stays the automatic fallback.
   CORS verified: the API echoes our origin and allows both headers.

   Token: pasted into TOKEN below, OR (easier) kept in `foursquare.txt` at
   the site root, read at runtime. The file IS committed — the deployed page
   needs it, so treat it as a public token (that's fine: account limit is
   ~180,000 requests with a ~9/sec burst; the site makes 5 per city load). */
(function () {
  if (typeof window === 'undefined') return;

  const TOKEN = 'HFHTCTBYNIB3TKQ415FIMG3HMAK5YQVQT01S2KJOBBYLREUP';
  const ENDPOINT = 'https://places-api.foursquare.com/places/ask';
  const API_VERSION = '2025-06-17';
  let fileToken = null;
  let fileChecked = false;

  async function resolveToken() {
    if (TOKEN) return TOKEN;
    if (!fileChecked) {
      fileChecked = true;
      try {
        const res = await fetch('foursquare.txt', { cache: 'no-store' });
        if (res.ok) fileToken = (await res.text()).trim() || null;
      } catch (e) {
        fileToken = null; // no file (e.g. file://) — osm.js falls back to OSM
      }
    }
    return fileToken;
  }

  // One natural-language search around a location.
  // Returns an array of { justifications: [..], place: {..} }.
  async function ask(query, location) {
    const tok = await resolveToken();
    if (!tok) throw new Error('Foursquare: no token — put it in foursquare.txt at the site root');
    const url = ENDPOINT + '?' + new URLSearchParams({ query: query, location: location }).toString();
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer ' + tok,
        'X-Places-Api-Version': API_VERSION,
      },
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error('Foursquare: invalid or expired token (check foursquare.txt)');
    }
    if (res.status === 429) throw new Error('Foursquare: rate limit reached');
    if (!res.ok) throw new Error('Foursquare HTTP ' + res.status);
    const j = await res.json();
    return Array.isArray(j && j.results) ? j.results : [];
  }

  function socials(sm) {
    const out = [];
    if (sm && sm.facebook_id) out.push({ name: 'Facebook', url: 'https://www.facebook.com/' + sm.facebook_id });
    if (sm && sm.instagram) {
      out.push({ name: 'Instagram', url: /^https?:\/\//i.test(sm.instagram) ? sm.instagram : 'https://www.instagram.com/' + String(sm.instagram).replace(/^@/, '') });
    }
    if (sm && sm.twitter) {
      out.push({ name: 'X', url: /^https?:\/\//i.test(sm.twitter) ? sm.twitter : 'https://x.com/' + String(sm.twitter).replace(/^@/, '') });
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
    configured: () => resolveToken().then(Boolean),
    ask: ask,
    toItem: toItem,
  };
})();
