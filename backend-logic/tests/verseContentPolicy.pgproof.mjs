import assert from 'node:assert/strict';
import fs from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';
const sql=fs.readFileSync(new URL('../scripts/sql/PLATFORM_SWEEP_2026-11-04_37_verse_content_policy.sql',import.meta.url),'utf8');
const rollback=fs.readFileSync(new URL('../scripts/sql/PLATFORM_SWEEP_2026-11-04_37_verse_content_policy.rollback.sql',import.meta.url),'utf8');
const db=await startDisposablePostgres('sweep-image-save',{image:'postgres:17'});
let passed=0;
const check=async(name,fn)=>{await fn();passed++;process.stdout.write(`PASS ${name}\n`);};
const client=async()=>{const c=new pg.Client({connectionString:db.connectionString});await c.connect();return c;};
async function call(id=1,actor=10,allow=false,revision=0){const c=await client();try{await c.query('SET ROLE service_role');return(await c.query('SELECT public.set_verse_content_policy_v1($1,$2,$3,$4) result',[id,actor,allow,revision])).rows[0].result;}finally{await c.end();}}
try{
 await db.query(`CREATE ROLE service_role; CREATE ROLE anon; CREATE ROLE authenticated;
 CREATE TABLE verses(verse_id integer PRIMARY KEY,owner_user_id bigint,status text NOT NULL DEFAULT 'active');
 CREATE TABLE verse_platform_containment(verse_id integer PRIMARY KEY,state text);
 ALTER TABLE verses ENABLE ROW LEVEL SECURITY;
 CREATE POLICY runtime_fixture ON verses TO service_role USING(true);
 GRANT SELECT ON verses TO service_role;
 INSERT INTO verses VALUES(1,10,'active'),(2,10,'archived'),(3,10,'active'),(4,10,'active'),(5,10,'active');
 INSERT INTO verse_platform_containment VALUES(3,'quarantined');`);
 const before=(await db.query("SELECT relacl::text,relrowsecurity FROM pg_class WHERE oid='verses'::regclass")).rows;
 await check('apply/reapply migration; existing rows retain defaulttrue/revision0',async()=>{await db.query(sql);await db.query(sql);assert.equal((await db.query('SELECT count(*)::int n FROM verses WHERE allow_image_save AND content_policy_revision=0')).rows[0].n,5);});
 await check('runtime identity read sees defaults and columns; table ACL/RLS unchanged',async()=>{const c=await client();try{await c.query('SET ROLE service_role');assert.equal((await c.query('SELECT allow_image_save,content_policy_revision FROM verses WHERE verse_id=1')).rows[0].allow_image_save,true);}finally{await c.end();}assert.deepEqual((await db.query("SELECT relacl::text,relrowsecurity FROM pg_class WHERE oid='verses'::regclass")).rows,before);});
 await check('nonowner/absent/archived/quarantined refuse without mutations',async()=>{assert.equal((await call(1,20)).code,'NOT_VERSE_OWNER');for(const id of [2,3,999])assert.equal((await call(id)).code,'verse_not_found');assert.equal((await db.query('SELECT count(*)::int n FROM verses WHERE content_policy_revision<>0')).rows[0].n,0);});
 await check('owner saves false then true; stale retry cannot overwrite',async()=>{assert.deepEqual(await call(),{verse_id:1,owner_user_id:10,allow_image_save:false,content_policy_revision:1});assert.equal((await call(1,10,true,0)).code,'content_policy_conflict');assert.equal((await call(1,10,true,1)).content_policy_revision,2);});
 await check('concurrent same-revision writers produce one commit and one conflict',async()=>{const results=await Promise.all([call(4,10,false,0),call(4,10,true,0)]);assert.equal(results.filter(x=>x.code==='content_policy_conflict').length,1);assert.equal(results.filter(x=>x.content_policy_revision===1).length,1);});
 await check('ownership transfer: stale-read negative control, proven lock wait, then new owner rechecked',async()=>{
  const owner=await client(),mutator=await client();
  let pending;
  try{
   await mutator.query('SET ROLE service_role');
   const pid=(await mutator.query('SELECT pg_backend_pid() pid')).rows[0].pid;
   await owner.query('BEGIN');
   await owner.query('UPDATE verses SET owner_user_id=20 WHERE verse_id=5');
   // Negative control: an unlocked authority read still sees the old owner.
   assert.equal(Number((await mutator.query('SELECT owner_user_id FROM verses WHERE verse_id=5')).rows[0].owner_user_id),10);
   pending=mutator.query('SELECT public.set_verse_content_policy_v1(5,10,false,0) result');
   let waiting=false;
   for(let n=0;n<100&&!waiting;n++){
    waiting=(await db.query("SELECT wait_event_type='Lock' waiting FROM pg_stat_activity WHERE pid=$1",[pid])).rows[0]?.waiting===true;
    if(!waiting)await new Promise(resolve=>setTimeout(resolve,10));
   }
   assert.equal(waiting,true,'mutator must wait on the ownership row lock');
   await owner.query('COMMIT');
   assert.equal((await pending).rows[0].result.code,'NOT_VERSE_OWNER');
  }finally{
   await owner.query('ROLLBACK');
   if(pending)await pending.catch(()=>{});
   await owner.end();await mutator.end();
  }
  assert.equal((await call(5,20,false,0)).content_policy_revision,1);
 });
 await check('null/negative and unsafe revisions refused; increment overflow refuses',async()=>{for(const r of [null,-1,'9007199254740992'])assert.equal((await call(1,10,true,r)).code,'invalid_content_policy');assert.equal((await call(1,10,null,2)).code,'invalid_content_policy');await db.query('UPDATE verses SET content_policy_revision=9007199254740991 WHERE verse_id=1');assert.equal((await call(1,10,false,'9007199254740991')).code,'content_policy_conflict');await assert.rejects(db.query('UPDATE verses SET content_policy_revision=-1 WHERE verse_id=1'),{code:'23514'});});
 await check('anon/authenticated cannot execute the mutator',async()=>{for(const role of ['anon','authenticated']){const c=await client();try{await c.query(`SET ROLE ${role}`);await assert.rejects(c.query('SELECT public.set_verse_content_policy_v1(1,10,false,0)'),{code:'42501'});}finally{await c.end();}}});
 await check('rollback retains all preferences/revisions and removes runtime entry; reapply preserves them',async()=>{const rows=(await db.query('SELECT * FROM verses ORDER BY verse_id')).rows;await db.query(rollback);await assert.rejects(call(),{code:'42501'});assert.deepEqual((await db.query('SELECT * FROM verses ORDER BY verse_id')).rows,rows);await db.query(sql);assert.deepEqual((await db.query('SELECT * FROM verses ORDER BY verse_id')).rows,rows);});
 process.stdout.write(`${passed}/${passed} disposable PostgreSQL proofs. No production write. D-066 no new table; runtime role SELECT/EXECUTE verified.\n`);
}finally{db.stop();}
