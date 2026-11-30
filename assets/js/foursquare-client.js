'use strict';

/* Foursquare Places — real local businesses (name, address, phone, website,
   social links) for the city page. Free plan: 100 requests/day, no credit
   card. Used as the PRIMARY listing source when a token is pasted in below;
   without a token (or when the API is down), osm.js automatically falls
   back to OpenStreetMap (Nominatim + Overpass).

   Get a token (free):
     1. Sign in at https://developer.foursquare.com
     2. Profile (top right) → "Personal Access Tokens" (or the API keys page)
     3. Create a token with the **Places** scope
     4. Paste it into TOKEN below and reload the site.

   The token is visible to anyone viewing the page source — that is fine for
   the free tier (the free plan is rate-limited per token, not per visitor),
   but keep it to a personal site. Data © Foursquare — the site shows the
   required "Foursquare" attribution. */
(function () {
  if (typeof window === 'undefined') return;

  // Token: paste it in TOKEN below, OR (easier) keep it in a `foursquare.txt`
  // file at the site root — we read it at runtime, so swapping keys only
  // means editing that one file. The file IS committed: the deployed site
  // needs it, which makes this a public token. That's acceptable at the free
  // tier — the 100 requests/day limit is shared across all visitors of the
  // page, and exhausting it just routes the page to the OpenStreetMap
  // fallback for a few hours.
  const TOKEN = 'PASTE_YOUR_FOURSQUARE_TOKEN_HERE';
  const BASE = 'https://api.foursquare.com/v20211005/places/search';
  let fileToken = null;
  let fileChecked = false;

  async function resolveToken() {
    if (TOKEN.indexOf('PASTE') !== 0) return TOKEN;
    if (!fileChecked) {
      fileChecked = true;
      try {
        const res = await fetch('foursquare.txt', { cache: 'no-store' });
        if (res.ok) fileToken = (await res.text()).trim() || null;
      } catch (e) {
        fileToken = null; // file absent (e.g. GitHub Pages) — OSM fallback
      }
    }
    return fileToken;
  }

  async function search(lat, lon, query, radiusM, limit) {
    const tok = await resolveToken();
    if (!tok) throw new Error('Foursquare: no token — paste one into foursquare-client.js or put it in foursquare.txt');
    const url = BASE + '?' + new URLSearchParams({
      ll: lat + ',' + lon,
      radius: String(radiusM),
      query: query,
      limit: String(limit),
      oauth: tok,
    }).toString();
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (res.status === 401 || res.status === 403) {
      throw new Error('Foursquare: invalid or expired token (check the token in foursquare-client.js)');
    }
    if (res.status === 429) throw new Error('Foursquare: daily request limit reached');
    if (!res.ok) throw new Error('Foursquare HTTP ' + res.status);
    const j = await res.json();
    const arr = j && j.results && Array.isArray(j.results.results) ? j.results.results
      : (Array.isArray(j) ? j : []);
    return arr;
  }

  // Normalize one Foursquare place into the card shape the site renders
  // (same as OSM items: name, chip, extra, detail, contact{...}).
  function toItem(r, chip) {
    if (!r || !r.name) return null;
    const loc = r.location || {};
    const c = r.contact || {};
    const phone = (c.phone || r.mainPhone || '').trim();
    let website = (c.website || r.url || '').trim();
    if (website && !/^https?:\/\//i.test(website)) website = 'https://' + website;

    const social = [];
    if (c.facebook) {
      social.push({ name: 'Facebook', url: /^https?:\/\//i.test(c.facebook) ? c.facebook : 'https://www.facebook.com/' + c.facebook });
    }
    if (c.instagram) {
      social.push({ name: 'Instagram', url: /^https?:\/\//i.test(c.instagram) ? c.instagram : 'https://www.instagram.com/' + String(c.instagram).replace(/^@/, '') });
    }
    if (c.twitter) {
      social.push({ name: 'X', url: /^https?:\/\//i.test(c.twitter) ? c.twitter : 'https://x.com/' + String(c.twitter).replace(/^@/, '') });
    }

    return {
      name: r.name,
      chip: chip || (r.categories && r.categories[0] && r.categories[0].name) || 'Local',
      extra: '',
      detail: 'Listed on Foursquare.',
      contact: {
        address: [loc.address, loc.city, loc.state, loc.postalCode].filter(Boolean).join(', '),
        phone: phone,
        phoneHref: phone ? 'tel:' + phone.replace(/[^\d+]/g, '') : '',
        website: website,
        mapUrl: (typeof loc.lat === 'number' && typeof loc.lng === 'number')
          ? 'https://www.google.com/maps/search/?api=1&query=' + loc.lat + ',' + loc.lng
          : '',
        social: social,
      },
    };
  }

  window.FSQ = {
    configured: () => resolveToken().then(Boolean),
    search: search,
    toItem: toItem,
  };
})();
