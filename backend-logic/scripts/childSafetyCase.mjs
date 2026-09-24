// CHILD-SAFETY CASES — the operator's workflow (Track B / Phase 7.5, §7).
//
// Restricted operator script, beside `legalCase.mjs` and `recordAccountCopyReview.mjs`
// and following their conventions: explicit target, private file input, no
// personal data in argv or on stdout, and no mail or public URL path.
//
//   node scripts/childSafetyCase.mjs --target=production --env-file=/abs/.env \
//     --input=/abs/private/case-<op>.json
//
// WHY A SCRIPT AND NOT AN ENDPOINT. The same reason the staff-record review and
// the copy-review attestation are scripts: these are restricted decisions about
// a named person, and they have no business travelling through an HTTP surface
// that a session can reach. The queue an operator triages from is the existing
// admin portal; the acts that carry legal weight are here.
//
// ─── THE ONE THING THIS SCRIPT WILL NOT LET YOU DO ──────────────────────────
//
// Mark a report submitted because you created a case, assigned it, or exported
// evidence. `record-report` requires the reference the external body issued and
// the time the submission actually happened, and the database refuses a future
// timestamp. NOTHING HERE SENDS ANYTHING ANYWHERE. Submission is a manual act
// the operator performs at the external body's own intake, and this records
// that it happened.
//
// OPERATIONS
//
//   open            { subjectType, subjectId, assessmentRef }
//                   Opens a case, or returns the open one for that subject.
//                   Idempotent: a second report does not make a second case.
//
//   assign          { caseReference, assignedTo }
//
//   record-report   { caseReference, externalReference, reportedAt }
//                   Records an external report that has ALREADY been made.
//
//   acknowledge     { caseReference, acknowledgmentReference }
//                   Records the external body's acknowledgment.
//
//   preserve        { caseReference, objectId, reviewAt }
//                   Places an evidence hold through `preserve_safety_media_v1`.
//                   REQUIRES a recorded external report, because that function
//                   requires one: retention is justified by the report, and it
//                   derives its own expiry as reportedAt + 1 year. There is no
//                   indefinite hold to ask for and no period to choose.
//
//   resolve         { caseReference, resolution, escalated }
//
//   show            { caseReference }
//
// WHAT NEVER GOES IN THE INPUT FILE: the material, a description of it, a
// filename, a URL, or the person. `assessmentRef` and `resolution` point at the
// access-restricted operational store. Use harmless synthetic fixtures when
// rehearsing. Never search for, download or send real abusive material.

import fs from "node:fs/promises";
import dotenv from "dotenv";
import pg from "pg";

const args = new Map(process.argv.slice(2).map((a) => {
  const [k, ...rest] = a.replace(/^--/, "").split("=");
  return [k, rest.join("=") || true];
}));

function fail(message) {
  console.error(JSON.stringify({ ok: false, error: message }));
  process.exit(1);
}

const target = args.get("target");
const envFile = args.get("env-file");
const inputFile = args.get("input");
if (!target) fail("--target is required, and names the database you mean to act on");
if (!envFile) fail("--env-file is required; credentials are never passed in argv");
if (!inputFile) fail("--input is required; operation arguments are never passed in argv");

const env = dotenv.parse(await fs.readFile(envFile));
if (!env.DATABASE_URL) fail("the env file has no DATABASE_URL");

const input = JSON.parse(await fs.readFile(inputFile, "utf8"));
const operation = String(input.operation || "");
const actor = String(input.actor || "");
if (!/^[0-9a-f-]{36}$/i.test(actor)) fail("input.actor must be the privileged account's uuid");

// Refuse anything that looks like it carries the material itself. A blunt
// check, and the point is to be blunt: the schema has nowhere to put these,
// and an operator reaching for them has misunderstood what the case record is.
for (const forbidden of ["media", "mediaUrl", "url", "filename", "description", "content", "body", "imageUrl"]) {
  if (forbidden in input) fail(`input.${forbidden} is not permitted: a case record points at evidence, it never carries it`);
}

const db = new pg.Client({
  connectionString: env.DATABASE_URL,
  connectionTimeoutMillis: 15_000,
  application_name: "rora_child_safety_case",
});

const need = (field) => {
  const value = input[field];
  if (value == null || String(value).trim() === "") fail(`input.${field} is required for ${operation}`);
  return String(value).trim();
};

await db.connect();
try {
  await db.query("BEGIN");
  let result;

  switch (operation) {
    case "open": {
      const { rows } = await db.query(
        "SELECT public.open_child_safety_case_v1($1,$2,$3,$4) AS case_reference",
        [actor, need("subjectType"), need("subjectId"), need("assessmentRef")],
      );
      result = { caseReference: rows[0].case_reference };
      break;
    }

    case "assign": {
      const { rowCount } = await db.query(
        `UPDATE public.child_safety_cases
            SET assigned_to=$2, state=CASE WHEN state='open' THEN 'assessing' ELSE state END, updated_at=now()
          WHERE case_reference=$1`,
        [need("caseReference"), need("assignedTo")],
      );
      if (!rowCount) fail("case_not_found");
      result = { assigned: true };
      break;
    }

    case "record-report": {
      // The database enforces the rest: an operator, a reference, and a time
      // that is not in the future.
      const { rows } = await db.query(
        "SELECT public.record_child_safety_report_v1($1,$2,$3,$4::timestamptz) AS reported_at",
        [need("caseReference"), actor, need("externalReference"), need("reportedAt")],
      );
      result = { externalReportStatus: "reported", reportedAt: rows[0].reported_at };
      break;
    }

    case "acknowledge": {
      const { rowCount } = await db.query(
        `UPDATE public.child_safety_cases
            SET external_report_status='acknowledged',
                acknowledgment_reference=$2, acknowledged_at=now(), updated_at=now()
          WHERE case_reference=$1 AND external_report_status='reported'`,
        [need("caseReference"), need("acknowledgmentReference")],
      );
      // Not found here means the case was never recorded as reported. An
      // acknowledgment for a report that was never made is the exact confusion
      // this whole table exists to prevent.
      if (!rowCount) fail("case_not_found_or_not_reported");
      result = { externalReportStatus: "acknowledged" };
      break;
    }

    case "preserve": {
      const caseReference = need("caseReference");
      const { rows: caseRows } = await db.query(
        `SELECT external_report_status, external_report_reference, external_reported_at
           FROM public.child_safety_cases WHERE case_reference=$1`, [caseReference],
      );
      if (!caseRows.length) fail("case_not_found");
      const c = caseRows[0];
      if (c.external_report_status === "not_reported") {
        fail("preserve_requires_a_recorded_report: preserve_safety_media_v1 derives its retention from the report date, so record the report first");
      }
      const { rows } = await db.query(
        "SELECT public.preserve_safety_media_v1($1,$2,$3::uuid,$4,$5,$6::timestamptz,$7::timestamptz) AS expires_at",
        [caseReference, actor, need("objectId"), need("assessmentRef"),
          c.external_report_reference, c.external_reported_at, need("reviewAt")],
      );
      result = { held: true, expiresAt: rows[0].expires_at };
      break;
    }

    case "resolve": {
      const escalated = input.escalated === true;
      const { rowCount } = await db.query(
        `UPDATE public.child_safety_cases
            SET state=$3, resolution=$2, resolved_at=now(), updated_at=now()
          WHERE case_reference=$1`,
        [need("caseReference"), need("resolution"), escalated ? "resolved" : "closed_no_escalation"],
      );
      if (!rowCount) fail("case_not_found");
      // Said explicitly on stdout, because the two are routinely conflated and
      // the whole design rests on them being separate.
      result = { state: escalated ? "resolved" : "closed_no_escalation", note: "resolving a case does not report it; external_report_status is unchanged" };
      break;
    }

    case "show": {
      const { rows } = await db.query(
        `SELECT case_reference, subject_type, subject_id, state, opened_at, assigned_to,
                external_report_status, external_reported_at, acknowledged_at, resolved_at
           FROM public.child_safety_cases WHERE case_reference=$1`, [need("caseReference")],
      );
      if (!rows.length) fail("case_not_found");
      const { rows: holds } = await db.query(
        `SELECT bucket, expires_at, review_at FROM public.safety_media_holds WHERE case_reference=$1`,
        [need("caseReference")],
      );
      result = { ...rows[0], holds: holds.length, holdExpiry: holds.map((h) => h.expires_at) };
      break;
    }

    default:
      fail(`unknown operation: ${operation}`);
  }

  await db.query("COMMIT");
  console.log(JSON.stringify({ ok: true, operation, ...result }, null, 2));
} catch (error) {
  await db.query("ROLLBACK").catch(() => {});
  fail(String(error?.message || error));
} finally {
  await db.end();
}
