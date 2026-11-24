// REFINEMENT #2704: migration 70 on a disposable PostgreSQL 17 with the live schema of public.push_installations
// (tests/fixtures/migration70Schema.sql: read-only schema dump, 23 Nov 2026, with service_role's live table grant).
// Existing rows keep every value and read apns_environment NULL; the CHECK takes NULL, 'production', 'development'
// and nothing else; the runtime identity (service_role) can write and read the column with no new grant; the
// migration re-runs cleanly; verify.sql runs read-only; the rollback removes exactly the column and its CHECK.
//   node tests/migration70PushApnsEnvironment.pgproof.mjs      (docker, image postgres:17)
import assert from "node:assert/strict";
import fs from "node:fs";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const SCHEMA = read("./fixtures/migration70Schema.sql");
const MIGRATION = read("../scripts/sql/PLATFORM_SWEEP_2026-11-23_70_push_apns_environment.sql");
const VERIFY = read("../scripts/sql/PLATFORM_SWEEP_2026-11-23_70_push_apns_environment.verify.sql");
const ROLLBACK = read("../scripts/sql/PLATFORM_SWEEP_2026-11-23_70_push_apns_environment.rollback.sql");

const db = await startDisposablePostgres("m70", { image: "postgres:17" });
let passed = 0;
const check = async (name, fn) => { await fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); };
const row = (n) => [`00000000-0000-4000-8000-00000000000${n}`, `hash-${"x".repeat(16)}-${n}`];
const insert = (n) => db.query(`INSERT INTO public.push_installations(installation_id,platform,provider,app_namespace,environment,token_hash,token_sealed,
    user_id,attachment_revision,attached_at,expires_at) VALUES($1,'ios','apns','com.rorasocial.app','development',$2,'sealed',28,3,now(),now()+interval '90 days')`, row(n));
const snapshot = async () => (await db.query("SELECT installation_id, environment, token_hash, attachment_revision, notifications_enabled, last_seen_at FROM public.push_installations ORDER BY id")).rows;
const failsWith = async (sql, params, code) => {
  try { await db.query(sql, params); } catch (error) { assert.equal(error.code, code, error.message); return; }
  assert.fail(`expected ${code}: ${sql}`);
};

try {
  await db.query(SCHEMA);
  await insert(1); await insert(2);
  const before = await snapshot();

  await check("forward: the column is added nullable with no default; every existing row is unchanged and reads NULL", async () => {
    await db.query(MIGRATION);
    assert.deepEqual(await snapshot(), before);
    const values = (await db.query("SELECT apns_environment FROM public.push_installations")).rows.map((r) => r.apns_environment);
    assert.deepEqual(values, [null, null]);
    const col = (await db.query("SELECT is_nullable, column_default FROM information_schema.columns WHERE table_name='push_installations' AND column_name='apns_environment'")).rows[0];
    assert.deepEqual(col, { is_nullable: "YES", column_default: null });
  });

  await check("CHECK: NULL, 'production' and 'development' are taken; anything else is refused (23514)", async () => {
    await db.query("UPDATE public.push_installations SET apns_environment='production' WHERE installation_id=$1", [row(1)[0]]);
    await db.query("UPDATE public.push_installations SET apns_environment='development' WHERE installation_id=$1", [row(2)[0]]);
    await db.query("UPDATE public.push_installations SET apns_environment=NULL WHERE installation_id=$1", [row(2)[0]]);
    await failsWith("UPDATE public.push_installations SET apns_environment='sandbox' WHERE installation_id=$1", [row(1)[0]], "23514");
    await failsWith("UPDATE public.push_installations SET apns_environment='' WHERE installation_id=$1", [row(1)[0]], "23514");
  });

  await check("runtime identity: service_role writes the column conditionally on the token hash (as rememberApnsEnvironment does) and reads it back, with no new grant", async () => {
    // One connection per db.query: the role switch and its statements run as one simple-protocol batch.
    const [id, hash] = row(2);
    const results = await db.query(`BEGIN; SET LOCAL ROLE service_role;
      UPDATE public.push_installations SET apns_environment='development' WHERE installation_id='${id}' AND token_hash='not-the-sent-token' RETURNING installation_id;
      UPDATE public.push_installations SET apns_environment='development' WHERE installation_id='${id}' AND token_hash='${hash}' RETURNING apns_environment;
      SELECT apns_environment, current_user AS who FROM public.push_installations WHERE installation_id='${id}';
      COMMIT;`);
    const [, , stale, hit, readBack] = results;
    assert.equal(stale.rowCount, 0, "a rotated token is never stamped");
    assert.equal(hit.rows[0].apns_environment, "development");
    assert.deepEqual(readBack.rows[0], { apns_environment: "development", who: "service_role" });
  });

  await check("idempotent: a second run changes nothing and adds no second constraint", async () => {
    const valuesBefore = (await db.query("SELECT installation_id, apns_environment FROM public.push_installations ORDER BY id")).rows;
    await db.query(MIGRATION);
    assert.deepEqual((await db.query("SELECT installation_id, apns_environment FROM public.push_installations ORDER BY id")).rows, valuesBefore);
    const n = (await db.query("SELECT count(*)::int n FROM pg_constraint WHERE conrelid='public.push_installations'::regclass AND conname='push_installations_apns_environment_check'")).rows[0].n;
    assert.equal(n, 1);
  });

  await check("verify.sql runs read-only and reports the column, the CHECK and the unchanged grants", async () => {
    const results = await db.query(`BEGIN; SET TRANSACTION READ ONLY;\n${VERIFY}\nROLLBACK;`);
    const rows = results.flatMap((r) => r.rows || []).map((r) => Object.values(r));
    const byTag = (tag) => rows.filter((r) => r[0] === tag);
    assert.deepEqual(byTag("column")[0], ["column", "apns_environment", "text", "YES", true]);
    assert.equal(byTag("check")[0][2], true, "CHECK validated");
    assert.deepEqual(byTag("service_role_column")[0], ["service_role_column", "INSERT,SELECT,UPDATE"]);
    assert.deepEqual(byTag("rls")[0], ["rls", true, false]);
    assert.equal(byTag("comment")[0][1], true);
  });

  await check("rollback removes exactly the column and its CHECK; every other value is as before the migration", async () => {
    await db.query(ROLLBACK);
    const col = (await db.query("SELECT count(*)::int n FROM information_schema.columns WHERE table_name='push_installations' AND column_name='apns_environment'")).rows[0].n;
    assert.equal(col, 0);
    assert.deepEqual(await snapshot(), before);
    await db.query(MIGRATION); // and forward again, as production will stay
  });

  process.stdout.write(`\nmigration 70 proof: ${passed}/6 PASS\n`);
} finally {
  db.stop();
}
