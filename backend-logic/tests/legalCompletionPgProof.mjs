// Disposable schema fixture only. No .env, production connection or user data.
import assert from 'node:assert/strict';
import { intakeCase, applyUnderageFinding, closeReviewedUnderageAccount, correctReviewedAgeFinding } from '../shared/legalCaseWorkflow.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';
import EmbeddedPostgres from 'embedded-postgres';
import { flattenManifest, assertManifestCoversSchema } from '../roraArch/contracts/accountDeletion.js';
const root=new URL('../../',import.meta.url);
const read=(p)=>JSON.parse(fs.readFileSync(new URL(p,root)));
const metadata=read('docs/archive/2026-09-09-consolidation/reports/privacy-tos-recon-2026-09-06/database-metadata.json').queries;
const runtime=read('docs/archive/2026-09-09-consolidation/reports/privacy-tos-recon-2026-09-06/runtime-facts.json').queries;
const q=(s)=>'"'+s.replaceAll('"','""')+'"';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rora-legal-completion-'));
const port=57000+Math.floor(Math.random()*6000);
const engine=new EmbeddedPostgres({databaseDir:dir,user:'postgres',password:'fixture',port,persistent:false});
let db,count=0;
const check=async(name,run)=>{await run();count++;process.stdout.write(`PASS ${name}\n`);};
try {
 await engine.initialise();await engine.start();await engine.createDatabase('completion_fixture');
 db=new pg.Client({host:'127.0.0.1',port,user:'postgres',password:'fixture',database:'completion_fixture'});await db.connect();
 await db.query('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;');
 const tables=new Map();
 for(const c of metadata.columns.filter(c=>c.table_schema==='public')) {
  if(!tables.has(c.table_name))tables.set(c.table_name,[]);
  const type=c.data_type==='USER-DEFINED'?'text':c.data_type==='ARRAY'?'text[]':c.data_type;
  const def=type==='uuid'?'gen_random_uuid()':['json','jsonb','text[]'].includes(type)?"'{}'":type==='boolean'?'false':['bigint','integer','smallint','real','double precision','numeric'].includes(type)?'0':type.includes('timestamp')?'clock_timestamp()':(type==='text'||type.includes('character'))?"''":null;
  tables.get(c.table_name).push(`${q(c.column_name)} ${type}${def&&c.is_nullable==='NO'?' DEFAULT '+def:''}${c.is_nullable==='NO'?' NOT NULL':''}`);
 }
 for(const [name,cols] of tables)await db.query(`CREATE TABLE public.${q(name)}(${cols.join(',')});`);
 for(const [t,c] of [['rora','id'],['verses','verse_id'],['account_deletion_requests','id'],['verse_sub_accounts','id'],['rora_posts','id'],['rora_comments','id'],['dm_threads','id'],['dm_messages','id'],['verse_chat_messages','id'],['verse_resources','id'],['main_message_threads','id']])await db.query(`ALTER TABLE ${q(t)} ADD PRIMARY KEY(${q(c)})`);
 await db.query("CREATE SEQUENCE fixture_deletion_id; ALTER TABLE account_deletion_requests ALTER id SET DEFAULT nextval('fixture_deletion_id'); CREATE SEQUENCE fixture_dormancy_id; ALTER TABLE verse_dormancy_records ALTER id SET DEFAULT nextval('fixture_dormancy_id'); CREATE UNIQUE INDEX one_live_dormancy ON verse_dormancy_records(verse_id) WHERE resolved_at IS NULL;");
 for(const f of metadata.foreign_keys.filter(f=>f.schema==='public'&&['rora_comments','dm_messages','dm_members','dm_threads','main_messages'].includes(f.table_name)))await db.query(`ALTER TABLE ${q(f.table_name)} ADD CONSTRAINT ${q(f.conname)} ${f.definition}`);
 await db.query(runtime.lifecycle_definitions.find(x=>x.name==='rora_delete_user_dependents').definition);
 await db.query('CREATE TRIGGER trg_rora_delete_user_dependents BEFORE DELETE ON rora FOR EACH ROW EXECUTE FUNCTION rora_delete_user_dependents()');
 for(const file of ['legal_account_lifecycle','legal_content_boundaries','legal_media_authority','legal_purge_authority','legal_learning_controls','legal_assent_authority','legal_catalog_seed','legal_retention'])await db.query(fs.readFileSync(new URL(`../scripts/sql/2026-09-06_${file}.sql`,import.meta.url),'utf8'));
 await db.query(fs.readFileSync(new URL("../scripts/sql/2026-09-07_legal_eligibility.sql",import.meta.url),"utf8"));
 await db.query("INSERT INTO rora(id,username,name,email,password,birth_date) VALUES(101,'departing','A','fixture-a@example.test','hash','2000-01-01'),(102,'remaining','B','fixture-b@example.test','hash','2000-01-01'); INSERT INTO verses(verse_id,owner_user_id,is_predefined,status,visibility) VALUES(41,101,false,'active','public'),(42,102,false,'active','public'),(43,101,true,'active','public'); INSERT INTO verse_sub_accounts(id,user_id,versetype,verse_id) VALUES(201,101,'aesthetics',43),(202,102,'aesthetics',43);");
 const catalog=read('shared/legal/catalog.json');const terms=catalog.documents[catalog.current.terms],privacy=catalog.documents[catalog.current.privacy];
 const args=[101,'11111111-1111-4111-8111-111111111111',terms.id,terms.sha256,privacy.id,privacy.sha256,'signup_password',true,true];
 const accept='SELECT * FROM accept_legal_documents_v2($1,$2,$3,$4,$5,$6,$7,$8,$9)';
 await check('stale assent, immutable documents and idempotent durable event',async()=>{
  await assert.rejects(db.query(accept,[...args.slice(0,2),'unknown',...args.slice(3)]),/legal_version_stale/);
  const e=(await db.query(accept,args)).rows[0];assert.equal(e.id,(await db.query(accept,args)).rows[0].id);
  await assert.rejects(db.query(accept,[...args.slice(0,6),'existing_user',true,true]),/legal_replay_conflict/);
  await assert.rejects(db.query("UPDATE legal_documents SET content_text='tampered'"),/immutable_legal_record/);
  await assert.rejects(db.query("UPDATE legal_acceptance_events SET action='existing_user'"),/immutable_legal_record/);
 });
 await check('all captured account FKs classified including nine recon references',async()=>{
  const refs=metadata.foreign_keys.filter(f=>f.schema==='public'&&/REFERENCES (?:public\.)?rora\(id\)/.test(f.definition)).map(f=>({table:f.table_name,columns:[f.definition.match(/FOREIGN KEY \(([^)]+)\)/)[1]]}));
  assert.deepEqual(assertManifestCoversSchema(refs).unclassified,[]);
 });
 await db.query("INSERT INTO rora_posts(id,user_id,verse_subaccount_id,verse_id,visibility,text_content,media) VALUES(301,101,201,'43','public','Departing body','[]'); INSERT INTO rora_comments(id,post_id,user_id,verse_subaccount_id,text) VALUES(401,301,101,201,'Departing comment'),(402,301,102,202,'Other member contribution'); UPDATE rora_comments SET parent_comment_id=401 WHERE id=402;");
 await check('disabled learning blocks query events and derived profiles',async()=>{
  await db.query(`INSERT INTO verse_user_settings(user_id,verse_type,settings) VALUES(101,'aesthetics','{"discovery":{"saveSearchHistory":false},"taste":{"tracking":false}}')`);
  await db.query("INSERT INTO verse_feed_events(subaccount_id,verse_type,event_type,meta) VALUES(201,'aesthetics','search_submit','{\"query\":\"PRIVATE QUERY\"}')");
  assert.equal((await db.query('SELECT count(*)::int n FROM verse_feed_events')).rows[0].n,0);
  await db.query("INSERT INTO verse_feed_user_profiles(subaccount_id,verse_type) VALUES(201,'aesthetics')");
  assert.equal((await db.query('SELECT count(*)::int n FROM verse_feed_user_profiles')).rows[0].n,0);
 });
 await check('reset erases history and profiles then pauses delayed writers',async()=>{
  await db.query(`UPDATE verse_user_settings SET settings='{"taste":{"tracking":true}}' WHERE user_id=101`);
  await db.query("INSERT INTO verse_feed_user_profiles(subaccount_id,verse_type) VALUES(201,'aesthetics'); INSERT INTO verse_feed_events(subaccount_id,verse_type,event_type) VALUES(201,'aesthetics','like')");
  await db.query(`UPDATE verse_user_settings SET settings='{"taste":{"tracking":true,"resetAt":"2026-09-06T00:00:00Z"}}' WHERE user_id=101`);
  assert.equal((await db.query('SELECT count(*)::int n FROM verse_feed_user_profiles')).rows[0].n,0);
  assert.equal((await db.query('SELECT count(*)::int n FROM verse_feed_events')).rows[0].n,0);
  assert.equal((await db.query("SELECT settings#>>'{taste,tracking}' v FROM verse_user_settings WHERE user_id=101")).rows[0].v,'false');
  await db.query(`UPDATE verse_user_settings SET settings='{"taste":{"tracking":true}}' WHERE user_id=101`);
  assert.equal((await db.query("SELECT settings#>>'{taste,tracking}' v FROM verse_user_settings WHERE user_id=101")).rows[0].v,'false');
  await db.query(`UPDATE verse_sub_accounts SET acc_settings='{"aesthetic_tracker":{"source":"STALE"},"aesthetic_tracker_history":["STALE"]}' WHERE id=201`);
  assert.equal(JSON.stringify((await db.query('SELECT acc_settings FROM verse_sub_accounts WHERE id=201')).rows[0]).includes('STALE'),false);
 });
 await check('self-Verse persona reset clears its separate history and pauses collection',async()=>{
  await db.query("INSERT INTO self_verse_signal_events(viewer_user_id,viewer_subaccount_id,verse_id) VALUES(102,202,43); INSERT INTO self_verse_interest_profiles(viewer_user_id,viewer_subaccount_id,verse_id) VALUES(102,202,43)");
  await db.query(`UPDATE verse_sub_accounts SET acc_settings='{"verse_settings":{"taste":{"tracking":true,"resetAt":"2026-09-06T00:00:00Z"}}}' WHERE id=202`);
  assert.equal((await db.query('SELECT count(*)::int n FROM self_verse_signal_events WHERE viewer_user_id=102')).rows[0].n,0);
  assert.equal((await db.query('SELECT count(*)::int n FROM self_verse_interest_profiles WHERE viewer_user_id=102')).rows[0].n,0);
  assert.equal((await db.query("SELECT acc_settings#>>'{verse_settings,taste,tracking}' v FROM verse_sub_accounts WHERE id=202")).rows[0].v,'false');
  await db.query(`UPDATE verse_sub_accounts SET acc_settings='{"verse_settings":{"taste":{"tracking":true}},"aestheticTracker":{"source":"STALE"}}' WHERE id=202`);
  const held=(await db.query('SELECT acc_settings FROM verse_sub_accounts WHERE id=202')).rows[0].acc_settings;
  assert.equal(held.verse_settings.taste.tracking,false);assert.ok(held.verse_settings.taste.resetAt);assert.equal(held.aestheticTracker,undefined);
 });
 const mid='22222222-2222-4222-8222-222222222222',ind='33333333-3333-4333-8333-333333333333';
 await db.query("INSERT INTO owned_media_objects(id,bucket,object_key,owner_user_id) VALUES($1,'fixture','owner-object',101)",[mid]);
 await db.query("INSERT INTO owned_media_objects(id,bucket,object_key,audience) VALUES($1,'fixture','independent','independent')",[ind]);
 await db.query('UPDATE rora_posts SET media=$1 WHERE id=301',[JSON.stringify([{url:`/media/owned/${mid}`}])]);
 await check('object delivery rechecks current audience',async()=>{
  assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,NULL)',[mid])).rowCount,1);
  await db.query("UPDATE rora_posts SET visibility='private' WHERE id=301");
  assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,102)',[mid])).rowCount,0);
  await db.query("UPDATE rora_posts SET visibility='public' WHERE id=301");
  await db.query("UPDATE verses SET status='archived' WHERE verse_id=43");
  assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,101)',[mid])).rowCount,0);
  await db.query("UPDATE verses SET status='active' WHERE verse_id=43");
 });
 await check('public Resource Core object follows Verse closure and unknown objects stay denied',async()=>{
  await db.query("INSERT INTO verse_resources(id,verse_id,created_by_user_id,visibility,status,moderation_status,storage_bucket,storage_object_key) VALUES('44444444-4444-4444-8444-444444444444',42,102,'public','active','clean','fixture','public-resource')");
  assert.equal((await db.query("SELECT authorize_public_resource_media('fixture','public-resource') ok")).rows[0].ok,true);
  await db.query("UPDATE verses SET status='archived' WHERE verse_id=42");
  assert.equal((await db.query("SELECT authorize_public_resource_media('fixture','public-resource') ok")).rows[0].ok,false);
  assert.equal((await db.query("SELECT authorize_public_resource_media('fixture','unknown') ok")).rows[0].ok,false);
  await db.query("UPDATE verses SET status='active',builder_config=$1 WHERE verse_id=42",[JSON.stringify({heroImageUrl:`/media/owned/${mid}`,title:'Continuing Verse'})]);
 });
 await check('private Main attachment requires present membership on each fetch',async()=>{
  const dm='55555555-5555-4555-8555-555555555555';
  await db.query("INSERT INTO owned_media_objects(id,bucket,object_key,owner_user_id) VALUES($1,'fixture','dm-object',101)",[dm]);
  await db.query("INSERT INTO main_message_threads(id) VALUES(91); INSERT INTO main_message_participants(thread_id,user_id) VALUES(91,102)");
  await db.query("INSERT INTO main_messages(thread_id,sender_id,attachments) VALUES(91,101,$1)",[JSON.stringify([{url:`/media/owned/${dm}`}])]);
  assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,NULL)',[dm])).rowCount,0);
  assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,102)',[dm])).rowCount,1);
  await db.query('DELETE FROM main_message_participants WHERE thread_id=91');
  assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,102)',[dm])).rowCount,0);
 });
 await check('retention actually removes expired synthetic rows and records success',async()=>{
  await db.query("INSERT INTO pending_signups(expires_at) VALUES(now()-interval '1 day'),(now()+interval '1 day')");
  await db.query("INSERT INTO email_verification_codes(expires_at) VALUES(now()-interval '1 day')");
  const result=(await db.query('SELECT prune_legal_expired_records_v1() report')).rows[0].report;
  assert.equal(result.failed,undefined);assert.equal(result.expiredSignups,1);assert.equal(result.expiredOrConsumedCodes,1);
  assert.equal((await db.query('SELECT count(*)::int n FROM pending_signups')).rows[0].n,1);
  assert.equal((await db.query('SELECT outcome FROM legal_maintenance_runs ORDER BY id DESC LIMIT 1')).rows[0].outcome,'succeeded');
 });
 let r=(await db.query('SELECT * FROM request_account_deletion_v2(101)')).rows[0];
 await check('pending deletion denies preselected posts, bytes and late writes; independent asset survives',async()=>{
  assert.equal((await db.query("SELECT * FROM lifecycle_hidden_subjects('post',ARRAY['301'])")).rowCount,1);
  assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,101)',[mid])).rowCount,0);
  assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,102)',[ind])).rowCount,1);
  await assert.rejects(db.query("UPDATE rora_posts SET text_content='late work' WHERE id=301"),/account_pending_deletion/);
 });
 await db.query("UPDATE account_deletion_requests SET purge_after=now()-interval '1 second' WHERE id=$1",[r.id]);
 r=(await db.query('SELECT * FROM claim_account_purge_v2($1)',[r.id])).rows[0];
 await db.query("INSERT INTO account_copy_reviews(request_id,inventory_complete,copy_actions_complete,evidence_reference,next_review_at) VALUES($1,true,true,'synthetic fixture only',now()+interval '1 day')",[r.id]);
 for(const step of ['media','derived_data','retained_copies'])await db.query('SELECT record_account_cleanup_step_v2($1,$2,$3)',[r.id,r.claim_token,step]);
 await check('new unclassified FK aborts cleanup without dropping durable identity or content',async()=>{
  await db.query('CREATE TABLE unclassified_fixture(user_id bigint REFERENCES rora(id))');
  await assert.rejects(db.query('SELECT purge_account_database_v2($1,$2,$3)',[r.id,r.claim_token,JSON.stringify(flattenManifest())]),/unclassified_account_reference/);
  assert.equal((await db.query('SELECT * FROM rora WHERE id=101')).rowCount,1);
  assert.equal((await db.query('SELECT * FROM rora_posts WHERE id=301')).rowCount,1);
  assert.equal(Number((await db.query('SELECT cleanup_user_id FROM account_deletion_requests WHERE id=$1',[r.id])).rows[0].cleanup_user_id),101);
  await db.query('DROP TABLE unclassified_fixture');
 });
 await check('transactional purge preserves another member reply and platform/transferred Verses',async()=>{
  await db.query('SELECT purge_account_database_v2($1,$2,$3)',[r.id,r.claim_token,JSON.stringify(flattenManifest())]);
  assert.equal((await db.query('SELECT * FROM rora WHERE id=101')).rowCount,0);
  const reply=(await db.query('SELECT * FROM rora_comments WHERE id=402')).rows[0];assert.equal(reply.text,'Other member contribution');assert.equal(reply.post_id,null);assert.equal(reply.parent_comment_id,null);
  assert.equal((await db.query('SELECT * FROM rora_posts WHERE id=301')).rowCount,0);
  assert.equal((await db.query("SELECT * FROM lifecycle_hidden_subjects('post',ARRAY['301'])")).rowCount,1);
  const config=(await db.query('SELECT builder_config FROM verses WHERE verse_id=42')).rows[0].builder_config;
  assert.equal(config.heroImageUrl,null);assert.equal(config.title,'Continuing Verse');
  assert.equal((await db.query('SELECT status FROM verses WHERE verse_id=41')).rows[0].status,'archived');
  assert.equal((await db.query('SELECT status FROM verses WHERE verse_id=43')).rows[0].status,'active');
  assert.equal((await db.query('SELECT owner_user_id FROM verses WHERE verse_id=42')).rows[0].owner_user_id,'102');
 });
 await check('reviewed underage closure is restricted, has no recovery window and is purge-claimable',async()=>{
  await db.query("INSERT INTO rora(id,username,email,password,birth_date) VALUES(777,'child-fixture','child@example.test','hash','2000-01-01'); UPDATE rora SET birth_date='2020-01-01' WHERE id=777");
  const ref=(await db.query("SELECT hold_account_eligibility_v1(777,'self_declared_under_13') ref")).rows[0].ref;
  const caseRef='RORA-11111111-1111-4111-8111-111111111111';
  await assert.rejects(db.query('SELECT close_confirmed_underage_account_v1(777,$1,$2)',[ref,caseRef]),/reviewed_underage_finding_required/);
  const item=intakeCase({category:'underage',receivedAt:new Date().toISOString(),messageRef:'synthetic:underage-report',contactRef:'synthetic:reporter'});
  const authority={
   holdAccount:async(user,reason)=>(await db.query('SELECT hold_account_eligibility_v1($1,$2) ref',[user,reason])).rows[0].ref,
   closeAccount:async(user,reference,caseId)=>(await db.query('SELECT close_confirmed_underage_account_v1($1,$2,$3) id',[user,reference,caseId])).rows[0].id,
  };
  const assessment={userId:777,evidenceRef:'synthetic:reviewed-evidence',assessmentRef:'synthetic:independent-review',nextReviewAt:new Date(Date.now()+3600000).toISOString()};
  const inconclusive=await applyUnderageFinding(item,{...assessment,finding:'inconclusive'},authority);
  assert.equal((await db.query('SELECT eligibility_review_reason FROM rora WHERE id=777')).rows[0].eligibility_review_reason,'self_declared_under_13');
  const reviewed=await applyUnderageFinding(inconclusive,{...assessment,finding:'confirmed_under_13'},authority);
  const queued=await closeReviewedUnderageAccount(reviewed,{localRequirementsRef:'synthetic:coppa-and-local',preservationRef:'synthetic:narrow-hold',noticeReviewRef:'synthetic:correction-route'},authority);
  const id=queued.closureRequestId;assert.equal(queued.status,'enforcement_pending');
  assert.equal((await db.query('SELECT account_is_hidden(777) hidden')).rows[0].hidden,true);
  const closure=(await db.query('SELECT * FROM account_deletion_requests WHERE id=$1',[id])).rows[0];
  assert.equal(closure.forced,true);assert.equal(closure.plan_snapshot.holdDays,0);assert.equal(closure.plan_snapshot.closureKind,'confirmed_under_13');
  await assert.rejects(db.query('SELECT cancel_account_deletion_v2(777)'),/recovery_window_closed/);
  assert.equal((await db.query('SELECT * FROM claim_account_purge_v2($1)',[id])).rowCount,1);
 });
 await check('reviewed mistake cancels only an unclaimed eligibility closure and preserves its case history',async()=>{
  await db.query("INSERT INTO rora(id,username,name,email,password,birth_date) VALUES(778,'corrected','Synthetic','corrected@example.test','hash','2000-01-01'); INSERT INTO verses(verse_id,owner_user_id,is_predefined,status,visibility) VALUES(778,778,false,'active','public')");
  const authority={
   holdAccount:async(user,reason)=>(await db.query('SELECT hold_account_eligibility_v1($1,$2) ref',[user,reason])).rows[0].ref,
   closeAccount:async(user,reference,caseId)=>(await db.query('SELECT close_confirmed_underage_account_v1($1,$2,$3) id',[user,reference,caseId])).rows[0].id,
   correctQueuedClosure:async(user,birthday,reference,caseId)=>(await db.query('SELECT correct_queued_eligibility_closure_v1($1,$2,$3,$4) ok',[user,birthday,reference,caseId])).rows[0].ok,
  };
  let item=intakeCase({category:'underage',receivedAt:new Date().toISOString(),messageRef:'synthetic:mistaken-report',contactRef:'synthetic:reporter'});
  item=await applyUnderageFinding(item,{userId:778,finding:'confirmed_under_16',evidenceRef:'synthetic:original',assessmentRef:'synthetic:first-review',nextReviewAt:new Date(Date.now()+3600000).toISOString()},authority);
  item=await closeReviewedUnderageAccount(item,{localRequirementsRef:'synthetic:local',preservationRef:'synthetic:none-needed',noticeReviewRef:'synthetic:notice'},authority);
  await assert.rejects(authority.correctQueuedClosure(778,'2020-01-01',item.restrictionRef,item.reference),/age_requirement_not_met/);
  assert.equal((await db.query('SELECT status FROM account_deletion_requests WHERE id=$1',[item.closureRequestId])).rows[0].status,'pending');
  assert.equal(await authority.correctQueuedClosure(778,'2000-01-01',item.restrictionRef,'RORA-00000000-0000-4000-8000-000000000000'),false);
  const corrected=await correctReviewedAgeFinding(item,{birthDate:'2000-01-01',evidenceRef:'synthetic:correction-evidence',assessmentRef:'synthetic:correction-reviewed'},authority);
  assert.equal(corrected.finding,'not_underage');assert.equal(corrected.events.some(e=>e.finding==='confirmed_under_16'),true);
  assert.equal(JSON.stringify(corrected).includes('2000-01-01'),false);
  assert.equal((await db.query('SELECT * FROM claim_account_purge_v2($1)',[item.closureRequestId])).rowCount,0);
  assert.equal((await db.query('SELECT account_is_hidden(778) hidden')).rows[0].hidden,false);
  assert.equal((await db.query('SELECT status FROM verses WHERE verse_id=778')).rows[0].status,'active');
  // The already claimed known-under-13 fixture remains restricted; neither
  // correction nor a different case reference can resurrect it.
  const old=(await db.query('SELECT eligibility_review_reference ref FROM rora WHERE id=777')).rows[0];
  const closure=(await db.query("SELECT plan_snapshot->>'caseReference' ref FROM account_deletion_requests WHERE cleanup_user_id=777")).rows[0];
  assert.equal(await authority.correctQueuedClosure(777,'2000-01-01',old.ref,closure.ref),false);
  await db.query('SET ROLE anon');
  await assert.rejects(db.query('SELECT correct_queued_eligibility_closure_v1(778,\'2000-01-01\',$1,$2)',[item.restrictionRef,item.reference]),/permission denied/);
  await db.query('RESET ROLE');
 });
 await check('prepared activation is blocked, staged activation rejects old tabs, and rollback preserves version history',async()=>{
  const release=new URL('../../docs/reports/legal-completion-2026-09-06/refinement/release/',import.meta.url);
  const activation=fs.readFileSync(new URL('activate.sql',release),'utf8');
  await assert.rejects(db.query(activation),/release_prerequisites_unresolved/);await db.query('ROLLBACK');
  const previous=(await db.query('SELECT * FROM legal_current_documents')).rows[0];assert.equal(previous.terms_id,catalog.current.terms);
  const oldArgs=[102,'55555555-5555-4555-8555-555555555555',terms.id,terms.sha256,privacy.id,privacy.sha256,'existing_user',true,true];
  await db.query(accept,oldArgs);
  // Simulate approved prerequisites only inside this disposable fixture. The
  // generated production file retains its blocking guard and is not rewritten.
  await db.query(activation.replace(/DO \$blocked\$[^\n]+\$blocked\$;\n/,''));
  const staged=JSON.parse(fs.readFileSync(new URL('catalog.next.json',release),'utf8'));
  const nt=staged.documents[staged.current.terms],np=staged.documents[staged.current.privacy];
  assert.equal((await db.query('SELECT terms_id FROM legal_current_documents')).rows[0].terms_id,nt.id);
  await assert.rejects(db.query(accept,[...oldArgs.slice(0,1),'66666666-6666-4666-8666-666666666666',...oldArgs.slice(2)]),/legal_version_stale/);
  await db.query(accept,[102,'77777777-7777-4777-8777-777777777777',nt.id,nt.sha256,np.id,np.sha256,'existing_user',true,true]);
  await db.query(fs.readFileSync(new URL('rollback.sql',release),'utf8'));
  assert.equal((await db.query('SELECT terms_id FROM legal_current_documents')).rows[0].terms_id,terms.id);
  assert.equal((await db.query('SELECT count(*)::int n FROM legal_documents')).rows[0].n,4);
  assert.equal((await db.query('SELECT count(*)::int n FROM legal_acceptance_events WHERE user_id=102')).rows[0].n,2);
 });
 process.stdout.write(`${count} completion database proofs passed\n`);
} finally {if(db)await db.end();await engine.stop();fs.rmSync(dir,{recursive:true,force:true});}
