// Real migration 31 + rollback on disposable PG17; runtime identity service_role.
// Existing stage/cache tables are minimal schema doubles; the known-match
// function is the captured live definition. No network/provider or media input.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const sql = name => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), 'utf8');
const migration = sql('PLATFORM_SWEEP_2026-11-03_31_provider_gif_clearances.sql');
const rollback = sql('PLATFORM_SWEEP_2026-11-03_31_provider_gif_clearances.rollback.sql');
const catalog = JSON.parse(readFileSync(new URL('../../docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-provider-gif/catalog.json', import.meta.url)));
const priorMatch = catalog.result.functions.rows.find(x => x.signature === 'known_content_prior_match_v1(text)').definition;
const box = await startDisposablePostgres('provider-gif', { image: 'postgres:17' });
const clients = Array.from({ length: 3 }, () => new pg.Client({ connectionString: box.connectionString }));
const [db, a, b] = clients;
let passed = 0; let failed = 0;
async function step(label, fn) {
  try { await fn(); passed++; process.stdout.write(`PASS ${label}\n`); }
  catch (e) { failed++; process.stdout.write(`FAIL ${label}: ${e.message}\n`); }
}
const one = async (text, args = []) => (await db.query(text, args)).rows[0];
const hex = c => c.repeat(64), matchers = 'v1:arachnid_shield';
const record = (client, s, overrides = {}) => {
  const p = { stage: s.id, owner: 30, provider: 'giphy', id: 'fixture1', source: hex('a'), sha: hex('b'), matchers, ...overrides };
  return client.query('SELECT record_provider_gif_clearance_v1($1,$2,$3,$4,$5,$6,$7) ok', Object.values(p));
};
const eligible = async (s, owner = 30, sha = hex('b'), set = matchers) =>
  (await a.query('SELECT provider_gif_clearance_v1($1,$2,$3,$4) ok', [s.id, owner, sha, set])).rows[0].ok;
async function stage({ owner = 30, status = 'stored', mime = 'image/gif', sha = hex('b'), authority = 'owned', size = 100 } = {}) {
  const id = randomUUID();
  await db.query(`INSERT INTO media_upload_stages(id,owner_user_id,authority,sha256,mime_type,size_bytes,status,expires_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,clock_timestamp()+interval '24 hours')`, [id,owner,authority,sha,mime,size,status]);
  return { id };
}
const rejection = (run, code) => assert.rejects(run, e => e.message.includes(code));
async function waiting(client) {
  const pid = (await client.query('SELECT pg_backend_pid() pid')).rows[0].pid;
  return async () => {
    for (let i=0;i<200;i++) {
      if ((await one('SELECT EXISTS(SELECT 1 FROM pg_locks WHERE pid=$1 AND NOT granted) waiting',[pid])).waiting) return;
      await new Promise(resolve => setTimeout(resolve,10));
    }
    throw Error('expected lock wait was not observed');
  };
}
try {
  for (const client of clients) await client.connect();
  await db.query(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;
    CREATE TABLE rora(id bigint PRIMARY KEY, hidden boolean NOT NULL DEFAULT false);
    INSERT INTO rora(id) VALUES(30),(28),(31);
    CREATE TABLE media_upload_stages(id uuid PRIMARY KEY,owner_user_id bigint NOT NULL,authority text NOT NULL,
      sha256 text NOT NULL,mime_type text NOT NULL,size_bytes bigint NOT NULL,status text NOT NULL,expires_at timestamptz NOT NULL);
    CREATE TABLE known_content_clearances(owner_user_id bigint,sha256 text,matchers text,cleared_at timestamptz,
      PRIMARY KEY(owner_user_id,sha256,matchers));
    CREATE TABLE child_safety_known_content_evidence(content_sha256 text,vendor_test boolean);
    CREATE TABLE known_content_matched_digests(sha256 text,vendor_test boolean);
    CREATE TABLE child_safety_known_content_pending(operation jsonb,vendor_test boolean);
    CREATE FUNCTION media_account_unavailable_v1(bigint) RETURNS boolean LANGUAGE sql AS
      $$ SELECT NOT EXISTS(SELECT 1 FROM rora WHERE id=$1 AND NOT hidden) $$;
  `);
  await db.query(priorMatch);
  await db.query(migration);
  await a.query('SET ROLE service_role');
  await b.query('SET ROLE service_role');
  await db.query('INSERT INTO known_content_clearances VALUES(30,$1,$2,clock_timestamp())',[hex('a'),matchers]);
  const s = await stage();
  await step('D-066 runtime RPC reads false before recording and true after a real L1-bound record',async()=>{
    assert.equal(await eligible(s),false);
    assert.equal((await record(a,s)).rows[0].ok,true);
    assert.equal(await eligible(s),true);
    assert.equal((await one('SELECT count(*)::int n FROM provider_gif_clearances')).n,1);
  });
  await step('same stage retry is idempotent; changed provider identity conflicts',async()=>{
    await record(a,s); await rejection(()=>record(a,s,{id:'different'}),'provider_gif_clearance_conflict');
    assert.equal((await one('SELECT count(*)::int n FROM provider_gif_clearances')).n,1);
  });
  await step('ordinary/unrecorded, wrong owner, wrong digest and changed matcher set have no eligibility',async()=>{
    assert.equal(await eligible(await stage()),false);
    assert.equal(await eligible(s,28),false); assert.equal(await eligible(s,30,hex('c')),false);
    assert.equal(await eligible(s,30,hex('b'),'v1:other'),false);
  });
  await step('recorder rejects absent/wrong-owner stage, mismatched bytes/type/size/authority/state',async()=>{
    for (const candidate of [{id:randomUUID()},await stage({owner:28}),await stage({sha:hex('c')}),
      await stage({mime:'image/png'}),await stage({size:0}),await stage({size:12582913}),
      await stage({authority:'resource'}),await stage({status:'reserved'}),await stage({status:'cleaned'})]) {
      await rejection(()=>record(a,candidate),'provider_gif_stage_unavailable');
    }
  });
  await step('expired stage cannot mint a provider proof',async()=>{
    const expired=await stage();await db.query("UPDATE media_upload_stages SET expires_at=now()-interval '1 second' WHERE id=$1",[expired.id]);
    await rejection(()=>record(a,expired),'provider_gif_stage_unavailable');
  });
  // Separate explicit variants retain the underlying error and do not fabricate a cache result.
  await step('L1 clearance absence, age, future timestamp and ownership are checked',async()=>{
    await rejection(()=>record(a,s,{source:hex('c')}),'provider_gif_l1_unavailable');
    await db.query('INSERT INTO known_content_clearances VALUES(28,$1,$2,now())',[hex('c'),matchers]);
    await rejection(()=>record(a,s,{source:hex('c')}),'provider_gif_l1_unavailable');
    for(const delta of ["- interval '25 hours'","+ interval '1 hour'"]) {
      await db.query(`UPDATE known_content_clearances SET cleared_at=clock_timestamp() ${delta} WHERE owner_user_id=30`);
      await rejection(()=>record(a,s),'provider_gif_l1_unavailable');
    }
    await db.query('UPDATE known_content_clearances SET cleared_at=clock_timestamp() WHERE owner_user_id=30');
  });
  await step('NULL/empty identifiers, matcher set, unknown provider and bad digests fail closed',async()=>{
    for (const delta of [{stage:null},{owner:null},{provider:null},{provider:'tenor'},{id:null},{id:''},
      {matchers:null},{matchers:'v1:'},{source:null},{sha:'bad'}]) await rejection(()=>record(a,s,delta),'provider_gif_clearance_invalid');
  });
  await step('new known match on original OR stored bytes immediately revokes eligibility',async()=>{
    for (const digest of [hex('a'),hex('b')]) {
      await db.query('INSERT INTO known_content_matched_digests VALUES($1,false)',[digest]);
      assert.equal(await eligible(s),false);await rejection(()=>record(a,s),'provider_gif_l1_unavailable');
      await db.query('DELETE FROM known_content_matched_digests');
    }
    assert.equal(await eligible(s),true);
  });
  await step('eligibility expires without sliding on reads; hidden account and altered stage revoke it',async()=>{
    await db.query("UPDATE provider_gif_clearances SET cleared_at=now()-interval '25 hours',expires_at=now()-interval '1 hour' WHERE stage_id=$1",[s.id]);
    assert.equal(await eligible(s),false); await record(a,s);assert.equal(await eligible(s),true);
    await db.query('UPDATE rora SET hidden=true WHERE id=30');assert.equal(await eligible(s),false);
    await rejection(()=>record(a,s),'provider_gif_stage_unavailable');await db.query('UPDATE rora SET hidden=false WHERE id=30');
    await db.query("UPDATE media_upload_stages SET status='cleanup' WHERE id=$1",[s.id]);assert.equal(await eligible(s),false);
    await db.query("UPDATE media_upload_stages SET status='stored' WHERE id=$1",[s.id]);
  });
  await step('RLS enabled; no direct table reads/writes, client RPCs or PUBLIC execute',async()=>{
    assert.equal((await one("SELECT relrowsecurity ok FROM pg_class WHERE oid='provider_gif_clearances'::regclass")).ok,true);
    await assert.rejects(a.query('SELECT * FROM provider_gif_clearances'),e=>e.code==='42501');
    await assert.rejects(a.query('DELETE FROM provider_gif_clearances'),e=>e.code==='42501');
    for(const role of ['anon','authenticated']) {
      await db.query(`SET ROLE ${role}`);
      await assert.rejects(record(db,s),e=>e.code==='42501');
      await assert.rejects(db.query('SELECT provider_gif_clearance_v1($1,30,$2,$3)',[s.id,hex('b'),matchers]),e=>e.code==='42501');
      await db.query('RESET ROLE');
    }
  });
  await step('concurrent conflicting identities serialize on one stage; exactly one identity remains',async()=>{
    const race=await stage();await a.query('BEGIN');await record(a,race);
    const waits=await waiting(b);const attempt=record(b,race,{id:'different'}).then(()=>null,e=>e.message);
    await waits();await a.query('COMMIT');assert.match(await attempt,/provider_gif_clearance_conflict/);
    assert.equal((await one('SELECT count(*)::int n FROM provider_gif_clearances WHERE stage_id=$1',[race.id])).n,1);
  });
  await step('seven-day pruning removes only expired metadata, never stage/media rows',async()=>{
    const old=await stage();await record(a,old);
    await db.query("UPDATE provider_gif_clearances SET cleared_at=now()-interval '8 days',expires_at=now()-interval '7 days' WHERE stage_id=$1",[old.id]);
    assert.equal((await a.query('SELECT prune_provider_gif_clearances_v1() n')).rows[0].n,1);
    assert.equal((await one('SELECT count(*)::int n FROM media_upload_stages WHERE id=$1',[old.id])).n,1);
  });
  await step('stage deletion and account deletion cascade metadata only',async()=>{
    const gone=await stage();await record(a,gone);await db.query('DELETE FROM media_upload_stages WHERE id=$1',[gone.id]);
    assert.equal((await one('SELECT count(*)::int n FROM provider_gif_clearances WHERE stage_id=$1',[gone.id])).n,0);
    const owned=await stage({owner:31});await db.query('INSERT INTO known_content_clearances VALUES(31,$1,$2,now())',[hex('a'),matchers]);
    await record(a,owned,{owner:31});await db.query('DELETE FROM rora WHERE id=31');
    assert.equal((await one('SELECT count(*)::int n FROM provider_gif_clearances WHERE owner_user_id=31')).n,0);
  });
  await step('rollback waits for active writer, preserves nonempty table, disables all eligibility and reapply restores it',async()=>{
    await a.query('BEGIN'); await record(a,s);
    const count=(await one('SELECT count(*)::int n FROM provider_gif_clearances')).n; // negative control: ordinary read is not blocked
    await b.query('RESET ROLE'); const waits=await waiting(b);
    const undone=b.query(rollback);await waits();await a.query('COMMIT');await undone;
    assert.equal((await one('SELECT count(*)::int n FROM provider_gif_clearances')).n,count);
    assert.equal(await eligible(s),false);await rejection(()=>record(a,s),'provider_gif_clearance_disabled');
    await db.query(migration);assert.equal(await eligible(s),true);
  });
} finally {
  for(const client of clients) await client.end().catch(()=>{});
  box.stop();
}
process.stdout.write(JSON.stringify({passed,failed,identity:'service_role',disposable:true})+'\n');
if(failed)process.exitCode=1;
