import test from 'node:test';
import { postImageVerseId } from '../../components/media/postImageScope.js';
import assert from 'node:assert/strict';
import { createProfilePostCounts, mainPostCountId } from './profilePostCounts.js';
import { sourceFunction, stateStore } from '../../../tests/contracts/cpSourceHarness.mjs';
const counts = (extra = {}) => ({ postId: '42', likeCount: 12, commentCount: 8, shareCount: 5, measuredAt: '2026-11-04T01:00:00Z', ...extra });
const rows = value => [{ postId: '42', counts: value }];
const source = (name, bindings) => sourceFunction('main/sections/ProfileSection.jsx', name, bindings);
const noop = () => {};
test('Main count IDs are strict positive safe integers', () => {
  assert.equal(mainPostCountId(42), '42');
  for (const id of [0, -1, '042', '42x', '4.2', 4.2, 9007199254740992, null, {}]) assert.equal(mainPostCountId(id), null);
});
for (const field of ['likeCount', 'commentCount']) test(`${field}: canonical zero wins; null/wrong/malformed metadata retains known total`, () => {
  const m = createProfilePostCounts();
  for (const data of [{ counts: null }, { counts: counts({ postId: '43' }) }, { counts: counts({ [field]: '0' }) }]) {
    m.finish(m.begin('42', field, 7), data); assert.equal(m.snapshot()['42'][field], 7);
  }
  m.finish(m.begin('42', field, 7), { counts: counts({ [field]: 0 }) }); assert.equal(m.snapshot()['42'][field], 0);
});
test('legacy null never becomes zero; legacy numeric zero remains valid', () => {
  const m = createProfilePostCounts(); m.apply(rows(counts()), m.capture());
  m.finish(m.begin('42', 'likeCount'), { payload: { like_count: null } }); assert.equal(m.snapshot()['42'].likeCount, 12);
  m.finish(m.begin('42', 'likeCount'), { payload: { like_count: 0 } }); assert.equal(m.snapshot()['42'].likeCount, 0);
});
test('before/during writes reject stale field totals; independent fields still refresh', () => {
  const m = createProfilePostCounts(), before = m.capture(), action = m.begin('42', 'likeCount', 7), during = m.capture();
  assert.equal(m.begin('42', 'likeCount'), null);
  m.apply(rows(counts()), before); assert.deepEqual(m.snapshot()['42'], { commentCount: 8 });
  m.finish(action, { counts: counts({ likeCount: 2 }) }); m.apply(rows(counts()), during);
  assert.equal(m.snapshot()['42'].likeCount, 2); assert.equal(m.finish(action, { counts: counts() }), false);
});
test('counts snapshots cannot cross model/account/profile/unmount boundaries', () => {
  let live = true; const m = createProfilePostCounts(() => live), foreign = createProfilePostCounts();
  m.apply(rows(counts()), foreign.capture()); assert.deepEqual(m.snapshot(), {});
  const snapshot = m.capture(), action = m.begin('42', 'likeCount'); live = false;
  assert.equal(m.finish(action, { counts: counts() }), false); m.apply(rows(counts()), snapshot); assert.deepEqual(m.snapshot(), {});
});
test('duplicate batches and null rows preserve known state; subscriptions detach', () => {
  const m = createProfilePostCounts(); let notifications = 0; const unsubscribe = m.subscribe(() => notifications++);
  m.apply(rows(counts()), m.capture()); const saved = m.snapshot();
  m.apply([...rows(counts()), ...rows(counts())], m.capture()); m.apply(rows(null), m.capture()); assert.equal(m.snapshot(), saved);
  unsubscribe(); m.apply(rows(counts({ likeCount: 1 })), m.capture()); assert.equal(notifications, 1);
});
test('actor read ownership rejects older reads and intervening writes, not quiet totals', () => {
  const m = createProfilePostCounts(), old = m.beginActors('42'), latest = m.beginActors('42');
  assert.equal(m.canApplyActors(old), false); m.apply(rows(counts()), m.capture()); assert.equal(m.canApplyActors(latest), true);
  const a = m.begin('42', 'commentCount'); assert.equal(m.canApplyActors(latest), false);
  const during = m.beginActors('42'); m.finish(a); assert.equal(m.canApplyActors(during), false); assert.equal(m.canApplyActors(m.beginActors('42')), true);
});
const actorBindings = { normalizeHandle: value => String(value || '').replace(/^@/, ''), actorKey: a => String(a.userId), actorDisplayName: a => a.username };
for (const name of ['formatLikeSentence', 'formatTweetReplySentence']) test(`actual ${name}: canonical zero overrides stale actors; absent metadata preserves legacy names`, () => {
  const format = source(name, actorBindings), actors = [{ userId: 2, username: 'fixture-other' }];
  const zero = format({ actors, likes: actors, canonicalCount: 0 }); assert.equal(typeof zero === 'string' ? zero : zero.text, name === 'formatLikeSentence' ? 'No likes yet.' : 'No replies yet.');
  const legacy = format({ actors, likes: actors }); assert.match(typeof legacy === 'string' ? legacy : legacy.text, /fixture-other/);
});
function actionHarness(data, current = () => true) {
 const store = stateStore({ likes: {}, liked: {}, burst: {}, draft: { 42: 'Fixture text' }, comments: {}, submitting: {}, editing: { key: '42:80', text: 'Edited fixture' } });
 const model = createProfilePostCounts(current); let writes = 0, reads = 0, toasts = 0;
 const bindings = { profileCountsModel: model, beginProfileCount: (key, field) => model.begin(key, field, 7), guardGuestProfileInteraction: () => false,
  fetchContentPolicy: async () => ({}), applyPolicyHintFromError: noop, toast: { error: () => toasts++ }, setPersistedLike: noop,
  setViewerLikedOverrideByPostId: store.set('liked'), setPostLikeCountOverrideById: store.set('likes'), setLikeBurstByPostKey: store.set('burst'),
  loadPostInteractions: async () => { reads++; }, axios: Object.fromEntries(['post','patch','delete'].map(method => [method, async () => { writes++; return { data }; }])),
  newCommentDraftByPostId: store.state.draft, replyDraftByCommentKey: { '42:80': 'Fixture reply' }, resolveCommentRestriction: () => null,
  setSubmittingCommentByPostId: store.set('submitting'), setSubmittingReplyByCommentKey: store.set('submitting'), setNewCommentDraftByPostId: store.set('draft'),
  setNewCommentOpenByPostId: noop, setCommentsExpandedByPostId: noop, setReplyDraftByCommentKey: noop, setReplyOpenByCommentKey: noop, setRepliesExpandedByCommentKey: noop,
  editingComment: store.state.editing, mutatingCommentKey: '', setMutatingCommentKey: noop, setEditingComment: store.set('editing'), setConfirmDeleteCommentKey: noop };
 return { store, model, bindings, stats: () => ({ writes, reads, toasts }) };
}
for (const [label, data, expected] of [['canonical', { payload: { liked: true, like_count: null }, counts: counts() }, 12], ['unavailable', { payload: { liked: true, like_count: null }, counts: null }, 7]]) test(`actual like ${label}: counts settle once with actor flag independent`, async () => {
 const h=actionHarness(data); await source('togglePostLike',h.bindings)('42'); assert.equal(h.model.snapshot()['42']?.likeCount,expected); assert.equal(h.store.state.liked['42'],true); assert.equal(h.stats().writes,1);
});
for (const [name,args] of [['submitCommentDraft',{postKey:'42'}],['submitCommentDraft',{postKey:'42',parentCommentId:80}],['saveOwnedComment',{postKey:'42',comment:{id:80}}],['deleteOwnedComment',{postKey:'42',comment:{id:80}}]]) test(`actual ${name}/${args.parentCommentId?'reply':'root'} consumes canonical root total once`,async()=>{
 const h=actionHarness({counts:counts({commentCount:0})}); await source(name,h.bindings)(args); assert.equal(h.model.snapshot()['42']?.commentCount,0); assert.deepEqual(h.stats(),{writes:1,reads:1,toasts:0});
});
test('actual old-profile like ACK cannot set state or start a refresh', async () => {
 let live=true,resolve; const h=actionHarness({},()=>live); h.bindings.axios.post=()=>new Promise(r=>{resolve=r;});
 const pending=source('togglePostLike',h.bindings)('42'); await Promise.resolve(); live=false; resolve({data:{payload:{liked:true,like_count:9},counts:counts()}}); await pending;
 assert.deepEqual(h.store.state.liked,{}); assert.equal(h.stats().reads,0);
});
function readHarness(get) {
 const store=stateStore({interactions:{42:{likes:[{userId:2}],comments:{parents:[{id:80}]}}},loading:{}}),model=createProfilePostCounts();
 const bindings={isGuestProfileShareMode:false,profileCountsModel:model,fetchedPostInteractionsRef:{current:new Set()},setLoadingPostInteractionsById:store.set('loading'),axios:{get},normalizePostInteractions:rows=>({likes:rows,comments:{parents:[]}}),user:{id:900001},setPostInteractionsById:store.set('interactions'),setPersistedLike:noop,...actorBindings};
 return {store,model,run:source('loadPostInteractions',bindings)};
}
test('actual failed interaction refresh preserves last-known actors/comments',async()=>{
 const h=readHarness(async()=>{throw Error('fixture503');}),before=h.store.state.interactions; await h.run('42',{force:true}); assert.equal(h.store.state.interactions,before); assert.equal(h.store.state.loading['42'],false);
});
test('actual stale interaction response cannot undo a newer read',async()=>{
 const pending=[];const h=readHarness(()=>new Promise(r=>pending.push(r))); const a=h.run('42',{force:true}),b=h.run('42',{force:true});
 pending[1]({data:{interactions:[{userId:3}]}});await b;pending[0]({data:{interactions:[{userId:2}]}});await a;assert.equal(h.store.state.interactions['42'].likes[0].userId,3);
});
import { packetCountPostId } from '../feed/postCounts.js';
import { packetFromSaved } from './savedContentPresentation.js';
test('actual saved normalization uses canonical action ID, never a native content ID for count reads', () => {
 const normalize=source('normalizeSavedTimelineItems',{postImageVerseId,packetFromSaved,packetCountPostId,getSavedMediaItems:()=>[],getSavedTitle:()=>'',normalizeVerseKey:()=>null,firstFiniteNumber:(...v)=>v.find(Number.isFinite)||0,formatShortDate:String,normalizeVideoMeta:()=>null});
 const row={id:10,contentId:'999',contentType:'reader_work',mediaSnapshot:{packet:{content:{contentId:'999'},payload:{actions:[{endpoint:'/rora/main/feed/posts/42/like'}]}}}};
 assert.equal(normalize([row])[0].countPostId,'42');assert.equal(normalize([row])[0].rawPostId,'42');
 row.mediaSnapshot.packet.payload.actions=[{endpoint:'/verses/8/reader/works/999/like'}];assert.equal(normalize([row])[0].countPostId,null);assert.equal(normalize([row])[0].rawPostId,'999');
});
test('actual legacy numeric like response still settles actor and existing count',async()=>{
 const h=actionHarness({payload:{liked:true,like_count:5}});await source('togglePostLike',h.bindings)('42');assert.equal(h.store.state.likes['42'],5);assert.equal(h.store.state.liked['42'],true);assert.equal(h.stats().writes,1);
});
test('actual policy refusal never posts and leaves count/model untouched',async()=>{
 const h=actionHarness({counts:counts()});h.bindings.fetchContentPolicy=async()=>({allowLikes:false});await source('togglePostLike',h.bindings)('42');assert.equal(h.stats().writes,0);assert.deepEqual(h.model.snapshot(),{});
});
test('actual successful interaction read still renders normalized rows',async()=>{
 const h=readHarness(async()=>({data:{interactions:[{userId:3}]}}));await h.run('42',{force:true});assert.equal(h.store.state.interactions['42'].likes[0].userId,3);
});
test('actual carousel Next scrolls visible phone node despite hidden desktop sibling; detach is surface-owned',()=>{
 const refs={current:{}},positions=[];const phone={clientWidth:300,getClientRects:()=>[1],scrollTo:value=>positions.push(value)},desktop={clientWidth:0,getClientRects:()=>[],scrollTo:()=>{throw Error('hidden scroller');}};
 const set=source('setFocusedCarouselViewportRef',{focusedCarouselViewportRefs:refs});const store=stateStore({indices:{}});
 const scroll=source('scrollFocusedPostMediaTo',{focusedCarouselViewportRefs:refs,setPostMediaIndexByPostId:store.set('indices')});
 set('42',phone);set('42',desktop,'desktop');scroll('42',1,2,'instant');assert.equal(positions[0].left,300);
 set('42',null,'desktop');scroll('42',0,2,'instant');assert.equal(positions[1].left,0);assert.equal(store.state.indices['42'],0);
});
for (const status of [401,403,404]) test(`actual denied interaction read ${status} still clears protected rows`,async()=>{
 const h=readHarness(async()=>{throw {response:{status}};});await h.run('42',{force:true});assert.deepEqual(h.store.state.interactions['42'].likes,[]);assert.deepEqual(h.store.state.interactions['42'].comments.parents,[]);
});
