// PLATFORM-SWEEP migration 25 (release 2.2; review R4, PS-FUNC-API-726): Channel Hub receipt tombstones on a
// disposable postgres:17 with the EXACT migration and rollback files. Stand-ins carry the real column names of
// channel_hub_send_receipts and account_deletion_requests; send_fixture_v1 does what the real send function does with
// the receipt (an existing receipt is a replay; otherwise write the message and its receipt in one transaction).
// No production connection, no content beyond fixture text.
//
//   node tests/hubReceiptTombstones.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-11-01_25_hub_receipt_tombstones.sql");
const ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-01_25_hub_receipt_tombstones.rollback.sql");
const A1 = "11111111-1111-4111-8111-111111111111", A2 = "22222222-2222-4222-8222-222222222222", A3 = "33333333-3333-4333-8333-333333333333";

const box = await startDisposablePostgres("hub-receipt-tombstones", { image: "postgres:17" });
const clients = Array.from({ length: 3 }, () => new pg.Client({ connectionString: box.connectionString }));
const [db, a, b] = clients;
let failures = 0;
async function step(name, run) {
  try { await run(); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const settle = (p) => p.then((r) => ({ ok: true, r }), (e) => ({ ok: false, code: e.code, message: e.message }));
const send = (client, action, text = "[sweep-test] text-only") =>
  client.query("SELECT public.send_fixture_v1(30, 140, $1::uuid, $2) AS r", [action, text]).then((r) => r.rows[0].r);
const count = async (table, where = "true") => Number((await db.query(`SELECT count(*) n FROM public.${table} WHERE ${where}`)).rows[0].n);
async function waitForLock(pid) {
  for (let i = 0; i < 300; i += 1) {
    if ((await db.query("SELECT EXISTS (SELECT 1 FROM pg_locks WHERE pid = $1 AND NOT granted) w", [pid])).rows[0].w) return true;
    await new Promise((x) => setTimeout(x, 10));
  }
  return false;
}
// The status read the API does (sendReceiptLookup.js, contract .3), as SQL: receipt, else tombstone, else nothing,
// and nothing is UNKNOWN (absence is never proof: review R4 round 2). A contract-following recovery replays only when
// exactReplayAllowed, which is now never.
const status = async (action) => {
  if (await count("channel_hub_send_receipts", `actor_user_id = 30 AND verse_id = 140 AND action_id = '${action}'`)) return "committed";
  if (await count("channel_hub_send_receipt_tombstones", `actor_user_id = 30 AND verse_id = 140 AND action_id = '${action}'`)) return "committed_unavailable";
  return "unknown";
};
const recover = async (client, action) => ((await status(action)) === "not_received" ? send(client, action) : "kept");
const LEGACY = "44444444-4444-4444-8444-444444444444", NEVER = "55555555-5555-4555-8555-555555555555";

try {
  for (const c of clients) await c.connect();
  await db.query(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.messages_fixture (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content text NOT NULL);
    CREATE TABLE public.channel_hub_send_receipts (
      actor_user_id bigint NOT NULL, verse_id bigint NOT NULL, action_id uuid NOT NULL, request_fingerprint text NOT NULL,
      room_id bigint NOT NULL, channel_id bigint NOT NULL, sender_subaccount_id bigint NOT NULL,
      message_id uuid NOT NULL REFERENCES public.messages_fixture(id) ON DELETE RESTRICT, created_at timestamptz NOT NULL,
      PRIMARY KEY (actor_user_id, verse_id, action_id), UNIQUE (message_id));
    CREATE TABLE public.account_deletion_requests (id bigserial PRIMARY KEY, cleanup_user_id bigint, status text NOT NULL);
    CREATE FUNCTION public.send_fixture_v1(p_actor bigint, p_verse bigint, p_action uuid, p_text text) RETURNS text
    LANGUAGE plpgsql AS $$
    DECLARE m uuid;
    BEGIN
      IF EXISTS (SELECT 1 FROM public.channel_hub_send_receipts WHERE actor_user_id = p_actor AND verse_id = p_verse AND action_id = p_action) THEN
        RETURN 'replayed';
      END IF;
      INSERT INTO public.messages_fixture (content) VALUES (p_text) RETURNING id INTO m;
      INSERT INTO public.channel_hub_send_receipts VALUES (p_actor, p_verse, p_action, repeat('a', 64), 61, 71, 900, m, now());
      RETURN 'created';
    END $$;
    -- what deleting a message does (2026-09-13_protected_conversations.sql): the receipt, then the message
    CREATE FUNCTION public.delete_message_fixture_v1(p_action uuid) RETURNS void LANGUAGE plpgsql AS $$
    DECLARE m uuid;
    BEGIN
      SELECT message_id INTO m FROM public.channel_hub_send_receipts WHERE action_id = p_action;
      DELETE FROM public.channel_hub_send_receipts WHERE message_id = m;
      DELETE FROM public.messages_fixture WHERE id = m;
    END $$;`);

  await step("rollout, before migration 25: a text-only send is committed, its response lost, and its message deleted from another session (no tombstone yet)", async () => {
    assert.equal(await send(a, LEGACY), "created");
    await b.query("SELECT public.delete_message_fixture_v1($1)", [LEGACY]);
    assert.equal(await count("channel_hub_send_receipts", `action_id = '${LEGACY}'`), 0);
  });

  await step("apply: RLS table with SELECT for service_role only; both triggers on channel_hub_send_receipts; no API role can call the functions", async () => {
    await db.query(MIGRATION);
    assert.equal((await db.query("SELECT relrowsecurity r FROM pg_class WHERE oid = 'public.channel_hub_send_receipt_tombstones'::regclass")).rows[0].r, true);
    for (const [role, priv, want] of [["service_role", "SELECT", true], ["service_role", "INSERT", false], ["service_role", "DELETE", false], ["service_role", "UPDATE", false],
      ["anon", "SELECT", false], ["authenticated", "SELECT", false]]) {
      assert.equal((await db.query("SELECT has_table_privilege($1, 'public.channel_hub_send_receipt_tombstones', $2) v", [role, priv])).rows[0].v, want, `${role} ${priv}`);
    }
    const triggers = (await db.query("SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.channel_hub_send_receipts'::regclass AND NOT tgisinternal ORDER BY 1")).rows.map((r) => r.tgname);
    assert.deepEqual(triggers, ["channel_hub_send_receipt_tombstone", "channel_hub_send_receipt_tombstone_guard"]);
    for (const sig of ["public.channel_hub_receipt_tombstone_v1()", "public.channel_hub_receipt_tombstone_guard_v1()", "public.channel_hub_receipt_lock_v1(bigint, bigint, uuid)"]) {
      for (const role of ["service_role", "anon", "authenticated"]) assert.equal((await db.query("SELECT has_function_privilege($1, $2, 'EXECUTE') v", [role, sig])).rows[0].v, false, `${role} ${sig}`);
    }
  });

  await step("lost response, deletion from another session, status, attempted replay (text-only): committed, then committed_unavailable, and the replay writes NOTHING", async () => {
    assert.equal(await send(a, A1), "created");
    assert.equal(await send(a, A1), "replayed", "a replay before the deletion is the same message");
    assert.equal(await status(A1), "committed");
    await b.query("SELECT public.delete_message_fixture_v1($1)", [A1]);
    const tomb = (await db.query("SELECT * FROM public.channel_hub_send_receipt_tombstones WHERE action_id = $1", [A1])).rows[0];
    assert.deepEqual([tomb.actor_user_id, tomb.verse_id, tomb.room_id, tomb.channel_id, tomb.sender_subaccount_id].map(Number), [30, 140, 61, 71, 900]);
    assert.ok(!("message_id" in tomb) && !("content" in tomb), "no message id, no content");
    assert.equal(await status(A1), "committed_unavailable");
    const messagesBefore = await count("messages_fixture");
    const replay = await settle(send(a, A1));
    assert.equal(replay.ok, false); assert.equal(replay.code, "R4A04"); assert.match(replay.message, /channel_hub_send_committed_unavailable/);
    assert.equal(await count("messages_fixture"), messagesBefore, "the deleted text is not recreated");
    assert.equal(await count("channel_hub_send_receipts", `action_id = '${A1}'`), 0);
  });

  await step("rollout, after migration 25: the pre-migration deletion is UNKNOWN (no tombstone exists for it), and the recovery writes nothing", async () => {
    assert.equal(await count("channel_hub_send_receipt_tombstones", `action_id = '${LEGACY}'`), 0, "the new table starts empty");
    assert.equal(await status(LEGACY), "unknown");
    const messages = await count("messages_fixture");
    assert.equal(await recover(a, LEGACY), "kept");
    assert.equal(await count("messages_fixture"), messages, "the deleted text is not recreated");
    assert.equal(await count("channel_hub_send_receipts", `action_id = '${LEGACY}'`), 0);
  });

  await step("control: a genuinely new action the server never saw is unknown too (no false proof either way)", async () => {
    assert.equal(await status(NEVER), "unknown");
    assert.equal(await recover(a, NEVER), "kept");
  });

  await step("another action is unaffected, and an action never sent is unknown (absence is never proof)", async () => {
    assert.equal(await status(A2), "unknown");
    assert.equal(await send(a, A2), "created");
    assert.equal(await status(A2), "committed");
  });

  await step("an account in its purge leaves no tombstone (nobody is left to ask; the manifest purges older ones)", async () => {
    await db.query("INSERT INTO public.account_deletion_requests (cleanup_user_id, status) VALUES (30, 'purging')");
    await b.query("SELECT public.delete_message_fixture_v1($1)", [A2]);
    assert.equal(await count("channel_hub_send_receipt_tombstones", `action_id = '${A2}'`), 0);
    await db.query("DELETE FROM public.account_deletion_requests");
  });

  async function race(label) {
    assert.equal(await send(a, A3), "created");
    await b.query("BEGIN");
    await b.query("SELECT public.delete_message_fixture_v1($1)", [A3]); // holds the lock and the uncommitted tombstone
    const pid = (await a.query("SELECT pg_backend_pid() p")).rows[0].p;
    // A replay that writes a new message and its receipt in one statement (no pre-read): the case only the guard stops.
    const replay = settle(a.query(`WITH m AS (INSERT INTO public.messages_fixture (content) VALUES ('[sweep-test] replay') RETURNING id)
      INSERT INTO public.channel_hub_send_receipts SELECT 30, 140, $1::uuid, repeat('a', 64), 61, 71, 900, m.id, now() FROM m`, [A3]));
    const waited = await waitForLock(pid);
    await b.query("COMMIT");
    const out = await replay;
    await db.query("DELETE FROM public.channel_hub_send_receipts WHERE action_id = $1", [A3]).catch(() => {});
    await db.query("DELETE FROM public.channel_hub_send_receipt_tombstones WHERE action_id = $1", [A3]);
    return { waited, out, label };
  }

  await step("a replay racing the deletion waits on the action lock, then sees the tombstone and is refused; without the lock (negative control) it recreates the receipt", async () => {
    const locked = await race("locked");
    assert.equal(locked.waited, true, "the replay waits for the deletion");
    assert.equal(locked.out.ok, false); assert.equal(locked.out.code, "R4A04");
    await db.query(`CREATE OR REPLACE FUNCTION public.channel_hub_receipt_tombstone_guard_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
      BEGIN
        IF EXISTS (SELECT 1 FROM public.channel_hub_send_receipt_tombstones t WHERE t.actor_user_id = NEW.actor_user_id AND t.verse_id = NEW.verse_id AND t.action_id = NEW.action_id) THEN
          RAISE EXCEPTION 'channel_hub_send_committed_unavailable' USING ERRCODE = 'R4A04';
        END IF;
        RETURN NEW;
      END $$`);
    await db.query(`CREATE OR REPLACE FUNCTION public.channel_hub_receipt_tombstone_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
      BEGIN
        INSERT INTO public.channel_hub_send_receipt_tombstones (actor_user_id, verse_id, action_id, room_id, channel_id, sender_subaccount_id, receipt_created_at)
        VALUES (OLD.actor_user_id, OLD.verse_id, OLD.action_id, OLD.room_id, OLD.channel_id, OLD.sender_subaccount_id, OLD.created_at) ON CONFLICT DO NOTHING;
        RETURN OLD;
      END $$`);
    const unlocked = await race("unlocked");
    assert.equal(unlocked.out.ok, true, "control: without the lock the racing replay recreates a receipt for a deleted send");
  });

  await step("rollback refuses while a tombstone exists; with none it removes everything and leaves channel_hub_send_receipts as it was; forward works again", async () => {
    await db.query("DROP TRIGGER channel_hub_send_receipt_tombstone_guard ON public.channel_hub_send_receipts; DROP TRIGGER channel_hub_send_receipt_tombstone ON public.channel_hub_send_receipts; DROP FUNCTION public.channel_hub_receipt_tombstone_guard_v1(); DROP FUNCTION public.channel_hub_receipt_tombstone_v1(); DROP FUNCTION public.channel_hub_receipt_lock_v1(bigint, bigint, uuid); DROP TABLE public.channel_hub_send_receipt_tombstones;");
    await db.query(MIGRATION); // the exact files again, after the control's replaced functions
    assert.equal(await send(a, A2), "created");
    await b.query("SELECT public.delete_message_fixture_v1($1)", [A2]);
    let r = await settle(db.query(ROLLBACK)); await db.query("ROLLBACK").catch(() => {});
    assert.equal(r.ok, false); assert.match(r.message, /tombstones exist/);
    await db.query("DELETE FROM public.channel_hub_send_receipt_tombstones");
    const receiptsBefore = await count("channel_hub_send_receipts");
    r = await settle(db.query(ROLLBACK));
    assert.equal(r.ok, true, r.message);
    assert.equal((await db.query("SELECT to_regclass('public.channel_hub_send_receipt_tombstones') IS NULL g")).rows[0].g, true);
    assert.equal(Number((await db.query("SELECT count(*) n FROM pg_trigger WHERE tgrelid = 'public.channel_hub_send_receipts'::regclass AND NOT tgisinternal")).rows[0].n), 0);
    assert.equal(await count("channel_hub_send_receipts"), receiptsBefore);
    const forward = await settle(db.query(MIGRATION));
    assert.equal(forward.ok, true, forward.message);
    const twice = await settle(db.query(MIGRATION)); await db.query("ROLLBACK").catch(() => {});
    assert.equal(twice.ok, false); assert.match(twice.message, /already exists/);
  });
} finally {
  for (const c of clients) { await c.query("ROLLBACK").catch(() => {}); await c.end().catch(() => {}); }
  await box.stop();
}
process.stdout.write(failures ? `\nhubReceiptTombstones.pgproof: ${failures} FAILED\n` : "\nhubReceiptTombstones.pgproof: all checks passed\n");
process.exit(failures ? 1 : 0);
