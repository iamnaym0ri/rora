// PS-AGE-API-031 (the iMac's review of 65d3093d, A-C): the REAL age-signal
// service (roraArch/services/accountAgeSignalService.js) against migrations 07
// and 09 on a disposable PostgreSQL 17, through the API's runtime role
// (service_role, BYPASSRLS as live), via the PostgREST subset in
// tests/helpers/pgRestSubset.mjs. Sequences and real concurrency (two
// connections, the revision check in real SQL). Synthetic ids; mock signals
// only, never a real minor.
//
//   node tests/ageSignalSequences.pgproof.mjs        (docker, image postgres:17)

import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "proof";
const service = await import("../roraArch/services/accountAgeSignalService.js");
const { storeAgeSignalSchema, playAgeSignalsToWire } = await import("../roraArch/contracts/storeAgeSignal.js");

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const ELIGIBILITY = SQL("2026-09-07_legal_eligibility.sql");
const start = ELIGIBILITY.indexOf("CREATE OR REPLACE FUNCTION public.hold_account_eligibility_v1");
const HOLD = ELIGIBILITY.slice(start, ELIGIBILITY.indexOf("END $$;", start) + "END $$;".length);
// PostgREST answers dates and timestamps as text; so does this proof's driver.
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1184, (v) => v);
const box = await startDisposablePostgres("age-sequences", { image: "postgres:17" });
const admin = new pg.Client({ connectionString: box.connectionString });
const one = new pg.Client({ connectionString: box.connectionString });
const two = new pg.Client({ connectionString: box.connectionString });
const checks = []; let failures = 0;
async function step(name, run) {
  try { await run(); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; checks.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const NOW = new Date("2026-10-29T12:00:00Z");
const T = (h, m = 0) => `2026-10-29T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`;
const ios = (over = {}) => storeAgeSignalSchema.parse({ platform: "ios", source: "apple_declared_age_range", status: "shared", lowerBound: 16, upperBound: 17, observedAt: T(11), ...over });
const play = (installId, over = {}) => storeAgeSignalSchema.parse(playAgeSignalsToWire({ observedAt: T(11), accessStatus: "SHARED", result: { ageLower: 16, ageUpper: 17, ageRangeSource: "TIER_B", installId }, ...over }));
const row = async (id, platform = "ios") => (await admin.query(`SELECT status, lower_bound, upper_bound, consent_status, last_report_status, revision FROM account_age_signals WHERE user_id=$1 AND platform=$2`, [id, platform])).rows[0];
const holdOf = async (id) => (await admin.query(`SELECT eligibility_review_required r, eligibility_review_reason reason FROM rora WHERE id=$1`, [id])).rows[0];

try {
  for (const c of [admin, one, two]) await c.connect();
  await admin.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END $$;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY, birth_date date, birth_date_enc text, age_band text, is_minor boolean,
      eligibility_review_required boolean NOT NULL DEFAULT false, eligibility_review_reason text,
      eligibility_review_started_at timestamptz, eligibility_review_reference uuid);
    GRANT SELECT ON public.rora TO service_role;
    CREATE TABLE public.push_installations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), installation_id text, user_id bigint);
    INSERT INTO rora(id, birth_date) SELECT g, date '1990-01-01' FROM generate_series(950001, 950030) g;
    INSERT INTO rora(id, birth_date) VALUES (950099, date '2009-06-01');`);
  await admin.query(HOLD);
  await admin.query(`REVOKE ALL ON FUNCTION public.hold_account_eligibility_v1(bigint,text) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.hold_account_eligibility_v1(bigint,text) TO service_role;`);
  await admin.query(SQL("PLATFORM_SWEEP_2026-10-29_07_age_signals_time_zone.sql"));
  await admin.query(SQL("PLATFORM_SWEEP_2026-10-29_09_store_age_hold_reasons.sql"));
  for (const c of [one, two]) await c.query("SET ROLE service_role");
  const db = createPgRestSubset(one);
  const db2 = createPgRestSubset(two);
  const record = (userId, signal, now = NOW, client = db) => service.recordAgeSignal({ userId, signal }, { db: client, now });

  await step("A: a known minor stays a minor after declined, unavailable and error (real merge, real record)", async () => {
    await record(950001, ios());
    for (const [i, status] of ["declined", "unavailable", "error"].entries()) {
      const r = await record(950001, ios({ status, lowerBound: null, upperBound: null, observedAt: T(12, i) }));
      assert.equal(r.ageStatus.minorMode, true, status);
      assert.equal(r.ageStatus.band, "16_17", status);
    }
    assert.deepEqual(await row(950001), { status: "shared", lower_bound: 16, upper_bound: 17, consent_status: null, last_report_status: "error", revision: 4 });
  });
  await step("A: revocation is sticky (and the account held) through a later routine minor report; only the operator's reset clears the record", async () => {
    assert.equal((await record(950002, ios({ consentStatus: "revoked" }))).ageStatus.restricted, true);
    const r = await record(950002, ios({ observedAt: T(12) }));
    assert.equal(r.ageStatus.consentRevoked, true);
    assert.deepEqual(await holdOf(950002), { r: true, reason: "store_consent_revoked" });
    assert.equal((await db.rpc("reset_account_age_signal_v1", { p_user_id: 950002, p_platform: "ios" })).data, true);
    const after = await record(950002, ios({ observedAt: T(12, 30) }));
    assert.equal(after.ageStatus.consentRevoked, false, "the reset cleared the revocation");
    assert.equal(after.ageStatus.restricted, true, "the hold itself stays until the operator's review lifts it");
  });
  await step("A: an older adult report never replaces a newer minor one; strictly newer 18+ evidence is the permitted transition", async () => {
    await record(950003, ios({ observedAt: T(11) }));
    assert.equal((await record(950003, ios({ lowerBound: 18, upperBound: null, observedAt: T(10) }))).ageStatus.minorMode, true);
    assert.equal((await record(950003, ios({ lowerBound: 18, upperBound: null, observedAt: T(11, 30) }))).ageStatus.minorMode, false);
    // A 16-17 birthday keeps minor mode whatever the store says.
    await record(950099, ios({ observedAt: T(9) }));
    assert.equal((await record(950099, ios({ lowerBound: 18, upperBound: null, observedAt: T(11) }))).ageStatus.minorMode, true);
  });
  await step("A: an under-16 record is never lifted by a report, however new", async () => {
    await record(950004, ios({ lowerBound: 13, upperBound: 15, observedAt: T(9) }));
    const r = await record(950004, ios({ lowerBound: 18, upperBound: null, observedAt: T(11) }));
    assert.equal(r.ageStatus.refused, true);
    assert.deepEqual(await holdOf(950004), { r: true, reason: "store_signal_under_16" });
  });
  await step("A: concurrent reports on two connections both apply; the revision check makes the late one re-merge (real SQL)", async () => {
    await record(950005, ios({ lowerBound: 18, upperBound: null, observedAt: T(8) }));
    // X (older adult evidence, connection one) reads; Y (minor, connection two) commits first.
    let fired = false;
    const racing = { ...db, rpc: db.rpc, from(table) {
      const b = db.from(table); if (table !== "account_age_signals") return b;
      const update = b.update; b.update = (patch) => { const q = update(patch); const then = q.then;
        q.then = async (res, rej) => { if (!fired) { fired = true; await record(950005, ios({ observedAt: T(11) }), NOW, db2); } return then.call(q, res, rej); }; return q; };
      return b;
    } };
    const x = await record(950005, ios({ lowerBound: 18, upperBound: null, observedAt: T(10) }), NOW, racing);
    assert.equal(fired, true);
    assert.equal(x.ageStatus.minorMode, true, "the older adult report did not overwrite the newer minor one");
    assert.deepEqual(await row(950005), { status: "shared", lower_bound: 16, upper_bound: 17, consent_status: null, last_report_status: "shared", revision: 3 });
    // MERGE_ATTEMPTS concurrent FIRST reports on two connections: one inserts,
    // the others hit the key or lose the revision race and re-merge; every one
    // is applied (each round at least one writer wins, so N <= MERGE_ATTEMPTS
    // always completes). The minor evidence survives the no-evidence ones.
    const n = service.MERGE_ATTEMPTS;
    await Promise.all(Array.from({ length: n }, (_, i) => record(950006, ios({ status: i % 2 ? "error" : "shared", lowerBound: i % 2 ? null : 16, upperBound: i % 2 ? null : 17, observedAt: T(10, i) }), NOW, i % 2 ? db2 : db)));
    const r = await row(950006);
    assert.equal(r.status, "shared"); assert.equal(r.lower_bound, 16);
    assert.equal(r.revision, n, "every concurrent report was applied exactly once");
  });
  await step("B: a transient Play error keeps the correlation; device B keeps device A correlated; a revocation for A holds the account", async () => {
    await record(950010, play("synthetic-install-A"));
    await record(950010, storeAgeSignalSchema.parse(playAgeSignalsToWire({ observedAt: T(11, 10), error: new Error("x") })));
    assert.deepEqual(await service.installAccountsForRevocation(["synthetic-install-A"], { db }), [950010]);
    await record(950010, play("synthetic-install-B", { observedAt: T(11, 20) }));
    assert.deepEqual(await service.installAccountsForRevocation(["synthetic-install-A"], { db }), [950010]);
    assert.deepEqual(await service.applyPlayRevocations(["synthetic-install-A"], { db }), { submitted: 1, matched: 1, held: 1 });
    assert.deepEqual(await holdOf(950010), { r: true, reason: "store_consent_revoked" });
    assert.equal((await record(950010, play("synthetic-install-B", { observedAt: T(11, 40) }))).ageStatus.consentRevoked, true);
    const leaked = (await admin.query(`SELECT count(*)::int n FROM account_age_signals WHERE row_to_json(account_age_signals)::text LIKE '%synthetic-install%'`)).rows[0].n;
    assert.equal(leaked, 0, "no installId on the record");
  });
  await step(`B: retirement keeps the ${service.MAX_INSTALLS_PER_ACCOUNT} most recently seen installations; deletion removes every association`, async () => {
    for (let i = 0; i <= service.MAX_INSTALLS_PER_ACCOUNT; i += 1) {
      await record(950011, play(`synthetic-install-${i}`), new Date(Date.parse(T(12)) + i * 1000));
    }
    assert.equal((await admin.query(`SELECT count(*)::int n FROM account_age_install_ids WHERE user_id=950011`)).rows[0].n, service.MAX_INSTALLS_PER_ACCOUNT);
    assert.deepEqual(await service.installAccountsForRevocation(["synthetic-install-0"], { db }), []);
    await admin.query(`DELETE FROM rora WHERE id=950011`);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM account_age_install_ids WHERE user_id=950011`)).rows[0].n, 0);
  });
  // The hold a sign-up account is CREATED with (authOnboardingModel.insertUser,
  // ageHoldReason): the same four columns, written by the account's insert.
  const createdHeld = (id, reason = "store_signal_unrecorded") => admin.query(`UPDATE rora SET eligibility_review_required=true, eligibility_review_reason=$2,
    eligibility_review_started_at=clock_timestamp(), eligibility_review_reference=gen_random_uuid() WHERE id=$1`, [id, reason]);
  await step("C: the creation hold holds through no-evidence and ADULT reports; a stored 16-17 answer releases it", async () => {
    await createdHeld(950020);
    assert.equal((await record(950020, ios({ status: "unavailable", lowerBound: null, upperBound: null }))).ageStatus.restricted, true);
    assert.equal((await record(950020, ios({ lowerBound: 18, upperBound: null, observedAt: T(11, 10) }))).ageStatus.restricted, true);
    assert.deepEqual(await holdOf(950020), { r: true, reason: "store_signal_unrecorded" });
    const answered = await record(950020, ios({ observedAt: T(11, 30) }));
    assert.equal(answered.ageStatus.restricted, false);
    assert.equal(answered.ageStatus.minorMode, true);
    assert.deepEqual(await holdOf(950020), { r: false, reason: null });
  });
  await step("C: an account created held for a revoked consent is never released by a report", async () => {
    await createdHeld(950021, "store_consent_revoked");
    await record(950021, ios());
    assert.deepEqual(await holdOf(950021), { r: true, reason: "store_consent_revoked" });
  });
  // The iMac's review of 7d5d944b (A): the importer and a report that read
  // the record before it, on two connections, real SQL.
  function pausedAfterRead(client, during) {
    let fired = false;
    return { ...client, rpc: client.rpc, from(table) {
      const b = client.from(table); if (table !== "account_age_signals") return b;
      const update = b.update; b.update = (patch) => { const q = update(patch); const then = q.then;
        q.then = async (res, rej) => { if (!fired) { fired = true; await during(); } return then.call(q, res, rej); }; return q; };
      return b;
    } };
  }
  await step("A: importer vs a report that read first: the report re-merges; revocation and hold stay (real revision check)", async () => {
    await record(950025, play("synthetic-install-R1"));
    const racing = pausedAfterRead(db, async () => {
      assert.deepEqual(await service.applyPlayRevocations(["synthetic-install-R1"], { db: db2 }), { submitted: 1, matched: 1, held: 1 });
    });
    const r = await record(950025, play("synthetic-install-R1", { observedAt: T(11, 30) }), NOW, racing);
    assert.equal(r.ageStatus.consentRevoked, true);
    assert.equal(r.ageStatus.restricted, true);
    assert.deepEqual(await row(950025, "android").then((x) => ({ consent: x.consent_status, revision: x.revision })), { consent: "revoked", revision: 3 });
    assert.deepEqual(await holdOf(950025), { r: true, reason: "store_consent_revoked" });
  });
  await step("A: the same race with the import's hold FAILING: revocation survives and the racing report re-establishes the hold", async () => {
    await record(950026, play("synthetic-install-R2"));
    const failingHold = { ...db2, from: db2.from, rpc: async (name, args) => (name === "hold_account_eligibility_v1" ? { data: null, error: { code: "P0001", message: "fixture hold failure" } } : db2.rpc(name, args)) };
    const racing = pausedAfterRead(db, async () => {
      await assert.rejects(service.applyPlayRevocations(["synthetic-install-R2"], { db: failingHold }), (e) => e.code === "revocation_hold_incomplete" && e.held === 0);
      assert.deepEqual(await holdOf(950026), { r: false, reason: null });
    });
    const r = await record(950026, play("synthetic-install-R2", { observedAt: T(11, 30) }), NOW, racing);
    assert.equal(r.ageStatus.consentRevoked, true);
    assert.equal(r.ageStatus.restricted, true);
    assert.equal((await row(950026, "android")).consent_status, "revoked");
    assert.deepEqual(await holdOf(950026), { r: true, reason: "store_consent_revoked" });
  });
} finally {
  for (const c of [admin, one, two]) await c.end().catch(() => {});
  box.stop();
}
const receipt = { proof: "ageSignalSequences.pgproof", image: "postgres:17", at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, failed: failures, checks };
if (process.env.PROOF_RECEIPT) writeFileSync(process.env.PROOF_RECEIPT, JSON.stringify(receipt, null, 1) + "\n");
process.stdout.write(`${receipt.passed} passed, ${failures} failed\n`);
process.exitCode = failures ? 1 : 0;
