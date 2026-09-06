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


// ═══════════════════════════════════════════════════════════════════════════
// C-1 — THE REOPEN BLAST, BOUND TO ITS COHORT
// ═══════════════════════════════════════════════════════════════════════════
//
// The recon recorded the asymmetry: two structurally identical outbound-mail
// blasts, an identical Preview → Dry run → Arm → step-up flow in the UI, and
// two different guarantees underneath. The confirmation blast bound its
// approval to a hashed recipient cohort. The reopen blast was served by a
// Phase-1 route whose intent scope was only `{limit, days}` — so the approval
// said "up to 500, 30-day window" and the send then re-ran its own query and
// mailed whoever qualified at that moment.
//
// ─── WHY THIS ONE IS STRICTER THAN THE CONFIRMATION BLAST ──────────────────
//
// The confirmation blast tolerates drift as `inconclusive`, and that is right
// for it: it mails a "your username is reserved" notice, refusing on any drift
// would make a catch-up blast unusable, and the run stays open for a person to
// judge. This blast MINTS A CLAIM CODE. Mailing a one-time credential to a
// recipient nobody reviewed is a different class of mistake, and the reopen is
// a campaign event rather than a recurring sweep, so there is no usability
// argument for tolerating it.
//
// So the cohort is not merely fingerprinted for comparison afterwards — the
// approved ids ARE the dispatch list. A reservation that became eligible after
// the approval is never mailed; it simply is not in the set, and the verifier
// reports how many such rows exist so the operator knows to preview again.
//
// ─── AND WHY AN UNBOUND REQUEST IS REFUSED, NOT DEGRADED ───────────────────
//
// An execute that carries no approved cohort is rejected before any effect.
// Accepting it "for compatibility" would preserve exactly the weakness this
// change exists to remove: the old unbound shape would remain reachable by
// simply omitting a field. There is no legacy caller to protect — the portal
// is the only client, and it is updated in the same change.

export const REOPEN_BLAST_TYPED_ACK = "SEND REOPEN BLAST";

function reopenDays(days) {
  const parsed = Number.parseInt(days, 10);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 365) {
    throw Object.assign(new Error("Invalid claim window (1-365 days)"), {
      code: "invalid_days", status: 400, preEffect: true,
    });
  }
  return parsed;
}

/**
 * The ordered id list the reopen blast would mail.
 *
 * Returns the ids themselves, not only their hash: unlike the confirmation
 * blast this cohort is the dispatch list, so the operator's approval has to
 * carry it.
 */
async function reopenCohort(limit) {
  const { data, error } = await supabase
    .from("username_reservations")
    .select("id")
    .eq("status", "reserved")
    .is("opening_invite_sent_at", null)
    .order("id", { ascending: true })
    .limit(cap(limit));
  if (error) {
    throw Object.assign(new Error(error.message), { code: "cohort_read_failed", status: 503, preEffect: true });
  }
  const ids = (data || []).map((row) => String(row.id));
  return {
    ids,
    fingerprint: crypto.createHash("sha256").update(ids.join(",")).digest("hex"),
    size: ids.length,
  };
}

/**
 * The preview an operator reviews, and the exact payload bound into the intent.
 *
 * `hashPreviewFingerprint` is order-sensitive over this object, so nothing
 * volatile belongs in it: no timestamp, no "generated at", no count that moves
 * for a reason unrelated to the cohort. `days` IS included because it is a
 * material send input — it decides how long each minted claim code lives, and
 * approving a 30-day window must not authorise a 365-day one.
 */
export async function previewReopenBlast(params = {}) {
  const limit = cap(params.limit);
  const days = reopenDays(params.days ?? 30);
  const [summary, cohort] = await Promise.all([
    adminOpsService.previewReservationReopenBlast({ limit }),
    reopenCohort(limit),
  ]);
  return {
    limit,
    days,
    pending: summary.pending,
    sample: summary.sample,
    cohortIds: cohort.ids,
    cohortFingerprint: cohort.fingerprint,
    cohortSize: cohort.size,
    effect:
      `Issues a fresh one-time claim code to ${cohort.size} recipient(s) and mails the reopen invite, with a `
      + `${days}-day claim window. Email cannot be recalled once sent, and each code is minted at send time. `
      + "Only these recipients are mailed: anyone who becomes eligible after this preview needs a new approval.",
  };
}

/**
 * Execute the blast against the APPROVED cohort.
 *
 * The dispatch list comes from the bound preview. Eligibility is re-checked
 * per row by the service using the same predicates, so an approved row that
 * has since been invited or released is skipped and counted, never mailed.
 */
export async function executeReopenBlast({ params = {}, previewPayload = null } = {}) {
  const approvedIds = Array.isArray(previewPayload?.cohortIds) ? previewPayload.cohortIds.map(String) : null;

  if (!approvedIds) {
    throw Object.assign(
      new Error(
        "This blast requires an approved recipient cohort. Load the preview and approve it, "
        + "then execute — an unbound send is refused.",
      ),
      { code: "cohort_binding_required", status: 400, preEffect: true },
    );
  }

  const limit = cap(previewPayload?.limit ?? params.limit);
  const days = reopenDays(previewPayload?.days ?? params.days ?? 30);

  // What is still eligible out of the approved set, measured before the send so
  // the verifier can compare without re-reading a set the send has changed.
  const currentlyEligible = await reopenCohort(limit);
  const approved = new Set(approvedIds);
  const newlyEligible = currentlyEligible.ids.filter((id) => !approved.has(id));

  const result = await adminOpsService.executeReservationReopenBlast({
    limit, days, dryRun: false, explicitIds: approvedIds,
  });

  return {
    ...result,
    limit,
    days,
    approvedCohortFingerprint: previewPayload?.cohortFingerprint ?? null,
    approvedCohortSize: approvedIds.length,
    // Recorded, never mailed. This is the number the operator needs in order to
    // decide whether to preview and run again.
    newlyEligibleNotMailed: newlyEligible.length,
  };
}

/**
 * Verify the send against what the operator approved.
 *
 *   failed        a send failed
 *   inconclusive  nothing was bound to compare against
 *   verified      every approved recipient was mailed or accountably skipped,
 *                 and nobody outside the approved set received anything
 */
export function verifyReopenBlast({ result }) {
  if (!result) return { outcome: "inconclusive", evidence: { reason: "no_result" } };

  const stats = result.stats || {};
  if (Number(stats.failed || 0) > 0) {
    return {
      outcome: "failed",
      evidence: {
        sent: stats.sent, failed: stats.failed, skipped: stats.skipped,
        failures: result.failures ?? null,
      },
    };
  }

  if (!result.approvedCohortFingerprint) {
    return {
      outcome: "inconclusive",
      evidence: {
        sent: stats.sent,
        reason: "no_approved_cohort_to_compare_against",
        note: "The send completed but carried no approved cohort, so who received a claim code cannot be checked against who was reviewed.",
      },
    };
  }

  const accounted = Number(stats.sent || 0) + Number(stats.skipped || 0);
  if (accounted !== Number(result.approvedCohortSize || 0)) {
    return {
      outcome: "inconclusive",
      evidence: {
        approvedCohortSize: result.approvedCohortSize,
        sent: stats.sent,
        skipped: stats.skipped,
        note: "Not every approved recipient is accounted for as sent or skipped. Reconcile against the reservation rows before re-running.",
      },
    };
  }

  return {
    outcome: "verified",
    evidence: {
      sent: stats.sent,
      skipped: stats.skipped,
      noLongerEligible: result.noLongerEligibleCount ?? 0,
      approvedCohortSize: result.approvedCohortSize,
      cohortMatchedApproval: true,
      newlyEligibleNotMailed: result.newlyEligibleNotMailed ?? 0,
      note: (result.newlyEligibleNotMailed ?? 0) > 0
        ? `${result.newlyEligibleNotMailed} reservation(s) became eligible after the approval and were deliberately not mailed. Preview again to include them.`
        : "Everyone approved was mailed or accountably skipped, and nobody outside the approved set was contacted.",
    },
  };
}

/** The dry run stays a dry run: no intent, no durable run, no effect, no mail. */
export async function inspectReopenBlast({ params = {} } = {}) {
  return adminOpsService.executeReservationReopenBlast({
    limit: cap(params.limit), days: reopenDays(params.days ?? 30), dryRun: true,
  });
}
