// MAIN-B5 round 2 (C5-2.08.3, C5-2.09; iMac review #417 R1, R2): Verse-comment
// notifications obey the recipient's comment access and the Verse's anonymity,
// when written AND when read. Real routes, the real reply/mention emitters
// (only the durable inbox writer is captured) and the real inbox v2 filter and
// presenter and v1 read, over in-memory rows. Fixture structure follows the
// iMac's reproduction probe (docs/reports/main-batch5/ios/review-server-8fd1c40c/).
// Nothing real is read, written or sent.
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, blocks: [], emitted: [], v1Events: [] }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock('../roraArch/models/blockModel.js', () => ({
  getBidirectionalBlockedIds: async (viewer) => h.blocks.filter(([a, b]) => a === Number(viewer) || b === Number(viewer))
    .map(([a, b]) => (a === Number(viewer) ? b : a)),
  isBlocked: async (a, b) => h.blocks.some(([x, y]) => (x === Number(a) && y === Number(b)) || (x === Number(b) && y === Number(a))),
}));
vi.mock('../roraArch/contracts/profileVisibility.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getEffectiveProfileVisibilityMany: async (ids) => new Map(ids.map((id) => [Number(id), 'public'])),
  canViewUserProfile: async () => ({ allowed: true }),
}));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({ containedVerseIds: async () => new Set() }));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({
  outreachDraftGuard: { filterRows: async (rows) => rows, hidesVerse: async () => false, exclusion: async () => null,
    exclusionForOwner: async () => ({ all: false, ids: [] }) },
  verseIdInList: (ids) => `(${ids.join(',')})`,
}));
vi.mock('../roraArch/contracts/verseMetadataRegistry.js', () => ({
  getAllVerseMetadata: async () => new Map(), getVerseMetadata: async () => null, getVerseMetadataBatch: async () => [],
  incrementVerseLikeCount: async () => {}, decrementVerseLikeCount: async () => {},
}));
vi.mock('../roraArch/models/inboxModel.js', async (importOriginal) => ({
  ...(await importOriginal()),
  createInboxEvent: async (event) => { h.emitted.push(event); return { id: h.emitted.length, ...event }; },
  getInboxEvents: async () => ({ events: h.v1Events, hasMore: false, nextCursor: null }),
}));
vi.mock('../roraArch/models/identityModel.js', async (importOriginal) => ({
  ...(await importOriginal()),
  resolveUsernames: async (handles) => handles.map((username) => ({ userId: Number(username.split('_')[1]), username })),
}));
vi.mock('../roraArch/models/settingsModel.js', async (importOriginal) => ({ ...(await importOriginal()), getSettingsRow: async () => ({ settings: {} }) }));
vi.mock('../roraArch/contracts/verseNotificationPreference.js', () => ({ isVerseNotificationEnabled: async () => ({ allowed: true }) }));
vi.mock('../roraArch/services/verseEventService.js', () => ({ recordEventSafe: async () => {} }));
vi.mock('../roraArch/services/recommendationService.js', () => ({ invalidateSnapshotCache: () => {} }));

process.env.SESSION_SECRET = 'isolated-notification-privacy-fixture';
const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const profileVerses = await import('../roraArch/services/profileVerseLibraryService.js');
const { listInboxV2, inboxConversationDeps } = await import('../roraArch/services/inboxConversationService.js');
const { getInbox } = await import('../roraArch/services/inboxService.js');

const OWNER = 30, MEMBER = 41, FRIEND = 42, STRANGER = 43, BLOCKED = 44, FRIEND_MEMBER = 48;
const AUDIENCE = { 303: 'public', 304: 'friends', 305: 'self', 145: 'friends' };
const verse = (verse_id, extra) => ({ verse_id, owner_user_id: OWNER, status: 'active', is_predefined: false, template_key: 'aesthetic_club',
  builder_config: {}, publication: [{ audience: AUDIENCE[verse_id], follows_verse_visibility: true, status: 'published' }], ...extra });
function seed() {
  h.blocks = [[OWNER, BLOCKED]]; h.emitted = []; h.v1Events = [];
  h.store = createMemoryTables({
    verses: [
      verse(303, { slug: 'my-liblary', visibility: 'public', compiledName: 'My Library', recipeKey: 'reader' }),
      verse(304, { slug: 'inner-circle', visibility: 'invite_only', compiledName: 'Inner Circle', recipeKey: 'channel_hub' }),
      verse(305, { slug: 'wall', visibility: 'public', compiledName: 'The Wall', recipeKey: 'showcase_wall' }),
      verse(145, { slug: 'spiders', visibility: 'invite_only', compiledName: 'Spiders', recipeKey: null }),
    ],
    verse_recipe_instances: [],
    profile_verse_publications: Object.entries(AUDIENCE).map(([id, audience]) => ({ verse_id: Number(id), owner_user_id: OWNER, audience, status: 'published' })),
    friends: [{ user_id: OWNER, friend_id: FRIEND }, { user_id: FRIEND, friend_id: OWNER },
      { user_id: OWNER, friend_id: FRIEND_MEMBER }, { user_id: FRIEND_MEMBER, friend_id: OWNER }],
    verse_memberships: [
      ...[303, 304, 305, 145].map((verse_id) => ({ verse_id, user_id: OWNER, role: 'owner', status: 'active' })),
      ...[303, 304, 145].map((verse_id) => ({ verse_id, user_id: MEMBER, role: 'member', status: 'active' })),
      { verse_id: 304, user_id: FRIEND_MEMBER, role: 'member', status: 'active' },
    ],
    verse_sub_accounts: [],
    rora: [OWNER, MEMBER, FRIEND, STRANGER, BLOCKED, FRIEND_MEMBER].map((id) => ({ id, username: `user_${id}`, name: `User ${id}` })),
    user_profiles: [],
    profile_verse_comments: [
      { id: 9010, verse_id: 305, user_id: MEMBER, parent_comment_id: null, body: 'member parent on 305' },
      { id: 9011, verse_id: 304, user_id: FRIEND_MEMBER, parent_comment_id: null, body: 'friend member parent on 304' },
    ],
    verse_engagement_settings: [{ verse_id: 305, comments_members_only: false, anonymous_name: 'Night Owl', anonymous_picture: null }],
    client_operation_receipts: [],
  }, { rpc: {} });
}
beforeEach(seed);

const app = (viewer) => {
  const a = express(); a.use(express.json());
  a.use((req, _res, next) => { req.session = { user: { id: viewer, username: `user_${viewer}`, name: `User ${viewer}` } }; next(); });
  a.post('/verses/:verseId/comments', profileVerses.createCardComment);
  a.get('/verses/:verseId/comments', profileVerses.listCardComments);
  return a;
};
const settle = async () => { for (let i = 0; i < 10; i += 1) await new Promise((resolve) => setImmediate(resolve)); };
const written = (recipient) => h.emitted.filter((event) => event.userId === recipient);
const row = (e, i) => ({ id: i + 1, user_id: e.userId, actor_id: e.actorId, event_type: e.eventType, status: 'unread', message: e.message,
  target_type: e.targetType, target_id: e.targetId, parent_type: e.parentType, parent_id: e.parentId, nav_target: e.navTarget,
  focus_target: e.focusTarget, actor_username: e.actorUsername, actor_display_name: e.actorDisplayName, actor_pfp: e.actorPfp,
  body_preview: e.bodyPreview, bucket: 'social', created_at: '2026-10-19T01:00:00Z' });
async function inboxV2(recipient, events) {
  const rows = events.map(row);
  return (await listInboxV2(recipient, {}, { ...inboxConversationDeps,
    snapshot: async () => ({ events: rows, conversations: [], maxEventId: String(rows.length), observedEventIds: rows.map((r) => String(r.id)) }),
    users: async (ids) => h.store.tables.rora.filter((user) => ids.includes(user.id)),
    identityAllowed: async () => true, avatar: async () => null,
  })).events;
}
async function inboxV1(recipient, events) {
  h.v1Events = events.map(row);
  const res = { statusCode: 0, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  await getInbox({ user: { id: recipient }, query: {} }, res);
  return res.body.events;
}
const leaksOwner = (value) => /user_30|User 30|"actor_id":30|"actorId":30|"userId":30|"profileUserId":30/.test(JSON.stringify(value));

describe('R1: a hidden owner is the anonymous author in the whole notification', () => {
  test('reply by the owner on an anonymous Verse: written and delivered (v2 and v1) without the owner', async () => {
    expect((await request(app(OWNER)).post('/verses/305/comments').send({ body: 'owner reply', parentCommentId: 9010 })).status).toBe(201);
    await settle();
    const [event] = written(MEMBER);
    expect(event).toMatchObject({ eventType: 'verse_post_reply', actorId: null, actorUsername: 'Night Owl', actorDisplayName: 'Night Owl',
      navTarget: { route: 'verse_card', anonymousActor: true } });
    expect(event.message).toMatch(/^Night Owl replied to your comment/);
    expect(leaksOwner(event)).toBe(false);
    const [v2] = await inboxV2(MEMBER, written(MEMBER));
    expect(v2).toMatchObject({ actor_id: null, actor_username: 'Night Owl', identityState: 'anonymous' });
    expect(leaksOwner(v2)).toBe(false);
    const [v1] = await inboxV1(MEMBER, written(MEMBER));
    expect(v1).toMatchObject({ actor_id: null, actor_username: 'Night Owl' });
    expect(leaksOwner(v1)).toBe(false);
  });

  test('mention by the owner on an anonymous Verse', async () => {
    expect((await request(app(OWNER)).post('/verses/305/comments').send({ body: 'hello @user_43' })).status).toBe(201);
    await settle();
    const [event] = written(STRANGER);
    expect(event).toMatchObject({ eventType: 'mention', actorId: null, actorUsername: 'Night Owl', navTarget: { route: 'verse_card' } });
    expect(leaksOwner(event)).toBe(false);
    expect(leaksOwner(await inboxV2(STRANGER, written(STRANGER)))).toBe(false);
  });

  test('control: inside the post audience the owner is the owner (a friend who is a member, friends-only post)', async () => {
    expect((await request(app(OWNER)).post('/verses/304/comments').send({ body: 'owner reply', parentCommentId: 9011 })).status).toBe(201);
    await settle();
    expect(written(FRIEND_MEMBER)[0]).toMatchObject({ actorId: OWNER, actorUsername: `user_${OWNER}`, navTarget: { route: 'profile_verse', userId: OWNER } });
    expect((await inboxV2(FRIEND_MEMBER, written(FRIEND_MEMBER)))[0]).toMatchObject({ actor_id: OWNER, identityState: 'available' });
  });

  test('read-time: an event written BEFORE the fix (real owner, profile link) is projected anonymous on read', async () => {
    const legacy = { userId: MEMBER, actorId: OWNER, eventType: 'verse_post_reply', message: '@user_30 replied to your comment on The Wall: "x"',
      targetType: 'verse_post', targetId: '305', parentType: 'verse_post', parentId: '305',
      navTarget: { route: 'profile_verse', verseId: 305, userId: OWNER, commentId: '1' },
      focusTarget: { surface: 'profile_verse', profileUserId: OWNER, entityId: '305' },
      actorUsername: 'user_30', actorDisplayName: 'User 30', actorPfp: null, bodyPreview: 'x' };
    for (const delivered of [await inboxV2(MEMBER, [legacy]), await inboxV1(MEMBER, [legacy])]) {
      expect(delivered).toHaveLength(1);
      expect(delivered[0].message).toBe('Night Owl replied to your comment on The Wall: "x"');
      expect(delivered[0].nav_target).toMatchObject({ route: 'verse_card', verseId: 305 });
      expect(leaksOwner(delivered[0])).toBe(false);
    }
  });
});

describe('R2: no comment text reaches someone who may not read the comments', () => {
  test.each([
    [304, FRIEND, false, 'invite-only, non-member friend'],
    [304, STRANGER, false, 'invite-only, non-friend'],
    [145, STRANGER, false, 'first generation, non-member'],
    [303, STRANGER, true, 'public with members-only on, non-member'],
    [303, BLOCKED, false, 'blocked by the owner, not by the commenter'],
  ])('Verse %s → user %s (%s, members-only %s)', async (verseId, recipient, membersOnly) => {
    if (membersOnly) h.store.tables.verse_engagement_settings.push({ verse_id: verseId, comments_members_only: true });
    const read = await request(app(recipient)).get(`/verses/${verseId}/comments`);
    expect(read.status === 404 || (read.status === 200 && read.body.comments.length === 0)).toBe(true);
    expect((await request(app(MEMBER)).post(`/verses/${verseId}/comments`).send({ body: `PRIVATE COMMENT @user_${recipient}` })).status).toBe(201);
    await settle();
    expect(written(recipient)).toEqual([]);
    // Even an event that slipped through (written earlier) is withheld on read.
    const stale = { userId: recipient, actorId: MEMBER, eventType: 'mention', message: 'user_41 mentioned you: "PRIVATE COMMENT"',
      targetType: 'verse_post', targetId: String(verseId), navTarget: { route: 'profile_verse', verseId }, bodyPreview: 'PRIVATE COMMENT' };
    expect(await inboxV2(recipient, [stale])).toEqual([]);
    expect(await inboxV1(recipient, [stale])).toEqual([]);
  });

  test('read-time: turning on members-only later withholds an earlier readable mention', async () => {
    expect((await request(app(MEMBER)).post('/verses/303/comments').send({ body: 'PUBLIC COMMENT @user_43' })).status).toBe(201);
    await settle();
    expect(written(STRANGER)).toHaveLength(1);
    expect(await inboxV2(STRANGER, written(STRANGER))).toHaveLength(1);
    h.store.tables.verse_engagement_settings.push({ verse_id: 303, comments_members_only: true });
    expect(await inboxV2(STRANGER, written(STRANGER))).toEqual([]);
  });

  test('controls: a readable public mention keeps its ordinary member actor and text; a block with the commenter still suppresses', async () => {
    expect((await request(app(MEMBER)).post('/verses/303/comments').send({ body: 'PUBLIC COMMENT @user_43' })).status).toBe(201);
    await settle();
    expect(written(STRANGER)[0]).toMatchObject({ actorId: MEMBER, actorUsername: `user_${MEMBER}`, bodyPreview: 'PUBLIC COMMENT @user_43' });
    expect((await inboxV2(STRANGER, written(STRANGER)))[0]).toMatchObject({ actor_id: MEMBER, body_preview: 'PUBLIC COMMENT @user_43' });
    h.emitted = []; h.blocks.push([MEMBER, STRANGER]);
    expect((await request(app(MEMBER)).post('/verses/303/comments').send({ body: 'PUBLIC COMMENT @user_43' })).status).toBe(201);
    await settle();
    expect(written(STRANGER)).toEqual([]);
  });
});
