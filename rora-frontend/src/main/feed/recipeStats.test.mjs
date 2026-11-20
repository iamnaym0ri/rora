import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acknowledgedCount, engagementStar, packetRecipeStats, recipeOf, recipeStatOrder, shareAvailable, verseAccess, verseColour,
  workEngagement, workRecipeStats,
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

test('only a public Verse offers share, in every recipe; an unknown Verse keeps the button', () => {
  for (const verse of [{ visibility: 'invite_only' }, { visibility: 'private' }, { privacy: 'invite_only' }, { joinMode: 'invite_only' }, { join_mode: 'invite_only' }, { inviteOnly: true }]) {
    assert.equal(verseAccess(verse), 'invite_only', JSON.stringify(verse));
    for (const recipe of ['showcase_wall', 'reader', 'aesthetic_club']) {
      const stats = packetRecipeStats(packet(recipe, { verse }));
      assert.equal(stats.shareAvailable, false, `${recipe} ${JSON.stringify(verse)}`);
      assert.equal(stats.inviteOnly, true);
      assert.ok(!recipeStatOrder(stats).includes('share'));
    }
  }
  // Owner, 19 Nov (contract section 6): an unlisted (link-only) Verse offers no share either, in any recipe.
  for (const verse of [{ visibility: 'unlisted' }, { joinMode: 'link' }, { join_mode: 'link' }]) {
    assert.equal(verseAccess(verse), 'restricted', JSON.stringify(verse));
    assert.equal(shareAvailable(verse), false, JSON.stringify(verse));
    for (const recipe of ['showcase_wall', 'reader', 'aesthetic_club']) {
      assert.equal(packetRecipeStats(packet(recipe, { verse })).shareAvailable, false, `${recipe} ${JSON.stringify(verse)}`);
    }
  }
  // The server's admission mode wins over the stored visibility: a first-generation Verse is invite-only.
  assert.equal(verseAccess({ visibility: 'public', join_mode: 'invite_only' }), 'invite_only');
  assert.equal(shareAvailable({ visibility: 'public', join_mode: 'invite_only' }), false);
  assert.equal(shareAvailable({ visibility: 'public', inviteOnly: true }), false);
  assert.equal(shareAvailable({ visibility: 'public', join_mode: 'public' }), true);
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

// ── The server contract (2219k-client-contract.md S1.1, S1.5) ──────────────────────────────────────────────────────
const engaged = (kind, engagement, extra = {}) => ({
  verse: { verseId: 7, recipeKey: kind === 'post' ? 'aesthetic_club' : kind === 'showcase' ? 'showcase_wall' : 'reader', ...(extra.verse || {}) },
  content: { contentId: 41 },
  payload: { engagement: { v: 1, kind, ...engagement }, ...(extra.payload || {}) },
  meta: extra.meta || {},
});

test('engagement first: what a work offers is the engagement\'s, absent keys are not offered', () => {
  const showcase = packetRecipeStats(engaged('showcase', { stars: { count: 12, byMe: true }, comments: { count: 4, enabled: true },
    views: { count: 210 }, shares: { count: 5 }, shareable: true }));
  assert.deepEqual([showcase.recipe, showcase.reaction, showcase.reacted, showcase.reactionCount, showcase.commentCount, showcase.shareCount, showcase.viewCount],
    ['showcase', 'star', true, 12, 4, 5, 210]);
  // No like action is needed: the star posts the existing like route for this post.
  assert.equal(showcase.reactionEndpoint, '/rora/main/feed/posts/41/like');
  assert.deepEqual(recipeStatOrder(showcase), ['star', 'comment', 'share']);

  const reader = packetRecipeStats(engaged('reader', { comments: { count: 2, enabled: false }, views: { count: 9 },
    saves: { count: 3, byMe: true }, shares: { count: 1 }, shareable: true }));
  assert.deepEqual([reader.reaction, reader.reactionEndpoint, reader.commentsAvailable, reader.saved, reader.saveCount, reader.viewCount],
    [null, null, false, true, 3, 9]);
  assert.deepEqual(recipeStatOrder(reader), ['view', 'share', 'save']);

  const post = packetRecipeStats(engaged('post', { likes: { count: 3, byMe: false }, comments: { count: 0, enabled: true }, shares: { count: 0 }, shareable: true }));
  assert.deepEqual([post.recipe, post.reaction, post.reactionCount], ['standard', 'like', 3]);
  assert.deepEqual(recipeStatOrder(post), ['like', 'comment', 'share']);
});

test('shareable:false or shares:null means no share button and no share count, in every recipe', () => {
  for (const kind of ['showcase', 'reader', 'post']) {
    for (const engagement of [{ shares: null, shareable: false }, { shares: null }, { shareable: false, shares: { count: 4 } }, {}]) {
      const stats = packetRecipeStats(engaged(kind, { stars: { count: 0, byMe: false }, likes: { count: 0, byMe: false }, ...engagement }));
      assert.equal(stats.shareAvailable, false, `${kind} ${JSON.stringify(engagement)}`);
      assert.ok(!recipeStatOrder(stats).includes('share'));
    }
  }
  // The engagement overrides a Verse that the older fields called public.
  assert.equal(packetRecipeStats(engaged('showcase', { stars: { count: 1, byMe: false }, shares: null, shareable: false }, { verse: { visibility: 'public' } })).shareAvailable, false);
});

test('this device\'s own updates to the older fields win over the engagement read with the packet', () => {
  // The Joined feed's star toggle writes actions[like] and stats.likeCount; its count read writes stats.
  const packet = engaged('showcase', { stars: { count: 12, byMe: false }, comments: { count: 4, enabled: true } },
    { payload: { stats: { likeCount: 13, commentCount: 6 }, actions: [{ key: 'like', active: true, endpoint: '/rora/main/feed/posts/41/like' }] } });
  const stats = packetRecipeStats(packet);
  assert.deepEqual([stats.reacted, stats.reactionCount, stats.commentCount], [true, 13, 6]);
  // The feed's save toggle writes meta.isSaved.
  const reader = packetRecipeStats(engaged('reader', { saves: { count: 3, byMe: false } }, { meta: { isSaved: true } }));
  assert.equal(reader.saved, true);
});

test('a runtime work\'s own engagement (and its kept raw row) is read before any packet', () => {
  const showcaseWork = { id: '41', viewCount: 2, raw: { engagement: { v: 1, kind: 'showcase', stars: { count: 7, byMe: true },
    comments: { count: 3, enabled: true }, views: { count: 10 }, shares: { count: 2 }, shareable: true } } };
  assert.equal(workEngagement(showcaseWork).kind, 'showcase');
  const stats = workRecipeStats('showcase_wall', showcaseWork);
  assert.deepEqual([stats.reacted, stats.reactionCount, stats.commentCount, stats.shareCount, stats.viewCount], [true, 7, 3, 2, 10]);
  const readerWork = { id: '9', saved: true, discussion: { enabled: true, total: 5 }, rawPost: { engagement: { v: 1, kind: 'reader',
    comments: { count: 4, enabled: true }, views: { count: 30 }, saves: { count: 6, byMe: false }, shares: { count: 1 }, shareable: true } } };
  const reader = workRecipeStats('reader', readerWork);
  // 2.2.19n (owner: N3, one number everywhere): the post's own engagement count, the one the Joined feed shows, comes
  // before the native discussion's total; the saved state the work has now (saved since the count: one more).
  assert.deepEqual([reader.commentCount, reader.viewCount, reader.saved, reader.saveCount, reader.shareCount], [4, 30, true, 7, 1]);
  const withoutEngagementCount = workRecipeStats('reader', { ...readerWork, rawPost: { engagement: { v: 1, kind: 'reader', views: { count: 30 } } } });
  assert.equal(withoutEngagementCount.commentCount, 5, 'the discussion total still stands in when the engagement has no count');
  assert.equal(workEngagement({ id: '1' }), null);
});

test('the like route\'s answer carries the star it set', () => {
  assert.deepEqual(engagementStar({ liked: true, engagement: { v: 1, kind: 'showcase', stars: { count: 8, byMe: true } } }), { reacted: true, count: 8 });
  assert.deepEqual(engagementStar({ engagement: { v: 1, kind: 'post', likes: { count: 2, byMe: false } } }), { reacted: false, count: 2 });
  for (const data of [null, {}, { liked: true }, { engagement: { v: 1, kind: 'reader' } }, { engagement: { v: 1, stars: { count: 'x', byMe: true } } }]) {
    assert.equal(engagementStar(data), null, JSON.stringify(data));
  }
});

test('the colour the server sends (S1.5): value is the shell, scheme picks the ink; null keeps the look', () => {
  assert.deepEqual(verseColour({ colour: { scheme: 'light', value: '#F4EFE4', source: 'reader_shell.readerBackground' } }),
    { background: '#f4efe4', ink: '#000000', tone: 'light' });
  assert.deepEqual(verseColour({ colour: { scheme: 'dark', value: '#0b0b10', source: 'wall_canvas.wallBackground' } }),
    { background: '#0b0b10', ink: '#ffffff', tone: 'dark' });
  // The server's own threshold (0.4) decides a mid tone, not this module's.
  assert.equal(verseColour({ colour: { scheme: 'dark', value: '#8a8a8a' } }).tone, 'dark');
  assert.equal(verseColour({ colour: null }), null);
  assert.equal(verseColour({ colour: { scheme: 'dark', value: 'linear-gradient(red, blue)' } }), null);
});
