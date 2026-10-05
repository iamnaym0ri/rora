/** Main acceptance F1, publication feedback, S8 against a current-schema clone.
 * sg docker -c "node --experimental-test-module-mocks tests/mainAcceptanceContent.pgproof.mjs --state=/abs/private/state.json --out=/abs/receipt.json"
 * Only synthetic rows. Real handlers, models, RPCs, moderation and PostgREST.
 * External fan-out and the embed-worker kick are stubbed; race/failure injection
 * is at the local PostgREST proxy. No production writes or provider requests.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import http from 'node:http';
import { mock } from 'node:test';
import pg from 'pg';
import { clone, hs256 } from './helpers/currentSchemaProofDatabase.mjs';
const opts=Object.fromEntries(process.argv.slice(2).map(s=>{const i=s.indexOf('=');return [s.slice(2,i),s.slice(i+1)];}));
assert.ok(opts.state?.startsWith('/')); assert.ok(opts.out?.startsWith('/'));
const state=JSON.parse(readFileSync(opts.state,'utf8'));
const database='main_acceptance_content_proof';
const docker=(args)=>execFileSync('docker',args,{encoding:'utf8',stdio:['pipe','pipe','pipe']});
const restName=`${state.network}-main-content-rest`;
const baselinePath=new URL('../verseArch/verseService.acceptanceBaseline.tmp.mjs',import.meta.url);
const evidence={at:new Date().toISOString(),database,template:state.templates.current,cells:[],schema:{},requests:0};
let db,proxy,verse,main,delivery,access,supabase,runtime,blockState=false,gateRace=null,raceWait=[],conflicts=0;
const U={author:99101,member:99102,outsider:99103,blocked:99104};
const SUB={author:99111,member:99112,blocked:99114};
const selfVerse=99120,selfSub=99121;
const q=(sql,args=[])=>db.query(sql,args);
const one=async(sql,args)=>(await q(sql,args)).rows[0];
const response=()=>({statusCode:200,body:null,locals:{},headers:{},setHeader(k,v){this.headers[k]=v;},set(k,v){this.headers[k]=v;return this;},status(n){this.statusCode=n;return this;},json(v){this.body=v;return this;}});
const reqFor=(userId=U.author,query={},body={})=>({session:{user:{id:userId,username:`content-${userId}`,name:'Synthetic author'}},user:{id:userId},headers:{'x-request-id':'main-acceptance-content-proof'},params:{},query,body,files:[],viewerEligibility:{mayViewMature:true,isAdult:true,ageKnown:true}});
async function call(handler,req){const res=response();runtime.attachVerseRuntimeContext(req,res,()=>{});await handler(req,res);return res;}
async function cell(name,fn){try{const observed=await fn();evidence.cells.push({name,pass:true,...(observed||{})});console.log(JSON.stringify({name,pass:true}));}catch(error){evidence.cells.push({name,pass:false,error:String(error.stack||error).slice(0,1400)});console.log(JSON.stringify({name,pass:false,error:error.message}));}}
async function seed(){
  for(const userId of Object.values(U)) await q("INSERT INTO rora(id,username,name,email,password,birth_date) VALUES($1,$2,'Acceptance content fixture',$3,'synthetic','1990-01-01')",[userId,`content-${userId}`,`content-${userId}@example.invalid`]);
  await q("INSERT INTO verses(verse_id,is_predefined,status,visibility,slug,template_key,compiled_payload) VALUES(1,true,'active','public','aesthetics','aesthetics','{}')");
  for(const key of Object.keys(SUB)){
    await q("INSERT INTO verse_sub_accounts(id,user_id,verse_id,versetype,acc_settings) VALUES($1,$2,1,'aesthetics','{}')",[SUB[key],U[key]]);
    await q("INSERT INTO verse_memberships(verse_id,user_id,subaccount_id,role,status) VALUES(1,$1,$2,'member','active')",[U[key],SUB[key]]);
  }
  await q("INSERT INTO user_blocks(user_id,blocked_user_id,kind) VALUES($1,$2,'block')",[U.author,U.blocked]);
  await q("INSERT INTO verses(verse_id,owner_user_id,is_predefined,status,visibility,slug,template_key,compiled_payload) VALUES($1,$2,false,'active','private','acceptance-self','aesthetic_club','{}')",[selfVerse,U.author]);
  await q("INSERT INTO verse_sub_accounts(id,user_id,verse_id,versetype,acc_settings) VALUES($1,$2,$3,'aesthetic_club','{}')",[selfSub,U.author,selfVerse]);
  await q("INSERT INTO verse_memberships(verse_id,user_id,subaccount_id,role,status) VALUES($1,$2,$3,'owner','active')",[selfVerse,U.author,selfSub]);
  await q("INSERT INTO moderation_policy_versions(version,policy_config,is_active,activated_at) VALUES('acceptance-proof',$1,true,now())",[JSON.stringify({textBlocklist:['acceptance-held-fixture'],autoRemovePatterns:['acceptance-refused-fixture'],classifiers:{textPatternMatching:true,mediaScanning:false,rateLimitChecks:false},autoQuarantineThresholds:{reportCount:5,confidenceScore:.9},autoFlagThresholds:{reportCount:2,confidenceScore:.6},rateLimits:{postsPerHour:1000}})]);
}
async function start(){
  await clone({state:opts.state,template:'current',database});
  db=new pg.Client({host:state.host,user:'postgres',database});await db.connect();
  evidence.schema.columns=(await q("select table_name,column_name,data_type,column_default from information_schema.columns where table_schema='public' and table_name in ('rora_posts','rora_comments') and column_name in ('created_at','updated_at','edited_at') order by table_name,column_name")).rows;
  evidence.schema.timezone=(await q('SHOW timezone')).rows[0];
  evidence.schema.rpc=await one("select md5(pg_get_functiondef('public.get_verse_post(integer,bigint)'::regprocedure)) md5");
  assert.equal(evidence.schema.rpc.md5,'2943e622feeb8ab5b09f9c8831a8f6ca');
  await seed();
  const secret=randomBytes(48).toString('base64url');const now=Math.floor(Date.now()/1000);
  const token=hs256({role:'service_role',iat:now,exp:now+3600},secret);
  docker(['run','-d','--name',restName,'--network',state.network,'--label','rora.restore=quarantine','--memory=256m','--cpus=1','-e',`PGRST_DB_URI=postgres://authenticator@${state.host}:5432/${database}`,'-e','PGRST_DB_SCHEMAS=public','-e','PGRST_DB_ANON_ROLE=anon','-e',`PGRST_JWT_SECRET=${secret}`,'postgrest/postgrest:v14.12']);
  const restUrl=`http://${JSON.parse(docker(['inspect',restName]))[0].NetworkSettings.Networks[state.network].IPAddress}:3000`;
  for(let i=0;i<100;i++){try{if((await fetch(restUrl,{headers:{authorization:`Bearer ${token}`}})).ok)break;}catch{} await new Promise(r=>setTimeout(r,200));}
  proxy=http.createServer((req,res)=>{
    evidence.requests++;
    const target=new URL(req.url.replace(/^\/rest\/v1/,'')||'/',restUrl);
    if(blockState && target.pathname==='/moderation_subject_state' && req.method==='GET'){res.writeHead(503,{'content-type':'application/json'});return res.end(JSON.stringify({code:'fixture_unavailable',message:'synthetic state read failure'}));}
    const forward=()=>{const up=http.request(target,{method:req.method,headers:{...req.headers,host:target.host}},answer=>{if(answer.statusCode===409 && target.pathname==='/rora_posts')conflicts++;res.writeHead(answer.statusCode,answer.headers);answer.pipe(res);});up.on('error',()=>{res.writeHead(502);res.end();});req.pipe(up);};
    // Both create attempts must observe the receipt absent before either inserts.
    if(gateRace && target.pathname==='/client_operation_receipts' && target.searchParams.get('operation_id')===`eq.${gateRace}` && raceWait.length<2){
      raceWait.push(forward);if(raceWait.length===2){const waiting=raceWait;gateRace=null;for(const send of waiting)send();}return;
    }
    forward();
  });
  await new Promise(r=>proxy.listen(0,'127.0.0.1',r));
  for(const name of Object.keys(process.env))if(/SUPABASE|DATABASE|REDIS|EMBED|VISION|RORA_|SESSION|BUNNY|FIREBASE|APNS|SENTRY/i.test(name))delete process.env[name];
  Object.assign(process.env,{NODE_ENV:'test',DOTENV_CONFIG_PATH:'/nonexistent/acceptance-proof.env',SUPABASE_URL:`http://127.0.0.1:${proxy.address().port}`,SUPABASE_SERVICE_ROLE_KEY:token,LOG_LEVEL:'silent',RORA_VERIFIER_KEY_ACTIVE:'proof',RORA_VERIFIER_KEY_PROOF:randomBytes(32).toString('base64'),RORA_PUBLICATION_GATE:'enforce',RORA_PUSH_ENABLED:'false'});
  // External side effects only. All policy, storage rows, authority and DB APIs remain real.
  const inbox=await import('../roraArch/services/inboxService.js');mock.module('../roraArch/services/inboxService.js',{namedExports:Object.fromEntries(Object.entries(inbox).map(([k,v])=>[k,typeof v==='function'?async()=>null:v]))});
  const friend=await import('../roraArch/services/friendActivityService.js');mock.module('../roraArch/services/friendActivityService.js',{namedExports:{...friend,emitPostedMainContent:async()=>null}});
  ({supabase}=await import('../shared/db.js'));runtime=await import('../verseArch/shared/verseRuntimeContext.js');
  verse=await import('../verseArch/verseService.js');main=await import('../roraArch/services/mainContentService.js');delivery=await import('../roraArch/services/contentDeliveryService.js');access=await import('../roraArch/services/mainPostAccess.js');
}
let postId,heldId;
try{
 await start();
 await cell('F1 actual composer produces a numeric predefined post',async()=>{
   const req=reqFor(U.author,{}, {meta:JSON.stringify({verseId:1,verseType:'aesthetics',caption:'Acceptance author fixture',visibility:'public'})});
   const res=await call(verse.createAestheticPost,req);assert.equal(res.statusCode,200,JSON.stringify(res.body));postId=res.body.postId;assert.ok(postId);
   const row=await one('select id,user_id,verse_subaccount_id,verse_type,verse_id,scope from rora_posts where id=$1',[postId]);assert.equal(row.verse_id,'1');assert.equal(row.user_id,U.author);assert.equal(row.scope,'verse');const elapsed=await one("select abs(extract(epoch from now()-(created_at at time zone 'UTC')))::float8 seconds from rora_posts where id=$1",[postId]);assert.ok(elapsed.seconds<30);return {post:row,utcDefaultAgeSeconds:elapsed.seconds};
 });
 await cell('F1 baseline handler returns 404 while author RPC returns exact row',async()=>{
   const {data,error}=await supabase.rpc('get_verse_post',{p_user_id:U.author,p_post_id:postId});assert.ifError(error);assert.equal(Number(data.id),Number(postId));
   const source=execFileSync('git',['show','ad9c5d83:backend-logic/verseArch/verseService.js'],{encoding:'utf8'});writeFileSync(baselinePath,source);
   const old=await import(baselinePath.href);const res=await call(old.getAestheticPost,reqFor(U.author,{postId,verseId:1,verseType:'aesthetics'}));assert.equal(res.statusCode,404);assert.equal(res.body.error,'Post not found');return {rpcAuthorRow:true,http:res.statusCode};
 });
 await cell('F1 author detail succeeds with explicit type/id, id only, and inferred coordinates',async()=>{
   for(const extra of [{verseId:1,verseType:'aesthetics'},{verseId:1},{}]){const res=await call(verse.getAestheticPost,reqFor(U.author,{postId,...extra}));assert.equal(res.statusCode,200,JSON.stringify(res.body));assert.equal(Number(res.body.post.id),Number(postId));}
   return {variants:3,http:200};
 });
 await cell('F1 real author edit then detail returns changed text',async()=>{
   const edited='Acceptance author fixture edited';const res=await call(verse.updateAestheticPost,reqFor(U.author,{}, {meta:JSON.stringify({postId,verseId:1,verseType:'aesthetics',caption:edited,mediaMeta:[],visibility:'public'})}));assert.equal(res.statusCode,200,JSON.stringify(res.body));
   const detail=await call(verse.getAestheticPost,reqFor(U.author,{postId}));assert.equal(detail.statusCode,200);assert.equal(detail.body.post.text_content,edited);return {editHttp:200,detailHttp:200};
 });
 await cell('F1 outsider/member/blocked/missing keep author-only not-found; no SQL expansion',async()=>{
   for(const userId of [U.member,U.outsider,U.blocked]){const res=await call(verse.getAestheticPost,reqFor(userId,{postId,verseId:1,verseType:'aesthetics'}));assert.equal(res.statusCode,404);}
   const missing=await call(verse.getAestheticPost,reqFor(U.author,{postId:999999999,verseId:1}));assert.equal(missing.statusCode,404);
   assert.equal((await one("select md5(pg_get_functiondef('public.get_verse_post(integer,bigint)'::regprocedure)) md5")).md5,evidence.schema.rpc.md5);return {denied:4,rpcUnchanged:true};
 });
 await cell('F1 actual self-Verse membership remains required',async()=>{
   const p=await one("insert into rora_posts(user_id,verse_subaccount_id,post_type,scope,verse_type,verse_id,text_content,visibility) values($1,$2,'verse_post','verse','aesthetic_club',$3,'Self fixture','private') returning id",[U.author,selfSub,String(selfVerse)]);
   const good=await call(verse.getAestheticPost,reqFor(U.author,{postId:p.id,verseId:selfVerse,verseType:'aesthetic_club'}));assert.equal(good.statusCode,200,JSON.stringify(good.body));
   const wrong=await call(verse.getAestheticPost,reqFor(U.author,{postId:p.id,verseId:1,verseType:'aesthetics'}));assert.equal(wrong.statusCode,404);
   await q("update verse_memberships set status='left' where verse_id=$1 and user_id=$2",[selfVerse,U.author]);const left=await call(verse.getAestheticPost,reqFor(U.author,{postId:p.id,verseId:selfVerse,verseType:'aesthetic_club'}));assert.equal(left.statusCode,404);return {member:200,wrongSeat:404,left:404};
 });
 await cell('F1 held author retains review annotation; Main public reads preserve holds/private/blocks',async()=>{
   await q("update rora_posts set metadata=jsonb_set(coalesce(metadata,'{}'),'{moderationGate}',$2::jsonb) where id=$1",[postId,JSON.stringify({hold:true,holdReason:'awaiting_human_review',reasonCodes:['synthetic']})]);
   const own=await call(verse.getAestheticPost,reqFor(U.author,{postId}));assert.equal(own.statusCode,200);assert.equal(own.body.post._moderation.viewerVisibility,'under_review_notice');
   for(const userId of [U.member,U.outsider,U.blocked,null])assert.equal(await access.accessiblePostReference(postId,userId),null);
   await q("update moderation_subject_state set visibility_state='visible',decision_state='clean' where subject_type='post' and subject_id=$1",[String(postId)]);
   assert.ok(await access.accessiblePostReference(postId,U.member));assert.equal(await access.accessiblePostReference(postId,U.blocked),null);
   await q("update rora_posts set visibility='private' where id=$1",[postId]);assert.equal(await access.accessiblePostReference(postId,U.member),null);assert.ok(await access.accessiblePostReference(postId,U.author));
   await q("update rora_posts set visibility='public' where id=$1",[postId]);return {heldDenied:4,authorReview:true,privateDenied:true,blockedDenied:true,cleanMemberReadable:true};
 });
 const create=async(text,key=randomUUID())=>{const req=reqFor(U.author,{}, {postType:'tweet',textContent:text});req.headers['idempotency-key']=key;return call(main.createContent,req);};
 await cell('Main create held and early lost-response retry carry current canonical review',async()=>{
   const key=randomUUID();const first=await create('acceptance-held-fixture',key);assert.equal(first.statusCode,201,JSON.stringify(first.body));heldId=first.body.id;assert.deepEqual(first.body.review,{status:'in_review',reason:'awaiting_human_review'});
   const retry=await create('acceptance-held-fixture',key);assert.equal(retry.statusCode,201);assert.equal(retry.body.id,heldId);assert.deepEqual(retry.body.review,first.body.review);
   assert.equal((await one('select count(*)::int n from rora_posts where client_operation_id=$1',[key])).n,1);return {http:201,sameId:true,rows:1,review:first.body.review};
 });
 await cell('Main cleared replay reflects CURRENT state despite stored original hold receipt',async()=>{
   const row=await one('select client_operation_id key,metadata from rora_posts where id=$1',[heldId]);assert.equal(row.metadata.moderationGate.hold,true);
   await q("update moderation_subject_state set visibility_state='visible',decision_state='clean' where subject_type='post' and subject_id=$1",[String(heldId)]);
   const retry=await create('acceptance-held-fixture',row.key);assert.equal(retry.statusCode,201);assert.equal(retry.body.id,heldId);assert.equal(retry.body.review,undefined);return {currentState:'visible/clean',reviewAbsent:true,storedHold:true};
 });
 await cell('Main concurrent duplicate creates exercise unique-conflict replay and hold feedback',async()=>{
   const key=randomUUID();gateRace=key;raceWait=[];const before=conflicts;
   const results=await Promise.all([create('acceptance-held-fixture race',key),create('acceptance-held-fixture race',key)]);
   for(const res of results){assert.equal(res.statusCode,201,JSON.stringify(res.body));assert.equal(res.body.review?.status,'in_review');}assert.equal(results[0].body.id,results[1].body.id);assert.equal(conflicts-before,1);return {http:[201,201],sameId:true,uniqueConflictReplays:1};
 });
 await cell('Main approved has no hold marker; refused is never persisted; unavailable state never reports success',async()=>{
   const approved=await create('Harmless Main fixture');assert.equal(approved.statusCode,201);assert.equal(approved.body.review,undefined);
   const badKey=randomUUID(),refused=await create('acceptance-refused-fixture',badKey);assert.equal(refused.statusCode,422);assert.equal((await one('select count(*)::int n from rora_posts where client_operation_id=$1',[badKey])).n,0);
   const key=randomUUID();const held=await create('acceptance-held-fixture unavailable',key);assert.equal(held.statusCode,201);blockState=true;const failed=await create('acceptance-held-fixture unavailable',key);blockState=false;assert.equal(failed.statusCode,500);const recovered=await create('acceptance-held-fixture unavailable',key);assert.equal(recovered.statusCode,201);assert.equal(recovered.body.id,held.body.id);assert.equal(recovered.body.review.status,'in_review');return {approved:201,refused:422,stateUnavailable:500,recovered:201};
 });
 await cell('S8 real joined feed and Main create/list/detail preserve UTC instant and six digits',async()=>{
   const raw='2026-10-05T17:27:21.134227';await q('update rora_posts set created_at=$2::timestamp where id=$1',[postId,raw]);
   const feed=await call(delivery.getJoinedVerseFeed,reqFor(U.author,{limit:50}));assert.equal(feed.statusCode,200,JSON.stringify(feed.body));const packet=feed.body.packets.find(p=>Number(p.content.contentId)===Number(postId));assert.ok(packet);assert.equal(packet.meta.createdAt,`${raw}Z`);assert.equal(packet.meta.cursor,`${raw}|${postId}`);
   const created=await create('UTC Main fixture');assert.match(created.body.createdAt,/Z$/);await q('update rora_posts set created_at=$2::timestamp where id=$1',[created.body.id,raw]);
   const detailReq=reqFor();detailReq.params={postId:String(created.body.id)};const detail=await call(main.getContent,detailReq);assert.equal(detail.statusCode,200,JSON.stringify(detail.body));assert.equal(detail.body.createdAt,`${raw}Z`);
   const list=await call(main.listContent,reqFor(U.author,{limit:80}));assert.equal(list.statusCode,200);assert.equal(list.body.items.find(p=>p.id===created.body.id).createdAt,`${raw}Z`);
   return {joinedCreatedAt:packet.meta.createdAt,rawCursorPreserved:true,mainCreateListDetail:true};
 });
 await cell('S8 SQL UTC conversion and instant agree across UTC/Chicago DB sessions and DST',async()=>{
   const samples=['2026-10-05T17:27:21.134227','2026-03-08T07:59:59','2026-03-08T08:00:00','2026-11-01T06:59:59','2026-11-01T07:00:00'];const {serializeUtcPostTimestamp:fmt}=await import('../shared/postTimestamp.js');
   const results=[];for(const tz of ['UTC','America/Chicago']){await q("select set_config('TimeZone',$1,false)",[tz]);for(const raw of samples){const row=await one("select extract(epoch from ($1::timestamp at time zone 'UTC'))::text epoch, to_char(($1::timestamp at time zone 'UTC') at time zone 'America/Chicago','HH24:MI:SS') local",[raw]);assert.equal(Math.floor(Number(row.epoch)*1000),Date.parse(fmt(raw)));results.push({tz,input:raw,...row});}}
   await q("set timezone='UTC'");return {samples:results};
 });
} catch(error){evidence.setupError=String(error.stack||error).slice(0,1800);process.exitCode=1;console.error(evidence.setupError);}
finally{blockState=false;try{unlinkSync(baselinePath);}catch{}proxy?.close();try{docker(['rm','-f',restName]);}catch{}await db?.end();writeFileSync(opts.out,JSON.stringify(evidence,null,2)+'\n');}
if(evidence.cells.some(c=>!c.pass))process.exitCode=1;
