// PLATFORM-SWEEP migration 22 (release 2.2, CS6-ROOM-RETRY): reliable native room sends. Disposable postgres:17
// with the minimal live shape of the tables the triggers read (verse_chat_messages, verse_sub_accounts,
// media_admissions, moderation_subject_state), then the EXACT migration and rollback files. Writes go through
// service_role, as the backend writes. Several connections race where the guarantee is about concurrency.
// No production connection.
//
//   node tests/verseChatOperations.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-11-01_22_verse_chat_operations.sql");
const ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-01_22_verse_chat_operations.rollback.sql");
const HASH = "f".repeat(64);
const ME = 30, OTHER = 28, PERSONA = 501, MY_OTHER_PERSONA = 502, THEIR_PERSONA = 601;

const box = await startDisposablePostgres("verse-chat-ops", { image: "postgres:17" });
const clients = Array.from({ length: 3 }, () => new pg.Client({ connectionString: box.connectionString }));
const [db, a, b] = clients;
let failures = 0;
async function step(name, run) {
  try { await run(); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const settle = (p) => p.then((r) => ({ ok: true, r }), (e) => ({ ok: false, code: e.code, message: e.message, constraint: e.constraint }));
async function asService(client, sql, params = []) {
  await client.query("BEGIN; SET LOCAL ROLE service_role;");
  try { const r = await client.query(sql, params); await client.query("COMMIT"); return r; }
  catch (e) { await client.query("ROLLBACK").catch(() => {}); throw e; }
}
const INSERT = `INSERT INTO public.verse_chat_messages (verse_type, channel_key, sender_subaccount_id, room_id, channel_id, content,
  client_operation_id, client_request_hash, replaces_message_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`;
const send = (client, { persona = PERSONA, room = 5, channel = 7, op = null, hash = op ? HASH : null, replaces = null, text = "[sweep-test] hi" } = {}) =>
  settle(asService(client, INSERT, ["self_verse", "general", persona, room, channel, text, op, hash, replaces]).then((r) => r.rows[0].id));
const count = async (sql, params = []) => Number((await db.query(sql, params)).rows[0].n);
async function failedOriginal({ persona = PERSONA, room = 5, state = "failed", visibility = "soft_hidden", decision = "clean" } = {}) {
  const id = (await db.query(`INSERT INTO public.verse_chat_messages (verse_type, channel_key, sender_subaccount_id, room_id, channel_id, content)
    VALUES ('self_verse','general',$1,$2,7,'[sweep-test] original') RETURNING id`, [persona, room])).rows[0].id;
  await db.query(`INSERT INTO public.media_admissions (subject_type, subject_id, state, admitted_at) VALUES ('verse_chat_message', $1, 'checking', now() - interval '2 minutes')`, [id]);
  await db.query(`INSERT INTO public.media_admissions (subject_type, subject_id, state, admitted_at) VALUES ('verse_chat_message', $1, $2, now() - interval '1 minute')`, [id, state]);
  await db.query(`INSERT INTO public.moderation_subject_state (subject_type, subject_id, visibility_state, decision_state) VALUES ('verse_chat_message', $1, $2, $3)`, [id, visibility, decision]);
  return id;
}
async function waitingOn(client) {
  const pid = (await client.query("SELECT pg_backend_pid() AS p")).rows[0].p;
  return async () => {
    for (let i = 0; i < 300; i += 1) {
      if ((await db.query("SELECT EXISTS (SELECT 1 FROM pg_locks WHERE pid = $1 AND NOT granted) AS w", [pid])).rows[0].w) return;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error("never waited");
  };
}

try {
  for (const c of clients) await c.connect();
  await db.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.verse_sub_accounts (id bigint PRIMARY KEY, user_id bigint NOT NULL, versetype text);
    CREATE TABLE public.verse_chat_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), verse_type text, channel_key text,
      sender_subaccount_id bigint, room_id bigint, channel_id bigint, content text, content_enc text, created_at timestamptz DEFAULT now(),
      media_admission jsonb, visible_at timestamptz);
    CREATE TABLE public.media_admissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject_type text, subject_id text, state text,
      admitted_at timestamptz, updated_at timestamptz);
    CREATE TABLE public.moderation_subject_state (subject_type text, subject_id text, visibility_state text, decision_state text);
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.verse_chat_messages TO service_role;
    GRANT SELECT ON public.verse_sub_accounts, public.media_admissions, public.moderation_subject_state TO service_role;
    INSERT INTO public.verse_sub_accounts VALUES (${PERSONA}, ${ME}, 'self_verse'), (${MY_OTHER_PERSONA}, ${ME}, 'self_verse'), (${THEIR_PERSONA}, ${OTHER}, 'self_verse');`);

  await step("apply: two RLS tables (service_role SELECT+DELETE only, no API role), three nullable columns, two triggers, cancel EXECUTE for service_role only", async () => {
    await db.query(MIGRATION);
    for (const t of ["verse_chat_operation_receipts", "verse_chat_operation_tombstones"]) {
      assert.equal((await db.query("SELECT relrowsecurity r FROM pg_class WHERE oid = $1::regclass", [`public.${t}`])).rows[0].r, true);
      for (const [role, priv, want] of [["service_role", "SELECT", true], ["service_role", "DELETE", true], ["service_role", "INSERT", false],
        ["service_role", "UPDATE", false], ["anon", "SELECT", false], ["authenticated", "SELECT", false]]) {
        assert.equal((await db.query("SELECT has_table_privilege($1, $2, $3) v", [role, `public.${t}`, priv])).rows[0].v, want, `${role} ${priv} ${t}`);
      }
    }
    const cols = (await db.query(`SELECT attname, attnotnull FROM pg_attribute WHERE attrelid = 'public.verse_chat_messages'::regclass
      AND attname IN ('client_operation_id','client_request_hash','replaces_message_id') ORDER BY 1`)).rows;
    assert.deepEqual(cols, [{ attname: "client_operation_id", attnotnull: false }, { attname: "client_request_hash", attnotnull: false }, { attname: "replaces_message_id", attnotnull: false }]);
    assert.equal(await count("SELECT count(*) n FROM pg_trigger WHERE tgrelid = 'public.verse_chat_messages'::regclass AND tgname IN ('a_verse_chat_operation_guard','record_verse_chat_operation')"), 2);
    for (const [role, want] of [["service_role", true], ["anon", false], ["authenticated", false]]) {
      assert.equal((await db.query("SELECT has_function_privilege($1, 'public.cancel_verse_chat_operation_v1(bigint, uuid, text)', 'EXECUTE') v", [role])).rows[0].v, want, role);
    }
  });

  await step("a legacy send (no operation) is unchanged: written, no receipt", async () => {
    const r = await send(a);
    assert.equal(r.ok, true, r.message);
    assert.equal(await count("SELECT count(*) n FROM public.verse_chat_operation_receipts"), 0);
  });

  await step("a reliable send writes its receipt in the same transaction (user from the persona, the message id)", async () => {
    const op = randomUUID();
    const r = await send(a, { op });
    assert.equal(r.ok, true, r.message);
    const rec = (await db.query("SELECT user_id, message_id, replaces_message_id FROM public.verse_chat_operation_receipts WHERE operation_id = $1", [op])).rows[0];
    assert.deepEqual({ user: Number(rec.user_id), message: rec.message_id, replaces: rec.replaces_message_id }, { user: ME, message: r.r, replaces: null });
  });

  await step("the same operation again aborts on the receipt key (23505): still one message", async () => {
    const op = randomUUID();
    assert.equal((await send(a, { op })).ok, true);
    const again = await send(b, { op });
    assert.deepEqual({ ok: again.ok, code: again.code, constraint: again.constraint }, { ok: false, code: "23505", constraint: "verse_chat_operation_receipts_pkey" });
    assert.equal(await count("SELECT count(*) n FROM public.verse_chat_messages WHERE client_operation_id = $1", [op]), 1);
  });

  await step("two connections send the same operation at once: exactly one message", async () => {
    const op = randomUUID();
    await a.query("BEGIN; SET LOCAL ROLE service_role;");
    await a.query(INSERT, ["self_verse", "general", PERSONA, 5, 7, "[sweep-test] race", op, HASH, null]);
    const wait = await waitingOn(b);
    const second = send(b, { op });
    await wait();
    await a.query("COMMIT");
    const r = await second;
    assert.deepEqual({ ok: r.ok, code: r.code }, { ok: false, code: "23505" });
    assert.equal(await count("SELECT count(*) n FROM public.verse_chat_messages WHERE client_operation_id = $1", [op]), 1);
  });

  await step("cancel: before the send writes a tombstone and the send is refused (RMS10); after a commit it answers committed with the message", async () => {
    const op = randomUUID();
    const c = (await asService(a, "SELECT * FROM public.cancel_verse_chat_operation_v1($1, $2)", [ME, op])).rows[0];
    assert.equal(c.state, "cancelled"); assert.ok(c.cancelled_at);
    const r = await send(b, { op });
    assert.deepEqual({ ok: r.ok, code: r.code, message: r.message }, { ok: false, code: "RMS10", message: "operation_cancelled" });
    const op2 = randomUUID();
    const sent = await send(a, { op: op2 });
    const c2 = (await asService(b, "SELECT * FROM public.cancel_verse_chat_operation_v1($1, $2)", [ME, op2])).rows[0];
    assert.deepEqual({ state: c2.state, message: c2.message_id }, { state: "committed", message: sent.r });
    assert.equal(await count("SELECT count(*) n FROM public.verse_chat_operation_tombstones WHERE operation_id = $1", [op2]), 0);
  });

  await step("a cancel waits for an insert of the same operation still in flight, then answers committed (no tombstone)", async () => {
    const op = randomUUID();
    await a.query("BEGIN; SET LOCAL ROLE service_role;");
    const id = (await a.query(INSERT, ["self_verse", "general", PERSONA, 5, 7, "[sweep-test] in flight", op, HASH, null])).rows[0].id;
    const wait = await waitingOn(b);
    const cancel = settle(asService(b, "SELECT * FROM public.cancel_verse_chat_operation_v1($1, $2)", [ME, op]));
    await wait();
    await a.query("COMMIT");
    const r = await cancel;
    assert.equal(r.ok, true, r.message);
    assert.deepEqual({ state: r.r.rows[0].state, message: r.r.rows[0].message_id }, { state: "committed", message: id });
  });

  await step("a replacement of my own failed original commits and records replaces_message_id", async () => {
    const orig = await failedOriginal();
    const op = randomUUID();
    const r = await send(a, { op, replaces: orig });
    assert.equal(r.ok, true, r.message);
    assert.equal((await db.query("SELECT replaces_message_id FROM public.verse_chat_operation_receipts WHERE operation_id = $1", [op])).rows[0].replaces_message_id, orig);
    // The exact replay of that replacement aborts on its own receipt key: the API replays it.
    const again = await send(b, { op, replaces: orig });
    assert.deepEqual({ code: again.code, constraint: again.constraint }, { code: "23505", constraint: "verse_chat_operation_receipts_pkey" });
    // A different operation replacing the same original is refused.
    const other = await send(b, { op: randomUUID(), replaces: orig });
    assert.deepEqual({ code: other.code, message: other.message }, { code: "RMS11", message: "replacement_exists" });
    assert.equal(await count("SELECT count(*) n FROM public.verse_chat_messages WHERE replaces_message_id = $1", [orig]), 1);
  });

  await step("two different operations replace the same original at once: exactly one replacement", async () => {
    const orig = await failedOriginal();
    await a.query("BEGIN; SET LOCAL ROLE service_role;");
    await a.query(INSERT, ["self_verse", "general", PERSONA, 5, 7, "[sweep-test] r1", randomUUID(), HASH, orig]);
    const wait = await waitingOn(b);
    const second = send(b, { op: randomUUID(), replaces: orig });
    await wait();
    await a.query("COMMIT");
    const r = await second;
    assert.deepEqual({ ok: r.ok, code: r.code, message: r.message }, { ok: false, code: "RMS11", message: "replacement_exists" });
    assert.equal(await count("SELECT count(*) n FROM public.verse_chat_messages WHERE replaces_message_id = $1", [orig]), 1);
  });

  for (const [name, setup, sendWith, message] of [
    ["the original is still checking", { state: "checking" }, {}, "replacement_original_not_failed"],
    ["the original was released (delivered)", { state: "released" }, {}, "replacement_original_not_failed"],
    ["the original awaits a person", { state: "awaiting_review" }, {}, "replacement_original_not_failed"],
    ["the original was removed by moderation", { visibility: "removed", decision: "actioned" }, {}, "replacement_original_removed"],
    ["the original is quarantined", { visibility: "quarantined" }, {}, "replacement_original_removed"],
    ["the original belongs to another account", { persona: THEIR_PERSONA }, {}, "replacement_original_not_owned"],
    ["the original was sent by my other persona", { persona: MY_OTHER_PERSONA }, {}, "replacement_original_not_owned"],
    ["the replacement goes to another room", {}, { room: 6 }, "replacement_target_mismatch"],
    ["the replacement goes to another channel", {}, { channel: 8 }, "replacement_target_mismatch"],
  ]) {
    await step(`refused, nothing written: ${name} (${message})`, async () => {
      const orig = await failedOriginal(setup);
      const r = await send(a, { op: randomUUID(), replaces: orig, ...sendWith });
      assert.deepEqual({ ok: r.ok, code: r.code, message: r.message }, { ok: false, code: "RMS11", message });
      assert.equal(await count("SELECT count(*) n FROM public.verse_chat_messages WHERE replaces_message_id = $1", [orig]), 0);
    });
  }

  await step("refused: a replacement of a message that does not exist, and a replacement without an operation (RMS12)", async () => {
    const missing = await send(a, { op: randomUUID(), replaces: randomUUID() });
    assert.deepEqual({ code: missing.code, message: missing.message }, { code: "RMS11", message: "replacement_original_unavailable" });
    const orig = await failedOriginal();
    const unkeyed = await send(a, { replaces: orig });
    assert.deepEqual({ code: unkeyed.code, message: unkeyed.message }, { code: "RMS12", message: "replacement_requires_operation" });
    const short = await send(a, { op: randomUUID(), hash: "abc" });
    assert.deepEqual({ code: short.code, message: short.message }, { code: "RMS12", message: "operation_fingerprint_required" });
  });

  await step("D-066 shape: service_role reads both tables; it cannot write a receipt or tombstone directly (42501)", async () => {
    assert.ok((await asService(a, "SELECT count(*) n FROM public.verse_chat_operation_receipts")).rows[0].n >= 1);
    await asService(a, "SELECT count(*) n FROM public.verse_chat_operation_tombstones");
    const direct = await settle(asService(a, "INSERT INTO public.verse_chat_operation_receipts (user_id, operation_id, request_hash, message_id) VALUES ($1, $2, $3, $4)", [ME, randomUUID(), HASH, randomUUID()]));
    assert.equal(direct.code, "42501");
    const tomb = await settle(asService(a, "INSERT INTO public.verse_chat_operation_tombstones (user_id, operation_id) VALUES ($1, $2)", [ME, randomUUID()]));
    assert.equal(tomb.code, "42501");
  });

  await step("control: with the guard trigger disabled and the replaces key dropped, two replacements of one original both commit (the database rules are what prevent it)", async () => {
    await db.query("ALTER TABLE public.verse_chat_messages DISABLE TRIGGER a_verse_chat_operation_guard; ALTER TABLE public.verse_chat_operation_receipts DROP CONSTRAINT verse_chat_operation_receipts_replaces_key;");
    try {
      const orig = await failedOriginal();
      assert.equal((await send(a, { op: randomUUID(), replaces: orig })).ok, true);
      assert.equal((await send(b, { op: randomUUID(), replaces: orig })).ok, true);
      assert.equal(await count("SELECT count(*) n FROM public.verse_chat_messages WHERE replaces_message_id = $1", [orig]), 2);
    } finally {
      await db.query("DELETE FROM public.verse_chat_operation_receipts WHERE replaces_message_id IN (SELECT replaces_message_id FROM public.verse_chat_operation_receipts WHERE replaces_message_id IS NOT NULL GROUP BY 1 HAVING count(*) > 1)");
      await db.query("ALTER TABLE public.verse_chat_messages ENABLE TRIGGER a_verse_chat_operation_guard; ALTER TABLE public.verse_chat_operation_receipts ADD CONSTRAINT verse_chat_operation_receipts_replaces_key UNIQUE (replaces_message_id);");
    }
  });

  await step("rollback refuses while receipts exist (keep them), and while a reliable send is in flight it waits at its lock, then refuses", async () => {
    const r = await settle(db.query(ROLLBACK));
    await db.query("ROLLBACK").catch(() => {});
    assert.equal(r.ok, false); assert.match(r.message, /receipts exist/);
    await db.query("DELETE FROM public.verse_chat_operation_receipts; DELETE FROM public.verse_chat_operation_tombstones; DELETE FROM public.verse_chat_messages WHERE client_operation_id IS NOT NULL OR replaces_message_id IS NOT NULL;");
    await a.query("BEGIN; SET LOCAL ROLE service_role;");
    await a.query(INSERT, ["self_verse", "general", PERSONA, 5, 7, "[sweep-test] in flight", randomUUID(), HASH, null]);
    const wait = await waitingOn(b);
    const pending = settle(b.query(ROLLBACK));
    await wait();
    await a.query("COMMIT");
    const out = await pending;
    await b.query("ROLLBACK").catch(() => {});
    assert.equal(out.ok, false, "the rollback must refuse"); assert.match(out.message, /receipts exist/);
    assert.equal(await count("SELECT count(*) n FROM public.verse_chat_operation_receipts"), 1);
  });

  await step("rollback with nothing stored removes every object 22 added; legacy sends still work; a second rollback refuses; forward works again", async () => {
    await db.query("DELETE FROM public.verse_chat_operation_receipts; DELETE FROM public.verse_chat_messages WHERE client_operation_id IS NOT NULL;");
    const r = await settle(db.query(ROLLBACK));
    assert.equal(r.ok, true, r.message);
    assert.equal((await db.query("SELECT to_regclass('public.verse_chat_operation_receipts') IS NULL AND to_regclass('public.verse_chat_operation_tombstones') IS NULL AS gone")).rows[0].gone, true);
    assert.equal(await count("SELECT count(*) n FROM pg_attribute WHERE attrelid = 'public.verse_chat_messages'::regclass AND NOT attisdropped AND attname IN ('client_operation_id','client_request_hash','replaces_message_id')"), 0);
    assert.equal(await count("SELECT count(*) n FROM pg_proc WHERE proname IN ('verse_chat_operation_guard_v1','record_verse_chat_operation_v1','cancel_verse_chat_operation_v1')"), 0);
    const legacy = await settle(asService(a, "INSERT INTO public.verse_chat_messages (verse_type, channel_key, sender_subaccount_id, room_id, channel_id, content) VALUES ('self_verse','general',$1,5,7,'[sweep-test] after') RETURNING id", [PERSONA]));
    assert.equal(legacy.ok, true, legacy.message);
    const again = await settle(db.query(ROLLBACK));
    await db.query("ROLLBACK").catch(() => {});
    assert.equal(again.ok, false);
    const forward = await settle(db.query(MIGRATION));
    assert.equal(forward.ok, true, forward.message);
    const twice = await settle(db.query(MIGRATION));
    await db.query("ROLLBACK").catch(() => {});
    assert.equal(twice.ok, false); assert.match(twice.message, /already applied/);
  });
} finally {
  for (const c of clients) { await c.query("ROLLBACK").catch(() => {}); await c.end().catch(() => {}); }
  await box.stop();
}
process.stdout.write(failures ? `\nverseChatOperations.pgproof: ${failures} FAILED\n` : "\nverseChatOperations.pgproof: all checks passed\n");
process.exit(failures ? 1 : 0);
