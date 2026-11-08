import test from 'node:test';
import assert from 'node:assert/strict';
import { isFeedPostId, isLocalPostId, localPostRequest } from './postIdentity.js';
import { legacyCommentScope } from '../platform/legacyVerseComments.js';
import { ownsVersePostingOutcome } from '../platform/verseRequestOutcome.js';
test('post identity does not coerce native work UUIDs or local projections into feed IDs', () => {
  for (const id of ['local:abc', 'seed:7', 'abcdefab-1234-1234-1234-abcdefabcdef', '1e3', 0, -1, NaN, '9007199254740993']) assert.equal(isFeedPostId(id), false);
  assert.equal(isFeedPostId('501'), true); assert.equal(isLocalPostId('local:abc'), true);
  assert.equal(legacyCommentScope({ postId: 'local:abc', verseType: 'aesthetics' }), null);
});
test('temporary post coordinates cannot reach feed events, item reads, reactions, comments, saves, shares or reports', () => {
  for (const config of [
    { url: '/verses/feed/event', data: { postId: 'local:abc' } },
    { url: '/verses/feed/event', data: { postId: NaN } },
    { url: '/verses/feed/item', params: { postId: 'local:abc' } },
    { url: '/verses/feed/item?postId=local%3Aabc' },
    { baseURL: '/api', url: '/verses/feed/item', params: { postId: 'local:abc' } },
    { url: '/verses/posts/local%3Aabc/comments' },
    { url: '/verses/posts/local:abc/like' },
    { url: '/verses/aesthetic/posts/local%3Aabc' },
    { url: '/verses/boards/7/items/local%3Aabc' },
    { url: '/verses/boards/7/items', data: { postId: 'local:abc' } },
    { url: '/rora/main/share', data: JSON.stringify({ type: 'verse_post', id: 'local:abc' }) },
    { url: '/moderation/report', data: { subjectType: 'post', subjectId: 'local:abc' } },
  ]) assert.equal(localPostRequest(config), true, JSON.stringify(config));
});
test('canonical, native-work, seed and unrelated text contracts remain unchanged', () => {
  for (const config of [
    { url: '/verses/feed/event', data: { postId: 501 } },
    { url: '/verses/feed/seed-event', data: { assetId: 'seed:7' } },
    { url: '/verses/1/reader/works/abcdef-1234/comments' },
    { url: '/rora/main/messages', data: { text: 'local:abc' } },
    { url: '/verses/aesthetic/posts/create', data: { meta: { caption: 'local:abc' } } },
  ]) assert.equal(localPostRequest(config), false, JSON.stringify(config));
});

test('only the submitted Verse create owns the global failure notice', () => {
  assert.equal(ownsVersePostingOutcome({ roraLocalPostOutcome: true, method: 'post' }, '/verses/aesthetic/posts/create'), true);
  for (const [config, path] of [[{ method: 'post' }, '/verses/aesthetic/posts/create'],
    [{ roraLocalPostOutcome: true, method: 'get' }, '/verses/aesthetic/posts/create'],
    [{ roraLocalPostOutcome: true, method: 'post' }, '/rora/main/content'],
    [{ roraLocalPostOutcome: true, method: 'post' }, '/verses/aesthetic/posts/uploads/id/0']]) {
    assert.equal(ownsVersePostingOutcome(config, path), false);
  }
});
