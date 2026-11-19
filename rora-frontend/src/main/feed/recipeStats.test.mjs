import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acknowledgedCount, packetRecipeStats, recipeOf, recipeStatOrder, shareAvailable, verseAccess, verseColour,
  workRecipeStats,
} from './recipeStats.js';

// Run: node --test src/main/feed/recipeStats.test.mjs

const packet = (recipeKey, { stats = {}, like = { key: 'like', active: false, endpoint: '/rora/main/feed/posts/41/like' }, verse = {}, extra = {}, meta = {}, capabilities } = {}) => ({
  packetId: `x:verse_post:41`,
  verse: { verseId: 7, recipeKey, ...verse },
  content: { contentId: 41 },
  payload: {
    stats, actions: like ? [like, { key: 'comment' }, { key: 'share' }] : [], extra: { feedPresentation: { recipeKey }, ...extra },
    ...(capabilities ? { capabilities } : {}),
  },
  meta,
});

test('recipe keys map to the three stat arrangements', () => {
  assert.equal(recipeOf('showcase_wall'), 'showcase');
  assert.equal(recipeOf('Reader'), 'reader');
  for (const key of ['aesthetic_club', 'aesthetics', 'collection_atlas', '', null]) assert.equal(recipeOf(key), 'standard');
});

test("Showcase's star is the like: same counter, same endpoint, a server starCount read first", () => {
  const stats = packetRecipeStats(packet('showcase_wall', { stats: { likeCount: 12, commentCount: 3, shareCount: 2 }, like: { key: 'like', active: true, endpoint: '/rora/main/feed/posts/41/like' } }));
  assert.equal(stats.reaction, 'star');
  assert.equal(stats.reacted, true);
  assert.equal(stats.reactionCount, 12);
  assert.equal(stats.reactionEndpoint, '/rora/main/feed/posts/41/like');
  assert.equal(packetRecipeStats(packet('showcase_wall', { stats: { starCount: 15, likeCount: 12 } })).reactionCount, 15);
  assert.deepEqual(recipeStatOrder(stats), ['star', 'comment', 'share']);
});

test('Reader has no like or star: view, comment while the discussion is on, share, save', () => {
  const on = packetRecipeStats(packet('reader', { stats: { likeCount: 9, viewCount: 1200, saveCount: 4, shareCount: 1, commentCount: 2 }, extra: { recipeContent: { discussionEnabled: true } }, meta: { isSaved: true } }));
  assert.equal(on.reaction, null);
  assert.equal(on.viewCount, 1200);
  assert.equal(on.saved, true);
  assert.equal(on.saveCount, 4);
  assert.deepEqual(recipeStatOrder(on), ['view', 'comment', 'share', 'save']);
  const off = packetRecipeStats(packet('reader', { extra: { recipeContent: { discussionEnabled: false } } }));
  assert.equal(off.commentsAvailable, false);
  assert.deepEqual(recipeStatOrder(off), ['view', 'share', 'save']);
  // The server's own flag, when it sends one, wins.
  assert.equal(packetRecipeStats(packet('reader', { stats: { discussionEnabled: true }, extra: { recipeContent: { discussionEnabled: false } } })).commentsAvailable, true);
});

test('other recipes keep heart, comment and share', () => {
  const stats = packetRecipeStats(packet('aesthetic_club', { stats: { like_count: '5', comment_count: 1 } }));
  assert.equal(stats.reaction, 'like');
  assert.equal(stats.reactionCount, 5);
  assert.equal(stats.commentCount, 1);
  assert.deepEqual(recipeStatOrder(stats), ['like', 'comment', 'share']);
});

test('no recipe offers share in an invite-only Verse; Showcase and Reader share public Verses only; an unknown Verse keeps the button', () => {
  for (const verse of [{ visibility: 'invite_only' }, { visibility: 'private' }, { privacy: 'invite_only' }, { joinMode: 'invite_only' }, { join_mode: 'invite_only' }, { inviteOnly: true }]) {
    assert.equal(verseAccess(verse), 'invite_only', JSON.stringify(verse));
    for (const recipe of ['showcase_wall', 'reader', 'aesthetic_club']) {
      const stats = packetRecipeStats(packet(recipe, { verse }));
      assert.equal(stats.shareAvailable, false, `${recipe} ${JSON.stringify(verse)}`);
      assert.equal(stats.inviteOnly, true);
      assert.ok(!recipeStatOrder(stats).includes('share'));
    }
  }
  // Showcase and Reader share public Verses only; other recipes lose share only in an invite-only Verse.
  assert.equal(shareAvailable({ visibility: 'unlisted' }, null, { publicOnly: true }), false);
  assert.equal(shareAvailable({ joinMode: 'link' }, null, { publicOnly: true }), false);
  assert.equal(shareAvailable({ visibility: 'unlisted' }), true);
  for (const recipe of ['showcase_wall', 'reader']) assert.equal(packetRecipeStats(packet(recipe, { verse: { visibility: 'unlisted' } })).shareAvailable, false, recipe);
  assert.equal(packetRecipeStats(packet('aesthetic_club', { verse: { visibility: 'unlisted' } })).shareAvailable, true);
  assert.equal(shareAvailable({ visibility: 'public' }), true);
  assert.equal(shareAvailable({}), true);
  assert.equal(shareAvailable(null), true);
  // A server capability decides before any visibility field.
  assert.equal(shareAvailable({ visibility: 'public' }, { canShare: false }), false);
  assert.equal(packetRecipeStats(packet('reader', { capabilities: { canShare: false } })).shareAvailable, false);
});

test('a share made from this card is added to its count until the next count read', () => {
  assert.equal(packetRecipeStats(packet('showcase_wall', { stats: { shareCount: 2 } }), { shareIncrement: 1 }).shareCount, 3);
  assert.equal(packetRecipeStats(packet('showcase_wall', { stats: { shareCount: 2 } }), { shareIncrement: -4 }).shareCount, 2);
});

test('missing or broken numbers are zeros', () => {
  const stats = packetRecipeStats(packet('reader', { stats: { viewCount: 'x', saveCount: -3, shareCount: null } }));
  assert.equal(stats.viewCount, 0);
  assert.equal(stats.saveCount, 0);
  assert.equal(stats.shareCount, 0);
  assert.equal(packetRecipeStats(null).reactionCount, 0);
});

test('a saved count follows the viewer\'s own save after it was counted', () => {
  assert.equal(acknowledgedCount(4, false, true), 5);
  assert.equal(acknowledgedCount(4, true, false), 3);
  assert.equal(acknowledgedCount(4, true, true), 4);
  assert.equal(acknowledgedCount(0, true, false), 0);
});

test('inside a Verse: the work projection where it is the authority, the packet for the rest', () => {
  const showcaseWork = { id: '41', viewCount: 90, raw: {} };
  const read = packet('showcase_wall', { stats: { likeCount: 3, commentCount: 2, shareCount: 1, viewCount: 80 }, like: { key: 'like', active: true, endpoint: '/rora/main/feed/posts/41/like' } });
  const stats = workRecipeStats('showcase_wall', showcaseWork, read);
  assert.deepEqual([stats.reacted, stats.reactionCount, stats.commentCount, stats.shareCount, stats.viewCount], [true, 3, 2, 1, 90]);
  // Before (or without) the packet the star still works through the like route, and the counts come from the work.
  const alone = workRecipeStats('showcase_wall', { id: '41', viewCount: 5, raw: { stats: { starCount: 7 }, starredByMe: true } });
  assert.deepEqual([alone.reacted, alone.reactionCount, alone.reactionEndpoint, alone.viewCount], [true, 7, '/rora/main/feed/posts/41/like', 5]);
  assert.equal(workRecipeStats('showcase_wall', { id: 'draft' }).reactionEndpoint, null);

  const readerWork = { id: '41', saved: true, discussion: { enabled: true, total: 6 }, rawPost: {} };
  const readerRead = packet('reader', { stats: { viewCount: 1500, saveCount: 2, shareCount: 4, commentCount: 1 }, meta: { isSaved: false } });
  const reader = workRecipeStats('reader', readerWork, readerRead);
  // The native discussion's own total, the projection's saved state, the packet's views and shares; the viewer
  // saved after the packet was read, so the save count includes them.
  assert.deepEqual([reader.commentCount, reader.saved, reader.saveCount, reader.viewCount, reader.shareCount], [6, true, 3, 1500, 4]);
});

test('the Verse colour: hex in, a light or dark tone and a readable ink out', () => {
  assert.deepEqual(verseColour({ colour: '#FFF' }), { background: '#ffffff', ink: '#000000', tone: 'light' });
  assert.deepEqual(verseColour({ color: '#000000' }), { background: '#000000', ink: '#ffffff', tone: 'dark' });
  assert.deepEqual(verseColour({ colour: { background: '#f4efe4', ink: '#2b2118' } }), { background: '#f4efe4', ink: '#2b2118', tone: 'light' });
  assert.equal(verseColour({ colour: '#0b0a09' }).tone, 'dark');
  for (const verse of [{}, null, { colour: 'red' }, { colour: 'url(x)' }, { colour: '#12345' }, { colour: { background: 'rgb(0,0,0)' } }]) assert.equal(verseColour(verse), null);
});
