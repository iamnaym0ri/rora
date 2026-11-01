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
import { startDisposablePostgres } from "/Users/josh/Projects/rora-main-b4/.b6-builds/review-9c0e35bd/backend-logic/tests/helpers/disposablePostgres.mjs";

const SQL = (name) => readFileSync(new URL(`/Users/josh/Projects/rora-main-b4/.b6-builds/review-9c0e35bd/backend-logic/scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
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
// The status read the API does (sendReceiptLookup.js), as SQL: receipt, else tombstone, else nothing.
const status = async (action) => {
  if (await count("channel_hub_send_receipts", `actor_user_id = 30 AND verse_id = 140 AND action_id = '${action}'`)) return "committed";
  if (await count("channel_hub_send_receipt_tombstones", `actor_user_id = 30 AND verse_id = 140 AND action_id = '${action}'`)) return "committed_unavailable";
  return "not_received";
};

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

  await step("REPRO R4 rollout: pre-migration committed then deleted action is falsely absent after migration25, and replay writes a new message", async () => {
    const legacy = "44444444-4444-4444-8444-444444444444";
    assert.equal(await send(a, legacy), "created");
    await b.query("SELECT public.delete_message_fixture_v1($1)", [legacy]);
    assert.equal(await count("channel_hub_send_receipts", `action_id = '${legacy}'`), 0);
    await db.query(MIGRATION);
    assert.equal(await status(legacy), "not_received");
    const before = await count("messages_fixture");
    assert.equal(await send(a, legacy), "created");
    assert.equal(await count("messages_fixture"), before + 1);
    // Control: deletion after migration produces durable terminal evidence and refuses the same action.
    await b.query("SELECT public.delete_message_fixture_v1($1)", [legacy]);
    assert.equal(await status(legacy), "committed_unavailable");
    const refused = await settle(send(a, legacy));
    assert.equal(refused.ok, false); assert.equal(refused.code, "R4A04");
    await db.query("SET ROLE service_role");
    assert.equal(Number((await db.query("SELECT count(*) n FROM public.channel_hub_send_receipt_tombstones")).rows[0].n), 1);
    await db.query("RESET ROLE");
  });
} finally {
  for (const c of clients) { await c.query("ROLLBACK").catch(() => {}); await c.end().catch(() => {}); }
  await box.stop();
}
process.stdout.write(failures ? `\nhubReceiptTombstones.pgproof: ${failures} FAILED\n` : "\nhubReceiptTombstones.pgproof: all checks passed\n");
process.exit(failures ? 1 : 0);
