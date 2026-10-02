// Replays server.js's exact cors() options (plus maxAge: 600) on an ephemeral local
// express app and probes allowed/refused origins. No production contact.
import { createRequire } from 'node:module';
const require = createRequire('/home/iamnaym0ri/projects/rora-p8b-server/backend-logic/package.json');
const express = require('express'); const cors = require('cors');
const allowed = ['https://rorasocial.com','https://app.rorasocial.com','https://join.rorasocial.com','https://localhost','capacitor://localhost','capacitor://app.rorasocial.com'];
const normalizeOrigin = (o) => String(o || '').trim().replace(/\/+$/, '');
for (const maxAge of [undefined, 600]) {
  const app = express();
  app.use(cors({ origin: (origin, cb) => { if (!origin) return cb(null, true); return cb(null, allowed.includes(normalizeOrigin(origin))); },
    credentials: true, ...(maxAge ? { maxAge } : {}), exposedHeaders: ['Retry-After','X-Request-ID'] }));
  app.get('/x', (req, res) => res.json({ ok: true }));
  const server = app.listen(0); const port = server.address().port;
  for (const origin of ['https://rorasocial.com', 'capacitor://app.rorasocial.com', 'https://evil.example', 'null']) {
    const pre = await fetch(`http://127.0.0.1:${port}/x`, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'x-rora-client,x-request-id' } });
    const get = await fetch(`http://127.0.0.1:${port}/x`, { headers: { Origin: origin } });
    console.log(`maxAge=${maxAge ?? 'unset'} origin=${origin} preflight=${pre.status} ACAO=${pre.headers.get('access-control-allow-origin') ?? '-'} ACAC=${pre.headers.get('access-control-allow-credentials') ?? '-'} ACMA=${pre.headers.get('access-control-max-age') ?? '-'} | GET ACAO=${get.headers.get('access-control-allow-origin') ?? '-'} ACMA=${get.headers.get('access-control-max-age') ?? '-'}`);
  }
  server.close();
}
