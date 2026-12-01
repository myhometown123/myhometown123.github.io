'use strict';

/* Foursquare Places "Ask" API — shared proxy logic.
   Used by BOTH the Vercel function (api/fsq.js) and the plain-Node custom
   server (server.js) so the two can't drift apart.

   API:   GET https://places-api.foursquare.com/places/ask?query=…&location=…
          Authorization: Bearer <token>
          X-Places-Api-Version: 2025-06-17

   Why a proxy: Foursquare REQUIRES the X-Places-Api-Version header even on
   the CORS preflight (OPTIONS), but a browser never sends custom headers on
   a preflight — a direct call from the site fails the preflight every time
   (400 "Please provide a valid version."). Server-to-server has no CORS: the
   caller adds the auth + version headers and sends the JSON back with
   Access-Control-Allow-Origin, so the browser sees one plain GET.

   Token: env var FSQ_TOKEN (Vercel → Settings → Environment Variables),
   falling back to the public site token below (treat it as public; the limit
   is ~180,000 requests with a ~9/sec burst). Needs Node ≥ 18 (global fetch). */

const TOKEN = process.env.FSQ_TOKEN || 'HFHTCTBYNIB3TKQ415FIMG3HMAK5YQVQT01S2KJOBBYLREUP';
const ENDPOINT = 'https://places-api.foursquare.com/places/ask';
const API_VERSION = '2025-06-17';

/**
 * One natural-language place search.
 * @param {string} query    e.g. "Restaurants, cafés, bars, and stores nearby"
 * @param {string} location e.g. "Branson, MO"
 * @returns {Promise<{status:number, body:string}>} upstream status + raw JSON body
 */
async function askFoursquare(query, location) {
  const url = ENDPOINT + '?' + new URLSearchParams({ query: query, location: location }).toString();
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      Authorization: 'Bearer ' + TOKEN,
      'X-Places-Api-Version': API_VERSION,
    },
  });
  return { status: res.status, body: await res.text() };
}

module.exports = { askFoursquare };
