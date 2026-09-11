// Disposable PostgreSQL only. Never loads .env or accepts an external URL.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';
import EmbeddedPostgres from 'embedded-postgres';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rora-legal-lifecycle-'));
const port=57000+Math.floor(Math.random()*6000);
const engine=new EmbeddedPostgres({databaseDir:dir,user:'postgres',password:'fixture',port,persistent:false});
let db;
let count=0;
const check=async(name,fn)=>{await fn(); count++; process.stdout.write(`PASS ${name}\n`);};
try {
 await engine.initialise(); await engine.start(); await engine.createDatabase('legal_fixture');
 const config={host:'127.0.0.1',port,user:'postgres',password:'fixture',database:'legal_fixture'};
 db=new pg.Client(config); await db.connect();
 await db.query(`
 CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 CREATE TABLE rora(id bigint PRIMARY KEY);
 CREATE TABLE inbox_events(idempotency_key text);
 CREATE TABLE verses(verse_id bigint PRIMARY KEY,owner_user_id bigint,is_predefined boolean DEFAULT false,status text NOT NULL,builder_config jsonb,compiled_payload jsonb,governance jsonb);
 CREATE TABLE verse_memberships(verse_id bigint,user_id bigint,status text);
 CREATE TABLE moderation_subject_state(subject_type text,subject_id text,visibility_state text);
 CREATE TABLE profile_verse_publications(verse_id bigint,owner_user_id bigint);
 CREATE TABLE account_deletion_requests(id bigserial PRIMARY KEY,user_id bigint,status text DEFAULT 'pending',requested_at timestamptz DEFAULT now(),purge_after timestamptz,plan_snapshot jsonb,requested_from text,reason_code text,additional_info text,forced boolean,cancelled_at timestamptz,purged_at timestamptz);
 CREATE TABLE verse_dormancy_records(id bigserial PRIMARY KEY,verse_id bigint,owner_user_id bigint,lifecycle_kind text,prior_status text,restore_after timestamptz,resolved_at timestamptz,resolution text);
 CREATE UNIQUE INDEX one_live_dormancy ON verse_dormancy_records(verse_id) WHERE resolved_at IS NULL;
 INSERT INTO rora VALUES(1),(2),(3),(4),(5);
 INSERT INTO verses(verse_id,owner_user_id,is_predefined,status) VALUES(10,1,false,'active'),(11,1,true,'active'),(12,2,false,'active'),(13,1,false,'draft');
 INSERT INTO verse_memberships VALUES(10,1,'active'),(10,2,'active'),(10,2,'active'),(13,2,'active');
 `);
 await db.query(fs.readFileSync(new URL('../scripts/sql/2026-09-06_legal_account_lifecycle.sql',import.meta.url),'utf8'));
 const request=async(id)=> (await db.query('SELECT * FROM request_account_deletion_v2($1)',[id])).rows[0];
 let r;
 await check('one server-owned 720-hour deadline; request replay cannot extend it',async()=>{
  r=await request(1); const again=await request(1);
  assert.equal(r.id,again.id); assert.equal(+r.purge_after,+r.requested_at+30*86400000);
  assert.equal(+r.purge_after,+again.purge_after);
 });
 await check('only still-owned user Verses close; system and transferred Verse survive',async()=>{
  const rows=(await db.query('SELECT status FROM verses ORDER BY verse_id')).rows.map(x=>x.status);
  assert.deepEqual(rows,['archived','active','active','archived']);
  assert.equal((await db.query('SELECT count(*)::int n FROM account_lifecycle_notices')).rows[0].n,2);
  assert.equal((await db.query('SELECT account_is_hidden(1) hidden')).rows[0].hidden,true);
  await db.query("INSERT INTO inbox_events VALUES('lifecycle:1:10:2:closed')");
  await assert.rejects(db.query("INSERT INTO inbox_events VALUES('lifecycle:1:10:2:closed')"),error=>error.code==='23505');
 });
 await check('ordinary transfer while pending is rejected',async()=>{
  await assert.rejects(db.query('UPDATE verses SET owner_user_id=2 WHERE verse_id=10'),/account_pending_deletion/);
 });
 await check('early purge is refused and restoration respects independent closure',async()=>{
  assert.equal((await db.query('SELECT * FROM claim_account_purge_v2($1)',[r.id])).rowCount,0);
  await db.query("UPDATE verses SET status='archived' WHERE verse_id=13");
  await db.query('SELECT * FROM cancel_account_deletion_v2(1)');
  assert.deepEqual((await db.query('SELECT status FROM verses WHERE verse_id IN (10,13) ORDER BY verse_id')).rows.map(x=>x.status),['active','archived']);
  assert.equal((await db.query('SELECT account_is_hidden(1) hidden')).rows[0].hidden,false);
  assert.equal((await db.query("SELECT count(*)::int n FROM account_lifecycle_notices WHERE event='reopened'")).rows[0].n,1);
 });
 r=await request(1);
 await db.query("UPDATE account_deletion_requests SET purge_after=clock_timestamp()-interval '1 second' WHERE id=$1",[r.id]);
 let claimed;
 await check('concurrent workers obtain exactly one purge claim; expired restore fails',async()=>{
  const other=new pg.Client(config); await other.connect();
  try {
   const results=await Promise.all([db.query('SELECT * FROM claim_account_purge_v2($1)',[r.id]),other.query('SELECT * FROM claim_account_purge_v2($1)',[r.id])]);
   assert.equal(results.reduce((n,x)=>n+x.rowCount,0),1); claimed=results.flatMap(x=>x.rows)[0];
   await assert.rejects(db.query('SELECT * FROM cancel_account_deletion_v2(1)'),/recovery_window_closed/);
  } finally {await other.end();}
 });
 await check('failure retains cleanup identity and completion fails closed',async()=>{
  await db.query("SELECT record_account_cleanup_step_v2($1,$2,'media','storage_unavailable')",[r.id,claimed.claim_token]);
  await assert.rejects(db.query('SELECT finish_account_purge_v2($1,$2)',[r.id,claimed.claim_token]),/cleanup_incomplete/);
  const saved=(await db.query('SELECT * FROM account_deletion_requests WHERE id=$1',[r.id])).rows[0];
  assert.equal(saved.cleanup_user_id,'1'); assert.equal(saved.status,'purging');
 });
 await check('retry fences stale claims and finalization keeps the archive',async()=>{
  await db.query("UPDATE account_deletion_requests SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[r.id]);
  const retry=(await db.query('SELECT * FROM claim_account_purge_v2($1)',[r.id])).rows[0];
  await assert.rejects(db.query("SELECT record_account_cleanup_step_v2($1,$2,'media')",[r.id,claimed.claim_token]),/purge_claim_lost/);
  claimed=retry;
  await db.query('SELECT finalize_deleted_owner_verses(1)');
  const v=(await db.query('SELECT * FROM verses WHERE verse_id=10')).rows[0];
  assert.equal(v.owner_user_id,null); assert.equal(v.status,'archived');
  assert.equal((await db.query('SELECT status FROM verses WHERE verse_id=11')).rows[0].status,'active');
 });
 await check('completion requires all steps and actual account erasure; ledger blocks resurrection',async()=>{
  for(const step of ['media','derived_data','database','sessions','retained_copies']) await db.query('SELECT record_account_cleanup_step_v2($1,$2,$3)',[r.id,claimed.claim_token,step]);
  await assert.rejects(db.query('SELECT finish_account_purge_v2($1,$2)',[r.id,claimed.claim_token]),/account_not_erased/);
  await db.query('DELETE FROM rora WHERE id=1');
  await db.query('SELECT finish_account_purge_v2($1,$2)',[r.id,claimed.claim_token]);
  const saved=(await db.query('SELECT * FROM account_deletion_requests WHERE id=$1',[r.id])).rows[0];
  assert.equal(saved.status,'purged'); assert.equal(saved.cleanup_user_id,null); assert.equal(saved.additional_info,null);
  assert.equal((await db.query('SELECT account_is_hidden(1) hidden')).rows[0].hidden,true);
 });
 process.stdout.write(`${count} lifecycle database proofs passed\n`);
} finally {if(db)await db.end(); await engine.stop(); fs.rmSync(dir,{recursive:true,force:true});}
