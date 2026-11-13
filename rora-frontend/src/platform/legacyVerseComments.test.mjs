import test from 'node:test';
import assert from 'node:assert/strict';
import { legacyCommentScope, legacyCommentReceipt, legacyCommentItems, legacyComposerAction } from './legacyVerseComments.js';
const scope = legacyCommentScope({ postId: 41, verseType: 'AESTHETICS', verseId: 81 });
const heldId = '11111111-1111-4111-8111-111111111111';
const item = { ...scope, heldId, kind: 'create', state: 'held', text: 'zqxv-canary-hold', createdAt: '2026-10-30T12:00:00Z', committed: null };
const ack = data => ({ status: 202, data: { ...item, ok: true, held: true, code: 'content_held', ...data } });
const input = { text: item.text };
test('explicit instance and predefined contexts match server .6 route context', () => {
  assert.deepEqual(scope.context, { verseType: 'aesthetics', verseId: '81', postId: '41' });
  assert.deepEqual(legacyCommentScope({ postId: 41, verseType: 'aesthetics' }).context, { verseType: 'aesthetics', postId: '41' });
  assert.equal(legacyCommentScope({ postId: 41 }), null);
  assert.equal(legacyCommentScope({ verseType: 'aesthetics' }), null);
});
test('create receipt retains review state without a delivery claim', () => {
  assert.equal(legacyCommentReceipt(ack(), scope, input).committed, null);
});
for (const [name, change] of Object.entries({ instance: { context: { ...scope.context, verseId: '82' } },
  post: { context: { ...scope.context, postId: '42' } }, archetype: { context: { ...scope.context, verseType: 'tech' } },
  target: { target: { type: 'verse_post', id: '42' } }, kind: { kind: 'edit' },
  reply: { context: { ...scope.context, parentCommentId: '99' } },
  edit: { context: { ...scope.context, commentId: '99' } }, committed: { committed: true }, malformed: { heldId: 'bad' } })) {
  test(`wrong ${name} cannot clear a submitted draft`, () => assert.throws(() => legacyCommentReceipt(ack(change), scope, input)));
}
test('reply ACK must match parent and own list groups replies with the post', () => {
  const reply = { ...item, context: { ...scope.context, parentCommentId: '11' } };
  assert.equal(legacyCommentReceipt(ack(reply), scope, { ...input, parentId: 11 }).context.parentCommentId, '11');
  assert.throws(() => legacyCommentReceipt(ack(reply), scope, { ...input, parentId: 12 }));
  assert.equal(legacyCommentItems({ ok: true, items: [reply] }, scope).length, 1);
});
test('edit ACK and own read match both canonical comment and parent post', () => {
  const edit = { ...item, kind: 'edit', target: { type: 'verse_comment', id: '11' }, context: { ...scope.context, commentId: '11' } };
  assert.equal(legacyCommentReceipt(ack(edit), scope, { ...input, commentId: 11 }).kind, 'edit');
  assert.throws(() => legacyCommentReceipt(ack(edit), scope, { ...input, commentId: 12 }));
  assert.equal(legacyCommentItems({ ok: true, items: [edit] }, scope)[0].target.id, '11');
});
test('cross-post and cross-instance reads are excluded; duplicate records rejected', () => {
  assert.deepEqual(legacyCommentItems({ ok: true, items: [{ ...item, context: { ...scope.context, postId: '42' } }] }, scope), []);
  assert.deepEqual(legacyCommentItems({ ok: true, items: [item] }, legacyCommentScope({ postId: 41, verseType: 'aesthetics' })), []);
  assert.throws(() => legacyCommentItems({ ok: true, items: [item, item] }, scope));
});
test('predefined ACK cannot accept a custom instance omitted by its request', () => {
  assert.throws(() => legacyCommentReceipt(ack(), legacyCommentScope({ postId: 41, verseType: 'aesthetics' }), input));
});
test('normal create/edit keep original comment envelope, arbitrary 202/empty responses stay unknown', () => {
  assert.equal(legacyCommentReceipt({ status: 200, data: { comment: { id: 11 } } }, scope, input), null);
  assert.equal(legacyCommentReceipt({ status: 200, data: { comment: { id: 11 } } }, scope, { ...input, commentId: 11 }), null);
  for (const response of [{ status: 202, data: {} }, { status: 200, data: {} }, { status: 200, data: { held: true, comment: { id: 11 } } }])
    assert.throws(() => legacyCommentReceipt(response, scope, input));
  assert.throws(() => legacyCommentReceipt({ status: 200, data: { comment: { id: 12 } } }, scope, { ...input, commentId: 11 }));
});

test('2.2.17 item 10: sending while editing saves the edit and never creates a comment', () => {
  assert.deepEqual(legacyComposerAction({ editing: { id: 11, text: ' fixed typo ' }, text: 'unsent new comment' }),
    { kind: 'edit', commentId: '11', text: 'fixed typo' });
  assert.deepEqual(legacyComposerAction({ editing: null, text: ' hello ' }), { kind: 'create', text: 'hello' });
  assert.equal(legacyComposerAction({ editing: { id: 0, text: 'x' }, text: '' }).kind, 'edit');
});
