// Current production schema, isolated database, synthetic records, rollback.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import pg from 'pg';
import dotenv from 'dotenv';
import {receiveCopyrightCase,advanceCopyrightCase} from '../shared/copyrightCaseWorkflow.js';
import {copyrightDatabaseAuthority} from '../scripts/copyrightCase.mjs';
import {diagnoseMedia} from '../mediaArch/mediaDiagnostics.js';
const env = dotenv.parse(fs.readFileSync('/tmp/rora-user-media-rehearsal.env'));
assert.equal(new URL(env.DATABASE_URL).pathname, '/rora_user_media_proof_20260910');
const db = new pg.Client({ connectionString: env.DATABASE_URL });
const checks = [];
const check = async (name, work) => { await work(); checks.push(name); process.stdout.write('PASS ' + name + '\n'); };
let seq = 0;
async function rejects(query, values, expected) {
  const sp = `failure_${++seq}`; await db.query('SAVEPOINT ' + sp);
  await assert.rejects(db.query(query, values), expected); await db.query('ROLLBACK TO ' + sp);
}
const actor = crypto.randomUUID(), caseId = 'RORA-' + crypto.randomUUID();
const sql = 'SELECT (reserve_media_upload_v1($1,99151,\'rora-media\',$2,\'owned\',\'owner\',$3,4,\'image/png\',\'shell/posts/99151\')).*';
const sha = crypto.createHash('sha256').update('test').digest('hex');
const requestKey = crypto.randomBytes(32).toString('hex');
const restriction = 'SELECT set_copyright_use_restriction_v1($1,\'rora_posts\',\'99151\',NULL,$2,$3,$4,now()+interval \'20 days\')';
try {
  await db.connect(); await db.query('BEGIN');
  await db.query("INSERT INTO media_cache_invalidation(scope) VALUES('media') ON CONFLICT DO NOTHING");
  await db.query("INSERT INTO storage.buckets(id,name,public) VALUES('rora-media','rora-media',false) ON CONFLICT(id) DO UPDATE SET public=false");
  await db.query("INSERT INTO rora(id,username,name,email,password,birth_date) VALUES(99151,'mediafixture','Fixture','mediafixture@example.test','synthetic','2000-01-01'),(99152,'mediaother','Other','mediaother@example.test','synthetic','2000-01-01')");
  await db.query("INSERT INTO privileged_accounts(id,username,password_hash,totp_secret,tier,status) VALUES($1,'copyrightproof','synthetic','synthetic','root','active')", [actor]);
  let stage;
  await check('ordinary technical reservation needs no rights review; retry retains the same identity', async () => {
    stage = (await db.query(sql, [requestKey, 'test/' + crypto.randomUUID(), sha])).rows[0];
    const again = (await db.query(sql, [requestKey, 'test/unused', sha])).rows[0];
    assert.equal(stage.id, again.id); assert.equal(stage.rights_status, 'unknown');
    assert.equal((await db.query('SELECT count(*)::int n FROM media_delivery_reviews WHERE object_id=$1', [stage.object_id])).rows[0].n, 0);
    await rejects(sql, [requestKey, 'test/unused', '0'.repeat(64)], /media_upload_key_conflict/);
  });
  const insertPost = 'INSERT INTO rora_posts(id,user_id,post_type,visibility,media) VALUES(99151,99151,\'post\',\'public\',$1)';
  const media = JSON.stringify([{ url: '/media/owned/' + stage.object_id }]);
  await check('unready or missing bytes cannot commit a successful publication', async () => {
    await rejects(insertPost, [media], /media_upload_not_ready/);
    await rejects('SELECT finish_media_upload_v1($1,$2)', [stage.id, sha], /media_upload_bytes_missing/);
    assert.equal((await db.query('SELECT count(*)::int n FROM rora_posts WHERE id=99151')).rows[0].n, 0);
  });
  await db.query("INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('rora-media',$1,'{\"size\":4}')", [stage.object_key]);
  await db.query('SELECT finish_media_upload_v1($1,$2)', [stage.id, sha]);
  await check('foreign uploader cannot finalize; owner commit and retry finalize once', async () => {
    await rejects('INSERT INTO user_profiles(user_id,profile_picture) VALUES(99152,$1)', ['/media/owned/' + stage.object_id], /media_upload_owner_mismatch/);
    await db.query(insertPost, [media]); await db.query('UPDATE rora_posts SET media=$1 WHERE id=99151', [media]);
    assert.equal((await db.query('SELECT status FROM media_upload_stages WHERE id=$1', [stage.id])).rows[0].status, 'published');
    assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,NULL)', [stage.object_id])).rowCount, 1);
  });
  await check('private post remains inaccessible anonymously', async () => {
    await db.query("UPDATE rora_posts SET visibility='private' WHERE id=99151");
    assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,NULL)', [stage.object_id])).rowCount, 0);
    assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,99151)', [stage.object_id])).rowCount, 1);
    assert.equal((await diagnoseMedia(db,{id:stage.object_id})).code,'audience_restricted');
    assert.equal((await diagnoseMedia(db,{id:crypto.randomUUID()})).code,'missing_technical_registration');
    await db.query("UPDATE rora_posts SET visibility='public' WHERE id=99151");
  });
  await check('copyright restriction denies use, queues purge, and does not delete shared bytes', async () => {
    const before = (await db.query('SELECT generation FROM media_cache_invalidation')).rows[0].generation;
    await db.query(restriction, [caseId, actor, true, 'restricted/notice-assessment']);
    assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,99151)', [stage.object_id])).rowCount, 0);
    assert.equal((await diagnoseMedia(db,{id:stage.object_id})).code,'copyright_use_restricted');
    assert.equal((await db.query("SELECT * FROM lifecycle_hidden_subjects('post',ARRAY['99151'])")).rowCount, 1);
    assert.ok(BigInt((await db.query('SELECT generation FROM media_cache_invalidation')).rows[0].generation) > BigInt(before));
    assert.equal((await db.query('SELECT count(*)::int n FROM storage.objects WHERE name=$1', [stage.object_key])).rows[0].n, 1);
    await db.query("INSERT INTO rora_posts(id,user_id,post_type,visibility,media) VALUES(99152,99151,'post','public',$1)", [media]);
    assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,NULL)', [stage.object_id])).rowCount, 1, 'another legitimate publication keeps its own authority');
    await db.query('DELETE FROM rora_posts WHERE id=99152');
  });
  await check('copyright release preserves independent safety moderation', async () => {
    await db.query("INSERT INTO moderation_subject_state(subject_type,subject_id,origin_architecture,visibility_state,decision_state) VALUES('post','99151','main','quarantined','pending_review')");
    await db.query(restriction, [caseId, actor, false, 'restricted/counter-restoration-review']);
    assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,99151)', [stage.object_id])).rowCount, 0);
    assert.equal((await db.query("SELECT visibility_state FROM moderation_subject_state WHERE subject_id='99151'")).rows[0].visibility_state, 'quarantined');
    assert.equal((await diagnoseMedia(db,{id:stage.object_id})).code,'moderation_restricted');
    await db.query("DELETE FROM moderation_subject_state WHERE subject_id='99151'");
  });
  await check('public user upload survives expired independent review and durable purge failure', async () => {
    const independent = crypto.randomUUID();
    await db.query("INSERT INTO owned_media_objects(id,bucket,object_key,audience) VALUES($1,'rora-media','independent-synthetic','independent')", [independent]);
    await db.query("INSERT INTO media_delivery_reviews(object_id,public_delivery,rights_basis,evidence_reference,reviewed_by,reviewed_at,review_until) VALUES($1,true,'owned','synthetic-only','fixture',now()-interval '2 days',now()-interval '1 day')", [independent]);
    assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,NULL)', [independent])).rowCount, 0);
    assert.equal((await diagnoseMedia(db,{id:independent})).code,'operator_rights_review_gate');
    assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,NULL)', [stage.object_id])).rowCount, 1);
    const claim = (await db.query('SELECT * FROM claim_media_invalidation_v1()')).rows[0];
    await db.query("SELECT finish_media_invalidation_v1($1,'provider_failure')", [claim.claim_token]);
    const state = (await db.query('SELECT * FROM media_cache_invalidation')).rows[0];
    assert.ok(BigInt(state.processed_generation) < BigInt(state.generation));
    await db.query("UPDATE media_cache_invalidation SET next_attempt_at=now()-interval '1 second'");
    assert.equal((await db.query('SELECT * FROM claim_media_invalidation_v1()')).rowCount, 1);
  });
  await check('restricted case workflow drives actual authority and captured notifications through restoration', async () => {
    const now=new Date(), reviewAt=new Date(+now+25*86400000).toISOString();
    const sent=[];const authority={...copyrightDatabaseAuthority(db),send:async draft=>{sent.push(draft);return {reference:'captured/'+sent.length,sentAt:now.toISOString()};}};
    const common={actorId:actor,assessmentRef:'private/integration-review',reviewAt};
    let item=receiveCopyrightCase({actorId:actor,receivedAt:now.toISOString(),messageRef:'private/notice',contactRef:'private/contact'},now);
    item=await advanceCopyrightCase(item,'restrict',{...common,validReceivedAt:now.toISOString(),use:{sourceTable:'rora_posts',sourceId:'99151'},assessment:{signature:true,work:true,location:true,contact:true,goodFaith:true,accuracyAndAuthority:true}},authority,now);
    assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,NULL)',[stage.object_id])).rowCount,0);
    item=await advanceCopyrightCase(item,'notify_uploader',common,authority,now);
    item=await advanceCopyrightCase(item,'counter_notice',{...common,validReceivedAt:now.toISOString(),messageRef:'private/counter',calendar:{holidays:[],calendarRef:'private/calendar-reviewed'},assessment:{signature:true,removedMaterialAndLocation:true,perjuryMistakeStatement:true,nameAddressPhone:true,jurisdictionAndService:true}},authority,now);
    item=await advanceCopyrightCase(item,'forward_counter',common,authority,now);
    assert.equal(sent.length,2);
    await db.query("INSERT INTO moderation_subject_state(subject_type,subject_id,origin_architecture,visibility_state,decision_state) VALUES('post','99151','main','quarantined','pending_review')");
    item=await advanceCopyrightCase(item,'review_restoration',{...common,assessment:{courtInboxChecked:true,currentAudienceChecked:true,independentRestrictionsChecked:true}},authority,new Date(item.counter.earliest));
    assert.equal(item.status,'copyright_released');
    assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,NULL)',[stage.object_id])).rowCount,0,'independent safety hold remains effective');
    await db.query("DELETE FROM moderation_subject_state WHERE subject_id='99151'");
  });
  await check('case evidence is private and fenced from deletion until its explicit expiry', async () => {
    assert.equal((await db.query('SELECT count(*)::int n FROM copyright_media_holds WHERE case_reference=$1', [caseId])).rows[0].n, 1);
    await rejects("SELECT begin_media_storage_removal_v1('rora-media',$1)", [stage.object_key], /media_evidence_hold/);
  });
  await check('Main DM author and recipient can read; anonymous and unrelated viewers cannot', async () => {
    const dm = (await db.query(sql, [crypto.randomBytes(32).toString('hex'), 'test/dm-' + crypto.randomUUID(), sha])).rows[0];
    await db.query("INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('rora-media',$1,'{\"size\":4}')", [dm.object_key]);
    await db.query('SELECT finish_media_upload_v1($1,$2)', [dm.id,sha]);
    await db.query('INSERT INTO main_message_threads(id) OVERRIDING SYSTEM VALUE VALUES(99151); INSERT INTO main_message_participants(thread_id,user_id) VALUES(99151,99151),(99151,99152)');
    await db.query('INSERT INTO main_messages(thread_id,sender_id,attachments) VALUES(99151,99151,$1)', [JSON.stringify([{url:'/media/owned/'+dm.object_id}])]);
    assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,NULL)',[dm.object_id])).rowCount,0);
    assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,99151)',[dm.object_id])).rowCount,1);
    assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,99152)',[dm.object_id])).rowCount,1);
    assert.equal((await db.query('SELECT * FROM authorize_owned_media($1,99153)',[dm.object_id])).rowCount,0);
  });
  await check('Resources finalize under their own authority and private Verse media stays private', async () => {
    await db.query("INSERT INTO verses(verse_id,owner_user_id,is_predefined,status,visibility,compiled_payload,slug) VALUES(99151,99151,false,'active','public','{}','media-proof')");
    const r = (await db.query("SELECT (reserve_media_upload_v1($1,99151,'rora-media',$2,'resource','public',$3,4,'image/png','verse/99151/resources')).*", [crypto.randomBytes(32).toString('hex'),'test/resource-'+crypto.randomUUID(),sha])).rows[0];
    assert.equal(r.object_id,null);
    await db.query("INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('rora-media',$1,'{\"size\":4}')", [r.object_key]);
    await db.query('SELECT finish_media_upload_v1($1,$2)',[r.id,sha]);
    const rid=crypto.randomUUID();
    await db.query("INSERT INTO verse_resources(id,verse_id,resource_type,title,visibility,status,moderation_status,created_by_user_id,storage_bucket,storage_object_key,storage_access_mode) VALUES($1,99151,'image','Fixture','public','active','clean',99151,'rora-media',$2,'public')",[rid,r.object_key]);
    assert.equal((await db.query('SELECT status FROM media_upload_stages WHERE id=$1',[r.id])).rows[0].status,'published');
    assert.equal((await db.query("SELECT authorize_public_resource_media('rora-media',$1) allowed",[r.object_key])).rows[0].allowed,true);
    await db.query("UPDATE verses SET visibility='private' WHERE verse_id=99151");
    assert.equal((await db.query("SELECT authorize_public_resource_media('rora-media',$1) allowed",[r.object_key])).rows[0].allowed,false);
    await db.query("UPDATE verses SET visibility='public' WHERE verse_id=99151");
    await db.query("SELECT set_copyright_use_restriction_v1($1,'verse_resources',$2,NULL,$3,true,'private/resource-review',now()+interval '20 days')",['RORA-'+crypto.randomUUID(),rid,actor]);
    assert.equal((await db.query("SELECT authorize_public_resource_media('rora-media',$1) allowed",[r.object_key])).rows[0].allowed,false);
    assert.equal((await db.query("SELECT * FROM lifecycle_hidden_subjects('resource',ARRAY[$1])",[rid])).rowCount,1);
  });
  await check('unpublished stages expire into a bounded cleanup lease, published stages stay intact', async () => {
    const abandoned = (await db.query(sql, [crypto.randomBytes(32).toString('hex'), 'test/abandoned', sha])).rows[0];
    await db.query("UPDATE media_upload_stages SET expires_at=now()-interval '1 day' WHERE id=$1", [abandoned.id]);
    const claimed = (await db.query('SELECT * FROM claim_expired_media_uploads_v1(1)')).rows;
    assert.equal(claimed.length, 1); assert.equal(claimed[0].id, abandoned.id);
    assert.equal((await db.query('SELECT * FROM claim_expired_media_uploads_v1(1)')).rowCount, 0);
  });
} finally {
  await db.query('ROLLBACK').catch(() => {}); await db.end();
  fs.writeFileSync(new URL('../../docs/reports/user-media-copyright-2026-09-10/database-proof.json', import.meta.url), JSON.stringify({ observedAt: new Date().toISOString(), scope: 'isolated current schema; synthetic rows rolled back; Storage metadata only, no CDN network', checks }, null, 2) + '\n');
}
