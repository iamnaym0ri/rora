import test from 'node:test';
import assert from 'node:assert/strict';
import { canReplyToComment, commentAncestors, commentSubtree, commentThreads, flattenComments, mergeComments } from './commentModel.js';
import { createRecoveryStore, RECOVERY_TTL } from '../../platform/recoveryStore.js';
import { acknowledgedShare, mergeRecipients, normalizeRecipientQuery, shareDeliveryState } from './shareDelivery.js';

test('generic reply ancestry remains nested, without rewriting a child target to the root', () => {
  const rows = flattenComments({ interactions: [
    { id: 1, text: 'parent' }, { id: 2, parentCommentId: 1, text: 'child' }, { id: 3, parentCommentId: 2, text: 'grandchild' },
  ] }, false);
  const [root] = commentThreads(rows);
  assert.deepEqual(root.replies.map(row => row.id), ['2']);
  assert.equal(root.replies[0].replies[0].id, '3');
  assert.equal(root.replies[0].replies[0].parentId, 2);
  assert.deepEqual(commentThreads(rows, true)[0].replies.map(row => row.id), ['2']);
  assert.deepEqual([...commentAncestors(rows, 2)], ['2', '1']);
  assert.deepEqual([...commentSubtree(rows, 1)], ['1', '2', '3']);
  assert.deepEqual([...commentSubtree(rows, 2)], ['2', '3']);
});

test('reply projection preserves count and continuation fields and deduplicates acknowledgments', () => {
  const rows = flattenComments({ threads: [{ id: 'root', replyCount: 12, repliesNextCursor: 'cursor', replies: [{ id: 'child', parentId: 'root', text: 'reply' }] }] }, true);
  const [root] = commentThreads(mergeComments(rows, [{ id: 'child', parentId: 'root', text: 'reply', _key: 'pending' }]), true);
  assert.equal(root.replyCount, 12);
  assert.equal(root.repliesNextCursor, 'cursor');
  assert.equal(root.replies.length, 1);
  assert.equal(root.replies[0]._key, 'pending');
  assert.equal(root.replies[0].editedAt, undefined);
});

test('orphan/cyclic generic ancestry never fabricates an authorized root', () => {
  assert.deepEqual(commentThreads([{ id: 'a', parentId: 'b' }, { id: 'b', parentId: 'a' }, { id: 'c', parentId: 'withheld' }]), []);
});

test('withheld or non-visible targets never advertise a new reply; null persona alone is not withheld text', () => {
  assert.equal(canReplyToComment({ author: null, text: 'Permitted text' }), true);
  assert.equal(canReplyToComment(null), false);
  for (const viewerVisibility of ['removed_notice', 'stripped', 'under_review_notice']) assert.equal(canReplyToComment({ _moderation: { viewerVisibility } }), false);
  assert.equal(canReplyToComment({ _moderation: { viewerVisibility: 'own_content', moderationState: 'held' } }), false);
  assert.equal(canReplyToComment({ _moderation: { viewerVisibility: 'full', moderationState: 'visible' } }), true);
});

test('unkeyed mutation evidence survives draft LRU and age; only resolution/session cleanup removes it', () => {
  let raw = null, time = 1000;
  const storage = { getItem: () => raw, setItem: (_, value) => { raw = value; }, removeItem: () => { raw = null; } };
  const store = createRecoveryStore({ storage, now: () => time, maxRows: 2 });
  const intent = { kind: 'edit', id: 'comment', text: 'Exact unresolved edit' };
  assert.equal(store.put(30, 'draft:comment:work:mutations', { comment: intent }, 'mutation'), true);
  for (let i = 0; i < 5; i++) store.put(30, `draft:${i}`, 'Later draft');
  assert.deepEqual(store.get(30, 'draft:comment:work:mutations'), { comment: intent });
  time += RECOVERY_TTL + 1;
  assert.deepEqual(store.get(30, 'draft:comment:work:mutations'), { comment: intent });
  assert.equal(store.get(30, 'draft:4'), null);
  store.retainAccount(28);
  assert.equal(store.get(30, 'draft:comment:work:mutations'), null);
});

test('recipient server order survives deduplication and query normalization never searches only a local page', () => {
  const a = { userId: 8, username: 'z', shareCount: 9 }, b = { userId: 2, username: 'a', shareCount: 1 };
  assert.equal(normalizeRecipientQuery(' @MiXeD_% '), 'mixed_%');
  assert.deepEqual(mergeRecipients([a, b], [{ ...b, username: 'updated' }, { userId: 10, username: 'c' }]).map(row => row.userId), [8, 2, 10]);
  assert.equal(mergeRecipients([], [{ id: 5, username: 'wrong contract' }]).length, 0);
});

test('recipient queries strip every leading @ to match the canonical server query echo', () => {
  for (const [input, expected] of [
    ['@@alice', 'alice'], ['@@@Alice', 'alice'], ['  @@@A_% ', 'a_%'],
    ['@@@', ''], [' a@b ', 'a@b'], [' @Alice ', 'alice'],
  ]) assert.equal(normalizeRecipientQuery(input), expected, input);
});

test('share acknowledgment requires canonical commitment, original recipient and operation; recovered redacted preview still matches receipt', () => {
  const pending = { id: 'op', snapshot: { fields: { friendId: 9, contentId: '100', contentType: 'verse_post' } } };
  const data = { shared: true, committed: true, operationId: 'op', messageId: 30, threadId: 4, deliveredToUserId: 9 };
  assert.deepEqual(acknowledgedShare({ data }, pending), { messageId: '30', threadId: '4' });
  for (const delta of [{ committed: false }, { operationId: 'other' }, { deliveredToUserId: 10 }, { messageId: null }]) assert.equal(acknowledgedShare({ data: { ...data, ...delta } }, pending), null);
  assert.deepEqual(acknowledgedShare({ reconciled: true, data: { threadId: 4, payload: { id: 30, meta: {} } } }, pending), { messageId: '30', threadId: '4' });
  assert.equal(acknowledgedShare({ reconciled: true, data: { payload: { text: 'matching text' } } }, pending), null);
});

test('uncertainty/access loss/expiry/stopping retain durable share evidence and refuse unsafe retry', () => {
  let raw = null, time = 1000;
  const store = createRecoveryStore({ storage: { getItem: () => raw, setItem: (_, value) => { raw = value; } }, now: () => time });
  const operation = { id: 'same-id', state: 'unknown', attempts: 1, at: time, snapshot: { fields: { friendId: 8, contentId: '99', contentType: 'verse_post' } } };
  store.put(30, 'action:share:verse-post:99', operation, 'action');
  assert.equal(shareDeliveryState(operation, time).retry, true);
  for (const extra of [{ stopped: true }, { failureStatus: 403 }, { failureCode: 'operation_expired' }, { state: 'confirmed' }, { committedUnavailable: true }]) assert.equal(shareDeliveryState({ ...operation, ...extra }, time).retry, false);
  time += RECOVERY_TTL + 1;
  assert.deepEqual(store.get(30, 'action:share:verse-post:99'), operation);
  assert.equal(shareDeliveryState(operation, time).retry, false);
});
