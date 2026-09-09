import assert from 'node:assert/strict';import fs from 'node:fs';import pg from 'pg';import {execFileSync} from 'node:child_process';
const host=execFileSync('docker',['inspect','rora-legal-rehearsal-20260907','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const config={host,user:'postgres',password:'synthetic-local-rehearsal',database:'legal_full_schema'};
const a=new pg.Client(config),b=new pg.Client(config);const checks=[];let request,original;
try{await Promise.all([a.connect(),b.connect()]);
 await a.query("INSERT INTO rora(id,username,email,name,password,birth_date) VALUES(88991,'race-fixture','race@example.test','Synthetic race','synthetic','2000-01-01')");
 request=(await a.query("SELECT * FROM request_account_deletion_v2(88991,NULL,'synthetic',NULL)")).rows[0];
 await a.query("UPDATE account_deletion_requests SET purge_after=now()-interval '1 minute' WHERE id=$1",[request.id]);
 const race=await Promise.all([a.query('SELECT * FROM claim_account_purge_v2($1)',[request.id]),b.query('SELECT * FROM claim_account_purge_v2($1)',[request.id])]);
 assert.equal(race.reduce((n,r)=>n+r.rowCount,0),1);const old=race.find(r=>r.rowCount).rows[0];checks.push('two workers claim one due account exactly once');
 await assert.rejects(b.query('SELECT cancel_account_deletion_v2(88991)'),/recovery_window_closed/);
 await a.query("SELECT record_account_cleanup_step_v2($1,$2,'media','synthetic_failure')",[request.id,old.claim_token]);
 await a.query("UPDATE account_deletion_requests SET lease_until=now()-interval '1 second' WHERE id=$1",[request.id]);
 const fresh=(await b.query('SELECT * FROM claim_account_purge_v2($1)',[request.id])).rows[0];assert.notEqual(fresh.claim_token,old.claim_token);assert.ok(fresh.attempts>old.attempts);
 await assert.rejects(a.query("SELECT record_account_cleanup_step_v2($1,$2,'media',NULL)",[request.id,old.claim_token]),/purge_claim_lost/);
 await b.query("SELECT record_account_cleanup_step_v2($1,$2,'media',NULL)",[request.id,fresh.claim_token]);
 const step=(await a.query("SELECT * FROM account_cleanup_steps WHERE request_id=$1 AND step='media'",[request.id])).rows[0];assert.equal(step.status,'succeeded');assert.ok(step.attempts>=2);checks.push('expired lease retries with new token; stale workers and recovery cannot race cleanup');
 await assert.rejects(a.query('SELECT finish_account_purge_v2($1,$2)',[request.id,fresh.claim_token]),/cleanup_incomplete/);checks.push('incomplete work cannot mark the account erased');
 original={authority:(await a.query('SELECT * FROM audience_processing_authority')).rows[0],ledger:(await a.query('SELECT * FROM audience_release_ledger')).rows,snapshots:(await a.query('SELECT * FROM audience_protected_snapshots')).rows};
 await a.query("DELETE FROM audience_protected_snapshots;DELETE FROM audience_release_ledger;UPDATE audience_processing_authority SET enabled=true,purpose_reference='synthetic:race',approved_by='synthetic:operator',privacy_document_id=(SELECT privacy_id FROM legal_current_documents),valid_until=now()+interval '1 hour',retention_days=30");
 const day=new Date().toISOString().slice(0,10);const responses=await Promise.all([a.query('SELECT release_audience_snapshot_v1($1) result',[day]),b.query('SELECT release_audience_snapshot_v1($1) result',[day])]);
 assert.deepEqual(responses[0].rows[0].result,responses[1].rows[0].result);assert.equal((await a.query('SELECT count(*)::int n FROM audience_release_ledger')).rows[0].n,1);checks.push('simultaneous first audience release returns the same frozen payload and spends budget once');
}finally{
 if(original){await a.query('DELETE FROM audience_protected_snapshots;DELETE FROM audience_release_ledger');for(const row of original.ledger)await a.query('INSERT INTO audience_release_ledger SELECT (jsonb_populate_record(NULL::audience_release_ledger,$1::jsonb)).*',[row]);for(const row of original.snapshots)await a.query('INSERT INTO audience_protected_snapshots SELECT (jsonb_populate_record(NULL::audience_protected_snapshots,$1::jsonb)).*',[row]);await a.query('DELETE FROM audience_processing_authority');await a.query('INSERT INTO audience_processing_authority SELECT (jsonb_populate_record(NULL::audience_processing_authority,$1::jsonb)).*',[original.authority]);}
 if(request){await a.query('DELETE FROM account_cleanup_steps WHERE request_id=$1',[request.id]);await a.query('DELETE FROM account_lifecycle_notices WHERE request_id=$1',[request.id]);await a.query('DELETE FROM account_deletion_requests WHERE id=$1',[request.id]);}
 await a.query('DELETE FROM rora WHERE id=88991');await Promise.all([a.end(),b.end()]);fs.writeFileSync(new URL('../../docs/reports/legal-release-execution-2026-09-07/concurrency-proof.json',import.meta.url),JSON.stringify({environment:'isolated full schema, two real PostgreSQL connections; synthetic fixtures removed',checks},null,2)+'\n');
}
process.stdout.write(`${checks.length} concurrency and retry checks passed\n`);
