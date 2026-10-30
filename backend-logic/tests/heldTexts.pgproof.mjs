// PLATFORM-SWEEP migration 11 (PS-SAFE-API-011 hold tier): public.held_texts on
// a disposable PostgreSQL 17, then the REAL held-text store
// (moderationArch/textSafety/heldTextService.js) through the backend's runtime
// role (service_role, BYPASSRLS as live) via tests/helpers/pgRestSubset.mjs
// (not PostgREST). Synthetic ids; only the nonsense canary as text.
//
//   node tests/heldTexts.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "proof";
const held = await import("../moderationArch/textSafety/heldTextService.js");
pg.types.setTypeParser(1184, (v) => v);
const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-10-30_11_held_texts.sql"), ROLLBACK = SQL("PLATFORM_SWEEP_2026-10-30_11_held_texts.rollback.sql");
const box = await startDisposablePostgres("held-texts", { image: "postgres:17" });
const admin = new pg.Client({ connectionString: box.connectionString }), runtime = new pg.Client({ connectionString: box.connectionString });
const checks = []; let failures = 0;
async function step(name, run) {
  try { await run(); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; checks.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const denied = async (client, sql, params = []) => { try { await client.query(sql, params); return false; } catch (e) { return e.code; } };
const fakeReq = (over = {}) => ({ method: "POST", route: { path: "/messages/send" }, params: {}, body: { threadId: 2, text: "[sweep-test] zqxv-canary-hold" },
  headers: { "idempotency-key": "11111111-2222-4333-8444-555555555555" }, get(name) { return this.headers[String(name).toLowerCase()]; }, user: { id: 960001 }, ...over });
try {
  for (const c of [admin, runtime]) await c.connect();
  await admin.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END $$;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY); INSERT INTO rora SELECT g FROM generate_series(960001, 960003) g;`);
  await step("migration 11 applies, and applies again (idempotent)", async () => { await admin.query(MIGRATION); await admin.query(MIGRATION); });
  await step("catalog: RLS on, no policy; service_role SELECT/INSERT/UPDATE/DELETE only; anon and authenticated have nothing", async () => {
    const r = (await admin.query(`SELECT relrowsecurity FROM pg_class WHERE oid='public.held_texts'::regclass`)).rows[0];
    assert.equal(r.relrowsecurity, true);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM pg_policies WHERE tablename='held_texts'`)).rows[0].n, 0);
    for (const [role, privs] of [["service_role", ["SELECT", "INSERT", "UPDATE", "DELETE"]], ["anon", []], ["authenticated", []]]) {
      for (const p of ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE"]) {
        const has = (await admin.query(`SELECT has_table_privilege($1, 'public.held_texts', $2) h`, [role, p])).rows[0].h;
        assert.equal(has, privs.includes(p), `${role} ${p}`);
      }
    }
  });
  await runtime.query("SET ROLE service_role");
  const db = createPgRestSubset(runtime);
  await step("D-066: the REAL store holds a request and reads it back through service_role", async () => {
    const out = await held.holdRequest({ req: fakeReq(), surface: "main_dm", texts: ["[sweep-test] zqxv-canary-hold"], matched: ["canary.hold"], versions: ["operator-2026-10-30.2"] }, { db });
    assert.match(out.heldId, /^[0-9a-f-]{36}$/);
    assert.deepEqual(out.target, { type: "main_thread", id: "2" });
    const items = await held.listOwnHeldTexts({ userId: 960001 }, { db });
    assert.equal(items.length, 1);
    assert.equal(items[0].text, "[sweep-test] zqxv-canary-hold");
    assert.equal((await admin.query(`SELECT state, expires_at - created_at = interval '14 days' AS fourteen FROM held_texts`)).rows[0].fourteen, true);
  });
  await step("receipt-first in real SQL: the same operation key returns the same held id (unique index), one row", async () => {
    const again = await held.holdRequest({ req: fakeReq(), surface: "main_dm", texts: ["[sweep-test] zqxv-canary-hold"], matched: ["canary.hold"], versions: ["v"] }, { db });
    const first = (await admin.query(`SELECT id FROM held_texts`)).rows;
    assert.equal(first.length, 1);
    assert.equal(again.heldId, first[0].id);
  });
  await step("anon and authenticated cannot read or write held text (42501)", async () => {
    for (const role of ["anon", "authenticated"]) {
      const c = new pg.Client({ connectionString: box.connectionString }); await c.connect();
      try {
        await c.query(`SET ROLE ${role}`);
        assert.equal(await denied(c, `SELECT * FROM held_texts`), "42501");
        assert.equal(await denied(c, `INSERT INTO held_texts(user_id,surface,route_method,route_path,kind,request,text_digest,term_ids,list_versions) VALUES (960002,'main_dm','POST','/x','create','{}','${"a".repeat(64)}','{}','{}')`), "42501");
      } finally { await c.end(); }
    }
  });
  await step("CHECKs: no text once decided; held always has text; decided rows carry decision time and retention; bad shapes refused", async () => {
    const base = `user_id,surface,route_method,route_path,kind,text_digest,term_ids,list_versions`;
    const vals = `960002,'main_dm','POST','/x','create','${"b".repeat(64)}','{}','{}'`;
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request) VALUES (${vals},NULL)`), "23514", "held without text");
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request,state,decided_at,retain_until) VALUES (${vals},'{}','refused',now(),now()+interval '1 year')`), "23514", "decided with text");
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request,state) VALUES (${vals},NULL,'refused')`), "23514", "decided without its decision time");
    assert.equal(await admin.query(`INSERT INTO held_texts(${base},request,state,decided_at,retain_until) VALUES (${vals},NULL,'refused',now(),now()+interval '1 year')`).then(() => true), true);
    assert.equal(await denied(admin, `INSERT INTO held_texts(user_id,surface,route_method,route_path,kind,request,text_digest,term_ids,list_versions) VALUES (960002,'Main DM','POST','/x','create','{}','${"c".repeat(64)}','{}','{}')`), "23514", "surface shape");
    assert.equal(await denied(admin, `INSERT INTO held_texts(user_id,surface,route_method,route_path,kind,request,text_digest,term_ids,list_versions) VALUES (960002,'main_dm','GET','/x','create','{}','${"c".repeat(64)}','{}','{}')`), "23514", "method");
    assert.equal(await denied(admin, `INSERT INTO held_texts(user_id,surface,route_method,route_path,kind,request,text_digest,term_ids,list_versions) VALUES (960002,'main_dm','POST','/x','create', jsonb_build_object('text', repeat('x', 70000)),'${"c".repeat(64)}','{}','{}')`), "23514", "request size");
  });
  await step("account deletion cascades: deleting the person removes their held text and decision records", async () => {
    await admin.query(`DELETE FROM rora WHERE id IN (960001, 960002)`);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM held_texts`)).rows[0].n, 0);
  });
  await step("rollback refuses while any row exists, then drops the table when empty", async () => {
    await held.holdRequest({ req: fakeReq({ user: { id: 960003 } }), surface: "main_dm", texts: ["x"], matched: ["canary.hold"], versions: ["v"] }, { db });
    await assert.rejects(admin.query(ROLLBACK), /held_texts has rows/);
    await admin.query("ROLLBACK").catch(() => {});
    await admin.query(`DELETE FROM held_texts`);
    await admin.query(ROLLBACK);
    assert.equal((await admin.query(`SELECT to_regclass('public.held_texts') t`)).rows[0].t, null);
  });
} finally {
  for (const c of [admin, runtime]) await c.end().catch(() => {});
  box.stop();
}
const receipt = { proof: "heldTexts.pgproof", image: "postgres:17", at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, failed: failures, checks };
if (process.env.PROOF_RECEIPT) writeFileSync(process.env.PROOF_RECEIPT, JSON.stringify(receipt, null, 1) + "\n");
process.stdout.write(`${receipt.passed} passed, ${failures} failed\n`);
process.exitCode = failures ? 1 : 0;
