// Two coordinated actors, one isolated schema, synthetic metadata only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import pg from 'pg';
const host = execFileSync('docker',['inspect','rora-legal-rehearsal-20260907','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const config = { host, user:'postgres', password:'synthetic-local-rehearsal', database:'legal_full_schema', statement_timeout:5000 };
const writer = new pg.Client(config), worker = new pg.Client(config);
const report = { observedAt:new Date().toISOString(), scope:'Actual PostgreSQL fence and triggers; two actors; synthetic rows; no Storage/CDN network', checks:[] };
const id = crypto.randomUUID(), key = 'fence-proof/'+id;
const url = '/media/owned/'+id;
let pending;
async function check(name, action) { await action(); report.checks.push(name);process.stdout.write('PASS '+name+'\n'); }
try {
  await writer.connect();await worker.connect();
  await writer.query("UPDATE media_object_cleanup SET next_attempt_at=now()+interval '1 hour' WHERE completed_at IS NULL");
  await writer.query("SET max_parallel_workers_per_gather=0;SET max_parallel_maintenance_workers=0");
  await writer.query("INSERT INTO rora(id,username,name,email,password,birth_date) VALUES(99701,'fenceproof','Fixture','fenceproof@example.test','hash','2000-01-01') ON CONFLICT(id) DO NOTHING; INSERT INTO user_profiles(user_id) VALUES(99701) ON CONFLICT(user_id) DO NOTHING;");
  await writer.query("INSERT INTO owned_media_objects(id,bucket,object_key,owner_user_id) VALUES($1,'rora-media',$2,99701)",[id,key]);
  await writer.query("INSERT INTO rora_posts(id,user_id,post_type,visibility,media) VALUES(99701,99701,'post','public',$1)",[JSON.stringify([{url}])]);
  await writer.query('DELETE FROM rora_posts WHERE id=99701');
  await check('post deletion durably captures its exact original pointer',async()=>{
    const task=(await writer.query('SELECT * FROM media_object_cleanup WHERE object_id=$1',[id])).rows[0];
    assert.equal(task.object_key,key);assert.equal(task.completed_at,null);
  });
  await check('writer commits a valid reference before cleanup obtains the fence; object is retained',async()=>{
    await writer.query('BEGIN');await writer.query('UPDATE user_profiles SET profile_picture=$1 WHERE user_id=99701',[url]);
    const pid=(await worker.query('SELECT pg_backend_pid() pid')).rows[0].pid;
    pending=worker.query('SELECT * FROM claim_media_object_cleanup_v1()');
    // Attach a rejection handler immediately while the other actor coordinates.
    pending.catch(()=>{});
    let blocked=false;
    for(let i=0;i<30;i++) {
      blocked=(await writer.query('SELECT cardinality(pg_blocking_pids($1))>0 blocked',[pid])).rows[0].blocked;
      if(blocked)break;await new Promise(resolve=>setTimeout(resolve,20));
    }
    assert.equal(blocked,true,'cleanup must wait for the writer fence');
    await writer.query('COMMIT');assert.equal((await pending).rowCount,0);pending=null;
    assert.equal((await writer.query('SELECT disposition FROM media_object_cleanup WHERE object_id=$1',[id])).rows[0].disposition,'retained_current_reference');
    assert.equal((await writer.query('SELECT deleted_at FROM owned_media_objects WHERE id=$1',[id])).rows[0].deleted_at,null);
  });
  await writer.query('UPDATE user_profiles SET profile_picture=NULL WHERE user_id=99701');
  const claim=(await worker.query('SELECT * FROM claim_media_object_cleanup_v1()')).rows[0];assert.equal(claim.object_id,id);
  await check('committed cleanup fence rejects reattachment through post and profile writers',async()=>{
    await assert.rejects(writer.query('UPDATE user_profiles SET profile_picture=$1 WHERE user_id=99701',[url]),/media_is_being_removed/);
    await assert.rejects(writer.query("INSERT INTO rora_posts(id,user_id,post_type,visibility,media) VALUES(99702,99701,'post','public',$1)",[JSON.stringify([{url}])]),/media_is_being_removed/);
    await assert.rejects(writer.query('UPDATE owned_media_objects SET deleted_at=NULL WHERE id=$1',[id]),/media_is_being_removed/);
    assert.equal((await writer.query('SELECT * FROM authorize_owned_media($1,99701)',[id])).rowCount,0);
  });
  await check('stale cleanup claim cannot checkpoint or complete, while its pointer remains retryable',async()=>{
    await writer.query("UPDATE media_object_cleanup SET claimed_until=clock_timestamp()-interval '1 second' WHERE object_id=$1",[id]);
    const retry=(await worker.query('SELECT * FROM claim_media_object_cleanup_v1()')).rows[0];assert.notEqual(retry.claim_token,claim.claim_token);
    await assert.rejects(writer.query('SELECT finish_media_object_cleanup_v1($1,$2,NULL)',[id,claim.claim_token]),/media_claim_expired/);
    await assert.rejects(writer.query('SELECT finish_media_object_cleanup_v1($1,$2,NULL)',[id,retry.claim_token]),/media_purge_pending/);
    assert.equal((await writer.query('SELECT completed_at FROM media_object_cleanup WHERE object_id=$1',[id])).rows[0].completed_at,null);
    await worker.query("SELECT finish_media_object_cleanup_v1($1,$2,'media_purge_pending')",[id,retry.claim_token]);
  });
  await check('Storage metadata must disappear before physical-removal acknowledgment',async()=>{
    await writer.query("INSERT INTO storage.objects(bucket_id,name) VALUES('rora-media',$1)",[key]);
    await assert.rejects(writer.query("SELECT finish_media_storage_removal_v1('rora-media',$1)",[key]),/media_storage_bytes_remain/);
    await writer.query("BEGIN;SET LOCAL storage.allow_delete_query='true'");
    await writer.query("DELETE FROM storage.objects WHERE bucket_id='rora-media' AND name=$1",[key]);await writer.query('COMMIT');
    await writer.query("SELECT finish_media_storage_removal_v1('rora-media',$1)",[key]);
  });
  await check('all eleven supported reference tables have the shared write fence',async()=>{
    const rows=(await writer.query("SELECT tgrelid::regclass::text name FROM pg_trigger WHERE tgname='media_reference_fence' ORDER BY 1")).rows;
    assert.deepEqual(rows.map(r=>r.name).sort(),['rora_posts','user_profiles','verse_sub_accounts','main_messages','dm_messages','verse_chat_messages','verse_boards','verses','verse_resources','channel_hub_attachment_stages','channel_hub_message_attachments'].sort());
  });
  report.complete=true;
} catch(error) { report.error={code:error.code,message:error.message};throw error; }
finally {
  await writer.query('ROLLBACK').catch(()=>{});await pending?.catch(()=>{});
  await worker.end();await writer.end();
  fs.writeFileSync(new URL('../../docs/reports/legal-release-execution-2026-09-07/public-cache-object-fence-proof.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
}
