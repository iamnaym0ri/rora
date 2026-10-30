import test from 'node:test';
import assert from 'node:assert/strict';
import { commentHeldTarget, heldTextItems, heldTextReceipt } from './heldText.js';
const scope = commentHeldTarget({ endpoint: '/rora/main/feed/posts/9998/interaction' });
const data = { ok: true, code: 'content_held', held: true, heldId: 'e28da941-a63c-48df-87c0-ae48eec968bb', ...scope };
const options = { text: 'zqxv-canary-hold', now: () => new Date('2026-10-29T12:00:00Z') };
test('only the shared comment endpoints map to the published held target kinds', () => {
  for (const [endpoint, surface, type, id] of [
    ['/rora/main/feed/posts/9998/interaction', 'main_comment', 'post', '9998'],
    ['/rora/main/profile/verses/9999/comments', 'verse_card_comment', 'verse_card', '9999'],
    ['/rora/main/verses/9999/comments', 'verse_card_comment', 'verse_card', '9999'],
    ['/verses/9999/reader/works/9998/discussion', 'reader_comment', 'reader_work', '9998'],
    ['/verses/9999/showcase/works/9998/discussion', 'showcase_comment', 'showcase_work', '9998'],
  ]) assert.deepEqual(commentHeldTarget({ endpoint }), { surface, target: { type, id } });
  assert.equal(commentHeldTarget({ endpoint: '/unknown' }), null);
});
test('held acknowledgement is scoped, typed and uses submitted text and a fixed link', () => {
  const held = heldTextReceipt({ status: 202, data: { ...data, message: '<script>', guidelinesPath: 'https://wrong.invalid', text: 'wrong' } }, scope, options);
  assert.equal(held.text, options.text); assert.equal(held.kind, 'create');
  assert.equal(held.createdAt, '2026-10-29T12:00:00.000Z');
  assert.equal(held.guidelinesPath, undefined); assert.equal(held.message, undefined);
  for (const change of [{ ok: false }, { held: false }, { heldId: 'bad' }, { surface: 'main_dm' }, { target: { type: 'post', id: 'other' } }]) {
    assert.throws(() => heldTextReceipt({ status: 202, data: { ...data, ...change } }, scope, options));
  }
  for (const status of [200, 201, undefined, 503]) assert.throws(() => heldTextReceipt({ status, data }, scope, options));
  assert.equal(heldTextReceipt({ status: 201, data: { comment: {} } }, scope, options), null);
});
test('an operation receipt can restore a hold without inventing a second POST', () => {
  for (const status of [undefined, 200, 202]) assert.equal(heldTextReceipt({ status, data }, scope, { ...options, recovered: true }).heldId, data.heldId);
  assert.throws(() => heldTextReceipt({ status: 503, data }, scope, { ...options, recovered: true }));
});
test('own held reads reject mixed scopes, decided rows, duplicate IDs and malformed bodies', () => {
  const item = heldTextReceipt({ status: 202, data }, scope, options);
  assert.deepEqual(heldTextItems({ ok: true, items: [item] }, scope), [item]);
  assert.deepEqual(heldTextItems({ ok: true, items: [] }, scope), []);
  for (const change of [{ state: 'released' }, { kind: 'delete' }, { text: null }, { createdAt: null }, { target: { type: 'post', id: 'other' } }]) assert.throws(() => heldTextItems({ ok: true, items: [{ ...item, ...change }] }, scope));
  assert.throws(() => heldTextItems({ ok: true, items: [item, item] }, scope));
  assert.throws(() => heldTextItems({ ok: true, items: Array(51).fill(item) }, scope));
  assert.throws(() => heldTextItems({ items: [] }, scope));
});
