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
  await db.query(MIGRATION); // idempotent
  const ACTOR = (await db.query(`INSERT INTO privileged_accounts DEFAULT VALUES RETURNING id`)).rows[0].id;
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
    await refused(`UPDATE takedown_requests SET status='invalid' WHERE id=$1`, [r.id], /decided_pair/);
    await db.query(`UPDATE takedown_requests SET status='invalid', decided_at=now(), decision_note='done' WHERE id=$1`, [r.id]);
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
  const run = (ref, complete, record, note = "[sweep-test] removed") => one(`SELECT * FROM record_takedown_removal_v1($1, $2, $3, $4::jsonb, $5)`, [ref, ACTOR, complete, JSON.stringify(record), note]);
  const done = { namedOutstanding: 0, copiesOutstanding: 0, copiesTruncated: false, scanLimited: false, subjects: [{ via: "named" }] };
  await check("#1377 R3: `removed` only through a complete removal run; an incomplete run is kept and the notice stays open (in_review) with its deadline", async () => {
    const [t, p] = insert({ reference: "TD-ABCDEFGH32" });
    const r = await one(t, p);
    await refused("UPDATE takedown_requests SET removal_record='{\"subjects\":[]}' WHERE id=$1", [r.id], /takedown_removal_record_requires_removed/);
    await refused("UPDATE takedown_requests SET status='removed', decided_at=now(), decision_note='done', removal_record='{\"subjects\":[]}' WHERE id=$1", [r.id], /takedown_removed_requires_complete_run/);
    const first = await run("TD-ABCDEFGH32", false, { ...done, copiesOutstanding: 4 });
    assert.deepEqual([first.outcome, first.run_number, first.status, first.decided_at], ["open", 1, "in_review", null]);
    const open = await one("SELECT status, decided_at, removal_record, due_at FROM takedown_requests WHERE id=$1", [r.id]);
    assert.deepEqual([open.status, open.decided_at, open.removal_record, String(open.due_at)], ["in_review", null, null, String(r.due_at)]);
    const second = await run("TD-ABCDEFGH32", false, { ...done, copiesTruncated: true });
    assert.deepEqual([second.outcome, second.run_number], ["open", 2]);
    const third = await run("TD-ABCDEFGH32", true, done);
    assert.deepEqual([third.outcome, third.run_number, third.status], ["removed", 3, "removed"]);
    const closed = await one("SELECT status, decided_by_account_id, decision_note, removal_record, due_at FROM takedown_requests WHERE id=$1", [r.id]);
    assert.deepEqual([closed.status, closed.decided_by_account_id, closed.decision_note, closed.removal_record.run, String(closed.due_at)], ["removed", ACTOR, "[sweep-test] removed", 3, String(r.due_at)]);
    assert.deepEqual((await db.query("SELECT run_number, complete FROM takedown_removal_runs WHERE request_id=$1 ORDER BY run_number", [r.id])).rows,
      [{ run_number: 1, complete: false }, { run_number: 2, complete: false }, { run_number: 3, complete: true }]);
    assert.equal((await run("TD-ABCDEFGH32", true, done)).outcome, "closed");
    assert.equal((await one("SELECT count(*)::int n FROM takedown_removal_runs WHERE request_id=$1", [r.id])).n, 3, "a closed notice records no further run");
    await refused("UPDATE takedown_requests SET removal_record='{\"subjects\":[]}' WHERE id=$1", [r.id], /takedown_request_record_immutable/);
    await refused("UPDATE takedown_requests SET removal_record=NULL WHERE id=$1", [r.id], /takedown_request_record_immutable/);
    assert.equal((await run("TD-NOTHERE222", false, done)).outcome, "not_found");
  });
  await check("#1377 R3: a run's `complete` must agree with its record: anything outstanding, truncated, cut short or missing can't be complete; a run with nothing outstanding can't be filed incomplete; closing needs a note", async () => {
    const [t, p] = insert({ reference: "TD-ABCDEFGH33" }); await one(t, p);
    for (const record of [{ ...done, copiesOutstanding: 1 }, { ...done, namedOutstanding: 1 }, { ...done, copiesTruncated: true }, { ...done, scanLimited: true },
      { subjects: [] }, { ...done, copiesOutstanding: "0" }, { ...done, scanLimited: null }]) {
      await refused(`SELECT * FROM record_takedown_removal_v1($1, $2, true, $3::jsonb, 'x')`, ["TD-ABCDEFGH33", ACTOR, JSON.stringify(record)], /takedown_removal_runs_complete/);
    }
    await refused(`SELECT * FROM record_takedown_removal_v1($1, $2, false, $3::jsonb, 'x')`, ["TD-ABCDEFGH33", ACTOR, JSON.stringify(done)], /takedown_removal_runs_complete/);
    await refused(`SELECT * FROM record_takedown_removal_v1($1, $2, true, $3::jsonb, ' ')`, ["TD-ABCDEFGH33", ACTOR, JSON.stringify(done)], /a note is required/);
    assert.equal((await one(`SELECT status FROM takedown_requests WHERE reference='TD-ABCDEFGH33'`)).status, "received");
  });
  await check("#1377 R3: removal runs are append-only: the API role can't update or delete them (no grant), and even the owner is refused by the trigger", async () => {
    const [t, p] = insert({ reference: "TD-ABCDEFGH34" }); await one(t, p);
    await run("TD-ABCDEFGH34", false, { ...done, copiesOutstanding: 2 });
    await refused(`UPDATE takedown_removal_runs SET complete = false`, [], /permission denied/);
    await refused(`DELETE FROM takedown_removal_runs`, [], /permission denied/);
    await db.query("RESET ROLE");
    await refused(`UPDATE takedown_removal_runs SET record = '{}'`, [], /takedown_removal_runs_append_only/);
    await refused(`DELETE FROM takedown_removal_runs`, [], /takedown_removal_runs_append_only/);
    for (const role of ["anon", "authenticated"]) {
      await db.query(`SET LOCAL ROLE ${role}`);
      await refused(`SELECT count(*) FROM takedown_removal_runs`, [], /permission denied/);
      await refused(`SELECT * FROM record_takedown_removal_v1('TD-ABCDEFGH34', '${ACTOR}', false, '{}'::jsonb, NULL)`, [], /permission denied/);
      await db.query("RESET ROLE");
    }
    await db.query("SET LOCAL ROLE service_role");
    assert.equal((await one(`SELECT count(*)::int n FROM takedown_removal_runs r JOIN takedown_requests t ON t.id = r.request_id WHERE t.reference = 'TD-ABCDEFGH34'`)).n, 1, "D-066: the API role reads its runs");
  });


  await check("REPRO R3 actual finder records: a later empty scan closes despite an earlier unresolved copy", async () => {
    const records=JSON.parse(readFileSync(new URL('../../docs/reports/platform-sweep-2026-10/server/evidence/r2-1377/reviewer-copy-runs.json',import.meta.url),'utf8'));
    const [text,params]=insert(); const notice=await one(text,params);
    assert.equal(records[0].copiesOutstanding,1); assert.equal(records[1].copiesOutstanding,0);
    assert.equal((await run(notice.reference,false,records[0])).outcome,'open');
    assert.equal((await run(notice.reference,true,records[1])).outcome,'removed');
    const runs=(await db.query('SELECT complete,record FROM takedown_removal_runs WHERE request_id=$1 ORDER BY run_number',[notice.id])).rows;
    assert.equal(runs.length,2); assert.equal(runs[0].record.subjects.find(s=>s.subjectId==='20').outcome,'failed');
    assert.equal(runs[1].record.subjects.some(s=>s.subjectId==='20'),false);
    assert.equal((await one('SELECT status FROM takedown_requests WHERE id=$1',[notice.id])).status,'removed');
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
  // A recorded removal run alone also keeps the tables (#1377 R3).
  await db.query("ALTER TABLE takedown_requests DISABLE TRIGGER takedown_requests_clock");
  await db.query(`SELECT * FROM record_takedown_removal_v1('TD-ABCDEFGH27', $1, false, '{"copiesOutstanding": 1}'::jsonb, NULL)`, [ACTOR]);
  // Fixture only: remove the notice under the run (its key dropped), so the rollback's run check is what refuses.
  let refusedRuns = false;
  await db.query("ALTER TABLE takedown_removal_runs DISABLE TRIGGER takedown_removal_runs_append_only");
  await db.query("ALTER TABLE takedown_removal_runs DROP CONSTRAINT takedown_removal_runs_request_id_fkey");
  await db.query("TRUNCATE takedown_requests");
  try { await db.query(ROLLBACK); } catch (e) { refusedRuns = /takedown_removal_runs_not_empty/.test(e.message); await db.query("ROLLBACK").catch(() => {}); }
  if (refusedRuns && (await one(`SELECT to_regclass('public.takedown_removal_runs') t`)).t) { checks.push({ name: "rollback refuses while a removal run exists", ok: true }); process.stdout.write("PASS rollback refuses while a removal run exists\n"); }
  else { failures += 1; checks.push({ name: "rollback refuses while a removal run exists", ok: false }); process.stdout.write("FAIL rollback refusal (runs)\n"); }
  await db.query("TRUNCATE takedown_removal_runs");
  await db.query(ROLLBACK);
  const gone = (await one(`SELECT to_regclass('public.takedown_requests') t, (SELECT count(*) FROM pg_proc WHERE proname IN ('takedown_requests_clock_v1', 'record_takedown_removal_v1', 'takedown_removal_runs_append_only_v1')) + (CASE WHEN to_regclass('public.takedown_removal_runs') IS NULL THEN 0 ELSE 1 END) f,
    (SELECT count(*) FROM pg_indexes WHERE indexname IN ('media_upload_stages_sha256_object_idx','channel_hub_message_attachments_sha256_idx')) i,
    to_regclass('public.media_upload_stages') s`));
  if (!gone.t && Number(gone.f) === 0 && Number(gone.i) === 0 && gone.s) { checks.push({ name: "rollback drops the empty tables, their functions and the two indexes (the indexed tables stay)", ok: true }); process.stdout.write("PASS rollback drops the empty tables, their functions and the two indexes (the indexed tables stay)\n"); }
  else { failures += 1; checks.push({ name: "rollback drop", ok: false }); process.stdout.write("FAIL rollback drop\n"); }
} finally {
  await db.end().catch(() => {});
  box.stop();
}
const receipt = { proof: "takedownRequests.pgproof", image: "postgres:17", at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, failed: failures, checks };
if (process.env.PROOF_RECEIPT) writeFileSync(process.env.PROOF_RECEIPT, JSON.stringify(receipt, null, 1) + "\n");
process.stdout.write(`${receipt.passed} passed, ${failures} failed\n`);
process.exitCode = failures ? 1 : 0;
