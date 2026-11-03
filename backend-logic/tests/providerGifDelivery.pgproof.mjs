// W10 migration32, actual catalog-bound admission/record/release/staged-commit
// writers on disposable PG17. Schema doubles are explicit below; no real media,
// provider, production credential or production write. External account/contact
// predicates and the stage publication trigger are fixture doubles.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {startDisposablePostgres} from './helpers/disposablePostgres.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const root='../../docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-gif-delivery/';
const catalog=JSON.parse(read(root+'catalog.json'));
const functions=[...catalog.result.functions.rows,...JSON.parse(read(root+'helpers-catalog.json')).result.functions.rows,
  ...JSON.parse(read(root+'reference-chain-catalog.json')).result.functions.rows];
const patches=JSON.parse(read(root+'patched-functions.json'));
const migration=read('../scripts/sql/PLATFORM_SWEEP_2026-11-03_32_provider_gif_dm_delivery.sql');
const rollback=read('../scripts/sql/PLATFORM_SWEEP_2026-11-03_32_provider_gif_dm_delivery.rollback.sql');
const box=await startDisposablePostgres('gif-delivery',{image:'postgres:17'});
const clients=Array.from({length:3},()=>new pg.Client({connectionString:box.connectionString}));
const [db,actor,other]=clients;
let count=0;let seq=100;
const one=async(sql,args=[],client=db)=>(await client.query(sql,args)).rows[0];
const step=async(label,fn)=>{await fn();count++;process.stdout.write(`PASS ${label}\n`);};
const hex=c=>c.repeat(64), matchers='v1:arachnid_shield';
const thread=randomUUID();
async function stage({proof=true,owner=30,mime='image/gif',prefix='proof/'}={}) {
 const id=randomUUID(), object=randomUUID(), key=prefix+id;
 await db.query(`INSERT INTO owned_media_objects(id,bucket,object_key,owner_user_id,legacy_urls)
 VALUES($1,'rora-media',$2,$3,'{}')`,[object,key,owner]);
 await db.query(`INSERT INTO media_upload_stages(id,object_id,bucket,object_key,owner_user_id,authority,
 intended_audience,sha256,mime_type,size_bytes,status,created_at,expires_at)
 VALUES($1,$2,'rora-media',$3,$4,'owned','owner',$5,$6,100,'stored',now(),now()+interval '24 hours')`,[id,object,key,owner,hex('b'),mime]);
 if(proof)await actor.query('SELECT record_provider_gif_clearance_v1($1,$2,$3,$4,$5,$6,$7)',[id,owner,'giphy','fixture',hex('a'),hex('b'),matchers]);
 return {id,object,key,owner,mime,attachment:{storageBucket:'rora-media',storageObjectKey:key,type:'gif'}};
}
async function send(stages,{kind='main',hold=null,id,preState=null}={}) {
 id ||= kind==='main'?String(++seq):randomUUID();
 const subject=kind==='main'?'main_dm_message':'verse_dm_message';
 if(preState)await db.query(`INSERT INTO moderation_subject_state(subject_type,subject_id,origin_architecture,
 owner_user_id,visibility_state,decision_state,reason_codes,actioned_by) VALUES($1,$2,$3,30,$4,$5,$6,$7)`,
 [subject,id,kind==='main'?'main':'verse',preState.visibility||'quarantined',preState.decision||'actioned',JSON.stringify(preState.codes||[]),preState.actor||null]);
 const env={v:1,...(hold?{hold}: {})}, atts=stages.map(s=>s.attachment);
 let returned;
 if(kind==='main') returned=await one(`INSERT INTO main_messages(id,thread_id,sender_id,body,meta,created_at)
 VALUES($1,1,30,'[sweep-test] text with GIF',$2,now()) RETURNING *`,[id,JSON.stringify({attachments:atts,mediaAdmission:env})],actor);
 else returned=await one(`INSERT INTO dm_messages(id,thread_id,sender_subaccount_id,content,attachments,media_admission,created_at)
 VALUES($1,$2,1,'[sweep-test] text with GIF',$3,$4,now()) RETURNING *`,[id,thread,JSON.stringify(atts),JSON.stringify(env)],actor);
 const admission=await one('SELECT * FROM media_admissions WHERE subject_type=$1 AND subject_id=$2 ORDER BY admitted_at DESC LIMIT 1',[subject,id]);
 const message=await one(`SELECT * FROM ${kind==='main'?'main_messages':'dm_messages'} WHERE id=$1`,[id]);
 return {id,subject,admission,message,returned};
}
async function checkReleased(r) {
 assert.equal(r.admission.state,'released');assert.equal(r.admission.assessment,null);assert.ok(r.message.visible_at);
 assert.equal((await one("SELECT count(*)::int n FROM moderation_media_jobs WHERE admission_id=$1 AND status<>'skipped'",[r.admission.id])).n,0);
 assert.equal((await one('SELECT count(*)::int n FROM media_safety_release_outbox WHERE admission_id=$1',[r.admission.id])).n,1);
 const e=await one("SELECT * FROM moderation_events WHERE subject_type=$1 AND subject_id=$2 AND event_type='cleared'",[r.subject,r.id]);
 assert.equal(e.new_state.automation.mode,'verified_provider_l1');
 assert.equal((await one('SELECT visibility_state FROM moderation_subject_state WHERE subject_type=$1 AND subject_id=$2',[r.subject,r.id])).visibility_state,'visible');
}
async function checkHeld(r,state='checking') {
 assert.equal(r.admission.state,state);assert.equal(r.message.visible_at,null);
 assert.equal((await one('SELECT count(*)::int n FROM media_safety_release_outbox WHERE admission_id=$1',[r.admission.id])).n,0);
 if(state==='checking')assert.equal((await one("SELECT count(*)::int n FROM moderation_media_jobs WHERE admission_id=$1 AND status='pending'",[r.admission.id])).n,1);
}
async function md5(signature){return(await one('SELECT md5(pg_get_functiondef($1::regprocedure)) md5',['public.'+signature])).md5;}
async function waitLocked(pid){
 for(let i=0;i<200;i++){if((await one('SELECT EXISTS(SELECT 1 FROM pg_locks WHERE pid=$1 AND NOT granted) ok',[pid])).ok)return;
 await new Promise(r=>setTimeout(r,10));}throw Error('no lock wait observed');}
try{
 for(const c of clients)await c.connect();
 await db.query('SET check_function_bodies=off');
 await db.query(read('./fixtures/cs6ScreeningFailedLive-2026-10-31.sql'));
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
 const provider=await stage();
 await step('baseline: verified provider GIF still holds with L2 job before32',async()=>checkHeld(await send([provider])));
 await step('all three touched functions equal live captured definitions',async()=>{for(const p of patches)assert.equal(await md5(p.signature),p.beforeMd5);});
 await step('drift rejects entire migration and helper creation',async()=>{
 await db.query(functions.find(f=>f.signature==='media_safety_admission_record_v1()').definition.replace('DECLARE env jsonb;', 'DECLARE env jsonb := null;'));
 await assert.rejects(db.query(migration),/W10 function drift/);await db.query('ROLLBACK');
 assert.equal((await one("SELECT to_regprocedure('media_safety_provider_gif_only_v1(media_admissions)') n")).n,null);
 await db.query(functions.find(f=>f.signature==='media_safety_admission_record_v1()').definition);
 });
 await step('disabled record trigger rejects migration before fast delivery can activate',async()=>{
 await db.query('ALTER TABLE main_messages DISABLE TRIGGER a_media_admission_record');
 await assert.rejects(db.query(migration),/W10 admission triggers unavailable/);await db.query('ROLLBACK');
 await db.query('ALTER TABLE main_messages ENABLE TRIGGER a_media_admission_record');
 });
 await step('apply and reapply preserve exact reviewed patched definitions',async()=>{await db.query(migration);await db.query(migration);for(const p of patches)assert.equal(await md5(p.signature),p.afterMd5);});
 let delivered;
 await step('runtime Main insert releases atomically without a claimable L2 job or fabricated assessment',async()=>{delivered=await send([provider]);await checkReleased(delivered);assert.equal(delivered.returned.visible_at,null);assert.match(delivered.message.body,/text with GIF/);
 assert.equal((await one('SELECT count(*)::int n FROM main_message_notification_jobs WHERE message_id=$1',[delivered.id])).n,1);});
 await step('runtime legacy Look Into insert releases with text retained and one outbox',async()=>{const r=await send([provider],{kind:'verse'});await checkReleased(r);assert.match(r.message.content,/text with GIF/);});
 await step('release replay is receipt-first and produces no second outbox, push or audit',async()=>{
 const r=await one('SELECT media_safety_release_v1($1,$2,$3) r',[delivered.admission.id,delivered.admission.revision,{type:'system'}],actor);
 assert.equal(r.r.outcome,'already_released');await checkReleased(delivered);
 assert.equal((await one("SELECT count(*)::int n FROM moderation_events WHERE subject_id=$1 AND subject_type='main_dm_message' AND event_type='cleared'",[delivered.id])).n,1);
 });
 await step('ordinary GIF/PNG, mixed media and unknown external URLs remain held',async()=>{
 const ordinary=await stage({proof:false}),png=await stage({proof:false,mime:'image/png'});
 await checkHeld(await send([ordinary]));await checkHeld(await send([png]));await checkHeld(await send([provider,png]));
 await checkHeld(await send([{attachment:{url:'https://example.invalid/untrusted.gif',provider:'giphy',providerId:'fixture'}}]),'awaiting_review');
 });
 await step('another owner proof cannot exempt this actor; forged metadata cannot exempt raw GIF',async()=>{
 await checkHeld(await send([await stage({owner:28})]));const raw=await stage({proof:false});raw.attachment.provider='giphy';raw.attachment.providerId='fixture';raw.attachment.providerL1Only=true;await checkHeld(await send([raw]));
 });
 await step('expired or newly matched proof fails closed at actual message insert',async()=>{
 const s=await stage();await db.query("UPDATE provider_gif_clearances SET cleared_at=now()-interval '25 hours',expires_at=now()-interval '1 hour' WHERE stage_id=$1",[s.id]);await checkHeld(await send([s]));
 for(const digest of [hex('a'),hex('b')]){await db.query('INSERT INTO known_content_matched_digests VALUES($1,false)',[digest]);await checkHeld(await send([provider]));await db.query('DELETE FROM known_content_matched_digests');}
 });
 await step('clearance expires between job creation and record trigger: normal pending job survives',async()=>{
 const s=await stage();
 await db.query(`CREATE FUNCTION fixture_expire_proof() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN
 UPDATE provider_gif_clearances SET cleared_at=now()-interval '25 hours',expires_at=now()-interval '1 hour'
 WHERE stage_id::text=current_setting('fixture.expire_stage',true); RETURN NULL;END $$;
 CREATE TRIGGER a0_fixture_expire AFTER INSERT ON main_messages FOR EACH ROW EXECUTE FUNCTION fixture_expire_proof();`);
 await actor.query('BEGIN');await actor.query("SELECT set_config('fixture.expire_stage',$1,true)",[s.id]);
 const id=String(++seq);await actor.query("INSERT INTO main_messages(id,thread_id,sender_id,body,meta) VALUES($1,1,30,'[sweep-test] expiry',$2)",[id,{attachments:[s.attachment],mediaAdmission:{v:1}}]);
 await actor.query('COMMIT');
 await checkHeld({id,admission:await one("SELECT * FROM media_admissions WHERE subject_type='main_dm_message' AND subject_id=$1",[id]),message:await one('SELECT * FROM main_messages WHERE id=$1',[id])});
 await db.query('DROP TRIGGER a0_fixture_expire ON main_messages');
 });
 await step('hold_all and explicit human hold retain human path',async()=>{await checkHeld(await send([provider],{hold:{reason:'admission_mode_hold_all'}}),'awaiting_review');});
 await step('pre-existing text refusal and restricted child-safety state are not cleared',async()=>{
 for(const state of [{visibility:'removed'},{visibility:'quarantined',codes:['csam']},{visibility:'soft_hidden',actor:randomUUID()}]){
 const r=await send([provider],{preState:state});assert.equal(r.message.visible_at,null);assert.equal(r.admission.state,'checking');assert.equal((await one('SELECT count(*)::int n FROM media_safety_release_outbox WHERE admission_id=$1',[r.admission.id])).n,0);
 }
 });
 await step('account unavailable and deleted owned object cannot gain exception',async()=>{
 await db.query('UPDATE rora SET hidden=true WHERE id=30');await checkHeld(await send([provider]));await db.query('UPDATE rora SET hidden=false WHERE id=30');
 const s=await stage();await db.query('UPDATE owned_media_objects SET deleted_at=now() WHERE id=$1',[s.object]);await checkHeld(await send([s]));
 });
 await step('predicate refuses identity/digest/type/key/size/authority mutations and other surfaces',async()=>{
 const a=delivered.admission;const [o]=a.objects;
 const eligible=async(candidate)=>(await one('SELECT media_safety_provider_gif_only_v1(jsonb_populate_record(null::media_admissions,$1)) ok',[candidate],actor)).ok;
 assert.equal(await eligible(a),true);
 for(const delta of [{objectId:randomUUID()},{bucket:'other'},{objectKey:'other'},{sha256:hex('c')},{mime:'image/png'},{bytes:101},{class:'video'},{partOf:hex('a')}])assert.equal(await eligible({...a,objects:[{...o,...delta}]}),false);
 for(const delta of [{objects:[]},{human_decision:{}},{assessment:{}},{origin:'db_default'},{pending_target:{}},{required_capabilities:['child_safety.priority']},...['verse_chat_message','post','comment','user_profile'].map(subject_type=>({subject_type}))])assert.equal(await eligible({...a,...delta}),false);
 });
 await step('transaction rollback leaves no delivered message/admission/outbox',async()=>{
 const before=(await one('SELECT count(*)::int n FROM media_safety_release_outbox')).n;
 await actor.query('BEGIN');const id=String(++seq);await actor.query("INSERT INTO main_messages(id,thread_id,sender_id,body,meta) VALUES($1,1,30,'[sweep-test] rollback',$2)",[id,{attachments:[provider.attachment],mediaAdmission:{v:1}}]);await actor.query('ROLLBACK');
 assert.equal((await one('SELECT count(*)::int n FROM main_messages WHERE id=$1',[id])).n,0);assert.equal((await one('SELECT count(*)::int n FROM media_safety_release_outbox')).n,before);
 });
 await step('outbox write failure rolls back message and admission, and does not spend provider proof',async()=>{
 await db.query(`CREATE FUNCTION fixture_fail_outbox() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture_outbox_unavailable'; END $$;
 CREATE TRIGGER fixture_outbox BEFORE INSERT ON media_safety_release_outbox FOR EACH ROW EXECUTE FUNCTION fixture_fail_outbox();`);
 const id=String(++seq);await assert.rejects(send([provider],{id}),/fixture_outbox_unavailable/);
 assert.equal((await one('SELECT count(*)::int n FROM main_messages WHERE id=$1',[id])).n,0);
 assert.equal((await one("SELECT count(*)::int n FROM media_admissions WHERE subject_type='main_dm_message' AND subject_id=$1",[id])).n,0);
 await db.query('DROP TRIGGER fixture_outbox ON media_safety_release_outbox');await checkReleased(await send([provider],{id}));
 });
 // Staged RPC uses its actual captured authorization/locking/receipt checks.
 let rpcArgs;
 await step('runtime staged Look Into commits release plus receipt; retry ignores expired stage',async()=>{
 const op=randomUUID(),s=await stage({prefix:`verse-dm/aesthetic_club/1/${thread}/1/30/staged-v1/${op}/`}),id=randomUUID();
 rpcArgs=[30,op,hex('d'),{threadId:thread,subaccountId:1,verseId:1,verseKey:'aesthetic_club'},
 {id,content:'[sweep-test] staged text',attachments:[s.attachment],media_admission:{v:1}},JSON.stringify([{id:s.id}])];
 const r=await one('SELECT (commit_staged_verse_dm_v1($1,$2,$3,$4,$5,$6)).*',rpcArgs,actor);assert.equal(r.result_id,id);
 const a=await one("SELECT * FROM media_admissions WHERE subject_type='verse_dm_message' AND subject_id=$1",[id]);
 await checkReleased({id,subject:'verse_dm_message',admission:a,message:await one('SELECT * FROM dm_messages WHERE id=$1',[id])});
 await db.query("UPDATE media_upload_stages SET expires_at=now()-interval '1 hour' WHERE id=$1",[s.id]);
 assert.deepEqual(await one('SELECT (commit_staged_verse_dm_v1($1,$2,$3,$4,$5,$6)).*',rpcArgs,actor),r);
 });
 await step('missing finalizer rolls back staged send and all fast-delivery effects',async()=>{
 await db.query('ALTER TABLE dm_messages DISABLE TRIGGER z_fixture_publish');
 const op=randomUUID(),s=await stage({prefix:`verse-dm/aesthetic_club/1/${thread}/1/30/staged-v1/${op}/`}),id=randomUUID();
 const args=[30,op,hex('d'),rpcArgs[3],{id,content:'[sweep-test]',attachments:[s.attachment],media_admission:{v:1}},JSON.stringify([{id:s.id}])];
 await assert.rejects(actor.query('SELECT commit_staged_verse_dm_v1($1,$2,$3,$4,$5,$6)',args),/admission_not_enforced/);
 assert.equal((await one('SELECT count(*)::int n FROM media_safety_release_outbox WHERE subject_id=$1',[id])).n,0);
 await db.query('ALTER TABLE dm_messages ENABLE TRIGGER z_fixture_publish');
 });
 await step('public/client roles cannot invoke the new authority predicate',async()=>{
 for(const role of ['anon','authenticated']){await other.query(`SET ROLE ${role}`);await assert.rejects(other.query('SELECT media_safety_provider_gif_only_v1(null::media_admissions)'),e=>e.code==='42501');await other.query('RESET ROLE');}
 });
 await step('lock-first rollback waits for writer, preserves delivered rows/outbox, restores exact functions',async()=>{
 const before=(await one('SELECT count(*)::int n FROM media_safety_release_outbox')).n;
 await actor.query('BEGIN');await actor.query('UPDATE main_messages SET body=body WHERE id=$1',[delivered.id]);
 assert.equal((await one('SELECT count(*)::int n FROM main_messages')).n>0,true); // nonblocking negative control
 const pid=(await one('SELECT pg_backend_pid() pid',[],other)).pid;
 const undo=other.query(rollback);await waitLocked(pid);await actor.query('COMMIT');await undo;
 for(const p of patches)assert.equal(await md5(p.signature),p.beforeMd5);
 assert.equal((await one('SELECT count(*)::int n FROM media_safety_release_outbox')).n,before);
 assert.ok((await one('SELECT visible_at FROM main_messages WHERE id=$1',[delivered.id])).visible_at);
 await checkHeld(await send([provider]));await db.query(migration);await checkReleased(await send([provider]));
 });
 process.stdout.write(JSON.stringify({passed:count,failed:0,identity:'service_role',disposable:true})+'\n');
}finally{for(const c of clients)await c.end().catch(()=>{});box.stop();}
