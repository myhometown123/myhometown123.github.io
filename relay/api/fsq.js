'use strict';

/* Vercel serverless function: GET /fsq?query=…&location=…
   Proxies the Foursquare Places "Ask" API (natural-language place search):
     GET https://places-api.foursquare.com/places/ask?query=…&location=…
     Authorization: Bearer <token>
     X-Places-Api-Version: 2025-06-17

   Why a proxy: Foursquare REQUIRES the X-Places-Api-Version header even on
   the CORS preflight (OPTIONS), but a browser never sends custom headers on
   a preflight — so a direct call from the site always fails ("Please provide
   a valid version." / preflight blocked). Server-to-server has no CORS: this
   function adds the auth + version headers and sends the JSON back with
   Access-Control-Allow-Origin, so the browser sees one plain same-shape GET.

   Token: env var FSQ_TOKEN in Vercel → Settings → Environment Variables,
   falling back to the public site token below (treat it as public; limit is
   ~180,000 requests with a ~9/sec burst).

   The public site calls:  GET {VERCEL_URL}/fsq?query=…&location=… */

const TOKEN = process.env.FSQ_TOKEN || 'HFHTCTBYNIB3TKQ415FIMG3HMAK5YQVQT01S2KJOBBYLREUP';
const ENDPOINT = 'https://places-api.foursquare.com/places/ask';
const API_VERSION = '2025-06-17';

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Use GET with ?query=…&location=…' });
    return;
  }

  const query = String(req.query.query || '').trim();
  const location = String(req.query.location || '').trim();
  if (!query || !location) {
    res.status(400).json({ ok: false, error: 'query and location are required' });
    return;
  }

  try {
    const url = ENDPOINT + '?' + new URLSearchParams({ query: query, location: location }).toString();
    const upstream = await fetch(url, {
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer ' + TOKEN,
        'X-Places-Api-Version': API_VERSION,
      },
    });
    const body = await upstream.text();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(upstream.status).send(body);
  } catch (e) {
    res.status(502).json({ ok: false, error: 'Foursquare proxy failed: ' + ((e && e.message) || e) });
  }
};
