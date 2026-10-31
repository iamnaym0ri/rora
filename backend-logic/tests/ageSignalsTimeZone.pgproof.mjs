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
    const row = { user_id: 930001, platform: "ios", source: "apple_declared_age_range", status: "shared", lower_bound: 16, upper_bound: 17, observed_at: "2026-10-29T12:00:00Z", last_report_status: "shared", ...over };
    const cols = Object.keys(row);
    return [`INSERT INTO account_age_signals(${cols.join(",")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(",")})`, Object.values(row)];
  };
  const installRow = (over = {}) => {
    const row = { user_id: 930001, provider_install_id: "inst-synthetic-1", ...over };
    const cols = Object.keys(row);
    return [`INSERT INTO account_age_install_ids(${cols.join(",")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(",")})`, Object.values(row)];
  };
  await check("D-066: the API role stores, revises per platform and reads the retained record", async () => {
    await db.query("SET LOCAL ROLE service_role");
    const [t, p] = ins(); await db.query(t, p);
    // The backend's merge writes under the revision check (mergeIntoRecord).
    const moved = await db.query(`UPDATE account_age_signals SET last_report_status='declined', received_at=now(), revision=revision+1 WHERE user_id=930001 AND platform='ios' AND revision=1 RETURNING revision`);
    assert.equal(moved.rows[0].revision, 2);
    const stale = await db.query(`UPDATE account_age_signals SET status='declined', lower_bound=NULL, upper_bound=NULL WHERE user_id=930001 AND platform='ios' AND revision=1 RETURNING revision`);
    assert.equal(stale.rowCount, 0, "a write under an old revision matches nothing");
    const [t2, p2] = ins({ platform: "android", source: "google_play_age_signals", lower_bound: 18, upper_bound: null }); await db.query(t2, p2);
    const rows = (await db.query(`SELECT platform, status, last_report_status, revision FROM account_age_signals WHERE user_id=930001 ORDER BY platform`)).rows;
    assert.deepEqual(rows, [{ platform: "android", status: "shared", last_report_status: "shared", revision: 1 }, { platform: "ios", status: "shared", last_report_status: "declined", revision: 2 }]);
    const [t3, p3] = ins(); const dup = await db.query("SAVEPOINT d").then(() => db.query(t3, p3)).catch((e) => e);
    await db.query("ROLLBACK TO SAVEPOINT d");
    assert.equal(dup.code, "23505", "a second first report for the same platform is a unique violation (the backend merges into it)");
    await db.query("RESET ROLE");
  });
  await check("constraints: platform/source pairing, bounds only when shared, bounds order and range, enums, revision", async () => {
    const bad = [
      [{ source: "google_play_age_signals" }, /platform_source/], [{ status: "declined" }, /bounds_only_shared/],
      [{ lower_bound: 18, upper_bound: 16 }, /bounds_order/], [{ lower_bound: 200, upper_bound: null }, /lower_bound/], [{ upper_bound: 131 }, /upper_bound/], [{ status: "maybe", lower_bound: null, upper_bound: null }, /status/],
      [{ consent_status: "lost" }, /consent_status/], [{ provenance: "rumour" }, /provenance/], [{ user_id: 999 }, /foreign key/], [{ observed_at: null }, /null value/],
      [{ last_report_status: "maybe" }, /last_report_status/], [{ last_report_status: null }, /null value/], [{ revision: 0 }, /revision/],
    ];
    for (const [over, pattern] of bad) { const [t, p] = ins(over); await refused(t, p, pattern); }
  });
  // Amended before any application (the iMac's reviews of bd51af75 and 65d3093d):
  // Google Play Age Signals 0.0.4 fields on the android record; installIds in
  // their own table, one association per account and installation.
  await check("Play 0.0.4: verification_required, tier and significant change on an android record; several installIds per account, correlated back", async () => {
    await db.query("SET LOCAL ROLE service_role");
    const [t, p] = ins({ platform: "android", source: "google_play_age_signals", lower_bound: 13, upper_bound: 15, age_range_source: "TIER_B",
      significant_change_status: "pending", significant_change_approved_on: "2026-10-01" });
    await db.query(t, p);
    const [t2, p2] = ins({ user_id: 930002, platform: "android", source: "google_play_age_signals", status: "verification_required", lower_bound: null, upper_bound: null, last_report_status: "verification_required" });
    await db.query(t2, p2);
    for (const [user, id] of [[930001, "inst-synthetic-1"], [930001, "inst-synthetic-2"], [930002, "inst-synthetic-2"]]) {
      const [ti, pi] = installRow({ user_id: user, provider_install_id: id }); await db.query(ti, pi);
    }
    const accounts = async (ids) => (await db.query(`SELECT DISTINCT user_id FROM account_age_install_ids WHERE provider_install_id = ANY($1) ORDER BY user_id`, [ids])).rows.map((r) => Number(r.user_id));
    assert.deepEqual(await accounts(["inst-synthetic-1", "other"]), [930001]);
    assert.deepEqual(await accounts(["inst-synthetic-2"]), [930001, 930002], "one installation shared by two accounts correlates to both");
    await db.query(`INSERT INTO account_age_install_ids(user_id, provider_install_id) VALUES (930001, 'inst-synthetic-1')
      ON CONFLICT (user_id, provider_install_id) DO UPDATE SET last_seen_at = clock_timestamp()`);
    assert.equal(Number((await one(`SELECT count(*) n FROM account_age_install_ids WHERE user_id=930001`)).n), 2, "a repeat report refreshes, never duplicates");
    await db.query("RESET ROLE");
    const plan = (await db.query(`SELECT indexdef FROM pg_indexes WHERE indexname='account_age_install_ids_install_idx'`)).rows[0];
    assert.match(plan.indexdef, /\(provider_install_id\)/);
  });
  await check("Play fields are refused on an ios record; installId shape is enforced; no installId column on the record", async () => {
    const bad = [
      [{ age_range_source: "TIER_A" }, /play_fields_android/], [{ significant_change_status: "pending" }, /play_fields_android/],
      [{ platform: "android", source: "google_play_age_signals", age_range_source: "TIER_E" }, /age_range_source/],
      [{ platform: "android", source: "google_play_age_signals", significant_change_status: "APPROVED" }, /significant_change_status/],
      [{ platform: "android", source: "google_play_age_signals", status: "verification_required" }, /bounds_only_shared/],
    ];
    for (const [over, pattern] of bad) { const [t, p] = ins(over); await refused(t, p, pattern); }
    for (const [over, pattern] of [[{ provider_install_id: "has space" }, /provider_install_id/], [{ provider_install_id: "x".repeat(129) }, /provider_install_id/], [{ user_id: 999 }, /foreign key/]]) {
      const [t, p] = installRow(over); await refused(t, p, pattern);
    }
    assert.equal(Number((await one(`SELECT count(*) n FROM information_schema.columns WHERE table_name='account_age_signals' AND column_name='provider_install_id'`)).n), 0);
  });
  await check("anon and authenticated have nothing on the signals, the installIds or the reset", async () => {
    for (const role of ["anon", "authenticated"]) {
      await db.query(`SET LOCAL ROLE ${role}`);
      await refused(`SELECT count(*) FROM account_age_signals`, [], /permission denied/);
      await refused(`SELECT count(*) FROM account_age_install_ids`, [], /permission denied/);
      await refused(`SELECT public.reset_account_age_signal_v1(930001, 'ios')`, [], /permission denied/);
      await db.query("RESET ROLE");
    }
    const rls = (await db.query(`SELECT relname, relrowsecurity FROM pg_class WHERE relname IN ('account_age_signals','account_age_install_ids') ORDER BY relname`)).rows;
    assert.deepEqual(rls.map((r) => r.relrowsecurity), [true, true]);
  });
  await check("the operator's reset clears one record's retained evidence and revocation (revision moves); nothing else changes", async () => {
    const [t, p] = ins({ consent_status: "revoked", last_report_status: "declined" }); await db.query(t, p);
    const [t2, p2] = ins({ platform: "android", source: "google_play_age_signals", consent_status: "revoked" }); await db.query(t2, p2);
    await db.query("SET LOCAL ROLE service_role");
    assert.equal((await one(`SELECT public.reset_account_age_signal_v1(930001, 'ios') ok`)).ok, true);
    assert.equal((await one(`SELECT public.reset_account_age_signal_v1(930002, 'ios') ok`)).ok, false, "no record: nothing to reset");
    await db.query("RESET ROLE");
    const ios = await one(`SELECT status, lower_bound, upper_bound, consent_status, revision FROM account_age_signals WHERE user_id=930001 AND platform='ios'`);
    assert.deepEqual(ios, { status: "declined", lower_bound: null, upper_bound: null, consent_status: null, revision: 2 });
    const android = await one(`SELECT status, lower_bound, consent_status, revision FROM account_age_signals WHERE user_id=930001 AND platform='android'`);
    assert.deepEqual(android, { status: "shared", lower_bound: 16, consent_status: "revoked", revision: 1 });
    const meta = await one(`SELECT prosecdef, proconfig FROM pg_proc WHERE proname='reset_account_age_signal_v1'`);
    assert.equal(meta.prosecdef, false); assert.deepEqual(meta.proconfig, ["search_path=public"]);
  });
  await check("deleting the account removes its signals and installIds (cascade; the purge manifest classifies both keys as PURGE)", async () => {
    const [t, p] = ins({ user_id: 930002 }); await db.query(t, p);
    const [ti, pi] = installRow({ user_id: 930002 }); await db.query(ti, pi);
    await db.query(`DELETE FROM rora WHERE id=930002`);
    assert.equal(Number((await one(`SELECT count(*) n FROM account_age_signals WHERE user_id=930002`)).n), 0);
    assert.equal(Number((await one(`SELECT count(*) n FROM account_age_install_ids WHERE user_id=930002`)).n), 0);
  });
  await check("push_installations.time_zone and time_zone_reported_at: nullable, bounded, writable by the API role on its row", async () => {
    await db.query("SET LOCAL ROLE service_role");
    await db.query(`UPDATE push_installations SET time_zone='America/Los_Angeles', time_zone_reported_at=now() WHERE installation_id='inst-1' AND user_id=930001`);
    await refused(`UPDATE push_installations SET time_zone=repeat('x', 65) WHERE installation_id='inst-1'`, [], /time_zone/);
    await refused(`UPDATE push_installations SET time_zone='' WHERE installation_id='inst-1'`, [], /time_zone/);
    await db.query(`UPDATE push_installations SET time_zone=NULL, time_zone_reported_at=now() WHERE installation_id='inst-1'`);
    await db.query("RESET ROLE");
  });
  await db.query("ROLLBACK");
  // Rollback: refuses while a signal or an installId exists; drops the empty
  // tables and the reset; keeps both push_installations columns.
  const rollbackRefusal = async (name, pattern) => {
    let ok = false;
    try { await db.query(ROLLBACK); } catch (e) { ok = pattern.test(e.message); await db.query("ROLLBACK").catch(() => {}); }
    if (ok) { checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
    else { failures += 1; checks.push({ name, ok: false }); process.stdout.write(`FAIL ${name}\n`); }
  };
  await db.query(`INSERT INTO account_age_signals(user_id,platform,source,status,observed_at,last_report_status) VALUES (930001,'ios','apple_declared_age_range','unavailable',now(),'unavailable')`);
  await rollbackRefusal("rollback refuses while a signal exists", /account_age_signals_not_empty/);
  await db.query(`DELETE FROM account_age_signals`);
  await db.query(`INSERT INTO account_age_install_ids(user_id, provider_install_id) VALUES (930001, 'inst-synthetic-9')`);
  await rollbackRefusal("rollback refuses while an installId association exists", /account_age_install_ids_not_empty/);
  await db.query(`DELETE FROM account_age_install_ids`);
  await db.query(ROLLBACK);
  const after = await one(`SELECT to_regclass('public.account_age_signals') t, to_regclass('public.account_age_install_ids') i,
    to_regprocedure('public.reset_account_age_signal_v1(bigint,text)') f,
    (SELECT count(*) FROM information_schema.columns WHERE table_name='push_installations' AND column_name IN ('time_zone','time_zone_reported_at')) c`);
  if (!after.t && !after.i && !after.f && Number(after.c) === 2) { checks.push({ name: "rollback drops the empty tables and the reset; keeps both zone columns", ok: true }); process.stdout.write("PASS rollback drops the empty tables and the reset; keeps both zone columns\n"); }
  else { failures += 1; checks.push({ name: "rollback drop", ok: false }); process.stdout.write("FAIL rollback drop\n"); }
} finally { await db.end().catch(() => {}); box.stop(); }
const receipt = { proof: "ageSignalsTimeZone.pgproof", image: "postgres:17", at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, failed: failures, checks };
if (process.env.PROOF_RECEIPT) writeFileSync(process.env.PROOF_RECEIPT, JSON.stringify(receipt, null, 1) + "\n");
process.stdout.write(`${receipt.passed} passed, ${failures} failed\n`);
process.exitCode = failures ? 1 : 0;
