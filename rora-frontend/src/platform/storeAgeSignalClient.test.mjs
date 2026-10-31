import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { createAgeSignalReporter, normalizeStoreAgeSignal } from './storeAgeSignalClient.js';
import { createSessionBoundary } from './sessionBoundary.js';
// Consume the exact published server module with frontend test dependencies;
// no backend installation, module edits, server or database is needed.
const contract = buildSync({ entryPoints: [fileURLToPath(new URL('../../../backend-logic/roraArch/contracts/storeAgeSignal.js', import.meta.url))],
  bundle: true, platform: 'node', format: 'esm', write: false,
  nodePaths: [fileURLToPath(new URL('../../node_modules', import.meta.url))],
});
const { storeAgeSignalSchema, effectiveAgeStatus } = await import(`data:text/javascript;base64,${Buffer.from(contract.outputFiles[0].text).toString('base64')}`);

const fixture = JSON.parse(fs.readFileSync(new URL('../../../docs/reports/platform-sweep-2026-10/server/contracts/age-signal-contract.json', import.meta.url)));
const now = () => new Date('2026-10-29T12:00:00Z');
const base = { platform: 'android', source: 'google_play_age_signals', status: 'shared', observedAt: now().toISOString() };
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
for (const sample of fixture.cases) test(`fixture contract: ${sample.name}`, () => {
  const signals = sample.signals.map(signal => storeAgeSignalSchema.parse(normalizeStoreAgeSignal(signal, signal.platform, now)));
  const birthdayStatus = sample.birthday ? { known: true, valid: true, isMinor: sample.birthday === 'minor' } : null;
  const result = effectiveAgeStatus({ signals, birthdayStatus });
  for (const [key, value] of Object.entries(sample.expect)) assert.equal(result[key], value, key);
});

test('allowlisted fields only; installID retained for server correlation, no inferred consent', () => {
  const input = { ...base, lowerBound: 16, upperBound: 17, installId: 'mock-install:1', ageRangeSource: 'TIER_B', provenance: 'guardian_declared', rawProvider: 'not a wire field' };
  const result = normalizeStoreAgeSignal(input, 'android', now);
  assert.equal(result.installId, input.installId);
  assert.equal('rawProvider' in result, false); assert.equal('consentStatus' in result, false);
  assert.equal(storeAgeSignalSchema.safeParse(result).success, true);
  assert.equal(normalizeStoreAgeSignal(input, 'web', now), null);
});

test('malformed native responses never supply an age', () => {
  for (const invalid of [null, {}, { ...base, lowerBound: -1 }, { ...base, lowerBound: '18' },
    { ...base, lowerBound: 18, upperBound: 15 }, { ...base, status: 'declined', lowerBound: 18 },
    { ...base, installId: 'bad id' }, { ...base, ageRangeSource: 'TIER_B', provenance: 'verified' },
    { ...base, status: 'future_status' }, { ...base, observedAt: 'yesterday' },
    { ...base, significantChangeStatus: 'granted' }, { ...base, source: 'apple_declared_age_range' }]) {
    const result = normalizeStoreAgeSignal(invalid, 'android', now);
    assert.equal(result.status, 'error'); assert.equal('lowerBound' in result, false);
    assert.equal(storeAgeSignalSchema.safeParse(result).success, true);
  }
});

function harness(overrides = {}) {
  const boundary = createSessionBoundary(); boundary.reset('account-a');
  const calls = { read: 0, posts: [], refresh: 0 };
  const reporter = createAgeSignalReporter({ boundary,
    read: async () => { calls.read++; return { ...base, lowerBound: 16, upperBound: 17 }; },
    post: async (signal, abortSignal) => { calls.posts.push({ signal, abortSignal }); },
    refresh: async () => { calls.refresh++; }, ...overrides,
  });
  return { reporter, calls, boundary };
}

test('one read/report across foreground caused by the access UI and React remounts', async () => {
  let finish;
  const h = harness({ read: () => new Promise(resolve => { finish = resolve; }) });
  const first = h.reporter.sync(); await tick();
  assert.equal(h.reporter.sync(), first);
  finish(base); assert.equal(await first, 'reported');
  assert.equal(await h.reporter.sync(), 'reported');
  assert.equal(h.calls.posts.length, 1); assert.equal(h.calls.refresh, 1); h.reporter.dispose();
});

test('network loss retries the same signal once on the next invocation, never a prompt/resend loop', async () => {
  const attempts = []; let failed = false;
  const h = harness({ post: async signal => { attempts.push(signal); if (!failed) { failed = true; throw new Error('offline'); } } });
  assert.equal(await h.reporter.sync(), 'retryable'); assert.equal(attempts.length, 1);
  assert.equal(await h.reporter.sync(), 'reported');
  assert.equal(h.calls.read, 1); assert.equal(attempts[0], attempts[1]); assert.equal(h.calls.refresh, 1); h.reporter.dispose();
});

test('a late native response cannot be posted as a different account', async () => {
  let finish; const h = harness({ read: () => new Promise(resolve => { finish = resolve; }) });
  const old = h.reporter.sync(); await tick(); h.boundary.reset('account-b'); finish(base);
  assert.equal(await old, 'stale'); assert.equal(h.calls.posts.length, 0); assert.equal(h.calls.refresh, 0); h.reporter.dispose();
});

test('account boundary aborts outstanding POST and discards its late result', async () => {
  let finish, aborted;
  const h = harness({ post: (_signal, abortSignal) => { aborted = abortSignal; return new Promise(resolve => { finish = resolve; }); } });
  const old = h.reporter.sync(); await tick(); h.boundary.reset('account-b');
  assert.equal(aborted.aborted, true); finish();
  assert.equal(await old, 'stale'); assert.equal(h.calls.refresh, 0); h.reporter.dispose();
});

test('signed out never reads; a fresh authenticated generation reports again', async () => {
  const h = harness(); h.boundary.reset(); assert.equal(await h.reporter.sync(), 'signed_out'); assert.equal(h.calls.read, 0);
  h.boundary.reset('account-a'); await h.reporter.sync(); h.boundary.reset('account-b'); await h.reporter.sync();
  assert.equal(h.calls.read, 2); assert.equal(h.calls.posts.length, 2); h.reporter.dispose();
});

test('eligibility refusal refreshes existing account gates; other failed responses stay retryable', async () => {
  const h = harness({ post: async () => { throw { response: { data: { code: 'eligibility_review_required' } } }; } });
  assert.equal(await h.reporter.sync(), 'reported'); assert.equal(h.calls.refresh, 1); h.reporter.dispose();
  const b = harness({ post: async () => { throw { response: { status: 503, data: {} } }; } });
  assert.equal(await b.reporter.sync(), 'retryable'); assert.equal(b.calls.refresh, 0); b.reporter.dispose();
});

test('no bridge result makes no request; unavailable result is still reported honestly', async () => {
  const h = harness({ read: async () => null }); assert.equal(await h.reporter.sync(), 'unsupported'); assert.equal(h.calls.posts.length, 0); h.reporter.dispose();
  const b = harness({ read: async () => ({ ...base, status: 'unavailable' }) }); await b.reporter.sync();
  assert.equal(b.calls.posts[0].signal.status, 'unavailable'); assert.equal('lowerBound' in b.calls.posts[0].signal, false); b.reporter.dispose();
});

test('known held signup retries its exact signal without opening the store prompt again', async () => {
  const attempts = []; let failed = false;
  const h = harness({ post: async signal => { attempts.push(signal); if (!failed) { failed = true; throw Error('offline'); } } });
  const signup = { ...base, lowerBound: 16, upperBound: 17, installId: 'fixture-install' };
  assert.equal(h.reporter.retainSignup('account-a', signup), true);
  assert.equal(await h.reporter.sync(), 'retryable');
  assert.equal(await h.reporter.sync(), 'reported');
  assert.deepEqual(attempts[0], signup); assert.equal(attempts[0], attempts[1]);
  assert.equal(h.calls.read, 0); assert.equal(h.calls.refresh, 1); h.reporter.dispose();
});

test('retaining signup retires an older same-account read and rejects a different account', async () => {
  let finish;
  const h = harness({ read: () => new Promise(resolve => { finish = resolve; }) });
  const old = h.reporter.sync(); await tick();
  assert.equal(h.reporter.retainSignup('account-b', base), false);
  assert.equal(h.reporter.retainSignup('account-a', { ...base, lowerBound: -1 }), false);
  const signup = { ...base, lowerBound: 16, upperBound: 17 };
  assert.equal(h.reporter.retainSignup('account-a', signup), true);
  assert.equal(await h.reporter.sync(), 'reported');
  finish({ ...base, lowerBound: 18 }); assert.equal(await old, 'stale');
  assert.equal(h.calls.posts.length, 1); assert.deepEqual(h.calls.posts[0].signal, signup);
  h.reporter.dispose();
});

test('retained signup never crosses an account boundary', async () => {
  const h = harness();
  assert.equal(h.reporter.retainSignup('account-a', { ...base, lowerBound: 12 }), true);
  h.boundary.reset('account-b'); await h.reporter.sync();
  assert.equal(h.calls.read, 1); assert.equal(h.calls.posts[0].signal.lowerBound, 16);
  h.reporter.dispose();
});

test('failed account refresh retries the read without resending an accepted report', async () => {
  let refreshes = 0;
  const h = harness({ refresh: async () => ++refreshes === 1 ? null : { id: 'account-a' } });
  assert.equal(await h.reporter.sync(), 'retryable'); assert.equal(await h.reporter.sync(), 'reported');
  assert.equal(refreshes, 2); assert.equal(h.calls.posts.length, 1); assert.equal(h.calls.read, 1);
  h.reporter.dispose();
});
