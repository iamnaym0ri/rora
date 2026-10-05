// Current-schema Main save/delete concurrency proof, isolated clone only.
// RORA_PROOF_STATE names the disposable template. RORA_DELETE_REVIEW_SQL can
// override the integrated migration for a lead's combined pre-commit rehearsal.
import { before, after, test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import pg from 'pg';
import { startMessagesProofStack } from './helpers/messagesProofStack.mjs';
import { proofEnvironment, mockRequireAuth, startMessagesApp, proofPeople } from './helpers/messagesProofApp.mjs';
let stack, app, people, owner, peer;
const evidence={cases:[]};
const q=(sql,args=[])=>stack.query(sql,args);
before(async()=>{
  stack=await startMessagesProofStack({state:process.env.RORA_PROOF_STATE,database:'msg_delete_atomic_review',productionState:false});
  const migration=readFileSync(process.env.RORA_DELETE_REVIEW_SQL || new URL('../scripts/sql/TRACK_B_2026-10-05_main_content_delete.sql',import.meta.url),'utf8');
  evidence.migrationSha256=createHash('sha256').update(migration).digest('hex');await q(migration);
  await proofEnvironment(stack);mockRequireAuth(mock);app=await startMessagesApp();
  people=proofPeople(stack,{firstPerson:9550001});owner=await people.person('delete-review-owner');peer=await people.person('delete-review-peer');
});
after(async()=>{app?.close();await stack?.stop();if(process.env.RORA_PROOF_EVIDENCE)writeFileSync(process.env.RORA_PROOF_EVIDENCE,JSON.stringify(evidence,null,2)+'\n');});
async function post(){return Number((await q("INSERT INTO rora_posts(user_id,post_type,text_content,scope,visibility,metadata) VALUES($1,'post','Synthetic review content','shell','public','{}') RETURNING id",[owner]))[0].id);}
async function connection(){const c=new pg.Client({host:stack.db.connectionParameters.host,user:'postgres',database:stack.database});await c.connect();return c;}
async function session(){
  const login=await fetch(`${app.base}/test/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({userId:peer})});
  const cookie=login.headers.get('set-cookie').split(';')[0];
  return async(path,body)=>{const response=await fetch(`${app.base}/rora/main${path}`,{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify(body)});return {status:response.status,body:await response.json()};};
}
async function waiting(c){
  for(let i=0;i<100;i++){
    if((await q("SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1",[c.processID]))[0]?.wait_event_type==='Lock')return;
    await new Promise(r=>setTimeout(r,10));
  }
  throw new Error('concurrent operation did not reach expected lock');
}
test('opposite-order overlapping deletes serialize and second exact set returns null',async()=>{
  const ids=[await post(),await post()];const a=await connection(),b=await connection();
  try{
    await a.query('BEGIN');const first=(await a.query('SELECT delete_owned_main_content_v1($1,$2) AS result',[owner,ids])).rows[0].result;
    const secondPromise=b.query('SELECT delete_owned_main_content_v1($1,$2) AS result',[owner,[...ids].reverse()]);
    await waiting(b);await a.query('COMMIT');const second=(await secondPromise).rows[0].result;
    assert.deepEqual(first.map(r=>Number(r.id)),ids);assert.equal(second,null);
    assert.equal(Number((await q('SELECT count(*) count FROM rora_posts WHERE id=ANY($1::bigint[])',[ids]))[0].count),0);
    evidence.cases.push({name:'overlap-sorted-locks-exact-set',pass:true,secondResult:null});
  }finally{await a.query('ROLLBACK').catch(()=>{});await a.end();await b.end();}
});
test('concurrent ownership change is rechecked after lock wait',async()=>{
  const id=await post(),a=await connection(),b=await connection();
  try{
    await a.query('BEGIN');await a.query('UPDATE rora_posts SET user_id=$1 WHERE id=$2',[peer,id]);
    const deletion=b.query('SELECT delete_owned_main_content_v1($1,$2) AS result',[owner,[id]]);
    await waiting(b);await a.query('COMMIT');assert.equal((await deletion).rows[0].result,null);
    assert.equal(Number((await q('SELECT user_id FROM rora_posts WHERE id=$1',[id]))[0].user_id),peer);
    evidence.cases.push({name:'ownership-rechecked-after-lock',pass:true});
  }finally{await a.query('ROLLBACK').catch(()=>{});await a.end();await b.end();}
});
test('concurrent save after authorization cannot report success for a deleted post',async()=>{
  const id=await post();
  const login=await fetch(`${app.base}/test/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({userId:peer})});
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const gate=stack.hold({method:'POST',path:'/rpc/save_main_content_v1',phase:'request'});
  const saving=fetch(`${app.base}/rora/main/saved/toggle`,{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({contentId:String(id),contentType:'main_post'})});
  try{
    await Promise.race([gate.entered,saving.then(()=>{throw new Error('save completed before its expected insertion barrier');})]);
    const deleted=(await q('SELECT delete_owned_main_content_v1($1,$2) AS result',[owner,[id]]))[0].result;
    assert.equal(deleted.length,1);gate.release();const saved=await saving;
    const response=await saved.json();const orphanCount=Number((await q('SELECT count(*) count FROM saved_content WHERE content_id=$1 AND content_type=$2',[String(id),'main_post']))[0].count);
    const listing=await fetch(`${app.base}/rora/main/saved`,{headers:{cookie}});const list=await listing.json();
    evidence.cases.push({name:'save-after-delete-authorization-race',status:saved.status,response,orphanCount,visibleSavedCount:list.items.length});
    assert.equal(orphanCount,0,'save after delete must not retain a new snapshot');
    assert.equal(saved.status,404);assert.deepEqual(response,{error:'Content not found'});
  }finally{gate.release();await saving.catch(()=>{});}
});
test('save committing first blocks delete until commit, then delete removes its snapshot',async()=>{
  const id=await post(),a=await connection(),b=await connection();
  try{
    await a.query('BEGIN');await a.query('SET LOCAL ROLE service_role');
    assert.equal((await a.query("SELECT save_main_content_v1($1,$2,'main_post','Synthetic snapshot',NULL,NULL) saved",[peer,id])).rows[0].saved,true);
    const deletion=b.query('SELECT delete_owned_main_content_v1($1,$2) result',[owner,[id]]);
    await waiting(b);await a.query('COMMIT');assert.equal((await deletion).rows[0].result.length,1);
    assert.equal(Number((await q('SELECT count(*) count FROM saved_content WHERE content_id=$1',[String(id)]))[0].count),0);
    evidence.cases.push({name:'save-first-serializes-delete',pass:true,runtimeRole:'service_role'});
  }finally{await a.query('ROLLBACK').catch(()=>{});await a.end();await b.end();}
});
test('accepted Main post aliases use canonical snapshots and all disappear on deletion',async()=>{
  const id=await post(),request=await session();
  const aliases=['main_post','main_tweet','post','tweet','verse_post','verse-post','verse_media'];
  for(const contentType of aliases){
    const response=await request('/saved/toggle',{contentId:String(id),contentType,titleSnapshot:'Forged snapshot',sourceVerseKey:'forged',authorUsername:'forged',mediaSnapshot:{forged:true}});
    assert.deepEqual(response,{status:200,body:{saved:true}});
  }
  const saved=await q('SELECT user_id,title_snapshot,source_verse_key,source_subaccount_id,author_username,author_pfp,media_snapshot,nav_target FROM saved_content WHERE content_id=$1',[String(id)]);
  for(const row of saved){assert.equal(Number(row.user_id),peer);assert.equal(row.title_snapshot,'Synthetic review content');for(const key of ['source_verse_key','source_subaccount_id','author_username','author_pfp','media_snapshot'])assert.equal(row[key],null);assert.deepEqual(row.nav_target,{surface:'post',params:{postId:id}});}
  await q('SELECT delete_owned_main_content_v1($1,$2)',[owner,[id]]);
  const remaining=await q('SELECT content_type FROM saved_content WHERE content_id=$1 ORDER BY content_type',[String(id)]);
  evidence.cases.push({name:'accepted-alias-cleanup',accepted:aliases,remaining:remaining.map(r=>r.content_type)});
  assert.deepEqual(remaining,[],'every alias which resolves to this Main post must lose its snapshot');
});
test('ordinary Main save/unsave and other-surface save preserve existing responses',async()=>{
  const id=await post(),request=await session();
  assert.deepEqual(await request('/saved/toggle',{contentId:String(id),contentType:'main_post'}),{status:200,body:{saved:true}});
  assert.deepEqual(await request('/saved/toggle',{contentId:String(id),contentType:'main_post'}),{status:200,body:{saved:false}});
  assert.deepEqual(await request('/saved/toggle',{contentId:'synthetic-work',contentType:'reader_work',titleSnapshot:'Other surface',sourceVerseKey:'reader-proof'}),{status:200,body:{saved:true}});
  const row=(await q("SELECT title_snapshot,source_verse_key FROM saved_content WHERE content_id='synthetic-work' AND user_id=$1",[peer]))[0];
  assert.deepEqual(row,{title_snapshot:'Other surface',source_verse_key:'reader-proof'});
  const grants=(await q("SELECT has_function_privilege('anon','save_main_content_v1(bigint,bigint,text,text,jsonb,jsonb)','EXECUTE') anon,has_function_privilege('authenticated','save_main_content_v1(bigint,bigint,text,text,jsonb,jsonb)','EXECUTE') authenticated,has_function_privilege('service_role','save_main_content_v1(bigint,bigint,text,text,jsonb,jsonb)','EXECUTE') service_role"))[0];
  assert.deepEqual(grants,{anon:false,authenticated:false,service_role:true});
  evidence.cases.push({name:'ordinary-toggle-other-surface-and-grants',pass:true,grants});
});
