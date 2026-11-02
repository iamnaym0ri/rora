import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from './cpSourceHarness.mjs';
import { createComposerStages, composerStageKey } from '../../src/platform/composerStages.js';
import { createRecoveryStore } from '../../src/platform/recoveryStore.js';
import { createSessionBoundary } from '../../src/platform/sessionBoundary.js';

function fixture({ submitted = false, durable = true } = {}) {
  let disk, notice, navigated = 0, discarded = 0;
  const nativeSessionBoundary = createSessionBoundary(); nativeSessionBoundary.reset(999);
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, v) => { disk = v; }, flush: async () => durable } });
  const draftScope = 'aesthetic:1:1:new', target = { kind: 'verse_post', verseType: 'aesthetics', verseId: '1' };
  const stage = { id: '00000000-0000-4000-8000-000000000999', target, slots: [], submitted };
  store.put(999, `draft:${draftScope}`, { caption: 'benign fixture' }, 'draft');
  store.put(999, composerStageKey(draftScope), stage, submitted ? 'action' : 'draft');
  store.put(999, composerStageKey('another-scope'), { preserve: true }, 'draft');
  store.put(1000, composerStageKey(draftScope), { preserve: true }, 'draft');
  const composerStages = createComposerStages({ store, boundary: nativeSessionBoundary, http: { post: () => assert.fail('discard must not send an HTTP request') } });
  const exitState = { current: { mounted: true, busy: false } }, scopeRef = { current: draftScope }, exitFingerprint = { current: 'original' };
  const callback = sourceFunction('verses/aestheticPhone/AestheticPhoneComposer.jsx', 'goBackToFeed', {
    composerStages, nativeSessionBoundary, exitState, scopeRef, exitFingerprint, currentFingerprint: 'original',
    draftScope, verseType: target.verseType, verseId: target.verseId, mode: 'create', verseName: 'aesthetics',
    discardSavedDraft: () => { discarded++; store.remove(999, `draft:${draftScope}`); },
    setRouteState: () => {}, navigate: () => { navigated++; }, setUploadError: value => { notice = value; },
  });
  return { store, draftScope, stage, callback, composerStages, nativeSessionBoundary, exitState, scopeRef, exitFingerprint,
    counters: () => ({ navigated, discarded, notice }) };
}

test('actual Aesthetic discard removes draft and unsubmitted stage; unrelated scopes/accounts remain', async () => {
  const h = fixture(); await h.callback();
  assert.equal(h.store.get(999, `draft:${h.draftScope}`), null);
  assert.equal(h.store.get(999, composerStageKey(h.draftScope)), null);
  assert.deepEqual(h.store.get(999, composerStageKey('another-scope')), { preserve: true });
  assert.deepEqual(h.store.get(1000, composerStageKey(h.draftScope)), { preserve: true });
  assert.equal(h.counters().navigated, 1);
});

test('discarding editor never discards an uncertain submitted post fence', async () => {
  const h = fixture({ submitted: true }); await h.callback();
  assert.equal(h.store.get(999, `draft:${h.draftScope}`), null);
  assert.deepEqual(h.store.get(999, composerStageKey(h.draftScope)), h.stage);
  assert.equal(h.counters().navigated, 1);
});

test('failed local stage checkpoint leaves draft and shows failure without navigating', async () => {
  const h = fixture({ durable: false }); await h.callback();
  assert.ok(h.store.get(999, `draft:${h.draftScope}`));
  assert.equal(h.counters().navigated, 0); assert.equal(h.counters().discarded, 0);
  assert.match(h.counters().notice, /draft is kept/);
});

for (const change of ['account', 'scope', 'draft', 'unmount']) test(`late discard after ${change} change preserves current draft and never navigates`, async () => {
  const h = fixture(); let release;
  const original = h.composerStages.removeUnsubmitted;
  h.composerStages.removeUnsubmitted = async (...args) => { await new Promise(resolve => { release = resolve; }); return original(...args); };
  const pending = h.callback();
  if (change === 'account') h.nativeSessionBoundary.reset(1000);
  if (change === 'scope') h.scopeRef.current = 'another-scope';
  if (change === 'draft') h.exitFingerprint.current = 'newer-draft';
  if (change === 'unmount') h.exitState.current.mounted = false;
  release(); await pending;
  assert.equal(h.counters().discarded, 0); assert.equal(h.counters().navigated, 0);
  assert.ok(h.store.get(999, `draft:${h.draftScope}`));
});

test('double discard has one cleanup and one navigation', async () => {
  const h = fixture(); await Promise.all([h.callback(), h.callback()]);
  assert.equal(h.counters().discarded, 1); assert.equal(h.counters().navigated, 1);
});
