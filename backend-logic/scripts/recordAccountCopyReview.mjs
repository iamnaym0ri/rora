// ACCOUNT COPY REVIEW — the operator's attestation (Track A / A4R, R1 + R1b).
//
// Restricted operator workflow, beside `legalAdminRecords.mjs` and following
// its conventions exactly: explicit target, private file inputs, one
// transaction, no personal data in argv or on stdout, and no mail or public
// URL path of any kind.
//
//   node scripts/recordAccountCopyReview.mjs \
//     --target=production --env-file=/abs/.env \
//     --policy=/abs/private/copy-review-policy.json \
//     --input=/abs/private/review-<requestId>.json
//
// WHY A SCRIPT AND NOT AN ENDPOINT. The staff-record review the SAME purge
// depends on (`apply_admin_record_review_v1`) is already operator-script-only,
// for the same reason: it is a restricted legal decision about a named person,
// and it has no business travelling through an HTTP surface. A second
// restricted legal review belongs beside the first.
//
// WHO MAY RUN IT. Nobody new. `record_account_copy_review_v1` calls the
// existing `assert_legal_admin_task_v1`, so the actor must be an ACTIVE,
// ROOT-tier privileged account holding an OPEN, UNEXPIRED `privacy_request`
// task whose subject is this request's own account. Create that task with the
// existing tool and pass its id here:
//
//   node scripts/legalAdminRecords.mjs --target=... --env-file=... --input=...
//     with { "operation": "create-task", "purpose": "privacy_request", ... }
//
// One task covers both halves of the purge: the staff-record review and this.
//
// THE POLICY FILE. Most of an attestation is the operator's standing position,
// identical on every deletion. Retyping true facts every time is how an attestation
// decays into a habit, so the standing part lives in one private file and the
// per-run file carries only the decision. The policy file may NEVER supply the
// outcome, and its sha256 is stored with the signature, so editing the policy
// later cannot rewrite what a past attestation meant.
//
// WHAT NEVER GOES IN EITHER FILE: the person. `reason` and `evidenceReference`
// outlive the account — `finish_account_purge_v2` clears the request's
// identifying fields and the review row stays as the accountability record.
// Name stores, actions and references. Never a name, address or handle.

import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import dotenv from "dotenv";
import { logger } from "../shared/logger.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Fields the policy file must carry. `outcome` is deliberately not among them. */
const POLICY_FIELDS = ["storesCovered", "ownershipBasis", "backupRestoreControl", "thirdPartyCopies", "evidenceReference"];
/** Fields a policy file is forbidden to carry, because they are the decision. */
const POLICY_FORBIDDEN = ["outcome", "requestId"];

export const OUTCOMES = Object.freeze({ CLEARED: "copies_cleared", OUTSTANDING: "copies_outstanding" });

/**
 * Read the standing policy. A missing, unreadable or wrongly-permissioned file
 * refuses the run; there is no implicit fallback and no built-in default
 * position. The bytes are hashed exactly as read, so the signature names the
 * text it was made against rather than a re-serialisation of it.
 */
export async function readPolicy(policyPath) {
  if (!path.isAbsolute(policyPath || "")) throw new Error("policy_path_must_be_absolute");
  let stat;
  try { stat = await fs.stat(policyPath); }
  catch { throw new Error("policy_file_required"); }
  if (stat.mode & 0o077) throw new Error("policy_file_must_be_private_0600");
  const bytes = await fs.readFile(policyPath);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  let policy;
  try { policy = JSON.parse(bytes.toString("utf8")); }
  catch { throw new Error("policy_file_unreadable"); }
  for (const key of POLICY_FORBIDDEN) {
    if (policy[key] !== undefined) {
      throw new Error(key === "outcome" ? "policy_may_not_supply_outcome" : `policy_may_not_supply_${key}`);
    }
  }
  const missing = POLICY_FIELDS.filter((key) => policy[key] === undefined || policy[key] === null || policy[key] === "");
  if (missing.length) throw Object.assign(new Error("policy_incomplete"), { missing });
  return { policy, sha256 };
}

/** The verified backup retention window, in days, or null when unverified. */
export function verifiedRetentionDays(policy) {
  const value = policy?.backupRestoreControl?.verifiedRetentionWindowDays;
  return Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null;
}

/**
 * The standing position, rendered as the reason a cleared attestation states.
 *
 * Composed rather than retyped so the words can never drift from the policy
 * they claim to reflect. An OUTSTANDING outcome has no standing reason —
 * saying "everything is covered" while recording that it is not would be the
 * exact false attestation this whole surface exists to prevent — so that case
 * requires the reviewer's own words.
 */
export function composeReason(policy) {
  const stores = Array.isArray(policy.storesCovered) ? policy.storesCovered.join("; ") : String(policy.storesCovered);
  const control = policy.backupRestoreControl || {};
  const days = verifiedRetentionDays(policy);
  return [
    `stores covered: ${stores}`,
    `ownership basis: ${policy.ownershipBasis}`,
    `backup restore control: ${control.control ?? "unstated"}`,
    `verified backup retention: ${days === null ? "NOT VERIFIED" : `${days} days`}`,
    `third-party copies: ${policy.thirdPartyCopies}`,
  ].join(" · ");
}

/**
 * Merge the standing policy with one run's decision. Pure, so the precedence
 * rules are testable without a database.
 *
 * `purgeAfter` is the request's own deadline, read from the database.
 */
export function buildDecision({ policy, policySha256, run, purgeAfter }) {
  const outcome = run?.outcome;
  if (outcome !== OUTCOMES.CLEARED && outcome !== OUTCOMES.OUTSTANDING) throw new Error("outcome_required");

  // Any policy field may be overridden per run.
  const evidenceReference = run.evidenceReference ?? policy.evidenceReference;
  const effective = { ...policy, ...Object.fromEntries(POLICY_FIELDS.filter((k) => run[k] !== undefined).map((k) => [k, run[k]])) };

  let reason = typeof run.reason === "string" ? run.reason.trim() : "";
  if (!reason) {
    if (outcome === OUTCOMES.OUTSTANDING) throw new Error("reason_required_for_outstanding_outcome");
    reason = composeReason(effective);
  }

  let nextReviewAt = run.nextReviewAt ?? null;
  if (!nextReviewAt) {
    const days = verifiedRetentionDays(effective);
    // The point after which no backup should still contain the account: the
    // deadline, plus the verified window, plus a week. With no VERIFIED window
    // there is no honest date to compute, so the run must name one.
    if (days === null) throw new Error("next_review_at_required_without_verified_retention_window");
    if (!purgeAfter) throw new Error("purge_after_unavailable");
    nextReviewAt = new Date(Date.parse(purgeAfter) + (days + 7) * DAY_MS).toISOString();
  }

  return {
    outcome, reason, evidenceReference, nextReviewAt,
    exceptions: run.exceptions ?? [],
    policySha256,
  };
}

/**
 * One attestation, in one transaction. The function does the refusing; this
 * reads the request's deadline for the default review date and nothing else.
 */
export async function runCopyReviewOperation(db, spec) {
  const { taskId, actorId, requestId, policy, policySha256, run } = spec;
  if (!taskId || !actorId || !Number.isFinite(Number(requestId))) throw new Error("task_actor_and_request_required");

  await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
  try {
    await db.query("SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='30s'");
    const { rows } = await db.query(
      "SELECT purge_after, status FROM account_deletion_requests WHERE id=$1", [Number(requestId)]);
    if (!rows[0]) throw new Error("deletion_request_not_found");
    const decision = buildDecision({ policy, policySha256, run, purgeAfter: rows[0].purge_after });
    const result = await db.query(
      "SELECT record_account_copy_review_v1($1,$2,$3,$4::jsonb) result",
      [taskId, actorId, Number(requestId), JSON.stringify(decision)]);
    await db.query("COMMIT");
    return result.rows[0].result;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((v) => { const i = v.indexOf("="); return [v.slice(2, i), v.slice(i + 1)]; }));
  if (!["production", "rehearsal"].includes(args.target)
    || !path.isAbsolute(args["env-file"] || "") || !path.isAbsolute(args.input || "") || !path.isAbsolute(args.policy || "")) {
    throw new Error("explicit_target_env_private_policy_and_private_input_required");
  }
  const inputStat = await fs.stat(args.input);
  if (inputStat.mode & 0o077) throw new Error("input_file_must_be_private_0600");
  const run = JSON.parse(await fs.readFile(args.input, "utf8"));
  const { policy, sha256 } = await readPolicy(args.policy);

  const env = dotenv.parse(await fs.readFile(args["env-file"]));
  const url = new URL(env.DATABASE_URL);
  if (args.target === "production" && (url.hostname !== "rora-data-vps.tail3e8e6b.ts.net" || url.pathname !== "/postgres")) {
    throw new Error("unexpected_production_target");
  }
  if (args.target === "rehearsal" && url.hostname === "rora-data-vps.tail3e8e6b.ts.net") {
    throw new Error("unexpected_rehearsal_target");
  }

  const db = new pg.Client({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 10_000, application_name: "rora_account_copy_review" });
  try {
    await db.connect();
    const result = await runCopyReviewOperation(db, {
      taskId: run.taskId, actorId: run.actorId, requestId: run.requestId,
      policy, policySha256: sha256, run,
    });
    // State only. No address, no handle, no reason text on stdout.
    logger.info({ result, requestId: run.requestId, policySha256: sha256, context: "recordAccountCopyReview" },
      result.purgeUnblocked
        ? "Copy review recorded; the purge may proceed when the request is due"
        : "Copy review recorded as OUTSTANDING; the purge remains blocked");
  } finally { await db.end(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    logger.error({ err: error, context: "recordAccountCopyReview" }, "Copy review was not recorded");
    process.exitCode = 1;
  });
}
