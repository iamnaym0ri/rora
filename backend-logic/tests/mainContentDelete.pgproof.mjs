/** Real Main router + current-schema PostgREST deletion proof. Synthetic cookie
 * sessions replace requireAuth; only the Cloudflare provider returns a forced
 * failure. All deletion, validation and media queue code runs unchanged.
 * RORA_PROOF_STATE=/abs/state.json RORA_PROOF_EVIDENCE=/abs/receipt.json
 * node --experimental-test-module-mocks --test tests/mainContentDelete.pgproof.mjs
 */
import { before, after, test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { startMessagesProofStack } from './helpers/messagesProofStack.mjs';
import { proofEnvironment, mockRequireAuth, startMessagesApp, proofPeople, proofProvenance } from './helpers/messagesProofApp.mjs';
let stack, app, owner, other, mediaAuthority, cdnFailures=0;
const fixtures={}, evidence={...proofProvenance(),at:new Date().toISOString(),cases:[]};
const q=(sql,args=[])=>stack.query(sql,args);
const one=async(sql,args)=>(await q(sql,args))[0];
const record=(name,details={})=>evidence.cases.push({name,pass:true,...details});
async function request(cookie,method,path,body){const r=await fetch(`${app.base}/rora/main${path}`,{method,headers:{...(cookie?{cookie}:{}),'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()};}
async function session(userId){
 const r=await fetch(`${app.base}/test/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({userId})});assert.equal(r.status,200);
 const cookie=r.headers.get('set-cookie').split(';')[0];return (method,path,body)=>request(cookie,method,path,body);
}
async function seedPost(key,userId,{verse=false,withMedia=false}={}){
 const objectId=withMedia?randomUUID():null,objectKey=`main-delete-proof/${key}.jpg`,url=`https://storage.main-delete.invalid/storage/v1/object/public/rora-media/${objectKey}`;
 if(withMedia)await q("insert into owned_media_objects(id,bucket,object_key,owner_user_id,provenance,legacy_urls) values($1,'rora-media',$2,$3,'upload',array[$4])",[objectId,objectKey,userId,url]);
 const row=await one("insert into rora_posts(user_id,post_type,text_content,verse_type,verse_id,scope,visibility,media,metadata) values($1,'post',$2,$3,$4,$5,'public',$6,$7) returning id",[userId,`Synthetic ${key}`,verse?'aesthetics':null,verse?'aesthetics':null,verse?'verse':'shell',withMedia?JSON.stringify({visualMedia:[url]}):null,withMedia?JSON.stringify({storageObjects:[{bucket:'rora-media',objectKey}]}):'{}']);
 fixtures[key]={id:Number(row.id),objectId,objectKey,userId};
 await q('insert into rora_post_likes(post_id,user_id) values($1,$2)',[row.id,evidence.users.other]);
 await q("insert into rora_comments(post_id,user_id,text) values($1,$2,'Synthetic comment')",[row.id,evidence.users.other]);
 await q("insert into saved_content(user_id,content_id,content_type) values($1,$2,$3)",[evidence.users.other,String(row.id),verse?'verse_post':'main_post']);
}
async function snapshot(){
 const ids=Object.values(fixtures).map(f=>f.id),strings=ids.map(String);
 return {
  posts:await q('select id,user_id,verse_type from rora_posts where id=any($1::bigint[]) order by id',[ids]),
  likes:await q('select post_id,user_id from rora_post_likes where post_id=any($1::bigint[]) order by post_id,user_id',[ids]),
  comments:await q('select id,post_id,user_id,text from rora_comments where post_id=any($1::bigint[]) order by id',[ids]),
  saves:await q('select user_id,content_id,content_type from saved_content where content_id=any($1::text[]) order by content_id,user_id',[strings]),
  cleanup:await q("select object_id,bucket,object_key,completed_at from media_object_cleanup where object_key like 'main-delete-proof/%' order by object_key"),
  invalidation:await one("select generation,processed_generation,attempts,last_error_code from media_cache_invalidation where scope='media'")
 };
}
before(async()=>{
 for(const name of Object.keys(process.env))if(/SUPABASE|DATABASE|REDIS|EMBED|VISION|SESSION|BUNNY|FIREBASE|APNS|SENTRY|CLOUDFLARE/i.test(name))delete process.env[name];
 process.env.DOTENV_CONFIG_PATH='/nonexistent/main-delete-proof.env';
 stack=await startMessagesProofStack({state:process.env.RORA_PROOF_STATE,database:'msg_main_delete_acceptance',productionState:false,migrations:['TRACK_B_2026-10-05_main_content_delete.sql']});
 await proofEnvironment(stack);
 const realFetch=globalThis.fetch;globalThis.fetch=async(input,init)=>{if(new URL(String(input?.url||input)).hostname==='api.cloudflare.com'){cdnFailures++;return new Response(JSON.stringify({success:false}),{status:503,headers:{'content-type':'application/json'}});}return realFetch(input,init);};
 mockRequireAuth(mock);app=await startMessagesApp();
 const people=proofPeople(stack,{firstPerson:9490001});evidence.users={owner:await people.person('delete-owner'),other:await people.person('delete-other')};owner=await session(evidence.users.owner);other=await session(evidence.users.other);
 await q("insert into media_trusted_origins(origin,storage_origin,api_origin) values('https://storage.main-delete.invalid',true,false)");
 for(const key of ['single','batch_one','batch_two','unrelated_owner'])await seedPost(key,evidence.users.owner,{withMedia:true});
 await seedPost('other_owned',evidence.users.other,{withMedia:true});await seedPost('verse_owned',evidence.users.owner,{verse:true});
 mediaAuthority=await import('../mediaArch/ownedMedia.js');
});
after(async()=>{evidence.cdnFailures=cdnFailures;if(process.env.RORA_PROOF_EVIDENCE)writeFileSync(process.env.RORA_PROOF_EVIDENCE,JSON.stringify(evidence,null,2)+'\n');app?.close();await stack?.stop({keep:true});});

test('unauthenticated and other author cannot delete or change dependencies',async()=>{
 const before=await snapshot();
 for(const r of [await request(null,'DELETE',`/content/${fixtures.single.id}`),await request(null,'POST','/content/delete-batch',{postIds:[fixtures.single.id]})])assert.equal(r.status,401);
 const single=await other('DELETE',`/content/${fixtures.single.id}`);assert.equal(single.status,404);assert.deepEqual(single.body,{error:'Content not found'});
 assert.equal((await other('POST','/content/delete-batch',{postIds:[fixtures.single.id,fixtures.batch_one.id]})).status,404);
 assert.deepEqual(await snapshot(),before);record('unauthenticated401 and nonauthor404 leave posts/dependencies/queues untouched',{requests:4});
});
test('mixed ownership, missing id, Verse row and duplicate batch reject without deletion',async()=>{
 const before=await snapshot();
 for(const postIds of [[fixtures.single.id,fixtures.other_owned.id],[fixtures.single.id,999999999]])assert.equal((await owner('POST','/content/delete-batch',{postIds})).status,404);
 assert.equal((await owner('DELETE',`/content/${fixtures.verse_owned.id}`)).status,404);
 assert.equal((await owner('POST','/content/delete-batch',{postIds:[fixtures.single.id,fixtures.single.id]})).status,400);
 assert.deepEqual(await snapshot(),before);record('mixed/missing/Verse404 and duplicate400 preserve exact precheck boundary',{requests:4});
});
test('database failure rolls back every dependent delete and permits an intact retry',async()=>{
 const before=await snapshot();
 await q("CREATE FUNCTION fixture_fail_main_post_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic post delete failure'; END $$");
 await q('CREATE TRIGGER fixture_fail_main_post_delete BEFORE DELETE ON rora_posts FOR EACH ROW EXECUTE FUNCTION fixture_fail_main_post_delete()');
 try {
  assert.equal((await owner('DELETE',`/content/${fixtures.single.id}`)).status,500);
  assert.deepEqual(await snapshot(),before,'failed single delete must preserve post and interactions');
  assert.equal((await owner('POST','/content/delete-batch',{postIds:[fixtures.batch_one.id,fixtures.batch_two.id]})).status,500);
  assert.deepEqual(await snapshot(),before,'failed batch delete must preserve the exact pre-request state');
 } finally {
  await q('DROP TRIGGER fixture_fail_main_post_delete ON rora_posts');
  await q('DROP FUNCTION fixture_fail_main_post_delete()');
  // This failure-injection scenario has its own retry budget; keep the real
  // router limiter enabled while isolating the following successful scenario.
  const {resetRateLimitKey}=await import('../shared/rateLimit.js');
  await resetRateLimitKey({key:`delete-batch:${evidence.users.owner}`});
 }
 record('database failure500 rolls back single and batch interactions, posts and cleanup; subsequent tests retry successfully',{single:500,batch:500});
});
test('author single delete succeeds despite real CDN purge failure; durable media work survives',async()=>{
 const {id,objectId,objectKey}=fixtures.single;
 assert.equal((await owner('GET',`/content/${id}`)).status,200);assert.ok(await mediaAuthority.authorizeOwnedMedia({id:objectId,viewerId:null}));
 const before=await snapshot(),failedBefore=cdnFailures,res=await owner('DELETE',`/content/${id}`);assert.equal(res.status,200);assert.deepEqual(res.body,{deleted:true,postId:id});
 const after=await snapshot();assert.ok(!after.posts.some(p=>Number(p.id)===id));for(const key of ['likes','comments'])assert.ok(!after[key].some(p=>Number(p.post_id)===id));assert.ok(!after.saves.some(p=>p.content_id===String(id)));
 const cleanup=after.cleanup.find(r=>r.object_id===objectId);assert.ok(cleanup);assert.equal(cleanup.object_key,objectKey);assert.equal(cleanup.completed_at,null);
 assert.ok(Number(after.invalidation.generation)>Number(before.invalidation.generation));assert.ok(Number(after.invalidation.generation)>Number(after.invalidation.processed_generation));assert.equal(after.invalidation.last_error_code,'purge_failed');assert.equal(cdnFailures-failedBefore,1);
 assert.equal(await mediaAuthority.authorizeOwnedMedia({id:objectId,viewerId:null}),null);assert.equal(await mediaAuthority.authorizeOwnedMedia({id:objectId,viewerId:evidence.users.other}),null);assert.ok(await mediaAuthority.authorizeOwnedMedia({id:objectId,viewerId:evidence.users.owner}));
 record('single200 removes post/dependencies; pending invalidation plus object cleanup survives provider503',{status:res.status,body:res.body,anonymousAndOtherDenied:true,ownerObjectPendingCleanup:true,invalidation:after.invalidation,cleanupQueued:true});
});
test('deleted post vanishes from detail/list; repeated single404 has no further effects',async()=>{
 const id=fixtures.single.id,before=await snapshot(),failedBefore=cdnFailures;
 for(const viewer of [owner,other])assert.equal((await viewer('GET',`/content/${id}`)).status,404);
 const list=await owner('GET','/content/list?limit=80');assert.equal(list.status,200);assert.ok(!list.body.items.some(p=>p.id===id));
 const repeat=await owner('DELETE',`/content/${id}`);assert.equal(repeat.status,404);assert.deepEqual(repeat.body,{error:'Content not found'});assert.deepEqual(await snapshot(),before);assert.equal(cdnFailures,failedBefore);
 record('single retry404 is effect-idempotent and detail/list no longer contain post',{detailStatuses:[404,404],repeatStatus:404});
});
test('author batch deletes only requested owned Main rows and repeats404 without new effects',async()=>{
 const postIds=[fixtures.batch_one.id,fixtures.batch_two.id],before=await snapshot();
 // Advance only the clone's dispatcher retry time after its preceding failure.
 await q("update media_cache_invalidation set next_attempt_at=now()-interval '1 second' where scope='media'");
 const failedBefore=cdnFailures,res=await owner('POST','/content/delete-batch',{postIds});assert.equal(res.status,200);assert.deepEqual(res.body,{deleted:true,postIds,count:2});
 const after=await snapshot();assert.deepEqual(after.posts.map(p=>Number(p.id)),before.posts.map(p=>Number(p.id)).filter(id=>!postIds.includes(id)));
 assert.ok(Number(after.invalidation.generation)>Number(before.invalidation.generation));assert.equal(cdnFailures-failedBefore,1);assert.equal(after.invalidation.last_error_code,'purge_failed');
 for(const key of ['batch_one','batch_two']){const cleanup=after.cleanup.find(r=>r.object_id===fixtures[key].objectId);assert.ok(cleanup);assert.equal(cleanup.completed_at,null);assert.equal((await owner('GET',`/content/${fixtures[key].id}`)).status,404);}
 assert.equal((await owner('POST','/content/delete-batch',{postIds})).status,404);assert.deepEqual(await snapshot(),after);
 record('batch200 count2 queues both objects; repeated404 leaves state unchanged',{status:res.status,body:res.body,repeatStatus:404});
});
test('unrelated owner, other author and Verse fixtures retain posts, interactions, saves and media',async()=>{
 const all=await snapshot();for(const key of ['unrelated_owner','other_owned','verse_owned']){const f=fixtures[key];assert.ok(all.posts.some(p=>Number(p.id)===f.id));assert.ok(all.likes.some(p=>Number(p.post_id)===f.id));assert.ok(all.comments.some(p=>Number(p.post_id)===f.id));assert.ok(all.saves.some(p=>p.content_id===String(f.id)));if(f.objectId){assert.ok(!all.cleanup.some(r=>r.object_id===f.objectId));assert.ok(await mediaAuthority.authorizeOwnedMedia({id:f.objectId,viewerId:null}));}}
 record('three unrelated fixtures fully preserved',{preserved:['unrelated_owner','other_owned','verse_owned'],remainingPosts:all.posts.length});
});
