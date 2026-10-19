// MAIN-B5 round 2 (C5-2.08, C5-2.09, C5-2.10, C5-2.05): a Verse's card
// engagement, comment access, anonymous Verses, the share card and the Library
// shelves — proved at the API (U10) with isolated fixtures for the owner, a
// member, a non-member friend of the owner, a non-friend, a blocked user, a
// member who left, a dormant persona, a banned member and a signed-out viewer.
// The real services, routes and rules run over in-memory rows; blocks, profile
// visibility, containment and the draft guard are injected. Nothing real is
// read or written.
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, blocks: [], visibility: new Map(), contained: new Set(), emitted: [] }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock('../roraArch/models/blockModel.js', () => ({
  getBidirectionalBlockedIds: async (viewer) => h.blocks.filter(([a, b]) => a === Number(viewer) || b === Number(viewer))
    .map(([a, b]) => (a === Number(viewer) ? b : a)),
  isBlocked: async (a, b) => h.blocks.some(([x, y]) => (x === Number(a) && y === Number(b)) || (x === Number(b) && y === Number(a))),
}));
vi.mock('../roraArch/contracts/profileVisibility.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getEffectiveProfileVisibilityMany: async (ids) => new Map(ids.map((id) => [Number(id), h.visibility.get(Number(id)) || 'public'])),
  canViewUserProfile: async (viewer, target) => ({ allowed: Number(viewer) === Number(target) || (h.visibility.get(Number(target)) || 'public') === 'public'
    || ((h.visibility.get(Number(target)) === 'friends') && h.store.tables.friends.some((f) => f.user_id === Number(target) && f.friend_id === Number(viewer))) }),
}));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({ containedVerseIds: async () => new Set([...h.contained].map(String)) }));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({
  outreachDraftGuard: { filterRows: async (rows) => rows, hidesVerse: async () => false, exclusion: async () => null,
    exclusionForOwner: async () => ({ all: false, ids: [] }) },
  verseIdInList: (ids) => `(${ids.join(',')})`,
}));
vi.mock('../roraArch/contracts/verseMetadataRegistry.js', () => ({
  getAllVerseMetadata: async () => new Map([['aesthetics', { verseKey: 'aesthetics', displayName: 'Aesthetic', description: 'Rora aesthetic' }],
    ['tech', { verseKey: 'tech', displayName: 'Tech', description: 'Rora tech' }]]),
  getVerseMetadata: async () => null,
  getVerseMetadataBatch: async () => [],
  incrementVerseLikeCount: async () => {},
  decrementVerseLikeCount: async () => {},
}));
// Review: exercise the real emitter, with only its durable writer captured.
vi.mock('../roraArch/models/inboxModel.js', () => ({
  createInboxEvent: async (event) => { h.emitted.push(event); return { id: h.emitted.length, ...event }; },
}));
vi.mock('../roraArch/models/identityModel.js', () => ({
  resolveUsernames: async (handles) => handles.map((username) => ({ userId: Number(username.split('_')[1]), username })),
}));
vi.mock('../roraArch/models/settingsModel.js', () => ({ getSettingsRow: async () => ({ settings: {} }) }));
vi.mock('../roraArch/contracts/verseNotificationPreference.js', () => ({ isVerseNotificationEnabled: async () => ({ allowed: true }) }));
vi.mock('../roraArch/services/verseEventService.js', () => ({ recordEventSafe: async () => {} }));
vi.mock('../roraArch/services/recommendationService.js', () => ({ invalidateSnapshotCache: () => {} }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const engagement = await import('../roraArch/services/verseEngagementService.js');
const profileVerses = await import('../roraArch/services/profileVerseLibraryService.js');
const shareCards = await import('../roraArch/services/verseShareCard.js');
const { libraryShelves, LIBRARY_SHELVES } = await import('../roraArch/contracts/librarySections.js');

// Accounts (all synthetic).
const OWNER = 30, MEMBER = 41, FRIEND = 42, STRANGER = 43, BLOCKED = 44, LEFT = 45, DORMANT = 46, BANNED = 47;
// Verses: 303 public Reader (post public), 304 invite-only Channel Hub (post
// friends, the default), 305 public Showcase (post off: anonymous to all),
// 145 first generation (legacy, invite-only), 1 Aesthetic and 2 Tech (Rora's).
const AUDIENCE = { 303: 'public', 304: 'friends', 305: 'self', 145: 'friends' };
// `publication` is the embedded row the profile route's !inner join reads.
const verse = (verse_id, extra) => ({ verse_id, owner_user_id: OWNER, status: 'active', is_predefined: false, template_key: 'aesthetic_club',
  builder_config: { description: `about ${verse_id}`, showcase: { heroImageUrl: `/media/own-${verse_id}.jpg` } },
  publication: [{ audience: AUDIENCE[verse_id], follows_verse_visibility: true, status: 'published' }], ...extra });
function seed() {
  h.blocks = [[OWNER, BLOCKED]]; h.visibility = new Map(); h.contained = new Set(); h.emitted = [];
  h.store = createMemoryTables({
    verses: [
      verse(303, { slug: 'my-liblary', visibility: 'public', compiledName: 'My Library', recipeKey: 'reader' }),
      verse(304, { slug: 'inner-circle', visibility: 'invite_only', compiledName: 'Inner Circle', recipeKey: 'channel_hub' }),
      verse(305, { slug: 'wall', visibility: 'public', compiledName: 'The Wall', recipeKey: 'showcase_wall' }),
      verse(145, { slug: 'spiders', visibility: 'invite_only', compiledName: 'Spiders', recipeKey: null }),
      { verse_id: 1, slug: 'aesthetics', template_key: 'aesthetics', visibility: 'public', status: 'active', is_predefined: true, owner_user_id: null, builder_config: {} },
      { verse_id: 2, slug: 'tech', template_key: 'tech', visibility: 'invite_only', status: 'active', is_predefined: true, owner_user_id: null, builder_config: {} },
    ],
    verse_recipe_instances: [
      { verse_id: 303, recipe_key: 'reader', status: 'active' }, { verse_id: 304, recipe_key: 'channel_hub', status: 'active' },
      { verse_id: 305, recipe_key: 'showcase_wall', status: 'active' },
    ],
    profile_verse_publications: [
      { verse_id: 303, owner_user_id: OWNER, audience: 'public', status: 'published' },
      { verse_id: 304, owner_user_id: OWNER, audience: 'friends', status: 'published' },
      { verse_id: 305, owner_user_id: OWNER, audience: 'self', status: 'published' },
      { verse_id: 145, owner_user_id: OWNER, audience: 'friends', status: 'published' },
    ],
    friends: [{ user_id: OWNER, friend_id: FRIEND }, { user_id: FRIEND, friend_id: OWNER },
      { user_id: OWNER, friend_id: MEMBER }, { user_id: MEMBER, friend_id: OWNER }],
    verse_memberships: [
      ...[303, 304, 305, 145].map((verse_id) => ({ verse_id, user_id: OWNER, role: 'owner', status: 'active' })),
      ...[303, 304, 145].map((verse_id) => ({ verse_id, user_id: MEMBER, role: 'member', status: 'active' })),
      { verse_id: 304, user_id: LEFT, role: 'member', status: 'inactive' },
      { verse_id: 303, user_id: BANNED, role: 'member', status: 'banned' },
    ],
    verse_sub_accounts: [
      { id: 501, user_id: MEMBER, verse_id: 303, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null },
      { id: 502, user_id: LEFT, verse_id: 304, versetype: 'aesthetic_club', deactivated_at: '2026-10-01T00:00:00Z', purge_after: '2026-10-31T00:00:00Z', purged_at: null },
      // A dormant persona whose membership row is gone still counts as joined.
      { id: 503, user_id: DORMANT, verse_id: 304, versetype: 'aesthetic_club', deactivated_at: '2026-10-02T00:00:00Z', purged_at: null },
      // A legacy predefined seat with no verse id (5 such Aesthetic seats live).
      { id: 504, user_id: MEMBER, verse_id: null, versetype: 'tech', deactivated_at: null, purged_at: null },
      { id: 505, user_id: MEMBER, verse_id: 1, versetype: 'aesthetics', deactivated_at: null, purged_at: null },
    ],
    rora: [OWNER, MEMBER, FRIEND, STRANGER, BLOCKED, LEFT, DORMANT, BANNED].map((id) => ({ id, username: `user_${id}`, name: `User ${id}` })),
    user_profiles: [{ user_id: OWNER, profile_picture: null }],
    profile_verse_comments: [
      { id: 9001, verse_id: 304, user_id: MEMBER, parent_comment_id: null, body: 'MEMBER COMMENT', created_at: '2026-10-19T01:00:00Z' },
      { id: 9002, verse_id: 305, user_id: OWNER, parent_comment_id: null, body: 'OWNER SPEAKS', created_at: '2026-10-19T02:00:00Z' },
      { id: 9003, verse_id: 303, user_id: MEMBER, parent_comment_id: null, body: 'PUBLIC CHAT', created_at: '2026-10-19T03:00:00Z' },
    ],
    profile_verse_likes: [{ verse_id: 304, user_id: MEMBER }],
    profile_verse_shares: [{ id: 1, verse_id: 304, user_id: MEMBER, channel: 'internal' }],
    verse_likes: [{ user_id: MEMBER, verse_key: 'aesthetics' }, { user_id: FRIEND, verse_key: 'aesthetics' }],
    verse_engagement_settings: [],
    client_operation_receipts: [],
  }, { rpc: {
    get_profile_verse_engagement_counts: ({ p_verse_ids: ids, p_viewer_user_id: viewer }, t) => ids.map((id) => ({
      verse_id: id,
      like_count: t.profile_verse_likes.filter((r) => r.verse_id === id).length,
      comment_count: t.profile_verse_comments.filter((r) => r.verse_id === id).length,
      share_count: t.profile_verse_shares.filter((r) => r.verse_id === id).length,
      member_count: t.verse_memberships.filter((r) => r.verse_id === id && r.status === 'active').length,
      viewer_liked: t.profile_verse_likes.some((r) => r.verse_id === id && r.user_id === viewer),
    })),
  } });
}
beforeEach(seed);

const app = (viewer) => {
  const a = express(); a.use(express.json());
  a.use((req, _res, next) => { req.session = { user: { id: viewer, username: `user_${viewer}` } }; next(); });
  a.get('/verses/engagement', engagement.getVerseEngagement);
  a.get('/verses/:verseId/comments', profileVerses.listCardComments);
  a.post('/verses/:verseId/comments', profileVerses.createCardComment);
  a.post('/verses/:verseId/like', profileVerses.toggleCardLike);
  a.get('/verses/:verseId/share-card', shareCards.getVerseShareCard);
  a.get('/verses/:verseId/engagement-settings', engagement.getEngagementSettings);
  a.patch('/verses/:verseId/engagement-settings', engagement.updateEngagementSettings);
  a.get('/profile/verses/:verseId/comments', profileVerses.listComments);
  a.post('/profile/verses/:verseId/comments', profileVerses.createComment);
  return a;
};
const engagementFor = async (viewer, ids = '303,304,305,145,1,2') =>
  new Map((await request(app(viewer)).get(`/verses/engagement?ids=${ids}`)).body.items.map((item) => [item.verseId, item]));


// Synthetic sessions, memory-only comments, captured notification writes. No network.
async function settleFanout() { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); }
const recipientEvents = (recipient) => h.emitted.filter(event => event.userId === recipient);
const { listInboxV2, inboxConversationDeps } = await import('../roraArch/services/inboxConversationService.js');
process.env.SESSION_SECRET = 'isolated-review-notification-fixture';
async function deliveredInbox(recipient) {
  const events = recipientEvents(recipient).map((e, index) => ({ id: index+1, user_id: e.userId, actor_id: e.actorId,
    event_type: e.eventType, status: e.status, message: e.message, target_type: e.targetType, target_id: e.targetId,
    parent_type: e.parentType, parent_id: e.parentId, nav_target: e.navTarget, focus_target: e.focusTarget,
    actor_username: e.actorUsername, actor_display_name: e.actorDisplayName, actor_pfp: e.actorPfp,
    body_preview: e.bodyPreview, bucket: 'social', created_at: '2026-10-19T01:00:00Z' }));
  const page = await listInboxV2(recipient, {}, { ...inboxConversationDeps,
    snapshot: async () => ({ events, conversations: [], maxEventId: String(events.length), observedEventIds: events.map(e=>String(e.id)) }),
    users: async ids => h.store.tables.rora.filter(user=>ids.includes(user.id)),
    // These fixture actors are active and have no block with the recipient.
    // Keep the REAL event filter and presenter; identity eligibility is unrelated.
    identityAllowed: async () => true, avatar: async () => null,
  });
  return page.events;
}

describe('Independent review: real notifications obey verse identity and comment access', () => {
  test('R1 hidden owner reply cannot expose owner identity to the parent commenter', async () => {
    h.store.tables.profile_verse_comments.push({ id: 9010, verse_id: 305, user_id: MEMBER,
      parent_comment_id: null, body: 'fixture parent' });
    const result = await request(app(OWNER)).post('/verses/305/comments').send({ body: 'fixture reply', parentCommentId: 9010 });
    expect(result.status).toBe(201);
    await settleFanout();
    const [event] = recipientEvents(MEMBER);
    expect(event).toBeDefined();
    expect(event.navTarget.route).toBe('verse_card');
    expect.soft(event.actorId).not.toBe(OWNER);
    expect.soft(event.actorUsername).not.toBe(`user_${OWNER}`);
    expect.soft(event.actorDisplayName).not.toBe(`user_${OWNER}`);
    expect.soft(event.message).not.toContain(`user_${OWNER}`);
    const [delivered] = await deliveredInbox(MEMBER);
    expect.soft(delivered.actor_id).not.toBe(OWNER);
  });
  test('R1 hidden owner mention cannot expose owner identity', async () => {
    const result = await request(app(OWNER)).post('/verses/305/comments').send({ body: 'hello @user_43' });
    expect(result.status).toBe(201);
    await settleFanout();
    const [event] = recipientEvents(STRANGER);
    expect(event).toBeDefined();
    expect(event.navTarget.route).toBe('verse_card');
    expect.soft(event.actorId).not.toBe(OWNER);
    expect.soft(event.actorUsername).not.toBe(`user_${OWNER}`);
    expect.soft(event.message).not.toContain(`user_${OWNER}`);
    const [delivered] = await deliveredInbox(STRANGER);
    expect.soft(delivered.actor_id).not.toBe(OWNER);
  });
  test.each([
    [304, FRIEND, false, 'invite-only non-member friend'],
    [304, STRANGER, false, 'invite-only non-friend'],
    [145, STRANGER, false, 'first-generation non-member'],
    [303, STRANGER, true, 'public members-only non-member'],
    [303, BLOCKED, false, 'viewer blocked by owner but not by commenting member'],
  ])('R2 %s/%s: counts-only or blocked recipient must not receive comment body (%s, %s)', async (verseId, recipient, membersOnly) => {
    if (membersOnly) h.store.tables.verse_engagement_settings.push({ verse_id: verseId, comments_members_only: true });
    const read = await request(app(recipient)).get(`/verses/${verseId}/comments`);
    expect([200,404]).toContain(read.status);
    if (read.status === 200) expect(read.body.comments).toEqual([]);
    const secret = `PRIVATE COMMENT @user_${recipient}`;
    const result = await request(app(MEMBER)).post(`/verses/${verseId}/comments`).send({ body: secret });
    expect(result.status).toBe(201);
    await settleFanout();
    const delivered = await deliveredInbox(recipient);
    expect(delivered.some(event => event.body_preview?.includes('PRIVATE COMMENT')
      || event.message?.includes('PRIVATE COMMENT'))).toBe(false);
  });
  test('control: public readable comments still notify a non-member and expose an ordinary member actor', async () => {
    const result = await request(app(MEMBER)).post('/verses/303/comments').send({ body: 'PUBLIC COMMENT @user_43' });
    expect(result.status).toBe(201);
    await settleFanout();
    expect(recipientEvents(STRANGER)[0]).toMatchObject({ actorId: MEMBER, actorUsername: `user_${MEMBER}`, bodyPreview: 'PUBLIC COMMENT @user_43' });
  });
  test('control: a block with the commenting actor still suppresses the event', async () => {
    h.blocks.push([MEMBER, STRANGER]);
    const result = await request(app(MEMBER)).post('/verses/303/comments').send({ body: 'PUBLIC COMMENT @user_43' });
    expect(result.status).toBe(201);
    await settleFanout();
    expect(recipientEvents(STRANGER)).toEqual([]);
  });
});
