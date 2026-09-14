import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
// RORA_PROOF_PG_* point the proof at the current isolated schema database (tests/helpers/currentSchemaProofDatabase.mjs);
// without them it uses the September 7 rehearsal container it was written against.
const host=process.env.RORA_PROOF_PG_HOST||execFileSync('docker',['inspect','rora-legal-rehearsal-20260907','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const proofDb={user:process.env.RORA_PROOF_PG_USER||'postgres',password:process.env.RORA_PROOF_PG_PASSWORD||'synthetic-local-rehearsal',database:process.env.RORA_PROOF_PG_DATABASE||'legal_full_schema'};
const evidenceUrl=(name)=>process.env.RORA_PROOF_EVIDENCE_DIR?new URL(`file://${process.env.RORA_PROOF_EVIDENCE_DIR.replace(/\/$/,'')}/${name}`):new URL('../../docs/reports/legal-release-execution-2026-09-07/'+name,import.meta.url);
const db=new pg.Client({host,...proofDb});
const actor=randomUUID(),task=randomUUID(),checks=[];
const test=async(name,fn)=>{await fn();checks.push({name,state:'passed'});};
const reject=async(sql,args,re)=>{await db.query('SAVEPOINT rejected');await assert.rejects(db.query(sql,args),re);await db.query('ROLLBACK TO SAVEPOINT rejected');};
try{
 await db.connect();await db.query('BEGIN');
 await db.query("INSERT INTO privileged_accounts(id,username,password_hash,totp_secret,tier) VALUES($1,'essential-retention-fixture','synthetic','synthetic','root')",[actor]);
 await db.query("INSERT INTO legal_admin_tasks(id,case_reference,actor_account_id,purpose,identity_review_reference,expires_at) VALUES($1,'synthetic:retention',$2,'retention_review','synthetic:root',now()+interval '1 hour')",[task,actor]);
 const audit=async(days=0)=>(await db.query("INSERT INTO privilege_audit_log(actor_kind,action_type,payload,created_at) VALUES('system','synthetic_retention','{}',clock_timestamp()-make_interval(days=>$1)) RETURNING id,created_at",[days])).rows[0];
 const control=async(id)=>(await db.query("SELECT * FROM admin_record_controls WHERE record_kind='audit' AND record_key=$1",[id])).rows[0];
 await test('approved scopes only; historical unassessed rows are not mass assigned',async()=>{
  const rules=(await db.query('SELECT purpose,enabled,retention_days,review_days FROM admin_retention_rules ORDER BY purpose')).rows;
  assert.deepEqual(rules.filter(r=>r.enabled).map(r=>r.purpose),['rights_compliance','security_accountability']);
  assert.equal((await db.query('SELECT enabled FROM audience_processing_authority')).rows.some(r=>r.enabled),false);
 });
 const row=await audit();
 await test('recording origin controls 30-day expiry and 14-day review despite later review/view',async()=>{
  let c=await control(row.id);assert.equal(+c.expires_at-+row.created_at,30*86400000);assert.equal(+c.review_due_at-+row.created_at,14*86400000);
  await db.query("UPDATE admin_record_controls SET reviewed_at=clock_timestamp(),expires_at=clock_timestamp()+interval '90 days',review_due_at=clock_timestamp()+interval '60 days' WHERE record_kind='audit' AND record_key=$1",[row.id]);
  const after=await control(row.id);assert.equal(+after.expires_at,+c.expires_at);assert.equal(+after.review_due_at,+c.review_due_at);
  await reject("UPDATE admin_record_controls SET purpose='legal_claim' WHERE record_key=$1",[row.id],/new_reason_reference/);
 });
 await test('expired audit removed, changed record retained for assessment and retry is harmless',async()=>{
  const expired=await audit(31),changed=await audit(31);
  await db.query("UPDATE privilege_audit_log SET payload='{\"changed\":true}' WHERE id=$1",[changed.id]);
  const result=(await db.query('SELECT prune_reviewed_admin_records_v1(100) r')).rows[0].r;
  assert.ok(result.removed>=1);assert.ok(result.changedRequireReview>=1);assert.equal((await db.query('SELECT 1 FROM privilege_audit_log WHERE id=$1',[expired.id])).rowCount,0);
  assert.equal((await db.query('SELECT 1 FROM privilege_audit_log WHERE id=$1',[changed.id])).rowCount,1);
  await db.query('SELECT prune_reviewed_admin_records_v1(100)');
 });
 const invoke=async(id,action,revision,data={})=>(await db.query('SELECT manage_closed_rights_record_v1($1,$2,$3,$4,$5,$6) r',[task,actor,id,action,revision,data])).rows[0].r;
 const closure=(days=0)=>({received_at:new Date(Date.now()-(days+1)*86400000).toISOString(),closed_at:new Date(Date.now()-days*86400000).toISOString(),outcome:'fulfilled',basis_reference:'synthetic:legal-review',response_reference:'synthetic:reply',minimized_reference:'synthetic:correspondence-minimized',preservation_review_reference:'synthetic:no-specific-preservation-duty'});
 await test('rights clock is closure plus 90/30; no payload or contact fields; duplicate close denied',async()=>{
  const id=randomUUID(),c=closure();const r=await invoke(id,'close',null,c);
  assert.equal(Date.parse(r.expires_at)-Date.parse(r.closed_at),90*86400000);assert.equal(Date.parse(r.review_due_at)-Date.parse(r.closed_at),30*86400000);
  assert.equal(r.email,undefined);assert.equal(r.body,undefined);
  await reject('SELECT manage_closed_rights_record_v1($1,$2,$3,\'close\',NULL,$4)',[task,actor,id,c],/already_recorded/);
  const reviewed=await invoke(id,'review',r.revision,{reason_reference:'synthetic:review'});assert.equal(reviewed.expires_at,r.expires_at);
  await reject('SELECT manage_closed_rights_record_v1($1,$2,$3,\'review\',$4,$5)',[task,actor,id,r.revision,{reason_reference:'synthetic:stale'}],/changed/);
  await invoke(id,'remove',reviewed.revision,{reason_reference:'synthetic:early-no-longer-necessary'});
 });
 await test('scoped mandatory hold is atomic on closure, prevents expiry, and release permits retry cleanup',async()=>{
  const id=randomUUID();const r=await invoke(id,'close',null,{...closure(91),hold_reference:'synthetic:mandatory-CCPA-if-applicable',hold_review_at:new Date(Date.now()+86400000).toISOString(),hold_until:new Date(Date.now()+730*86400000).toISOString()});
  await db.query('SELECT prune_closed_rights_records_v1(100)');assert.equal((await db.query('SELECT 1 FROM legal_closed_rights_records WHERE case_id=$1',[id])).rowCount,1);
  await reject('SELECT manage_closed_rights_record_v1($1,$2,$3,\'remove\',$4,$5)',[task,actor,id,r.revision,{reason_reference:'synthetic:remove'}],/active_hold/);
  const released=await invoke(id,'release_hold',r.revision,{reason_reference:'synthetic:hold-ended-after-review'});assert.equal(released.expires_at,r.expires_at);
  const n=(await db.query('SELECT prune_closed_rights_records_v1(100) r')).rows[0].r;assert.ok(n.removed>=1);
  assert.equal((await db.query('SELECT prune_closed_rights_records_v1(100) r')).rows[0].r.removed,0);
 });
 await test('reopening requires a new reason and explicit reclosure; ordinary review never resets the clock',async()=>{
  const id=randomUUID(),r=await invoke(id,'close',null,closure());
  await reject('SELECT manage_closed_rights_record_v1($1,$2,$3,\'reopen\',$4,\'{}\')',[task,actor,id,r.revision],/reason_required/);
  const open=await invoke(id,'reopen',r.revision,{reason_reference:'synthetic:new-material'});assert.equal(open.closed_at,r.closed_at);assert.equal(open.expires_at,r.expires_at);
  const done=await invoke(id,'reclose',open.revision,{reason_reference:'synthetic:reclosure',response_reference:'synthetic:reply2',minimized_reference:'synthetic:minimized-again',outcome:'corrected'});assert.equal(done.reopened_at,null);assert.equal(Date.parse(done.expires_at)-Date.parse(done.closed_at),90*86400000);
 });
 await test('anonymous access and unassigned actor denied; transaction failure leaves record intact',async()=>{
  const id=randomUUID(),r=await invoke(id,'close',null,closure());
  await reject('SELECT manage_closed_rights_record_v1($1,$2,$3,\'review\',$4,\'{}\')',[task,randomUUID(),id,r.revision],/not_authorized/);
  await db.query('SET LOCAL ROLE anon');await reject('SELECT * FROM legal_closed_rights_records',[],/permission denied/);await reject('SELECT prune_closed_rights_records_v1(100)',[],/permission denied/);await db.query('RESET ROLE');
  await reject('SELECT manage_closed_rights_record_v1($1,$2,$3,\'review\',$4,$5)',[task,actor,id,r.revision,{reason_reference:'synthetic:bad',outcome:'invalid'}],/check constraint/);
  assert.equal((await db.query('SELECT revision FROM legal_closed_rights_records WHERE case_id=$1',[id])).rows[0].revision,r.revision);
 });
 await db.query('ROLLBACK');
}finally{await db.end();fs.writeFileSync(evidenceUrl('essential-retention-proof.json'),JSON.stringify({environment:'isolated full captured schema; synthetic transaction rolled back',checks},null,2)+'\n');}
process.stdout.write(JSON.stringify({passed:checks.length})+'\n');
