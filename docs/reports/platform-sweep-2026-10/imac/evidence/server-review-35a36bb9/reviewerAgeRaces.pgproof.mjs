// Reviewer run uses the local adapter: PostgreSQL18.4, not the Docker17 default below.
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


  await step("reviewer: routine report preserves concurrent successful Play revocation", async () => {
    await record(950025, play("synthetic-race-ok"));
    let fired = false;
    const racing = { ...db, from(table) {
      const b = db.from(table); if (table !== "account_age_signals") return b;
      const update = b.update; b.update = (patch) => { const q = update(patch); const then = q.then;
        q.then = async (res, rej) => { if (!fired) { fired = true;
          const applied = await service.applyPlayRevocations(["synthetic-race-ok"], { db: db2 });
          assert.equal(applied.held, 1); assert.equal((await row(950025, "android")).consent_status, "revoked");
        } return then.call(q, res, rej); }; return q; }; return b;
    } };
    await record(950025, play("synthetic-race-ok", { observedAt: T(11, 40) }), NOW, racing);
    assert.equal(fired, true);
    assert.equal((await row(950025, "android")).consent_status, "revoked", "concurrent revocation preserved");
    assert.deepEqual(await holdOf(950025), { r: true, reason: "store_consent_revoked" }, "the separate hold still protects in this case");
  });
  await step("reviewer: failed importer hold is recovered by racing routine report", async () => {
    await record(950026, play("synthetic-race-failure"));
    const failHold = { ...db2, rpc: async (name, args) => name === "hold_account_eligibility_v1"
      ? { data: null, error: { code: "57014", message: "fixture cancelled hold" } } : db2.rpc(name, args) };
    let fired = false;
    const racing = { ...db, from(table) {
      const b = db.from(table); if (table !== "account_age_signals") return b;
      const update = b.update; b.update = (patch) => { const q = update(patch); const then = q.then;
        q.then = async (res, rej) => { if (!fired) { fired = true;
          await assert.rejects(() => service.applyPlayRevocations(["synthetic-race-failure"], { db: failHold }), { code: "revocation_hold_incomplete" });
          assert.equal((await row(950026, "android")).consent_status, "revoked");
        } return then.call(q, res, rej); }; return q; }; return b;
    } };
    const result = await record(950026, play("synthetic-race-failure", { observedAt: T(11, 40) }), NOW, racing);
    assert.equal(result.ageStatus.restricted, true, "restriction preserved after routine report");
    assert.equal(result.ageStatus.consentRevoked, true, "stored revocation preserved");
    assert.deepEqual(await holdOf(950026), { r: true, reason: "store_consent_revoked" });
  });
} finally {
  for (const c of [admin, one, two]) await c.end().catch(() => {});
  box.stop();
}
const receipt = { proof: "reviewerAgeRaces.pgproof", engine: "PostgreSQL 18.4 via reviewer loopback adapter", at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, failed: failures, checks };
if (process.env.PROOF_RECEIPT) writeFileSync(process.env.PROOF_RECEIPT, JSON.stringify(receipt, null, 1) + "\n");
process.stdout.write(`${receipt.passed} passed, ${failures} failed\n`);
process.exitCode = failures ? 1 : 0;
