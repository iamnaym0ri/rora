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

const h = vi.hoisted(() => ({ store: null, blocks: [], visibility: new Map(), contained: new Set(), emitted: [], events: [], metadataFailure: false, admitted: null, uploaded: null }));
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
  incrementVerseLikeCount: async () => { if (h.metadataFailure) throw new Error('fixture_cache_failed'); },
  decrementVerseLikeCount: async () => { if (h.metadataFailure) throw new Error('fixture_cache_failed'); },
}));
vi.mock('../roraArch/services/inboxService.js', () => ({
  emitVersePostLiked: async (event) => { h.emitted.push(['liked', event]); },
  emitVersePostUnliked: async () => {},
  emitVersePostCommented: async (event) => { h.emitted.push(['commented', event]); return []; },
  emitMentionsFromText: async () => [],
}));
vi.mock('../roraArch/services/verseEventService.js', () => ({ recordEventSafe: async (...args) => { h.events.push(args); } }));
// C5-2.09.3 (D10): the media-safety admission is recorded, not performed.
vi.mock('../shared/mediaUpload.js', () => ({ uploadToBucket: async ({ folder }) => { h.uploaded = folder;
  return { publicUrl: 'https://api.rorasocial.com/media/v1/o/anon-ref', objectKey: `${folder}/x.jpg`, bucket: 'rora-media' }; } }));
vi.mock('../shared/mediaAdmission.js', async (importOriginal) => ({ ...(await importOriginal()), assertMediaAdmissionReady: async () => 'enforce' }));
vi.mock('../shared/mediaWorkerDispatch.js', () => ({ requestMediaWorkerDispatch: () => {} }));
vi.mock('../roraArch/services/mediaReleaseDrainer.js', () => ({ noteMediaAdmissionPending: () => {} }));
vi.mock('../roraArch/models/mediaAdmissionModel.js', () => ({
  admitSlotMedia: async (args) => { h.admitted = args; return { id: 'adm-1', state: 'checking', admitted_at: '2026-10-19T00:00:00Z', subject_type: args.subjectType, subject_id: args.subjectId }; },
  latestAdmissions: async (_type, ids) => new Map(h.admitted ? ids.map((id) => [id, { id: 'adm-1', state: 'checking', admitted_at: '2026-10-19T00:00:00Z' }]) : []),
}));
vi.mock('../roraArch/services/recommendationService.js', () => ({ invalidateSnapshotCache: () => {} }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const engagement = await import('../roraArch/services/verseEngagementService.js');
const profileVerses = await import('../roraArch/services/profileVerseLibraryService.js');
const verseLikes = await import('../roraArch/services/verseLikeService.js');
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
  h.blocks = [[OWNER, BLOCKED]]; h.visibility = new Map(); h.contained = new Set(); h.emitted = []; h.events = []; h.metadataFailure = false;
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
  a.post('/profile/verses/:verseId/like', profileVerses.toggleLike);
  a.post('/verses/like', verseLikes.toggleVerseLike);
  a.get('/verses/:verseId/share-card', shareCards.getVerseShareCard);
  a.get('/verses/:verseId/engagement-settings', engagement.getEngagementSettings);
  a.patch('/verses/:verseId/engagement-settings', engagement.updateEngagementSettings);
  a.get('/profile/verses/:verseId/comments', profileVerses.listComments);
  a.post('/profile/verses/:verseId/comments', profileVerses.createComment);
  return a;
};
const engagementFor = async (viewer, ids = '303,304,305,145,1,2') =>
  new Map((await request(app(viewer)).get(`/verses/engagement?ids=${ids}`)).body.items.map((item) => [item.verseId, item]));

describe('C5-2.08.3 pure rule: who reads and who writes comments', () => {
  test.each([
    [{ everJoined: true }, 'read_write'],
    [{ everJoined: true, inviteOnly: true, membersOnly: true }, 'read_write'],
    [{ everJoined: true, banned: true }, 'read_only'],
    [{ everJoined: true, banned: true, inviteOnly: true }, 'counts_only'],
    [{}, 'read_only'],
    [{ membersOnly: true }, 'counts_only'],
    [{ inviteOnly: true }, 'counts_only'],
  ])('%j → %s', (facts, access) => expect(engagement.commentAccessFor(facts)).toBe(access));

  test('anonymous to a viewer outside the post audience, default or chosen', () => {
    const published = (audience) => ({ audience, status: 'published' });
    expect(engagement.postVisibleTo({ publication: published('public'), profileVisibility: 'public' })).toBe(true);
    expect(engagement.postVisibleTo({ publication: published('friends'), profileVisibility: 'public' })).toBe(false);
    expect(engagement.postVisibleTo({ publication: published('friends'), profileVisibility: 'public', isFriend: true })).toBe(true);
    expect(engagement.postVisibleTo({ publication: published('self'), profileVisibility: 'public', isFriend: true })).toBe(false);
    expect(engagement.postVisibleTo({ publication: { audience: 'public', status: 'hidden' }, profileVisibility: 'public' })).toBe(false);
    expect(engagement.postVisibleTo({ publication: published('public'), profileVisibility: 'private' })).toBe(false);
    expect(engagement.postVisibleTo({ publication: published('public'), profileVisibility: 'public', blocked: true })).toBe(false);
    expect(engagement.postVisibleTo({ isOwner: true })).toBe(true);
  });
});

describe('C5-2.08 / 2.09 GET /verses/engagement, per viewer (U10)', () => {
  test('owner: real author, read-write everywhere, owner tools; pencil only while hidden from someone', async () => {
    const rows = await engagementFor(OWNER);
    expect(rows.get(304)).toMatchObject({ anonymous: false, author: { kind: 'owner', userId: OWNER, username: `user_${OWNER}` },
      viewer: { isOwner: true, commentAccess: 'read_write' }, stats: { likeCount: 1, commentCount: 1, shareCount: 1, memberCount: 2 } });
    expect(rows.get(304).ownerTools.anonymousAuthor).toEqual({ name: null, picture: null, displayedName: 'username', editable: true });
    expect(rows.get(303).ownerTools.anonymousAuthor.editable).toBe(false);
    expect(rows.get(1)).toMatchObject({ isRoraVerse: true, author: { kind: 'rora', username: 'Rora', tappable: false } });
  });

  test('member (a friend of the owner): reads and writes; sees the owner where the post reaches them', async () => {
    const rows = await engagementFor(MEMBER);
    for (const id of [303, 304, 145]) expect(rows.get(id).viewer).toMatchObject({ commentAccess: 'read_write', canWriteComments: true, activeMember: true });
    expect(rows.get(304).author).toMatchObject({ kind: 'owner', userId: OWNER });
    // The post on 305 is off: anonymous to everyone but the owner.
    expect(rows.get(305)).toMatchObject({ anonymous: true, author: { kind: 'anonymous', userId: null, username: 'username', profilePath: null, tappable: false } });
    // A legacy predefined seat with no verse id counts as joined.
    expect(rows.get(2).viewer.commentAccess).toBe('read_write');
    expect(rows.get(1).stats).toMatchObject({ likeCount: 2, viewerLiked: true });
  });

  test('non-member friend of the owner: reads public comments only; invite-only and first generation are counts only', async () => {
    const rows = await engagementFor(FRIEND);
    expect(rows.get(303).viewer).toMatchObject({ commentAccess: 'read_only', canReadComments: true, canWriteComments: false, canLike: true, canShare: true });
    expect(rows.get(304).viewer.commentAccess).toBe('counts_only');
    expect(rows.get(145).viewer.commentAccess).toBe('counts_only');
    expect(rows.get(2).viewer.commentAccess).toBe('counts_only');
    // A friend is inside the invite-only post's default audience: not anonymous.
    expect(rows.get(304)).toMatchObject({ anonymous: false, author: { kind: 'owner', userId: OWNER } });
  });

  test('non-friend: the invite-only Verse is anonymous (friends-only post by default); no owner identity anywhere in the reply', async () => {
    const response = await request(app(STRANGER)).get('/verses/engagement?ids=304,305,145');
    const rows = new Map(response.body.items.map((item) => [item.verseId, item]));
    expect(rows.get(304)).toMatchObject({ anonymous: true, author: { kind: 'anonymous', username: 'username', userId: null } });
    expect(rows.get(304).stats).toMatchObject({ likeCount: 1, commentCount: 1, shareCount: 1 });
    expect(rows.get(304).ownerTools).toBeUndefined();
    expect(JSON.stringify(response.body)).not.toMatch(new RegExp(`user_${OWNER}|User ${OWNER}|"userId":${OWNER}`));
  });

  test('blocked user: the owner\'s Verses are not returned at all; Rora\'s still are', async () => {
    const response = await request(app(BLOCKED)).get('/verses/engagement?ids=303,304,1');
    expect(response.body.items.map((item) => item.verseId)).toEqual([1]);
    expect(JSON.stringify(response.body)).not.toContain(`user_${OWNER}`);
  });

  test('left, dormant and banned: ever joined writes; a ban ends it', async () => {
    expect((await engagementFor(LEFT, '304')).get(304).viewer.commentAccess).toBe('read_write');
    expect((await engagementFor(DORMANT, '304')).get(304).viewer.commentAccess).toBe('read_write');
    expect((await engagementFor(BANNED, '303')).get(303).viewer.commentAccess).toBe('read_only');
  });

  test('ids are bounded and validated; a contained Verse is hidden from non-members', async () => {
    expect((await request(app(MEMBER)).get('/verses/engagement?ids=')).status).toBe(400);
    expect((await request(app(MEMBER)).get('/verses/engagement?ids=1,x')).status).toBe(400);
    expect((await request(app(MEMBER)).get(`/verses/engagement?ids=${Array.from({ length: 51 }, (_, i) => i + 1).join(',')}`)).status).toBe(400);
    h.contained.add(303);
    expect((await engagementFor(FRIEND, '303')).has(303)).toBe(false);
    expect((await engagementFor(MEMBER, '303')).has(303)).toBe(true);
  });

  test('a page costs a fixed number of reads, whatever the number of Verses (no per-row N+1)', async () => {
    const reads = vi.spyOn(h.store.client, 'from');
    await engagement.loadVerseCards([303], STRANGER);
    const one = reads.mock.calls.length;
    reads.mockClear();
    await engagement.loadVerseCards([303, 304, 305, 145], STRANGER);
    expect(reads.mock.calls.length).toBe(one);
    reads.mockRestore();
  });
});

describe('C5-2.08.3 comments from the card and the profile post read the same rows', () => {
  test('public Verse: a non-member reads; only someone who ever joined writes', async () => {
    const read = await request(app(STRANGER)).get('/verses/303/comments');
    expect(read.body).toMatchObject({ commentAccess: 'read_only' });
    expect(read.body.comments.map((c) => c.body)).toEqual(['PUBLIC CHAT']);
    const refused = await request(app(STRANGER)).post('/verses/303/comments').send({ body: 'hi' });
    expect(refused.status).toBe(403); expect(refused.body.code).toBe('verse_comment_join_required');
    const banned = await request(app(BANNED)).post('/verses/303/comments').send({ body: 'hi' });
    expect(banned.status).toBe(403); expect(banned.body.code).toBe('verse_comment_not_allowed');
    expect(h.store.tables.profile_verse_comments).toHaveLength(3);
  });

  test('invite-only: counts only for a non-member friend, through the card AND the profile post (no comment text sent)', async () => {
    for (const path of ['/verses/304/comments', '/profile/verses/304/comments']) {
      const response = await request(app(FRIEND)).get(path);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ comments: [], commentAccess: 'counts_only', commentCount: 1 });
    }
    expect((await request(app(FRIEND)).post('/profile/verses/304/comments').send({ body: 'hi' })).status).toBe(403);
  });

  test('a member who left writes on the card; the comment is the same row the profile post lists', async () => {
    const created = await request(app(LEFT)).post('/verses/304/comments').send({ body: 'still here' });
    expect(created.status).toBe(201);
    const onProfile = await request(app(MEMBER)).get('/profile/verses/304/comments');
    expect(onProfile.body.comments.map((c) => c.body)).toEqual(['MEMBER COMMENT', 'still here']);
    expect(h.emitted.find(([kind]) => kind === 'commented')[1]).toMatchObject({ verseId: 304, ownerUserId: OWNER });
  });

  test('members-only setting: one switch; non-members of a public Verse drop to counts only', async () => {
    const patched = await request(app(OWNER)).patch('/verses/303/engagement-settings').send({ commentsMembersOnly: true });
    expect(patched.status).toBe(200); expect(patched.body.commentsMembersOnly).toBe(true);
    expect((await request(app(STRANGER)).get('/verses/303/comments')).body).toEqual({ comments: [], commentAccess: 'counts_only', commentCount: 1 });
    expect((await request(app(MEMBER)).get('/profile/verses/303/comments')).body.commentAccess).toBe('read_write');
    expect((await engagementFor(STRANGER, '303')).get(303).commentsMembersOnly).toBe(true);
    expect((await request(app(OWNER)).get('/verses/303/engagement-settings')).body.commentsMembersOnly).toBe(true);
  });

  test('anonymous Verse: the owner\'s own comment carries the anonymous author, never the owner', async () => {
    const response = await request(app(STRANGER)).get('/verses/305/comments');
    expect(response.body.comments).toEqual([expect.objectContaining({ body: 'OWNER SPEAKS', userId: null, username: 'username',
      displayName: 'username', isAuthor: true, anonymousAuthor: true })]);
    expect(JSON.stringify(response.body)).not.toContain(`user_${OWNER}`);
    // The owner sees their own account.
    expect((await request(app(OWNER)).get('/verses/305/comments')).body.comments[0]).toMatchObject({ userId: OWNER, username: `user_${OWNER}` });
  });

  test('Rora\'s own Verse: comments live in the same store and notify no owner', async () => {
    const created = await request(app(MEMBER)).post('/verses/1/comments').send({ body: 'rora!' });
    expect(created.status).toBe(201);
    expect(h.store.tables.profile_verse_comments.at(-1)).toMatchObject({ verse_id: 1, user_id: MEMBER });
    expect(h.emitted.find(([kind]) => kind === 'commented')[1].ownerUserId).toBeNull();
  });
});

describe('C5-2.08.2 likes: one store per Verse kind; anyone who sees the card', () => {
  test('a non-member friend likes an invite-only card (profile_verse_likes); the blocked user cannot', async () => {
    const liked = await request(app(FRIEND)).post('/verses/304/like');
    expect(liked.body).toEqual({ liked: true, likeCount: 2 });
    expect((await request(app(BLOCKED)).post('/verses/304/like')).status).toBe(404);
  });
  test('Rora\'s own Verse keeps verse_likes, keyed by template', async () => {
    const liked = await request(app(STRANGER)).post('/verses/1/like');
    expect(liked.body).toEqual({ liked: true, likeCount: 3 });
    expect(h.store.tables.profile_verse_likes.some((r) => r.verse_id === 1)).toBe(false);
  });
});

describe('C5-2.09.3 the owner edits the anonymous author', () => {
  test('owner only; 1–30 characters; null returns to "username"; others get 404', async () => {
    expect((await request(app(FRIEND)).patch('/verses/304/engagement-settings').send({ anonymousName: 'x' })).status).toBe(404);
    expect((await request(app(OWNER)).patch('/verses/304/engagement-settings').send({ anonymousName: 'x'.repeat(31) })).status).toBe(400);
    expect((await request(app(OWNER)).patch('/verses/304/engagement-settings').send({})).status).toBe(400);
    expect((await request(app(OWNER)).patch('/verses/304/engagement-settings').send({ commentsMembersOnly: 'yes' })).status).toBe(400);
    const saved = await request(app(OWNER)).patch('/verses/304/engagement-settings').send({ anonymousName: '  Night   Owl ' });
    expect(saved.body.anonymousAuthor).toMatchObject({ name: 'Night Owl', displayedName: 'Night Owl', editable: true });
    expect((await engagementFor(STRANGER, '304')).get(304).author).toMatchObject({ kind: 'anonymous', username: 'Night Owl', displayName: 'Night Owl' });
    await request(app(OWNER)).patch('/verses/304/engagement-settings').send({ anonymousName: null });
    expect((await engagementFor(STRANGER, '304')).get(304).author.username).toBe('username');
    expect((await request(app(OWNER)).patch('/verses/1/engagement-settings').send({ commentsMembersOnly: true })).status).toBe(404);
  });
});

describe('C5-2.09.3 (D10) the anonymous author\'s picture goes through media safety', () => {
  const upload = (viewer, file) => { const a = express();
    a.use((req, _res, next) => { req.session = { user: { id: viewer } }; req.file = file; next(); });
    a.post('/verses/:verseId/anonymous-author/picture', engagement.uploadAnonymousAuthorPicture); return a; };
  const image = { mimetype: 'image/jpeg', originalname: 'me.jpg', size: 1000, buffer: Buffer.from('jpeg') };
  beforeEach(() => { h.admitted = null; h.uploaded = null; });

  test('the owner\'s picture is staged and admitted as a verse_visual slot targeting anonymous_picture; it is pending, not shown', async () => {
    const response = await request(upload(OWNER, image)).post('/verses/304/anonymous-author/picture');
    expect(response.status).toBe(202);
    expect(h.uploaded).toBe(`users/${OWNER}/verse-anonymous/304`);
    expect(h.admitted).toMatchObject({ subjectType: 'verse_visual', subjectId: '304:anonymous_picture', ownerUserId: OWNER,
      pendingTarget: { table: 'verse_engagement_settings', key: { verse_id: 304 }, column: 'anonymous_picture' } });
    expect(response.body.pendingPicture).toBeTruthy();
    expect(response.body.anonymousAuthor.picture).toBeNull(); // nothing shows until moderation releases it
    expect((await engagementFor(STRANGER, '304')).get(304).author.profilePicture).toBeNull();
    expect((await request(app(OWNER)).get('/verses/304/engagement-settings')).body.pendingPicture).toBeTruthy();
  });
  test('owner only, an image only, a file required', async () => {
    expect((await request(upload(FRIEND, image)).post('/verses/304/anonymous-author/picture')).status).toBe(404);
    expect((await request(upload(OWNER, image)).post('/verses/1/anonymous-author/picture')).status).toBe(404);
    expect((await request(upload(OWNER, null)).post('/verses/304/anonymous-author/picture')).status).toBe(400);
    expect((await request(upload(OWNER, { ...image, mimetype: 'application/pdf' })).post('/verses/304/anonymous-author/picture')).status).toBeGreaterThanOrEqual(400);
    expect(h.admitted).toBeNull();
  });
  test('once released (the database installs it), every viewer the Verse is anonymous to sees the picture', async () => {
    h.store.tables.verse_engagement_settings.push({ verse_id: 304, comments_members_only: false, anonymous_name: null,
      anonymous_picture: 'https://api.rorasocial.com/media/v1/o/anon-ref' });
    expect((await engagementFor(STRANGER, '304')).get(304).author).toMatchObject({ kind: 'anonymous', profilePicture: 'https://api.rorasocial.com/media/v1/o/anon-ref' });
  });
});

describe('C5-2.05 the Verse share card, as each viewer may see it', () => {
  test('the profile post shape with the member count; anonymous to a non-friend; Rora for Rora\'s Verses', async () => {
    const forFriend = (await request(app(FRIEND)).get('/verses/304/share-card')).body.card;
    expect(forFriend).toMatchObject({ verseId: 304, name: 'Inner Circle', memberCount: 2, anonymous: false, author: { kind: 'owner', userId: OWNER },
      stats: { likeCount: 1, commentCount: 1, shareCount: 1 }, previewPath: '/main/inner-circle/preview', visibility: 'invite_only' });
    // 2.2.19k S4 (owner, 19 Nov: "show them"): a signed-in non-member gets a listed Verse's own picture, which the media
    // authority now serves to them (mediaArch/verseListingVisuals.js). S1.4: an invite-only Verse's card has no link.
    expect(forFriend.heroImageUrl).toBe('/media/own-304.jpg');
    expect(forFriend).toMatchObject({ shareable: false, shareUrl: null });
    const forStranger = await request(app(STRANGER)).get('/verses/304/share-card');
    expect(forStranger.body.card).toMatchObject({ anonymous: true, author: { kind: 'anonymous', username: 'username' } });
    expect(JSON.stringify(forStranger.body)).not.toContain(`user_${OWNER}`);
    expect((await request(app(MEMBER)).get('/verses/304/share-card')).body.card.heroImageUrl).toBe('/media/own-304.jpg');
    expect((await request(app(STRANGER)).get('/verses/1/share-card')).body.card).toMatchObject({ name: 'Aesthetic', isRoraVerse: true,
      author: { kind: 'rora', username: 'Rora' } });
    expect((await request(app(BLOCKED)).get('/verses/304/share-card')).status).toBe(404);
  });

  test('a Verse shared in a DM is rebuilt for each reader; the stored snapshot never returns', async () => {
    const message = { id: 1, body: 'Shared Inner Circle with you.', attachments: [], meta: { type: 'shared_content',
      sharedContent: { contentId: '304', contentType: 'verse', verseId: 304, verseName: 'STORED NAME', heroImageUrl: '/STORED.jpg' } } };
    const [forStranger] = await shareCards.refreshSharedVerseMessages([message], STRANGER);
    expect(forStranger.meta.sharedContent).toMatchObject({ access: 'available', verseId: 304, verseName: 'Inner Circle',
      card: { anonymous: true, author: { kind: 'anonymous' } } });
    expect(JSON.stringify(forStranger)).not.toMatch(/STORED|user_30/);
    const [forFriend] = await shareCards.refreshSharedVerseMessages([message], FRIEND);
    expect(forFriend.meta.sharedContent.card.author).toMatchObject({ kind: 'owner', userId: OWNER, profilePath: `/profile/user_${OWNER}` });
    const [forBlocked] = await shareCards.refreshSharedVerseMessages([message], BLOCKED);
    expect(forBlocked.meta.sharedContent).toEqual({ contentId: '304', contentType: 'verse', unavailable: true, access: 'unavailable' });
  });
});

describe('B5-2.12.3 the verse post settings sheet: every setting, server side', () => {
  const settingsApp = (viewer) => { const a = app(viewer); a.patch('/profile/verses/:verseId/publication', profileVerses.updatePublication); return a; };
  const publication = (id) => h.store.tables.profile_verse_publications.find((row) => row.verse_id === id);

  test('audience: public, friends, only me, and back to "Follows Verse visibility"; archive and remove', async () => {
    for (const [audience, follows] of [['friends', false], ['self', false], ['public', false]]) {
      const response = await request(settingsApp(OWNER)).patch('/profile/verses/303/publication').send({ audience });
      expect(response.status).toBe(200);
      expect(response.body.publication).toMatchObject({ verseId: 303, audience, followsVerseVisibility: follows });
      expect(publication(303)).toMatchObject({ audience, follows_verse_visibility: follows });
    }
    const inherited = await request(settingsApp(OWNER)).patch('/profile/verses/304/publication').send({ audience: 'inherit' });
    expect(inherited.body.publication).toMatchObject({ audience: 'friends', followsVerseVisibility: true });
    for (const status of ['archived', 'removed', 'published']) {
      const response = await request(settingsApp(OWNER)).patch('/profile/verses/303/publication').send({ status });
      expect(response.body.publication.status).toBe(status);
    }
  });

  test('turning the post off makes the Verse anonymous to everyone but the owner; back on, it is not', async () => {
    await request(settingsApp(OWNER)).patch('/profile/verses/304/publication').send({ status: 'archived' });
    expect((await engagementFor(FRIEND, '304')).get(304)).toMatchObject({ anonymous: true, author: { kind: 'anonymous' } });
    expect((await engagementFor(OWNER, '304')).get(304).ownerTools.anonymousAuthor.editable).toBe(true);
    await request(settingsApp(OWNER)).patch('/profile/verses/304/publication').send({ status: 'published' });
    expect((await engagementFor(FRIEND, '304')).get(304).anonymous).toBe(false);
  });

  test('owner only; the database guard (never broader than the Verse) answers 400', async () => {
    expect((await request(settingsApp(FRIEND)).patch('/profile/verses/303/publication').send({ audience: 'self' })).status).toBe(404);
    expect((await request(settingsApp(OWNER)).patch('/profile/verses/1/publication').send({ audience: 'self' })).status).toBe(404);
    h.store = createMemoryTables(h.store.tables, { failures: { 'profile_verse_publications:update':
      { code: 'P0001', message: 'Profile publication audience cannot exceed Verse access' } } });
    const refused = await request(settingsApp(OWNER)).patch('/profile/verses/304/publication').send({ audience: 'public' });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toBe("Profile visibility cannot be broader than this Verse's access.");
  });
});

describe('C5-2.10 Library shelves', () => {
  test('owner order: Predefined, Public, Invite-only, recipe shelves A–Z, First generation last', () => {
    expect(LIBRARY_SHELVES.map((shelf) => shelf.title)).toEqual(['Predefined', 'Public', 'Invite-only',
      'Channel Hub Recipe Verses', 'Collection Atlas Recipe Verses', 'Discovery Loop Recipe Verses', 'Hearth Recipe Verses',
      'Open Hours Recipe Verses', 'Reader Recipe Verses', 'Showcase Wall Recipe Verses', 'First generation']);
  });
  test('a public or invite-only Verse is also on its recipe shelf; Predefined and First generation stand alone', () => {
    expect(libraryShelves({ library_section: 'public', recipe_key: 'channel_hub' })).toEqual(['public', 'recipe:channel_hub']);
    expect(libraryShelves({ library_section: 'invite_only', recipe_key: 'reader' })).toEqual(['invite_only', 'recipe:reader']);
    expect(libraryShelves({ library_section: 'invite_only', recipe_key: null })).toEqual(['invite_only']);
    expect(libraryShelves({ library_section: 'first_generation', recipe_key: 'reader' })).toEqual(['first_generation']);
    expect(libraryShelves({ library_section: 'predefined', recipe_key: null })).toEqual(['predefined']);
    expect(libraryShelves({ library_section: 'public', recipe_key: 'unknown_recipe' })).toEqual(['public']);
  });
});

// W-04 / Android #1936: inject only the exact optional count or a chosen
// pre-commit operation. All authorization and other queries use real services.
function failLikeQuery(tableName, operation, outcome) {
  const from = h.store.client.from.bind(h.store.client);
  h.store.client.from = (table) => {
    const query = from(table);
    if (table !== tableName) return query;
    let head = false, op = 'select';
    const result = () => outcome instanceof Error ? Promise.reject(outcome) : Promise.resolve(outcome);
    const proxy = new Proxy(query, { get(target, key) {
      if (key === 'then') return (resolve, reject) =>
        ((operation === 'count' && head) || operation === op ? result() : Promise.resolve(target)).then(resolve, reject);
      if (key === 'maybeSingle' && operation === 'lookup') return result;
      if (typeof target[key] !== 'function') return target[key];
      return (...args) => {
        if (key === 'select') head = args[1]?.head === true;
        if (key === 'insert' || key === 'delete') op = key;
        const value = target[key](...args);
        return value === target ? proxy : value;
      };
    } });
    return proxy;
  };
}

describe.each([
  ['created', 'profile_verse_likes', 304], ['predefined', 'verse_likes', 1],
])('W-04 truthful %s Verse-like outcomes', (_kind, table, verseId) => {
  const toggle = () => request(app(FRIEND)).post(`/verses/${verseId}/like`);
  test.each([
    ['returned error', { count: null, error: { code: 'fixture_count_unavailable' } }],
    ['error with stale count', { count: 7, error: { code: 'fixture_count_unavailable' } }],
    ['rejected read', new Error('fixture_count_unavailable')],
    ['missing count', { error: null }],
    ['null count', { count: null, error: null }],
    ['negative count', { count: -1, error: null }],
    ['unsafe count', { count: Number.MAX_SAFE_INTEGER + 1, error: null }],
  ])('%s preserves the committed toggle and reports unknown count', async (_name, outcome) => {
    const wasLiked = h.store.tables[table].some(row => row.user_id === FRIEND);
    failLikeQuery(table, 'count', outcome);
    const response = await toggle();
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ liked: !wasLiked, likeCount: null, countsUnavailable: true });
    expect(h.store.writes.filter(write => write.table === table)).toHaveLength(1);
    expect(h.store.tables[table].some(row => row.user_id === FRIEND)).toBe(!wasLiked);
    expect(h.events).toHaveLength(1);
  });
  test('true zero and subsequent positive total remain measured, without unavailable flag', async () => {
    h.store.tables[table].splice(0, h.store.tables[table].length,
      table === 'verse_likes' ? { verse_key: 'aesthetics', user_id: FRIEND } : { verse_id: verseId, user_id: FRIEND });
    expect((await toggle()).body).toEqual({ liked: false, likeCount: 0 });
    expect((await toggle()).body).toEqual({ liked: true, likeCount: 1 });
  });
  test.each(['lookup', 'insert', 'delete'])('%s error never claims a successful toggle or emits a like', async operation => {
    h.store.tables[table].splice(0, h.store.tables[table].length);
    if (operation === 'delete') h.store.tables[table].push(table === 'verse_likes'
      ? { verse_key: 'aesthetics', user_id: FRIEND } : { verse_id: verseId, user_id: FRIEND });
    const before = structuredClone(h.store.tables[table]);
    failLikeQuery(table, operation, { data: null, error: { code: 'fixture_write_unavailable' } });
    const response = await toggle();
    expect(response.status).toBe(500);
    expect(response.body.liked).toBeUndefined();
    expect(h.store.tables[table]).toEqual(before);
    expect(h.store.writes.filter(write => write.table === table)).toHaveLength(0);
    expect(h.emitted).toEqual([]);
    expect(h.events).toEqual([]);
  });
});

// The auxiliary predefined metadata cache cannot turn a committed toggle into
// an error either; the authoritative row count is still available here.
test.each([true, false])('predefined cache failure after commit (previous liked=%s)', async wasLiked => {
  h.store.tables.verse_likes.splice(0, h.store.tables.verse_likes.length,
    ...(wasLiked ? [{ verse_key: 'aesthetics', user_id: FRIEND }] : []));
  h.metadataFailure = true;
  const response = await request(app(FRIEND)).post('/verses/1/like');
  expect(response.status).toBe(200);
  expect(response.body).toEqual({ liked: !wasLiked, likeCount: wasLiked ? 0 : 1 });
  expect(h.store.writes.filter(write => write.table === 'verse_likes')).toHaveLength(1);
  expect(h.events).toHaveLength(1);
});

test.each([
  ['/profile/verses/304/like', 'profile_verse_likes', {}, true],
  ['/verses/like', 'verse_likes', { verseKey: 'aesthetics' }, false],
])('legacy entry %s preserves success when the optional count rejects', async (path, table, body, liked) => {
  failLikeQuery(table, 'count', new Error('fixture_count_unavailable'));
  const response = await request(app(FRIEND)).post(path).send(body);
  expect(response.status).toBe(200);
  expect(response.body).toEqual({ liked, likeCount: null, countsUnavailable: true });
  expect(h.store.writes.filter(write => write.table === table)).toHaveLength(1);
});


describe('2.2.5 Verse-card count snapshots never invent zero', () => {
  const cards = new Map([[303, { verseId: 303, isRora: false }]]);
  const valid = { verse_id: 303, like_count: 0, comment_count: 2, share_count: 3, member_count: 4, viewer_liked: false };
  const read = (data) => engagement.verseCardCounts(cards, OWNER, { database: { rpc: async () => ({ data, error: null }) } });
  test('real zero and integer text counts remain available', async () => {
    expect((await read([{ ...valid, comment_count: '2' }])).get(303)).toEqual({ likeCount: 0, commentCount: 2, shareCount: 3, memberCount: 4, viewerLiked: false });
  });
  test.each([[], null, [{ ...valid, verse_id: 304 }], [valid, valid]])('missing or duplicate rows refuse the snapshot: %j', async (data) => {
    await expect(read(data)).rejects.toThrow();
  });
  test.each([null, undefined, '', ' ', false, -1, 1.5, 'NaN', 'Infinity', Number.MAX_SAFE_INTEGER + 1])('invalid count %j refuses the snapshot', async (value) => {
    await expect(read([{ ...valid, comment_count: value }])).rejects.toThrow();
  });
  test.each([null, undefined, 'true', 1])('unknown liked state %j is not guessed false', async (value) => {
    await expect(read([{ ...valid, viewer_liked: value }])).rejects.toThrow();
  });
});


test('Verse-card aggregate HTTP read failure remains 503 with no fabricated item; next quiet GET recovers', async () => {
  const original = h.store.client.rpc;
  h.store.client.rpc = async (name, args) => name === 'get_profile_verse_engagement_counts' ? { data: [], error: null } : original(name, args);
  const failed = await request(app(MEMBER)).get('/verses/engagement?ids=303');
  expect(failed.status).toBe(503);
  expect(failed.body.code).toBe('verse_engagement_unavailable');
  expect(failed.body.items).toBeUndefined();
  expect(failed.headers['retry-after']).toBe('3');
  h.store.client.rpc = original;
  const recovered = await request(app(MEMBER)).get('/verses/engagement?ids=303');
  expect(recovered.status).toBe(200);
  expect(recovered.body.items[0]).toMatchObject({ verseId: 303, stats: { likeCount: 0, commentCount: 1 } });
});

test.each([null, -1, 'invalid', 0, '0'])('predefined card head count %j is validated independently', async value => {
  const rora = new Map([[1, { verseId: 1, isRora: true, verse: { template_key: 'aesthetics' } }]]);
  const db = { rpc: async () => ({ data: [{ verse_id: 1, like_count: 0, comment_count: 0, share_count: 0, member_count: 0, viewer_liked: false }], error: null }),
    from: () => ({ select: () => ({ eq: async () => ({ count: value, error: null }) }) }) };
  const promise = engagement.verseCardCounts(rora, null, { database: db });
  if (value === 0 || value === '0') expect((await promise).get(1).likeCount).toBe(0);
  else await expect(promise).rejects.toThrow();
});
