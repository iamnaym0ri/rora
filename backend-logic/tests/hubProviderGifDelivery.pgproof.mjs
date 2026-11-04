// W10 migration35: actual captured Hub single/multi writers, attachment/admission
// triggers, release and runtime service_role. Isolated PG17; no provider network.
// Minimal unrelated account/contact predicates and non-Hub schema are fixtures.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {startDisposablePostgres} from './helpers/disposablePostgres.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const evidence='../../docs/reports/platform-sweep-2026-10/server/evidence/';
const load=p=>JSON.parse(read(evidence+p));
const catalog=load('release-2-2-5-gif-delivery/catalog.json');
const functions=[...catalog.result.functions.rows,...load('release-2-2-5-gif-delivery/helpers-catalog.json').result.functions.rows,
 ...load('release-2-2-5-gif-delivery/reference-chain-catalog.json').result.functions.rows];
const hub=load('release-2-2-5-hub-gif-delivery/catalog.json').result;
const stageCatalog=load('release-2-2-5-hub-gif-stage/catalog.json').result;
const send=load('release-2-2-5-hub-gif-delivery/send-catalog.json').result;
const supersede=load('release-2-2-5-hub-gif-delivery/supersede-catalog.json').result;
const sql=p=>read('../scripts/sql/'+p);
const migration=sql('PLATFORM_SWEEP_2026-11-04_35_hub_provider_gif_delivery.sql');
const rollback=sql('PLATFORM_SWEEP_2026-11-04_35_hub_provider_gif_delivery.rollback.sql');
const box=await startDisposablePostgres('hub-provider-delivery',{image:'postgres:17'});
const clients=Array.from({length:3},()=>new pg.Client({connectionString:box.connectionString}));
const [db,actor,other]=clients;let count=0;
const one=async(q,p=[],c=db)=>(await c.query(q,p)).rows[0];
const step=async(label,fn)=>{await fn();count++;process.stdout.write(`PASS ${label}\n`);};
const hex=c=>c.repeat(64),matchers='v1:arachnid_shield',thread=randomUUID();
const proof={v:1,requestHash:hex('c'),provider:'giphy',providerId:'fixture1',sourceSha256:hex('a'),sha256:hex('b'),mimeType:'image/gif',sizeBytes:100,matchers};
async function stages(types,action=randomUUID()) {
 const out=[];
 for(let i=0;i<types.length;i++){
  const id=randomUUID(),p=[id,30,1,7,9,1,action,i,'rora-channel-private',`channel-hub/stages/${id}/${'a'.repeat(32)}`,'fixture.gif','image','image/gif',100,hex('b')];
  if(types[i]==='provider')await actor.query('SELECT allocate_hub_provider_gif_stage_v1('+p.map((_,i)=>`$${i+1}`).join(',')+',$16)',[...p,proof]);
  else await actor.query('SELECT * FROM allocate_channel_hub_attachment_stage('+p.map((_,i)=>`$${i+1}`).join(',')+')',p);
  await actor.query('SELECT * FROM mark_channel_hub_attachment_uploaded($1,30,$2)',[id,action]);
  await actor.query('SELECT * FROM mark_channel_hub_attachment_verified($1,30,$2,$3,100,$4)',[id,action,hex('b'),'image/gif']);
  out.push(id);
 }
 return {ids:out,action,id:randomUUID()};
}
async function commit(s,{v2=s.ids.length!==1,content='[sweep-test] GIF with text',enc=null,fingerprint=hex('f')}={}){
 const params=[30,1,7,9,1,s.action,fingerprint,content,null,v2?s.ids:s.ids[0]??null,s.id,enc];
 return(await actor.query(`SELECT * FROM apply_channel_hub_message_send${v2?'_v2':''}(${params.map((_,i)=>`$${i+1}`).join(',')})`,params)).rows;
}
async function current(s){const m=await one('SELECT * FROM verse_chat_messages WHERE id=$1',[s.id]);
 const a=m?.media_admission?await one('SELECT * FROM media_admissions WHERE id=$1',[m.media_admission.admissionId]):null;return{m,a};}
async function held(s){const{m,a}=await current(s);assert.equal(m.visible_at,null);assert.equal(a.state,'checking');assert.equal((await one('SELECT count(*)::int n FROM media_safety_release_outbox WHERE subject_id=$1',[s.id])).n,0);}
async function released(s){const{m,a}=await current(s);assert.ok(m.visible_at);assert.equal(a.state,'released');assert.equal(a.assessment,null);
 assert.equal((await one('SELECT count(*)::int n FROM media_safety_release_outbox WHERE subject_id=$1',[s.id])).n,1);
 assert.equal((await one("SELECT count(*)::int n FROM moderation_media_jobs WHERE admission_id=$1 AND status<>'skipped'",[a.id])).n,0);return{m,a};}
const eligible=async a=>(await one('SELECT media_safety_hub_provider_only_v1(a) ok FROM media_admissions a WHERE id=$1',[a.id])).ok;
async function waitLock(pid){for(let i=0;i<200;i++){if((await one('SELECT EXISTS(SELECT 1 FROM pg_locks WHERE pid=$1 AND NOT granted) ok',[pid])).ok)return;await new Promise(r=>setTimeout(r,10));}throw Error('lock wait absent');}
try {
 for(const c of clients)await c.connect();
 await db.query('SET check_function_bodies=off');
 await db.query(read('./fixtures/cs6ScreeningFailedLive-2026-10-31.sql').replace(/^CREATE TABLE public\.channel_hub_[^\n]+;$/gm,''));
 // Captured column types; keys/defaults needed by these writers only.
 for(const name of ['media_upload_stages','known_content_clearances','owned_media_objects','media_safety_release_outbox','main_message_notification_jobs']){
 const cols=catalog.result.columns.rows.filter(c=>c.table_name===name);
 await db.query(`CREATE TABLE public.${name}(${cols.map(c=>`${c.column_name} ${c.type}`).join(',')})`);
 }
 await db.query(`ALTER TABLE media_upload_stages ADD PRIMARY KEY(id);
 ALTER TABLE owned_media_objects ADD PRIMARY KEY(id);
 ALTER TABLE known_content_clearances ADD PRIMARY KEY(owner_user_id,sha256,matchers);
 ALTER TABLE media_safety_release_outbox ALTER id ADD GENERATED BY DEFAULT AS IDENTITY, ADD PRIMARY KEY(id), ADD UNIQUE(admission_id);
 ALTER TABLE main_message_notification_jobs ADD PRIMARY KEY(message_id), ALTER state SET DEFAULT 'pending';
 CREATE TABLE rora(id bigint PRIMARY KEY,hidden boolean DEFAULT false); INSERT INTO rora VALUES(30,false),(28,false);
 CREATE TABLE main_message_threads(id bigint PRIMARY KEY);INSERT INTO main_message_threads VALUES(1);
 ALTER TABLE main_messages ADD body text, ADD body_enc text, ADD created_at timestamptz DEFAULT now();
 ALTER TABLE dm_messages ADD content text, ADD content_enc text, ADD attachments jsonb, ADD media_url text, ADD media_type text,
 ADD media_storage_provider text, ADD media_storage_bucket text, ADD media_storage_object_key text, ADD reply_to_message_id uuid,
 ADD created_at timestamptz DEFAULT now();
 CREATE TABLE verse_sub_accounts(id bigint PRIMARY KEY,user_id bigint,verse_id bigint,versetype text,deactivated_at timestamptz,purged_at timestamptz);
 INSERT INTO verse_sub_accounts VALUES(1,30,1,'aesthetic_club',null,null),(2,28,1,'aesthetic_club',null,null);
 CREATE TABLE verses(verse_id bigint PRIMARY KEY,status text);INSERT INTO verses VALUES(1,'active');
 CREATE TABLE verse_memberships(verse_id bigint,user_id bigint,subaccount_id bigint,status text);INSERT INTO verse_memberships VALUES(1,30,1,'active');
 CREATE TABLE dm_members(thread_id uuid,subaccount_id bigint);
 CREATE TABLE verse_dm_operation_receipts(user_id bigint,operation_id uuid,request_hash text,verse_key text,verse_id bigint,thread_id uuid,sender_subaccount_id bigint,result_id uuid,PRIMARY KEY(user_id,operation_id));
 CREATE TABLE media_scan_part_sets(parent_bucket text,parent_object_key text,parent_sha256 text,owner_user_id bigint,parent_class text,part_count int);
 CREATE TABLE media_scan_parts(parent_bucket text,parent_object_key text,parent_sha256 text,part_stage_id uuid,part_sha256 text,kind text,ordinal int);
 CREATE SCHEMA storage;CREATE TABLE storage.objects(bucket_id text,name text,metadata jsonb);
 CREATE TABLE child_safety_known_content_evidence(content_sha256 text,vendor_test boolean);
 CREATE TABLE known_content_matched_digests(sha256 text,vendor_test boolean);
 CREATE TABLE child_safety_known_content_pending(operation jsonb,vendor_test boolean);
 CREATE FUNCTION media_account_unavailable_v1(bigint) RETURNS boolean LANGUAGE sql AS $$ SELECT NOT EXISTS(SELECT 1 FROM rora WHERE id=$1 AND NOT hidden) $$;
 CREATE FUNCTION account_is_hidden(bigint) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce((SELECT hidden FROM rora WHERE id=$1),true) $$;
 CREATE FUNCTION media_verse_is_available_v1(bigint) RETURNS boolean LANGUAGE sql AS $$ SELECT EXISTS(SELECT 1 FROM verses WHERE verse_id=$1 AND status='active') $$;
 CREATE FUNCTION contact_allowed_v1(bigint,bigint) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
 `);
 await db.query('INSERT INTO dm_threads VALUES($1,$2)',[thread,'aesthetic_club']);
 await db.query('INSERT INTO dm_members VALUES($1,1),($1,2)',[thread]);
 for(const f of functions)await db.query(f.definition);
 const failedSql=read('../scripts/sql/PLATFORM_SWEEP_2026-10-31_20_screening_failed.sql');
 for(const name of ['media_safety_pure_operational_hold_v1','media_safety_fail_message_admission_v1']){
 const start=failedSql.indexOf('CREATE OR REPLACE FUNCTION public.'+name);
 const end=failedSql.indexOf('$function$;',failedSql.indexOf('AS $function$',start));
 await db.query(failedSql.slice(start,end+12));
 }
 // The fixture publication trigger models the existing reference finalizer only.
 // All admission construction, eligibility, release and receipt guards are real.
 await db.query(`CREATE FUNCTION fixture_publish_stage() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN
 UPDATE media_upload_stages s SET status='published' WHERE EXISTS(SELECT 1 FROM media_reference_keys_v1(to_jsonb(NEW)) k WHERE k.bucket=s.bucket AND k.object_key=s.object_key);
 RETURN NULL;END $$;
 CREATE TRIGGER z_fixture_publish AFTER INSERT ON dm_messages FOR EACH ROW EXECUTE FUNCTION fixture_publish_stage();
 GRANT USAGE ON SCHEMA public TO service_role;
 GRANT SELECT,INSERT,UPDATE,DELETE ON main_messages,dm_messages TO service_role;
 `);
 for(const t of catalog.result.triggers.rows.filter(t=>['main_messages','dm_messages'].includes(t.table_name)&&['a_media_admission','a_media_admission_record'].includes(t.name)))await db.query(t.definition);
 await db.query(read('../scripts/sql/PLATFORM_SWEEP_2026-11-03_31_provider_gif_clearances.sql'));
 await db.query('SET check_function_bodies=on');
 await actor.query('SET ROLE service_role');
 await db.query('INSERT INTO known_content_clearances VALUES(30,$1,$2,now()),(28,$1,$2,now())',[hex('a'),matchers]);

 // Hub schema: captured stage/binding/receipt columns and all 41 constraints.
 // The pure receipt-array helper is the existing repository migration function.
 await db.query(`ALTER TABLE verses ADD owner_user_id bigint DEFAULT 30,ADD template_key text DEFAULT 'aesthetic_club',ADD is_predefined boolean DEFAULT false;
 ALTER TABLE verse_memberships ADD id bigint,ADD role text DEFAULT 'owner'; UPDATE verse_memberships SET id=1;
 ALTER TABLE verse_chat_messages ADD recipe_instance_id uuid,ADD reply_to_message_id uuid,ADD media_url text,ADD media_type text;
 ALTER TABLE verse_chat_messages ALTER id SET DEFAULT gen_random_uuid(),ALTER visible_at SET DEFAULT clock_timestamp();
 CREATE TABLE verse_recipe_instances(id uuid PRIMARY KEY,verse_id bigint,recipe_key text,status text);
 CREATE TABLE verse_chat_rooms(id bigint PRIMARY KEY,verse_id bigint,name text,is_private boolean,status text);
 CREATE TABLE verse_chat_channels(id bigint PRIMARY KEY,room_id bigint,verse_id bigint,slug text,write_policy text,read_policy text,posting_mode text,status text,recipe_instance_id uuid);
 CREATE TABLE verse_chat_room_members(room_id bigint,user_id bigint,status text);
 CREATE TABLE verse_chat_channel_grants(channel_id bigint,user_id bigint,status text);
 INSERT INTO verse_recipe_instances VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',1,'channel_hub','active');
 INSERT INTO verse_chat_rooms VALUES(7,1,'Main',false,'active'),(8,1,'Private',true,'active');
 INSERT INTO verse_chat_channels VALUES(9,7,1,'general','members','members','free','active','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');`);
 const distinctSql=sql('B6S2_2026-10-26_channel_hub_multi_attachment.sql');
 await db.query(distinctSql.match(/CREATE OR REPLACE FUNCTION public\.channel_hub_stage_ids_distinct[\s\S]*?\$fn\$;/)[0]);
 for(const table of ['channel_hub_attachment_stages','channel_hub_message_attachments','channel_hub_send_receipts']){
  const cat=table==='channel_hub_attachment_stages'?stageCatalog:hub;
  const cols=cat.columns.rows.filter(c=>c.table_name===table).map(c=>`${c.column_name} ${c.type}${c.not_null?' NOT NULL':''}${c.default_sql?` DEFAULT ${c.default_sql}`:''}`);
  const constraints=table==='channel_hub_attachment_stages'?stageCatalog.constraints.rows:load('release-2-2-5-hub-gif-delivery/preflight-catalog.json').result.constraints.rows;
  cols.push(...constraints.filter(c=>c.table_name===table).map(c=>`CONSTRAINT ${c.name} ${c.definition}`));
  await db.query(`CREATE TABLE ${table}(${cols.join(',')})`);
 }
 await db.query(`ALTER TABLE channel_hub_attachment_stages ENABLE ROW LEVEL SECURITY;ALTER TABLE channel_hub_attachment_stages FORCE ROW LEVEL SECURITY;
 GRANT ALL ON channel_hub_attachment_stages,channel_hub_message_attachments,channel_hub_send_receipts TO service_role;`);
 for(const fn of [...stageCatalog.functions.rows,...hub.functions.rows,...send.functions.rows,...supersede.functions.rows]){
  await db.query(fn.definition);await db.query(`REVOKE ALL ON FUNCTION ${fn.signature} FROM PUBLIC,anon,authenticated;`);
  if(/^(apply_channel_hub|allocate_channel_hub|mark_channel_hub)/.test(fn.signature))await db.query(`GRANT EXECUTE ON FUNCTION ${fn.signature} TO service_role`);
 }
 for(const t of hub.triggers.rows.filter(t=>['a_media_admission','a_media_admission_record','a_media_admission_attachment'].includes(t.name)))await db.query(t.definition);
 await db.query(catalog.result.triggers.rows.find(t=>t.name==='media_safety_admission_supersede').definition);
 await db.query(sql('PLATFORM_SWEEP_2026-11-03_32_provider_gif_dm_delivery.sql'));
 // 33 changes the assessment path only; required as the reviewed release chain.
 for(const f of load('release-2-2-5-gif-mixed/catalog.json').result.functions.rows.filter(f=>load('release-2-2-5-gif-mixed/patched-functions.json').some(p=>p.signature===f.signature)))await db.query(f.definition);
 await db.query(sql('PLATFORM_SWEEP_2026-11-04_33_provider_gif_mixed.sql'));
 await db.query(sql('PLATFORM_SWEEP_2026-11-04_34_hub_provider_gif_stage.sql'));
 const baseline=await stages(['provider']);await commit(baseline);await held(baseline);
 await step('input reproduces held provider GIF+text through actual Hub writer',async()=>{assert.equal((await current(baseline)).a.origin,'db_default');});
 await step('apply/reapply35 with exact catalog guards; no historical release',async()=>{await db.query(migration);await db.query(migration);await held(baseline);});
 const first=await stages(['provider']);
 await step('runtime single provider+text releases atomically, no assessment, one outbox',async()=>{
  const rows=await commit(first);assert.equal(rows.length,1);assert.equal(rows[0].message_id,first.id);assert.equal(rows[0].replayed,false);await released(first);
 });
 await step('multi providers with identical bytes but distinct private keys release only final revision',async()=>{
  const s=await stages(['provider','provider','provider']);const rows=await commit(s);assert.equal(rows.length,3);await released(s);
  const states=(await db.query('SELECT state FROM media_admissions WHERE subject_id=$1',[s.id])).rows.map(x=>x.state).sort();assert.deepEqual(states,['released','superseded','superseded']);
 });
 await step('mixed both orders and ordinary GIF keep assessment path; no intermediate outbox',async()=>{
  for(const types of [['provider','ordinary'],['ordinary','provider'],['ordinary'],['ordinary','ordinary']]){const s=await stages(types);await commit(s);await held(s);assert.equal(await eligible((await current(s)).a),false);}
 });
 await step('shared release predicate retains Main provider delivery and ordinary admission',async()=>{
  for(const provider of [true,false]){
   const stage=randomUUID(),object=randomUUID(),key='fixture/'+stage,id=provider?3001:3002;
   await db.query("INSERT INTO owned_media_objects(id,bucket,object_key,owner_user_id,legacy_urls) VALUES($1,'rora-media',$2,30,'{}')",[object,key]);
   await db.query(`INSERT INTO media_upload_stages(id,object_id,bucket,object_key,owner_user_id,authority,intended_audience,sha256,mime_type,size_bytes,status,created_at,expires_at)
    VALUES($1,$2,'rora-media',$3,30,'owned','owner',$4,'image/gif',100,'stored',now(),now()+interval '24 hours')`,[stage,object,key,hex('b')]);
   if(provider)await actor.query('SELECT record_provider_gif_clearance_v1($1,30,$2,$3,$4,$5,$6)',[stage,'giphy','fixture1',hex('a'),hex('b'),matchers]);
   await actor.query(`INSERT INTO main_messages(id,thread_id,sender_id,body,meta) VALUES($1,1,30,'[sweep-test] control',$2)`,[id,JSON.stringify({attachments:[{storageBucket:'rora-media',storageObjectKey:key,type:'gif'}],mediaAdmission:{v:1}})]);
   const a=await one("SELECT * FROM media_admissions WHERE subject_type='main_dm_message' AND subject_id=$1",[String(id)]);
   assert.equal(a.state,provider?'released':'checking');assert.equal(await eligible(a),false);
  }
 });
 await step('sealed text and nonzero stage ordinal use same final release seam',async()=>{
  const s=await stages(['provider']);await db.query('UPDATE channel_hub_attachment_stages SET ordinal=7 WHERE id=$1',[s.ids[0]]);
  await commit(s,{v2:true,content:'',enc:'v1.verse_chat_message.fixture.fixture'});await released(s);
 });
 await step('fresh invalid proof/cache, known matches and byte tamper never fast release',async()=>{
  for(const change of ["provider_gif=NULL","sha256=repeat('d',64)","provider_gif=jsonb_set(provider_gif,'{providerId}','null')"]){const s=await stages(['provider']);await db.query(`UPDATE channel_hub_attachment_stages SET ${change} WHERE id=$1`,[s.ids[0]]);await commit(s);await held(s);}
  for(const digest of [hex('a'),hex('b')]){const s=await stages(['provider']);await db.query('INSERT INTO known_content_matched_digests VALUES($1,false)',[digest]);await commit(s);await held(s);await db.query('DELETE FROM known_content_matched_digests');}
  const s=await stages(['provider']);await db.query("UPDATE known_content_clearances SET cleared_at=clock_timestamp()-interval '25 hours'");await commit(s);await held(s);await db.query('UPDATE known_content_clearances SET cleared_at=clock_timestamp()');
 });
 await step('foreign actor/target, expired and cleanup stages refuse fresh commit',async()=>{
  for(const change of ['actor_user_id=28','room_id=8',"expires_at=clock_timestamp()-interval '1 minute'","status='cleanup_pending'"]){const s=await stages(['provider']);await db.query(`UPDATE channel_hub_attachment_stages SET ${change} WHERE id=$1`,[s.ids[0]]);await assert.rejects(commit(s),e=>e.code==='R4B04');assert.equal((await current(s)).m,undefined);}
 });
 await step('released receipt replay survives expiry, but changed intent conflicts; no duplicate event/outbox',async()=>{
  await db.query("UPDATE channel_hub_attachment_stages SET expires_at=clock_timestamp()-interval '1 minute' WHERE id=$1",[first.ids[0]]);
  assert.equal((await commit(first))[0].replayed,true);await released(first);
  await assert.rejects(commit(first,{fingerprint:hex('e')}),e=>e.code==='R4A01');
  assert.equal((await one("SELECT count(*)::int n FROM moderation_events WHERE subject_id=$1 AND event_type='cleared'",[first.id])).n,1);
 });
 await step('loss of membership rejects receipt replay and fresh send before release',async()=>{
  const s=await stages(['provider']);await db.query("UPDATE verse_memberships SET status='inactive'");
  for(const send of [first,s])await assert.rejects(commit(send),e=>e.code==='R4A02');await db.query("UPDATE verse_memberships SET status='active'");
 });
 await step('human/removed/restricted/hidden-owner rails win over provider proof',async()=>{
  for(const kind of ['removed','human','restricted','hidden']){
   const s=await stages(['provider']);
   if(kind==='hidden')await db.query('UPDATE rora SET hidden=true WHERE id=30');
   else await db.query(`INSERT INTO moderation_subject_state(subject_type,subject_id,origin_architecture,visibility_state,decision_state,reason_codes,actioned_by)
    VALUES('verse_chat_message',$1,'verse',$2,$3,$4,$5)`,[s.id,kind==='removed'?'removed':'soft_hidden',kind==='human'?'actioned':'pending_review',kind==='restricted'?'["csam"]':'[]',kind==='human'?randomUUID():null]);
   await commit(s);await held(s);if(kind==='hidden')await db.query('UPDATE rora SET hidden=false WHERE id=30');
  }
 });
 await step('current envelope, revision, receipt and canonical object/binding correlation fail closed',async()=>{
  const s=await stages(['provider','provider']);await commit(s);const {a}=await released(s);assert.equal(await eligible(a),true);
  for(const q of [
   `UPDATE verse_chat_messages SET media_admission='{}' WHERE id='${s.id}'`,
   `UPDATE media_admissions SET revision=repeat('0',64) WHERE id='${a.id}'`,
   `UPDATE media_admissions SET human_decision='{}' WHERE id='${a.id}'`,
   `UPDATE media_admissions SET hold_reason='admission_mode_hold_all' WHERE id='${a.id}'`,
   `UPDATE channel_hub_send_receipts SET actor_user_id=28 WHERE message_id='${s.id}'`,
   `UPDATE channel_hub_message_attachments SET sha256=repeat('d',64) WHERE message_id='${s.id}'`,
   `UPDATE media_admissions SET objects=jsonb_build_array(objects->0,objects->0) WHERE id='${a.id}'`
  ]){await db.query('BEGIN');await db.query("SELECT set_config('rora.media_safety_writer','release',true)");await db.query(q);assert.equal(await eligible(a),false);await db.query('ROLLBACK');}
 });
 await step('outbox failure rolls back message, receipt, bindings and stage consumption',async()=>{
  const s=await stages(['provider']);await db.query(`CREATE FUNCTION fixture_fail_outbox() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture_outbox_failure';END $$;CREATE TRIGGER fixture_fail BEFORE INSERT ON media_safety_release_outbox FOR EACH ROW EXECUTE FUNCTION fixture_fail_outbox()`);
  await assert.rejects(commit(s),/fixture_outbox_failure/);assert.equal((await current(s)).m,undefined);assert.equal((await one('SELECT status FROM channel_hub_attachment_stages WHERE id=$1',[s.ids[0]])).status,'verified');
  assert.equal((await one('SELECT count(*)::int n FROM channel_hub_send_receipts WHERE action_id=$1',[s.action])).n,0);await db.query('DROP TRIGGER fixture_fail ON media_safety_release_outbox');await commit(s);await released(s);
 });
 await step('concurrent exact send serializes to one receipt/message/outbox',async()=>{
  const s=await stages(['provider']);await actor.query('BEGIN');await commit(s);
  await other.query('SET ROLE service_role');const pid=(await one('SELECT pg_backend_pid() pid',[],other)).pid;
  const attempt=other.query('SELECT * FROM apply_channel_hub_message_send(30,1,7,9,1,$1,$2,$3,NULL,$4,$5,NULL)',[s.action,hex('f'),'[sweep-test] GIF with text',s.ids[0],s.id]);await waitLock(pid);await actor.query('COMMIT');assert.equal((await attempt).rows[0].replayed,true);await released(s);
 });
 await step('new helper authority private; existing send grants retained',async()=>{
  for(const role of ['anon','authenticated','service_role','rora_media_worker']){await other.query(`SET ROLE ${role}`);await assert.rejects(other.query('SELECT media_safety_release_hub_provider_v1($1,30)',[first.id]),e=>e.code==='42501');}
  await other.query('RESET ROLE');
 });
 await step('nonempty lock-first rollback waits for writer, keeps receipts/outbox, reapply restores',async()=>{
  const before=(await one('SELECT count(*)::int n FROM channel_hub_send_receipts')).n;
  await actor.query('BEGIN');await actor.query('UPDATE channel_hub_attachment_stages SET updated_at=clock_timestamp() WHERE id=$1',[first.ids[0]]);
  assert.equal((await one('SELECT count(*)::int n FROM channel_hub_send_receipts')).n,before);
  const pid=(await one('SELECT pg_backend_pid() pid',[],other)).pid;const undo=other.query(rollback);await waitLock(pid);await actor.query('COMMIT');await undo;
  assert.equal((await one('SELECT count(*)::int n FROM channel_hub_send_receipts')).n,before);await released(first);assert.equal((await commit(first))[0].replayed,true);
  const s=await stages(['provider']);await commit(s);await held(s);await db.query(migration);const t=await stages(['provider']);await commit(t);await released(t);
 });
 await step('drift refuses entire migration without weakening helper',async()=>{
  const f=send.functions.rows.find(f=>f.signature.startsWith('apply_'));await db.query(f.definition.replace('BEGIN','BEGIN\n-- drift fixture'));
  await assert.rejects(db.query(migration),/W10 Hub function drift/);await db.query('ROLLBACK');await db.query(f.definition);await db.query(migration);
 });
} finally {for(const c of clients)await c.end().catch(()=>{});box.stop();}
process.stdout.write(JSON.stringify({passed:count,identity:'service_role',disposable:true})+'\n');
