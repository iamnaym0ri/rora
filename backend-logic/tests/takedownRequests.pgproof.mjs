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
// iMac #1392 R3: a run closes only if it searched every stored hash, and the
// REAL service reads (detail, hashes) run through the PostgREST subset as
// service_role with a 333-row cap (db-max-rows) below their requested pages.

import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

// Timestamps as PostgREST answers them (ISO 8601 text with microseconds), so a keyset cursor round-trips exactly.
pg.types.setTypeParser(1184, (v) => v.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00"));
process.env.SUPABASE_URL = "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY = "proof";
const { getTakedownRequest, loadRemovalHashes, listTakedownRequests, planTakedownRemoval, recordTakedownRemoval } = await import("../roraArch/services/takedownRequestService.js");
const { findIdenticalCopies, removeTakedownContent } = await import("../moderationArch/privilege/takedownCopyRemoval.js");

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
    CREATE TABLE public.channel_hub_message_attachments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), message_id bigint, sha256 text NOT NULL);
    -- #1405: the tables the copy finder reads (live key shapes: the references' primary key is the keyset).
    CREATE TABLE public.owned_media_objects (id uuid PRIMARY KEY, bucket text NOT NULL, object_key text NOT NULL, deleted_at timestamptz);
    CREATE TABLE public.media_storage_references (bucket text NOT NULL, object_key text NOT NULL, source_table text NOT NULL, source_id text NOT NULL,
      active boolean NOT NULL DEFAULT true, PRIMARY KEY (bucket, object_key, source_table, source_id));
    CREATE TABLE public.moderation_subject_state (subject_type text NOT NULL, subject_id text NOT NULL, visibility_state text, PRIMARY KEY (subject_type, subject_id));
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.media_upload_stages, public.channel_hub_message_attachments, public.owned_media_objects,
      public.media_storage_references, public.moderation_subject_state TO service_role;`);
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
  const H2 = "b".repeat(64);
  const plan = (ref, hashes, items) => one(`SELECT * FROM plan_takedown_removal_v1($1, $2::text[], $3::jsonb)`, [ref, hashes, JSON.stringify(items)]);
  const record = (ref, settle, rec = { scanLimited: false, copiesTruncated: false }, note = "[sweep-test] removed") =>
    one(`SELECT * FROM record_takedown_removal_v1($1, $2, $3::jsonb, $4::jsonb, $5)`, [ref, ACTOR, JSON.stringify(rec), JSON.stringify(settle), note]);
  const items = [{ itemKey: "post:1", kind: "named", detail: { subjectType: "post", subjectId: "1" } }, { itemKey: "post:2", kind: "copy", detail: { subjectType: "post", subjectId: "2" } },
    { itemKey: "manual:verse_resources:r9", kind: "manual", detail: { sourceTable: "verse_resources", sourceId: "r9" } }];
  await check("#1377/#1387 R3: the work is recorded before removals; each run settles its items; `removed` only when the DATABASE counts nothing outstanding (a run claiming zero is not believed); the notice stays open (in_review) with its deadline until then", async () => {
    const [t, p] = insert({ reference: "TD-ABCDEFGH32" });
    const r = await one(t, p);
    await refused("UPDATE takedown_requests SET removal_record='{\"subjects\":[]}' WHERE id=$1", [r.id], /takedown_removal_record_requires_removed/);
    await refused("UPDATE takedown_requests SET status='removed', decided_at=now(), decision_note='done', removal_record='{\"subjects\":[]}' WHERE id=$1", [r.id], /takedown_removed_requires_complete_run/);
    const planned = await plan("TD-ABCDEFGH32", [H], items);
    assert.equal(planned.outcome, "planned");
    assert.deepEqual(planned.work.map((w) => [w.itemKey, w.state]), [["post:1", "outstanding"], ["post:2", "outstanding"], ["manual:verse_resources:r9", "outstanding"]]);
    const first = await record("TD-ABCDEFGH32", [{ itemKey: "post:1", state: "removed" }]);
    assert.deepEqual([first.outcome, first.run_number, first.status, first.named_outstanding, first.copies_outstanding], ["open", 1, "in_review", 0, 2]);
    // iMac #1387 closure reproduction: a later run that names nothing outstanding and claims zero is NOT complete: the durable work still owes post 2 and r9.
    const claim = await record("TD-ABCDEFGH32", [], { scanLimited: false, copiesTruncated: false, namedOutstanding: 0, copiesOutstanding: 0, complete: true });
    assert.deepEqual([claim.outcome, claim.copies_outstanding], ["open", 2]);
    assert.equal((await one("SELECT record->>'copiesOutstanding' c, complete FROM takedown_removal_runs WHERE request_id=$1 AND run_number=2", [r.id])).c, "2");
    // A replanned or different named list keeps every obligation (an item already recorded keeps its state).
    const again = await plan("TD-ABCDEFGH32", [H, H2], [{ itemKey: "post:7", kind: "named", detail: { subjectType: "post", subjectId: "7" } }, items[0]]);
    assert.deepEqual(again.work.map((w) => [w.itemKey, w.state]), [["post:1", "removed"], ["post:2", "outstanding"], ["manual:verse_resources:r9", "outstanding"], ["post:7", "outstanding"]]);
    assert.equal((await one("SELECT count(*)::int n FROM takedown_removal_hashes WHERE request_id=$1", [r.id])).n, 2);
    const three = await record("TD-ABCDEFGH32", [{ itemKey: "post:2", state: "gone", note: "no longer exists" }, { itemKey: "post:7", state: "withdrawn", note: "[sweep-test] not part of this notice" }]);
    assert.deepEqual([three.outcome, three.named_outstanding, three.copies_outstanding], ["open", 0, 1]);
    const open = await one("SELECT status, decided_at, removal_record, due_at FROM takedown_requests WHERE id=$1", [r.id]);
    assert.deepEqual([open.status, open.decided_at, open.removal_record, String(open.due_at)], ["in_review", null, null, String(r.due_at)]);
    // The cut-short scan: nothing outstanding after this settlement, but the scan didn't finish: still open.
    const cut = await record("TD-ABCDEFGH32", [{ itemKey: "manual:verse_resources:r9", state: "attested", note: "removed by hand (operator)" }], { scanLimited: true, copiesTruncated: false });
    assert.deepEqual([cut.outcome, cut.named_outstanding, cut.copies_outstanding], ["open", 0, 0]);
    await refused(`SELECT * FROM record_takedown_removal_v1($1, $2, '{"scanLimited": false, "imageHashes": 2}'::jsonb, '[]'::jsonb, ' ')`, ["TD-ABCDEFGH32", ACTOR], /a note is required/);
    const last = await record("TD-ABCDEFGH32", [], { scanLimited: false, copiesTruncated: false, imageHashes: 2 });
    assert.deepEqual([last.outcome, last.run_number, last.status], ["removed", 5, "removed"]);
    const closed = await one("SELECT status, decided_by_account_id, decision_note, removal_record, due_at FROM takedown_requests WHERE id=$1", [r.id]);
    assert.deepEqual([closed.status, closed.decided_by_account_id, closed.decision_note, closed.removal_record.run, closed.removal_record.complete, closed.removal_record.storedHashes, String(closed.due_at)],
      ["removed", ACTOR, "[sweep-test] removed", 5, true, 2, String(r.due_at)]);
    assert.deepEqual((await db.query("SELECT run_number, complete FROM takedown_removal_runs WHERE request_id=$1 ORDER BY run_number", [r.id])).rows.map((x) => [x.run_number, x.complete]),
      [[1, false], [2, false], [3, false], [4, false], [5, true]]);
    assert.equal((await record("TD-ABCDEFGH32", [])).outcome, "closed");
    assert.equal((await plan("TD-ABCDEFGH32", [], [])).outcome, "closed");
    assert.equal((await one("SELECT count(*)::int n FROM takedown_removal_runs WHERE request_id=$1", [r.id])).n, 5, "a closed notice records no further run");
    await refused("UPDATE takedown_requests SET removal_record='{\"subjects\":[]}' WHERE id=$1", [r.id], /takedown_request_record_immutable/);
    assert.equal((await record("TD-NOTHERE222", [])).outcome, "not_found");
  });
  await check("#1387 R3: settlement rules: only planned items; a known state; a withdrawal carries its reason; a settled item never changes; an interrupted run (planned, never recorded) leaves its items outstanding", async () => {
    const [t, p] = insert({ reference: "TD-ABCDEFGH33" }); const r = await one(t, p);
    await plan("TD-ABCDEFGH33", [H], items);
    await refused(`SELECT * FROM record_takedown_removal_v1('TD-ABCDEFGH33', $1, '{"scanLimited": false}'::jsonb, '[{"itemKey": "post:99", "state": "removed"}]'::jsonb, 'x')`, [ACTOR], /never planned/);
    await refused(`SELECT * FROM record_takedown_removal_v1('TD-ABCDEFGH33', $1, '{"scanLimited": false}'::jsonb, '[{"itemKey": "post:1"}]'::jsonb, 'x')`, [ACTOR], /unknown settlement/);
    await refused(`SELECT * FROM record_takedown_removal_v1('TD-ABCDEFGH33', $1, '{"scanLimited": false}'::jsonb, '[{"itemKey": "post:1", "state": "withdrawn"}]'::jsonb, 'x')`, [ACTOR], /takedown_removal_work_withdrawn/);
    await refused(`SELECT * FROM plan_takedown_removal_v1('TD-ABCDEFGH33', ARRAY['not-a-hash'], '[]'::jsonb)`, [], /sha256_check|check constraint/);
    await refused(`SELECT * FROM plan_takedown_removal_v1('TD-ABCDEFGH33', '{}', '[{"itemKey": "post 1", "kind": "named", "detail": {}}]'::jsonb)`, [], /item_key_check|check constraint/);
    assert.equal((await one("SELECT count(*)::int n FROM takedown_removal_runs WHERE request_id=$1", [r.id])).n, 0, "refusals record nothing");
    assert.deepEqual((await db.query("SELECT state FROM takedown_removal_work WHERE request_id=$1 ORDER BY item_key", [r.id])).rows.map((x) => x.state), ["outstanding", "outstanding", "outstanding"]);
    await record("TD-ABCDEFGH33", [{ itemKey: "post:1", state: "removed" }, { itemKey: "post:1", state: "gone" }]);
    assert.equal((await one("SELECT state FROM takedown_removal_work WHERE request_id=$1 AND item_key='post:1'", [r.id])).state, "removed", "the first settlement stands");
    await db.query("RESET ROLE");
    await refused(`UPDATE takedown_removal_work SET state='outstanding', settled_run=NULL, settled_at=NULL, settled_by=NULL WHERE item_key='post:1'`, [], /takedown_removal_work_settles_once/);
    await refused(`DELETE FROM takedown_removal_work WHERE item_key='post:2'`, [], /takedown_removal_work_append_only/);
    await refused(`DELETE FROM takedown_removal_hashes`, [], /takedown_removal_work_append_only/);
    await refused(`INSERT INTO takedown_removal_runs (request_id, run_number, actor_account_id, complete, record) VALUES ($1, 9, $2, true, '{"namedOutstanding": 1}')`, [r.id, ACTOR], /takedown_removal_runs_complete/);
    await db.query("SET LOCAL ROLE service_role");
  });
  await check("#1387 R3: runs, hashes and work are written only by the functions: the API role reads them (D-066) but can't insert, update or delete; anon and authenticated get nothing", async () => {
    const [t, p] = insert({ reference: "TD-ABCDEFGH34" }); const r = await one(t, p);
    await plan("TD-ABCDEFGH34", [H], items);
    await record("TD-ABCDEFGH34", [{ itemKey: "post:1", state: "removed" }]);
    for (const table of ["takedown_removal_runs", "takedown_removal_hashes", "takedown_removal_work"]) {
      assert.ok(Number((await one(`SELECT count(*) n FROM ${table} WHERE request_id=$1`, [r.id])).n) >= 1, `D-066 read ${table}`);
      await refused(`DELETE FROM ${table}`, [], /permission denied/);
      await refused(`UPDATE ${table} SET request_id = request_id`, [], /permission denied/);
    }
    await refused(`INSERT INTO takedown_removal_runs (request_id, run_number, actor_account_id, complete, record) VALUES ($1, 9, $2, false, '{}')`, [r.id, ACTOR], /permission denied/);
    await refused(`INSERT INTO takedown_removal_work (request_id, item_key, kind, detail) VALUES ($1, 'post:5', 'copy', '{}')`, [r.id], /permission denied/);
    await db.query("RESET ROLE");
    await refused(`UPDATE takedown_removal_runs SET record = '{}'`, [], /takedown_removal_runs_append_only/);
    await refused(`DELETE FROM takedown_removal_runs`, [], /takedown_removal_runs_append_only/);
    for (const role of ["anon", "authenticated"]) {
      await db.query(`SET LOCAL ROLE ${role}`);
      for (const table of ["takedown_removal_runs", "takedown_removal_hashes", "takedown_removal_work"]) await refused(`SELECT count(*) FROM ${table}`, [], /permission denied/);
      await refused(`SELECT * FROM plan_takedown_removal_v1('TD-ABCDEFGH34', '{}', '[]'::jsonb)`, [], /permission denied/);
      await refused(`SELECT * FROM record_takedown_removal_v1('TD-ABCDEFGH34', '${ACTOR}', '{}'::jsonb, '[]'::jsonb, NULL)`, [], /permission denied/);
      await db.query("RESET ROLE");
    }
    await db.query("SET LOCAL ROLE service_role");
  });

  // The record the iMac's capped-seed finder produced on 69f930c6 (#1392, reviewer-copy-run.json at 04c83c9f): it searched 10,000 of 10,001 stored hashes.
  const CAPPED_FINDER_RECORD = { version: "takedown-removal-2026-10-30.3", reference: "TD-ABCDEFGH35", decidedAt: "2026-10-30T22:29:57.114Z", namedObjects: 0, imageHashes: 10000,
    knownHashes: 10000, unhashedObjects: 0, workItems: 1, subjects: [], manual: [], outstanding: [], manualResolved: [], withdrawn: [], copiesTruncated: false, scanLimited: false,
    copiesRemoved: 0, copiesAlreadyRemoved: 0, copiesRemaining: 0, namedOutstanding: 0, copiesOutstanding: 0, complete: true };
  await check("#1392 R3 (the iMac's SQL closure reproduction, corrected): a run that searched fewer hashes than the notice stores never closes it, whatever it claims; a missing or non-numeric count never closes; a run that searched every stored hash does", async () => {
    const [t, p] = insert({ reference: "TD-ABCDEFGH35" }); const r = await one(t, p);
    const hashes = Array.from({ length: 10001 }, (_, i) => (i + 1).toString(16).padStart(64, "0"));
    await plan("TD-ABCDEFGH35", hashes, [{ itemKey: "user_profile:10", kind: "named", detail: { subjectType: "user_profile", subjectId: "10" } }]);
    await record("TD-ABCDEFGH35", [{ itemKey: "user_profile:10", state: "removed" }], { scanLimited: true, copiesTruncated: false });
    assert.equal((await one("SELECT count(*)::int n FROM takedown_removal_hashes WHERE request_id=$1", [r.id])).n, 10001);
    const capped = await record("TD-ABCDEFGH35", [], CAPPED_FINDER_RECORD);
    assert.deepEqual([capped.outcome, capped.status, capped.named_outstanding, capped.copies_outstanding], ["open", "in_review", 0, 0]);
    const run = await one("SELECT complete, record FROM takedown_removal_runs WHERE request_id=$1 AND run_number=$2", [r.id, capped.run_number]);
    assert.deepEqual([run.complete, run.record.scanLimited, run.record.storedHashes, run.record.imageHashes, run.record.complete], [false, true, 10001, 10000, false]);
    for (const claim of [{ scanLimited: false, copiesTruncated: false }, { scanLimited: false, copiesTruncated: false, imageHashes: "10001" }, { scanLimited: false, copiesTruncated: false, imageHashes: null }]) {
      assert.equal((await record("TD-ABCDEFGH35", [], claim)).outcome, "open", JSON.stringify(claim));
    }
    assert.equal((await one("SELECT status FROM takedown_requests WHERE id=$1", [r.id])).status, "in_review");
    const full = await record("TD-ABCDEFGH35", [], { ...CAPPED_FINDER_RECORD, imageHashes: 10001, knownHashes: 10001 });
    assert.deepEqual([full.outcome, full.status], ["removed", "removed"]);
    const closed = await one("SELECT removal_record FROM takedown_requests WHERE id=$1", [r.id]);
    assert.deepEqual([closed.removal_record.storedHashes, closed.removal_record.scanLimited, closed.removal_record.complete], [10001, false, true]);
  });
  await check("#1392 R3: the REAL service reads through the PostgREST subset as service_role, capped at 333 rows: 5,000 settled items hide no outstanding one (exact counts by state, `after` continues), all 10,001 stored hashes are read in order, and the open list (2-row cap) holds every open notice", async () => {
    const [t, p] = insert({ reference: "TD-ABCDEFGH36" }); const r = await one(t, p);
    const key = (i) => `manual:verse_resources:r${String(i).padStart(5, "0")}`;
    const items = Array.from({ length: 5001 }, (_, i) => ({ itemKey: key(i), kind: "manual", detail: { sourceTable: "verse_resources", sourceId: `r${String(i).padStart(5, "0")}` } }));
    const hashes = Array.from({ length: 10001 }, (_, i) => (i + 1).toString(16).padStart(64, "0"));
    await plan("TD-ABCDEFGH36", hashes, items);
    await record("TD-ABCDEFGH36", items.slice(0, 5000).map((i) => ({ itemKey: i.itemKey, state: "attested", note: "removed by hand (operator)" })), { scanLimited: true, copiesTruncated: false });
    const api = createPgRestSubset(db, { maxRows: 333 });
    const detail = await getTakedownRequest("TD-ABCDEFGH36", { db: api });
    assert.deepEqual(detail.removal_work, { counts: { total: 5001, outstanding: 1, removed: 0, gone: 0, attested: 5000, withdrawn: 0 },
      outstanding: [{ itemKey: key(5000), kind: "manual", detail: { sourceTable: "verse_resources", sourceId: "r05000" } }], after: null, nextAfter: null });
    assert.deepEqual(detail.removal_runs.map((x) => [x.run, x.complete]), [[1, false]]);
    const next = await getTakedownRequest("TD-ABCDEFGH36", { db: api, after: key(4999) });
    assert.deepEqual([next.removal_work.outstanding.map((w) => w.itemKey), next.removal_work.nextAfter], [[key(5000)], null]);
    const known = await loadRemovalHashes("TD-ABCDEFGH36", { db: api });
    assert.equal(known.complete, true);
    assert.deepEqual(known.hashes, [...hashes].sort());
    const bounded = await loadRemovalHashes("TD-ABCDEFGH36", { db: api, max: 10000 });
    assert.deepEqual([bounded.complete, bounded.hashes.length], [false, 10000]);
    // The portal's open list is every open notice, by deadline, even under a 2-row cap (three more open, one closed).
    for (const ref of ["TD-ABCDEFGH37", "TD-ABCDEFGH38", "TD-ABCDEFGH39", "TD-ABCDEFGH42"]) { const [ti, pi] = insert({ reference: ref }); await one(ti, pi); }
    await db.query(`UPDATE takedown_requests SET status='invalid', decided_at=now(), decision_note='[sweep-test] not a notice' WHERE reference='TD-ABCDEFGH42'`);
    const open = (await db.query(`SELECT reference FROM takedown_requests WHERE status IN ('received','in_review') ORDER BY due_at, reference`)).rows.map((x) => x.reference);
    assert.equal(open.length, 4);
    const listed = await listTakedownRequests({ db: createPgRestSubset(db, { maxRows: 2 }) });
    assert.deepEqual([listed.truncated, listed.requests.map((x) => x.reference)], [false, open]);
  });

  // A client whose next SELECT on `table` first runs `change` (a row leaving the set between two pages of one read).
  const changingClient = (table, afterSelects, change) => {
    let selects = 0;
    return { query: async (text, params) => {
      if (new RegExp(`FROM "${table}"`).test(text) && /^SELECT/.test(text) && ++selects === afterSelects + 1) await db.query(change);
      return db.query(text, params);
    } };
  };
  await check("#1405 A in real SQL: the REAL finder reads references by a keyset on their primary key; 500 fill page 1, post 1000's five references are deleted before the next read, and post 9999 is still found; the REAL plan and record close the notice only after it is removed", async () => {
    const [t, p] = insert({ reference: "TD-ABCDEFGH43" }); await one(t, p);
    const H5 = "e".repeat(64);
    const objects = Array.from({ length: 5 }, () => randomUUID());
    for (const [i, id] of objects.entries()) {
      await db.query(`INSERT INTO owned_media_objects (id, bucket, object_key) VALUES ($1, 'rora-media', $2)`, [id, `fixture/k${i}.jpg`]);
      await db.query(`INSERT INTO media_upload_stages (object_id, bucket, object_key, sha256) VALUES ($1, 'rora-media', $2, $3)`, [id, `fixture/k${i}.jpg`, H5]);
      await db.query(`INSERT INTO media_storage_references (bucket, object_key, source_table, source_id) SELECT 'rora-media', $1, 'rora_posts', (1000 + g)::text FROM generate_series(0, 99) g`, [`fixture/k${i}.jpg`]);
    }
    await db.query(`INSERT INTO media_storage_references (bucket, object_key, source_table, source_id) VALUES ('rora-media', 'fixture/k4.jpg', 'rora_posts', '9999')`);
    assert.equal((await one(`SELECT count(*)::int n FROM media_storage_references`)).n, 501);
    const api = createPgRestSubset(changingClient("media_storage_references", 1, `DELETE FROM media_storage_references WHERE source_id = '1000'`));
    const found = await findIdenticalCopies([], { db: api, objectsOf: async () => ({ items: [] }), knownHashes: [H5] });
    assert.ok(found.copies.some((c) => c.subjectId === "9999"), "post 9999 is found after the earlier deletion");
    assert.deepEqual([found.copies.length, found.scanLimited], [101, false]);
    assert.equal((await one(`SELECT count(*)::int n FROM media_storage_references`)).n, 496, "the deletion happened mid-read");
    const sql = createPgRestSubset(db);
    const removed = [];
    const out = await removeTakedownContent({ reference: "TD-ABCDEFGH43", named: [], knownHashes: [H5], findCopies: async () => found,
      plan: ({ hashes, items }) => planTakedownRemoval({ reference: "TD-ABCDEFGH43", hashes, items, db: sql }),
      removeSubject: async (sub) => { removed.push(sub.subjectId); return { outcome: sub.subjectId === "1000" ? "not_found" : "removed" }; } });
    assert.ok(removed.includes("9999"));
    const ran = await recordTakedownRemoval({ reference: "TD-ABCDEFGH43", actor: { id: ACTOR }, record: out.record, settle: out.settle, note: "[sweep-test] removed", db: sql });
    assert.deepEqual([ran.closed, ran.copiesOutstanding], [true, 0]);
    assert.equal((await one(`SELECT state FROM takedown_removal_work w JOIN takedown_requests r ON r.id = w.request_id WHERE r.reference = 'TD-ABCDEFGH43' AND w.item_key = 'post:9999'`)).state, "removed");
  });
  await check("#1405 B in real SQL: three open notices with one deadline, a 1-row cap, the first closed between pages: the REAL open list still lists the two that stay open after it (keyset on due_at, reference)", async () => {
    for (const ref of ["TD-ABCDEFGH44", "TD-ABCDEFGH45", "TD-ABCDEFGH46"]) { const [t, p] = insert({ reference: ref }); await one(t, p); }
    await db.query(`RESET ROLE`);
    await db.query(`ALTER TABLE takedown_requests DISABLE TRIGGER takedown_requests_clock`);
    await db.query(`UPDATE takedown_requests SET due_at = '2026-11-01T12:00:00Z', received_at = '2026-10-30T12:00:00Z' WHERE reference IN ('TD-ABCDEFGH44','TD-ABCDEFGH45','TD-ABCDEFGH46')`);
    await db.query(`ALTER TABLE takedown_requests ENABLE TRIGGER takedown_requests_clock`);
    await db.query(`SET LOCAL ROLE service_role`);
    const before = (await db.query(`SELECT reference FROM takedown_requests WHERE status IN ('received','in_review') ORDER BY due_at, reference`)).rows.map((x) => x.reference);
    const api = createPgRestSubset(changingClient("takedown_requests", 1, `UPDATE takedown_requests SET status = 'invalid', decided_at = now(), decision_note = '[sweep-test] not a notice' WHERE reference = '${before[0]}'`), { maxRows: 1 });
    const listed = await listTakedownRequests({ db: api });
    assert.equal(listed.truncated, false);
    assert.deepEqual(listed.requests.map((x) => x.reference), before, "every notice open at the start is listed; none moved past a boundary");
    assert.equal((await one(`SELECT status FROM takedown_requests WHERE reference = $1`, [before[0]])).status, "invalid", "the first one closed mid-read");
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
  // Recorded removal work alone also keeps the tables (#1377/#1387 R3). Fixture only: remove the notice under it
  // (the work's and hashes' keys dropped), so the rollback's work check is what refuses.
  await db.query("ALTER TABLE takedown_requests DISABLE TRIGGER takedown_requests_clock");
  await db.query(`SELECT * FROM plan_takedown_removal_v1('TD-ABCDEFGH27', ARRAY[$1], '[{"itemKey": "post:1", "kind": "named", "detail": {}}]'::jsonb)`, [H]);
  let refusedWork = false;
  for (const fk of ["takedown_removal_work_request_id_fkey", "takedown_removal_hashes_request_id_fkey", "takedown_removal_runs_request_id_fkey"]) {
    await db.query(`ALTER TABLE ${fk.replace(/_request_id_fkey$/, "")} DROP CONSTRAINT ${fk}`);
  }
  await db.query("TRUNCATE takedown_requests");
  try { await db.query(ROLLBACK); } catch (e) { refusedWork = /takedown_removal_work_not_empty/.test(e.message); await db.query("ROLLBACK").catch(() => {}); }
  if (refusedWork && (await one(`SELECT to_regclass('public.takedown_removal_work') t`)).t) { checks.push({ name: "rollback refuses while removal work exists", ok: true }); process.stdout.write("PASS rollback refuses while removal work exists\n"); }
  else { failures += 1; checks.push({ name: "rollback refuses while removal work exists", ok: false }); process.stdout.write("FAIL rollback refusal (work)\n"); }
  await db.query("ALTER TABLE takedown_removal_work DISABLE TRIGGER takedown_removal_work_guard; ALTER TABLE takedown_removal_hashes DISABLE TRIGGER takedown_removal_hashes_append_only");
  await db.query("TRUNCATE takedown_removal_work, takedown_removal_hashes");
  await db.query(ROLLBACK);
  const gone = (await one(`SELECT to_regclass('public.takedown_requests') t, (SELECT count(*) FROM pg_proc WHERE proname IN ('takedown_requests_clock_v1', 'record_takedown_removal_v1', 'plan_takedown_removal_v1', 'takedown_removal_runs_append_only_v1', 'takedown_removal_work_guard_v1'))
    + (CASE WHEN to_regclass('public.takedown_removal_runs') IS NULL AND to_regclass('public.takedown_removal_work') IS NULL AND to_regclass('public.takedown_removal_hashes') IS NULL THEN 0 ELSE 1 END) f,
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
