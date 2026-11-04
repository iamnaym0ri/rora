// W10 migration33. Bootstrap carried from providerGifDelivery.pgproof.mjs; actual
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
const mixedRoot='../../docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-gif-mixed/';
const patches=JSON.parse(read(mixedRoot+'patched-functions.json'));
const mixedFunctions=JSON.parse(read(mixedRoot+'catalog.json')).result.functions.rows;
const prerequisite=read('../scripts/sql/PLATFORM_SWEEP_2026-11-03_32_provider_gif_dm_delivery.sql');
const migration=read('../scripts/sql/PLATFORM_SWEEP_2026-11-04_33_provider_gif_mixed.sql');
const rollback=read('../scripts/sql/PLATFORM_SWEEP_2026-11-04_33_provider_gif_mixed.rollback.sql');
const box=await startDisposablePostgres('gif-mixed',{image:'postgres:17'});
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
async function checkHeld(r,state='checking') {
 assert.equal(r.admission.state,state);assert.equal(r.message.visible_at,null);
 assert.equal((await one('SELECT count(*)::int n FROM media_safety_release_outbox WHERE admission_id=$1',[r.admission.id])).n,0);
 if(state==='checking')assert.equal((await one("SELECT count(*)::int n FROM moderation_media_jobs WHERE admission_id=$1 AND status='pending'",[r.admission.id])).n,1);
}
async function md5(signature){return(await one('SELECT md5(pg_get_functiondef($1::regprocedure)) md5',['public.'+signature])).md5;}
async function waitLocked(pid){
 for(let i=0;i<200;i++){if((await one('SELECT EXISTS(SELECT 1 FROM pg_locks WHERE pid=$1 AND NOT granted) ok',[pid],actor)).ok)return;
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
 const provider=await stage();
 await db.query(prerequisite);
 for(const f of mixedFunctions.filter(f=>patches.some(p=>p.signature===f.signature)))await db.query(f.definition);
 const policy=randomUUID();await db.query("INSERT INTO moderation_policy_versions VALUES($1,'fixture','{}',true,now())",[policy]);
 const png=await stage({proof:false,mime:'image/png'});
 const baseline=await send([provider,png]);await checkHeld(baseline);
 await step('captured live decision/release predicate unchanged before33; mixed message pending',async()=>{
 for(const p of patches)assert.equal(await md5(p.signature),p.beforeMd5);
 });
 await step('apply/reapply33 on actual31/32 chain; all guarded definitions match',async()=>{
 await db.query(migration);await db.query(migration);for(const p of patches)assert.equal(await md5(p.signature),p.afterMd5);
 });
 await step('migration32 provider-only immediate release remains assessment-free after33',async()=>{
 for(const kind of ['main','verse']){const r=await send([provider],{kind});
 assert.equal(r.admission.state,'released');assert.equal(r.admission.assessment,null);assert.ok(r.message.visible_at);
 assert.equal((await one("SELECT count(*)::int n FROM moderation_media_jobs WHERE admission_id=$1 AND status<>'skipped'",[r.admission.id])).n,0);}
 });
 const proof=async(r,client=actor)=>(await one('SELECT media_safety_provider_objects_v1($1,$2) p',[r.admission.id,r.admission.revision],client)).p;
 const valid=async(r,result)=>(await one('SELECT media_safety_provider_result_valid_v1(a,$2) ok FROM media_admissions a WHERE id=$1',[r.admission.id,result])).ok;
 const required=async(r,result)=>(await one('SELECT media_safety_provider_required_v1(a,$2) r FROM media_admissions a WHERE id=$1',[r.admission.id,result])).r;
 const resultFor=(r,{action='release',status='completed',outcome='pass'}={})=>{
 const objects=r.admission.objects.map(o=>({objectId:o.objectId??null,sha256:o.sha256,mime:o.mime,bytes:o.bytes,'class':o.class,
 ...(o.coveredByParts?{coveredByParts:o.coveredByParts}:{}),...(o.partOf?{partOf:o.partOf}:{}),
 ...(o.objectId===provider.object?{providerGifL1:true,capabilities:{}}:{capabilities:{['suitability.'+(o.class==='video'?'video':'image')]:{status,outcome}}})}));
 const caps=Object.assign({},...objects.map(o=>o.capabilities));
 return {schema:'rora.media-safety.v1',subject:{type:r.subject,id:r.id,revision:r.admission.revision},objects,
 policy:{versionId:policy,mappingVersion:'fixture'},capabilities:caps,suitability:{verdict:outcome,reasonCodes:[]},
 childSafety:{status:'not_screened',restrictedReview:false},decision:{action,complete:status==='completed',reasonCodes:[]}};
 };
 const jobFor=async r=>await one("SELECT * FROM moderation_media_jobs WHERE admission_id=$1 ORDER BY id LIMIT 1",[r.admission.id]);
 async function apply(r,result){const job=await jobFor(r);
 await db.query("UPDATE moderation_media_jobs SET status='claimed',claimed_by='proof-worker',attempts=1 WHERE id=$1",[job.id]);
 return(await one('SELECT media_safety_apply_automated_decision_v1($1,$2,1,$3,$4,$5,$6) r',[job.id,'proof-worker',r.admission.id,r.admission.revision,policy,result],actor)).r;
 }
 async function state(r){return(await one('SELECT state FROM media_admissions WHERE id=$1',[r.admission.id])).state;}
 await step('service and actual worker role read canonical owner/object proof; wrong revision empty',async()=>{
 assert.deepEqual((await proof(baseline)).map(o=>o.objectId),[provider.object]);
 await other.query('SET ROLE rora_media_worker');assert.deepEqual(await proof(baseline,other),await proof(baseline));await other.query('RESET ROLE');
 assert.deepEqual(await proof({...baseline,admission:{...baseline.admission,revision:'wrong'}}),[]);
 for(const role of ['anon','authenticated']){await other.query('SET ROLE '+role);await assert.rejects(proof(baseline,other),/permission denied/);await other.query('RESET ROLE');}
 });
 await step('actual Main apply releases mixed GIF/image; only ordinary capability present; replay one outbox',async()=>{
 const result=resultFor(baseline);assert.equal(await valid(baseline,result),true);
 assert.deepEqual(await required(baseline,result),['suitability.image']);
 assert.equal((await apply(baseline,result)).outcome,'released');assert.equal(await state(baseline),'released');
 const a=await one('SELECT assessment FROM media_admissions WHERE id=$1',[baseline.admission.id]);
 assert.deepEqual(a.assessment.objects.find(o=>o.providerGifL1).capabilities,{});
 assert.equal((await apply(baseline,result)).outcome,'already_released');
 assert.equal((await one('SELECT count(*)::int n FROM media_safety_release_outbox WHERE admission_id=$1',[baseline.admission.id])).n,1);
 });
 await step('Look Into mixed GIF/image releases through same actual writer',async()=>{
 const r=await send([provider,png],{kind:'verse'});assert.equal((await apply(r,resultFor(r))).outcome,'released');
 });
 await step('GIF plus video requires video, never a fabricated image classification',async()=>{
 const video=await stage({proof:false,mime:'video/mp4'});video.attachment.type='video';
 const r=await send([provider,video]);const result=resultFor(r);
 assert.deepEqual(await required(r,result),['suitability.video']);assert.ok(!result.capabilities['suitability.image']);
 assert.equal((await apply(r,result)).outcome,'released');
 });
 await step('ordinary animated image retains image requirement; reported class cannot erase it',async()=>{
 const r=await send([provider,png]);const result=resultFor(r);result.objects.find(o=>!o.providerGifL1).class='animated_image';
 assert.equal(await valid(r,result),true);assert.deepEqual(await required(r,result),['suitability.image']);
 result.objects.find(o=>!o.providerGifL1).class='video';assert.deepEqual(await required(r,result),['suitability.image']);
 });
 await step('ordinary refuse, review, pending and unavailable retain existing decisions',async()=>{
 for(const [action,status,outcome,expected] of [['refuse','completed','refuse','refused'],['hold_review','completed','review','held_for_review'],
 ['retry','pending',null,'retry_scheduled'],['release','failed',null,'held_for_review']]){
 const r=await send([provider,png]);const result=resultFor(r,{action,status,outcome});
 assert.equal((await apply(r,result)).outcome,expected);assert.notEqual(await state(r),'released');
 }
 });
 await step('forged exemptions, duplicate/missing objects, bytes, MIME and part markers rejected',async()=>{
 const r=await send([provider,png]);const original=resultFor(r);
 const mutants=[x=>{x.objects.forEach(o=>{o.providerGifL1=true;o.capabilities={};});},
 x=>{x.objects.pop();},x=>{x.objects[1]=x.objects[0];},x=>{x.objects[0].bytes=101;},
 x=>{x.objects[0].mime='image/png';},x=>{x.objects[0].partOf=hex('a');},x=>{x.objects[0].providerGifL1=false;},
 x=>{x.objects[0].capabilities={'suitability.image':{status:'completed',outcome:'pass'}};}];
 for(const mutate of mutants){const result=structuredClone(original);mutate(result);assert.equal(await valid(r,result),false);
 assert.equal((await apply(r,result)).outcome,'stale');assert.equal(await state(r),'checking');}
 });
 await step('same digest another owner, deleted object and newly matched proof never exempt',async()=>{
 const otherOwner=await stage({owner:28});assert.deepEqual(await proof(await send([otherOwner,png])),[]);
 const r=await send([provider,png]);
 await db.query('UPDATE owned_media_objects SET deleted_at=now() WHERE id=$1',[provider.object]);assert.deepEqual(await proof(r),[]);
 assert.equal((await apply(r,resultFor(r))).reason,'provider_proof_unavailable');await db.query('UPDATE owned_media_objects SET deleted_at=null WHERE id=$1',[provider.object]);
 await db.query('INSERT INTO known_content_matched_digests VALUES($1,false)',[hex('a')]);assert.deepEqual(await proof(r),[]);
 assert.equal((await apply(r,resultFor(r))).reason,'provider_proof_unavailable');await db.query('DELETE FROM known_content_matched_digests');
 });
 await step('expiry after proof read returns stale, no assessment/outbox and job still retryable',async()=>{
 const r=await send([provider,png]);assert.equal((await proof(r)).length,1);
 await db.query("UPDATE provider_gif_clearances SET cleared_at=now()-interval '25 hours',expires_at=now()-interval '1 hour' WHERE stage_id=$1",[provider.id]);
 assert.equal((await apply(r,resultFor(r))).reason,'provider_proof_unavailable');assert.equal((await jobFor(r)).status,'claimed');
 assert.equal((await one('SELECT assessment FROM media_admissions WHERE id=$1',[r.admission.id])).assessment,null);
 await db.query("UPDATE provider_gif_clearances SET cleared_at=now(),expires_at=now()+interval '24 hours' WHERE stage_id=$1",[provider.id]);
 });
 await step('proof expires DURING apply: transaction rolls back assessment/job completion, then retry releases',async()=>{
 const r=await send([provider,png]);
 await db.query(`CREATE FUNCTION fixture_expire_inside_apply() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF OLD.assessment IS NULL AND NEW.assessment IS NOT NULL THEN
 UPDATE provider_gif_clearances SET cleared_at=now()-interval '25 hours',expires_at=now()-interval '1 hour';END IF;RETURN NEW;END $$;
 CREATE TRIGGER zz_fixture_expiry AFTER UPDATE OF assessment ON media_admissions FOR EACH ROW EXECUTE FUNCTION fixture_expire_inside_apply();`);
 await assert.rejects(apply(r,resultFor(r)),/provider_proof_unavailable/);
 assert.equal((await jobFor(r)).status,'claimed');assert.equal(await state(r),'checking');
 assert.equal((await one('SELECT assessment FROM media_admissions WHERE id=$1',[r.admission.id])).assessment,null);
 assert.equal((await one('SELECT count(*)::int n FROM media_safety_release_outbox WHERE admission_id=$1',[r.admission.id])).n,0);
 await db.query('DROP TRIGGER zz_fixture_expiry ON media_admissions');assert.equal((await apply(r,resultFor(r))).outcome,'released');
 });
 await step('human precedence and hold-all never grant exemption; ordinary result path unchanged',async()=>{
 const held=await send([provider,png],{hold:{reason:'admission_mode_hold_all'}});assert.deepEqual(await proof(held),[]);
 const r=await send([provider,png]);await db.query("BEGIN; SET LOCAL rora.media_safety_writer='decision'");await db.query("UPDATE media_admissions SET human_decision=jsonb_build_object('revision',revision) WHERE id=$1",[r.admission.id]);await db.query('COMMIT');
 assert.deepEqual(await proof(r),[]);assert.equal((await apply(r,resultFor(r))).outcome,'human_decision_preserved');
 const ordinary=await send([png]);assert.equal((await apply(ordinary,resultFor(ordinary))).outcome,'released');
 });
 await step('lock-first rollback waits for writer, retains populated data, restores exact functions; reapply',async()=>{
 const before=(await one('SELECT count(*)::int n FROM media_safety_release_outbox')).n;
 await other.query('BEGIN');await other.query('UPDATE media_admissions SET updated_at=clock_timestamp() WHERE id=$1',[baseline.admission.id]);
 const pid=(await one('SELECT pg_backend_pid() pid')).pid;
 let done=false;const reverting=db.query(rollback).then(()=>{done=true;});await waitLocked(pid);assert.equal(done,false);
 await other.query('COMMIT');await reverting;
 for(const p of patches)assert.equal(await md5(p.signature),p.beforeMd5);
 assert.equal((await one('SELECT count(*)::int n FROM media_safety_release_outbox')).n,before);
 assert.deepEqual(await proof(baseline),[]);
 const video=await stage({proof:false,mime:'video/mp4'});video.attachment.type='video';
 const r=await send([provider,video]);assert.notEqual((await apply(r,resultFor(r))).outcome,'released');
 await db.query(migration);const next=await send([provider,png]);assert.equal((await apply(next,resultFor(next))).outcome,'released');
 });
 process.stdout.write(JSON.stringify({passed:count,failed:0,identities:['service_role','rora_media_worker'],disposable:true})+'\n');
}finally{for(const c of clients)await c.end().catch(()=>{});box.stop();}
