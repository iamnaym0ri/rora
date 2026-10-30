import test from 'node:test';
import assert from 'node:assert/strict';
import { commentHeldTarget, commentHeldEditTarget, commentHeldItems, heldTextItems, heldTextReceipt, heldOperationResult } from './heldText.js';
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
  ]) {
    const mapped = commentHeldTarget({ endpoint });
    assert.deepEqual({ surface: mapped.surface, target: mapped.target }, { surface, target: { type, id } });
    assert.deepEqual(mapped.context, surface === 'main_comment' ? { postId: id } : surface === 'verse_card_comment' ? { verseId: id } : { verseId: '9999', workId: id });
  }
  assert.equal(commentHeldTarget({ endpoint: '/unknown' }), null);
});
test('comment edit holds use canonical edited ID and exact parent context, including Verse', () => {
  for (const endpoint of ['/rora/main/posts/9998/interaction', '/rora/main/profile/verses/9999/comments',
    '/verses/9999/reader/works/9998/discussion', '/verses/9999/showcase/works/9998/discussion']) {
    const parent = commentHeldTarget({ endpoint }), edit = commentHeldEditTarget(parent, '9997');
    const wire = { ...data, ...edit, kind: 'edit' };
    const held = heldTextReceipt({ status: 202, data: wire }, edit, { ...options, kind: 'edit' });
    assert.equal(held.target.type, parent.surface); assert.equal(held.target.id, '9997');
    assert.deepEqual(commentHeldItems({ ok: true, items: [held] }, parent), [held]);
    for (const change of [{ target: parent.target }, { context: parent.context }, { kind: 'create' }]) {
      assert.throws(() => heldTextReceipt({ status: 202, data: { ...wire, ...change } }, edit, { ...options, kind: 'edit' }));
    }
    assert.throws(() => commentHeldItems({ ok: true, items: [held, held] }, parent));
    const foreign = { ...held, context: Object.fromEntries(Object.entries(held.context).map(([key, value]) => [key, key === 'commentId' ? value : 'other'])) };
    assert.deepEqual(commentHeldItems({ ok: true, items: [foreign, held] }, parent), [held]);
  }
  const reader = commentHeldTarget({ endpoint: '/verses/9999/reader/works/9998/discussion' });
  const held = { ...data, ...reader, kind: 'create', state: 'held', text: 'canary', createdAt: '2026-10-30T12:00:00Z' };
  assert.deepEqual(commentHeldItems({ ok: true, items: [{ ...held, context: { ...held.context, verseId: 'different' } }] }, reader), []);
});
test('root 202 action status is bound to the original operation; decided/malformed statuses cannot confirm it', () => {
  const wire = { ...data, ok: undefined, kind: 'create', state: 'held', operationId: 'operation-a' };
  const normalized = heldOperationResult({ status: 202, data: wire }, 'operation-a');
  assert.equal(normalized.data.ok, true); assert.equal(normalized.reconciled, true); assert.equal(normalized.status, 202);
  for (const change of [{ operationId: 'operation-b' }, { state: 'released' }, { held: false }, { kind: 'delete' }, { heldId: 'invalid' }, { code: 'unknown' }]) {
    assert.throws(() => heldOperationResult({ status: 202, data: { ...wire, ...change } }, 'operation-a'));
  }
  assert.throws(() => heldOperationResult({ status: 200, data: wire }, 'operation-a'));
  assert.deepEqual(heldOperationResult({ status: 200, data: { state: 'committed', result: { comment: { id: 5 } } } }, 'operation-a'), { data: { comment: { id: 5 } }, reconciled: true });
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
