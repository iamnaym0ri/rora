// PS-AGE-API-031 / 903: migration 07 on a disposable PostgreSQL 17, through the
// API's runtime role (service_role, BYPASSRLS as live; the D-066 read for the
// new table). Synthetic rows only; no real account, no real minor.
//
//   node tests/ageSignalsTimeZone.pgproof.mjs        (docker, image postgres:17)

import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const MIGRATION = readFileSync(new URL("../scripts/sql/PLATFORM_SWEEP_2026-10-29_07_age_signals_time_zone.sql", import.meta.url), "utf8");
const ROLLBACK = readFileSync(new URL("../scripts/sql/PLATFORM_SWEEP_2026-10-29_07_age_signals_time_zone.rollback.sql", import.meta.url), "utf8");
const box = await startDisposablePostgres("age-signals", { image: "postgres:17" });
const db = new pg.Client({ connectionString: box.connectionString });
const checks = []; let failures = 0;
try {
  await db.connect();
  const one = async (t, p = []) => (await db.query(t, p)).rows[0];
  async function check(name, run) {
    await db.query("SAVEPOINT c");
    try { await run(); await db.query("ROLLBACK TO SAVEPOINT c"); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
    catch (e) { await db.query("ROLLBACK TO SAVEPOINT c"); failures += 1; checks.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
  }
  async function refused(text, params, pattern) {
    await db.query("SAVEPOINT r"); let error = null;
    try { await db.query(text, params); } catch (e) { error = e; }
    await db.query("ROLLBACK TO SAVEPOINT r");
    assert.ok(error, `expected refusal ${pattern}`); assert.match(String(error.message), pattern, error.message);
  }
  await db.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END $$;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY);
    CREATE TABLE public.push_installations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), installation_id text, user_id bigint);
    GRANT SELECT, UPDATE ON public.push_installations TO service_role;
    INSERT INTO rora VALUES (930001), (930002);
    INSERT INTO push_installations(installation_id, user_id) VALUES ('inst-1', 930001);`);
  await db.query(MIGRATION);
  await db.query("BEGIN");
  const ins = (over = {}) => {
    const row = { user_id: 930001, platform: "ios", source: "apple_declared_age_range", status: "shared", lower_bound: 16, upper_bound: 17, observed_at: "2026-10-29T12:00:00Z", ...over };
    const cols = Object.keys(row);
    return [`INSERT INTO account_age_signals(${cols.join(",")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(",")})`, Object.values(row)];
  };
  await check("D-066: the API role stores, upserts per platform and reads the latest signal", async () => {
    await db.query("SET LOCAL ROLE service_role");
    const [t, p] = ins(); await db.query(t, p);
    await db.query(`INSERT INTO account_age_signals(user_id,platform,source,status,observed_at) VALUES (930001,'ios','apple_declared_age_range','declined','2026-10-30T12:00:00Z')
      ON CONFLICT (user_id, platform) DO UPDATE SET status=excluded.status, lower_bound=NULL, upper_bound=NULL, observed_at=excluded.observed_at`);
    const [t2, p2] = ins({ platform: "android", source: "google_play_age_signals", lower_bound: 18, upper_bound: null }); await db.query(t2, p2);
    const rows = (await db.query(`SELECT platform, status FROM account_age_signals WHERE user_id=930001 ORDER BY platform`)).rows;
    assert.deepEqual(rows, [{ platform: "android", status: "shared" }, { platform: "ios", status: "declined" }]);
    await db.query("RESET ROLE");
  });
  await check("constraints: platform/source pairing, bounds only when shared, bounds order and range, enums", async () => {
    const bad = [
      [{ source: "google_play_age_signals" }, /platform_source/], [{ status: "declined" }, /bounds_only_shared/],
      [{ lower_bound: 18, upper_bound: 16 }, /bounds_order/], [{ lower_bound: 200, upper_bound: null }, /lower_bound/], [{ upper_bound: 131 }, /upper_bound/], [{ status: "maybe", lower_bound: null, upper_bound: null }, /status/],
      [{ consent_status: "lost" }, /consent_status/], [{ provenance: "rumour" }, /provenance/], [{ user_id: 999 }, /foreign key/], [{ observed_at: null }, /null value/],
    ];
    for (const [over, pattern] of bad) { const [t, p] = ins(over); await refused(t, p, pattern); }
  });
  // Amended before any application (the iMac's review of bd51af75): Google Play
  // Age Signals 0.0.4 fields, android only; the installId for revocation only.
  await check("Play 0.0.4: verification_required, tier, significant change and installId stored on an android row; correlated by installId", async () => {
    await db.query("SET LOCAL ROLE service_role");
    const [t, p] = ins({ platform: "android", source: "google_play_age_signals", lower_bound: 13, upper_bound: 15, age_range_source: "TIER_B",
      significant_change_status: "pending", significant_change_approved_on: "2026-10-01", provider_install_id: "inst-synthetic-1" });
    await db.query(t, p);
    const [t2, p2] = ins({ user_id: 930002, platform: "android", source: "google_play_age_signals", status: "verification_required", lower_bound: null, upper_bound: null });
    await db.query(t2, p2);
    assert.deepEqual((await db.query(`SELECT user_id FROM account_age_signals WHERE platform='android' AND provider_install_id = ANY($1)`, [["inst-synthetic-1", "other"]])).rows.map((r) => Number(r.user_id)), [930001]);
    await db.query("RESET ROLE");
    const plan = (await db.query(`SELECT indexdef FROM pg_indexes WHERE indexname='account_age_signals_install_idx'`)).rows[0];
    assert.match(plan.indexdef, /\(provider_install_id\) WHERE \(provider_install_id IS NOT NULL\)/);
  });
  await check("Play fields are refused on an ios row; installId shape, tier and change enums are enforced", async () => {
    const bad = [
      [{ provider_install_id: "inst-synthetic-1" }, /play_fields_android/], [{ age_range_source: "TIER_A" }, /play_fields_android/],
      [{ significant_change_status: "pending" }, /play_fields_android/],
      [{ platform: "android", source: "google_play_age_signals", provider_install_id: "has space" }, /provider_install_id/],
      [{ platform: "android", source: "google_play_age_signals", provider_install_id: "x".repeat(129) }, /provider_install_id/],
      [{ platform: "android", source: "google_play_age_signals", age_range_source: "TIER_E" }, /age_range_source/],
      [{ platform: "android", source: "google_play_age_signals", significant_change_status: "APPROVED" }, /significant_change_status/],
      [{ platform: "android", source: "google_play_age_signals", status: "verification_required" }, /bounds_only_shared/],
    ];
    for (const [over, pattern] of bad) { const [t, p] = ins(over); await refused(t, p, pattern); }
  });
  await check("anon and authenticated have nothing on the signals", async () => {
    for (const role of ["anon", "authenticated"]) {
      await db.query(`SET LOCAL ROLE ${role}`);
      await refused(`SELECT count(*) FROM account_age_signals`, [], /permission denied/);
      await db.query("RESET ROLE");
    }
  });
  await check("deleting the account removes its signals (cascade; the purge manifest classifies the key as PURGE)", async () => {
    const [t, p] = ins({ user_id: 930002 }); await db.query(t, p);
    await db.query(`DELETE FROM rora WHERE id=930002`);
    assert.equal(Number((await one(`SELECT count(*) n FROM account_age_signals WHERE user_id=930002`)).n), 0);
  });
  await check("push_installations.time_zone: nullable, bounded, writable by the API role on its row", async () => {
    await db.query("SET LOCAL ROLE service_role");
    await db.query(`UPDATE push_installations SET time_zone='America/Los_Angeles' WHERE installation_id='inst-1' AND user_id=930001`);
    await refused(`UPDATE push_installations SET time_zone=repeat('x', 65) WHERE installation_id='inst-1'`, [], /time_zone/);
    await refused(`UPDATE push_installations SET time_zone='' WHERE installation_id='inst-1'`, [], /time_zone/);
    await db.query(`UPDATE push_installations SET time_zone=NULL WHERE installation_id='inst-1'`);
    await db.query("RESET ROLE");
  });
  await db.query("ROLLBACK");
  // Rollback: refuses while signals exist; drops the empty table; keeps time_zone.
  await db.query(`INSERT INTO account_age_signals(user_id,platform,source,status,observed_at) VALUES (930001,'ios','apple_declared_age_range','unavailable',now())`);
  let refusedRollback = false;
  try { await db.query(ROLLBACK); } catch (e) { refusedRollback = /account_age_signals_not_empty/.test(e.message); await db.query("ROLLBACK").catch(() => {}); }
  if (refusedRollback) { checks.push({ name: "rollback refuses while a signal exists", ok: true }); process.stdout.write("PASS rollback refuses while a signal exists\n"); }
  else { failures += 1; checks.push({ name: "rollback refusal", ok: false }); process.stdout.write("FAIL rollback refusal\n"); }
  await db.query(`DELETE FROM account_age_signals`);
  await db.query(ROLLBACK);
  const after = await one(`SELECT to_regclass('public.account_age_signals') t, (SELECT count(*) FROM information_schema.columns WHERE table_name='push_installations' AND column_name='time_zone') c`);
  if (!after.t && Number(after.c) === 1) { checks.push({ name: "rollback drops the empty table and keeps time_zone", ok: true }); process.stdout.write("PASS rollback drops the empty table and keeps time_zone\n"); }
  else { failures += 1; checks.push({ name: "rollback drop", ok: false }); process.stdout.write("FAIL rollback drop\n"); }
} finally { await db.end().catch(() => {}); box.stop(); }
const receipt = { proof: "ageSignalsTimeZone.pgproof", image: "postgres:17", at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, failed: failures, checks };
if (process.env.PROOF_RECEIPT) writeFileSync(process.env.PROOF_RECEIPT, JSON.stringify(receipt, null, 1) + "\n");
process.stdout.write(`${receipt.passed} passed, ${failures} failed\n`);
process.exitCode = failures ? 1 : 0;
