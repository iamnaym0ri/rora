/**
 * Phase 8B follow-up: rehearsal of TRACK_B_2026-10-03_message_commit_order.sql
 * (and its rollback) on a FRESH clone of the CURRENT-SCHEMA PROOF ENVIRONMENT
 * brought to production's state (helpers/messagesProofStack.mjs).
 *
 *   sg docker -c "node tests/messageCommitOrder.restore.mjs --state=/abs/state.json [--out=/abs/receipt.json] [--keep]"
 *
 * Proves, on the production schema:
 *   1. before: neither trigger nor the function exists; a message stamped
 *      first and committed last lands behind a cursor taken between the
 *      commits, in main_messages and in dm_messages;
 *   2. the migration applies twice (idempotent): one function, EXECUTE for
 *      nobody but its owner, two triggers -- last among main_messages' BEFORE
 *      INSERT triggers, first among dm_messages' -- no column, table or grant
 *      added anywhere, and the functions it relies on unchanged;
 *   3. after: the late commit is ordered after what was visible before it (main
 *      and dm, and a third writer waits for the conversation lock); a writer
 *      whose stamp is already the newest keeps it; an edit keeps created_at; a
 *      message after a deleted newest one is ordered after the remaining newest;
 *      a reply racing the delete of its target does not deadlock;
 *   4. runtime identity: an insert through PostgREST as service_role (the
 *      backend's identity) is ordered by the trigger;
 *   5. the rollback (twice) removes the triggers and the function, the gap
 *      returns, and re-applying closes it again.
 * The receipt (steps, pass/fail, md5s, trigger order, timings; no secrets) goes
 * to docs/reports/phase8b-followup-messages-2026-10-03-evidence/message-commit-order-rehearsal.json.
 */
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { startMessagesProofStack, sqlText, PRODUCTION_STATE } from "./helpers/messagesProofStack.mjs";
import { proofProvenance } from "./helpers/messagesProofApp.mjs";

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
if (!String(opts.state || "").startsWith("/")) throw new Error("--state=/abs/state.json is required");
const OUT = opts.out || fileURLToPath(new URL("../../docs/reports/phase8b-followup-messages-2026-10-03-evidence/message-commit-order-rehearsal.json", import.meta.url));
const MIGRATION = "TRACK_B_2026-10-03_message_commit_order.sql";
const ROLLBACK = "TRACK_B_2026-10-03_message_commit_order.rollback.sql";
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Functions the trigger works beside; the migration must not change them.
const NEIGHBOURS = [
  "public.mark_main_thread_read(bigint,bigint)", "public.mark_dm_thread_read(uuid,bigint)",
  "public.guard_media_thread_removal_v1()", "public.mutate_owned_main_message_v1(bigint,bigint,bigint,text,text,text)",
  "public.mutate_owned_dm_message_v1(uuid,bigint,text,text,text)", "public.allocate_main_message_id_v1()",
];

const receipt = {
  at: new Date().toISOString(), migration: { file: MIGRATION, sha256: sha256(sqlText(MIGRATION)) }, rollback: { file: ROLLBACK, sha256: sha256(sqlText(ROLLBACK)) },
  productionState: PRODUCTION_STATE.map((file) => ({ file, sha256: sha256(sqlText(file)) })), ...proofProvenance(), steps: [],
};
let stack;
async function step(name, fn) {
  const started = Date.now();
  try {
    const data = (await fn()) || {};
    receipt.steps.push({ name, pass: true, ms: Date.now() - started, ...data });
    console.log(JSON.stringify({ step: name, pass: true, ms: Date.now() - started }));
  } catch (error) {
    receipt.steps.push({ name, pass: false, ms: Date.now() - started, error: String(error?.message || error).slice(0, 600) });
    throw error;
  }
}
const one = async (sql, params = []) => (await stack.db.query(sql, params)).rows[0];
const rows = async (sql, params = []) => (await stack.db.query(sql, params)).rows;
const md5s = async () => Object.fromEntries(await Promise.all(NEIGHBOURS.map(async (sig) => [sig, (await one("SELECT md5(pg_get_functiondef($1::regprocedure)) m", [sig])).m])));
const beforeInsertTriggers = async (table) => (await rows(`SELECT tgname FROM pg_trigger WHERE tgrelid = $1::regclass AND NOT tgisinternal
  AND (tgtype & 2) <> 0 AND (tgtype & 4) <> 0 ORDER BY tgname COLLATE "C"`, [`public.${table}`])).map((r) => r.tgname);
const shape = async () => one(`SELECT
  (SELECT count(*)::int FROM information_schema.columns WHERE table_schema = 'public') AS columns,
  (SELECT count(*)::int FROM information_schema.tables WHERE table_schema = 'public') AS tables,
  (SELECT count(*)::int FROM information_schema.role_table_grants WHERE table_schema = 'public') AS table_grants,
  to_regprocedure('public.message_commit_order_v1()') IS NOT NULL AS function_exists`);
const connect = async () => { const c = new pg.Client({ host: stack.db.host, user: "postgres", database: stack.database, application_name: "rora_commit_order_rehearsal" }); await c.connect(); return c; };

// ─── Fixtures (synthetic ids 9_44x_xxx) ─────────────────────────────────────
const U = { V: 9_440_001, P: 9_440_002 };
let mainThread = 9_440_101;
async function seed() {
  for (const [label, id] of Object.entries(U)) {
    await stack.db.query("INSERT INTO rora(id, username, name, email, password, birth_date) VALUES ($1, $2, 'Commit order rehearsal', $3, 'synthetic', '1990-01-01')",
      [id, `commit-order-${label.toLowerCase()}`, `commit-order-${label.toLowerCase()}@example.invalid`]);
    await stack.db.query("INSERT INTO verse_sub_accounts(id, user_id, versetype, profiledata, acc_settings) VALUES ($1, $2, 'tech', '{}', '{}')", [id * 10, id]);
  }
}
async function newMainThread() {
  const t = mainThread++;
  await stack.db.query("INSERT INTO main_message_threads(id, kind) OVERRIDING SYSTEM VALUE VALUES ($1, 'dm')", [t]);
  await stack.db.query("INSERT INTO main_message_participants(thread_id, user_id) VALUES ($1, $2), ($1, $3)", [t, U.V, U.P]);
  await stack.db.query("INSERT INTO main_messages(thread_id, sender_id, body, created_at) VALUES ($1, $2, 'opening', now() - interval '1 minute')", [t, U.P]);
  return t;
}
async function newDmThread() {
  const t = randomUUID();
  await stack.db.query("INSERT INTO dm_threads(id, verse_type, created_by_subaccount_id) VALUES ($1, 'tech', $2)", [t, U.P * 10]);
  await stack.db.query("INSERT INTO dm_members(thread_id, subaccount_id) VALUES ($1, $2), ($1, $3)", [t, U.V * 10, U.P * 10]);
  await stack.db.query("INSERT INTO dm_messages(thread_id, sender_subaccount_id, content, created_at) VALUES ($1, $2, 'opening', now() - interval '1 minute')", [t, U.P * 10]);
  return t;
}
const newest = async (table, t) => one(`SELECT id::text, created_at::text FROM public.${table} WHERE thread_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`, [t]);
// What the deployed since load asks: rows of the conversation newer than the cursor's created_at.
const after = async (table, t, cursor) => (await rows(`SELECT id::text, ${table === "main_messages" ? "body" : "content"} AS content FROM public.${table}
  WHERE thread_id = $1 AND created_at > $2::timestamptz ORDER BY created_at, id`, [t, cursor.created_at]));

/**
 * A message stamped first and committed last: does a reader whose cursor was
 * taken between the two commits ever see it? Main: the writers are ordered by
 * the conversation lock (T2 first); dm: T1 starts first, T2 commits first.
 */
async function lateCommit(table) {
  const t = table === "main_messages" ? await newMainThread() : await newDmThread();
  const [t1, t2] = [await connect(), await connect()];
  const insert = (client, text, stamp) => (table === "main_messages"
    ? client.query("INSERT INTO main_messages(thread_id, sender_id, body, created_at) VALUES ($1, $2, $3, $4)", [t, U.P, text, stamp])
    : client.query("INSERT INTO dm_messages(thread_id, sender_subaccount_id, content) VALUES ($1, $2, $3)", [t, U.P * 10, text]));
  try {
    const now = Date.now();
    await t1.query("BEGIN"); await t1.query("SELECT now()");
    await sleep(20);
    await t2.query("BEGIN");
    await insert(t2, "stamped second, committed first", new Date(now).toISOString());
    let t1Done = false;
    const t1Insert = insert(t1, "stamped first, committed last", new Date(now - 50).toISOString()).then(() => { t1Done = true; });
    await sleep(250);
    const t1WaitedWhileT2Open = !t1Done;
    await t2.query("COMMIT");
    await t1Insert;
    const cursor = await newest(table, t);
    await t1.query("COMMIT");
    const seenAfter = await after(table, t, cursor);
    const stored = await rows(`SELECT ${table === "main_messages" ? "body" : "content"} AS text, created_at::text FROM public.${table} WHERE thread_id = $1 ORDER BY created_at, id`, [t]);
    return { cursorAt: cursor.created_at, seenAfterCursor: seenAfter.map((r) => r.content), t1WaitedWhileT2Open, stored };
  } finally {
    await t1.query("ROLLBACK").catch(() => {}); await t2.query("ROLLBACK").catch(() => {});
    await t1.end(); await t2.end();
  }
}
const lateDelivered = (result) => result.seenAfterCursor.includes("stamped first, committed last");

try {
  await step("fresh_clone_at_production_state", async () => {
    stack = await startMessagesProofStack({ state: opts.state, database: "msg_commit_order_rehearsal" });
    receipt.database = stack.database;
    receipt.applied = stack.applied;
    receipt.md5Before = await md5s();
    receipt.triggersBefore = { main_messages: await beforeInsertTriggers("main_messages"), dm_messages: await beforeInsertTriggers("dm_messages") };
    receipt.shapeBefore = await shape();
    assert.equal(receipt.shapeBefore.function_exists, false);
    await seed();
    return { triggersBefore: receipt.triggersBefore };
  });

  await step("before_the_late_commit_is_missed", async () => {
    const main = await lateCommit("main_messages");
    const dm = await lateCommit("dm_messages");
    assert.equal(lateDelivered(main), false, "main: expected the gap before the migration");
    assert.equal(lateDelivered(dm), false, "dm: expected the gap before the migration");
    assert.equal(main.t1WaitedWhileT2Open, true, "main inserts already wait for the conversation row lock");
    assert.equal(dm.t1WaitedWhileT2Open, false, "dm inserts take no conversation lock before the migration");
    return { main, dm };
  });

  await step("apply_twice", async () => {
    stack.psql(sqlText(MIGRATION));
    const first = await one("SELECT md5(pg_get_functiondef('public.message_commit_order_v1()'::regprocedure)) m");
    stack.psql(sqlText(MIGRATION));
    const second = await one("SELECT md5(pg_get_functiondef('public.message_commit_order_v1()'::regprocedure)) m");
    assert.equal(first.m, second.m, "re-applying is a no-op");
    const triggers = { main_messages: await beforeInsertTriggers("main_messages"), dm_messages: await beforeInsertTriggers("dm_messages") };
    assert.equal(triggers.main_messages.at(-1), "thread_commit_order", "last among main_messages' BEFORE INSERT triggers");
    assert.equal(triggers.dm_messages[0], "a_thread_commit_order", "first among dm_messages' BEFORE INSERT triggers");
    assert.deepEqual(triggers.main_messages.filter((n) => n !== "thread_commit_order"), receipt.triggersBefore.main_messages);
    assert.deepEqual(triggers.dm_messages.filter((n) => n !== "a_thread_commit_order"), receipt.triggersBefore.dm_messages);
    const defs = await rows(`SELECT tgrelid::regclass::text AS tbl, tgname, pg_get_triggerdef(oid) AS def FROM pg_trigger
      WHERE tgname IN ('thread_commit_order','a_thread_commit_order') ORDER BY 1`);
    const grants = await one(`SELECT
      has_function_privilege('anon','public.message_commit_order_v1()','EXECUTE') anon,
      has_function_privilege('authenticated','public.message_commit_order_v1()','EXECUTE') authenticated,
      has_function_privilege('service_role','public.message_commit_order_v1()','EXECUTE') service_role,
      (SELECT prosecdef FROM pg_proc WHERE oid = 'public.message_commit_order_v1()'::regprocedure) security_definer,
      (SELECT proconfig FROM pg_proc WHERE oid = 'public.message_commit_order_v1()'::regprocedure) config`);
    assert.deepEqual({ anon: grants.anon, authenticated: grants.authenticated, service_role: grants.service_role }, { anon: false, authenticated: false, service_role: false });
    const shapeAfter = await shape();
    assert.deepEqual({ ...shapeAfter, function_exists: undefined }, { ...receipt.shapeBefore, function_exists: undefined }, "no column, table or table grant added");
    assert.deepEqual(await md5s(), receipt.md5Before, "the functions beside it are unchanged");
    receipt.functionMd5 = first.m;
    return { functionMd5: first.m, idempotent: true, triggers, definitions: defs, grants, shape: shapeAfter };
  });

  await step("after_the_late_commit_is_ordered", async () => {
    const main = await lateCommit("main_messages");
    const dm = await lateCommit("dm_messages");
    assert.equal(lateDelivered(main), true, "main: the late commit is behind the cursor");
    assert.equal(lateDelivered(dm), true, "dm: the late commit is behind the cursor");
    assert.equal(dm.t1WaitedWhileT2Open, true, "dm: the second writer waits for the conversation lock");
    return { main, dm };
  });

  await step("after_ordinary_writes_keep_their_stamps_and_places", async () => {
    const t = await newMainThread();
    const stamp = new Date(Date.now() + 1000).toISOString();
    const kept = await one("INSERT INTO main_messages(thread_id, sender_id, body, created_at) VALUES ($1, $2, 'newest stamp', $3) RETURNING id, created_at::text, (created_at = $3::timestamptz) AS unchanged", [t, U.P, stamp]);
    assert.equal(kept.unchanged, true, "a writer whose stamp is already the newest keeps it");
    const older = await one(`INSERT INTO main_messages(thread_id, sender_id, body, created_at) VALUES ($1, $2, 'older stamp', now() - interval '1 hour')
      RETURNING created_at::text, (created_at - $3::timestamptz) = interval '1 microsecond' AS just_after`, [t, U.P, kept.created_at]);
    assert.equal(older.just_after, true, "an older stamp is moved just past the newest (1 microsecond)");
    await stack.db.query("UPDATE main_messages SET body = 'edited', edited_at = clock_timestamp() WHERE id = $1", [kept.id]);
    const edited = await one("SELECT created_at::text, (created_at = $2::timestamptz) AS unchanged FROM main_messages WHERE id = $1", [kept.id, stamp]);
    assert.equal(edited.unchanged, true, "an edit keeps created_at");
    const dmThread = await newDmThread();
    const a = await one("INSERT INTO dm_messages(thread_id, sender_subaccount_id, content) VALUES ($1, $2, 'a') RETURNING id, created_at::text", [dmThread, U.P * 10]);
    const b = await one("INSERT INTO dm_messages(thread_id, sender_subaccount_id, content) VALUES ($1, $2, 'b') RETURNING id, created_at::text", [dmThread, U.P * 10]);
    await stack.db.query("DELETE FROM dm_messages WHERE id = $1", [b.id]);
    const c = await one(`INSERT INTO dm_messages(thread_id, sender_subaccount_id, content, created_at) VALUES ($1, $2, 'c', now() - interval '1 hour')
      RETURNING created_at::text, created_at > $3::timestamptz AS after_remaining`, [dmThread, U.P * 10, a.created_at]);
    assert.equal(c.after_remaining, true, "after a deleted newest message, a new one is ordered after the remaining newest");
    return { keptStamp: kept.created_at, olderMovedTo: older.created_at, editedKeeps: edited.created_at, dmAfterDelete: { remainingNewest: a.created_at, deleted: b.created_at, next: c.created_at } };
  });

  await step("after_a_reply_racing_the_delete_of_its_target_does_not_deadlock", async () => {
    // mutate_owned_dm_message_v1's lock order: the message first, the dm_threads
    // row last. A reply's insert takes the conversation lock, then its foreign-key
    // check waits on the message being deleted. Had the trigger locked the
    // dm_threads row, the delete's last step would wait for the reply: a cycle.
    const t = await newDmThread();
    const target = await one("INSERT INTO dm_messages(thread_id, sender_subaccount_id, content) VALUES ($1, $2, 'target') RETURNING id", [t, U.P * 10]);
    const [del, ins] = [await connect(), await connect()];
    try {
      await del.query("BEGIN");
      await del.query("SELECT 1 FROM dm_messages WHERE id = $1 FOR UPDATE", [target.id]);
      let outcome = null;
      const reply = ins.query("INSERT INTO dm_messages(thread_id, sender_subaccount_id, content, reply_to_message_id) VALUES ($1, $2, 'reply', $3)", [t, U.V * 10, target.id])
        .then(() => { outcome = "inserted"; }, (error) => { outcome = error.code; });
      await sleep(300);
      const replyWaiting = outcome === null;
      const threadUpdate = await Promise.race([
        del.query("UPDATE dm_threads SET updated_at = clock_timestamp() WHERE id = $1", [t]).then(() => "done"),
        sleep(3000).then(() => "blocked"),
      ]);
      assert.equal(threadUpdate, "done", "the delete's dm_threads update waited for the reply");
      await del.query("DELETE FROM dm_messages WHERE id = $1", [target.id]);
      await del.query("COMMIT");
      await reply;
      assert.notEqual(outcome, "40P01", "deadlock");
      return { replyWaitedForTheDelete: replyWaiting, deleteThreadUpdate: threadUpdate, replyOutcome: outcome };
    } finally {
      await del.query("ROLLBACK").catch(() => {});
      await del.end(); await ins.end();
    }
  });

  await step("runtime_identity_postgrest_service_role", async () => {
    const t = await newMainThread();
    const before = await newest("main_messages", t);
    const res = await fetch(`${stack.supabaseUrl}/rest/v1/main_messages?select=id,created_at`, {
      method: "POST",
      headers: { authorization: `Bearer ${stack.serviceKey}`, apikey: stack.serviceKey, "content-type": "application/json", prefer: "return=representation" },
      body: JSON.stringify({ thread_id: t, sender_id: U.P, body: "through PostgREST", created_at: "2026-01-01T00:00:00.000Z" }),
    });
    assert.equal(res.status, 201);
    const [row] = await res.json();
    const ordered = await one("SELECT created_at::text, created_at > $2::timestamptz AS after_newest FROM main_messages WHERE id = $1", [row.id, before.created_at]);
    assert.equal(ordered.after_newest, true, "the runtime identity's insert is ordered by the trigger");
    return { status: res.status, sentStamp: "2026-01-01T00:00:00.000Z", storedStamp: ordered.created_at, previousNewest: before.created_at };
  });

  await step("rollback_twice_restores_the_previous_insert_path", async () => {
    stack.psql(sqlText(ROLLBACK));
    stack.psql(sqlText(ROLLBACK));
    const shapeAfter = await shape();
    assert.equal(shapeAfter.function_exists, false);
    assert.deepEqual({ main_messages: await beforeInsertTriggers("main_messages"), dm_messages: await beforeInsertTriggers("dm_messages") }, receipt.triggersBefore);
    assert.deepEqual(await md5s(), receipt.md5Before);
    const main = await lateCommit("main_messages");
    const dm = await lateCommit("dm_messages");
    assert.equal(lateDelivered(main), false, "main: the gap returns after the rollback");
    assert.equal(lateDelivered(dm), false, "dm: the gap returns after the rollback");
    return { shape: shapeAfter, main: { delivered: lateDelivered(main) }, dm: { delivered: lateDelivered(dm) } };
  });

  await step("reapply_closes_it_again", async () => {
    stack.psql(sqlText(MIGRATION));
    assert.equal((await one("SELECT md5(pg_get_functiondef('public.message_commit_order_v1()'::regprocedure)) m")).m, receipt.functionMd5);
    const main = await lateCommit("main_messages");
    const dm = await lateCommit("dm_messages");
    assert.equal(lateDelivered(main), true);
    assert.equal(lateDelivered(dm), true);
    return { main: { delivered: true }, dm: { delivered: true } };
  });
  receipt.result = "PASS";
} catch (error) {
  receipt.result = "FAIL";
  console.error(String(error?.stack || error));
  process.exitCode = 1;
} finally {
  await stack?.stop({ keep: Boolean(opts.keep) });
  receipt.cloneDropped = !opts.keep;
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(receipt, null, 1)}\n`);
  console.log(JSON.stringify({ result: receipt.result, steps: receipt.steps.map((s) => `${s.pass ? "PASS" : "FAIL"} ${s.name}`), receipt: OUT }));
}
