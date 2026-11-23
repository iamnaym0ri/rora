import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { createSessionBoundary } from './sessionBoundary.js';
import { createParentTime, heartbeatResult, HEARTBEAT_MS, HEARTBEAT_PATH, timeLimitExit, UNRECORDED_HEARTBEAT_MS } from './parentTime.js';

const clear = { ok: true, recorded: false, limit: null };
const limit = reached => ({ ok: true, recorded: true, limit: { dailyLimitMinutes: 15, usedTodaySeconds: reached ? 900 : 20, reached, resetsAt: '2026-10-31T05:00:00Z' } });
const flush = async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); };
const defer = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
function setup({ signedIn = true, zone = () => 'America/Chicago' } = {}) {
  let time = 100_000, counter = 0, answer = clear;
  const calls = [], timers = new Set(), boundary = createSessionBoundary();
  if (signedIn) boundary.reset(999);
  const api = axios.create({ baseURL: 'https://api.fixture.invalid' });
  api.defaults.adapter = async config => {
    calls.push({ config, body: typeof config.data === 'string' ? JSON.parse(config.data) : config.data });
    const selected = answer;
    const data = typeof selected === 'function' ? await selected(config) : selected;
    return { config, data, status: 200, headers: {} };
  };
  const reject = (config, code = 'parent_time_limit_reached', status = 423) => {
    throw new axios.AxiosError('fixture', 'ERR_BAD_RESPONSE', config, null, { config, data: { code, resetsAt: '2026-10-31T05:00:00Z' }, status });
  };
  const model = createParentTime({ api, boundary, pageOrigin: 'https://app.fixture.invalid', zone,
    uuid: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`, now: () => time,
    schedule: (fn, ms) => { assert.equal(ms, 60_000); timers.add(fn); return fn; }, unschedule: fn => timers.delete(fn) });
  return { model, boundary, calls, timers, api, reject,
    answer: value => { answer = value; }, advance: ms => { time += ms; },
    tick: async () => { time += 60_000; for (const fn of timers) fn(); await flush(); } };
}

test('foreground session uses one UUID and server clock, one final sample; hidden has no interval', async () => {
  // A linked account (recorded): a beat every minute (an unlinked one: list 04 follow-up 2 below).
  const h = setup(); h.answer(limit(false)); h.model.start(); await flush();
  assert.equal(h.calls.length, 1); assert.equal(h.calls[0].config.url, HEARTBEAT_PATH);
  assert.deepEqual(Object.keys(h.calls[0].body).sort(), ['sessionId', 'timeZone']);
  await h.tick(); h.advance(8000); h.model.setForeground(false); await flush();
  assert.equal(h.calls.length, 3); assert.equal(new Set(h.calls.map(c => c.body.sessionId)).size, 1);
  assert.equal(h.timers.size, 0); await h.tick(); assert.equal(h.calls.length, 3);
  h.model.setForeground(true); await flush(); assert.notEqual(h.calls[3].body.sessionId, h.calls[0].body.sessionId);
  h.model.setForeground(true); await flush(); assert.equal(h.calls.length, 4);
  h.model.stop(); assert.equal(h.timers.size, 0);
});
test('signed-out and initially hidden documents do not sample; sign-in starts exactly once', async () => {
  const h = setup({ signedIn: false }); h.model.start(false); await flush(); h.boundary.reset(999); await flush();
  assert.equal(h.calls.length, 0); h.model.setForeground(true); await flush(); assert.equal(h.calls.length, 1); h.model.stop();
});
test('limit clears only through a validated fresh authoritative sample, not the local reset clock', async () => {
  const h = setup(); h.answer(limit(true)); h.model.start(); await flush(); assert.ok(h.model.getSnapshot().required);
  h.advance(1e10); assert.ok(h.model.getSnapshot().required);
  h.answer(limit(false)); await h.model.check(); assert.equal(h.model.getSnapshot().required, null); h.model.stop();
});
test('failed sample keeps a confirmed limit; no blind retry or queue', async () => {
  const h = setup(); h.answer(limit(true)); h.model.start(); await flush();
  h.answer(() => { throw Error('offline'); }); await h.tick();
  assert.ok(h.model.getSnapshot().required); assert.match(h.model.getSnapshot().error, /Couldn't check/);
  assert.equal(h.calls.length, 2); await flush(); assert.equal(h.calls.length, 2); h.model.stop();
});
test('malformed heartbeat cannot clear a limit or masquerade as unlinked', async () => {
  for (const bad of [{}, { ok: true, recorded: false }, { ok: true, recorded: false, limit: limit(false).limit },
    { ...limit(false), limit: { ...limit(false).limit, reached: true } }, { ...limit(false), limit: { ...limit(false).limit, usedTodaySeconds: -1 } }]) assert.equal(heartbeatResult(bad), null);
  const h = setup(); h.answer(limit(true)); h.model.start(); await flush(); h.answer({ ok: true, recorded: false }); await h.tick();
  assert.ok(h.model.getSnapshot().required); h.model.stop();
});
test('423 is exact-code, own-API and own-session only; failed original operation remains failed', async () => {
  const h = setup(); h.model.start(); await flush(); h.answer(c => h.reject(c));
  await assert.rejects(h.api.get('https://other.invalid/rora/main/feed')); assert.equal(h.model.getSnapshot().required, null);
  await assert.rejects(h.api.get('/not-the-app')); assert.equal(h.model.getSnapshot().required, null);
  h.answer(c => h.reject(c, 'another_lock')); await assert.rejects(h.api.get('/rora/main/feed')); assert.equal(h.model.getSnapshot().required, null);
  h.answer(c => h.reject(c)); await assert.rejects(h.api.post('/rora/main/messages', { text: 'fixture' }));
  assert.ok(h.model.getSnapshot().required); assert.equal(h.calls.filter(c => c.config.url.endsWith('/messages')).length, 1); h.model.stop();
});
test('an older successful sample cannot clear a newer 423', async () => {
  const h = setup(), delayed = defer(); h.answer(() => delayed.promise); h.model.start(); await flush();
  h.answer(c => h.reject(c)); await assert.rejects(h.api.get('/rora/main/feed')); delayed.resolve(clear); await flush();
  assert.ok(h.model.getSnapshot().required); h.model.stop();
});
test('an older 423 cannot replace a newer authoritative clear', async () => {
  const h = setup(); h.answer(limit(false)); h.model.start(); await flush(); const delayed = defer();
  h.answer(async c => { await delayed.promise; h.reject(c); }); const request = h.api.get('/rora/main/feed').catch(e => e); await flush();
  h.answer(clear); await h.tick(); delayed.resolve(); await request;
  assert.equal(h.model.getSnapshot().required, null); h.model.stop();
});
test('session boundary aborts samples and ignores late same-account 423', async () => {
  const h = setup(); h.model.start(); await flush(); const delayed = defer();
  h.answer(async c => { await delayed.promise; h.reject(c); }); const request = h.api.get('/rora/main/feed').catch(e => e); await flush();
  h.answer(clear); h.boundary.reset(999); await flush(); delayed.resolve(); await request;
  assert.equal(h.model.getSnapshot().required, null); h.boundary.reset(null); assert.equal(h.timers.size, 0); h.model.stop();
});
test('late heartbeat cannot enter the next account; logout leaves no timer or cached limit', async () => {
  const h = setup(), delayed = defer(); h.answer(() => delayed.promise); h.model.start(); await flush();
  h.answer(clear); h.boundary.reset(998); await flush(); delayed.resolve(limit(true)); await flush();
  assert.ok(h.calls[0].config.signal.aborted); assert.equal(h.model.getSnapshot().required, null);
  h.boundary.reset(null); await h.tick(); assert.equal(h.calls.length, 2); h.model.stop();
});
test('in-flight samples coalesce; resume during flight starts a new foreground sample after it', async () => {
  const h = setup(), delayed = defer(); h.answer(() => delayed.promise); h.model.start(); await flush();
  h.advance(10000); h.model.setForeground(false); h.model.setForeground(true); await flush(); assert.equal(h.calls.length, 1);
  h.answer(clear); delayed.resolve(clear); await flush(); assert.equal(h.calls.length, 2);
  assert.notEqual(h.calls[1].body.sessionId, h.calls[0].body.sessionId); h.model.stop();
});
test('manual checks and rapid foreground bursts are bounded', async () => {
  const h = setup(); h.model.start(); await flush(); for (let i = 0; i < 20; i++) await h.model.check(); assert.equal(h.calls.length, 1);
  for (let i = 0; i < 20; i++) { h.advance(1500); h.model.setForeground(i % 2 === 1); await flush(); }
  assert.equal(h.calls.length, 10); h.model.stop();
});
test('unknown zone is omitted for server fallback; stop removes interceptors and any late state change', async () => {
  const h = setup({ zone: () => { throw Error('not available'); } }); h.model.start(); await flush(); assert.equal('timeZone' in h.calls[0].body, false);
  h.model.stop(); h.answer(c => h.reject(c)); await assert.rejects(h.api.get('/rora/main/feed')); assert.equal(h.model.getSnapshot().required, null);
});
// List 04 follow-up 2 (server, 23 Nov): an unlinked account's beat writes nothing but costs ~10 auth reads.
test('unlinked (recorded false, no limit): one beat at start, then one per 10 minutes; resume beats at once', async () => {
  assert.equal(HEARTBEAT_MS, 60_000); assert.equal(UNRECORDED_HEARTBEAT_MS, 600_000);
  const h = setup(); h.model.start(); await flush(); assert.equal(h.calls.length, 1);
  for (let i = 0; i < 9; i++) await h.tick();
  assert.equal(h.calls.length, 1, 'nothing in the next 9 minutes');
  await h.tick(); assert.equal(h.calls.length, 2, 'the 10th minute');
  for (let i = 0; i < 20; i++) await h.tick();
  assert.equal(h.calls.length, 4, '1 + 1 per 10 minutes over 30 minutes');
  assert.equal(new Set(h.calls.map(c => c.body.sessionId)).size, 1);
  h.advance(5000); h.model.setForeground(false); await flush(); assert.equal(h.calls.length, 5, 'the final sample stays');
  h.advance(5000); h.model.setForeground(true); await flush(); assert.equal(h.calls.length, 6, 'resume: at once');
  for (let i = 0; i < 9; i++) await h.tick();
  assert.equal(h.calls.length, 6); await h.tick(); assert.equal(h.calls.length, 7);
  h.model.stop();
});
test('linked: every minute, unchanged; an answer that records or gives a limit goes back to every minute', async () => {
  const linked = setup(); linked.answer(limit(false)); linked.model.start(); await flush();
  for (let i = 0; i < 10; i++) await linked.tick();
  assert.equal(linked.calls.length, 11, '1 + 1 a minute'); linked.model.stop();
  const h = setup(); h.model.start(); await flush();
  for (let i = 0; i < 10; i++) await h.tick();
  assert.equal(h.calls.length, 2);
  h.answer(limit(false)); await h.model.check(); assert.equal(h.calls.length, 2, 'a check within 10 s of the beat is bounded');
  for (let i = 0; i < 10; i++) await h.tick();
  assert.equal(h.calls.length, 3, 'still the 10-minute beat until an answer says recorded');
  await h.tick(); assert.equal(h.calls.length, 4, 'recorded: every minute from the next tick');
  await h.tick(); assert.equal(h.calls.length, 5);
  h.answer(clear); await h.tick(); assert.equal(h.calls.length, 6);
  await h.tick(); assert.equal(h.calls.length, 6, 'unlinked again: back to 10 minutes');
  h.model.stop();
});
test('unlinked: a time-limit refusal or an account change goes back to every minute; a failed beat keeps the pace', async () => {
  const h = setup(); h.model.start(); await flush();
  h.answer(c => h.reject(c)); await assert.rejects(h.api.get('/rora/main/feed')); assert.ok(h.model.getSnapshot().required);
  h.answer(limit(true)); await h.tick(); assert.equal(h.calls.filter(c => c.config.url === HEARTBEAT_PATH).length, 2, 'refused: every minute');
  const g = setup(); g.model.start(); await flush();
  g.answer(() => { throw Error('offline'); });
  for (let i = 0; i < 10; i++) await g.tick();
  assert.equal(g.calls.length, 2, 'a failed beat is not an answer: still 10 minutes');
  g.answer(clear); g.boundary.reset(998); await flush(); assert.equal(g.calls.length, 3, 'an account change beats at once');
  g.answer(limit(false)); await g.tick(); assert.equal(g.calls.length, 3, "the new account's answer decides (unlinked)");
  g.model.stop();
});
test('only enumerated exit paths bypass the UI screen', () => {
  for (const path of ['/settings', '/privacy', '/contact', '/takedown-request', '/delete-account', '/legal/history']) assert.equal(timeLimitExit(path), true);
  for (const path of ['/main/feed', '/verse/aesthetic', '/settings-evil', '/legal/history-evil']) assert.equal(timeLimitExit(path), false);
});
