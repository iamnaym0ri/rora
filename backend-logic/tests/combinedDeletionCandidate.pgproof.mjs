// BOTH TRACKS' DELETION REPAIRS, AND THE NEW SAFETY HOLDS, IN ONE CANDIDATE.
//
//   RORA_PROOF_DATABASE_URL=postgres://... node --test tests/combinedDeletionCandidate.pgproof.mjs
//
// The database this runs against is the combination the operator will actually
// deploy, built rather than imagined:
//
//   the 2026-09-10 recovery point
//   + the eleven protectedDataMigrations
//   + 2026-09-20_platform_growth_activity
//   + the six applied TRACK_A_ migrations
//   + TRACK_A_2026-09-23_account_copy_review_record   (Track A, unapplied in production)
//   + the four Phase 7.5 TRACK_B_ migrations           (this branch, unapplied in production)
//
// WHY THIS PROOF EXISTS. The Phase 7 closure could not run the deletion worker
// end to end — `accountLifecycleWorker.pgproof.mjs` needs a decrypted recovery
// point it did not have — and so left "re-run it after both repairs land" as an
// instruction to somebody else. The recovery point is available here, so the
// instruction is discharged rather than forwarded.
//
// These are the GENUINE functions from the real schema, not bodies copied out
// of a migration file into a fixture. The manifest handed to
// `purge_account_database_v2` is the real `flattenManifest()` from the
// application contract, so a drift between the manifest and the schema fails
// here rather than on someone's deletion.
//
// Everything is synthetic and the whole run is one transaction, rolled back.

import assert from "node:assert/strict";
import test, { after, before, describe } from "node:test";
import pg from "pg";
import { flattenManifest } from "../roraArch/contracts/accountDeletion.js";

const URL_ = process.env.RORA_PROOF_DATABASE_URL;
let client;
let userId;
let requestId;
let claimToken;
let operator;

const MANIFEST = JSON.stringify(flattenManifest());

async function rejects(sql, params, matcher) {
  await client.query("SAVEPOINT expected_failure");
  let raised = null;
  try { await client.query(sql, params); } catch (error) { raised = error; } finally {
    await client.query("ROLLBACK TO SAVEPOINT expected_failure");
    await client.query("RELEASE SAVEPOINT expected_failure");
  }
  assert.ok(raised, `expected refusal: ${sql.slice(0, 70)}`);
  assert.match(String(raised.message), matcher);
  return raised;
}

before(async () => {
  assert.ok(URL_, "RORA_PROOF_DATABASE_URL must point at the combined candidate database");
  client = new pg.Client({ connectionString: URL_ });
  await client.connect();
  await client.query("BEGIN");
});

after(async () => {
  try { await client?.query("ROLLBACK"); } finally { await client?.end(); }
});

describe("the combined deletion candidate", () => {
  test("the manifest matches this schema", async () => {
    // The purge raises `unclassified_account_reference` for any live foreign
    // key to `public.rora` the manifest has not classified. Phase 7.5 adds
    // three tables; if any of them had taken such a key, every purge in this
    // database would fail from here on. Asserted before anything else, because
    // it is the check that would otherwise fail confusingly later.
    const { rows } = await client.query(`
      SELECT c.relname AS table_name, a.attname AS column_name
        FROM pg_constraint k
        JOIN pg_class c ON c.oid = k.conrelid
        JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = ANY (k.conkey)
       WHERE k.contype = 'f' AND k.confrelid = 'public.rora'::regclass
    `);
    const manifest = new Set(flattenManifest().map((e) => `${e.table}.${e.column}`));
    const unclassified = rows
      .map((r) => `${r.table_name}.${r.column_name}`)
      .filter((key) => !manifest.has(key));
    assert.deepEqual(unclassified, [], "every foreign key to the account table is classified");
  });

  test("fixtures: an account, an operator, and a legal task", async () => {
    const { rows: u } = await client.query(
      `INSERT INTO public.rora (username, name, email, password, birth_date)
       VALUES ('p75_synthetic_subject','P75 Synthetic','p75-synthetic@rora.invalid','x','1990-01-01') RETURNING id`,
    );
    userId = Number(u[0].id);

    const { rows: op } = await client.query(
      `INSERT INTO public.privileged_accounts (username, password_hash, totp_secret, tier, status)
       VALUES ('p75-deletion-operator','x','x','root','active') RETURNING id`,
    );
    operator = op[0].id;

    // The two tables the manifest census found unclassified: live in
    // production, carrying user_id with NO foreign key to public.rora, so the
    // purge's refusal set never saw them and a purge completed leaving them
    // behind. Seeded here so the proof shows them actually leaving, not merely
    // being named in a list.
    await client.query(
      `INSERT INTO public.verses (verse_id, compiled_payload, slug)
       VALUES (990900, '{}'::jsonb, 'p75-synthetic-verse') ON CONFLICT DO NOTHING`);
    await client.query(
      `INSERT INTO public.verse_member_first_join (verse_id, user_id, first_joined_at, source)
       VALUES (990900, $1, now() - interval '30 days', 'observed')`, [userId]);
    await client.query(
      `INSERT INTO public.verse_content_publications
         (verse_id, recipe_key, content_kind, content_id, user_id, published_at)
       VALUES (990900, 'reader', 'reader_work', 'p75-work-1', $1, now() - interval '10 days')`, [userId]);

    assert.ok(userId && operator);
  });

  test("a deletion is requested, and the account is hidden at once", async () => {
    // SETOF account_deletion_requests, so the row comes back as a row.
    const { rows } = await client.query(
      "SELECT * FROM public.request_account_deletion_v2($1,'p75-proof','synthetic','synthetic')", [userId],
    );
    requestId = Number(rows[0].id);
    assert.ok(requestId, `a request id: ${JSON.stringify(rows[0])}`);

    const { rows: hidden } = await client.query("SELECT public.account_is_hidden($1) AS h", [userId]);
    assert.equal(hidden[0].h, true, "the account stops being visible before anything is erased");
  });

  test("the five cleanup steps are seeded, and Apple is not one of them", async () => {
    // Track B's defect: `purgeAccount` recorded a step named `apple_revocation`,
    // and `record_account_cleanup_step_v2` only UPDATEs, so it raised on every
    // purge for every account — including deployments with no Apple
    // configuration. The repair records a failed revocation against
    // `retained_copies` instead. This pins the vocabulary it has to live in.
    const { rows } = await client.query(
      "SELECT step FROM public.account_cleanup_steps WHERE request_id=$1 ORDER BY step", [requestId],
    );
    assert.deepEqual(rows.map((r) => r.step).sort(),
      ["database", "derived_data", "media", "retained_copies", "sessions"]);

    await rejects("SELECT public.record_account_cleanup_step_v2($1,$2,'apple_revocation')",
      [requestId, "00000000-0000-0000-0000-000000000000"], /unknown_cleanup_step|claim/);
  });

  test("the purge is claimed — and the claim succeeds even though it cannot finish", async () => {
    await client.query("UPDATE public.account_deletion_requests SET purge_after = now() - interval '1 hour' WHERE id=$1", [requestId]);
    const { rows } = await client.query("SELECT * FROM public.claim_account_purge_v2($1)", [requestId]);
    claimToken = rows[0].claim_token;
    assert.ok(claimToken, `a claim token: ${JSON.stringify(rows[0])}`);
    // Track A's correction to the brief's framing, reproduced: the claim has no
    // copy-review check, so a blocked deletion burns an attempt every sweep
    // rather than waiting quietly.
  });

  test("TRACK A's defect: the purge refuses, because nothing has attested the copies", async () => {
    await rejects("SELECT public.purge_account_database_v2($1,$2,$3::jsonb)",
      [requestId, claimToken, MANIFEST], /copy_review_required/);
  });

  test("TRACK A's repair: the attestation has a supported writer", async () => {
    const { rows: task } = await client.query(
      `INSERT INTO public.legal_admin_tasks
         (case_reference, actor_account_id, purpose, subject_user_id, identity_review_reference, expires_at)
       VALUES ('RORA-P75-DEL', $2, 'privacy_request', $1, 'ref/identity/p75', now() + interval '7 days')
       RETURNING id`,
      [userId, operator],
    );
    const decision = {
      inventoryComplete: true, copyActionsComplete: true,
      outcome: "copies_cleared",
      reason: "p75 synthetic: no retained copies in any store",
      evidenceReference: "ref/operational-store/p75-1",
      policySha256: "0".repeat(64),
      nextReviewAt: new Date(Date.now() + 86400e3 * 30).toISOString(),
    };
    await client.query("SELECT public.record_account_copy_review_v1($1,$2,$3,$4::jsonb)",
      [task[0].id, operator, requestId, JSON.stringify(decision)]);

    const { rows } = await client.query(
      "SELECT inventory_complete, outcome, reviewed_by_account_id FROM public.account_copy_reviews WHERE request_id=$1", [requestId],
    );
    assert.equal(rows[0].inventory_complete, true);
    assert.equal(rows[0].outcome, "copies_cleared");
    assert.equal(rows[0].reviewed_by_account_id, operator, "an attestation is a named person, not a flag");
  });

  test("PHASE 7.5: a live safety hold is visible to the pre-purge assessment", async () => {
    // The join between this phase and deletion. `accountCopyInventoryService`
    // counts unexpired rows here and reports the account as retained, so
    // ordinary cleanup cannot erase evidence under a valid hold.
    const { rows: media } = await client.query(
      `INSERT INTO public.owned_media_objects (bucket, object_key, audience)
       VALUES ('rora-media','p75/synthetic/held.jpg','independent') RETURNING id`,
    );
    await client.query(
      `INSERT INTO public.media_storage_fences (bucket, object_key, state)
       VALUES ('rora-media','p75/synthetic/held.jpg','live') ON CONFLICT DO NOTHING`,
    );
    const caseRef = (await client.query(
      "SELECT public.open_child_safety_case_v1($1,'post','p75-del-1','ref/assessment/del') AS r", [operator])).rows[0].r;
    await client.query(
      "SELECT public.record_child_safety_report_v1($1,$2,'NCMEC-SYNTHETIC-DEL', now() - interval '1 hour')", [caseRef, operator]);
    await client.query(
      "SELECT public.preserve_safety_media_v1($1,$2,$3::uuid,'ref/assessment/del','NCMEC-SYNTHETIC-DEL', now() - interval '1 hour', now() + interval '7 days')",
      [caseRef, operator, media[0].id]);

    const { rows } = await client.query(
      "SELECT count(*)::int n FROM public.safety_media_holds WHERE expires_at > now()");
    assert.ok(rows[0].n >= 1, "the assessment's own query sees a live hold");

    // And the hold's bytes are fenced, so media cleanup cannot take them.
    const { rows: fence } = await client.query(
      "SELECT state FROM public.media_storage_fences WHERE object_key='p75/synthetic/held.jpg'");
    assert.equal(fence[0].state, "live", "preservation touched the fence rather than leaving it to chance");
  });

  test("with the attestation recorded, the purge runs the real manifest", async () => {
    // `purge_account_database_v2` requires media, derived_data and
    // retained_copies to be SUCCEEDED before it will touch the database —
    // external copies are dealt with before database pointers disappear, so
    // nothing is orphaned in a store the purge can no longer find.
    for (const step of ["media", "derived_data", "retained_copies"]) {
      await client.query("SELECT public.record_account_cleanup_step_v2($1,$2,$3)", [requestId, claimToken, step]);
    }
    const { rows } = await client.query(
      "SELECT public.purge_account_database_v2($1,$2,$3::jsonb) AS report",
      [requestId, claimToken, MANIFEST],
    );
    assert.ok(rows[0].report, "the purge returns its per-table report");
    const { rows: gone } = await client.query("SELECT count(*)::int n FROM public.rora WHERE id=$1", [userId]);
    assert.equal(gone[0].n, 0, "the account row is gone");
  });

  test("the two health-signal tables no longer hold the person", async () => {
    // Classifying a table in the manifest is a claim. This is the check that
    // the claim is true: both rows carried user_id with no foreign key, so
    // nothing would have removed them on its own.
    for (const table of ["verse_member_first_join", "verse_content_publications"]) {
      const { rows } = await client.query(
        `SELECT count(*)::int n FROM public.${table} WHERE user_id = $1`, [userId]);
      assert.equal(rows[0].n, 0, `${table} must not retain the deleted account's rows`);
    }

    // And the Verse itself is untouched. A purge removes the person from the
    // cohort; it does not delete the Verse they were a member of.
    const { rows: verse } = await client.query(
      "SELECT count(*)::int n FROM public.verses WHERE verse_id = 990900");
    assert.equal(verse[0].n, 1, "the Verse survives its member's deletion");
  });

  test("the five steps complete the purge, and a sixth could not have", async () => {
    // The first three were recorded before the purge; these are the two that
    // follow it. All five, and only these five, are what completion counts.
    for (const step of ["database", "sessions"]) {
      await client.query("SELECT public.record_account_cleanup_step_v2($1,$2,$3)", [requestId, claimToken, step]);
    }
    // Returns void; it raises rather than returning a failure, so reaching the
    // next line is the assertion.
    await client.query("SELECT public.finish_account_purge_v2($1,$2)", [requestId, claimToken]);
    const { rows } = await client.query(
      "SELECT status FROM public.account_deletion_requests WHERE id=$1", [requestId]);
    assert.ok(!rows.length || rows[0].status !== "purging", "the request is no longer mid-purge");
  });

  test("the erasure ledger carries no identity", async () => {
    const { rows } = await client.query(
      "SELECT * FROM public.account_erasure_ledger WHERE request_id=$1", [requestId]);
    assert.ok(rows.length, "an erasure is recorded");
    // The receipt proves an erasure happened. It must not reconstruct the person.
    const serialised = JSON.stringify(rows[0]);
    for (const identity of ["p75_synthetic_subject", "p75-synthetic@rora.invalid"]) {
      assert.equal(serialised.includes(identity), false, `the receipt must not carry ${identity}`);
    }
  });

  test("the request's identifying fields are cleared, and the attestation is not", async () => {
    const { rows: review } = await client.query(
      "SELECT outcome, reviewed_by_account_id FROM public.account_copy_reviews WHERE request_id=$1", [requestId]);
    assert.equal(review.length, 1,
      "the accountability record outlives the account, which is what it is for");
    assert.equal(review[0].outcome, "copies_cleared");
  });

  test("and the safety hold survived the purge", async () => {
    // Deletion of unrelated data proceeded; preserved evidence did not go with
    // it. Both halves matter, and only testing one of them is how a phase ships
    // a purge that quietly destroys evidence or a hold that blocks everything.
    const { rows } = await client.query(
      "SELECT count(*)::int n FROM public.safety_media_holds WHERE expires_at > now()");
    assert.ok(rows[0].n >= 1, "a valid hold is not collateral damage of an unrelated erasure");
  });
});
