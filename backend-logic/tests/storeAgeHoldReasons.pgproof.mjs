// PS-AGE-API-031 part 2b: migration 09 on a disposable PostgreSQL 17, applied
// to the repo's original hold_account_eligibility_v1 (2026-09-07_legal_eligibility.sql)
// and called through the API's runtime role (service_role, BYPASSRLS as live).
// Synthetic account ids only.
//
//   node tests/storeAgeHoldReasons.pgproof.mjs        (docker, image postgres:17)

import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const ELIGIBILITY = readFileSync(new URL("../scripts/sql/2026-09-07_legal_eligibility.sql", import.meta.url), "utf8").replace(/\r/g, "");
const start = ELIGIBILITY.indexOf("CREATE OR REPLACE FUNCTION public.hold_account_eligibility_v1");
const ORIGINAL = ELIGIBILITY.slice(start, ELIGIBILITY.indexOf("END $$;", start) + "END $$;".length);
const MIGRATION = readFileSync(new URL("../scripts/sql/PLATFORM_SWEEP_2026-10-29_09_store_age_hold_reasons.sql", import.meta.url), "utf8");
const ROLLBACK = readFileSync(new URL("../scripts/sql/PLATFORM_SWEEP_2026-10-29_09_store_age_hold_reasons.rollback.sql", import.meta.url), "utf8");
const box = await startDisposablePostgres("store-age-holds", { image: "postgres:17" });
const db = new pg.Client({ connectionString: box.connectionString });
const checks = []; let failures = 0;
const pass = (name) => { checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); };
const failed = (name, e) => { failures += 1; checks.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); };
async function step(name, run) { try { await run(); pass(name); } catch (e) { failed(name, e); } }
async function errorOf(text, params = []) { try { await db.query(text, params); return null; } catch (e) { return e; } }
const defSha = async () => crypto.createHash("sha256").update((await db.query(`SELECT pg_get_functiondef('public.hold_account_eligibility_v1(bigint,text)'::regprocedure) d`)).rows[0].d).digest("hex");
const asService = async (sql, params = []) => { await db.query("BEGIN; SET LOCAL ROLE service_role;"); try { return await db.query(sql, params); } finally { await db.query("COMMIT"); } };
const hold = (id, reason) => asService(`SELECT public.hold_account_eligibility_v1($1, $2) ref`, [id, reason]);
const row = async (id) => (await db.query(`SELECT eligibility_review_required r, eligibility_review_reason reason, eligibility_review_reference IS NOT NULL has_ref FROM rora WHERE id=$1`, [id])).rows[0];
try {
  await db.connect();
  await db.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END $$;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY, eligibility_review_required boolean NOT NULL DEFAULT false, eligibility_review_reason text,
      eligibility_review_started_at timestamptz, eligibility_review_reference uuid);
    INSERT INTO rora(id) SELECT g FROM generate_series(940001, 940008) g;`);
  await db.query(ORIGINAL);
  await db.query(`REVOKE ALL ON FUNCTION public.hold_account_eligibility_v1(bigint,text) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.hold_account_eligibility_v1(bigint,text) TO service_role;`);
  const originalSha = await defSha();

  await step("before 09 the store reasons are refused (invalid_eligibility_reason)", async () => {
    for (const reason of ["store_signal_under_16", "store_consent_revoked", "store_signal_unrecorded"]) {
      const e = await errorOf(`BEGIN; SET LOCAL ROLE service_role; SELECT public.hold_account_eligibility_v1(940001, '${reason}');`);
      await db.query("ROLLBACK");
      assert.match(String(e?.message), /invalid_eligibility_reason/);
    }
  });
  await db.query(MIGRATION);
  await step("09 applied: the API role holds for each store reason (flag, reason, reference); no other row changes", async () => {
    await hold(940001, "store_signal_under_16");
    await hold(940002, "store_consent_revoked");
    assert.deepEqual(await row(940001), { r: true, reason: "store_signal_under_16", has_ref: true });
    assert.deepEqual(await row(940002), { r: true, reason: "store_consent_revoked", has_ref: true });
    const others = (await db.query(`SELECT count(*)::int n FROM rora WHERE id NOT IN (940001, 940002) AND eligibility_review_required`)).rows[0].n;
    assert.equal(others, 0);
  });
  // Amended before any application (the iMac's review of 65d3093d, C).
  await step("store_signal_unrecorded holds; the release lifts ONLY that reason (a store, birthday or confirmed hold is untouched)", async () => {
    await hold(940007, "store_signal_unrecorded");
    assert.deepEqual(await row(940007), { r: true, reason: "store_signal_unrecorded", has_ref: true });
    const release = async (id) => (await asService(`SELECT public.release_store_signal_unrecorded_hold_v1($1) ok`, [id])).rows[0].ok;
    for (const id of [940001, 940002, 940008]) assert.equal(await release(id), false, `account ${id}`);
    assert.deepEqual(await row(940001), { r: true, reason: "store_signal_under_16", has_ref: true });
    assert.deepEqual(await row(940002), { r: true, reason: "store_consent_revoked", has_ref: true });
    assert.equal(await release(940007), true);
    assert.deepEqual(await row(940007), { r: false, reason: null, has_ref: false });
    assert.equal(await release(940007), false, "released once");
    // A later store restriction replaces the unrecorded reason, which then no release lifts.
    await hold(940007, "store_signal_unrecorded");
    await hold(940007, "store_consent_revoked");
    assert.equal(await release(940007), false);
    assert.equal((await row(940007)).reason, "store_consent_revoked");
    const meta = (await db.query(`SELECT prosecdef, proconfig FROM pg_proc WHERE proname='release_store_signal_unrecorded_hold_v1'`)).rows[0];
    assert.equal(meta.prosecdef, true);
    assert.deepEqual(meta.proconfig, ["search_path=public"]);
    for (const role of ["anon", "authenticated"]) {
      const e = await errorOf(`BEGIN; SET LOCAL ROLE ${role}; SELECT public.release_store_signal_unrecorded_hold_v1(940007);`);
      await db.query("ROLLBACK");
      assert.match(String(e?.message), /permission denied for function/, role);
    }
  });
  await step("the five birthday reasons still work; an unknown reason is still refused", async () => {
    await hold(940003, "self_declared_under_16");
    assert.equal((await row(940003)).reason, "self_declared_under_16");
    const e = await errorOf(`BEGIN; SET LOCAL ROLE service_role; SELECT public.hold_account_eligibility_v1(940004, 'store_says_so');`);
    await db.query("ROLLBACK");
    assert.match(String(e?.message), /invalid_eligibility_reason/);
  });
  await step("a confirmed_under_16 finding stays sticky over a later store hold; confirmed_under_13 still overrides", async () => {
    await hold(940005, "confirmed_under_16");
    await hold(940005, "store_consent_revoked");
    await hold(940005, "store_signal_unrecorded");
    assert.equal((await row(940005)).reason, "confirmed_under_16");
    assert.equal((await asService(`SELECT public.release_store_signal_unrecorded_hold_v1(940005) ok`)).rows[0].ok, false);
    assert.equal((await row(940005)).reason, "confirmed_under_16");
    await hold(940001, "confirmed_under_13");
    assert.equal((await row(940001)).reason, "confirmed_under_13");
  });
  await step("anon and authenticated cannot execute; still SECURITY DEFINER with the same search_path", async () => {
    for (const role of ["anon", "authenticated"]) {
      const e = await errorOf(`BEGIN; SET LOCAL ROLE ${role}; SELECT public.hold_account_eligibility_v1(940006, 'store_signal_under_16');`);
      await db.query("ROLLBACK");
      assert.match(String(e?.message), /permission denied for function/, role);
    }
    const meta = (await db.query(`SELECT prosecdef, proconfig FROM pg_proc WHERE proname='hold_account_eligibility_v1'`)).rows[0];
    assert.equal(meta.prosecdef, true);
    assert.deepEqual(meta.proconfig, ["search_path=public"]);
  });
  await step("re-running 09 is a no-op; a drifted definition is refused", async () => {
    const before = await defSha();
    await db.query(MIGRATION);
    assert.equal(await defSha(), before);
    await db.query(`BEGIN`);
    await db.query(`DO $$ DECLARE d text; BEGIN SELECT pg_get_functiondef('public.hold_account_eligibility_v1(bigint,text)'::regprocedure) INTO d;
      EXECUTE replace(d, ',''store_signal_unrecorded''', ''); END $$;`);
    const drifted = await errorOf(MIGRATION.replace(/^BEGIN;/m, "SAVEPOINT m;").replace(/^COMMIT;/m, "RELEASE SAVEPOINT m;"));
    await db.query("ROLLBACK");
    assert.match(String(drifted?.message), /drifted/);
  });
  await step("rollback refuses while a store-reason hold exists", async () => {
    const e = await errorOf(ROLLBACK);
    await db.query("ROLLBACK").catch(() => {});
    assert.match(String(e?.message), /store_age_holds_present/);
  });
  await step("rollback refuses while an unrecorded-signal hold exists", async () => {
    await db.query(`UPDATE rora SET eligibility_review_required=false, eligibility_review_reason=NULL WHERE eligibility_review_reason IN ('store_signal_under_16','store_consent_revoked')`);
    await hold(940006, "store_signal_unrecorded");
    const e = await errorOf(ROLLBACK);
    await db.query("ROLLBACK").catch(() => {});
    assert.match(String(e?.message), /store_age_holds_present/);
  });
  await step("rollback restores the exact original definition and drops the release function once store holds are resolved (rows untouched)", async () => {
    await db.query(`UPDATE rora SET eligibility_review_required=false, eligibility_review_reason=NULL WHERE eligibility_review_reason IN ('store_signal_under_16','store_consent_revoked','store_signal_unrecorded')`);
    const rowsBefore = (await db.query(`SELECT id, eligibility_review_required, eligibility_review_reason FROM rora ORDER BY id`)).rows;
    await db.query(ROLLBACK);
    assert.equal(await defSha(), originalSha, "pg_get_functiondef equals the pre-09 definition");
    assert.equal((await db.query(`SELECT to_regprocedure('public.release_store_signal_unrecorded_hold_v1(bigint)') p`)).rows[0].p, null);
    assert.deepEqual((await db.query(`SELECT id, eligibility_review_required, eligibility_review_reason FROM rora ORDER BY id`)).rows, rowsBefore);
  });
} finally { await db.end().catch(() => {}); box.stop(); }
const receipt = { proof: "storeAgeHoldReasons.pgproof", image: "postgres:17", at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, failed: failures, checks };
if (process.env.PROOF_RECEIPT) writeFileSync(process.env.PROOF_RECEIPT, JSON.stringify(receipt, null, 1) + "\n");
process.stdout.write(`${receipt.passed} passed, ${failures} failed\n`);
process.exitCode = failures ? 1 : 0;
