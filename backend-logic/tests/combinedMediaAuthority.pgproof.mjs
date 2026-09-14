// Full schema + synthetic rows. An explicit Docker rehearsal is required.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import pg from 'pg';
// RORA_PROOF_PG_* point the proof at the current isolated schema database (tests/helpers/currentSchemaProofDatabase.mjs);
// without them it uses the September 7 rehearsal container it was written against.
const host=process.env.RORA_PROOF_PG_HOST||execFileSync('docker',['inspect','rora-legal-rehearsal-20260907','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const proofDb={user:process.env.RORA_PROOF_PG_USER||'postgres',password:process.env.RORA_PROOF_PG_PASSWORD||'synthetic-local-rehearsal',database:process.env.RORA_PROOF_PG_DATABASE||'legal_full_schema'};
const evidenceUrl=(name)=>process.env.RORA_PROOF_EVIDENCE_DIR?new URL(`file://${process.env.RORA_PROOF_EVIDENCE_DIR.replace(/\/$/,'')}/${name}`):new URL('../../docs/reports/legal-release-execution-2026-09-07/'+name,import.meta.url);
const db=new pg.Client({host,...proofDb});
const checks=[];
const check=async(name,fn)=>{await fn();checks.push(name);process.stdout.write('PASS '+name+'\n');};
const allow=async(id,viewer=null)=>(await db.query('SELECT * FROM authorize_owned_media($1,$2)',[id,viewer])).rowCount;
const object=async(key,extra={})=>{const id=crypto.randomUUID();await db.query("INSERT INTO owned_media_objects(id,bucket,object_key,owner_user_id,provenance,legacy_urls) VALUES($1,'rora-media',$2,99201,$3,$4)",[id,key,extra.provenance||'upload',extra.urls||[]]);return id;};
const gen=async()=>(await db.query("SELECT generation FROM media_cache_invalidation WHERE scope='media'")).rows[0].generation;
try{
 await db.connect();await db.query('BEGIN;SET LOCAL max_parallel_workers_per_gather=0');
 await db.query("INSERT INTO rora(id,username,name,email,password,birth_date) SELECT id,'media-test-'||id,'Fixture','media-'||id||'@example.test','hash','2000-01-01'::date FROM generate_series(99201,99204)id; INSERT INTO verses(verse_id,owner_user_id,is_predefined,status,visibility,slug,compiled_payload) VALUES(99201,99201,true,'active','public','media-test','{}'); INSERT INTO verse_sub_accounts(id,user_id,verse_id,versetype) SELECT id,id,99201,'aesthetics' FROM generate_series(99201,99204)id; INSERT INTO verse_memberships(verse_id,user_id,subaccount_id,role,status) SELECT 99201,id,id,CASE WHEN id=99201 THEN 'owner' ELSE 'member' END,'active' FROM generate_series(99201,99203)id;");
 const legacyUrl='https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/synthetic-legacy.jpg';
 const legacy=await object('synthetic-legacy.jpg',{urls:[legacyUrl],provenance:'reviewed-synthetic'});
 await db.query("INSERT INTO rora_posts(id,user_id,verse_subaccount_id,verse_id,post_type,visibility,media) VALUES(99201,99201,99201,'99201','post','public',$1)",[JSON.stringify([{url:legacyUrl+'?v=1'}])]);
 await check('legacy public URL binds exactly; public/private/Verse/member/owner boundaries',async()=>{
  assert.equal(await allow(legacy),1);const before=await gen();
  await db.query("UPDATE rora_posts SET visibility='private' WHERE id=99201");assert.ok(BigInt(await gen())>BigInt(before));assert.equal(await allow(legacy,99202),0);assert.equal(await allow(legacy,99201),1);
  await db.query("UPDATE rora_posts SET visibility='public' WHERE id=99201; UPDATE verses SET visibility='private' WHERE verse_id=99201");assert.equal(await allow(legacy),0);assert.equal(await allow(legacy,99202),1);assert.equal(await allow(legacy,99204),0);
  await db.query("UPDATE verses SET status='archived' WHERE verse_id=99201");assert.equal(await allow(legacy,99201),0);await db.query("UPDATE verses SET status='active',visibility='public' WHERE verse_id=99201");
 });
 await check('legacy predefined labels and NULL persona context resolve only the real predefined Verse',async()=>{
  await db.query("UPDATE verses SET template_key='synthetic-predefined' WHERE verse_id=99201; UPDATE verse_sub_accounts SET versetype='synthetic-predefined' WHERE id=99201; UPDATE rora_posts SET verse_id='synthetic-predefined' WHERE id=99201");
  assert.equal(await allow(legacy),1);
  await db.query("UPDATE verse_sub_accounts SET verse_id=NULL WHERE id=99201");assert.equal(await allow(legacy),1);
  const avatar=await object('legacy-avatar',{urls:['https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/legacy-avatar']});
  await db.query('UPDATE verse_sub_accounts SET profiledata=$1 WHERE id=99201',[JSON.stringify({pfp:'/media/owned/'+avatar,banner:'/media/owned/'+avatar})]);assert.equal(await allow(avatar),1);
  await db.query("UPDATE rora_posts SET verse_id='missing-self-verse' WHERE id=99201");assert.equal(await allow(legacy),0);assert.equal(await allow(legacy,99201),0);
  await db.query("UPDATE rora_posts SET verse_id='99201' WHERE id=99201; UPDATE verse_sub_accounts SET verse_id=99201,versetype='aesthetics' WHERE id=99201; UPDATE verses SET template_key='aesthetics' WHERE verse_id=99201");
 });
 await check('reviewed grunge context alias remains bound to the actual Aesthetics persona and audience',async()=>{
  await db.query("UPDATE rora_posts SET verse_id='grunge' WHERE id=99201");assert.equal(await allow(legacy),1);
  await db.query("UPDATE rora_posts SET visibility='private' WHERE id=99201");assert.equal(await allow(legacy),0);assert.equal(await allow(legacy,99201),1);
  await db.query("UPDATE verse_sub_accounts SET versetype='self_verse' WHERE id=99201");assert.equal(await allow(legacy,99201),0);
  await db.query("UPDATE rora_posts SET verse_id='99201',visibility='public' WHERE id=99201; UPDATE verse_sub_accounts SET versetype='aesthetics' WHERE id=99201");
 });
 await check('external hosts, UUIDs in queries, captions and contradictory object keys do not bind',async()=>{
  for(const value of [{url:'https://evil.example/media/owned/'+legacy},{url:'https://api.rorasocial.com/?id='+legacy},{caption:legacyUrl},{storageBucket:'rora-media',storageObjectKey:'synthetic-legacy.jpg',objectKey:'other'},{storageObjectKey:'synthetic-legacy.jpg',url:'https://evil.example/file.jpg'}]){
   const matched=(await db.query('SELECT media_value_references_v1($1,o) ok FROM owned_media_objects o WHERE id=$2',[JSON.stringify(value),legacy])).rows[0].ok;assert.equal(matched,false);
  }
  assert.equal((await db.query('SELECT media_value_references_v1($1,o) ok FROM owned_media_objects o WHERE id=$2',[JSON.stringify({url:'/media/owned/'+legacy}),legacy])).rows[0].ok,true);
 });
 await check('profile and board current audiences; new upload preview expires and retired refs close',async()=>{
  const banner=await object('banner');await db.query("INSERT INTO user_profiles(user_id,banner_picture,privacy_settings) VALUES(99201,$1,'{\"banner_visibility\":\"self\"}')",['https://api.rorasocial.com/media/owned/'+banner]);assert.equal(await allow(banner),0);assert.equal(await allow(banner,99201),1);
  await db.query("UPDATE user_profiles SET privacy_settings='{\"banner_visibility\":\"public\"}' WHERE user_id=99201");assert.equal(await allow(banner),1);
  await db.query("UPDATE user_profiles SET banner_picture=NULL WHERE user_id=99201; UPDATE owned_media_objects SET created_at=now()-interval '2 hours' WHERE object_key='banner'");assert.equal(await allow(banner,99201),0);
  const board=await object('board');await db.query("INSERT INTO verse_boards(id,subaccount_id,verse_type,name,cover_image_object_key,is_private) VALUES($1,99201,'aesthetics','Fixture','board',true)",[crypto.randomUUID()]);assert.equal(await allow(board,99202),0);assert.equal(await allow(board,99201),1);await db.query("UPDATE verse_boards SET is_private=false WHERE cover_image_object_key='board'");assert.equal(await allow(board),1);
  const fresh=await object('new-upload');assert.equal(await allow(fresh),0);assert.equal(await allow(fresh,99201),1);
 });
 await check('Verse DM sender and actual recipient allowed; outsider, removed member and inactive persona denied',async()=>{
  const dm=await object('dm'),thread=crypto.randomUUID();await db.query("INSERT INTO dm_threads(id,verse_type,created_by_subaccount_id) VALUES($1,'aesthetics',99201);",[thread]);await db.query('INSERT INTO dm_members(thread_id,subaccount_id) VALUES($1,99201),($1,99202)',[thread]);await db.query('INSERT INTO dm_messages(thread_id,sender_subaccount_id,media_url) VALUES($1,99201,$2)',[thread,'https://api.rorasocial.com/media/owned/'+dm]);
  assert.equal(await allow(dm),0);assert.equal(await allow(dm,99201),1);assert.equal(await allow(dm,99202),1);assert.equal(await allow(dm,99203),0);
  await db.query("UPDATE verse_memberships SET status='inactive' WHERE user_id=99202 AND verse_id=99201");assert.equal(await allow(dm,99202),0);await db.query("UPDATE verse_memberships SET status='active' WHERE user_id=99202 AND verse_id=99201; UPDATE verse_sub_accounts SET deactivated_at=now() WHERE id=99202");assert.equal(await allow(dm,99202),0);await db.query('UPDATE verse_sub_accounts SET deactivated_at=NULL WHERE id=99202');
 });
 await check('Main attachment respects each open seat; last closure durably queues cleanup and cannot reopen',async()=>{
  const dm=await object('main-dm');await db.query('INSERT INTO main_message_threads(id) OVERRIDING SYSTEM VALUE VALUES(99201); INSERT INTO main_message_participants(thread_id,user_id) VALUES(99201,99201),(99201,99202)');await db.query('INSERT INTO main_messages(thread_id,sender_id,attachments) VALUES(99201,99201,$1)',[JSON.stringify([{url:'/media/owned/'+dm}])]);assert.equal(await allow(dm,99201),1);assert.equal(await allow(dm,99202),1);assert.equal(await allow(dm,99203),0);
  await db.query('UPDATE main_message_participants SET closed_at=now() WHERE thread_id=99201 AND user_id=99201');assert.equal(await allow(dm,99201),0);assert.equal(await allow(dm,99202),1);await db.query('UPDATE main_message_participants SET closed_at=now() WHERE thread_id=99201 AND user_id=99202');assert.equal(await allow(dm,99202),0);
  assert.equal((await db.query("SELECT count(*)::int n FROM media_removal_steps WHERE kind='main_thread' AND entity_id='99201'")).rows[0].n,1);
  await db.query('SAVEPOINT rejected_reopen');await assert.rejects(db.query('UPDATE main_message_participants SET closed_at=NULL WHERE thread_id=99201'),/conversation_cleanup_pending/);await db.query('ROLLBACK TO rejected_reopen');
 });
 await check('deactivation and moderation atomically queue invalidation and deny previously public bytes',async()=>{
  const before=await gen();await db.query("INSERT INTO account_deactivation_requests(user_id,status,reactivate_after,reason_code) VALUES(99201,'active',now()+interval '1 day','synthetic')");assert.ok(BigInt(await gen())>BigInt(before));assert.equal(await allow(legacy),0);await db.query("UPDATE account_deactivation_requests SET status='reactivated' WHERE user_id=99201");
  await db.query("INSERT INTO moderation_subject_state(subject_type,subject_id,origin_architecture,visibility_state,decision_state) VALUES('post','99201','main','quarantined','pending_review')");assert.equal(await allow(legacy,99201),0);
 });
 await check('independent permission absent denies every independent object (307 in the September 7 capture); expiry/shared-cache/processing purposes stay separate',async()=>{
  // A schema-only database holds no captured platform assets: add one synthetic independent object.
  if(!(await db.query("SELECT 1 FROM owned_media_objects WHERE audience='independent' LIMIT 1")).rowCount)
   await db.query("INSERT INTO owned_media_objects(id,bucket,object_key,owner_user_id,provenance,audience) VALUES($1,'rora-media','synthetic-independent.jpg',99201,'reviewed-synthetic','independent')",[crypto.randomUUID()]);
  assert.equal((await db.query("SELECT count(*)::int n FROM owned_media_objects o WHERE audience='independent' AND EXISTS(SELECT 1 FROM authorize_owned_media(o.id,NULL))")).rows[0].n,0);
  const id=(await db.query("SELECT id FROM owned_media_objects WHERE audience='independent' LIMIT 1")).rows[0].id;
  await db.query("INSERT INTO media_delivery_reviews(object_id,public_delivery,shared_cache,rights_basis,evidence_reference,reviewed_by,review_until,nonpersonal_stable_asset) VALUES($1,true,true,'owned','synthetic-only','fixture-reviewer',now()+interval '1 day',true)",[id]);assert.equal(await allow(id),1);assert.ok((await db.query('SELECT media_shared_cache_window_v1($1) expires',[id])).rows[0].expires);
  await db.query("UPDATE media_delivery_reviews SET shared_cache=false WHERE object_id=$1",[id]);assert.equal(await allow(id),1);assert.equal((await db.query('SELECT media_shared_cache_window_v1($1) expires',[id])).rows[0].expires,null);assert.ok((await db.query('SELECT media_public_cache_window_v2($1) expires',[id])).rows[0].expires);
  await db.query("UPDATE media_delivery_reviews SET reviewed_at=now()-interval '2 days',review_until=now()-interval '1 day' WHERE object_id=$1",[id]);assert.equal(await allow(id),0);
 });
 await check('purge failures remain pending; leases fence workers; second purge handles an in-flight refill',async()=>{
  const processedBefore=(await db.query('SELECT processed_generation FROM media_cache_invalidation')).rows[0].processed_generation;
  const claim=(await db.query('SELECT * FROM claim_media_invalidation_v1()')).rows[0];assert.ok(claim);assert.equal((await db.query('SELECT * FROM claim_media_invalidation_v1()')).rowCount,0);
  assert.equal((await db.query("SELECT finish_media_invalidation_v1($1,'skipped_unconfigured') state",[claim.claim_token])).rows[0].state,'retry_required');
  const row=(await db.query('SELECT * FROM media_cache_invalidation')).rows[0];assert.equal(row.processed_generation,processedBefore);assert.equal(row.last_error_code,'skipped_unconfigured');
  await db.query("UPDATE media_cache_invalidation SET next_attempt_at=now()-interval '1 second'");const retry=(await db.query('SELECT * FROM claim_media_invalidation_v1()')).rows[0];assert.notEqual(retry.claim_token,claim.claim_token);
  await db.query('SAVEPOINT stale_claim');await assert.rejects(db.query('SELECT finish_media_invalidation_v1($1,NULL)',[claim.claim_token]),/media_claim_expired/);await db.query('ROLLBACK TO stale_claim');
  assert.equal((await db.query('SELECT finish_media_invalidation_v1($1,NULL) state',[retry.claim_token])).rows[0].state,'draining');assert.equal((await db.query('SELECT * FROM claim_media_invalidation_v1()')).rowCount,0);
  // Accelerate only the synthetic DB clock boundary, never a production wait.
  await db.query("UPDATE media_cache_invalidation SET first_pass_at=now()-interval '61 seconds',next_attempt_at=now()-interval '1 second'");const second=(await db.query('SELECT * FROM claim_media_invalidation_v1()')).rows[0];assert.equal((await db.query('SELECT finish_media_invalidation_v1($1,NULL) state',[second.claim_token])).rows[0].state,'purge_requests_accepted');
 });
 await check('removal checkpoint persists across retry; failure cannot erase its pointer or complete its step',async()=>{
  assert.equal((await db.query("SELECT media_removal_checkpoint_v1('main_thread','99201') done")).rows[0].done,false);
  const generation=(await db.query("SELECT purge_generation FROM media_removal_steps WHERE entity_id='99201'")).rows[0].purge_generation;
  assert.equal((await db.query("SELECT media_removal_checkpoint_v1('main_thread','99201') done")).rows[0].done,false);assert.equal((await db.query("SELECT purge_generation FROM media_removal_steps WHERE entity_id='99201'")).rows[0].purge_generation,generation);
  const claim=(await db.query("SELECT * FROM claim_media_removal_v1('main_thread','99201')")).rows[0];await db.query('SAVEPOINT pending_step');await assert.rejects(db.query("SELECT finish_media_removal_v1('main_thread','99201',$1,NULL)",[claim.claim_token]),/media_purge_pending/);await db.query('ROLLBACK TO pending_step');assert.equal((await db.query('SELECT count(*)::int n FROM main_messages WHERE thread_id=99201')).rows[0].n,1);
  await db.query("SELECT finish_media_removal_v1('main_thread','99201',$1,'media_purge_pending')",[claim.claim_token]);
 });
}finally{await db.query('ROLLBACK');await db.end();fs.writeFileSync((process.env.RORA_MEDIA_PROOF_OUTPUT?new URL(process.env.RORA_MEDIA_PROOF_OUTPUT,import.meta.url):evidenceUrl('combined-media-authority-proof.json')),JSON.stringify({observedAt:new Date().toISOString(),runtime:process.version,environment:'full schema; synthetic rows rolled back',checks},null,2)+'\n');}
