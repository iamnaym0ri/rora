// Migration42: real PG17, the full Config Core SQL chain and captured live guards.
// All rows and claims below are synthetic. Never reads .env or a real service.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {startDisposablePostgres} from './helpers/disposablePostgres.mjs';
import {setupCanonicalErasureFixture} from './helpers/canonicalErasureFixture.mjs';
import {flattenManifest} from '../roraArch/contracts/accountDeletion.js';
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
const migration=read('../scripts/sql/PLATFORM_SWEEP_2026-11-06_42_canonical_actor_erasure.sql');
const rollback=read('../scripts/sql/PLATFORM_SWEEP_2026-11-06_42_canonical_actor_erasure.rollback.sql');
const oldHashes={
 'purge_account_database_v2(bigint,uuid,jsonb,text)':'300b6d275b5cc2390ce151137a0119c8',
 'finalize_deleted_owner_verses(bigint)':'95f85886d889b0d181a587fd8724d099',
 'variant_config_reject_mutation()':'c50241768712b1ec935859525b668d60',
 'variant_config_guard_builder_config()':'c789148c1d7ed74eb5d8b787298436b5',
};
const box=await startDisposablePostgres('canonical-actor-erasure',{image:'postgres:17'});
const db=new pg.Client({connectionString:box.connectionString});let checks=0;
try{
 await db.connect();await setupCanonicalErasureFixture(db);
 const one=async(sql,args=[])=>(await db.query(sql,args)).rows[0];
 const check=async(name,fn)=>{await fn();checks++;process.stdout.write(`PASS ${name}\n`);};
 const refuse=async(sql,args=[],expected)=>{
  await db.query('SAVEPOINT refusal');let err;
  try{await db.query(sql,args);}catch(e){err=e;}
  await db.query('ROLLBACK TO SAVEPOINT refusal');
  assert.ok(err,'expected refusal');if(expected instanceof RegExp)assert.match(err.message,expected);else assert.equal(err.code,expected,err.message);
 };
 const snapshot=async table=>(await db.query(`SELECT to_jsonb(t) row FROM ${table} t ORDER BY ${table==='verse_configs'?'verse_id':'id'}`)).rows.map(x=>x.row);
 const contextEmpty=async()=>assert.equal((await one('SELECT count(*)::int n FROM canonical_erasure_context')).n,0);
 const existing=new Set((await db.query("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public'")).rows.map(x=>x.table_name+'.'+x.column_name));
 const manifest=flattenManifest().filter(x=>existing.has(x.table+'.'+x.column));
 const oldManifest=manifest.filter(x=>x.table!=='verse_configs').map(x=>['verse_config_revisions','verse_events'].includes(x.table)?{...x,disposition:'purge'}:x);
 const purge='SELECT purge_account_database_v2($1,$2,$3::jsonb,NULL)';
 async function subject(uid){
  await db.query("INSERT INTO rora(id,username,name,email) VALUES($1,$2,$3,$4)",[uid,'fixturehandle'+uid,'Fixture Person '+uid,'fixture'+uid+'@example.invalid']);
  const req=(await one("INSERT INTO account_deletion_requests(user_id,cleanup_user_id,status,purge_after) VALUES($1,$1,'pending',now()-interval '1 day') RETURNING id",[uid])).id;
  const claim=await one('SELECT * FROM claim_account_purge_v2($1)',[req]);
  await db.query("INSERT INTO account_cleanup_steps SELECT $1,unnest(ARRAY['media','derived_data','retained_copies','database','sessions']),'succeeded'",[req]);
  return {uid,req,token:claim.claim_token};
 }
 async function verse(uid,vid,{canonical=false,discarded=false}={}){
  const builder={name:'Synthetic layout',layout:'grid'};
  await db.query("INSERT INTO verses(verse_id,owner_user_id,status,builder_config,compiled_payload,governance) VALUES($1,$2,$3,$4,'{\"layout\":\"grid\"}','{\"theme\":\"blue\"}')",[vid,uid,discarded?'discarded':'archived',builder]);
  await db.query("INSERT INTO verse_dormancy_records(verse_id,owner_user_id,lifecycle_kind) VALUES($1,$2,'deletion')",[vid,uid]);
  if(discarded)await db.query("INSERT INTO verse_outreach_drafts VALUES($1,$2,'discarded')",[vid,uid]);
  if(canonical){
   const config={identity:{recipeKey:'showcase_wall'},layout:'grid'};
   await db.query("INSERT INTO verse_configs(verse_id,schema_version,config,config_revision,config_hash,effective_hash,config_authority,updated_by,compiled_config_revision,compiled_payload_version) VALUES($1,1,$2,2,repeat('a',64),repeat('b',64),'canonical',$3,2,1)",[vid,config,uid]);
   for(const revision of [1,2]){
    await db.query("INSERT INTO verse_config_revisions(verse_id,revision,parent_revision,actor_type,actor_id,mutation_class,after_config,after_config_hash,after_effective_hash,side_effect_class) VALUES($1,$2,$3,'owner',$4,'migration',$5,repeat('a',64),repeat('b',64),'none')",[vid,revision,revision===1?null:1,uid,config]);
    await db.query("INSERT INTO verse_events(verse_id,actor_type,actor_id,event_type,privacy_class,config_revision,payload) VALUES($1,'owner',$2,'config.changed','internal',$3,'{\"layout\":\"grid\"}')",[vid,uid,revision]);
   }
  }
 }
 const owner=920201,other=920202;
 await db.query('BEGIN');
 const stuck=await subject(owner),neighbor=await subject(other);
 for(const vid of [501,502,503])await verse(owner,vid,{canonical:true,discarded:true});
 await verse(other,504,{canonical:true});
 await check('real pre-42 finalizer reproduces VL018 on the discarded canonical fixtures',async()=>{
  await refuse(purge,[stuck.req,stuck.token,JSON.stringify(oldManifest)],'VL018');
  assert.equal((await one('SELECT count(*)::int n FROM rora WHERE id=$1',[owner])).n,1);
 });
 await check('preserving only the frozen builder still reproduces the real VL099 history blocker',async()=>{
  await db.query('SAVEPOINT expose_history');
  const f=(await one("SELECT pg_get_functiondef('finalize_deleted_owner_verses(bigint)'::regprocedure) body")).body;
  await db.query(f.replace("builder_config='{}'","builder_config=builder_config"));
  await refuse(purge,[stuck.req,stuck.token,JSON.stringify(oldManifest)],'VL099');
  await db.query('ROLLBACK TO SAVEPOINT expose_history');
 });
 const normalBefore=await subject(920203);await verse(normalBefore.uid,505);
 await db.query(purge,[normalBefore.req,normalBefore.token,JSON.stringify(oldManifest)]);
 const normalResult=await one('SELECT owner_user_id,status,builder_config,compiled_payload,governance FROM verses WHERE verse_id=505');
 const preHashes={};for(const sig of Object.keys(oldHashes))preHashes[sig]=(await one('SELECT md5(pg_get_functiondef($1::regprocedure)) hash',[sig])).hash;
 assert.deepEqual(preHashes,oldHashes);
 const aclBefore=(await db.query("SELECT oid::regprocedure::text signature,proacl::text acl,prosecdef,proconfig FROM pg_proc WHERE oid=ANY($1::regprocedure[]) ORDER BY 1",[Object.keys(oldHashes)])).rows;
 await db.query('COMMIT');await db.query(migration);await db.query('BEGIN');
 await check('guarded migration preserves existing function ACLs, security settings and VL018 exactly',async()=>{
  const now=(await db.query("SELECT oid::regprocedure::text signature,proacl::text acl,prosecdef,proconfig FROM pg_proc WHERE oid=ANY($1::regprocedure[]) ORDER BY 1",[Object.keys(oldHashes)])).rows;
  assert.deepEqual(now,aclBefore);
  assert.equal((await one("SELECT md5(pg_get_functiondef('variant_config_guard_builder_config()'::regprocedure)) hash")).hash,oldHashes['variant_config_guard_builder_config()']);
 });
 await check('D-066: backend runtime SELECT succeeds; context RLS enabled/forced; nobody can mint context through API roles',async()=>{
  assert.deepEqual(await one("SELECT relrowsecurity,relforcerowsecurity FROM pg_class WHERE oid='canonical_erasure_context'::regclass"),{relrowsecurity:true,relforcerowsecurity:true});
  for(const role of ['service_role','anon','authenticated']){
   await db.query('SET LOCAL ROLE '+role);
   if(role==='service_role')await contextEmpty();else await refuse('SELECT * FROM canonical_erasure_context',[],'42501');
   await refuse('INSERT INTO canonical_erasure_context DEFAULT VALUES',[],'42501');
   await refuse('TRUNCATE canonical_erasure_context',[],'42501');
   await refuse('SELECT canonical_erasure_subject_v1()',[],'42501');
   await refuse("UPDATE verse_events SET actor_id=NULL WHERE actor_id=$1",[owner],'42501');
   await db.query('RESET ROLE');
  }
 });
 await check('outside purge, valid claims and forged SET LOCAL markers still cannot change or delete history',async()=>{
  for(const marker of ['',stuck.token,randomUUID()]){
   await db.query("SELECT set_config('rora.canonical_erasure',$1,true)",[marker]);
   for(const table of ['verse_config_revisions','verse_events']){
    await refuse(`UPDATE ${table} SET actor_id=NULL WHERE actor_id=$1`,[owner],'VL099');
    await refuse(`DELETE FROM ${table} WHERE actor_id=$1`,[owner],'VL099');
   }
   await refuse("UPDATE verses SET builder_config='{}' WHERE verse_id=501",[],'VL018');
   await refuse('SELECT finalize_deleted_owner_verses($1)',[owner],/canonical_erasure_claim_required/);
  }
  await db.query("SELECT set_config('rora.canonical_erasure','',true)");
 });
 await check('wrong, expired, not-yet-due or rotated claims are refused without a context or erasure',async()=>{
  await refuse(purge,[stuck.req,randomUUID(),JSON.stringify(manifest)],/purge_claim_lost/);
  for(const change of ["lease_until=now()-interval '1 second'","lease_until=NULL","purge_after=now()+interval '1 day'","claim_token=gen_random_uuid()"]){
   await db.query('SAVEPOINT claim_case');await db.query(`UPDATE account_deletion_requests SET ${change} WHERE id=$1`,[stuck.req]);
   await refuse(purge,[stuck.req,stuck.token,JSON.stringify(manifest)],/purge_claim_lost/);await contextEmpty();await db.query('ROLLBACK TO SAVEPOINT claim_case');
  }
 });
 await check('child-safety legal hold still defers the purge',async()=>{
  await db.query("INSERT INTO child_safety_known_content_evidence VALUES($1,false,now()+interval '1 year')",[owner]);
  await refuse(purge,[stuck.req,stuck.token,JSON.stringify(manifest)],/child_safety_legal_hold/);await contextEmpty();
  await db.query('DELETE FROM child_safety_known_content_evidence WHERE uploader_user_id=$1',[owner]);
 });
 await check('unapproved canonical manifest writes are refused before any row changes',async()=>{
  for(const bad of [{table:'verse_events',column:'actor_id',disposition:'purge'},{table:'verse_configs',column:'config_revision',disposition:'anonymise'},{table:'verse_config_revisions',column:'proposed_by',disposition:'anonymise'}]){
   await refuse(purge,[stuck.req,stuck.token,JSON.stringify([...manifest,bad])],/canonical_actor_disposition_required/);await contextEmpty();
  }
 });
 await check('subject text, typed IDs, persona references and owned media in retained content stop without rewriting it',async()=>{
  await db.query("INSERT INTO verse_sub_accounts(id,user_id,verse_id,versetype,acc_settings) VALUES(880001,$1,501,'fixture','{}')",[owner]);
  await db.query("INSERT INTO owned_media_objects(id,owner_user_id,object_key,legacy_urls) VALUES('00000000-0000-4000-8000-000000000042',$1,'private/subject-media',ARRAY['https://example.invalid/owned-subject-image'])",[owner]);
  const cases=[{biography:'@fixturehandle'+owner},{name:'Fixture Person '+owner},{email:'fixture'+owner+'@example.invalid'},{nested:{actor_id:owner}},{subaccount_id:880001},{image:'https://example.invalid/owned-subject-image'}];
  for(const value of cases){
   await db.query('SAVEPOINT content_case');await db.query('UPDATE verse_configs SET config=$1 WHERE verse_id=501',[value]);
   await refuse(purge,[stuck.req,stuck.token,JSON.stringify(manifest)],/canonical_erasure_content_review_required/);await contextEmpty();await db.query('ROLLBACK TO SAVEPOINT content_case');
  }
  // Ordinary numeric counts equal to the subject ID are not identity claims.
  await db.query('UPDATE verse_configs SET config=config||jsonb_build_object(\'count\',$1::bigint) WHERE verse_id=501',[owner]);
  await db.query('DELETE FROM verse_sub_accounts WHERE id=880001');await db.query("DELETE FROM owned_media_objects WHERE id='00000000-0000-4000-8000-000000000042'");
 });
 // Injection stays in this disposable database. It observes that even INSIDE
 // the real function, all non-actor writes and other actors are refused.
 await db.query(`CREATE TABLE erasure_guard_proof(name text PRIMARY KEY);
 CREATE FUNCTION erasure_guard_probe() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN
  IF NEW.verse_id<>501 THEN RETURN NEW; END IF;
  BEGIN UPDATE verses SET builder_config='{}' WHERE verse_id=501; RAISE EXCEPTION 'freeze_guard_missing'; EXCEPTION WHEN SQLSTATE 'VL018' THEN INSERT INTO erasure_guard_proof VALUES('inside_builder_frozen'); END;
  BEGIN UPDATE verse_events SET actor_id=NULL,payload='{}' WHERE verse_id=501; RAISE EXCEPTION 'event_payload_guard_missing'; EXCEPTION WHEN SQLSTATE 'VL099' THEN INSERT INTO erasure_guard_proof VALUES('inside_event_payload'); END;
  BEGIN UPDATE verse_config_revisions SET actor_id=NULL,revision=99 WHERE verse_id=501 AND revision=1; RAISE EXCEPTION 'revision_guard_missing'; EXCEPTION WHEN SQLSTATE 'VL099' THEN INSERT INTO erasure_guard_proof VALUES('inside_revision_chain'); END;
  BEGIN DELETE FROM verse_events WHERE verse_id=501; RAISE EXCEPTION 'event_delete_guard_missing'; EXCEPTION WHEN SQLSTATE 'VL099' THEN INSERT INTO erasure_guard_proof VALUES('inside_delete'); END;
  BEGIN UPDATE verse_events SET actor_id=NULL WHERE verse_id=504; RAISE EXCEPTION 'other_actor_guard_missing'; EXCEPTION WHEN SQLSTATE 'VL099' THEN INSERT INTO erasure_guard_proof VALUES('inside_other_actor'); END;
  BEGIN UPDATE verse_configs SET config='{}' WHERE verse_id=502; RAISE EXCEPTION 'config_content_guard_missing'; EXCEPTION WHEN SQLSTATE 'VL099' THEN INSERT INTO erasure_guard_proof VALUES('inside_config_content'); END;
  BEGIN UPDATE verse_configs SET updated_by=NULL WHERE verse_id=504; RAISE EXCEPTION 'config_other_actor_guard_missing'; EXCEPTION WHEN SQLSTATE 'VL099' THEN INSERT INTO erasure_guard_proof VALUES('inside_config_other_actor'); END;
  RETURN NEW;
 END $$;
 CREATE TRIGGER zz_erasure_guard_probe BEFORE UPDATE ON verse_configs FOR EACH ROW EXECUTE FUNCTION erasure_guard_probe();`);
 const before={};for(const t of ['verse_configs','verse_config_revisions','verse_events'])before[t]=await snapshot(t);
 const builders=(await db.query('SELECT verse_id,builder_config FROM verses WHERE verse_id IN(501,502,503) ORDER BY verse_id')).rows;
 const drafts=(await db.query('SELECT * FROM verse_outreach_drafts ORDER BY verse_id')).rows;
 await check('an error during the scoped changes rolls back actors, content, ownership and the private context',async()=>{
  await db.query(`CREATE FUNCTION erasure_failure_probe() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic_after_actor_failure'; END $$;
   CREATE TRIGGER z_erasure_failure_probe AFTER UPDATE ON verse_config_revisions FOR EACH ROW EXECUTE FUNCTION erasure_failure_probe();`);
  await refuse(purge,[stuck.req,stuck.token,JSON.stringify(manifest)],/synthetic_after_actor_failure/);
  await contextEmpty();for(const t of Object.keys(before))assert.deepEqual(await snapshot(t),before[t]);
  assert.equal((await one('SELECT owner_user_id FROM verses WHERE verse_id=501')).owner_user_id,String(owner));
  await db.query('DROP TRIGGER z_erasure_failure_probe ON verse_config_revisions');
 });
 await check('stuck case completes through backend runtime; only subject actor columns change; full content and chain retained',async()=>{
  await db.query('SET LOCAL ROLE service_role');
  await db.query(purge,[stuck.req,stuck.token,JSON.stringify(manifest)]);
  await db.query('SELECT finish_account_purge_v2($1,$2)',[stuck.req,stuck.token]);
  await db.query('RESET ROLE');await contextEmpty();
  assert.equal((await one('SELECT status FROM account_deletion_requests WHERE id=$1',[stuck.req])).status,'purged');
  assert.equal((await one('SELECT count(*)::int n FROM rora WHERE id=$1',[owner])).n,0);
  assert.equal((await one('SELECT count(*)::int n FROM account_copy_reviews')).n,0);
  for(const t of Object.keys(before)){
   const column=t==='verse_configs'?'updated_by':'actor_id';
   const expected=before[t].map(r=>({...r,[column]:String(r[column])===String(owner)?null:r[column]}));
   assert.deepEqual(await snapshot(t),expected,t+' only subject actor changed');
  }
  assert.deepEqual((await db.query('SELECT verse_id,builder_config FROM verses WHERE verse_id IN(501,502,503) ORDER BY verse_id')).rows,builders);
  assert.equal((await one("SELECT count(*)::int n FROM verses WHERE verse_id IN(501,502,503) AND owner_user_id IS NULL AND status='archived'")).n,3);
  // Round 2.2.6 S-06: the outreach-draft creator is now classified (anonymise). Every draft row stays (no deletion);
  // only the subject's creator reference is detached, and other creators are untouched.
  const draftsAfter=(await db.query('SELECT * FROM verse_outreach_drafts ORDER BY verse_id')).rows;
  assert.equal(draftsAfter.length,drafts.length,'no extra discarded-draft deletion');
  assert.ok(drafts.some(r=>String(r.created_by_user_id)===String(owner)),'fixture has a subject-built draft (negative control)');
  assert.deepEqual(draftsAfter,drafts.map(r=>({...r,created_by_user_id:String(r.created_by_user_id)===String(owner)?null:r.created_by_user_id})),'only the subject creator is detached');
  assert.equal((await one('SELECT count(*)::int n FROM erasure_guard_proof')).n,7);
  assert.equal((await one('SELECT count(*)::int n FROM account_deletion_verifications WHERE completed_at IS NOT NULL')).n,1);
 });
 await check('marker is cleared and cannot be reused after return, including while another valid claim remains',async()=>{
  assert.equal((await one("SELECT coalesce(current_setting('rora.canonical_erasure',true),'') marker")).marker,'');
  for(const t of ['verse_events','verse_config_revisions'])await refuse(`UPDATE ${t} SET actor_id=NULL WHERE actor_id=$1`,[other],'VL099');
  await refuse("UPDATE verses SET builder_config='{}' WHERE verse_id=501",[],'VL018');
 });
 await check('ordinary Verse finalization remains byte-for-byte equivalent to pre-42 behavior',async()=>{
  const s=await subject(920204);await verse(s.uid,506);
  await db.query(purge,[s.req,s.token,JSON.stringify(manifest)]);
  assert.deepEqual(await one('SELECT owner_user_id,status,builder_config,compiled_payload,governance FROM verses WHERE verse_id=506'),normalResult);
  await contextEmpty();
 });
 const retained={};for(const t of Object.keys(before))retained[t]=await snapshot(t);
 await db.query('COMMIT');await db.query(rollback);await db.query('BEGIN');
 await check('rollback restores exact function bodies and guards without resurrecting actor IDs or deleting history',async()=>{
  for(const [sig,hash] of Object.entries(oldHashes))assert.equal((await one('SELECT md5(pg_get_functiondef($1::regprocedure)) hash',[sig])).hash,hash);
  for(const t of Object.keys(retained))assert.deepEqual(await snapshot(t),retained[t]);
  assert.equal((await one("SELECT count(*)::int n FROM pg_trigger WHERE tgname='verse_configs_erasure_actor_only'")).n,0);
  for(const t of ['verse_events','verse_config_revisions'])await refuse(`UPDATE ${t} SET actor_id=NULL WHERE actor_id=$1`,[other],'VL099');
  await refuse("UPDATE verses SET builder_config='{}' WHERE verse_id=504",[],'VL018');
  await contextEmpty();
 });
 await db.query('ROLLBACK');process.stdout.write(JSON.stringify({pass:true,checks})+'\n');
}finally{await db.query('ROLLBACK').catch(()=>{});await db.end().catch(()=>{});box.stop();}
