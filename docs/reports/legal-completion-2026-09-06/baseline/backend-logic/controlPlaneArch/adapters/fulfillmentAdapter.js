// RORA CONTROL PLANE — Closure phase. THE CONFIRMATION BLAST.
//
// The registry's only `high_blast` operation, and the last one outside the
// engine. Phase 4 and Phase 5 both revalidated it and both left it declared,
// with the same honest blocker: `high_blast` sets `previewBinding: "required"`,
// which means the preview an operator reviewed must be hashed into the
// execution intent, and the frontend was passing the preview to neither.
//
// ═══════════════════════════════════════════════════════════════════════════
// WHY BINDING THE PREVIEW IS NOT A FORMALITY HERE
// ═══════════════════════════════════════════════════════════════════════════
//
// The recipient set is a live query. `previewReservationConfirmationBlast` and
// `executeReservationConfirmationBlast` each run
//
//     status = 'reserved' AND confirmation_sent_at IS NULL, ordered by id, LIMIT n
//
// independently. Between the operator reading the preview and approving the
// send, new reservations can arrive. The `limit` caps HOW MANY are mailed, so
// the blast can never exceed the bound the operator approved — but WHO receives
// it can drift, and an email cannot be recalled.
//
// So the preview payload carries a `cohortFingerprint`: a hash of the ordered
// id list it was built from. That fingerprint is what gets bound into the
// intent, and the verifier re-derives it after the send.
//
// ─── AND WHY DRIFT IS `inconclusive` RATHER THAN `failed` ───────────────────
//
// A cohort that grew because two more people reserved a username in the last
// minute is the operation working, not the operation misfiring — refusing on
// any drift would make a "mail everyone who hasn't been mailed" blast unusable
// by construction. But the operator approved a specific set, and a different
// set received mail, and nobody should have to infer that from a count.
//
// `inconclusive` on `high_blast` sets `reconcileOnUncertainty`, so the run stays
// OPEN in the operator's list with both cohorts recorded. That is the honest
// shape: the mail went out, it went to a set the operator did not review, and a
// person decides what that means.

import crypto from "crypto";
import * as adminOpsService from "../../roraArch/services/adminOpsService.js";
import { supabase } from "../../shared/db.js";

export const CONFIRMATION_BLAST_TYPED_ACK = "SEND CONFIRMATION BLAST";

function cap(limit) {
  return Math.max(1, Math.min(1000, Number.parseInt(limit, 10) || 500));
}

/**
 * The ordered id list the blast would mail, hashed.
 *
 * Deliberately over the IDS and not over the counts: two cohorts of 40 that
 * share no members would produce an identical count fingerprint and a
 * completely different set of emails.
 */
async function cohortFingerprint(limit) {
  const { data, error } = await supabase
    .from("username_reservations")
    .select("id")
    .eq("status", "reserved")
    .is("confirmation_sent_at", null)
    .order("id", { ascending: true })
    .limit(cap(limit));
  if (error) throw Object.assign(new Error(error.message), { code: "cohort_read_failed", status: 503, preEffect: true });
  const ids = (data || []).map((row) => String(row.id));
  return {
    fingerprint: crypto.createHash("sha256").update(ids.join(",")).digest("hex"),
    size: ids.length,
    firstId: ids[0] ?? null,
    lastId: ids[ids.length - 1] ?? null,
  };
}

/**
 * The preview an operator reviews, and the exact payload bound into the intent.
 *
 * `hashPreviewFingerprint` is order-sensitive over this object, so anything
 * volatile in it would make the binding fail for no reason. Note what is
 * absent: no timestamp, no "generated at", no count of anything that moves for
 * a reason unrelated to the cohort.
 */
export async function previewConfirmationBlast(params = {}) {
  const limit = cap(params.limit);
  const [summary, cohort] = await Promise.all([
    adminOpsService.previewReservationConfirmationBlast({ limit }),
    cohortFingerprint(limit),
  ]);
  return {
    limit,
    pending: summary.pending,
    sample: summary.sample,
    cohortFingerprint: cohort.fingerprint,
    cohortSize: cohort.size,
    cohortFirstId: cohort.firstId,
    cohortLastId: cohort.lastId,
    effect:
      `Sends the reservation confirmation email to ${cohort.size} recipient(s). Email cannot be recalled once sent. `
      + "Each row is marked sent under a guard, so a repeat run mails nobody twice.",
  };
}

/**
 * Execute the blast.
 *
 * The cohort is fingerprinted ONE MORE TIME immediately before the send, and
 * the result carries both fingerprints so the verifier can compare them without
 * re-reading a set that the send itself has just changed.
 */
export async function executeConfirmationBlast({ params = {}, previewPayload = null } = {}) {
  const limit = cap(params.limit);
  const before = await cohortFingerprint(limit);
  const result = await adminOpsService.executeReservationConfirmationBlast({ limit, dryRun: false });
  return {
    ...result,
    limit,
    approvedCohortFingerprint: previewPayload?.cohortFingerprint ?? params.approvedCohortFingerprint ?? null,
    approvedCohortSize: previewPayload?.cohortSize ?? params.approvedCohortSize ?? null,
    executedCohortFingerprint: before.fingerprint,
    executedCohortSize: before.size,
  };
}

/**
 * Verify the send against what the operator approved.
 *
 * Three outcomes, and the middle one is why this verifier exists:
 *
 *   failed        the send reported failures
 *   inconclusive  the cohort drifted, or nothing was approved to compare to
 *   verified      the approved cohort is the cohort that received mail
 */
export function verifyConfirmationBlast({ result }) {
  if (!result) return { outcome: "inconclusive", evidence: { reason: "no_result" } };
  if (Number(result.failed || 0) > 0) {
    return {
      outcome: "failed",
      evidence: { sent: result.sent, failed: result.failed, skipped: result.skipped, failures: result.failures ?? null },
    };
  }
  if (!result.approvedCohortFingerprint) {
    return {
      outcome: "inconclusive",
      evidence: {
        sent: result.sent,
        reason: "no_approved_cohort_to_compare_against",
        note: "The blast completed, but no approved preview was bound to it, so who received mail cannot be checked against who was reviewed.",
      },
    };
  }
  if (result.approvedCohortFingerprint !== result.executedCohortFingerprint) {
    return {
      outcome: "inconclusive",
      evidence: {
        sent: result.sent,
        approvedCohortSize: result.approvedCohortSize,
        executedCohortSize: result.executedCohortSize,
        drifted: true,
        note: "Mail was sent to a different set of recipients from the one previewed. The send succeeded; the cohort moved between approval and execution.",
      },
    };
  }
  return {
    outcome: "verified",
    evidence: {
      sent: result.sent,
      skipped: result.skipped,
      cohortSize: result.executedCohortSize,
      cohortMatchedApproval: true,
    },
  };
}

/** The dry run stays a dry run: no intent, no durable run, no effect. */
export async function inspectConfirmationBlast({ params = {} } = {}) {
  return adminOpsService.executeReservationConfirmationBlast({ limit: cap(params.limit), dryRun: true });
}
