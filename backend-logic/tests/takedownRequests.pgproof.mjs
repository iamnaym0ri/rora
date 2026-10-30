// PS-SAFE-API-012: migration 06 (takedown_requests) on a disposable PostgreSQL 17.
//
//   node tests/takedownRequests.pgproof.mjs          (docker, image postgres:17)
//
// Through the API's runtime role (SET ROLE service_role; the D-066 read for the
// new table): the database fixes the 48-hour clock whatever the caller sends;
// identity, payload and clock never change after receipt; the bounds hold for
// NULL and wrong JSON types; one notice per client request id; no DELETE; anon
// and authenticated have nothing; the rollback refuses while a notice exists.
// The proof roles mirror the live attributes read on 29 Oct
// (evidence/catalog/d2-takedown-prereq-results.json): service_role BYPASSRLS,
// anon and authenticated not.

import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const MIGRATION = readFileSync(new URL("../scripts/sql/PLATFORM_SWEEP_2026-10-29_06_takedown_requests.sql", import.meta.url), "utf8");
const ROLLBACK = readFileSync(new URL("../scripts/sql/PLATFORM_SWEEP_2026-10-29_06_takedown_requests.rollback.sql", import.meta.url), "utf8");
const box = await startDisposablePostgres("takedown", { image: "postgres:17" });
const db = new pg.Client({ connectionString: box.connectionString });
const checks = [];
let failures = 0;
const H = "a".repeat(64);
try {
  await db.connect();
  const one = async (t, p = []) => (await db.query(t, p)).rows[0];
  async function check(name, run) {
    await db.query("SAVEPOINT c");
    try { await run(); await db.query("ROLLBACK TO SAVEPOINT c"); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
    catch (e) { await db.query("ROLLBACK TO SAVEPOINT c"); failures += 1; checks.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
  }
  async function refused(text, params, pattern) {
    await db.query("SAVEPOINT r");
    let error = null;
    try { await db.query(text, params); } catch (e) { error = e; }
    await db.query("ROLLBACK TO SAVEPOINT r");
    assert.ok(error, `expected refusal ${pattern}`); assert.match(String(error.message), pattern, error.message);
  }
  await db.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END $$;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.privileged_accounts (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
    -- The two existing tables the copy-lookup indexes are built on (live shape, columns used).
    CREATE TABLE public.media_upload_stages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), object_id uuid, bucket text NOT NULL, object_key text NOT NULL, sha256 text NOT NULL, UNIQUE (bucket, object_key));
    CREATE TABLE public.channel_hub_message_attachments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), message_id bigint, sha256 text NOT NULL);`);
  await db.query(MIGRATION);
  await db.query("BEGIN");
  await db.query("SET LOCAL ROLE service_role");
  const insert = (over = {}) => {
    const row = { reference: "TD-ABCDEFGH23", client_request_id: randomUUID(), request_sha256: H, requester_role: "depicted_person",
      signature_name: "Sweep Test Person", contact_email: "sweep-test@example.test", content_locations: JSON.stringify(["https://x.test/1"]),
      description: "[sweep-test] benign", good_faith_statement_version: "takedown-good-faith-2026-10-29.1", good_faith_confirmed: true, ...over };
    const cols = Object.keys(row);
    return [`INSERT INTO takedown_requests(${cols.join(",")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(",")}) RETURNING *`, Object.values(row)];
  };

  await check("the database fixes the clock: due = received + 48h, whatever the caller sent", async () => {
    const [t, p] = insert({ received_at: "2000-01-01T00:00:00Z", due_at: "2000-01-01T00:00:00Z" });
    const r = await one(t, p);
    assert.ok(Date.now() - Date.parse(r.received_at) < 60_000, "received_at is now, not the caller's");
    assert.equal(Date.parse(r.due_at) - Date.parse(r.received_at), 48 * 3600e3);
    assert.equal(r.status, "received");
  });
  await check("identity, payload and clock are immutable; review fields move; closing needs decided_at", async () => {
    const [t, p] = insert(); const r = await one(t, p);
    for (const [col, val] of [["due_at", "2099-01-01T00:00:00Z"], ["received_at", "2000-01-01T00:00:00Z"], ["contact_email", "x@y.test"],
      ["content_locations", JSON.stringify(["changed"])], ["description", "changed"], ["reference", "TD-ZZZZZZZZZZ"], ["request_sha256", "b".repeat(64)]]) {
      await refused(`UPDATE takedown_requests SET ${col}=$1 WHERE id=$2`, [val, r.id], /takedown_request_record_immutable/);
    }
    await db.query(`UPDATE takedown_requests SET status='in_review' WHERE id=$1`, [r.id]);
    await refused(`UPDATE takedown_requests SET status='removed' WHERE id=$1`, [r.id], /decided_pair/);
    await db.query(`UPDATE takedown_requests SET status='removed', decided_at=now(), decision_note='done' WHERE id=$1`, [r.id]);
    await refused(`UPDATE takedown_requests SET decided_at=NULL WHERE id=$1`, [r.id], /decided_pair/);
  });
  await check("bounds hold for NULL, empty, over-size and wrong JSON types", async () => {
    const bad = [
      [{ content_locations: "[]" }, /content_locations/], [{ content_locations: JSON.stringify(Array(21).fill("x")) }, /content_locations/],
      [{ content_locations: "{}" }, /content_locations/], [{ content_locations: '"x"' }, /content_locations/], [{ content_locations: null }, /null value/],
      [{ good_faith_confirmed: false }, /good_faith_confirmed/], [{ good_faith_confirmed: null }, /null value/],
      [{ contact_email: "no-at-sign" }, /contact_email/], [{ signature_name: " " }, /signature_name/], [{ description: "" }, /description/],
      [{ reference: "TD-abc" }, /reference/], [{ reference: "TD-ABCDEFGHI1" }, /reference/], [{ request_sha256: "x" }, /request_sha256/],
      [{ requester_role: "someone" }, /requester_role/], [{ contact_phone: "1" }, /contact_phone/],
    ];
    for (const [over, pattern] of bad) { const [t, p] = insert(over); await refused(t, p, pattern); }
  });
  await check("one notice per client request id and per reference (unique, 23505)", async () => {
    const id = randomUUID();
    const [t, p] = insert({ client_request_id: id, reference: "TD-ABCDEFGH24" }); await one(t, p);
    const [t2, p2] = insert({ client_request_id: id, reference: "TD-ABCDEFGH25" });
    await refused(t2, p2, /duplicate key|unique/);
    const [t3, p3] = insert({ reference: "TD-ABCDEFGH24" });
    await refused(t3, p3, /duplicate key|unique/);
  });
  await check("the removal record is written once with the removed decision, then frozen", async () => {
    const [t, p] = insert({ reference: "TD-ABCDEFGH32" });
    const r = await one(t, p);
    await refused("UPDATE takedown_requests SET removal_record='{\"subjects\":[]}' WHERE id=$1", [r.id], /takedown_removal_record_requires_removed/);
    await refused("UPDATE takedown_requests SET status='removed', decided_at=now(), removal_record='[1]' WHERE id=$1", [r.id], /takedown_requests_removal_record_check/);
    await db.query("UPDATE takedown_requests SET status='removed', decided_at=now(), decision_note='done', removal_record='{\"subjects\":[{\"via\":\"named\"}]}' WHERE id=$1", [r.id]);
    await refused("UPDATE takedown_requests SET removal_record='{\"subjects\":[]}' WHERE id=$1", [r.id], /takedown_request_record_immutable/);
    await refused("UPDATE takedown_requests SET removal_record=NULL WHERE id=$1", [r.id], /takedown_request_record_immutable/);
    assert.equal((await one("SELECT removal_record->'subjects'->0->>'via' v FROM takedown_requests WHERE id=$1", [r.id])).v, "named");
  });

  await check("the copy-lookup indexes exist on the admission-hash columns", async () => {
    const rows = (await db.query(`SELECT indexname, indexdef FROM pg_indexes WHERE indexname IN ('media_upload_stages_sha256_object_idx','channel_hub_message_attachments_sha256_idx') ORDER BY 1`)).rows;
    assert.equal(rows.length, 2);
    assert.match(rows[1].indexdef, /\(sha256\) WHERE \(object_id IS NOT NULL\)/);
  });

  await check("D-066 runtime read: the API role reads the table; it cannot DELETE; anon and authenticated have nothing", async () => {
    const [t, p] = insert({ reference: "TD-ABCDEFGH26" }); await one(t, p);
    const n = Number((await one(`SELECT count(*) n FROM takedown_requests WHERE reference='TD-ABCDEFGH26'`)).n);
    assert.equal(n, 1);
    await refused(`DELETE FROM takedown_requests`, [], /permission denied/);
    await db.query("RESET ROLE");
    for (const role of ["anon", "authenticated"]) {
      await db.query(`SET LOCAL ROLE ${role}`);
      await refused(`SELECT count(*) FROM takedown_requests`, [], /permission denied/);
      await db.query("RESET ROLE");
    }
    await db.query("SET LOCAL ROLE service_role");
  });
  await db.query("ROLLBACK");

  // Rollback file: refuses while a notice exists, drops cleanly when empty.
  await db.query(`INSERT INTO takedown_requests(reference,client_request_id,request_sha256,requester_role,signature_name,contact_email,content_locations,description,good_faith_statement_version,good_faith_confirmed)
    VALUES ('TD-ABCDEFGH27',$1,$2,'depicted_person','Sweep Test','a@b.test','["x"]','d','v',true)`, [randomUUID(), H]);
  let refusedRollback = false;
  try { await db.query(ROLLBACK); } catch (e) { refusedRollback = /takedown_requests_not_empty/.test(e.message); await db.query("ROLLBACK").catch(() => {}); }
  const stillThere = (await one(`SELECT to_regclass('public.takedown_requests') t`)).t;
  if (refusedRollback && stillThere) { checks.push({ name: "rollback refuses while a notice exists", ok: true }); process.stdout.write("PASS rollback refuses while a notice exists\n"); }
  else { failures += 1; checks.push({ name: "rollback refuses while a notice exists", ok: false }); process.stdout.write("FAIL rollback refusal\n"); }
  await db.query("ALTER TABLE takedown_requests DISABLE TRIGGER takedown_requests_clock");
  await db.query("TRUNCATE takedown_requests");
  await db.query(ROLLBACK);
  const gone = (await one(`SELECT to_regclass('public.takedown_requests') t, (SELECT count(*) FROM pg_proc WHERE proname='takedown_requests_clock_v1') f,
    (SELECT count(*) FROM pg_indexes WHERE indexname IN ('media_upload_stages_sha256_object_idx','channel_hub_message_attachments_sha256_idx')) i,
    to_regclass('public.media_upload_stages') s`));
  if (!gone.t && Number(gone.f) === 0 && Number(gone.i) === 0 && gone.s) { checks.push({ name: "rollback drops the empty table, its trigger function and the two indexes (the indexed tables stay)", ok: true }); process.stdout.write("PASS rollback drops the empty table, its trigger function and the two indexes (the indexed tables stay)\n"); }
  else { failures += 1; checks.push({ name: "rollback drop", ok: false }); process.stdout.write("FAIL rollback drop\n"); }
} finally {
  await db.end().catch(() => {});
  box.stop();
}
const receipt = { proof: "takedownRequests.pgproof", image: "postgres:17", at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, failed: failures, checks };
if (process.env.PROOF_RECEIPT) writeFileSync(process.env.PROOF_RECEIPT, JSON.stringify(receipt, null, 1) + "\n");
process.stdout.write(`${receipt.passed} passed, ${failures} failed\n`);
process.exitCode = failures ? 1 : 0;
