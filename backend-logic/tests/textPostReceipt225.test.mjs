import {beforeEach,expect,test,vi} from 'vitest';
const w=vi.hoisted(()=>{
 process.env.DOTENV_CONFIG_PATH='/nonexistent/text-receipt.env';process.env.SUPABASE_URL='http://127.0.0.1:9';process.env.SUPABASE_SERVICE_ROLE_KEY='fixture';
 process.env.RORA_VERIFIER_KEY_ACTIVE='test1';process.env.RORA_VERIFIER_KEY_TEST1=Buffer.alloc(32,7).toString('base64');
 delete process.env.EMBED_WORKER_URL;
 return {db:null,hidden:false,member:true,persona:10,gate:'approved',read:true,moderation:true,minor:true,contact:true,failRead:false,pause:null};
});
vi.mock('../shared/db.js',()=>({supabase:{from:(...a)=>w.db.client.from(...a),rpc:(...a)=>w.db.client.rpc(...a)},query:()=>{throw Error('unexpected SQL');}}));
vi.mock('../shared/logger.js',()=>({logger:{warn:vi.fn(),error:vi.fn(),info:vi.fn(),debug:vi.fn()}}));
vi.mock('../verseArch/verseModel.js',async load=>({...await load(),
 fetchSubAccountUser:async(user,type)=>w.member?{id:w.persona,user_id:user,versetype:type}:null,
 fetchVerseById:async()=>({verse_id:1,status:'active',is_predefined:true}),
 fetchActiveMembership:async()=>w.member?{status:'active',role:'member'}:null,
 upsertEmbeddingJob:async()=>{},getVersePost:async({postId})=>{if(w.failRead)throw Error('read down');return w.db.tables.rora_posts.find(x=>Number(x.id)===Number(postId));},
}));
vi.mock('../verseArch/shared/verseRuntimeContext.js',async load=>({...await load(),ensureManifest:async()=>({recipe:{key:'aesthetic'}})}));
vi.mock('../moderationArch/moderation/publicationGate.js',async load=>({...await load(),screenForPublication:async()=>{
 if(w.pause){const p=w.pause;w.pause=null;p.reached();await p.wait;}
 return {outcome:w.gate,reasonCodes:[],safeReason:'Fixture refusal'};
},gateBlockFor:gate=>gate.outcome==='held'?{hold:true}:null}));
vi.mock('../moderationArch/moderationHooks.js',async load=>({...await load(),moderateSharedContent:async()=>{},filterSinglePost:async p=>w.moderation?p:null}));
vi.mock('../verseArch/services/postReaderAccess.js',async load=>({...await load(),readPostItemsForViewer:async rows=>({readable:w.read?rows:[]})}));
vi.mock('../roraArch/services/contentAccessService.js',async load=>({...await load(),guardSingleContent:async p=>({item:w.minor?p:null})}));
vi.mock('../roraArch/services/contactBoundary.js',async load=>({...await load(),filterContactContent:async rows=>w.contact?rows:[]}));
vi.mock('../mediaArch/mediaRestrictions.js',()=>({recordPostMediaRestriction:async()=>{}}));
vi.mock('../verseArch/health/healthSignalRecorder.js',async load=>({...await load(),notePostPublication:async()=>{}}));
vi.mock('../verseArch/operationalTelemetry/contentEventEmitter.js',async load=>({...await load(),observeContentChange:()=>{}}));
import {createMemoryTables} from './helpers/memoryTables.mjs';
import {createAestheticPost,getTextPostOperation} from '../verseArch/verseService.js';
const KEY='bb741226-98ab-401a-90ae-17aab93a1590';
const req=(meta={},key=KEY,user=7)=>({headers:key?{'idempotency-key':key}:{},user:{id:user},body:{meta:JSON.stringify({caption:'[sweep-test] harmless text',verseType:'aesthetics',verseId:1,visibility:'private',...meta})},params:{},query:{},files:[],verseCtx:{userId:user,verseType:meta.verseType||'aesthetics',verseId:meta.verseId??1}});
async function invoke(fn,r){const res={statusCode:200,status(n){this.statusCode=n;return this;},json(body){this.body=body;return this;}};await fn(r,res);return res;}
const create=(meta={},key=KEY,user=7)=>invoke(createAestheticPost,req(meta,key,user));
const status=(key=KEY,user=7,extra={})=>invoke(getTextPostOperation,{...req({},key,user),params:{operationId:key},query:{verseType:'aesthetics',verseId:'1',...extra},verseCtx:{userId:user,verseType:extra.verseType||'aesthetics',verseId:Number(extra.verseId||1)}});
beforeEach(()=>{
 Object.assign(w,{hidden:false,member:true,persona:10,gate:'approved',read:true,moderation:true,minor:true,contact:true,failRead:false,pause:null});
 w.db=createMemoryTables({rora_posts:[],verse_text_post_operations:[],verses:[{verse_id:1,is_predefined:true}]},{rpc:{
 account_is_hidden:a=>{expect(a).toEqual({p_user_id:expect.any(Number)});return w.hidden;},
 create_verse_post:(a,t)=>{const post={id:t.rora_posts.length+1,user_id:a.p_user_id,verse_subaccount_id:a.p_verse_subaccount_id,verse_id:String(a.p_verse_id),verse_type:a.p_verse_type,metadata:a.p_metadata,media:[],text_content:a.p_caption};t.rora_posts.push(post);return post;},
 commit_verse_text_post_v1:(a,t)=>{
  const old=t.verse_text_post_operations.find(x=>x.user_id===a.p_user&&x.operation_id===a.p_operation);
  if(old){if(old.request_hash!==a.p_request_hash||old.persona_id!==a.p_persona||old.verse_id!==a.p_verse_id)throw Error('text_post_operation_conflict');return{state:old.state,replayed:true,post:structuredClone(t.rora_posts.find(x=>x.id===old.post_id)||null)};}
  const p=a.p_post?{...a.p_post,id:t.rora_posts.length+1}:null;if(p)t.rora_posts.push(p);
  const state=p?'committed':'refused';t.verse_text_post_operations.push({user_id:a.p_user,operation_id:a.p_operation,persona_id:a.p_persona,verse_type:a.p_verse_type,verse_id:a.p_verse_id,request_hash:a.p_request_hash,state,post_id:p?.id??null,created_at:new Date().toISOString()});return{state,replayed:false,post:structuredClone(p)};
 }
 }});
});
test('lost response: real handler + writer, one post and matching status',async()=>{
 const a=await create(),b=await create();expect(a.statusCode,JSON.stringify(a.body)).toBe(200);expect(b.statusCode,JSON.stringify(b.body)).toBe(200);
 expect(w.db.tables.rora_posts).toHaveLength(1);expect(a.body.postId).toBe(b.body.postId);
 const r=await status();expect(r.body.operation).toMatchObject({id:KEY,state:'committed',canReplay:false,personaId:'10',target:{kind:'verse_post',verseType:'aesthetics',verseId:1}});expect(r.body.postId).toBe(a.body.postId);
});
test('negative control: legacy unkeyed writes still produce two posts',async()=>{await create({},null);await create({},null);expect(w.db.tables.rora_posts).toHaveLength(2);});
test('changed payload, target, persona conflict and no additional row',async()=>{
 await create();for(const meta of [{caption:'different'},{verseId:2},{verseType:'tech'}])expect((await create(meta)).statusCode).toBe(409);
 w.persona=11;expect((await status()).statusCode).toBe(409);expect(w.db.tables.rora_posts).toHaveLength(1);
});
test('same key can be independent for another account but status never returns first account receipt',async()=>{await create();const r=await status(KEY,8);expect(r.body.operation.state).toBe('unknown');expect(r.body.post).toBeUndefined();});
test('late first request overtaken by exact retry still commits once; unknown is not absent',async()=>{
 let reached,release;const arrived=new Promise(r=>reached=r);w.pause={reached,wait:new Promise(r=>release=r)};
 const first=create();await arrived;expect((await status()).body.operation).toMatchObject({state:'unknown',canReplay:false});
 const second=await create();release();const late=await first;expect(late.body.postId).toBe(second.body.postId);expect(w.db.tables.rora_posts).toHaveLength(1);
});
test.each(['hidden','membership','persona'])('current %s authority loss denies before receipt/project',async kind=>{
 await create();if(kind==='hidden')w.hidden=true;if(kind==='membership')w.member=false;if(kind==='persona')w.persona=20;
 const s=await status(),r=await create();expect([403,409]).toContain(s.statusCode);expect([403,409,400]).toContain(r.statusCode);expect(s.body.post).toBeUndefined();expect(w.db.tables.rora_posts).toHaveLength(1);
});
test.each(['read','moderation','minor','contact'])('current %s guard withholds projection but keeps committed identity',async guard=>{
 const a=await create();w[guard]=false;const r=await status();expect(r.body).toMatchObject({ok:true,committed:true,postId:a.body.postId,operation:{state:'committed_unavailable'}});expect(r.body.post).toBeUndefined();
});
test('held own text returns normal projection without review/scan state; refusal reserves key',async()=>{
 w.gate='held';let r=await create();expect(r.body.operation.state).toBe('committed');expect(r.body.review).toBeUndefined();expect(r.body.post.metadata.moderationGate).toBeUndefined();
 w.gate='rejected';r=await create({},'cc741226-98ab-401a-90ae-17aab93a1590');expect(r.statusCode).toBe(422);expect(r.body.operation.state).toBe('refused');w.gate='approved';expect((await create({},'cc741226-98ab-401a-90ae-17aab93a1590')).statusCode).toBe(422);expect(w.db.tables.rora_posts).toHaveLength(1);
});
test('deleted and expired preserve terminal identity; neither replay inserts',async()=>{
 const a=await create();w.db.tables.rora_posts.length=0;expect((await status()).body).toMatchObject({postId:a.body.postId,operation:{state:'committed_unavailable'}});await create();expect(w.db.tables.rora_posts).toHaveLength(0);
 w.db.tables.verse_text_post_operations[0].created_at='2020-01-01T00:00:00Z';expect((await status()).body.operation.state).toBe('expired');expect((await create()).statusCode).toBe(410);expect(w.db.tables.rora_posts).toHaveLength(0);
});
test('malformed key and failing projection are not definite absence',async()=>{
 expect((await create({},'bad')).statusCode).toBe(400);expect(w.db.tables.rora_posts).toHaveLength(0);await create();w.failRead=true;const r=await status();expect(r.statusCode).toBe(503);expect(r.body.operation.state).toBe('unavailable');expect(r.body.post).toBeUndefined();
});

test('versioned client fixtures are real handler responses for every recovery state',async()=>{
 const fixture={version:'verse-text-post-2026-11-05.1',proof:'real handler + writer, synthetic authority/storage; no network'};
 const capture=async(name,p)=>{const r=await p;fixture[name]={status:r.statusCode,body:r.body};};
 await capture('unknown',status());await capture('committed',create());w.db.tables.rora_posts.length=0;
 await capture('committed_unavailable',status());await capture('conflict',create({caption:'different'}));
 w.hidden=true;await capture('denied',status());w.hidden=false;
 w.db.tables.verse_text_post_operations[0].created_at='2020-01-01T00:00:00Z';await capture('expired',status());
 w.gate='rejected';await capture('refused',create({},'cc741226-98ab-401a-90ae-17aab93a1590'));
 await capture('malformed',status('bad'));w.db.tables.verse_text_post_operations[0].created_at=new Date().toISOString();w.failRead=true;
 await capture('unavailable',status());
 const fs=await import('node:fs');const path=new URL('./fixtures/textPostReceipt225.json',import.meta.url);
 if(process.env.RORA_WRITE_FIXTURE==='1')fs.writeFileSync(path,JSON.stringify(fixture,null,2)+'\n');
 expect(fixture).toEqual(JSON.parse(fs.readFileSync(path,'utf8')));
});

test('legacy aesthetic spelling resolves the same canonical status target',async()=>{const r=await create({verseType:'aesthetic'});expect(r.statusCode,JSON.stringify(r.body)).toBe(200);expect(r.body.operation.target.verseType).toBe('aesthetics');expect((await status()).body.postId).toBe(r.body.postId);});
