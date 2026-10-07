/**
 * Media safety DB rehearsal 4/5 — operation cancellation serializes with
 * commit and receipt creation, including a request already in flight
 * (contract §3.7). Two real connections race in both orders:
 *
 *   A. insert in flight (holding the operation lock) -> cancel waits ->
 *        insert commits  => cancel reports `committed` + the message id, message kept
 *        insert rolls back => cancel writes the tombstone; a retry is refused
 *   B. cancel in flight (tombstone written, not committed) -> insert waits ->
 *        cancel commits  => the insert fails `operation_cancelled` (RMS10)
 *        cancel rolls back => the insert proceeds
 * plus: idempotent cancel, cancel after commit, the receipt trigger refusing a
 * tombstoned post, and a refused media insert leaving no admission behind.
 *
 *   RORA_MEDIA_SAFETY_SCHEMA_DUMP=/abs/schema-public-storage.sql node tests/mediaSafetyCancellation.pgproof.mjs [--out=/abs/receipt.json] [--keep]
 */
import { randomUUID } from "node:crypto";
import { openProof, assert, rejects } from "./helpers/mediaSafetySchemaProof.mjs";
import * as F from "./helpers/mediaSafetySchemaFixtures.mjs";

const proof = await openProof("cancellation");
const { env } = proof;
const DB = await env.clone("ms_cancel");
const c = await env.client(DB);
const one = async (sql, params = []) => (await c.query(sql, params)).rows[0];
const A = 9401, B = 9402, T = 884001;
F.applyMigrations(env, DB, F.MIGRATIONS.filter((m) => m !== "12_storage_quicktime"));
await F.seedPeople(c, [A, B]);
await F.seedMainThread(c, { threadId: T, userIds: [A, B] });
await F.seedBucket(c);
const obj = await F.seedObject(c, { ownerId: A, key: "main/messages/884001/9401/x.jpg" });

const insertSql = `INSERT INTO main_messages (thread_id, sender_id, body, meta, created_at, client_operation_id, client_request_hash)
  VALUES ($1,$2,$3,'{}',now(),$4,$5) RETURNING id`;
const cancelSql = `SELECT * FROM cancel_client_operation_v1($1,'main_message',$2)`;
const settle = (p) => p.then((v) => ({ ok: true, v }), (e) => ({ ok: false, e }));
async function waitingOnLock(pid) {
  for (let i = 0; i < 40; i += 1) {
    const r = await one(`SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1`, [pid]);
    if (r?.wait_event_type === "Lock") return true;
    await new Promise((res) => setTimeout(res, 50));
  }
  return false;
}
async function pair() {
  const x = await env.client(DB, { application: "ms-race-x" }); const y = await env.client(DB, { application: "ms-race-y" });
  const px = (await x.query("SELECT pg_backend_pid() p")).rows[0].p; const py = (await y.query("SELECT pg_backend_pid() p")).rows[0].p;
  return { x, y, px, py, end: async () => { await x.end(); await y.end(); } };
}

await proof.check("A1: insert in flight, cancel waits for it; the insert commits -> cancel reports committed with the message id", async () => {
  const op = randomUUID(); const { x, y, py, end } = await pair();
  try {
    await x.query("BEGIN");
    const ins = (await x.query(insertSql, [T, A, "in flight", op, F.sha(op)])).rows[0];
    const pending = settle(y.query(cancelSql, [A, op]));
    assert.equal(await waitingOnLock(py), true, "cancel is waiting on the operation lock");
    await x.query("COMMIT");
    const r = await pending;
    assert.ok(r.ok, r.e?.message);
    assert.deepEqual([r.v.rows[0].state, String(r.v.rows[0].result_id)], ["committed", String(ins.id)]);
    assert.ok(await one(`SELECT id FROM main_messages WHERE id=$1`, [ins.id]), "message kept (withdrawal is the owner delete)");
    assert.equal(await one(`SELECT 1 FROM client_operation_tombstones WHERE operation_id=$1`, [op]), undefined);
    return { messageId: ins.id, cancel: r.v.rows[0].state };
  } finally { await end(); }
});

await proof.check("A2: insert in flight rolls back -> cancel writes the tombstone; the retry is refused (RMS10 operation_cancelled)", async () => {
  const op = randomUUID(); const { x, y, py, end } = await pair();
  try {
    await x.query("BEGIN");
    await x.query(insertSql, [T, A, "will roll back", op, F.sha(op)]);
    const pending = settle(y.query(cancelSql, [A, op]));
    assert.equal(await waitingOnLock(py), true);
    await x.query("ROLLBACK");
    const r = await pending;
    assert.equal(r.v.rows[0].state, "cancelled");
    const err = await rejects(() => c.query(insertSql, [T, A, "retry", op, F.sha(op)]), /operation_cancelled/);
    assert.equal(err.code, "RMS10");
    return { cancel: "cancelled", retry: err.code };
  } finally { await end(); }
});

await proof.check("B1: cancel in flight, the insert waits; cancel commits -> the insert fails operation_cancelled", async () => {
  const op = randomUUID(); const { x, y, px, end } = await pair();
  try {
    await y.query("BEGIN");
    const cancelled = (await y.query(cancelSql, [A, op])).rows[0];
    assert.equal(cancelled.state, "cancelled");
    const pending = settle(x.query(insertSql, [T, A, "racing", op, F.sha(op)]));
    assert.equal(await waitingOnLock(px), true, "the insert waits on the operation lock");
    await y.query("COMMIT");
    const r = await pending;
    assert.equal(r.ok, false);
    assert.match(r.e.message, /operation_cancelled/);
    assert.equal(r.e.code, "RMS10");
    assert.equal(Number((await one(`SELECT count(*) n FROM main_messages WHERE client_operation_id=$1`, [op])).n), 0);
    return { insert: r.e.code };
  } finally { await end(); }
});

await proof.check("B2: cancel in flight rolls back -> the waiting insert proceeds and commits", async () => {
  const op = randomUUID(); const { x, y, px, end } = await pair();
  try {
    await y.query("BEGIN");
    await y.query(cancelSql, [A, op]);
    const pending = settle(x.query(insertSql, [T, A, "proceeds", op, F.sha(op)]));
    assert.equal(await waitingOnLock(px), true);
    await y.query("ROLLBACK");
    const r = await pending;
    assert.ok(r.ok, r.e?.message);
    assert.ok(await one(`SELECT 1 FROM client_operation_receipts WHERE operation_id=$1`, [op]));
    return { inserted: r.v.rows[0].id };
  } finally { await end(); }
});

await proof.check("cancel is idempotent; cancel after commit reports committed; tombstoned post refused by the receipt trigger", async () => {
  const op = randomUUID();
  const first = await one(cancelSql, [A, op]); const second = await one(cancelSql, [A, op]);
  assert.deepEqual([first.state, second.state], ["cancelled", "cancelled"]);
  assert.equal(first.cancelled_at.toISOString(), second.cancelled_at.toISOString());
  const op2 = randomUUID();
  const m = await one(insertSql, [T, A, "done", op2, F.sha(op2)]);
  const after = await one(cancelSql, [A, op2]);
  assert.deepEqual([after.state, String(after.result_id)], ["committed", String(m.id)]);
  const op3 = randomUUID();
  await one(`SELECT * FROM cancel_client_operation_v1($1,'main_post',$2)`, [A, op3]);
  await rejects(() => c.query(`INSERT INTO rora_posts (user_id, post_type, visibility, scope, metadata, media, client_operation_id, client_request_hash)
    VALUES ($1,'post','public','shell','{}','[]',$2,$3)`, [A, op3, F.sha(op3)]), /operation_cancelled/);
  await rejects(() => c.query(cancelSql, [0, op]), /invalid_operation_reference/);
  return { idempotent: true, committed: after.state, post: "refused" };
});

await proof.check("a cancelled media send is refused before any admission work (no admission, no state row, no job)", async () => {
  const op = randomUUID();
  await one(cancelSql, [A, op]);
  await rejects(() => F.insertOldApiMainMessage(c, { threadId: T, senderId: A, attachments: [{ url: obj.url, type: "image" }], operation: { id: op } }), /operation_cancelled/);
  assert.equal(Number((await one(`SELECT count(*) n FROM media_admissions`)).n), 0);
  assert.equal(Number((await one(`SELECT count(*) n FROM moderation_media_jobs`)).n), 0);
  return { admissions: 0 };
});

await c.end();
await proof.finish();
