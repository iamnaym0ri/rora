// REFINEMENT List 02 correction: the app (a sibling origin) can read ETag, and five more reads answer 304.
// Real: the API's CORS options (middlewares/corsPolicy.js, as server.js mounts them), revalidatedJson /
// revalidatedJsonWithout, and the production route lines (read from source). Handlers are stand-ins with each
// route's body shape; the per-request `traceId` stand-in is generated exactly as verseService.getTraceId does.
import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';

const { default: express } = await import('express');
const { default: cors } = await import('cors');
const { default: request } = await import('supertest');
const { corsOptions, CORS_EXPOSED_HEADERS } = await import('../middlewares/corsPolicy.js');
const { revalidatedJson, revalidatedJsonWithout } = await import('../middlewares/revalidatedJson.js');

const APP_ORIGIN = 'https://app.rorasocial.com';
const SITE_ORIGIN = 'https://rorasocial.com';
const SHOWN = ['access-control-allow-origin', 'access-control-allow-credentials', 'access-control-expose-headers', 'cache-control', 'etag', 'content-type', 'content-length'];
const shown = (r) => Object.fromEntries(SHOWN.filter((k) => r.headers[k] != null).map((k) => [k, r.headers[k]]));
const traceId = () => `tr_${Date.now()}_${Math.random().toString(16).slice(2)}`;

function api() {
  const app = express();
  app.use(cors(corsOptions([APP_ORIGIN, SITE_ORIGIN])));
  const mine = express.Router();
  mine.get('/mine', revalidatedJsonWithout('traceId'), (req, res) => (req.query.fail
    ? res.status(500).json({ error: 'Failed to fetch verses', traceId: traceId() })
    : res.json({ owned: [{ verse_id: 77, name: 'Fixture Verse' }], joined: [], invited: [], scope: 'owned', traceId: traceId() })));
  app.use('/verses', mine);
  const main = express.Router();
  main.get('/friends', revalidatedJson, (_req, res) => res.status(200).json({ message: 'Friends Pulled!', friends: [{ friend_id: 30 }] }));
  main.get('/verses/likes', revalidatedJson, (_req, res) => res.json({ likes: [{ verseKey: 'aesthetics' }] }));
  main.get('/verses/joined-list', revalidatedJson, (_req, res) => res.status(200).json({ joined: [{ verseId: 77 }], defaultVerse: null, pinned: [], favourites: [] }));
  main.get('/verses/joined', revalidatedJson, (_req, res) => res.status(200).json({ message: 'Joined verses fetched', subaccounts: [{ id: 5 }], settingsContext: {} }));
  app.use('/rora/main', main);
  return app;
}

test('a cross-origin 200 and its 304 expose ETag to the app; preflight admits If-None-Match', async () => {
  expect(CORS_EXPOSED_HEADERS).toContain('ETag');
  const app = api();
  for (const origin of [APP_ORIGIN, SITE_ORIGIN]) {
    const ok = await request(app).get('/rora/main/friends').set('Origin', origin).expect(200);
    if (origin === APP_ORIGIN) console.log('CORS 200', JSON.stringify(shown(ok)));
    expect(ok.headers['access-control-allow-origin']).toBe(origin);
    expect(ok.headers['access-control-allow-credentials']).toBe('true');
    expect(ok.headers['access-control-expose-headers'].split(',')).toContain('ETag');
    const hit = await request(app).get('/rora/main/friends').set('Origin', origin).set('If-None-Match', ok.headers.etag).expect(304);
    if (origin === APP_ORIGIN) console.log('CORS 304', JSON.stringify(shown(hit)));
    expect(hit.headers['access-control-allow-origin']).toBe(origin);
    expect(hit.headers['access-control-expose-headers'].split(',')).toContain('ETag');
  }
  const preflight = await request(app).options('/rora/main/friends').set('Origin', APP_ORIGIN)
    .set('Access-Control-Request-Method', 'GET').set('Access-Control-Request-Headers', 'if-none-match').expect(204);
  expect(preflight.headers['access-control-allow-headers']).toBe('if-none-match');
  expect(preflight.headers['access-control-max-age']).toBe('7200');
  // An origin outside the allowlist still gets nothing it can read.
  const foreign = await request(app).get('/rora/main/friends').set('Origin', 'https://example.invalid').expect(200);
  expect(foreign.headers['access-control-allow-origin']).toBeUndefined();
  expect(foreign.headers['access-control-expose-headers']).toBeUndefined();
  // server.js mounts exactly these options.
  const server = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  expect(server).toContain('app.use(cors(corsOptions(uniqueAllowedOrigins)));');
  expect(server).not.toContain('exposedHeaders: [');
});

test('each read answers 200 with a strong ETag, then 304 on If-None-Match', async () => {
  const app = api();
  for (const url of ['/verses/mine?scope=owned', '/rora/main/friends', '/rora/main/verses/likes', '/rora/main/verses/joined-list', '/rora/main/verses/joined']) {
    const first = await request(app).get(url).set('Origin', APP_ORIGIN).expect(200);
    console.log(`${url} 200`, JSON.stringify(shown(first)));
    expect(first.headers.etag).toMatch(/^"[A-Za-z0-9_-]{32}"$/);
    expect(first.headers['cache-control']).toBe('private, no-cache');
    const hit = await request(app).get(url).set('Origin', APP_ORIGIN).set('If-None-Match', first.headers.etag).expect(304);
    console.log(`${url} 304`, JSON.stringify(shown(hit)));
    expect(hit.text).toBe('');
    expect(hit.headers.etag).toBe(first.headers.etag);
  }
});

test('/verses/mine: the per-request traceId no longer makes every answer different', async () => {
  const app = api();
  const a = await request(app).get('/verses/mine?scope=owned').expect(200);
  const b = await request(app).get('/verses/mine?scope=owned').expect(200);
  expect(a.text).toBe(b.text);
  expect(a.headers.etag).toBe(b.headers.etag);
  expect(a.body).not.toHaveProperty('traceId');
  expect(a.body).toMatchObject({ owned: [{ verse_id: 77 }], scope: 'owned' });
  // An error answer is untouched: it keeps its traceId and gets none of this policy (only Express's own weak tag).
  const failed = await request(app).get('/verses/mine?scope=owned&fail=1').expect(500);
  expect(failed.body.traceId).toMatch(/^tr_/);
  expect(failed.headers['cache-control']).toBeUndefined();
  expect(failed.headers.etag || '').not.toMatch(/^"[A-Za-z0-9_-]{32}"$/);
});

test('the production routes carry the middleware', () => {
  const main = readFileSync(new URL('../roraArch/mainController.js', import.meta.url), 'utf8');
  for (const line of ['router.get("/friends", requireAuth, revalidatedJson, social.friends);',
    'router.get("/verses/likes", requireAuth, revalidatedJson, verseLike.getUserVerseLikes);',
    'router.get("/verses/joined-list", requireAuth, revalidatedJson, async (req, res) => {',
    'router.get("/verses/joined", requireAuth, revalidatedJson, verseHub.getJoinedVerses);']) expect(main).toContain(line);
  const verse = readFileSync(new URL('../verseArch/verseController.js', import.meta.url), 'utf8');
  expect(verse).toContain('router.get("/mine", requireAuth, revalidatedJsonWithout("traceId"), verseService.getMyVerses);');
});
