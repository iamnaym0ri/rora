// ADAPTED copy (re-adapted for #1301: prerequisite tables) of the iMac's reviewerHeldSql.pgproof.mjs (e5a5b03b): the same two
// H4 inserts and the same runtime store/read with the reviewer's expiry-drift
// check, with only the columns the corrected migration now requires added
// (operation_scope, request_hash, a keyed text_digest). Each H4 insert must now
// be refused by held_texts_decided_shape (23514) for the H4 reason, not another.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import pg from 'pg';
import {startDisposablePostgres} from './helpers/disposablePostgres.mjs';
import {createPgRestSubset} from './helpers/pgRestSubset.mjs';
import {holdRequest,listOwnHeldTexts} from '../moderationArch/textSafety/heldTextService.js';
const box=await startDisposablePostgres('reviewer-held-checks-adapted',{image:'postgres:17'});
const c=new pg.Client({connectionString:box.connectionString});
const checks=[];
try {
 await c.connect();
 await c.query("SET TIME ZONE 'America/Chicago'");
 await c.query('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE TABLE rora(id bigint PRIMARY KEY); INSERT INTO rora VALUES(960001);');
 // ADAPTED again (server, #1301): migration 11's prerequisites (the receipt tables and the tombstones), key columns only.
 await c.query(`CREATE TABLE client_operation_receipts(user_id bigint, kind text, operation_id uuid, result_id bigint, PRIMARY KEY(user_id,kind,operation_id));
  CREATE TABLE client_operation_tombstones(user_id bigint, kind text, operation_id uuid, reason text, PRIMARY KEY(user_id,kind,operation_id));
  CREATE TABLE verse_dm_operation_receipts(user_id bigint, operation_id uuid, PRIMARY KEY(user_id,operation_id));
  CREATE TABLE channel_hub_send_receipts(actor_user_id bigint, verse_id bigint, action_id uuid, PRIMARY KEY(actor_user_id,verse_id,action_id));`);
 await c.query(fs.readFileSync(new URL('../scripts/sql/PLATFORM_SWEEP_2026-10-30_11_held_texts.sql',import.meta.url),'utf8'));
 const VFY=`vfy.v1.held-text.k1.${'a'.repeat(43)}`, HASH=`vfy.v1.held-operation.k1.${'h'.repeat(43)}`;
 const base="INSERT INTO held_texts(user_id,surface,route_method,route_path,kind,text_digest,term_ids,list_versions,operation_scope,request_hash,state,request,decided_at,retain_until) VALUES(960001,'main_dm','POST','/x','create',$1,'{}','{}','route:x',$2,'refused',NULL,";
 for(const [name,values] of [
  ['H4 (was DEFECT): decided_at present, retain_until NULL',"now(),NULL) RETURNING id"],
  ['H4 (was DEFECT): retain_until present, decided_at NULL',"NULL,now()+interval '1 year') RETURNING id"],
 ]) {
  let refused=null; try { await c.query(base+values,[VFY,HASH]); } catch (e) { refused={code:e.code,constraint:e.constraint}; }
  assert.deepEqual(refused,{code:'23514',constraint:'held_texts_decided_shape'});
  checks.push({name,refusedBy:refused.constraint,reproduced:false});
 }
 await c.query('GRANT USAGE ON SCHEMA public TO service_role; SET ROLE service_role');
 const db=createPgRestSubset(c);
 const held=await holdRequest({req:{method:'POST',route:{path:'/messages/send'},params:{},body:{threadId:2,text:'[sweep-test] zqxv-canary-hold'},headers:{},user:{id:960001}},surface:'main_dm',texts:['[sweep-test] zqxv-canary-hold'],matched:['canary.hold'],versions:['fixture']},{db});
 const own=await listOwnHeldTexts({userId:960001},{db});
 assert.equal(own.length,1); assert.equal(own[0].heldId,held.heldId);
 const timing=(await c.query("SELECT extract(epoch FROM expires_at-(created_at+interval '14 days')) AS drift FROM held_texts WHERE id=$1",[held.heldId])).rows[0];
 assert.ok(Number(timing.drift)>=0 && Number(timing.drift)<1);
 checks.push({name:'D-066: real store write/read through service_role; expiry 14 calendar days (America/Chicago session)',accepted:true,expiryDriftSeconds:Number(timing.drift)});
 const receipt={proof:'reviewerHeldSql (adapted)',actualEngine:(await c.query('SHOW server_version')).rows[0].server_version,timeZone:(await c.query('SHOW timezone')).rows[0].TimeZone,checks};
 process.stdout.write(JSON.stringify(receipt,null,2)+'\n');
}finally{await c.end();box.stop();}
