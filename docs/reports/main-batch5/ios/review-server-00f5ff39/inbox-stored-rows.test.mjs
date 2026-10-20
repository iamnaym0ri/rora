// Independent R1 follow-up: real comment route, real reply emitter, real durable
// inboxModel writer and readers, then v1/v2 response projections over full stored
// rows. Only push enqueue is disabled. The snapshot RPC supplies the raw rows
// matching inbox_conversation_snapshot_v2's to_jsonb(e); no actor projection mock.
// Other profile/outreach fixtures are declared below. No real data or sends.
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, blocks: [], emitted: [], v1Events: [] }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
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
vi.mock('../roraArch/models/identityModel.js', async (importOriginal) => ({
  ...(await importOriginal()),
  resolveUsernames: async (handles) => handles.map((username) => ({ userId: Number(username.split('_')[1]), username })),
}));
vi.mock('../roraArch/models/settingsModel.js', async (importOriginal) => ({ ...(await importOriginal()), getSettingsRow: async () => ({ settings: {} }) }));
vi.mock('../roraArch/contracts/verseNotificationPreference.js', () => ({ isVerseNotificationEnabled: async () => ({ allowed: true }) }));
vi.mock('../roraArch/services/verseEventService.js', () => ({ recordEventSafe: async () => {} }));
vi.mock('../roraArch/services/recommendationService.js', () => ({ invalidateSnapshotCache: () => {} }));

vi.mock('../pushArch/pushDispatchService.js',()=>({enqueueForInboxEvent:async()=>{}}));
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
  }, { rpc: { inbox_conversation_snapshot_v2: ({p_user_id}) => {
      const events=(h.store.tables.inbox_events || []).filter(x=>x.user_id===p_user_id);
      return {events,conversations:[],maxEventId:String(Math.max(0,...events.map(x=>x.id))),observedEventIds:events.map(x=>String(x.id))};
    } } });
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


describe('independent R1 follow-up: actual stored row projection',()=>{
  test.each([['v1',false],['v2',false],['v1',true],['v2',true]])('%s must not expose hidden owner through idempotency_key (legacy=%s)',async(version,legacy)=>{
    expect((await request(app(OWNER)).post('/verses/305/comments').send({body:'owner reply',parentCommentId:9010})).status).toBe(201);
    await settle();
    const saved=h.store.tables.inbox_events.find(x=>x.user_id===MEMBER);
    expect(saved.actor_id).toBeNull();
    expect(saved.idempotency_key).toMatch(/^verse_reply_30_305_/); // durable dedupe stays intact internally
    if(legacy){ // same persistent fields a pre-fix emission carried
      Object.assign(saved,{actor_id:OWNER,actor_username:'user_30',actor_display_name:'User 30',message:'@user_30 replied to your comment.'});
      saved.nav_target={route:'profile',userId:OWNER,verseId:305};
    }
    let events;
    if(version==='v2') events=(await listInboxV2(MEMBER,{})).events;
    else {
      const a=express();a.use((req,_res,next)=>{req.user={id:MEMBER};next();});a.get('/inbox',getInbox);
      const response=await request(a).get('/inbox');expect(response.status).toBe(200);events=response.body.events;
    }
    expect(events).toHaveLength(1);
    expect(events[0].actor_id).toBeNull();
    process.stdout.write(JSON.stringify({version,legacy,actorId:events[0].actor_id,key:events[0].idempotency_key})+'\n');
    expect(events[0].idempotency_key).toBeUndefined();
  });
});

test('v1 filtering a counts-only first page preserves a usable continuation',async()=>{
 h.store.tables.inbox_events=[
 {id:100,user_id:STRANGER,event_type:'verse_post_reply',target_type:'verse_post',target_id:'304',actor_id:OWNER,
   message:'private comment',body_preview:'private comment',created_at:'2026-10-19T02:00:00Z',status:'unread'},
 {id:99,user_id:STRANGER,event_type:'friend_request',target_type:'user',target_id:String(MEMBER),actor_id:MEMBER,
   message:'ordinary allowed request',created_at:'2026-10-19T01:00:00Z',status:'unread'}];
 const a=express();a.use((req,_res,next)=>{req.user={id:STRANGER};next();});a.get('/inbox',getInbox);
 const response=await request(a).get('/inbox?limit=1');expect(response.status).toBe(200);
 process.stdout.write(JSON.stringify({case:'counts-only-first-page',...response.body})+'\n');
 expect(JSON.stringify(response.body)).not.toContain('private comment');
 expect(response.body.hasMore && !response.body.nextCursor).toBe(false);
});
const {buildPushPayload,assertPayloadIsPrivacySafe}=await import('../pushArch/pushContract.js');
test('push stays generic even when the caller has actor/text fields',()=>{
 const payload=buildPushPayload({eventType:'verse_post_reply',eventId:987,attachmentTag:'a'.repeat(32),category:'versePostEngagement',
   actorId:OWNER,actorUsername:'user_30',message:'private comment',bodyPreview:'private comment'});
 expect(payload).toBeTruthy();assertPayloadIsPrivacySafe(payload);
 expect(JSON.stringify(payload)).not.toMatch(/user_30|private comment|actorId|actorUsername|bodyPreview/);
});
