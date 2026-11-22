// REFINEMENT List 02 follow-up 2: XSRF-TOKEN stays the same for a signed-in session, so the cookie jar (and so every
// `Vary: Cookie` private media answer) is the same after a cold start; it changes on sign-in, sign-out and account
// switch (each regenerates the session or changes its user). Double-submit enforcement is unchanged.
// Real: the CSRF middleware, the mint, the /rora/main/csrf route shape (as server.js mounts it), cookie-parser.
// Faked: the session (a fixed session id and user per request, as express-session provides them).
import { beforeEach, expect, test } from 'vitest';

process.env.SESSION_SECRET = 'fixture-session-secret';
const { default: express } = await import('express');
const { default: cookieParser } = await import('cookie-parser');
const { default: request } = await import('supertest');
const { default: csrfDoubleSubmit, mintCsrfToken, sessionCsrfToken } = await import('../middlewares/csrfDoubleSubmit.js');

let session;
function app() {
  const a = express();
  a.use(cookieParser());
  a.use((req, _res, next) => { req.sessionID = session.id; req.session = session.user ? { id: session.id, user: { id: session.user } } : { id: session.id }; next(); });
  a.get('/rora/main/csrf', (req, res) => res.json({ ok: true, token: mintCsrfToken(req, res) }));
  a.use(csrfDoubleSubmit(['/rora/main/csrf']));
  a.get('/rora/main/me', (_req, res) => res.json({ ok: true }));
  a.post('/rora/main/write', (_req, res) => res.json({ ok: true }));
  return a;
}
const cookieOf = (r) => (r.headers['set-cookie'] || []).map((c) => c.split(';')[0]).find((c) => c.startsWith('XSRF-TOKEN=')) || null;
const launch = async (jar = null) => {
  const r = await request(app()).get('/rora/main/csrf').set('Cookie', jar ? [jar] : []).expect(200);
  return { token: r.body.token, setCookie: cookieOf(r) };
};
beforeEach(() => { session = { id: 'sess-fixture-a', user: 28 }; });

test('a signed-in session keeps the same token across launches (cookie kept or lost)', async () => {
  const first = await launch();                         // cold start, no cookie yet
  expect(first.token).toMatch(/^s1\.[A-Za-z0-9_-]{43}$/);
  expect(first.setCookie).toBe(`XSRF-TOKEN=${first.token}`);
  const kept = await launch(first.setCookie);           // relaunch with the cookie kept
  expect(kept.token).toBe(first.token);
  expect(kept.setCookie).toBeNull();                    // nothing re-set: the cookie jar is unchanged
  const lost = await launch();                          // relaunch after the WebView dropped the session-only cookie
  expect(lost.token).toBe(first.token);
});

test('sign-in, sign-out and account switch give a new token', async () => {
  const a = await launch();
  session = { id: 'sess-fixture-b', user: 28 };          // sign-in regenerates the session id
  const signIn = await launch(a.setCookie);
  expect(signIn.token).not.toBe(a.token);
  expect(signIn.setCookie).toBe(`XSRF-TOKEN=${signIn.token}`);
  session = { id: 'sess-fixture-b', user: 30 };          // account switch: another user (even on the same id)
  expect((await launch(signIn.setCookie)).token).not.toBe(signIn.token);
  session = { id: 'sess-fixture-c', user: null };        // signed out: random, as before
  const out1 = await launch(); const out2 = await launch();
  expect(out1.token).not.toMatch(/^s1\./);
  expect(out1.token).not.toBe(out2.token);
});

test('a planted cookie is replaced at the mint (no fixation)', async () => {
  const planted = await launch('XSRF-TOKEN=attacker-chosen-value');
  expect(planted.token).toBe(sessionCsrfToken({ sessionID: session.id, session: { user: { id: 28 } } }));
  expect(planted.setCookie).toBe(`XSRF-TOKEN=${planted.token}`);
});

test('enforcement is unchanged: an unsafe method needs the header to equal the cookie', async () => {
  const { token, setCookie } = await launch();
  const a = app();
  await request(a).post('/rora/main/write').set('Cookie', [setCookie]).set('x-csrf-token', token).expect(200);
  await request(a).post('/rora/main/write').set('Cookie', [setCookie]).expect(403);
  await request(a).post('/rora/main/write').set('Cookie', [setCookie]).set('x-csrf-token', `${token}x`).expect(403);
  await request(a).post('/rora/main/write').set('x-csrf-token', token).expect(403);
  // Another session's token is useless in this one's cookie jar only if the header matches the cookie: same rule.
  await request(a).post('/rora/main/write').set('Cookie', ['XSRF-TOKEN=other']).set('x-csrf-token', token).expect(403);
  // A safe method with no cookie mints this session's token.
  const r = await request(a).get('/rora/main/me').expect(200);
  expect(cookieOf(r)).toBe(`XSRF-TOKEN=${token}`);
});

test('no session secret: a random token, as before', () => {
  expect(sessionCsrfToken({ sessionID: 's', session: { user: { id: 1 } } }, { secret: '' })).toBeNull();
});
