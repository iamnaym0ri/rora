// Only the network-isolated full-schema fixture. Zero-noise replacement is
// transaction-local to prove population math; real noise is tested separately.
import assert from 'node:assert/strict';import fs from 'node:fs';import pg from 'pg';import {execFileSync} from 'node:child_process';
const host=execFileSync('docker',['inspect','rora-legal-rehearsal-20260907','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const db=new pg.Client({host,user:'postgres',password:'synthetic-local-rehearsal',database:'legal_full_schema'});const checks=[];
const pass=async(name,fn)=>{await fn();checks.push(name);process.stdout.write(`PASS ${name}\n`);};
try{await db.connect();await db.query('BEGIN');
 await pass('real geometric sampler is integer-valued, nonconstant and uses both tails',async()=>{
  const draws=(await db.query('SELECT audience_geometric_v1(0.25) n FROM generate_series(1,1000)')).rows.map(r=>Number(r.n));
  assert.ok(draws.every(Number.isInteger));assert.ok(draws.some(n=>n>0));assert.ok(draws.some(n=>n<0));assert.ok(new Set(draws).size>10);
 });
 await db.query("CREATE OR REPLACE FUNCTION public.audience_geometric_v1(p_epsilon double precision) RETURNS bigint LANGUAGE sql VOLATILE AS 'SELECT 0::bigint'");
 await db.query("DELETE FROM audience_protected_snapshots; DELETE FROM audience_release_ledger; UPDATE rora SET eligibility_review_required=true;");
 await db.query("UPDATE audience_processing_authority SET enabled=true,purpose_reference='synthetic:population',approved_by='synthetic:owner',privacy_document_id=(SELECT privacy_id FROM legal_current_documents),valid_until=now()+interval '1 hour',retention_days=30");
 await db.query("INSERT INTO rora(id,username,email,name,password,birth_date,created_at) SELECT 880000+i,'audience-synthetic-'||i,'audience-'||i||'@example.test','Synthetic Person','synthetic','2000-01-01',now()-interval '40 days' FROM generate_series(1,320) i");
 const day=(await db.query("SELECT (clock_timestamp() AT TIME ZONE 'UTC')::date::text AS day")).rows[0].day;
 await db.query("UPDATE rora SET birth_date=$1::date-interval '16 years' WHERE id=880001",[day]);
 await db.query("ALTER TABLE rora DISABLE TRIGGER registration_birthday_required; UPDATE rora SET birth_date=NULL WHERE id=880002; ALTER TABLE rora ENABLE TRIGGER registration_birthday_required");
 await db.query("SELECT request_account_deletion_v2(880003,NULL,'synthetic',NULL); UPDATE rora SET eligibility_review_required=true WHERE id=880004; UPDATE rora SET created_at=now()+interval '1 day' WHERE id=880005;");
 await db.query("INSERT INTO moderation_subject_state(subject_type,subject_id,origin_architecture,visibility_state,decision_state) VALUES('user_profile','880006','main','removed','actioned')");
 await db.query("UPDATE rora SET created_at=now()-interval '1 minute' WHERE id=880310");
 await db.query(`INSERT INTO session(sid,sess,expire) VALUES
 ('audience-synthetic-310',jsonb_build_object('user',jsonb_build_object('id',880310),'lastActivity',(extract(epoch FROM clock_timestamp())*1000)::bigint,'cookie','SECRET'),now()+interval '1 day'),
 ('audience-synthetic-311',jsonb_build_object('user',jsonb_build_object('id',880311),'lastActivity',(extract(epoch FROM clock_timestamp())*1000)::bigint),now()+interval '1 day'),
 ('audience-synthetic-312',jsonb_build_object('user',jsonb_build_object('id',880312),'lastActivity',(extract(epoch FROM clock_timestamp()-interval '1 day')*1000)::bigint),now()+interval '1 day'),
 ('audience-synthetic-313',jsonb_build_object('user',jsonb_build_object('id',880313),'lastActivity',(extract(epoch FROM clock_timestamp())*1000)::bigint),now()-interval '1 day')`);
 let first;
 await pass('eligible surviving population, exact 16 boundary, null birthday, closure, restriction and dates',async()=>{
  first=(await db.query('SELECT release_audience_snapshot_v1($1) result',[day])).rows[0].result;
  assert.equal(first.total_users,315);assert.equal(first.day,day);assert.equal(first.new_users,1);assert.equal(first.age_bands['16_17'],1);assert.equal(first.age_bands['25_34'],314);
 });
 await pass('observed activity excludes expired sessions and counts each person once without false coverage',async()=>{
  assert.equal(first.active_users,2);assert.equal(first.returning_users,1);assert.equal(first.inactive_users,312);assert.equal(first.age_coverage,null);assert.equal(first.average_age,null);
 });
 await pass('same month is immutable across account changes; unmeasured history is unavailable',async()=>{
  await db.query('UPDATE rora SET eligibility_review_required=true WHERE id BETWEEN 880001 AND 880320');
  assert.deepEqual((await db.query('SELECT release_audience_snapshot_v1($1) result',[day])).rows[0].result,first);
  const historical=(await db.query("SELECT release_audience_snapshot_v1(($1::date-interval '1 month')::date) result",[day])).rows[0].result;assert.equal(historical.reason,'monthly_snapshot_not_measured');
 });
 await pass('expired output cannot be recomputed or reset the lifetime disclosure budget',async()=>{
  await db.query("UPDATE audience_protected_snapshots SET expires_at=now()-interval '1 second';SELECT prune_audience_snapshots_v1()");
  const after=(await db.query('SELECT release_audience_snapshot_v1($1) result',[day])).rows[0].result;assert.equal(after.reason,'expired_release');assert.equal((await db.query('SELECT count(*)::int n FROM audience_release_ledger')).rows[0].n,1);
  // Test the hard lifetime cap using only this synthetic transaction.
  await db.query("DELETE FROM audience_release_ledger");
  await db.query("INSERT INTO audience_release_ledger(month,epsilon,purpose_reference,privacy_document_id) SELECT (date_trunc('month',$1::date)-make_interval(months=>i))::date,.25,'synthetic:budget',(SELECT privacy_id FROM legal_current_documents) FROM generate_series(1,12) i",[day]);
  await db.query('SAVEPOINT exhausted');await assert.rejects(db.query('SELECT release_audience_snapshot_v1($1)',[day]),/audience_privacy_budget_exhausted/);await db.query('ROLLBACK TO SAVEPOINT exhausted');
 });
 await db.query('ROLLBACK');
}finally{await db.end();fs.writeFileSync(new URL('../../docs/reports/legal-release-execution-2026-09-07/audience-population-proof.json',import.meta.url),JSON.stringify({environment:'isolated full schema; all sampler replacements and synthetic rows rolled back',checks},null,2)+'\n');}
