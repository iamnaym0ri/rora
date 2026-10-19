import test from 'node:test';
import assert from 'node:assert/strict';
import { profileVerseCommentResource } from './profileVerseCommentResource.js';
import { commentDeliveryState } from '../feed/commentDelivery.js';

test('publication comments keep exact Verse identity, Main author projection and body wire shape', () => {
  const resource = profileVerseCommentResource({ verseId: 88, name: 'Duplicate', recipeKey: 'reader' });
  const other = profileVerseCommentResource({ verseId: 89, name: 'Duplicate', recipeKey: 'reader' });
  assert.notEqual(resource.key, other.key);
  assert.equal(resource.endpoint, '/rora/main/profile/verses/88/comments');
  assert.equal(resource.native, false);
  assert.equal(resource.limit, 2000);
  assert.equal(resource.actionKind, 'profile_verse_comment');
  assert.equal(resource.editKind, 'profile_verse_comment_edit');
  assert.deepEqual(resource.editBody('Changed'), { body: 'Changed' });
  assert.deepEqual(resource.createBody('Reply', '1'), { body: 'Reply', parentCommentId: '1' });
  const row = { id: 2, verseId: 88, parentCommentId: 1, body: 'Reply', userId: 90001, displayName: 'Main author', profilePicture: 'permitted-avatar' };
  const normalized = resource.acknowledge({ comment: row }, { text: 'Reply', parentCommentId: '1' }, { accountId: 90001 });
  assert.equal(normalized.parentId, '1');
  assert.equal(normalized.pfp, row.profilePicture);
  assert.equal(Object.hasOwn(normalized, 'author'), false);
  assert.equal(normalized.displayName, 'Main author');
  for (const delta of [{ verseId: 89 }, { body: 'Different' }, { parentCommentId: 3 }, { userId: 90002 }, { userId: null }, { id: null }, { id: '' }, { id: 'bad' }, { id: true }, { id: ' 2 ' }, { id: -1 }, { id: 1.5 }, { id: Number.MAX_SAFE_INTEGER + 1 }]) {
    assert.throws(() => resource.acknowledge({ comment: { ...row, ...delta } }, { text: 'Reply', parentCommentId: '1' }, { accountId: 90001 }));
  }
  assert.throws(() => resource.acknowledge({ comment: row }, { text: 'Reply', parentCommentId: '1' }));
  assert.equal(resource.readRows({ comments: [row, { ...row, verseId: 89 }] }).length, 1);
  assert.match(resource.readLimitNotice, /may not include every/);
  for (const verseId of [0, -1, '', 'unbound', 1.5]) assert.equal(profileVerseCommentResource({ verseId }), null);
});

test('a publication without a receipt contract never offers resubmission or receipt lookup', () => {
  for (const state of ['sending', 'failed', 'unknown']) for (const stopped of [false, true]) {
    const result = commentDeliveryState({ noReceipt: true, state, stopped });
    assert.equal(result.retry, false);
    assert.equal(result.recover, false);
  }
  assert.deepEqual(Object.entries(commentDeliveryState({ noReceipt: true, state: 'confirmed' })).filter(([key]) => key !== 'label'), [['retry', false], ['recover', true]]);
});
