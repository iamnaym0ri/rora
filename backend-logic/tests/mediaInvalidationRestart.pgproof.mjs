import assert from 'node:assert/strict';import fs from 'node:fs';import {execFileSync} from 'node:child_process';import pg from 'pg';
const host=execFileSync('docker',['inspect','rora-legal-rehearsal-20260907','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const db=new pg.Client({host,user:'postgres',password:'synthetic-local-rehearsal',database:'legal_full_schema'});await db.connect();
const report={observedAt:new Date().toISOString(),scope:'real separate Node processes and PostgreSQL; synthetic purge transport; isolated test clock advanced',processes:[],checks:[]};
const run=mode=>{const out=execFileSync(process.execPath,[new URL('./helpers/mediaInvalidationRestartWorker.mjs',import.meta.url).pathname,mode],{encoding:'utf8',env:{PATH:process.env.PATH,HOME:process.env.HOME},cwd:'/tmp',timeout:15000});const result=JSON.parse(out.trim());report.processes.push(result);return result;};
try{
 await db.query("UPDATE media_cache_invalidation SET processed_generation=generation,claim_generation=NULL,claim_token=NULL,claimed_until=NULL,first_pass_at=NULL,next_attempt_at=now(); SELECT enqueue_media_invalidation_v1()");
 assert.equal(run('fail').state,'retry_required');await db.query("UPDATE media_cache_invalidation SET next_attempt_at=now()-interval '1 second'");
 assert.equal(run('success').state,'draining');assert.equal(run('success').state,'idle');
 // A cached response can finish after the first purge: the durable drain does
 // not declare the generation processed and the restarted worker purges again.
 const before=(await db.query('SELECT * FROM media_cache_invalidation')).rows[0];assert.ok(BigInt(before.processed_generation)<BigInt(before.claim_generation));
 await db.query("UPDATE media_cache_invalidation SET first_pass_at=now()-interval '61 seconds',next_attempt_at=now()-interval '1 second'");
 assert.equal(run('success').state,'purge_requests_accepted');const after=(await db.query('SELECT * FROM media_cache_invalidation')).rows[0];assert.equal(after.processed_generation,before.claim_generation);
 report.checks=['failed first attempt persisted across process exit','new process retries without a moderation transition','drain does not complete early','second purge by another process completes only its leased generation'];
}finally{await db.end();fs.writeFileSync(new URL(process.env.RORA_MEDIA_PROOF_OUTPUT || '../../docs/reports/legal-release-execution-2026-09-07/combined-media-restart-proof.json',import.meta.url),JSON.stringify(report,null,2)+'\n');}
