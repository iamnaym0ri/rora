// Independent, offline review. Evaluate exact Git modules in an isolated VM;
// persistence/enrichment are synthetic and no real DB/network module can load.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../../../../..');
const SOURCE = '2fb0be782b152b83553d5304c053738dc10a3dad';
const BASE = '8de78a8b100e91055ed02401c9864bdb53af21c2';
const blob = (file, ref = SOURCE) => execFileSync('git', ['show', `${ref}:${file}`], {cwd: ROOT, encoding: 'utf8'});
const clean = value => JSON.parse(JSON.stringify(value));

// Reuse only the published read-only PostgREST simulator, not its expectations.
// The source below is recorded by commit and extracted with explicit boundaries.
const fixtureFile = 'backend-logic/tests/mainBatch4JoinedFeed.test.mjs';
const fixture = blob(fixtureFile);
const dbSource = fixture.slice(fixture.indexOf('function splitTop('), fixture.indexOf("const timestamp ="));
assert(dbSource.includes('function database(tables)'));
const h = {db: null, hiddenOwners: [], hiddenPosts: [], heldPosts: [], freshPosts: null, failTable: null, reads: []};
const database = new Function('h', `${dbSource}\nreturn database;`)(h);
const logger = {warn() {}, error() {}, info() {}};
const mocks = {
  'backend-logic/shared/db.js': {supabase: {from: (...a) => h.db.from(...a), rpc: (...a) => h.db.rpc(...a)}},
  'backend-logic/shared/logger.js': {logger},
  'backend-logic/roraArch/contracts/verseMetadataRegistry.js': {getVerseMetadataBatch: async () => []},
  'backend-logic/roraArch/contracts/rendererRegistry.js': {resolveRenderer: () => null},
  'backend-logic/roraArch/services/savedContentService.js': {checkSavedBatch: async () => new Set()},
  'backend-logic/verseArch/outreach/outreachDraftGuardInstance.js': {outreachDraftGuard: {filterRows: async rows => rows}},
  'backend-logic/moderationArch/moderationHooks.js': {
    filterPosts: async rows => rows.filter(row => !h.hiddenPosts.includes(row.id)).map(row => h.heldPosts.includes(row.id)
      ? {...row, _moderation: {moderationState: 'quarantined'}} : row),
    annotatePacketsForFeed: async packets => packets,
  },
  'backend-logic/mediaArch/mediaProjection.js': {projectMediaDeep: value => value},
};

async function loader(ref, overrides = mocks, env = {}) {
  const context = vm.createContext({URL, URLSearchParams, Buffer, structuredClone, setTimeout, clearTimeout, process: {env}});
  const cache = new Map(), loaded = [];
  function synthetic(id, exports) {
    const names = Object.keys(exports);
    return new vm.SyntheticModule(names, function () {for (const name of names) this.setExport(name, exports[name]);}, {context, identifier: id});
  }
  async function get(id) {
    if (cache.has(id)) return cache.get(id);
    let mod;
    if (overrides[id]) mod = synthetic(id, overrides[id]);
    else if (['crypto','node:crypto','path','node:path','url','node:url'].includes(id)) mod = synthetic(id, await import(id));
    else {
      assert(id.startsWith('backend-logic/') || id === 'shared/auth/birthdayPolicy.js', `Unexpected module: ${id}`);
      assert(!/(shared\/db|shared\/logger)\.js$/.test(id), 'Never load live persistence/logger');
      mod = new vm.SourceTextModule(blob(id, ref), {context, identifier: id});
      loaded.push(id);
    }
    cache.set(id, mod);
    return mod;
  }
  return {loaded, async import(id) {
    const mod = await get(id);
    if (mod.status === 'unlinked') await mod.link((spec, parent) => get(spec.startsWith('.') ? path.posix.normalize(path.posix.join(path.posix.dirname(parent.identifier), spec)) : spec));
    if (mod.status !== 'evaluated') await mod.evaluate();
    return mod.namespace;
  }};
}

const timestamp = '2026-10-01T00:00:00.123456Z';
const persona = (id, user_id, verse_id) => ({id, user_id, verse_id, versetype: 'aesthetic_club', deactivated_at: null, acc_settings: {}, profiledata: {}});
const verse = verse_id => ({verse_id, owner_user_id: 7, slug: `duplicate-${verse_id}`, status: 'active', visibility: 'public', template_key: 'aesthetic_club', is_predefined: false, compiled_payload: {name: 'Duplicate', manifest: {recipe: {key: 'reader'}}}});
const post = (id, extra = {}) => ({id, user_id: 7, verse_id: '11', verse_type: 'self_verse', verse_subaccount_id: 71, visibility: 'public', archived_at: null, post_type: 'verse_post', created_at: timestamp, text_content: `Work ${id}`, metadata: {reader: {kind: 'work', title: `Work ${id}`, discussionEnabled: true}}, ...extra});
let tables;
function reset(posts = [post(1)]) {
  Object.assign(h, {hiddenOwners: [], hiddenPosts: [], heldPosts: [], freshPosts: null, failTable: null, reads: []});
  tables = {verses: [verse(11), verse(12)], verse_sub_accounts: [persona(71,7,11), persona(72,7,12), persona(81,8,11), persona(82,8,12)],
    verse_memberships: [{user_id:8,verse_id:11,subaccount_id:81,status:'active'}, {user_id:8,verse_id:12,subaccount_id:82,status:'active'}],
    rora_posts: posts, friends: [], rora: [{id:7,username:'Owner'}, {id:8,birth_date:'1990-01-01'}]};
  h.db = database(tables);
}
async function invoke(handler, {limit = 2, before, user = 8} = {}) {
  const res = {statusCode:200,status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;}};
  await handler({session:{user:{id:user}},query:{limit,...(before?{before}:{})}},res);
  return clean({status:res.statusCode,...res.body});
}
const ids = result => result.packets.map(p => Number(p.content.contentId));
const current = await loader(SOURCE), old = await loader(BASE);
const {getJoinedVerseFeed: handler} = await current.import('backend-logic/roraArch/services/contentDeliveryService.js');
const {getJoinedVerseFeed: oldHandler} = await old.import('backend-logic/roraArch/services/contentDeliveryService.js');
const checks = [];
const check = async (name, fn) => {await fn(); checks.push(name);};

await check('negative reproduction: R12 admits private member work; candidate withholds it and preserves owner access', async () => {
  reset([post(1,{visibility:'private'})]);
  assert.deepEqual(ids(await invoke(oldHandler)),[1]);
  assert.deepEqual(ids(await invoke(handler)),[]);
  assert.deepEqual(ids(await invoke(handler,{user:7})),[1]);
});
await check('both ordinary and representative paths exclude private works and keep duplicate Verse IDs distinct', async () => {
  reset([post(4,{visibility:'private'}),post(3),post(2,{visibility:'private',verse_id:'12',verse_subaccount_id:72}),post(1,{verse_id:'12',verse_subaccount_id:72})]);
  const out=await invoke(handler,{limit:1});assert.deepEqual(ids(out),[3,1]);assert.deepEqual(out.packets.map(p=>p.verse.verseId),[11,12]);
});
for (const condition of ['archive','owner-hidden','quarantine','held','blocked','prohibited','minor','no-membership','wrong-author-persona','wrong-member-persona','inactive-persona']) {
  await check(`current authority withholds ${condition}`, async () => {
    reset();
    if(condition==='archive') tables.rora_posts[0].metadata.reader.archivedAt=timestamp;
    if(condition==='owner-hidden')h.hiddenOwners=[7];
    if(condition==='quarantine')tables.verse_platform_containment=[{verse_id:11,state:'quarantined'}];
    if(condition==='held')h.heldPosts=[1];
    if(condition==='blocked')h.hiddenPosts=[1];
    if(condition==='prohibited')tables.rora_posts[0].metadata.contentClassification='prohibited';
    if(condition==='minor'){tables.rora_posts[0].metadata.contentWarning=true;tables.rora[1].birth_date='2020-01-01';}
    if(condition==='no-membership')tables.verse_memberships=[];
    if(condition==='wrong-author-persona')tables.rora_posts[0].verse_subaccount_id=72;
    if(condition==='wrong-member-persona')tables.verse_memberships[0].subaccount_id=82;
    if(condition==='inactive-persona')tables.verse_sub_accounts[2].deactivated_at=timestamp;
    const out=await invoke(handler);assert.equal(out.status,200);assert.deepEqual(ids(out),[]);
  });
}
await check('authorized current payload replaces stale candidate and scope/author moves are withheld',async()=>{
  reset();h.freshPosts=[post(1,{text_content:'Fresh authorized'})];assert.equal((await invoke(handler)).packets[0].payload.text,'Fresh authorized');
  h.freshPosts=[post(1,{verse_id:'12',verse_subaccount_id:72})];assert.deepEqual(ids(await invoke(handler)),[]);
  h.freshPosts=[post(1,{verse_subaccount_id:81,user_id:8})];assert.deepEqual(ids(await invoke(handler)),[]);
});
await check('authority read failure returns 500 without packets',async()=>{
  reset();h.failTable='verse_memberships';assert.deepEqual(await invoke(handler),{status:500,error:'Failed to fetch joined-verse feed'});
});
await check('five-scan empty page continues, with raw cursor and six-digit timestamp preserved',async()=>{
  reset(Array.from({length:12},(_,i)=>post(12-i,{visibility:i<10?'private':'public'})));
  const a=await invoke(handler,{limit:1});assert.deepEqual(ids(a),[]);assert.equal(a.hasMore,true);assert.equal(a.nextCursor,`${timestamp}|3`);
  assert.equal(h.reads.filter(r=>r.table==='rora_posts'&&r.limit===3).length,5);
  const b=await invoke(handler,{limit:1,before:a.nextCursor});assert.deepEqual(ids(b),[2]);
  const c=await invoke(handler,{limit:1,before:b.nextCursor});assert.deepEqual(ids(c),[1]);assert.equal(c.hasMore,false);assert.equal(c.nextCursor,null);
});
await check('representatives do not move cursor',async()=>{
  reset([post(5),post(4),post(3),post(1,{verse_id:'12',verse_subaccount_id:72})]);
  const first=await invoke(handler,{limit:1});assert(ids(first).includes(1));assert.equal(first.nextCursor,`${timestamp}|5`);
  assert.deepEqual(ids(await invoke(handler,{limit:1,before:first.nextCursor})),[4]);
});
let paginationCases=0;
await check('exhaustive visibility masks preserve all admitted rows exactly once across cursor pages',async()=>{
  for(let mask=0;mask<512;mask++)for(const limit of [1,2,4]){
    const rows=Array.from({length:9},(_,i)=>post(9-i,{visibility:mask&(1<<i)?'public':'private'}));reset(rows);
    const expected=rows.filter(r=>r.visibility==='public').map(r=>r.id),actual=[];
    let cursor=`${timestamp}|99`,pages=0;const seen=new Set();
    while(true){assert(++pages<=10);assert(!seen.has(cursor));seen.add(cursor);const out=await invoke(handler,{limit,before:cursor});
      assert.equal(out.status,200);actual.push(...ids(out));if(!out.hasMore){assert.equal(out.nextCursor,null);break;}assert(out.nextCursor);cursor=out.nextCursor;}
    assert.deepEqual(actual,expected);paginationCases++;
  }
});
await check('invite-only active seat and exact mutual follow remain usable',async()=>{
  reset([post(1,{visibility:'followers'})]);tables.verses[0].visibility='invite_only';assert.deepEqual(ids(await invoke(handler)),[1]);
  tables.verse_sub_accounts[0].acc_settings={settings:{privacy:{accountPrivate:true}},following:[81]};assert.deepEqual(ids(await invoke(handler)),[]);
  tables.verse_sub_accounts[2].acc_settings.following=[71];assert.deepEqual(ids(await invoke(handler)),[1]);
});
await check('predefined legacy unscoped seats retain access and mutual-follow privacy',async()=>{
  reset([post(1,{verse_id:'aesthetics',verse_type:'aesthetics'})]);
  tables.verses=[{...verse(21),is_predefined:true,template_key:'aesthetics'}];
  tables.verse_sub_accounts=[{...persona(71,7,null),versetype:'aesthetics'},{...persona(81,8,null),versetype:'aesthetics'}];
  tables.verse_memberships=[];tables.media_legacy_context_aliases=[{context_label:'aesthetics',verse_type:'aesthetics'}];
  assert.deepEqual(ids(await invoke(handler)),[1]);
  tables.verse_user_settings=[{user_id:7,verse_type:'aesthetics',settings:{privacy:{accountPrivate:true}}}];
  assert.deepEqual(ids(await invoke(handler)),[]);
  tables.verse_sub_accounts[0].acc_settings.following=[81];tables.verse_sub_accounts[1].acc_settings.following=[71];
  assert.deepEqual(ids(await invoke(handler)),[1]);
});
await check('shared seat rule rejects membership-named persona from a sibling Verse',async()=>{
  const now=await current.import('backend-logic/roraArch/contracts/versePostReadRule.js');
  const before=await old.import('backend-logic/roraArch/contracts/versePostReadRule.js');
  const args=[verse(11),8,{status:'active',subaccount_id:82},[persona(82,8,12)]];
  assert.equal(before.viewerSeatPersona(...args).id,82);assert.equal(now.viewerSeatPersona(...args),null);
});

// Execute the exact changed safeAvatar function, with the real validated URL
// policy and media resolver. Only the unexported function is extracted; this
// is narrower than a full Reader service test and is labelled accordingly.
const mediaLoader=await loader(SOURCE,{'backend-logic/shared/logger.js':{logger}}, {
  SUPABASE_URL:'https://storage.fixture.invalid',RORA_PUBLIC_MEDIA_ORIGIN:'https://api.fixture.invalid',RORA_MEDIA_REFERENCE_SECRET:'isolated-review-key',
});
const policy=await mediaLoader.import('backend-logic/verseArch/schemas/channelHubAccountUrlPolicy.js');
const media=await mediaLoader.import('backend-logic/mediaArch/mediaProjection.js');
const reference=await mediaLoader.import('backend-logic/mediaArch/mediaReference.js');
function avatarFunction(ref){const src=blob('backend-logic/verseArch/recipes/readerRuntimeService.js',ref);const block=src.slice(src.indexOf('function safeAvatar('),src.indexOf('function storedProfileResourceId('));
  return new Function('normalizeChannelHubAccountUrl','projectMediaUrl','isObject',`${block}\nreturn safeAvatar;`)(policy.normalizeChannelHubAccountUrl,media.projectMediaUrl,value=>value&&typeof value==='object'&&!Array.isArray(value));}
const safeAvatar=avatarFunction(SOURCE),oldAvatar=avatarFunction(BASE);
await check('negative avatar reproduction and original object/cache-buster preservation',()=>{
  const legacy='https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/personas/fixture/avatar.jpg?v=7';
  assert.equal(oldAvatar(legacy).src,legacy);const projected=safeAvatar(legacy).src;assert.notEqual(projected,legacy);
  assert.equal(new URL(projected).origin,'https://api.fixture.invalid');assert.equal(new URL(projected).searchParams.get('v'),'7');
  const identity=reference.resolveOwnMediaUrl(projected);assert.equal(identity.bucket,'rora-media');assert.equal(identity.objectKey,'personas/fixture/avatar.jpg');
  assert.equal(safeAvatar(projected).src,projected);
});
await check('external/relative identities stay unchanged; unsafe schemes refuse; Resource Core remains opaque',()=>{
  for(const value of ['/media/owned/123','https://external.fixture.invalid/a.jpg','https://untrusted.supabase.co/storage/v1/object/public/rora-media/a.jpg'])assert.equal(safeAvatar(value).src,value);
  for(const value of ['javascript:alert(1)','data:image/png;base64,AAAA',''])assert.equal(safeAvatar(value),null);
  assert.deepEqual(safeAvatar({resourceId:'resource-fixture',renditionKey:'avatar'}),{resourceId:'resource-fixture',renditionKey:'avatar'});
});
const output={reviewedCommit:SOURCE,baseline:BASE,checks,checksPassed:checks.length,paginationCases,
  loadedExactModules:current.loaded,mediaModules:mediaLoader.loaded,
  limitations:['No Vitest installed in managed checkout; server 77/77 transcript reviewed but not independently rerun.',
    'Persistence/moderation/enrichment are isolated; DB simulator reused from exact server test, independent expectations added.',
    'Avatar helper and real resolver exercised; full Reader service callbacks and live decode were not rerun.',
    'No production, credential, network, device, install or build access.']};
fs.writeFileSync(path.join(HERE,'runtime-checks.json'),JSON.stringify(output,null,2)+'\n');
process.stdout.write(JSON.stringify({pass:true,checks:checks.length,paginationCases,exactModules:current.loaded.length,mediaModules:mediaLoader.loaded.length})+'\n');
