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

const h = vi.hoisted(() => ({ store: null, blocks: [], visibility: new Map(), contained: new Set(), emitted: [], admitted: null, uploaded: null }));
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
vi.mock('../roraArch/services/inboxService.js', () => ({
  emitVersePostLiked: async (event) => { h.emitted.push(['liked', event]); },
  emitVersePostUnliked: async () => {},
  emitVersePostCommented: async (event) => { h.emitted.push(['commented', event]); return []; },
  emitMentionsFromText: async () => [],
}));
vi.mock('../roraArch/services/verseEventService.js', () => ({ recordEventSafe: async () => {} }));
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


// Independent boundary probe: the actual multipart middleware, synthetic upload/admission only.
const {uploadProfileImages}=await import('../middlewares/multer.js');
function multipart(viewer){
 const a=express();a.use((req,_res,next)=>{req.session={user:{id:viewer}};next();});
 a.post('/verses/:verseId/anonymous-author/picture',uploadProfileImages.single('picture'),engagement.uploadAnonymousAuthorPicture);
 a.use((err,_req,res,_next)=>res.status(400).json({code:err.code||'invalid_upload'}));
 return a;
}
beforeEach(()=>{h.admitted=null;h.uploaded=null;});
test('owner upload below 8 MiB is held; never installs the pending picture',async()=>{
 const response=await request(multipart(OWNER)).post('/verses/305/anonymous-author/picture')
 .attach('picture',Buffer.alloc(8*1024*1024-1),{filename:'fixture.jpg',contentType:'image/jpeg'});
 expect(response.status).toBe(202);expect(h.admitted.pendingTarget.column).toBe('anonymous_picture');
 expect(h.store.tables.verse_engagement_settings).toEqual([]);expect(response.body.pendingPicture).toBeTruthy();
});
test('8 MiB plus one byte is refused before upload or admission',async()=>{
 const response=await request(multipart(OWNER)).post('/verses/305/anonymous-author/picture')
 .attach('picture',Buffer.alloc(8*1024*1024+1),{filename:'fixture.jpg',contentType:'image/jpeg'});
 expect(response.status).toBe(400);expect(response.body.code).toBe('LIMIT_FILE_SIZE');expect(h.admitted).toBeNull();expect(h.uploaded).toBeNull();
});
test.each([MEMBER,STRANGER,BLOCKED])('non-owner %i cannot upload',async(viewer)=>{
 const response=await request(multipart(viewer)).post('/verses/305/anonymous-author/picture')
 .attach('picture',Buffer.alloc(20),{filename:'fixture.jpg',contentType:'image/jpeg'});
 expect([403,404]).toContain(response.status);expect(h.admitted).toBeNull();expect(h.uploaded).toBeNull();
});
test('a video is not admitted as an anonymous picture',async()=>{
 const response=await request(multipart(OWNER)).post('/verses/305/anonymous-author/picture')
 .attach('picture',Buffer.alloc(20),{filename:'fixture.mp4',contentType:'video/mp4'});
 expect(response.status).toBe(400);expect(h.admitted).toBeNull();expect(h.uploaded).toBeNull();
});
