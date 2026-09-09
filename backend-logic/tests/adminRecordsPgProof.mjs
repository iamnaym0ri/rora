// Full schema, disposable synthetic records only. No .env or external database.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import pg from 'pg';
const host=execFileSync('docker',['inspect','rora-legal-rehearsal-20260907','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const db=new pg.Client({host,user:'postgres',password:'synthetic-local-rehearsal',database:'legal_full_schema'});
const actor='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',task='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',uid=88021;
const checks=[];const check=async(name,fn)=>{await fn();checks.push({name,result:'passed'});process.stdout.write(`PASS ${name}\n`);};
try{await db.connect();await db.query('BEGIN');
 await db.query("INSERT INTO rora(id,username,name,email,password,birth_date) VALUES($1,'privacy-fixture-person','Synthetic Privacy Person','privacy-fixture@example.test','synthetic','2000-01-01')",[uid]);
 await db.query("INSERT INTO privileged_accounts(id,username,password_hash,totp_secret,tier) VALUES($1,'privacy-fixture-operator','synthetic','synthetic','root')",[actor]);
 await db.query("INSERT INTO legal_admin_tasks(id,case_reference,actor_account_id,purpose,subject_user_id,identity_review_reference,expires_at) VALUES($1,'synthetic:privacy-case',$2,'privacy_request',$3,'synthetic:identity',now()+interval '1 hour')",[task,actor,uid]);
 const note=(await db.query("INSERT INTO user_case_notes(user_id,author_account_id,author_username,author_tier,body) VALUES(NULL,$1,'privacy-fixture-operator','root','Unlinked text about PRIVACY-FIXTURE@example.test and another person') RETURNING id",[actor])).rows[0].id;
 const audit=(await db.query("INSERT INTO privilege_audit_log(actor_kind,action_type,payload) VALUES('system','synthetic_test',$1) RETURNING id",[JSON.stringify({nested:{subject:{user_id:uid}},thirdParty:'DO NOT DISCLOSE'})])).rows[0].id;
 const candidates=async()=> (await db.query('SELECT * FROM admin_privacy_candidates_v1($1,$2,$3)',[task,actor,uid])).rows.map(r=>r.admin_privacy_candidates_v1);
 let rows;
 await check('retrieval finds unlinked case text and nested audit user references',async()=>{
  rows=await candidates();assert.ok(rows.some(r=>r.kind==='note'&&r.key===String(note)));assert.ok(rows.some(r=>r.kind==='audit'&&r.key===audit));
 });
 const savepointReject=async(sql,params,pattern)=>{await db.query('SAVEPOINT expected');await assert.rejects(db.query(sql,params),pattern);await db.query('ROLLBACK TO SAVEPOINT expected');};
 await check('wrong operator, expired task and public caller are denied',async()=>{
  await savepointReject('SELECT * FROM admin_privacy_candidates_v1($1,$2,$3)',[task,'cccccccc-cccc-4ccc-cccc-cccccccccccc',uid],/legal_task_not_authorized/);
  await db.query("UPDATE legal_admin_tasks SET expires_at=now()-interval '1 minute',created_at=now()-interval '1 hour' WHERE id=$1",[task]);
  await savepointReject('SELECT * FROM admin_privacy_candidates_v1($1,$2,$3)',[task,actor,uid],/legal_task_not_authorized/);
  await db.query("UPDATE legal_admin_tasks SET expires_at=now()+interval '1 hour' WHERE id=$1",[task]);
  await db.query('SET LOCAL ROLE anon');await savepointReject('SELECT * FROM admin_privacy_candidates_internal_v1($1)',[uid],/permission denied/);await db.query('RESET ROLE');
 });
 const control=()=>({purpose:'rights_compliance',assessment_reference:'synthetic:assessment',review_due_at:new Date(Date.now()+86400000).toISOString(),expires_at:new Date(Date.now()+2*86400000).toISOString()});
 const review='SELECT apply_admin_record_review_v1($1,$2,$3,$4,$5,$6,$7,$8,$9)';
 const args=(hash,action,replacement,extra={})=>[task,actor,uid,'note',String(note),hash,action,replacement,{...control(),...extra}];
 await check('CAS rejects changed text before correction; redaction alone is not erasure clearance',async()=>{
  const original=rows.find(r=>r.kind==='note'&&r.key===String(note));
  await db.query("UPDATE user_case_notes SET body='New privacy-fixture@example.test text' WHERE id=$1",[note]);
  await savepointReject(review,args(original.hash,'redact',{body:'Reviewed text'}),/admin_record_changed/);
  const latest=(await candidates()).find(r=>r.kind==='note'&&r.key===String(note));
  await db.query(review,args(latest.hash,'redact',{body:'Reviewed information with requester details removed.'}));
  assert.deepEqual((await db.query("SELECT erasure_clearances FROM admin_record_controls WHERE record_kind='note' AND record_key=$1",[String(note)])).rows[0].erasure_clearances,{});
 });
 await check('explicit subject clearance is hash-bound and does not clear another person',async()=>{
  const latest=(await candidates()).find(r=>r.kind==='note'&&r.key===String(note));
  await db.query(review,args(latest.hash,'retain',null,{erasure_cleared:true,erasure_review_reference:'synthetic:erasure-review'}));
  const c=(await db.query("SELECT * FROM admin_record_controls WHERE record_kind='note' AND record_key=$1",[String(note)])).rows[0];
  assert.equal(c.erasure_clearances[uid].hash,latest.hash);assert.equal(c.erasure_clearances[uid+1],undefined);
 });
 await check('hold prevents removal and is never silently renewed or treated as deleted',async()=>{
  let latest=(await candidates()).find(r=>r.kind==='note'&&r.key===String(note));
  await db.query(review,args(latest.hash,'hold',null,{hold_reference:'synthetic:necessary-claim',hold_review_at:new Date(Date.now()+86400000).toISOString(),hold_until:new Date(Date.now()+2*86400000).toISOString()}));
  await savepointReject(review,args(latest.hash,'remove',null),/active_hold_requires_review/);
  await db.query("UPDATE admin_record_controls SET reviewed_at=now()-interval '10 days',review_due_at=now()-interval '5 days',expires_at=now()-interval '1 day',hold_review_at=now()-interval '2 days',hold_until=now()-interval '1 day' WHERE record_key=$1",[String(note)]);
  const result=(await db.query('SELECT prune_reviewed_admin_records_v1() report')).rows[0].report;assert.ok(result.holdsRequireReview>=1);assert.ok((await db.query('SELECT 1 FROM user_case_notes WHERE id=$1',[note])).rowCount);
  latest=(await candidates()).find(r=>r.kind==='note'&&r.key===String(note));await db.query(review,args(latest.hash,'release_hold',null));
  await db.query(review,args(latest.hash,'remove',null));assert.equal((await db.query('SELECT 1 FROM user_case_notes WHERE id=$1',[note])).rowCount,0);
  const c=(await db.query("SELECT * FROM admin_record_controls WHERE record_kind='note' AND record_key=$1",[String(note)])).rows[0];assert.deepEqual(c.subject_ids,[]);assert.deepEqual(c.erasure_clearances,{});
 });
 await check('review audit contains actions and references, never copies removed note content',async()=>{
  const records=(await db.query("SELECT payload,step_up_verified FROM privilege_audit_log WHERE action_type='admin_record_review' AND target_id=$1",[task])).rows;
  assert.ok(records.length>=4);assert.ok(!JSON.stringify(records).includes('privacy-fixture@example.test'));assert.ok(records.every(r=>!r.step_up_verified));
 });

 await check('case notes require an approved purpose, assigned task and atomic retention/audit',async()=>{
  const safety=(await db.query("SELECT create_legal_admin_task_v1($1,'safety_case',$2,NULL,'synthetic:safety','synthetic:review',now()+interval '1 hour') id",[actor,uid])).rows[0].id;
  const call="SELECT case_note_task_v1($1,$2,$3,$4,$5,$6,$7) result";
  const args=[safety,actor,uid,'create',null,'Synthetic necessary case detail',false];
  await savepointReject(call,args,/case_notes_not_approved/);
  await db.query("UPDATE admin_retention_rules SET enabled=true,retention_days=30,review_days=7,approval_reference='synthetic:rule',approved_by='synthetic:owner' WHERE purpose='safety_case'");
  const created=(await db.query(call,args)).rows[0].result.note;
  const original=(await db.query("SELECT * FROM admin_record_controls WHERE record_kind='note' AND record_key=$1",[String(created.id)])).rows[0];
  await db.query(call,[safety,actor,uid,'pin',created.id,null,true]);
  const pinned=(await db.query("SELECT * FROM admin_record_controls WHERE record_kind='note' AND record_key=$1",[String(created.id)])).rows[0];
  assert.equal(+pinned.expires_at,+original.expires_at);assert.notEqual(pinned.content_hash,original.content_hash);
  await savepointReject(call,[task,actor,uid,'list',null,null,false],/case_task_not_authorized/);
  const listed=(await db.query(call,[safety,actor,uid,'list',null,null,false])).rows[0].result.notes;
  assert.ok(listed.some(n=>n.id===created.id));
  assert.ok((await db.query("SELECT 1 FROM privilege_audit_log WHERE action_type='case_note_pin' AND target_id=$1",[safety])).rowCount);
  await db.query(call,[safety,actor,uid,'remove',created.id,null,false]);
  assert.equal((await db.query('SELECT 1 FROM user_case_notes WHERE id=$1',[created.id])).rowCount,0);
 });
 await check('global retention inventory pages without payloads and new audit events take the approved rule',async()=>{
  const retention=(await db.query("SELECT create_legal_admin_task_v1($1,'retention_review',NULL,NULL,'synthetic:retention','synthetic:operator-review',now()+interval '1 hour') id",[actor])).rows[0].id;
  const first=(await db.query("SELECT * FROM admin_retention_inventory_v1($1,$2,'',1)",[retention,actor])).rows[0].admin_retention_inventory_v1;
  assert.equal(first.record,undefined);assert.equal(first.body,undefined);
  const next=(await db.query("SELECT * FROM admin_retention_inventory_v1($1,$2,$3,1)",[retention,actor,first.cursor])).rows[0].admin_retention_inventory_v1;assert.ok(next.cursor>first.cursor);
  await db.query("UPDATE admin_retention_rules SET enabled=true,retention_days=30,review_days=7,approval_reference='synthetic:audit-rule',approved_by='synthetic:owner' WHERE purpose='security_accountability'");
  const row=(await db.query("INSERT INTO privilege_audit_log(actor_kind,action_type,payload) VALUES('system','synthetic_retention','{}') RETURNING id")).rows[0];
  const c=(await db.query("SELECT * FROM admin_record_controls WHERE record_kind='audit' AND record_key=$1",[row.id])).rows[0];assert.equal(c.purpose,'security_accountability');assert.equal(c.state,'restricted');
 });
 await check('account erasure refuses identifiable audit text until a specific clearance or recorded exception exists',async()=>{
  const request=(await db.query("SELECT * FROM request_account_deletion_v2($1,NULL,'synthetic:delete',NULL)",[uid])).rows[0];
  await db.query("UPDATE account_deletion_requests SET purge_after=now()-interval '1 minute' WHERE id=$1",[request.id]);
  const claim=(await db.query('SELECT * FROM claim_account_purge_v2($1)',[request.id])).rows[0];
  await db.query("INSERT INTO account_copy_reviews(request_id,inventory_complete,copy_actions_complete,evidence_reference,next_review_at) VALUES($1,true,true,'synthetic:copies',now()+interval '1 hour')",[request.id]);
  await savepointReject('SELECT assert_admin_erasure_ready_v1($1,$2)',[request.id,claim.claim_token],/admin_records_review_required/);
  const all=await candidates();
  for(const c of all) await db.query(review,[task,actor,uid,c.kind,c.key,c.hash,'retain',null,{...control(),erasure_cleared:true,erasure_review_reference:'synthetic:per-subject-review'}]);
  await db.query('SELECT assert_admin_erasure_ready_v1($1,$2)',[request.id,claim.claim_token]);
  await db.query("UPDATE privilege_audit_log SET payload=jsonb_build_object('user_id',$2::bigint,'detail','new information') WHERE id=$1",[audit,uid]);
  await savepointReject('SELECT assert_admin_erasure_ready_v1($1,$2)',[request.id,claim.claim_token],/admin_records_review_required/);
 });
 await db.query('ROLLBACK');
}finally{await db.end();fs.writeFileSync(new URL('../../docs/reports/legal-release-execution-2026-09-07/admin-records-proof.json',import.meta.url),JSON.stringify({environment:'isolated full schema, synthetic transaction rolled back',checks},null,2)+'\n');}
