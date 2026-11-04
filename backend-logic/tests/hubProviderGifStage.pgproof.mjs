// Migration34 on disposable PG17. Actual captured allocator/authority/lifecycle
// definitions and table constraints; isolated owner/account + known-match rows.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {startDisposablePostgres} from './helpers/disposablePostgres.mjs';
const read = p => readFileSync(new URL(p,import.meta.url),'utf8');
const catalog=JSON.parse(read('../../docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-hub-gif-stage/catalog.json')).result;
const previous=JSON.parse(read('../../docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-provider-gif/catalog.json')).result;
const base=read('./channelHubReliableSendPgProof.mjs').match(/const BASE_SQL = `([\s\S]*?)`;\n/)[1];
const migration=read('../scripts/sql/PLATFORM_SWEEP_2026-11-04_34_hub_provider_gif_stage.sql');
const rollback=read('../scripts/sql/PLATFORM_SWEEP_2026-11-04_34_hub_provider_gif_stage.rollback.sql');
const box=await startDisposablePostgres('hub-provider-gif',{image:'postgres:17'});
const clients=Array.from({length:3},()=>new pg.Client({connectionString:box.connectionString}));
const [db,a,b]=clients;let passed=0,failed=0;
const step=async(label,fn)=>{try{await fn();passed++;process.stdout.write(`PASS ${label}\n`);}catch(e){failed++;process.stdout.write(`FAIL ${label}: ${e.stack}\n`);}};
const hex=c=>c.repeat(64),matchers='v1:arachnid_shield';
const proof={v:1,requestHash:hex('c'),provider:'giphy',providerId:'fixture1',sourceSha256:hex('a'),sha256:hex('b'),mimeType:'image/gif',sizeBytes:100,matchers};
const one=async(q,p=[]) => (await db.query(q,p)).rows[0];
const args=(delta={})=>{const stage=randomUUID();return{stage,actor:5,verse:41,room:7,channel:9,sender:88,action:randomUUID(),ordinal:0,bucket:'rora-channel-private',key:`channel-hub/stages/${stage}/${'a'.repeat(32)}`,name:'giphy.gif',mediaClass:'image',mime:'image/gif',size:100,sha:hex('b'),...delta};};
const alloc=async(client,p,pr=proof)=>(await client.query('SELECT allocate_hub_provider_gif_stage_v1('+Array.from({length:16},(_,i)=>`$${i+1}`).join(',')+') s',[...Object.values(p),pr])).rows[0].s;
const raw=async(p)=>(await a.query('SELECT * FROM allocate_channel_hub_attachment_stage('+Array.from({length:15},(_,i)=>`$${i+1}`).join(',')+')',Object.values(p))).rows[0];
const receipt=async(p,hash=proof.requestHash)=>(await a.query('SELECT read_hub_provider_gif_stage_v1($1,$2,$3,$4,$5,$6,$7,$8) s',[p.actor,p.verse,p.room,p.channel,p.sender,p.action,p.ordinal,hash])).rows[0].s;
const eligible=async(p)=>(await one('SELECT hub_provider_gif_stage_valid_v1(s) ok FROM channel_hub_attachment_stages s WHERE id=$1',[p.stage])).ok;
const reject=(fn,code)=>assert.rejects(fn,e=>e.code===code);
async function verify(p) {
 await a.query('SELECT * FROM mark_channel_hub_attachment_uploaded($1,$2,$3)',[p.stage,p.actor,p.action]);
 await a.query('SELECT * FROM mark_channel_hub_attachment_verified($1,$2,$3,$4,$5,$6)',[p.stage,p.actor,p.action,p.sha,p.size,p.mime]);
}
async function waitLock(client) {
 const pid=(await client.query('SELECT pg_backend_pid() pid')).rows[0].pid;
 return async()=>{for(let i=0;i<200;i++){if((await one('SELECT EXISTS(SELECT 1 FROM pg_locks WHERE pid=$1 AND NOT granted) ok',[pid])).ok)return;await new Promise(r=>setTimeout(r,10));}throw Error('lock wait not observed');};
}
try {
 for(const c of clients)await c.connect();
 await db.query(base);
 await db.query(`ALTER ROLE service_role BYPASSRLS;
 CREATE TABLE rora(id bigint PRIMARY KEY,hidden boolean NOT NULL DEFAULT false); INSERT INTO rora VALUES(5,false),(6,false);
 CREATE TABLE verse_chat_channel_grants(channel_id bigint,user_id bigint,status text);
 CREATE TABLE child_safety_known_content_evidence(content_sha256 text,vendor_test boolean);
 CREATE TABLE known_content_matched_digests(sha256 text,vendor_test boolean);
 CREATE TABLE child_safety_known_content_pending(operation jsonb,vendor_test boolean);
 CREATE FUNCTION media_account_unavailable_v1(bigint) RETURNS boolean LANGUAGE sql AS $$ SELECT NOT EXISTS(SELECT 1 FROM rora WHERE id=$1 AND NOT hidden) $$;
 INSERT INTO verses VALUES(41,5,'aesthetic_club','active',false);
 INSERT INTO verse_recipe_instances VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',41,'channel_hub','active');
 INSERT INTO verse_chat_rooms VALUES(7,41,'Main',false,'active'),(8,41,'Private',true,'active');
 INSERT INTO verse_chat_channels VALUES(9,7,41,'general','members','members','free','active','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),(10,8,41,'private','members','members','free','active','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
 INSERT INTO verse_sub_accounts VALUES(88,5,41),(89,6,41);
 INSERT INTO verse_memberships VALUES(1,41,5,'owner',88,'active'),(2,41,6,'member',89,'active');`);
 // Exact captured stage/cache columns and ALL 25 constraints, including FKs.
 for(const table of ['channel_hub_attachment_stages','known_content_clearances']) {
  const cols=catalog.columns.rows.filter(c=>c.table_name===table).map(c=>`${c.column_name} ${c.type}${c.not_null?' NOT NULL':''}${c.default_sql?` DEFAULT ${c.default_sql}`:''}`);
  cols.push(...catalog.constraints.rows.filter(c=>c.table_name===table).map(c=>`CONSTRAINT ${c.name} ${c.definition}`));
  await db.query(`CREATE TABLE ${table}(${cols.join(',')}); ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`);
 }
 await db.query('ALTER TABLE channel_hub_attachment_stages FORCE ROW LEVEL SECURITY; GRANT ALL ON channel_hub_attachment_stages TO service_role;');
 await db.query(previous.functions.rows.find(x=>x.signature==='known_content_prior_match_v1(text)').definition);
 for(const fn of catalog.functions.rows){await db.query(fn.definition);await db.query(`REVOKE ALL ON FUNCTION ${fn.signature} FROM PUBLIC,anon,authenticated;`);if(!fn.signature.startsWith('assert_'))await db.query(`GRANT EXECUTE ON FUNCTION ${fn.signature} TO service_role;`);}
 await db.query('GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role');
 await a.query('SET ROLE service_role');await b.query('SET ROLE service_role');
 await step('apply/reapply against captured allocator MD5 and preserve all existing constraints/RLS',async()=>{
  await db.query(migration);await db.query(migration);
  assert.equal((await one("SELECT relrowsecurity AND relforcerowsecurity ok FROM pg_class WHERE oid='channel_hub_attachment_stages'::regclass")).ok,true);
  assert.equal((await one("SELECT count(*)::int n FROM pg_constraint WHERE conrelid='channel_hub_attachment_stages'::regclass")).n,21);
 });
 const p=args();
 await step('runtime service_role read proves absence; missing L1 never allocates',async()=>{assert.equal(await receipt(p),null);await reject(()=>alloc(a,p),'R4B04');assert.equal((await one('SELECT count(*)::int n FROM channel_hub_attachment_stages')).n,0);});
 await db.query('INSERT INTO known_content_clearances VALUES(5,$1,$2,clock_timestamp()),(6,$1,$2,clock_timestamp())',[hex('a'),matchers]);
 await step('NULL/malformed/forged original/stored/type/size/provider proofs fail closed',async()=>{
  for(const delta of [null,{},...['v','requestHash','provider','providerId','sourceSha256','sha256','mimeType','matchers','sizeBytes'].map(k=>({...proof,[k]:null})),{...proof,provider:'tenor'},{...proof,sourceSha256:hex('d')},{...proof,sha256:hex('d')},{...proof,mimeType:'image/png'},{...proof,sizeBytes:101}])await reject(()=>alloc(a,args(),delta),'R4B04');
 });
 await step('current membership, target, recipe and private-room authority before allocation/read',async()=>{
  for(const delta of [{sender:89},{verse:999},{room:8},{actor:6,sender:89,room:8,channel:10}]){await reject(()=>alloc(a,args(delta)),'R4A02');await reject(()=>receipt(args(delta)),'R4A02');}
  await db.query("UPDATE verse_recipe_instances SET status='archived'");await reject(()=>alloc(a,p),'R4A02');await reject(()=>receipt(p),'R4A02');await db.query("UPDATE verse_recipe_instances SET status='active'");
 });
 await step('durable allocation retains canonical proof and original key on exact retry',async()=>{
  const s=await alloc(a,p);assert.equal(s.status,'initiated');assert.deepEqual(s.provider_gif,proof);assert.equal(await eligible(p),false);
  const retry=await alloc(a,{...p,stage:randomUUID(),key:`channel-hub/stages/${randomUUID()}/${'b'.repeat(32)}`});assert.equal(retry.id,p.stage);assert.equal(retry.storage_object_key,p.key);assert.equal(retry.replayed,true);
 });
 await step('verified runtime receipt reads after actual upload/verify writers',async()=>{await verify(p);assert.equal(await eligible(p),true);assert.equal((await receipt(p)).id,p.stage);});
 await step('ordinary stage cannot be promoted; changed provider/request/bytes/target conflict',async()=>{
  const ordinary=args();await raw(ordinary);await reject(()=>alloc(a,ordinary),'R4B01');assert.equal((await one('SELECT provider_gif FROM channel_hub_attachment_stages WHERE id=$1',[ordinary.stage])).provider_gif,null);
  for(const pr of [{...proof,providerId:'other'},{...proof,requestHash:hex('d')}])await reject(()=>alloc(a,p,pr),'R4B01');
  await reject(()=>receipt(p,hex('d')),'R4B01');await reject(()=>alloc(a,{...p,name:'different.gif'}),'R4B01');
 });
 await step('new known match on original or stored digest revokes eligibility and verified replay',async()=>{
  for(const sha of [hex('a'),hex('b')]){await db.query('INSERT INTO known_content_matched_digests VALUES($1,false)',[sha]);assert.equal(await eligible(p),false);await reject(()=>receipt(p),'R4B04');await reject(()=>alloc(a,args()),'R4B04');await db.query('DELETE FROM known_content_matched_digests');}
 });
 await step('missing/future/expired owner clearance and unavailable account fail closed',async()=>{
  for(const delta of ["-interval '25 hours'","+interval '1 hour'"]){await db.query(`UPDATE known_content_clearances SET cleared_at=clock_timestamp()${delta} WHERE owner_user_id=5`);assert.equal(await eligible(p),false);await reject(()=>receipt(p),'R4B04');}
  await db.query('UPDATE known_content_clearances SET cleared_at=clock_timestamp()');await db.query('UPDATE rora SET hidden=true WHERE id=5');assert.equal(await eligible(p),false);await db.query('UPDATE rora SET hidden=false WHERE id=5');
 });
 await step('stored byte/type tamper and cleanup state invalidate provider eligibility',async()=>{
  for(const [field,value]of [['sha256',hex('d')],['mime_type','image/png'],['size_bytes',101],['status','cleanup_pending']]){await db.query('BEGIN');await db.query(`UPDATE channel_hub_attachment_stages SET ${field}=$1 WHERE id=$2`,[value,p.stage]);assert.equal(await eligible(p),false);await db.query('ROLLBACK');}
 });
 await step('lost authority denies historical receipt as well as allocation',async()=>{await db.query("UPDATE verse_memberships SET status='inactive' WHERE user_id=5");await reject(()=>receipt(p),'R4A02');await reject(()=>alloc(a,p),'R4A02');await db.query("UPDATE verse_memberships SET status='active' WHERE user_id=5");});
 await step('committed receipt survives expiry for recovery but grants no new provider eligibility',async()=>{
  await db.query("UPDATE channel_hub_attachment_stages SET expires_at=clock_timestamp()-interval '1 minute' WHERE id=$1",[p.stage]);await reject(()=>receipt(p),'R4B04');
  const m=(await one("INSERT INTO verse_chat_messages(verse_type,channel_key,room_id,channel_id,sender_subaccount_id,content) VALUES('aesthetic_club','fixture',7,9,88,'[sweep-test] fixture') RETURNING id")).id;
  await db.query("UPDATE channel_hub_attachment_stages SET status='committed',committed_message_id=$2 WHERE id=$1",[p.stage,m]);assert.equal((await receipt(p)).status,'committed');assert.equal(await eligible(p),false);
 });
 await step('anonymous/authenticated cannot read or allocate through new RPCs',async()=>{
  for(const role of ['anon','authenticated']){await a.query(`SET ROLE ${role}`);await reject(()=>receipt(p),'42501');await reject(()=>alloc(a,args()),'42501');await a.query('SET ROLE service_role');}
 });
 await step('concurrent exact allocation serializes to one stage/object; changed identity loses',async()=>{
  const race=args();await a.query('BEGIN');await alloc(a,race);const wait=await waitLock(b);const attempt=alloc(b,{...race,stage:randomUUID()},{...proof,providerId:'different'}).then(()=>null,e=>e.code);await wait();await a.query('COMMIT');assert.equal(await attempt,'R4B01');assert.equal((await one('SELECT count(*)::int n FROM channel_hub_attachment_stages WHERE action_id=$1',[race.action])).n,1);
  assert.equal((await alloc(b,{...race,stage:randomUUID()})).id,race.stage);
 });
 await step('nonempty lock-first rollback waits for UPDATE, preserves rows/proofs and ordinary writer, reapply restores',async()=>{
  const q=args();await alloc(a,q);await verify(q);const before=(await one('SELECT count(*)::int n FROM channel_hub_attachment_stages')).n;
  await a.query('BEGIN');await a.query('UPDATE channel_hub_attachment_stages SET updated_at=clock_timestamp() WHERE id=$1',[q.stage]);
  // Negative control: plain catalog/table read remains possible during UPDATE.
  assert.equal((await one('SELECT count(*)::int n FROM channel_hub_attachment_stages')).n,before);
  await b.query('RESET ROLE');const wait=await waitLock(b);const undo=b.query(rollback);await wait();await a.query('COMMIT');await undo;
  assert.equal((await one('SELECT count(*)::int n FROM channel_hub_attachment_stages')).n,before);assert.deepEqual((await one('SELECT provider_gif FROM channel_hub_attachment_stages WHERE id=$1',[q.stage])).provider_gif,proof);assert.equal(await eligible(q),false);await reject(()=>receipt(q),'R4B04');await reject(()=>alloc(a,args()),'R4B04');await raw(args());
  await db.query(migration);assert.equal(await eligible(q),true);assert.equal((await receipt(q)).status,'verified');
 });
 await step('allocator drift refuses migration atomically',async()=>{
  const fn=catalog.functions.rows.find(x=>x.signature.startsWith('allocate_'));await db.query(fn.definition.replace('BEGIN','BEGIN\n-- drift fixture'));
  await assert.rejects(db.query(migration),/W10 Hub allocator drift/);await db.query('ROLLBACK');await db.query(fn.definition);await db.query(migration);
 });
}finally{for(const c of clients)await c.end().catch(()=>{});box.stop();}
process.stdout.write(JSON.stringify({passed,failed,identity:'service_role',disposable:true})+'\n');if(failed)process.exitCode=1;
