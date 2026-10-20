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



// Independent bounded re-review edges; uses real v1 scan, v2 presenter and real model queries.
const {INBOX_EVENT_TYPES}=await import('../roraArch/contracts/inboxEventVocabulary.js');
const readV1=async(viewer,query={})=>{
 const a=express();a.use((req,_res,next)=>{req.user={id:viewer};next();});a.get('/inbox',getInbox);
 const response=await request(a).get('/inbox').query(query);expect(response.status).toBe(200);return response.body;
};
test('every vocabulary kind strips BOTH key spellings in v1/v2, preserving stored rows',async()=>{
 const kinds=Object.keys(INBOX_EVENT_TYPES);
 h.store.tables.inbox_events=kinds.map((kind,i)=>({id:i+100,user_id:MEMBER,event_type:kind,
   target_type:'user',target_id:String(FRIEND),actor_id:FRIEND,actor_username:'user_42',message:'fixture event',
   idempotency_key:`INTERNAL_ONLY_${kind}_${OWNER}`,idempotencyKey:`INTERNAL_CAMEL_${kind}_${OWNER}`,
   bucket:'social',status:'unread',created_at:new Date(Date.UTC(2026,9,19)+i*1000).toISOString()}));
 const before=JSON.stringify(h.store.tables.inbox_events);
 for(const version of ['v1','v2']){
  const result=version==='v1'?await readV1(MEMBER,{limit:100}):await listInboxV2(MEMBER,{limit:100});
  expect(result.events).toHaveLength(kinds.length);
  expect(result.events.map(x=>x.event_type).sort()).toEqual([...kinds].sort());
  expect(JSON.stringify(result)).not.toMatch(/idempotency|INTERNAL_ONLY|INTERNAL_CAMEL/);
 }
 expect(JSON.stringify(h.store.tables.inbox_events)).toBe(before);
 process.stdout.write(JSON.stringify({allEventTypes:kinds.length,bothVersions:true,bothKeySpellings:true,storedUnchanged:true})+'\n');
});

test.each([
 ['empty',0,7,()=>false],
 ['all-withheld',620,7,()=>false],
 ['visible-overflow',245,7,()=>true],
 ['partial-page-before-long-gap',1250,7,i=>i<3||i>=1200],
 ['sparse-edges',650,1,i=>[0,99,100,499,500,619,649].includes(i)],
])('v1 %s: bounded scan, advancing cursor, no permitted row lost',async(label,n,limit,isAllowed)=>{
 const expected=[];
 h.store.tables.inbox_events=Array.from({length:n},(_,i)=>{
  const id=2000-i,allowed=isAllowed(i);if(allowed)expected.push(id);
  return {id,user_id:STRANGER,event_type:allowed?'platform_notice':'verse_post_reply',
    target_type:allowed?'user':'verse_post',target_id:allowed?String(STRANGER):'304',actor_id:allowed?null:OWNER,
    message:allowed?'allowed event':'WITHHELD_BODY',body_preview:allowed?null:'WITHHELD_BODY',bucket:'social',status:'unread',
    idempotency_key:`INTERNAL_ONLY_${i}`,created_at:new Date(Date.UTC(2026,9,19)+(n-i)*1000).toISOString()};
 });
 let cursor=null,pages=0,maxReads=0;const seen=[];
 for(;;){
  const spy=vi.spyOn(h.store.client,'from');
  const result=await readV1(STRANGER,{limit,...(cursor?{cursor}:{})});
  const reads=spy.mock.calls.filter(([table])=>table==='inbox_events').length;spy.mockRestore();
  maxReads=Math.max(maxReads,reads);expect(reads).toBeLessThanOrEqual(5);pages++;
  expect(JSON.stringify(result)).not.toMatch(/WITHHELD_BODY|idempotency|INTERNAL_ONLY/);
  seen.push(...result.events.map(x=>x.id));
  if(!result.hasMore){expect(result.nextCursor).toBeNull();break;}
  expect(result.nextCursor).toBeTruthy();
  if(cursor)expect(Date.parse(result.nextCursor)).toBeLessThan(Date.parse(cursor));
  cursor=result.nextCursor;expect(pages).toBeLessThan(100);
 }
 expect(seen).toEqual(expected);expect(new Set(seen).size).toBe(seen.length);
 process.stdout.write(JSON.stringify({label,pages,maxReads,permitted:seen.length})+'\n');
});
