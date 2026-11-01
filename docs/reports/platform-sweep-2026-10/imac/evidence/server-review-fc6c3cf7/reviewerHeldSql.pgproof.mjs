// Exact candidate migration; disposable PostgreSQL only. DEFECT assertions.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import pg from 'pg';
import {startDisposablePostgres} from './helpers/disposablePostgres.mjs';
import {createPgRestSubset} from './helpers/pgRestSubset.mjs';
import {holdRequest,listOwnHeldTexts} from '../moderationArch/textSafety/heldTextService.js';
const box=await startDisposablePostgres('reviewer-held-checks',{image:'postgres:17'});
const c=new pg.Client({connectionString:box.connectionString});
const checks=[];
try {
 await c.connect();
 await c.query('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE TABLE rora(id bigint PRIMARY KEY); INSERT INTO rora VALUES(960001);');
 await c.query(fs.readFileSync(new URL('../scripts/sql/PLATFORM_SWEEP_2026-10-30_11_held_texts.sql',import.meta.url),'utf8'));
 const base="INSERT INTO held_texts(user_id,surface,route_method,route_path,kind,text_digest,term_ids,list_versions,state,request,decided_at,retain_until) VALUES(960001,'main_dm','POST','/x','create',$1,'{}','{}','refused',NULL,";
 for(const [name,values] of [
  ['DEFECT H4: decided_at is present but retain_until is NULL',"now(),NULL) RETURNING id"],
  ['DEFECT H4: retain_until is present but decided_at is NULL',"NULL,now()+interval '1 year') RETURNING id"],
 ]) {
  const r=await c.query(base+values,['a'.repeat(64)]);
  assert.equal(r.rowCount,1);
  checks.push({name,reproduced:true});
 }
 await c.query('GRANT USAGE ON SCHEMA public TO service_role; SET ROLE service_role');
 const db=createPgRestSubset(c);
 const held=await holdRequest({req:{method:'POST',route:{path:'/messages/send'},params:{},body:{threadId:2,text:'[sweep-test] zqxv-canary-hold'},headers:{},user:{id:960001}},surface:'main_dm',texts:['[sweep-test] zqxv-canary-hold'],matched:['canary.hold'],versions:['fixture']},{db});
 const own=await listOwnHeldTexts({userId:960001},{db});
 assert.equal(own.length,1); assert.equal(own[0].heldId,held.heldId);
 const timing=(await c.query("SELECT extract(epoch FROM expires_at-(created_at+interval '14 days')) AS drift FROM held_texts WHERE id=$1",[held.heldId])).rows[0];
 assert.ok(Number(timing.drift)>=0 && Number(timing.drift)<1);
 checks.push({name:'D-066: real store write/read through service_role; expiry at least 14 calendar days',accepted:true,expiryDriftSeconds:timing.drift});
 const receipt={proof:'reviewerHeldSql',actualEngine:(await c.query('SHOW server_version')).rows[0].server_version,timeZone:(await c.query('SHOW timezone')).rows[0].TimeZone,checks};
 if(process.env.PROOF_RECEIPT)fs.writeFileSync(process.env.PROOF_RECEIPT,JSON.stringify(receipt,null,2)+'\n');
 process.stdout.write(JSON.stringify(receipt,null,2)+'\n');
}finally{await c.end();box.stop();}
