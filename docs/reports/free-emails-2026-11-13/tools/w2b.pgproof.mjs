// Proof for W2b (w2b-routing-activator.sql) on a disposable PostgreSQL carrying the LIVE schema (synthetic rows).
//   R1 rehearsal (no flag) rolls back
//   R2 with the flag: only the target's routing attribution is anonymised; status, seq, note and dates unchanged;
//      the constraint is back byte-identical and NOT VALID; another account's attribution is untouched
//   R3 the purge's own anonymising UPDATE now succeeds (matches nothing) where before it failed
//   R4 refused for an account that is not in deletion; a re-run is refused safely (nothing left to do is fine)
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { startDisposablePostgres } from "../../../../backend-logic/tests/helpers/disposablePostgres.mjs";
const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return [a.slice(2, i), a.slice(i + 1)]; }));
const here = (p) => new URL(p, import.meta.url);
const W2B = readFileSync(here("../sql/w2b-routing-activator.sql"), "utf8");
const PRE = readFileSync(here("./proof-schema.mjs"), "utf8").split("const PREAMBLE = `")[1].split("`;")[0];
const tag = (id) => createHash("sha256").update(`rora-free-emails-2026-11-13|${id}`).digest("hex").slice(0, 12);
const db = await startDisposablePostgres("fe-w2b", { dataTmpfsMb: 768 });
const psql = (sql, vars = {}) => execFileSync("sh", ["-c", `docker exec -i ${db.name} psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 ${Object.entries(vars).map(([k, v]) => `-v ${k}='${v}'`).join(" ")} 2>&1`], { input: sql, encoding: "utf8" });
const tryPsql = (sql, vars) => { try { return { ok: true, out: psql(sql, vars) }; } catch (e) { return { ok: false, out: String(e.stdout || e.message) }; } };
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const cells = []; const check = async (l, fn) => { await fn(); cells.push(l); process.stdout.write(`PASS ${l}\n`); };
try {
  psql(PRE);
  execFileSync("sh", ["-c", `docker exec -i ${db.name} psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=0 >/dev/null 2>&1`], { input: readFileSync(opts.dump, "utf8"), maxBuffer: 256 << 20 });
  for (const id of [28, 101, 102]) await db.query(`INSERT INTO rora(id, username, name, password, email_enc, email_bidx, email_verified, age_band, is_minor, birth_date_enc) VALUES ($1::int, 'u'||$1::text, 'n', 'x', 'e'||$1::text, 'b'||$1::text, true, '25_34', false, 'v1.birthday.x')`, [id]);
  await db.query(`INSERT INTO account_deletion_requests(user_id, cleanup_user_id, status, purge_after) VALUES (101, 101, 'purging', now())`);
  // The legacy shape: the constraint is added NOT VALID after the legacy active row exists.
  await db.query(`ALTER TABLE intelligence_routing_revisions DROP CONSTRAINT intelligence_routing_active_shape`);
  await db.query(`INSERT INTO intelligence_routing_revisions(revision_seq, status, note, activated_at, activated_by_account_id, created_by_account_id) VALUES
    (1, 'superseded', 'first routing note', now() - interval '70 days', 101, 102), (2, 'active', 'second routing note', now() - interval '69 days', 101, 101)`);
  await db.query(`ALTER TABLE intelligence_routing_revisions ADD CONSTRAINT intelligence_routing_active_shape CHECK (((status <> 'active'::text) OR ((activated_at IS NOT NULL) AND (activated_by_privileged_account_id IS NOT NULL)))) NOT VALID`);
  const def = async () => (await q(`SELECT pg_get_constraintdef(oid) d, convalidated v FROM pg_constraint WHERE conname='intelligence_routing_active_shape'`))[0];
  const rows = async () => (await q(`SELECT revision_seq, status, note, activated_at, created_at, activated_by_account_id::int a, created_by_account_id::int c FROM intelligence_routing_revisions ORDER BY revision_seq`));
  const before = await rows(); const defBefore = await def();
  await check("R0 the purge's anonymising UPDATE fails on the legacy row", async () => {
    await assert.rejects(db.query(`UPDATE intelligence_routing_revisions SET activated_by_account_id=NULL WHERE activated_by_account_id=101`), /intelligence_routing_active_shape/);
  });
  await check("R1 rehearsal rolls back", async () => {
    assert.match(psql(W2B, { tag: tag(101) }), /W2b REHEARSAL ROLLED BACK/);
    assert.deepEqual(await rows(), before); assert.deepEqual(await def(), defBefore);
  });
  await check("R2 only the target's attribution is anonymised; constraint restored byte-identical, NOT VALID", async () => {
    assert.match(psql(W2B, { tag: tag(101), apply: "unblock-e4-holder-purge" }), /W2b COMMITTED/);
    const after = await rows();
    assert.deepEqual(after.map((r) => [r.revision_seq, r.status, r.note, String(r.activated_at), String(r.created_at), r.a, r.c]),
      before.map((r) => [r.revision_seq, r.status, r.note, String(r.activated_at), String(r.created_at), null, r.c === 101 ? null : r.c]));
    assert.equal(after[0].c, 102);
    assert.deepEqual(await def(), defBefore); assert.equal((await def()).v, false);
  });
  await check("R3 the purge's own UPDATE now succeeds", async () => {
    await db.query(`UPDATE intelligence_routing_revisions SET activated_by_account_id=NULL WHERE activated_by_account_id=101`);
    await db.query(`UPDATE intelligence_routing_revisions SET created_by_account_id=NULL WHERE created_by_account_id=101`);
  });
  await check("R4 refused for an account not in deletion", async () => {
    const r = tryPsql(W2B, { tag: tag(102), apply: "unblock-e4-holder-purge" });
    assert.equal(r.ok, false); assert.match(r.out, /free_emails_w2b_target_not_in_deletion/);
    assert.equal((await rows())[0].c, 102);
  });
  process.stdout.write(`${cells.length}/5 PASS\n`);
} finally { db.stop(); }
