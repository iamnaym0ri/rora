import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import pg from 'pg';
// RORA_PROOF_PG_* point the proof at the current isolated schema database (tests/helpers/currentSchemaProofDatabase.mjs);
// without them it uses the September 7 rehearsal container it was written against.
const host=process.env.RORA_PROOF_PG_HOST||execFileSync('docker',['inspect','rora-legal-rehearsal-20260907','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const proofDb={user:process.env.RORA_PROOF_PG_USER||'postgres',password:process.env.RORA_PROOF_PG_PASSWORD||'synthetic-local-rehearsal',database:process.env.RORA_PROOF_PG_DATABASE||'legal_full_schema'};
const evidenceUrl=(name)=>process.env.RORA_PROOF_EVIDENCE_DIR?new URL(`file://${process.env.RORA_PROOF_EVIDENCE_DIR.replace(/\/$/,'')}/${name}`):new URL('../../docs/reports/legal-release-execution-2026-09-07/'+name,import.meta.url);
const db=new pg.Client({host,...proofDb,statement_timeout:5000});
const report={observedAt:new Date().toISOString(),scope:'Actual isolated schema; synthetic rows rolled back; no Storage/CDN requests',checks:[]};
const object=async()=>{const id=crypto.randomUUID();await db.query("INSERT INTO owned_media_objects(id,bucket,object_key,owner_user_id) VALUES($1,'rora-media',$2,99701)",[id,'lifecycle-proof/'+id]);return id;};
const allow=async(id,viewer=null)=>(await db.query('SELECT * FROM authorize_owned_media($1,$2)',[id,viewer])).rowCount;
async function check(name,fn){await fn();report.checks.push(name);process.stdout.write('PASS '+name+'\n');}
try{
 await db.connect();await db.query("BEGIN;SET LOCAL max_parallel_workers_per_gather=0;UPDATE media_object_cleanup SET next_attempt_at=now()+interval '1 hour' WHERE completed_at IS NULL");
 // The synthetic owner and an empty profile, inside the rolled-back transaction. The September 7
 // rehearsal database already held them from an earlier run; a schema-only database does not.
 await db.query("INSERT INTO rora(id,username,name,email,password,birth_date) VALUES(99701,'lifecycle-proof','Synthetic','lifecycle-proof@example.test','fixture','2000-01-01') ON CONFLICT(id) DO NOTHING; INSERT INTO user_profiles(user_id) VALUES(99701) ON CONFLICT(user_id) DO NOTHING");
 if(!process.argv.includes('--main-only')) {
 await check('skipped upsert does not overwrite a real reference or create a phantom one',async()=>{
  const retained=await object(),skipped=await object();
  await db.query('UPDATE user_profiles SET profile_picture=$1 WHERE user_id=99701',['/media/owned/'+retained]);
  await db.query('INSERT INTO user_profiles(user_id,profile_picture) VALUES(99701,$1) ON CONFLICT(user_id) DO NOTHING',['/media/owned/'+skipped]);
  const refs=(await db.query("SELECT object_key FROM media_storage_references WHERE source_table='user_profiles' AND source_id='99701'")).rows;
  assert.ok(refs.some(x=>x.object_key==='lifecycle-proof/'+retained));
  assert.equal(refs.some(x=>x.object_key==='lifecycle-proof/'+skipped),false);
 });
 await check('replacement queues original and registered derivative while preserving the new object',async()=>{
  const original=await object(),thumbnail=await object(),replacement=await object();
  await db.query("INSERT INTO rora_posts(id,user_id,post_type,visibility,media,metadata) VALUES(99703,99701,'post','public',$1,$2)",[
   JSON.stringify([{url:'/media/owned/'+original}]),JSON.stringify({storageObjects:[{bucket:'rora-media',objectKey:'lifecycle-proof/'+thumbnail}]})]);
  await db.query("UPDATE rora_posts SET media=$1,metadata='{}' WHERE id=99703",[JSON.stringify([{url:'/media/owned/'+replacement}])]);
  const tasks=(await db.query('SELECT object_id FROM media_object_cleanup WHERE object_id=ANY($1::uuid[]) ORDER BY object_id',[[original,thumbnail,replacement]])).rows;
  assert.deepEqual(tasks.map(x=>x.object_id).sort(),[original,thumbnail].sort());
  for(let i=0;i<2;i++){const claim=(await db.query('SELECT * FROM claim_media_object_cleanup_v1()')).rows[0];assert.ok([original,thumbnail].includes(claim.object_id));}
  assert.equal(await allow(replacement),1);assert.equal(await allow(original),0);
 });
 await check('invalid persona parents grant nothing and do not poison a separate valid private/public parent',async()=>{
  const image=await object();
  await db.query("INSERT INTO verses(verse_id,owner_user_id,is_predefined,status,visibility,slug,compiled_payload) VALUES(99703,99701,true,'active','private','fence-active','{}'),(99704,99701,true,'archived','public','fence-unavailable','{}')");
  await db.query("INSERT INTO verse_sub_accounts(id,user_id,verse_id,versetype,profiledata) VALUES(99703,99701,99703,'aesthetics',$1),(99704,99701,99704,'aesthetics',$1),(99705,99701,NULL,'unresolved-fence-parent',$1)",[JSON.stringify({profile_picture:'/media/owned/'+image})]);
  await db.query("UPDATE user_profiles SET profile_picture=$1,privacy_settings='{\"profileVisibility\":\"private\"}' WHERE user_id=99701",['/media/owned/'+image]);
  assert.equal(await allow(image),0);assert.equal(await allow(image,99701),1);
  await db.query("UPDATE verses SET visibility='public' WHERE verse_id=99703");assert.equal(await allow(image),1);
  await db.query("UPDATE verses SET status='archived' WHERE verse_id=99703");assert.equal(await allow(image),0);assert.equal(await allow(image,99701),1);
 });
 }
 await check('Main last-seat removal uses its real bigint identity and fences only a closed thread',async()=>{
  const image=await object();
  await db.query('INSERT INTO main_message_threads(id) OVERRIDING SYSTEM VALUE VALUES(99703);INSERT INTO main_message_participants(thread_id,user_id) VALUES(99703,99701)');
  await db.query('INSERT INTO main_messages(thread_id,sender_id,attachments) VALUES(99703,99701,$1)',[JSON.stringify([{storageBucket:'rora-media',storageObjectKey:'lifecycle-proof/'+image,url:'/media/owned/'+image}])]);
  await db.query('SAVEPOINT open_thread');
  await assert.rejects(db.query("SELECT begin_media_storage_removal_v1('rora-media',$1,'main_thread','99703',NULL)",['lifecycle-proof/'+image]),/thread_still_available/);
  await db.query('ROLLBACK TO open_thread');
  await db.query('UPDATE main_message_participants SET closed_at=now() WHERE thread_id=99703');
  assert.equal((await db.query("SELECT begin_media_storage_removal_v1('rora-media',$1,'main_thread','99703',NULL) state",['lifecycle-proof/'+image])).rows[0].state,'removing');
 });
 report.complete=true;
}catch(error){report.error={code:error.code,message:error.message};throw error;}
finally{await db.query('ROLLBACK').catch(()=>{});await db.end();fs.writeFileSync(evidenceUrl(process.argv.includes('--main-only')?'public-cache-main-thread-proof.json':'public-cache-lifecycle-proof.json'),JSON.stringify(report,null,2)+'\n');}
