// A CASE IS NOT A REPORT.
//
//   RORA_PROOF_DATABASE_URL=postgres://... node --test tests/childSafetyEscalation.pgproof.mjs
//
// Run against a disposable database holding the real production schema plus the
// Phase 7.5 migrations, using the GENUINE functions — including
// `preserve_safety_media_v1`, which already existed in production and which
// nothing in the application had ever called.
//
// Everything runs inside one transaction and is rolled back. Every fixture is
// synthetic. NOTHING IS SENT ANYWHERE, and no real material is used, referenced
// or fetched: the strings below are obviously fake on purpose.
//
// The property under test is the one the brief keeps returning to and the one
// that is easiest to get wrong by accident: quarantining content, opening a
// case, assigning it and exporting evidence are all internal acts, and none of
// them may ever read as "reported to an external authority".

import assert from "node:assert/strict";
import test, { after, before, describe } from "node:test";
import pg from "pg";

const URL_ = process.env.RORA_PROOF_DATABASE_URL;
let client;

before(async () => {
  assert.ok(URL_, "RORA_PROOF_DATABASE_URL must point at the isolated schema database");
  client = new pg.Client({ connectionString: URL_ });
  await client.connect();
  await client.query("BEGIN");
});

after(async () => {
  // Every row this proof wrote disappears. Nothing here is a fixture anyone
  // else should inherit.
  try { await client?.query("ROLLBACK"); } finally { await client?.end(); }
});

let operator;
let objectId;

// Every expected failure runs inside a SAVEPOINT. A statement that raises
// aborts the enclosing transaction and every command after it fails with
// 25P02 — so without this, the first deliberate rejection would take the rest
// of the proof with it and the failures would all look like the same error.
async function rejects(sql, params, matcher) {
  await client.query("SAVEPOINT expected_failure");
  let raised = null;
  try {
    await client.query(sql, params);
  } catch (error) {
    raised = error;
  } finally {
    await client.query("ROLLBACK TO SAVEPOINT expected_failure");
    await client.query("RELEASE SAVEPOINT expected_failure");
  }
  assert.ok(raised, `expected this to be refused: ${sql.slice(0, 80)}`);
  assert.match(String(raised.message), matcher);
  return raised;
}

describe("child-safety escalation", () => {
  test("fixtures: an operator and an owned object", async () => {
    const { rows } = await client.query(
      `INSERT INTO public.privileged_accounts (username, password_hash, totp_secret, tier, status)
       VALUES ('p75-synthetic-operator','x','x','root','active') RETURNING id`,
    );
    operator = rows[0].id;
    const media = await client.query(
      // `independent` is one of the three values the column's CHECK accepts
      // (owner | profile | independent), and the only one that does not also
      // require an owner_user_id. A synthetic object needs no owner.
      `INSERT INTO public.owned_media_objects (bucket, object_key, audience)
       VALUES ('rora-media','p75/synthetic/not-real-evidence.jpg','independent') RETURNING id`,
    );
    objectId = media.rows[0].id;
    await client.query(
      `INSERT INTO public.media_storage_fences (bucket, object_key, state)
       VALUES ('rora-media','p75/synthetic/not-real-evidence.jpg','live')
       ON CONFLICT DO NOTHING`,
    );
    assert.ok(operator && objectId);
  });

  test("only a root or admin operator may open a case", async () => {
    const { rows } = await client.query(
      `INSERT INTO public.privileged_accounts (username, password_hash, totp_secret, tier, status)
       VALUES ('p75-synthetic-mod','x','x','mod','active') RETURNING id`,
    );
    await rejects("SELECT public.open_child_safety_case_v1($1,'post','1','ref/assessment/1')", [rows[0].id],
      /safety_operator_required/);
  });

  let caseRef;

  test("opening a case reports NOTHING to anyone", async () => {
    const { rows } = await client.query(
      "SELECT public.open_child_safety_case_v1($1,'post','p75-1','ref/assessment/1') AS r", [operator],
    );
    caseRef = rows[0].r;
    assert.match(caseRef, /^RORA-[0-9a-f-]{36}$/, "the same shape preserve_safety_media_v1 validates");

    const { rows: state } = await client.query(
      "SELECT state, external_report_status FROM public.child_safety_cases WHERE case_reference=$1", [caseRef],
    );
    assert.equal(state[0].state, "open");
    assert.equal(state[0].external_report_status, "not_reported",
      "the case exists; nothing has been reported to anybody");
  });

  test("a second report on the same subject joins the case rather than multiplying it", async () => {
    const { rows } = await client.query(
      "SELECT public.open_child_safety_case_v1($1,'post','p75-1','ref/assessment/2') AS r", [operator],
    );
    assert.equal(rows[0].r, caseRef, "repeated reports associate with the same case");
    const { rows: count } = await client.query(
      "SELECT count(*)::int n FROM public.child_safety_cases WHERE subject_type='post' AND subject_id='p75-1'",
    );
    assert.equal(count[0].n, 1, "and do not multiply an irreversible action");
  });

  test("an evidence hold cannot be placed before a report exists", async () => {
    // Not a rule this phase invented — `preserve_safety_media_v1` has always
    // required an actual report reference and an actual report time. This pins
    // that the case workflow honours it rather than routing around it.
    await rejects(
      "SELECT public.preserve_safety_media_v1($1,$2,$3::uuid,'ref/assessment/1','',now(),now()+interval '7 days')",
      [caseRef, operator, objectId], /reviewed_actual_report_required/);
  });

  test("a report cannot be recorded with a future timestamp", async () => {
    // Intending to report is not reporting.
    await rejects("SELECT public.record_child_safety_report_v1($1,$2,'NCMEC-SYNTHETIC-1', now() + interval '1 day')",
      [caseRef, operator], /report_time_must_be_actual/);
  });

  test("a report cannot be recorded without a reference", async () => {
    await rejects("SELECT public.record_child_safety_report_v1($1,$2,'', now())", [caseRef, operator],
      /external_reference_required/);
  });

  test("recording an actual report moves the external axis, and only that", async () => {
    await client.query(
      "SELECT public.record_child_safety_report_v1($1,$2,'NCMEC-SYNTHETIC-1', now() - interval '1 hour')",
      [caseRef, operator],
    );
    const { rows } = await client.query(
      "SELECT state, external_report_status, external_report_reference, reported_by FROM public.child_safety_cases WHERE case_reference=$1",
      [caseRef],
    );
    assert.equal(rows[0].external_report_status, "reported");
    assert.equal(rows[0].external_report_reference, "NCMEC-SYNTHETIC-1");
    assert.equal(rows[0].reported_by, operator, "who filed it is part of the record");
    assert.equal(rows[0].state, "awaiting_external_report");
  });

  test("recording the same submission twice is not a second report", async () => {
    const before_ = await client.query(
      "SELECT external_reported_at FROM public.child_safety_cases WHERE case_reference=$1", [caseRef]);
    await client.query(
      "SELECT public.record_child_safety_report_v1($1,$2,'NCMEC-SYNTHETIC-DIFFERENT', now())", [caseRef, operator]);
    const after_ = await client.query(
      "SELECT external_reported_at, external_report_reference FROM public.child_safety_cases WHERE case_reference=$1", [caseRef]);
    assert.deepEqual(after_.rows[0].external_reported_at, before_.rows[0].external_reported_at);
    assert.equal(after_.rows[0].external_report_reference, "NCMEC-SYNTHETIC-1", "the first record stands");
  });

  test("now the hold can be placed, and its retention is derived not chosen", async () => {
    const { rows: c } = await client.query(
      "SELECT external_report_reference, external_reported_at FROM public.child_safety_cases WHERE case_reference=$1", [caseRef]);
    const { rows } = await client.query(
      "SELECT public.preserve_safety_media_v1($1,$2,$3::uuid,'ref/assessment/1',$4,$5::timestamptz, now()+interval '7 days') AS expires_at",
      [caseRef, operator, objectId, c[0].external_report_reference, c[0].external_reported_at],
    );
    const expiry = new Date(rows[0].expires_at).getTime();
    const reported = new Date(c[0].external_reported_at).getTime();
    const oneYear = 365 * 24 * 3600 * 1000;
    // Not "about a year": exactly reported_at + 1 year, so there is no
    // retention period for an executor to invent.
    assert.ok(Math.abs(expiry - (reported + oneYear)) < 2 * 24 * 3600 * 1000,
      "expiry is derived from the report date, not chosen");

    const { rows: held } = await client.query(
      "SELECT count(*)::int n FROM public.safety_media_holds WHERE case_reference=$1", [caseRef]);
    assert.equal(held[0].n, 1);
  });

  test("placing the same hold twice is idempotent", async () => {
    const { rows: c } = await client.query(
      "SELECT external_report_reference, external_reported_at FROM public.child_safety_cases WHERE case_reference=$1", [caseRef]);
    await client.query(
      "SELECT public.preserve_safety_media_v1($1,$2,$3::uuid,'ref/assessment/1',$4,$5::timestamptz, now()+interval '7 days')",
      [caseRef, operator, objectId, c[0].external_report_reference, c[0].external_reported_at],
    );
    const { rows } = await client.query(
      "SELECT count(*)::int n FROM public.safety_media_holds WHERE case_reference=$1", [caseRef]);
    assert.equal(rows[0].n, 1, "a repeated preservation is not a second hold");
  });

  test("a live hold is what the copy-inventory assessment counts as retained", async () => {
    // This is the join to deletion: `accountCopyInventoryService` counts
    // unexpired rows in this table and reports the account as NOT clean, so
    // ordinary cleanup cannot erase evidence under a valid hold.
    const { rows } = await client.query(
      "SELECT count(*)::int n FROM public.safety_media_holds WHERE expires_at > now()",
    );
    assert.ok(rows[0].n >= 1, "the hold is live and visible to the deletion pre-check");
  });

  test("a case can be closed WITHOUT a report, and that is recorded honestly", async () => {
    const { rows } = await client.query(
      "SELECT public.open_child_safety_case_v1($1,'post','p75-2','ref/assessment/9') AS r", [operator]);
    const other = rows[0].r;
    await client.query(
      `UPDATE public.child_safety_cases SET state='closed_no_escalation',
              resolution='ref/assessment/9: assessed, not CSAE', resolved_at=now() WHERE case_reference=$1`, [other]);
    const { rows: state } = await client.query(
      "SELECT state, external_report_status FROM public.child_safety_cases WHERE case_reference=$1", [other]);
    assert.equal(state[0].state, "closed_no_escalation");
    assert.equal(state[0].external_report_status, "not_reported",
      "a resolved case with no report is a legitimate, recordable outcome");
  });

  test("the database refuses a 'reported' row with no evidence behind it", async () => {
    // The function is the supported path; the CHECK is the floor beneath it. A
    // direct UPDATE — an operator at psql, a future code path — cannot label a
    // case reported without a reference and a time. A status is not evidence.
    const { rows } = await client.query(
      "SELECT public.open_child_safety_case_v1($1,'post','p75-3','ref/assessment/3') AS r", [operator]);
    await rejects("UPDATE public.child_safety_cases SET external_report_status='reported' WHERE case_reference=$1",
      [rows[0].r], /child_safety_cases_reported_has_evidence/);
  });

  test("an acknowledgment cannot exist without the report it acknowledges", async () => {
    const { rows } = await client.query(
      "SELECT public.open_child_safety_case_v1($1,'post','p75-4','ref/assessment/4') AS r", [operator]);
    await rejects(
      `UPDATE public.child_safety_cases SET external_report_status='acknowledged',
              acknowledgment_reference='ACK-1', acknowledged_at=now() WHERE case_reference=$1`,
      [rows[0].r], /child_safety_cases_reported_has_evidence/);
  });
});
