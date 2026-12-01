'use strict';

/* Vercel serverless function: GET /fsq?query=…&location=…
   Proxies the Foursquare Places "Ask" API (natural-language place search).
   Thin wrapper around lib/fsq.js — the same shared proxy the custom server
   (server.js) uses, so the two can't drift apart.

   The deployed Vercel project is currently a legacy custom server, so
   server.js is what actually answers /fsq today. This function exists so
   /fsq also works if the project is ever re-pointed at the api/ directory.

   Why a proxy: Foursquare REQUIRES the X-Places-Api-Version header even on
   the CORS preflight (OPTIONS), but a browser never sends custom headers on
   a preflight — a direct call from the site always fails the preflight.
   Server-to-server has no CORS: the proxy adds the auth + version headers
   (token: env FSQ_TOKEN, see lib/fsq.js) and answers with
   Access-Control-Allow-Origin. */

const { askFoursquare } = require('../lib/fsq');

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
    const out = await askFoursquare(query, location);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(out.status).send(out.body);
  } catch (e) {
    res.status(502).json({ ok: false, error: 'Foursquare proxy failed: ' + ((e && e.message) || e) });
  }
};
