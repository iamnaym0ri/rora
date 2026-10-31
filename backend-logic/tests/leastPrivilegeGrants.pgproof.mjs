// PLATFORM-SWEEP migration 10 (PS-SEC-DB-004/016/017): least-privilege grants,
// on a disposable PostgreSQL 17 rebuilt from the LIVE read-only plan
// (docs/reports/platform-sweep-2026-10/server/evidence/catalog/
// r2-grants-plan-results.json): every granted table with RLS on and its exact
// anon/authenticated ACL, every live policy's table/roles/command/permissive
// (expressions replaced by false: the migration reads only those four), the
// membership helpers with their live EXECUTE grantees. Then the exact migration
// and rollback files. No production connection.
//
//   node tests/leastPrivilegeGrants.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const PLAN = JSON.parse(readFileSync(new URL("../../docs/reports/platform-sweep-2026-10/server/evidence/catalog/r2-grants-plan-results.json", import.meta.url), "utf8")).result;
const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-10-30_10_least_privilege_grants.sql");
const ROLLBACK = SQL("PLATFORM_SWEEP_2026-10-30_10_least_privilege_grants.rollback.sql");
const box = await startDisposablePostgres("least-privilege", { image: "postgres:17" });
const admin = new pg.Client({ connectionString: box.connectionString });
const checks = []; let failures = 0;
async function step(name, run) {
  try { await run(); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; checks.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const ident = (s) => `"${String(s).replace(/"/g, '""')}"`;
const tables = [...new Set(PLAN.grants.rows.map((g) => g.relname))].sort();
const acl = async () => (await admin.query(`SELECT c.relname, r.rolname grantee, a.privilege_type priv FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  CROSS JOIN LATERAL aclexplode(c.relacl) a JOIN pg_roles r ON r.oid=a.grantee WHERE n.nspname='public' AND c.relkind='r' ORDER BY 1,2,3`)).rows.map((x) => `${x.relname}|${x.grantee}|${x.priv}`);
const fnAcl = async () => (await admin.query(`SELECT p.proname, coalesce((SELECT array_agg(CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE r.rolname END ORDER BY 1)
  FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a LEFT JOIN pg_roles r ON r.oid=a.grantee WHERE a.privilege_type='EXECUTE'), '{}')::text g
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' ORDER BY 1`)).rows.map((x) => `${x.proname}|${x.g}`);

try {
  await admin.connect();
  await admin.query(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;`);
  for (const t of tables) {
    await admin.query(`CREATE TABLE public.${ident(t)} (id bigint); ALTER TABLE public.${ident(t)} ENABLE ROW LEVEL SECURITY; GRANT ALL ON public.${ident(t)} TO service_role;`);
  }
  for (const g of PLAN.grants.rows) await admin.query(`GRANT ${g.priv} ON public.${ident(g.relname)} TO ${g.grantee}`);
  let n = 0;
  for (const p of PLAN.policies.rows) {
    if (!tables.includes(p.tablename)) continue;
    const roles = p.roles.map((r) => (r === "public" ? "public" : ident(r))).join(", ");
    const expr = p.cmd === "INSERT" ? "WITH CHECK (false)" : p.cmd === "SELECT" || p.cmd === "DELETE" ? "USING (false)" : "USING (false) WITH CHECK (false)";
    await admin.query(`CREATE POLICY p${n += 1} ON public.${ident(p.tablename)} AS ${p.permissive} FOR ${p.cmd} TO ${roles} ${expr}`);
  }
  for (const h of PLAN.helpers.rows) {
    const args = h.args;
    await admin.query(`CREATE FUNCTION public.${h.proname}(${args}) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public AS 'SELECT false';
      REVOKE ALL ON FUNCTION public.${h.proname}(${args}) FROM PUBLIC;`);
    for (const g of h.execute_grantees.replace(/[{}]/g, "").split(",").filter((x) => x && x !== "postgres")) {
      await admin.query(`GRANT EXECUTE ON FUNCTION public.${h.proname}(${args}) TO ${g === "PUBLIC" ? "PUBLIC" : g}`);
    }
  }
  const before = await acl(); const beforeFn = await fnAcl();
  const revokeList = []; const ORDER = MIGRATION.match(/^REVOKE [A-Z, ]+ ON public\.\S+ FROM \w+;$/gm);
  for (const line of ORDER) { const [, privs, t, r] = /^REVOKE ([A-Z, ]+) ON public\.(\S+) FROM (\w+);$/.exec(line); for (const pv of privs.split(", ")) revokeList.push(`${t}|${r}|${pv}`); }

  await step(`the rebuilt plan matches the live counts (${PLAN.grants.rowCount} grants, ${tables.length} tables, ${PLAN.helpers.rowCount} helpers)`, async () => {
    assert.equal(before.filter((x) => /\|(anon|authenticated)\|/.test(x)).length, PLAN.grants.rowCount);
    assert.equal(revokeList.length, 852);
  });
  await step("migration 10 applies; every listed privilege is gone, every kept one remains, service_role untouched", async () => {
    await admin.query(MIGRATION);
    const after = new Set(await acl());
    for (const x of revokeList) assert.equal(after.has(x), false, `still granted: ${x}`);
    const kept = before.filter((x) => !revokeList.includes(x));
    for (const x of kept) assert.equal(after.has(x), true, `lost: ${x}`);
    assert.equal(after.size, kept.length);
    assert.deepEqual([...after].filter((x) => x.includes("|service_role|")).sort(), before.filter((x) => x.includes("|service_role|")).sort());
  });
  await step("004: no anon/authenticated privilege of any write class remains on the three moderation tables", async () => {
    const after = await acl();
    for (const t of ["moderation_subject_state", "moderation_policy_versions", "verse_owner_audit_events"]) {
      assert.deepEqual(after.filter((x) => x.startsWith(`${t}|`) && /\|(anon|authenticated)\|/.test(x)), [], t);
    }
  });
  await step("TRUNCATE, REFERENCES and TRIGGER are gone from anon and authenticated on every table", async () => {
    assert.deepEqual((await acl()).filter((x) => /\|(anon|authenticated)\|(TRUNCATE|REFERENCES|TRIGGER)$/.test(x)), []);
  });
  await step("016: anon loses EXECUTE on the five id-taking helpers; authenticated and service_role keep it; get_app_user_id unchanged", async () => {
    const after = await fnAcl();
    for (const name of ["has_active_subaccount_for_versetype", "is_active_chat_room_member", "is_active_verse_member", "owns_verse_of_chat_room", "shares_active_user_created_verse"]) {
      const row = after.find((x) => x.startsWith(`${name}|`));
      assert.ok(!/anon/.test(row) && /authenticated/.test(row) && /service_role/.test(row), row);
    }
    assert.equal(after.find((x) => x.startsWith("get_app_user_id|")), beforeFn.find((x) => x.startsWith("get_app_user_id|")));
  });
  await step("behaviour: anon is refused TRUNCATE and an unbacked INSERT (42501); service_role still writes", async () => {
    const c = new pg.Client({ connectionString: box.connectionString }); await c.connect();
    try {
      await c.query("SET ROLE anon");
      await assert.rejects(c.query("TRUNCATE public.moderation_subject_state"), (e) => e.code === "42501");
      await assert.rejects(c.query("INSERT INTO public.moderation_subject_state(id) VALUES (1)"), (e) => e.code === "42501");
      await assert.rejects(c.query("SELECT public.is_active_verse_member(1, 1)"), (e) => e.code === "42501");
      await c.query("RESET ROLE; SET ROLE service_role");
      await c.query("INSERT INTO public.moderation_subject_state(id) VALUES (1)");
      assert.equal((await c.query("SELECT count(*)::int n FROM public.moderation_subject_state")).rows[0].n, 1);
    } finally { await c.end(); }
  });
  await step("idempotent: applying migration 10 again changes nothing", async () => {
    const once = await acl(); await admin.query(MIGRATION); assert.deepEqual(await acl(), once);
  });
  await step("rollback restores the exact original ACLs (tables and functions)", async () => {
    await admin.query(ROLLBACK);
    assert.deepEqual((await acl()).sort(), [...before].sort());
    assert.deepEqual(await fnAcl(), beforeFn);
  });
  await step("drift guard: a new permissive policy backing a listed write refuses the migration (nothing changes)", async () => {
    await admin.query(`CREATE POLICY drift ON public.call_participants AS PERMISSIVE FOR INSERT TO anon WITH CHECK (false)`);
    const snap = await acl();
    await assert.rejects(admin.query(MIGRATION), /migration 10 drift: a policy now backs anon INSERT on call_participants/);
    await admin.query("ROLLBACK").catch(() => {});
    assert.deepEqual(await acl(), snap);
    await admin.query(`DROP POLICY drift ON public.call_participants`);
  });
  await step("drift guard: a missing listed table refuses the migration", async () => {
    await admin.query(`ALTER TABLE public.call_participants RENAME TO call_participants_moved`);
    await assert.rejects(admin.query(MIGRATION), /migration 10 drift: table call_participants is missing/);
    await admin.query("ROLLBACK").catch(() => {});
    await admin.query(`ALTER TABLE public.call_participants_moved RENAME TO call_participants`);
  });
} finally {
  await admin.end().catch(() => {});
  box.stop();
}
const receipt = { proof: "leastPrivilegeGrants.pgproof", image: "postgres:17", at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, failed: failures, checks };
if (process.env.PROOF_RECEIPT) writeFileSync(process.env.PROOF_RECEIPT, JSON.stringify(receipt, null, 1) + "\n");
process.stdout.write(`${receipt.passed} passed, ${failures} failed\n`);
process.exitCode = failures ? 1 : 0;
