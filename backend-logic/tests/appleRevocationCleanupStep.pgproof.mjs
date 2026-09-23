// THE CLEANUP-STEP VOCABULARY IS CLOSED, AND THE PURGE DIES IF YOU ADD TO IT.
//
//   node --test tests/appleRevocationCleanupStep.pgproof.mjs
//
// `revokeAppleForCleanup` used to record a step called `apple_revocation`.
// Nothing seeds that row. `record_account_cleanup_step_v2` only ever UPDATEs,
// and raises `unknown_cleanup_step` when the UPDATE matches nothing — so the
// call threw on every purge, for every account, whether or not the person had
// ever used Sign in with Apple, and nothing was erased. The unit test that
// covered it injected a stub `recordStep`, so the SQL contract it depended on
// was never exercised.
//
// This proof runs the real `record_account_cleanup_step_v2` and the real
// `finish_account_purge_v2` bodies, lifted verbatim from the migration that
// defines them, against a disposable PostgreSQL. It asserts the three facts
// that together made the defect, so none of them can come back quietly.

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION = path.resolve(HERE, "../scripts/sql/2026-09-07_legal_release_prepare.sql");

/** The five steps `request_account_deletion_v2` seeds, in its own order. */
const SEEDED = ["media", "derived_data", "database", "sessions", "retained_copies"];

/**
 * Lift a `CREATE OR REPLACE FUNCTION` body out of the migration by name, so the
 * proof runs the shipped definition rather than a copy that can drift from it.
 */
function functionSource(sql, name) {
  const start = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  assert.notEqual(start, -1, `${name} is not defined in ${path.basename(MIGRATION)}`);
  const end = sql.indexOf("$$;", start);
  assert.notEqual(end, -1, `${name} has no terminator`);
  return sql.slice(start, end + 3);
}

test("the cleanup-step vocabulary is closed, and Apple is not in it", async (t) => {
  const sql = readFileSync(MIGRATION, "utf8");
  const pg = await startDisposablePostgres("apple-cleanup-step");
  t.after(() => pg.stop());

  // The two tables the functions touch, with the shipped shapes.
  await pg.query(`
    CREATE TABLE public.account_deletion_requests(
      id bigserial PRIMARY KEY,
      user_id bigint,
      cleanup_user_id bigint,
      status text NOT NULL CHECK (status IN ('pending','purging','cancelled','purged')),
      requested_at timestamptz NOT NULL DEFAULT now(),
      purge_after timestamptz NOT NULL DEFAULT now(),
      purged_at timestamptz,
      requested_from text, reason_code text, additional_info text,
      plan_snapshot jsonb NOT NULL DEFAULT '{}',
      claim_token uuid, lease_until timestamptz,
      attempts integer NOT NULL DEFAULT 0, last_error_code text);
    CREATE TABLE public.account_cleanup_steps(
      request_id bigint NOT NULL REFERENCES public.account_deletion_requests(id),
      step text NOT NULL,
      status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','succeeded','failed')),
      attempts integer NOT NULL DEFAULT 0,
      updated_at timestamptz NOT NULL DEFAULT now(),
      error_code text,
      PRIMARY KEY(request_id,step));
    CREATE TABLE public.account_erasure_ledger(
      user_id bigint PRIMARY KEY, request_id bigint,
      completed_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE public.rora(id bigint PRIMARY KEY);
  `);

  await pg.query(functionSource(sql, "record_account_cleanup_step_v2"));
  await pg.query(functionSource(sql, "finish_account_purge_v2"));

  // A claimed request, seeded exactly as `request_account_deletion_v2` seeds it.
  const token = "11111111-2222-3333-4444-555555555555";
  const { rows: [req] } = await pg.query(
    `INSERT INTO public.account_deletion_requests(user_id,cleanup_user_id,status,claim_token)
     VALUES (7,7,'purging',$1) RETURNING id`, [token]);
  await pg.query(
    `INSERT INTO public.account_cleanup_steps(request_id,step)
     SELECT $1, unnest($2::text[])`, [req.id, SEEDED]);

  await t.test("recording `apple_revocation` raises unknown_cleanup_step", async () => {
    await assert.rejects(
      pg.query(`SELECT public.record_account_cleanup_step_v2($1,$2,'apple_revocation',NULL)`, [req.id, token]),
      (err) => {
        assert.match(String(err.message), /unknown_cleanup_step/);
        return true;
      },
      "this is the call that killed every purge",
    );
  });

  await t.test("the outcome in the error slot marks a success as failed", async () => {
    // `recordStep(id, token, step, errorCode)` — the fourth argument is the
    // error code, and anything non-null there means `failed`. The old code
    // passed the outcome, so "revoked" was recorded as a failure.
    await pg.query(`SELECT public.record_account_cleanup_step_v2($1,$2,'retained_copies','revoked')`, [req.id, token]);
    const { rows: [row] } = await pg.query(
      `SELECT status,error_code FROM public.account_cleanup_steps WHERE request_id=$1 AND step='retained_copies'`, [req.id]);
    assert.equal(row.status, "failed");
    assert.equal(row.error_code, "revoked");
  });

  await t.test("a failed step drops the count below the five completion requires", async () => {
    await pg.query(`INSERT INTO public.rora(id) VALUES (7) ON CONFLICT DO NOTHING`);
    await pg.query(`DELETE FROM public.rora WHERE id=7`);
    await assert.rejects(
      pg.query(`SELECT public.finish_account_purge_v2($1,$2)`, [req.id, token]),
      (err) => {
        assert.match(String(err.message), /cleanup_incomplete/);
        return true;
      },
      "a purge must not complete on a revocation nobody performed",
    );
  });

  await t.test("the five seeded steps complete the purge, and only those five", async () => {
    for (const step of SEEDED) {
      await pg.query(`SELECT public.record_account_cleanup_step_v2($1,$2,$3,NULL)`, [req.id, token, step]);
    }
    const { rows: [count] } = await pg.query(
      `SELECT count(*)::int AS n FROM public.account_cleanup_steps WHERE request_id=$1 AND status='succeeded'`, [req.id]);
    assert.equal(count.n, 5, "exactly the seeded five, which is what finish_account_purge_v2 counts");

    await pg.query(`SELECT public.finish_account_purge_v2($1,$2)`, [req.id, token]);
    const { rows: [done] } = await pg.query(
      `SELECT status,purged_at,cleanup_user_id FROM public.account_deletion_requests WHERE id=$1`, [req.id]);
    assert.equal(done.status, "purged");
    assert.ok(done.purged_at, "completion is dated");
    assert.equal(done.cleanup_user_id, null, "the receipt keeps no identity");

    const { rows: [ledger] } = await pg.query(
      `SELECT user_id FROM public.account_erasure_ledger WHERE request_id=$1`, [req.id]);
    assert.equal(Number(ledger.user_id), 7, "the ledger blocks resurrection");
  });
});
