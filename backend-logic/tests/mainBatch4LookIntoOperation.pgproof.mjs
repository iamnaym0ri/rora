// Disposable proof only, not a migration or candidate production RPC.
// The small proof_* tables intentionally omit Rora's content/admission schema.
// No live connection, application .env, media bytes or social action is used.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';
import { createLookIntoOperation, checkLookIntoOperationReceipt } from '../roraArch/reliability/lookIntoOperationIdentity.js';

const records = [], sha = value => createHash('sha256').update(value).digest('hex');
const sourcePath = new URL('../scripts/sql/TRACK_B_2026-09-23_dm_notification_recovery.sql', import.meta.url);
const source = readFileSync(sourcePath, 'utf8');
const currentReceiptDdl = source.slice(source.indexOf('create table if not exists public.client_operation_receipts'), source.indexOf('alter table public.main_messages add column'));
assert.ok(currentReceiptDdl.includes('result_id bigint not null'));
const image = 'public.ecr.aws/supabase/postgres:17.6.1.165';
// Refuse an implicit image download; the owner asked to keep host disk I/O low.
const imageId = execFileSync('docker', ['image', 'inspect', image, '--format', '{{.Id}}'], { encoding: 'utf8' }).trim();
const started = new Date().toISOString();
const cluster = await startDisposablePostgres('b4-native-receipt', { dataTmpfsMb: 128 });
let removed = false, version;
const check = async (name, fn) => { await fn(); records.push({ name, result: 'PASS' }); };
try {
  version = (await cluster.query('select version() as version')).rows[0].version;
  await cluster.query(`CREATE ROLE service_role NOLOGIN BYPASSRLS; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; ${currentReceiptDdl}`);
  await check('existing Main receipt kind rejects a native operation', async () => {
    await assert.rejects(cluster.query('INSERT INTO client_operation_receipts(user_id,kind,operation_id,request_hash,result_id) VALUES(70001,$1,$2,$3,1)',
      ['verse_dm_message', randomUUID(), 'isolated']), error => error.code === '23514');
  });
  await check('existing Main result bigint cannot store a native UUID', async () => {
    await assert.rejects(cluster.query('INSERT INTO client_operation_receipts(user_id,kind,operation_id,request_hash,result_id) VALUES(70001,$1,$2,$3,$4)',
      ['main_message', randomUUID(), 'isolated', randomUUID()]), error => error.code === '22P02');
  });

  await cluster.query(`
    CREATE TABLE proof_native_messages(id uuid PRIMARY KEY, actor bigint NOT NULL, thread_id uuid NOT NULL, held boolean NOT NULL DEFAULT true);
    CREATE TABLE proof_native_receipts(
      user_id bigint NOT NULL, operation_id uuid NOT NULL, request_hash text NOT NULL,
      result_id uuid NOT NULL, verse_key text NOT NULL, verse_id bigint, thread_id uuid NOT NULL,
      sender_subaccount_id bigint NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      PRIMARY KEY(user_id,operation_id));
    ALTER TABLE proof_native_receipts ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON proof_native_receipts FROM PUBLIC, anon, authenticated;
    GRANT SELECT ON proof_native_receipts TO service_role;
    -- Deliberately NO foreign key from receipt to message: deletion must not
    -- erase the fact of a committed operation. Production owner cleanup and
    -- retention still need their explicit, reviewed contract integration.
    CREATE FUNCTION proof_native_commit(p_actor bigint,p_op uuid,p_hash text,p_verse bigint,p_thread uuid,p_seat bigint,p_fail boolean DEFAULT false)
    RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
    DECLARE receipt public.proof_native_receipts; message_id uuid;
    BEGIN
      PERFORM pg_advisory_xact_lock(hashtextextended('proof-native:'||p_actor::text||':'||p_op::text,0));
      SELECT * INTO receipt FROM public.proof_native_receipts WHERE user_id=p_actor AND operation_id=p_op;
      IF FOUND THEN
        IF receipt.request_hash IS DISTINCT FROM p_hash THEN RAISE EXCEPTION 'idempotency_conflict'; END IF;
        RETURN jsonb_build_object('resultId',receipt.result_id,'replayed',true,'available',EXISTS(SELECT 1 FROM public.proof_native_messages WHERE id=receipt.result_id));
      END IF;
      message_id:=gen_random_uuid();
      INSERT INTO public.proof_native_messages(id,actor,thread_id) VALUES(message_id,p_actor,p_thread);
      IF p_fail THEN RAISE EXCEPTION 'isolated_late_failure'; END IF;
      INSERT INTO public.proof_native_receipts(user_id,operation_id,request_hash,result_id,verse_key,verse_id,thread_id,sender_subaccount_id)
        VALUES(p_actor,p_op,p_hash,message_id,'aesthetic_club',p_verse,p_thread,p_seat);
      RETURN jsonb_build_object('resultId',message_id,'replayed',false,'available',true);
    END $$;
    REVOKE ALL ON FUNCTION proof_native_commit(bigint,uuid,text,bigint,uuid,bigint,boolean) FROM PUBLIC,anon,authenticated;
    GRANT EXECUTE ON FUNCTION proof_native_commit(bigint,uuid,text,bigint,uuid,bigint,boolean) TO service_role;
  `);

  await check('message-only deterministic UUID can be accepted again after hard deletion (counterexample)', async () => {
    const id = randomUUID(), thread = randomUUID(); let accepted = 0;
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await cluster.query('INSERT INTO proof_native_messages(id,actor,thread_id) VALUES($1,70001,$2)', [id, thread]);
      accepted += response.rowCount;
      await cluster.query('DELETE FROM proof_native_messages WHERE id=$1', [id]);
    }
    assert.equal(accepted, 2);
  });
  await check('separate message/receipt transactions can leave a committed message with no receipt (counterexample)', async () => {
    const id = randomUUID();
    await cluster.query('INSERT INTO proof_native_messages(id,actor,thread_id) VALUES($1,70001,$2)', [id, randomUUID()]);
    await assert.rejects(cluster.query('INSERT INTO proof_native_receipts(user_id,operation_id,request_hash,result_id,verse_key,thread_id,sender_subaccount_id) VALUES(70001,$1,NULL,$2,$3,$4,80001)',
      [randomUUID(), id, 'aesthetic_club', randomUUID()]), error => error.code === '23502');
    assert.equal((await cluster.query('SELECT count(*)::int n FROM proof_native_messages WHERE id=$1', [id])).rows[0].n, 1);
    assert.equal((await cluster.query('SELECT count(*)::int n FROM proof_native_receipts WHERE result_id=$1', [id])).rows[0].n, 0);
    await cluster.query('DELETE FROM proof_native_messages WHERE id=$1', [id]);
  });

  const env = { RORA_VERIFIER_KEY_ACTIVE: 'b4proof', RORA_VERIFIER_KEY_B4PROOF: Buffer.alloc(32, 123).toString('base64') };
  const actor = 70001, thread = randomUUID(), id = randomUUID();
  const target = { userId: actor, verseKey: 'aesthetic_club', verseId: 90001, subaccountId: 80001, threadId: thread };
  const body = { verseKey: target.verseKey, verseId: target.verseId, threadId: thread, text: 'synthetic draft',
    stagedAttachments: [{ slot: 0, source: { name: 'synthetic.mp4', type: 'video/mp4', size: 64, sha256: 'a'.repeat(64) } }] };
  const operation = createLookIntoOperation({ userId: actor, operationId: id, target, body }, { env });
  const args = [actor, id, operation.requestHash, target.verseId, thread, target.subaccountId];
  const runtimeCall = async (params = args, fail = false) => {
    const connection = new pg.Client({ connectionString: cluster.connectionString });
    await connection.connect();
    try {
      await connection.query('SET ROLE service_role');
      return (await connection.query('SELECT proof_native_commit($1,$2,$3,$4,$5,$6,$7) AS value', [...params, fail])).rows[0].value;
    } finally { await connection.end(); }
  };
  let resultId;
  await check('atomic late failure rolls back both message and receipt', async () => {
    await assert.rejects(runtimeCall(args, true), /isolated_late_failure/);
    for (const table of ['proof_native_messages', 'proof_native_receipts']) assert.equal((await cluster.query(`SELECT count(*)::int n FROM ${table}`)).rows[0].n, 0);
  });
  await check('two concurrent runtime-role commits yield one canonical message and receipt', async () => {
    // Only two tiny local transactions run concurrently to exercise the race.
    const results = await Promise.all([runtimeCall(), runtimeCall()]);
    assert.equal(results[0].resultId, results[1].resultId); resultId = results[0].resultId;
    assert.deepEqual(results.map(result => result.replayed).sort(), [false, true]);
    for (const table of ['proof_native_messages', 'proof_native_receipts']) assert.equal((await cluster.query(`SELECT count(*)::int n FROM ${table}`)).rows[0].n, 1);
    assert.equal((await cluster.query('SELECT held FROM proof_native_messages WHERE id=$1', [resultId])).rows[0].held, true);
  });
  await check('changed fingerprint conflicts without a second insert', async () => {
    const changed = createLookIntoOperation({ userId: actor, operationId: id, target, body: { ...body, text: 'changed' } }, { env });
    await assert.rejects(runtimeCall([actor, id, changed.requestHash, target.verseId, thread, target.subaccountId]), /idempotency_conflict/);
    assert.equal((await cluster.query('SELECT count(*)::int n FROM proof_native_messages')).rows[0].n, 1);
  });
  await check('fresh runtime identity can read its receipt; anonymous identity cannot read or execute', async () => {
    const connection = new pg.Client({ connectionString: cluster.connectionString }); await connection.connect();
    try {
      await connection.query('SET ROLE service_role');
      const row = (await connection.query('SELECT *,created_at::text AS created_at FROM proof_native_receipts WHERE user_id=$1 AND operation_id=$2', [actor, id])).rows[0];
      assert.equal(checkLookIntoOperationReceipt(operation, row, { env }).resultId, resultId);
      await connection.query('SET ROLE anon');
      await assert.rejects(connection.query('SELECT * FROM proof_native_receipts'), error => error.code === '42501');
      await assert.rejects(connection.query('SELECT proof_native_commit($1,$2,$3,$4,$5,$6,false)', args), error => error.code === '42501');
    } finally { await connection.end(); }
  });
  await check('receipt survives message deletion; replay answers unavailable without recreating it', async () => {
    await cluster.query('DELETE FROM proof_native_messages WHERE id=$1', [resultId]);
    assert.deepEqual(await runtimeCall(), { resultId, replayed: true, available: false });
    assert.equal((await cluster.query('SELECT count(*)::int n FROM proof_native_messages')).rows[0].n, 0);
    assert.equal((await cluster.query('SELECT count(*)::int n FROM proof_native_receipts')).rows[0].n, 1);
  });
  await check('same UUID under a different actor is a distinct operation namespace', async () => {
    const other = await runtimeCall([actor + 1, id, 'isolated-other-owner-fingerprint', target.verseId, thread, target.subaccountId + 1]);
    assert.equal(other.replayed, false); assert.notEqual(other.resultId, resultId);
  });
} finally {
  cluster.stop();
  const remaining = execFileSync('docker', ['ps', '-aq', '--filter', `name=^/${cluster.name}$`], { encoding: 'utf8' }).trim();
  assert.equal(remaining, ''); removed = true;
}
process.stdout.write(JSON.stringify({ unit: 'B4-S14', result: 'PASS', started, completed: new Date().toISOString(),
  image, imageId, postgresVersion: version, dataTmpfsMb: 128, containerRemoved: removed,
  inputs: { currentMainReceiptSourceSha256: sha(source), extractedDdlSha256: sha(currentReceiptDdl) }, checks: records,
  productionReads: 0, productionWrites: 0, deploymentSchemaChanged: false,
  limits: ['Proof tables/functions are disposable design fixtures, not production DDL or a deployable native commit RPC.',
    'Content encryption, actual message/admission/reference triggers, native authorization, stage claims, deletion and retention integration remain to implement and rehearse.',
    'Runtime-role proof is a fresh isolated service_role connection, not a live backend read.'],
}, null, 2) + '\n');
