import test from 'node:test';
import assert from 'node:assert/strict';
import { mainProfileHeldReceipt, mainProfileHeldItems, mainProfileHeldScope, mainProfileHeldStatus } from './profileHeldSave.js';
const scope = mainProfileHeldScope(999), heldId = '7a060ac8-8091-4a5d-8f72-57a7df7657e1';
const wire = { ok: true, code: 'content_held', held: true, heldId, ...scope, heldFields: ['bio'], notApplied: ['pfpUrl', 'bannerUrl', 'backgroundUrl', 'user'] };
const makeForm = (extra = {}) => {
  const form = new FormData();
  for (const [key, value] of Object.entries({ user: JSON.stringify({ id: 999 }), bio: 'zqxv-canary-hold', pfpUrl: '/fixture.png', bannerUrl: '', backgroundUrl: '', ...extra })) form.append(key, value);
  return form;
};
test('Main profile holds identify only the bio; image URL changes remain unsubmitted to release', () => {
  const item = mainProfileHeldReceipt({ status: 202, data: { ...wire, message: 'untrusted', guidelinesPath: 'https://wrong.invalid' } }, 999, makeForm());
  assert.deepEqual(item.heldFields, ['bio']); assert.deepEqual(item.notApplied, ['pfpUrl', 'bannerUrl', 'backgroundUrl', 'user']);
  assert.equal(item.text, 'zqxv-canary-hold'); assert.equal(item.state, 'held'); assert.equal(item.message, undefined);
  assert.deepEqual(mainProfileHeldItems({ ok: true, items: [item] }, scope), [item]);
});
test('incomplete .4 metadata, empty clears, unknown fields and ambiguous receipts keep the draft', () => {
  for (const change of [{ heldFields: [] }, { heldFields: ['bio', 'name'] }, { notApplied: [] }, { notApplied: ['pfpUrl', 'pfpUrl'] },
    { notApplied: ['secret'] }, { target: { type: 'profile', id: '998' } }, { surface: 'verse_profile' }, { code: 'held_text_released' }]) {
    assert.throws(() => mainProfileHeldReceipt({ status: 202, data: { ...wire, ...change } }, 999, makeForm()));
  }
  const cleared = makeForm({ pfpUrl: '' });
  assert.throws(() => mainProfileHeldReceipt({ status: 202, data: { ...wire, notApplied: [] } }, 999, cleared, { pfpUrl: '/old.png' }));
  const valid = mainProfileHeldReceipt({ status: 202, data: wire }, 999, cleared, { pfpUrl: '/old.png' });
  assert.deepEqual(valid.notApplied, ['pfpUrl', 'bannerUrl', 'backgroundUrl', 'user']);
  assert.throws(() => mainProfileHeldReceipt({ status: 202, data: {} }, 999, makeForm()));
  assert.throws(() => mainProfileHeldReceipt({ status: 200, data: wire }, 999, makeForm()));
});
test('a response cannot silently drop locally selected media or report a hold as a normal save', () => {
  const form = makeForm(); form.append('pfp', new Blob(['benign'], { type: 'image/png' }), 'shape.png');
  assert.throws(() => mainProfileHeldReceipt({ status: 202, data: wire }, 999, form));
  assert.equal(mainProfileHeldReceipt({ status: 200, data: { ok: true } }, 999, makeForm()), null);
  assert.throws(() => mainProfileHeldReceipt({ status: 200, data: { code: 'held_text_released', committed: true } }, 999, makeForm()));
});
test('own item status matches profile and held ID; terminal responses trigger reads, never fabricated updates', () => {
  const item = mainProfileHeldReceipt({ status: 202, data: wire }, 999, makeForm());
  assert.deepEqual(mainProfileHeldStatus({ ok: true, item }, scope, heldId), item);
  for (const state of ['released', 'refused', 'release_failed', 'expired', 'cancelled', 'unresolved']) {
    assert.equal(mainProfileHeldStatus({ ok: true, item: { ...item, state, text: undefined, heldFields: [], notApplied: [] } }, scope, heldId), null);
  }
  for (const change of [{ heldId: 'wrong' }, { target: { type: 'profile', id: '998' } }, { state: 'unknown' }, { heldFields: [] }]) {
    assert.throws(() => mainProfileHeldStatus({ ok: true, item: { ...item, ...change } }, scope, heldId));
  }
  assert.throws(() => mainProfileHeldItems({ ok: true, items: [{ ...item, heldFields: [] }] }, scope));
  assert.throws(() => mainProfileHeldItems({ ok: true, items: [item, item] }, scope));
});
