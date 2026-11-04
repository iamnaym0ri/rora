// Actual aggregate + reader authority over isolated PostgREST/moderation IO.
import { beforeEach, expect, test, vi } from 'vitest';
import { createMemoryTables } from './helpers/memoryTables.mjs';
const h = vi.hoisted(() => ({ store: null, guard: vi.fn(), hidden: new Set(), failures: {} }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {}, error() {}, info() {}, debug() {} } }));
vi.mock('../shareArch/shareService.js', () => ({ requirePublicPreviewVerse: h.guard }));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({ containedVerseIds: async () => new Set() }));
vi.mock('../moderationArch/moderationHooks.js', () => ({
  filterPosts: async rows => rows.filter(row => !h.hidden.has(row.id)), moderateVerseProfile: vi.fn(),
}));
vi.mock('../moderationArch/moderation/readFilter.js', () => ({ filterContentList: async (rows, options) => {
  expect(options.failOnUnavailable).toBe(true);
  if (h.filterError) throw Error('moderation unavailable');
  return rows.filter(row => !h.hidden.has(row.id));
} }));
import { countVersePosts, sumVersePostLikes, countVerseBoards, countActiveMembers, countActiveRooms } from '../verseArch/verseModel.js';
const post = (id, patch = {}) => ({ id, user_id: 30, verse_subaccount_id: 301, verse_id: '41', verse_type: 'self_verse', visibility: 'public', metadata: {}, like_count: 2, ...patch });
function seed(posts = [post(1)], options = {}) {
  h.store = createMemoryTables({
    verses: [{ verse_id: 41, owner_user_id: 30, status: 'active', visibility: 'public', is_predefined: false, template_key: 'reader_template' }],
    verse_sub_accounts: [{ id: 301, user_id: 30, verse_id: 41, versetype: 'reader_template', deactivated_at: null, purged_at: null, acc_settings: {} }],
    verse_memberships: [{ verse_id: 41, user_id: 30, subaccount_id: 301, status: 'active' }],
    rora_posts: posts,
  }, { rpc: { account_content_hidden_v1: () => false }, failures: h.failures, ...options });
}
beforeEach(() => { h.failures = {}; h.hidden = new Set(); h.filterError = false; h.guard.mockReset().mockResolvedValue(undefined); seed(); });
test('control: public released post and real empty total', async () => {
  expect(await sumVersePostLikes(41)).toBe(2); expect(await countVersePosts(41)).toBe(1);
  h.store.tables.rora_posts = []; expect(await sumVersePostLikes(41)).toBe(0); expect(await countVersePosts(41)).toBe(0);
});
test('public preview excludes private/member/null visibility, held, removed, archived and other-Verse content', async () => {
  seed([post(1), post(2,{visibility:'private'}), post(3,{visibility:'members'}), post(4,{visibility:null}),
    post(5), post(6), post(7,{metadata:{reader:{archivedAt:'2026-11-04'}}}), post(8,{verse_id:'42'})]);
  h.hidden = new Set([5,6]);
  expect(await sumVersePostLikes(41)).toBe(2); expect(await countVersePosts(41)).toBe(1);
});
test('owner metrics use signed-in authority, count released private/member posts but no holds', async () => {
  seed([post(1),post(2,{visibility:'private'}),post(3,{visibility:'members'}),post(4)]);h.hidden.add(4);
  expect(await countVersePosts(41,{viewerId:30})).toBe(3);
  expect(await sumVersePostLikes(41,{viewerId:30})).toBe(6);
});
test('public parent guard failure never becomes zero', async () => {
  h.guard.mockRejectedValue(Error('parent unavailable'));
  await expect(sumVersePostLikes(41)).rejects.toThrow();
});
test('post ownership is the Verse coordinate, not current active membership inventory', async () => {
  h.store.tables.verse_memberships = [];
  expect(await sumVersePostLikes(41)).toBe(2);
});
test('unreadable author lifecycle/persona never contributes', async () => {
  h.store.tables.verse_sub_accounts[0].deactivated_at = '2026-11-04';
  expect(await countVersePosts(41)).toBe(0); expect(await sumVersePostLikes(41)).toBe(0);
});
test('authority read failure propagates as unavailable', async () => {
  h.failures.verse_sub_accounts = {code:'offline'};
  await expect(sumVersePostLikes(41)).rejects.toBeTruthy();
});
test.each([null, -1, true, 'bad', 1.5, Number.MAX_SAFE_INTEGER + 1])('invalid persisted like count %j never becomes zero', async value => {
  h.store.tables.rora_posts[0].like_count = value;
  await expect(sumVersePostLikes(41)).rejects.toBeTruthy();
});
test('5001 records exceeds the bounded scan, never reports a prefix', async () => {
  seed(Array.from({length:5001},(_,i)=>post(i+1)));
  await expect(sumVersePostLikes(41)).rejects.toBeTruthy();
});
test('1001 candidates cross storage default; true total, no membership truncation', async () => {
  seed(Array.from({length:1001},(_,i)=>post(i+1)),{maxRows:1000});
  expect(await sumVersePostLikes(41)).toBe(2002); expect(await countVersePosts(41)).toBe(1001);
});

test('fresh public guard is checked again; containment changing during read is unavailable', async () => {
  h.guard.mockResolvedValueOnce(undefined).mockRejectedValueOnce(Error('now unavailable'));
  await expect(sumVersePostLikes(41)).rejects.toThrow('now unavailable');
});
test('strict moderation failure is unavailable, not an empty metric', async () => {
  h.filterError = true; await expect(sumVersePostLikes(41)).rejects.toThrow('moderation unavailable');
});
test.each(['own_content','under_review_notice','removed_notice','stripped'])('owner exception %s is not released content', async state => {
  h.store.tables.rora_posts[0]._moderation = { viewerVisibility: state };
  expect(await countVersePosts(41,{viewerId:30})).toBe(0);
});
test('predefined legacy aliases and numeric coordinates resolve to the same canonical Verse only', async () => {
  const verse = h.store.tables.verses[0]; Object.assign(verse,{is_predefined:true,owner_user_id:null,template_key:'aesthetics'});
  Object.assign(h.store.tables.verse_sub_accounts[0],{verse_id:null,versetype:'aesthetics'});
  h.store.tables.media_legacy_context_aliases = [{context_label:'grunge',verse_type:'aesthetics'}];
  h.store.tables.rora_posts = [post(1),post(2,{verse_id:'aesthetics'}),post(3,{verse_id:'grunge'}),post(4,{verse_id:'42'}),post(5,{verse_id:null})];
  expect(await sumVersePostLikes(41)).toBe(6);
});
test('self-Verse never inherits posts from its template or another canonical Verse', async () => {
  h.store.tables.rora_posts.push(post(2,{verse_id:'reader_template'}),post(3,{verse_id:'42'}));
  expect(await sumVersePostLikes(41)).toBe(2);
});
test('safe integer overflow is unavailable', async () => {
  h.store.tables.rora_posts = [post(1,{like_count:Number.MAX_SAFE_INTEGER}),post(2)];
  await expect(sumVersePostLikes(41)).rejects.toMatchObject({code:'verse_metrics_unavailable'});
});
test.each([null,undefined,-1,'bad'])('missing/invalid exact count %j fails without a partial total', async count => {
  const from = h.store.client.from;
  h.store.client.from = table => {
    const q = from(table), then = q.then;
    if(table==='rora_posts') q.then=(ok,bad)=>then(result=>ok({...result,count}),bad);
    return q;
  };
  await expect(sumVersePostLikes(41)).rejects.toMatchObject({code:'verse_metrics_unavailable'});
});
test('query failure before any content never returns zero', async () => {
  h.failures.rora_posts={code:'offline'}; await expect(sumVersePostLikes(41)).rejects.toBeTruthy();
});
test('public parent lifecycle failure also withholds an empty total', async () => {
  h.store.tables.rora_posts=[];h.guard.mockRejectedValue(Error('hidden owner'));
  await expect(sumVersePostLikes(41)).rejects.toThrow('hidden owner');
});
test('auxiliary exact count failure or null is not zero', async () => {
  h.failures.verse_chat_rooms={code:'offline'};await expect(countActiveRooms(41)).rejects.toBeTruthy();
  const from=h.store.client.from;h.store.client.from=table=>{
    const q=from(table),then=q.then;q.then=(ok,bad)=>then(r=>ok({...r,count:null}),bad);return q;
  };
  await expect(countActiveMembers(41)).rejects.toMatchObject({code:'verse_metrics_unavailable'});
});
test('owner board inventory never sums a truncated membership list', async () => {
  h.store.tables.verse_memberships=Array.from({length:401},(_,i)=>({verse_id:41,status:'active',subaccount_id:i+1}));
  await expect(countVerseBoards(41)).rejects.toMatchObject({code:'verse_metrics_unavailable'});
});

test('a numeric legacy alias never reassigns a different canonical Verse', async () => {
  Object.assign(h.store.tables.verses[0],{is_predefined:true,owner_user_id:null,template_key:'aesthetics'});
  h.store.tables.verses.push({verse_id:42,is_predefined:true,owner_user_id:null,template_key:'other',visibility:'public',status:'active'});
  Object.assign(h.store.tables.verse_sub_accounts[0],{verse_id:null,versetype:'aesthetics'});
  h.store.tables.verse_sub_accounts.push({id:302,user_id:30,verse_id:42,versetype:'other',deactivated_at:null,purged_at:null});
  h.store.tables.media_legacy_context_aliases=[{context_label:'42',verse_type:'aesthetics'}];
  h.store.tables.rora_posts.push(post(2,{verse_id:'42',verse_subaccount_id:302}));
  expect(await sumVersePostLikes(41)).toBe(2);
});
test('private persona totals withheld from anonymous reader and retained for author', async () => {
  h.store.tables.verse_sub_accounts[0].acc_settings={settings:{privacy:{accountPrivate:true}}};
  expect(await sumVersePostLikes(41)).toBe(0);
  expect(await sumVersePostLikes(41,{viewerId:30})).toBe(2);
});
test('scan count change and incomplete storage page are unavailable', async () => {
  for (const kind of ['count-change','empty-page']) {
    seed(Array.from({length:401},(_,i)=>post(i+1)));
    const from=h.store.client.from;let pages=0;
    h.store.client.from=table=>{
      const q=from(table),range=q.range,then=q.then;let paged=false;
      q.range=(...a)=>{paged=true;return range(...a);};
      q.then=(ok,bad)=>then(r=>{
        if(table==='rora_posts' && paged && ++pages===2) r=kind==='count-change'?{...r,count:402}:{...r,data:[]};
        return ok(r);
      },bad);return q;
    };
    await expect(sumVersePostLikes(41)).rejects.toMatchObject({code:'verse_metrics_unavailable'});
  }
});
