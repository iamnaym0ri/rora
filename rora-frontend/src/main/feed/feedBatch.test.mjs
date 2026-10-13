import test from 'node:test';
import assert from 'node:assert/strict';
import { sheetRelease } from '../mobile/sheetGesture.js';
import { readFriendsReturn, rememberFriendsReturn, forgetFriendsReturn } from './friendsReturn.js';
import { acknowledgedComment, commentResource, commentThreads, flattenComments, mergeComments, shouldSendComment } from './commentModel.js';

test('a fast tap, an opposite swipe, and a reversed drag keep the sheet open', () => {
  assert.equal(sheetRelease({ distance: -6, velocity: -1, direction: 'up' }), false);
  assert.equal(sheetRelease({ distance: 110, velocity: .8, direction: 'up' }), false);
  assert.equal(sheetRelease({ distance: -95, velocity: .6, direction: 'up' }), false);
  assert.equal(sheetRelease({ distance: 95, velocity: -.6 }), false);
});
test('deliberate distance or a short flick dismisses toward the correct edge', () => {
  assert.equal(sheetRelease({ distance: -95, direction: 'up' }), true);
  assert.equal(sheetRelease({ distance: -35, velocity: -.7, direction: 'up' }), true);
  assert.equal(sheetRelease({ distance: 95 }), true);
  assert.equal(sheetRelease({ distance: 35, velocity: .7 }), true);
  assert.equal(sheetRelease({ distance: 35, velocity: 0 }), false);
});
test('Friends return is scoped to its route/session; explicit close retires both Back paths', () => {
  let active = true;
  const snapshot = { current: () => active, scrollTop: 238, expandedFriendId: 6 };
  rememberFriendsReturn('route:A', snapshot);
  rememberFriendsReturn('return:A', snapshot);
  assert.equal(readFriendsReturn('route:B'), null);
  assert.equal(readFriendsReturn('route:A')?.scrollTop, 238);
  assert.equal(readFriendsReturn('return:A')?.expandedFriendId, 6);
  forgetFriendsReturn('route:A', 'return:A');
  assert.equal(readFriendsReturn('route:A'), null);
  assert.equal(readFriendsReturn('return:A'), null);
  rememberFriendsReturn('route:A', snapshot);
  active = false;
  assert.equal(readFriendsReturn('route:A'), null);
  rememberFriendsReturn('route:A', snapshot);
  active = true;
  assert.equal(readFriendsReturn('route:A'), null);
});

test('native comment identity uses the exact Verse instance and canonical work, never the display title', () => {
  const packet = { verse: { verseId: 21, verseName: 'Same name', recipeKey: 'reader' }, content: { contentId: 'work-a' } };
  const a = commentResource(packet);
  const b = commentResource({ ...packet, verse: { ...packet.verse, verseId: 22 } });
  assert.equal(a.endpoint, '/verses/21/reader/works/work-a/discussion');
  assert.notEqual(a.key, b.key);
  assert.equal(a.reliable, true);
  assert.equal(commentResource({ ...packet, verse: { recipeKey: 'reader' } }), null);
});

test('native recovery matches work/text/parent and never substitutes a Main persona', () => {
  const resource = { workId: '41', native: true };
  const fields = { text: 'kept reply', parentId: '9' };
  const interaction = { id: 12, postId: 41, text: 'kept reply', parentCommentId: 9, username: 'main-handle', pfp: 'main-avatar', canManage: true };
  const row = acknowledgedComment({ interaction }, resource, fields, true);
  assert.equal(row.author, null);
  assert.equal(row.canManage, false);
  assert.equal(row.username, undefined);
  assert.equal(row.pfp, undefined);
  for (const changed of [{ postId: 42 }, { text: 'different' }, { parentCommentId: 10 }]) {
    assert.throws(() => acknowledgedComment({ interaction: { ...interaction, ...changed } }, resource, fields, true), /could not be matched/);
  }
});
test('IME, Safari 229 and immediate composition-end Enter do not submit; ordinary Enter does', () => {
  const enter = { key: 'Enter', timeStamp: 150 };
  assert.equal(shouldSendComment(enter, false), true);
  assert.equal(shouldSendComment({ ...enter, shiftKey: true }, false), false);
  assert.equal(shouldSendComment(enter, true), false);
  assert.equal(shouldSendComment({ ...enter, nativeEvent: { isComposing: true } }, false), false);
  assert.equal(shouldSendComment({ ...enter, keyCode: 229 }, false), false);
  assert.equal(shouldSendComment(enter, false, 130), false);
  assert.equal(shouldSendComment({ ...enter, timeStamp: 200 }, false, 130), true);
});
test('thread merge deduplicates server IDs and preserves native root/reply ordering and permissions', () => {
  const fetched = flattenComments({ threads: [
    { id: 2, text: 'new root', createdAt: '2026-10-13', canManage: false, author: null, replies: [{ id: 3, parentId: 2, text: 'reply', createdAt: '2026-10-14' }] },
    { id: 1, text: 'older root', createdAt: '2026-10-12' },
  ] }, true);
  const ack = { id: '2', text: 'new root', createdAt: '2026-10-13', _key: 'pending-original' };
  const merged = mergeComments(fetched, [ack], [ack]);
  const native = commentThreads(merged, true);
  assert.equal(merged.length, 3);
  assert.deepEqual(native.map(row => row.id), ['2', '1']);
  assert.equal(native[0].replies[0].id, '3');
  assert.equal(native[0].canManage, false);
  assert.equal(native[0].author, null);
  assert.equal(native[0]._key, 'pending-original');
  assert.deepEqual(commentThreads(merged, false).map(row => row.id), ['1', '2']);
});
