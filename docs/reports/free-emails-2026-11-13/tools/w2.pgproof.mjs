// Proof for W2 (w2-delete-confirmed-accounts.sql) on a disposable PostgreSQL carrying the LIVE production schema
// (schema-only dump, synthetic rows only). Nothing here touches production.
//   P1 only the tagged accounts get a deletion request; it is due now with holdDays 0; their Verses close;
//      the "closed" notices go to the OTHER members only, never to a deleted account
//   P2 a re-run changes nothing (same requests, no new notices, no error)
//   P3 a legal hold refuses the whole run before any write
//   P4 accounts 28, 30 and a protected tag are refused outright
//   P5 the purge the essential worker then runs (live claim -> steps -> purge_account_database_v2 with the backend
//      manifest -> finish) erases exactly the tagged accounts; 28, 30, the held account and a bystander remain
//   node w2.pgproof.mjs --dump=/abs/schema-public.sql
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { startDisposablePostgres } from "../../../../backend-logic/tests/helpers/disposablePostgres.mjs";
import { flattenManifest } from "../../../../backend-logic/roraArch/contracts/accountDeletion.js";

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return [a.slice(2, i), a.slice(i + 1)]; }));
const here = (p) => new URL(p, import.meta.url);
const W2 = readFileSync(here("../sql/w2-delete-confirmed-accounts.sql"), "utf8");
const PRE = readFileSync(here("./proof-schema.mjs"), "utf8").split("const PREAMBLE = `")[1].split("`;")[0];
const tag = (id) => createHash("sha256").update(`rora-free-emails-2026-11-13|${id}`).digest("hex").slice(0, 12);

const db = await startDisposablePostgres("fe-w2", { dataTmpfsMb: 768 });
const psql = (sql, vars = {}) => execFileSync("sh", ["-c", `docker exec -i ${db.name} psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 ${Object.entries(vars).map(([k, v]) => `-v ${k}='${v}'`).join(" ")} 2>&1`], { input: sql, encoding: "utf8" });
const tryPsql = (sql, vars) => { try { return { ok: true, out: psql(sql, vars) }; } catch (e) { return { ok: false, out: String(e.stdout || e.message) }; } };
const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const cells = [];
const check = async (label, fn) => { await fn(); cells.push(label); process.stdout.write(`PASS ${label}\n`); };
try {
  psql(PRE);
  execFileSync("sh", ["-c", `docker exec -i ${db.name} psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=0 >/dev/null 2>&1`], { input: readFileSync(opts.dump, "utf8"), maxBuffer: 256 << 20 });
  // Accounts: 28, 30, brand stand-in 900, targets 101 (empty) and 102 (owns Verse 9001 with 28/30 as members),
  // held 103, bystander 104 (owns Verse 9002, 102 is a member there).
  const ids = [28, 30, 900, 101, 102, 103, 104];
  for (const id of ids) {
    await db.query(`INSERT INTO rora(id, username, name, password, email_enc, email_bidx, email_verified, age_band, is_minor, birth_date_enc, created_at)
      VALUES ($1::int, 'u' || $1::text, 'n', '$2b$10$x', 'v1.email.x' || $1::text, 'bidx' || $1::text, true, '25_34', false, 'v1.birthday.x', now() - interval '60 days')`, [id]);
  }
  for (const [vid, owner] of [[9001, 102], [9002, 104], [9003, 28]]) {
    await db.query(`INSERT INTO verses(id, verse_id, compiled_payload, slug, owner_user_id, template_key) VALUES ($1::int, $1::int, '{}', 's' || $1::text, $2, 'aesthetic_club')`, [vid, owner]);
  }
  let m = 1;
  for (const [vid, uid, role] of [[9001, 102, "owner"], [9001, 28, "member"], [9001, 30, "member"], [9002, 104, "owner"], [9002, 102, "member"], [9003, 28, "owner"]]) {
    await db.query(`INSERT INTO verse_memberships(id, verse_id, user_id, role, status) VALUES ($1, $2, $3, $4, 'active')`, [m++, vid, uid, role]);
  }
  // A live hold for 103: a pending known-content preservation, which account_child_safety_hold_v1 reads.
  await db.query(`INSERT INTO child_safety_known_content_pending(evidence_id, vendor_test, uploader_user_id, preserve_until, operation)
                  VALUES (gen_random_uuid(), false, 103, clock_timestamp() + interval '1 year 1 day', '{}'::jsonb)`);
  assert.ok((await rows(`SELECT account_child_safety_hold_v1(103) h`))[0].h, "hold seeded");
  const protectedTags = `{${tag(900)}}`;
  const targets = `{${tag(101)},${tag(102)}}`;

  await check("P1 only the tagged accounts; due now, holdDays 0; Verses closed; notices to other members only", async () => {
    const out = psql(W2, { tags: targets, protected_tags: protectedTags });
    const reqs = await rows(`SELECT cleanup_user_id::int u, status, purge_after <= clock_timestamp() due, plan_snapshot->>'holdDays' hold, forced FROM account_deletion_requests ORDER BY 1`);
    assert.deepEqual(reqs.map((r) => [r.u, r.status, r.due, r.hold, r.forced]), [[101, "pending", true, "0", false], [102, "pending", true, "0", false]], out);
    assert.equal((await rows(`SELECT status FROM verses WHERE verse_id=9001`))[0].status, "archived");
    assert.equal((await rows(`SELECT status FROM verses WHERE verse_id=9002`))[0].status, "active");
    assert.equal((await rows(`SELECT status FROM verses WHERE verse_id=9003`))[0].status, "active");
    const notices = await rows(`SELECT verse_id::int v, recipient_id::int r FROM account_lifecycle_notices ORDER BY 1, 2`);
    assert.deepEqual(notices.map((n) => [n.v, n.r]), [[9001, 28], [9001, 30]]);
    assert.equal((await rows(`SELECT count(*)::int n FROM verse_dormancy_records WHERE restore_after > clock_timestamp()`))[0].n, 0);
  });
  await check("P2 a re-run changes nothing", async () => {
    const before = await rows(`SELECT id, purge_after FROM account_deletion_requests ORDER BY id`);
    psql(W2, { tags: targets, protected_tags: protectedTags });
    assert.deepEqual(await rows(`SELECT id, purge_after FROM account_deletion_requests ORDER BY id`), before);
    assert.equal((await rows(`SELECT count(*)::int n FROM account_lifecycle_notices`))[0].n, 2);
  });
  await check("P3 a legal hold refuses the whole run before any write", async () => {
    const r = tryPsql(W2, { tags: `{${tag(103)},${tag(101)}}`, protected_tags: protectedTags });
    assert.equal(r.ok, false); assert.match(r.out, /free_emails_w2_legal_hold/);
    assert.equal((await rows(`SELECT count(*)::int n FROM account_deletion_requests WHERE cleanup_user_id=103`))[0].n, 0);
  });
  await check("P4 accounts 28, 30 and a protected tag are refused", async () => {
    for (const t of [tag(28), tag(30), tag(900)]) {
      const r = tryPsql(W2, { tags: `{${t}}`, protected_tags: protectedTags });
      assert.equal(r.ok, false); assert.match(r.out, /free_emails_w2_protected_account/);
    }
    assert.equal((await rows(`SELECT count(*)::int n FROM account_deletion_requests WHERE cleanup_user_id IN (28,30,900)`))[0].n, 0);
  });
  await check("P5 the worker's purge erases exactly the tagged accounts", async () => {
    const manifest = JSON.stringify(flattenManifest());
    for (const { id } of await rows(`SELECT id FROM account_deletion_requests WHERE status='pending' ORDER BY id`)) {
      const [claim] = await rows(`SELECT * FROM claim_account_purge_v2($1)`, [id]);
      assert.ok(claim, "claim");
      for (const step of ["media", "derived_data", "retained_copies"]) await db.query(`SELECT record_account_cleanup_step_v2($1,$2,$3,NULL)`, [id, claim.claim_token, step]);
      await db.query(`SELECT purge_account_database_v2($1,$2,$3::jsonb,NULL)`, [id, claim.claim_token, manifest]);
      for (const step of ["database", "sessions"]) await db.query(`SELECT record_account_cleanup_step_v2($1,$2,$3,NULL)`, [id, claim.claim_token, step]);
      await db.query(`SELECT finish_account_purge_v2($1,$2)`, [id, claim.claim_token]);
    }
    assert.deepEqual((await rows(`SELECT id FROM rora ORDER BY id`)).map((r) => r.id), [28, 30, 103, 104, 900]);
    assert.deepEqual((await rows(`SELECT status FROM account_deletion_requests ORDER BY id`)).map((r) => r.status), ["purged", "purged"]);
    const v = (await rows(`SELECT owner_user_id, status FROM verses WHERE verse_id=9001`))[0];
    assert.equal(v.owner_user_id, null); assert.equal(v.status, "archived");
    assert.equal((await rows(`SELECT count(*)::int n FROM verse_memberships WHERE user_id IN (101,102)`))[0].n, 0);
    assert.equal((await rows(`SELECT count(*)::int n FROM verse_memberships WHERE user_id IN (28,30,104)`))[0].n, 4);
    // A re-run after the purge resolves nothing and writes nothing.
    psql(W2, { tags: targets, protected_tags: protectedTags });
    assert.equal((await rows(`SELECT count(*)::int n FROM account_deletion_requests`))[0].n, 2);
  });
  process.stdout.write(`${cells.length}/5 PASS\n`);
} finally { db.stop(); }
