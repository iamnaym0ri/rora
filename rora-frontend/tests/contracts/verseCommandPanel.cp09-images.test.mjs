import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { sourceFunction, stateStore } from './cpSourceHarness.mjs';

const path = 'blocks/features/commandPanelDesignSection.jsx';
const live = { showcase: { heroImageUrl: '/media/live', heroImagePosition: '20% 40%' }, pending: {} };
function reader(responses) {
  const store = stateStore({ current: { hero: { url: '/media/previous' } }, pending: {}, notice: 'Existing outcome' });
  const calls = [];
  const load = sourceFunction(path, 'loadVisuals', { verseId: 71, LOCAL_DESIGN_OUTCOME: {},
    axios: { get: async url => { calls.push(url); const next = responses.shift(); if (next instanceof Error) throw next; return { data: next }; } },
    parsePosition: sourceFunction(path, 'parsePosition', { DEFAULT_POSITION: { x: 50, y: 50 }, clampPosition: value => Number(value) }),
    setLoading: store.set('loading'), setReadError: store.set('readError'), setNotice: store.set('notice'),
    setCurrent: store.set('current'), setPositions: store.set('positions'), setSavedPositions: store.set('savedPositions'), setPendingSlots: store.set('pending'),
  });
  return { ...store, calls, load };
}
for (const status of [503, 404, 403, 429, null]) test(`Image read ${status ?? 'network'} remains unknown until explicit successful retry`, async () => {
  const error = Object.assign(new Error('internal-token-do-not-show'), status ? { response: { status, data: { error: 'internal-token-do-not-show' } } } : {});
  const r = reader([error, error, live]);
  assert.equal(await r.load(), false);
  assert.match(r.state.readError, /could not be loaded/);
  assert.doesNotMatch(r.state.readError, /internal-token|Not set/);
  assert.equal(r.state.loading, false);
  assert.equal(r.state.notice, 'Existing outcome', 'a read failure cannot overwrite an operation outcome');
  assert.equal(r.calls.length, 1, 'no automatic retry');
  assert.equal(await r.load(), false); assert.ok(r.state.readError);
  assert.equal((await r.load()).heroImageUrl, '/media/live');
  assert.equal(r.state.readError, null); assert.equal(r.state.current.hero.url, '/media/live');
  assert.equal(r.calls.length, 3);
});
for (const body of [{}, { showcase: null }, { showcase: [] }, { showcase: 'unknown' }]) test(`Malformed successful read is not an empty set: ${JSON.stringify(body)}`, async () => {
  const r = reader([body]); assert.equal(await r.load(), false); assert.match(r.state.readError, /could not be loaded/);
});
test('An explicit valid empty image envelope is empty, not a read failure', async () => {
  const r = reader([{ showcase: {}, pending: {} }]); await r.load();
  assert.equal(r.state.readError, null); assert.deepEqual(r.state.current, { hero: null, background: null, search: null });
});

const relative = 'rora-frontend/src/commands/commandConfirmation.js';
const confirmationSource = process.env.CP_TEST_SOURCE_REF
  ? execFileSync('git', ['show', `${process.env.CP_TEST_SOURCE_REF}:${relative}`], { encoding: 'utf8' })
  : readFileSync(new URL('../../src/commands/commandConfirmation.js', import.meta.url), 'utf8');
const { confirmDestructive, registerConfirmationHost, VERSE_LIFECYCLE_ACTION, DESTRUCTIVE_ACTION } = await import(`data:text/javascript;base64,${Buffer.from(confirmationSource).toString('base64')}`);
for (const [action, label] of [[VERSE_LIFECYCLE_ACTION.VERSE_LEAVE, 'Leave The long-named community'], [VERSE_LIFECYCLE_ACTION.VERSE_ARCHIVE, 'Archive The long-named community']]) test(`Lifecycle request names its action: ${action}`, async () => {
  let request;
  const release = registerConfirmationHost({ open: value => { request = value; value.resolve(false); }, close() {} });
  try { assert.equal(await confirmDestructive(action, { name: 'The long-named community', confirmLabel: label }), false); assert.equal(request.confirmLabel, label); assert.match(request.prompt, /The long-named community/); }
  finally { release(); }
});
test('Unchanged confirmation callers retain their prior defaults', async () => {
  let request;
  const release = registerConfirmationHost({ open: value => { request = value; value.resolve(false); }, close() {} });
  try { await confirmDestructive(DESTRUCTIVE_ACTION.RESOURCE_DELETE); assert.equal(request.confirmLabel, null); assert.equal(request.cancelLabel, 'Cancel'); }
  finally { release(); }
});
