import { dispatchMediaInvalidation } from '../../mediaArch/mediaInvalidation.js';
/**
 * Account deletion — eligibility, the request, the cancel, and the sweep.
 *
 * The shape and the reasoning live in `contracts/accountDeletion.js`. This is
 * the plumbing.
 *
 * One server-owned recovery deadline; request/restore/claim transitions are
 * atomic SQL operations. User-owned Verses close during recovery. Cleanup
 * retains a stable identity until every required step succeeds.
 */
import bcrypt from "bcrypt";

import * as deletionModel from "../models/accountDeletionModel.js";
import * as identityModel from "../models/identityModel.js";
import * as sessionModel from "../models/sessionModel.js";
import { loadOwnedVerseSummaries } from "./verseOwnershipService.js";
import { supabase } from "../../shared/db.js";
import {
  DELETION_HOLD_DAYS,
  assessDeletionEligibility,
  daysRemaining,
} from "../contracts/accountDeletion.js";
import { coarsenAddress } from "../contracts/sessionDevice.js";
import { requiresEmailReauth } from "../contracts/accountDeletionReauth.js";
import { verifyDeletionReauth } from "./accountSecurityService.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { logger } from "../../shared/logger.js";
import { detachAllForUser } from "../../pushArch/pushInstallationModel.js";
import { revokeAccountLinks } from "./accountDevices.js";

function requireUserId(req, res) {
  const userId = Number(req.session?.user?.id ?? req.user?.id);
  if (!Number.isFinite(userId) || userId <= 0) {
    res.status(401).json({ message: "Unauthorized" });
    return null;
  }
  return userId;
}

async function buildEligibility(userId) {
  const owned = await loadOwnedVerseSummaries(userId);
  return { ...assessDeletionEligibility(owned), ownedCount: owned.length, owned };
}

/**
 * What deleting would mean, and what currently stops it.
 */
export async function getDeletionStatus(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  try {
    const [eligibility, pending, user] = await Promise.all([
      buildEligibility(userId),
      deletionModel.findPendingRequest(userId),
      identityModel.findUserByIdentifier(String(userId)),
    ]);

    return res.status(200).json({
      holdDays: DELETION_HOLD_DAYS,
      canDelete: true,
      // Additive. Tells the client which proof this account can actually give,
      // so an OAuth-only account is offered the emailed code instead of a
      // password field it can never satisfy. It is a hint for the form; the
      // decision is re-made against the account row on the write.
      proofMethod: requiresEmailReauth(user) ? "email_code" : "password",
      blockers: eligibility.blockers, // Retained for the separate deactivation/handover UI.
      willErase: [],
      willArchive: eligibility.owned,
      pending: pending
        ? {
            status: pending.status,
            requestedAt: pending.requested_at,
            purgeAfter: pending.purge_after,
            daysRemaining: daysRemaining(pending.purge_after),
          }
        : null,
    });
  } catch (error) {
    logger.error({ err: error, userId, context: "getDeletionStatus" }, "Failed to build deletion status");
    return res.status(500).json({ message: "Could not check your account." });
  }
}

/**
 * Ask for deletion.
 *
 * Refused outright while any Verse blocks. Fresh proof of ownership is required
 * because this is the single most destructive thing an account can do, and an
 * unlocked browser should not be enough to start the clock.
 *
 * Two proofs, and the account decides which one applies: a password where one
 * exists, otherwise a one-time code sent to the account's own verified address
 * (`contracts/accountDeletionReauth.js`). An account created through Google or
 * Discord has no password row, so the password branch alone meant it could
 * never start deletion at all.
 */
export async function requestDeletion(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  const password = String(req.body?.password || "");
  const reauthCode = String(req.body?.reauthCode || "").trim();
  const reason = String(req.body?.reason || "");
  const additionalInfo = String(req.body?.additionalInfo || "").trim();
  // An OAuth-only account has no password to present, so it proves ownership
  // with a one-time code sent to its own verified address instead. Exactly one
  // of the two proofs must be supplied; which one is valid for this account is
  // decided below, against the account row, not against the request.
  if (!password && !reauthCode) {
    return res.status(400).json({ message: "Your password is required.", code: "missing_fields" });
  }

  const { allowed } = await rateLimitKeyed({ key: `account_delete:${userId}`, windowSec: 900, limit: 5 });
  if (!allowed) {
    return res.status(429).json({ message: "Too many attempts. Try again later.", code: "rate_limited" });
  }

  try {
    const existing = await deletionModel.findPendingRequest(userId);
    if (existing) {
      return res.status(409).json({
        message: "Your account is already scheduled for deletion.",
        code: "already_pending",
        purgeAfter: existing.purge_after,
      });
    }

    const user = await identityModel.findUserByIdentifier(String(userId));
    if (!user) {
      return res.status(401).json({ message: "Please sign in again.", code: "session_user_missing" });
    }

    if (requiresEmailReauth(user)) {
      // No password exists on this account, so a password can never be the
      // proof. Before this, that answered `password_login_unavailable` and an
      // OAuth-only account could not begin deletion at all.
      const proof = await verifyDeletionReauth(req, reauthCode);
      if (!proof.ok) return res.status(proof.status).json(proof.body);
    } else {
      if (!password) {
        return res.status(400).json({ message: "Your password is required.", code: "missing_fields" });
      }
      if (!(await bcrypt.compare(password, user.password))) {
        return res.status(401).json({ message: "Password is incorrect.", code: "invalid_credentials" });
      }
    }

    const request = await deletionModel.createRequest({
      userId, requestedFrom: coarsenAddress(req.ip || req.headers?.["x-forwarded-for"]),
      reason, additionalInfo,
    });
    // The database outbox committed with the hide/closure transaction. A purge
    // failure stays pending independently of the later account erasure claim.
    await dispatchMediaInvalidation();
    // Notice intents committed with the request; retries use stable keys.
    await deliverLifecycleNotices().catch((error) => {
      logger.error({ err: error, context: "requestDeletion.notices" }, "Closure notices will be retried");
    });

    // Sign out everywhere else. A pending deletion should not be sitting live
    // on a device the owner has forgotten about.
    await sessionModel.deleteOtherSessionsForUser(userId, [req.sessionID]).catch((sessionError) => {
      logger.warn({ err: sessionError, userId, context: "requestDeletion.sessions" }, "Deletion scheduled but other sessions could not be revoked");
    });
    // And stop notifying the devices those sessions were on. Detach rather
    // than purge: the account can still be restored before the deadline, and
    // the purge below erases these rows outright when it cannot.
    await detachAllForUser(userId, "deletion_requested").catch((pushError) => {
      logger.warn({ err: pushError, userId, context: "requestDeletion.push" }, "Deletion scheduled but push devices could not be detached");
    });
    // 2.2.19k S3: no device may switch into an account scheduled for deletion;
    // restoring it starts with a full sign-in (every device, this one too).
    await revokeAccountLinks(userId, "deletion_requested");

    logger.info({ userId, purgeAfter: request.purge_after, context: "requestDeletion" }, "Account deletion scheduled");
    return res.status(200).json({
      message: "Your content is hidden and your owned Verses are closed. You can explicitly restore your account before the deletion deadline.",
      purgeAfter: request.purge_after, daysRemaining: daysRemaining(request.purge_after),
      willErase: [], willArchive: request.plan_snapshot?.archivedVerseIds || [],
    });
  } catch (error) {
    logger.error({ err: error, userId, context: "requestDeletion" }, "Failed to schedule deletion");
    return res.status(500).json({ message: "Could not schedule deletion." });
  }
}

/**
 * Change your mind. Available for the whole hold, and it restores everything —
 * nothing was destroyed, so there is nothing to rebuild.
 */
export async function cancelDeletion(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  try {
    const cancelled = await deletionModel.cancelRequest(userId);
    if (!cancelled) {
      return res.status(404).json({ message: "Your account is not scheduled for deletion.", code: "no_pending_request" });
    }

    await deliverLifecycleNotices().catch((error) => {
      logger.error({ err: error, context: "cancelDeletion.notices" }, "Reopening notices will be retried");
    });

    logger.info({ userId, context: "cancelDeletion" }, "Account deletion cancelled");
    return res.status(200).json({ message: "Deletion cancelled. Your account is active again." });
  } catch (error) {
    if (String(error?.message || "").includes("recovery_window_closed")) {
      return res.status(409).json({ code: "recovery_window_closed", message: "The recovery deadline has passed. Contact rora-contact@rorasocial.com for help." });
    }
    logger.error({ err: error, userId, context: "cancelDeletion" }, "Failed to cancel deletion");
    return res.status(500).json({ message: "Could not cancel deletion." });
  }
}

// Notices are an outbox, not a best-effort side effect of a request transaction.
export async function deliverLifecycleNotices() {
  const { data, error } = await supabase.from("account_lifecycle_notices").select("*")
    .is("delivered_at", null).order("request_id", { ascending: true }).order("event", { ascending: true }).limit(200);
  if (error) throw error;
  const { emitPlatformNotice } = await import("./inboxService.js");
  for (const notice of data || []) {
    await emitPlatformNotice({ recipientId: notice.recipient_id,
      title: notice.event === "closed" ? "A Verse you joined has closed" : "A Verse you joined has reopened",
      body: `Verse ${notice.verse_id} ${notice.event === "closed" ? "is closed to participation" : "is available again"}. For help or requests about your contributions, contact rora-contact@rorasocial.com.`,
      targetType: "verse", targetId: notice.verse_id, navTarget: { route: "verse", id: notice.verse_id },
      idempotencyKey: `lifecycle:${notice.request_id}:${notice.verse_id}:${notice.recipient_id}:${notice.event}`,
    });
    const { error: markError } = await supabase.from("account_lifecycle_notices").update({ delivered_at: new Date().toISOString() })
      .eq("request_id", notice.request_id).eq("verse_id", notice.verse_id).eq("recipient_id", notice.recipient_id).eq("event", notice.event);
    if (markError) throw markError;
  }
}

/**
 * What the purge actually deleted, in the log, where it survives.
 *
 * `purge_account_database_v2` returns a per-table row report and `purgeUserData`
 * hands it back. It used to be dropped on the floor, so the only way to answer
 * "did that account's rows really leave table X?" was to count by hand before
 * and after — which is exactly what nobody can do for a purge that already ran.
 *
 * COUNTS AND TABLE NAMES ONLY. Every value here is a table name, a column name
 * or an integer. No column value from a deleted row is read, let alone logged.
 *
 * WHAT IT COVERS, stated so the number is not over-read: the manifest loop.
 * The hand-written detachment and deletes that run before it inside the same
 * transaction — the DM and comment detachments, `verse_resources`,
 * `verse_search_history` and the rest — are not counted, so a manifest entry
 * can honestly report 0 because earlier SQL in the same purge already cleared it.
 */
function logPurgeReport(userId, requestId, steps) {
  const perTable = (Array.isArray(steps) ? steps : [])
    .map((entry) => ({ table: entry?.table, column: entry?.column, rows: Number(entry?.rows) || 0 }));
  logger.info({
    userId, requestId,
    manifestEntries: perTable.length,
    rowsDeleted: perTable.reduce((total, entry) => total + entry.rows, 0),
    clearedTables: perTable.filter((entry) => entry.rows > 0),
    perTable,
    covers: "manifest entries only; the detachment SQL that runs before them in the same transaction is not counted",
    context: "purgeAccount.database",
  }, "Account purge per-table report");
}

export async function purgeAccount(request, { dryRun = false } = {}) {
  if (dryRun) return { ok: true, dryRun: true, manifest: deletionModel.describeManifest() };
  const claim = await deletionModel.claimPurge(request.id);
  if (!claim) return { ok: false, skipped: true, reason: "not_due_or_claimed" };
  const userId = Number(claim.cleanup_user_id);
  const { runCleanupPrerequisites } = await import("./accountCleanupService.js");
  try {
    // Managed media is removed before database pointers disappear. External
    // copy verification follows completion and cannot block the purge.
    const { subjectEmail } = await runCleanupPrerequisites(claim);
    // Tell Apple before the identity row that holds the token is deleted. This
    // is the last moment it exists. An unreachable provider throws, so the
    // claim retries with everything still in place rather than recording a
    // revocation that never happened.
    //
    // Track B added this step and Track A added the purge report below. The
    // revocation stays FIRST: its whole correctness argument is that it runs
    // while the token row is still there, so it cannot be reordered after the
    // purge to sit closer to the report that consumes the purge's result.
    const { revokeAppleForCleanup } = await import("./appleRevocationService.js");
    await revokeAppleForCleanup(claim, { recordStep: deletionModel.recordStep });
    const { steps } = await deletionModel.purgeUserData(userId, { requestId: claim.id, token: claim.claim_token, subjectEmail });
    logPurgeReport(userId, claim.id, steps);
    await deletionModel.recordStep(claim.id, claim.claim_token, "database");
    await sessionModel.deleteOtherSessionsForUser(userId);
    await deletionModel.recordStep(claim.id, claim.claim_token, "sessions");
    await deletionModel.markPurged(claim.id, claim.claim_token);
    return { ok: true };
  } catch (error) {
    logger.error({ err: error, requestId: claim.id, context: "purgeAccount" }, "Cleanup incomplete; content remains hidden and the claim will retry");
    return { ok: false, reason: error?.code || "cleanup_incomplete" };
  }
}

export async function runDeletionSweep({ dryRun = false } = {}) {
  if (!dryRun) await deliverLifecycleNotices();
  const due = await deletionModel.listDueRequests();
  const summary = { due: due.length, purged: 0, inspected: 0, skipped: 0, failed: 0, details: [] };
  for (const request of due) {
    try {
      const result = await purgeAccount(request, { dryRun });
      if (result.dryRun) summary.inspected += 1;
      else if (result.skipped) summary.skipped += 1;
      else if (result.ok) summary.purged += 1;
      else summary.failed += 1;
      summary.details.push({ requestId: request.id, ...result });
    } catch (error) {
      summary.failed += 1;
      logger.error({ err: error, requestId: request.id, context: "runDeletionSweep" }, "Purge failed");
    }
  }
  // Due work remains pending even while another attempt owns its lease.
  // Skips must not clear durable worker failure or reset the operator alert.
  summary.pending = Math.max(0, summary.due - summary.purged);
  if (!dryRun) {
    const { maintainDeletionVerifications } = await import('./accountDeletionVerification.js');
    const verification = await maintainDeletionVerifications();
    summary.verificationAlertsPending = verification.alertsPending;
    summary.pending += verification.alertsPending;
    // PS-LEGAL-API-DEL-ALERT: a completed deletion still awaiting verification keeps the job non-ok.
    summary.awaitingReview = Number(verification.awaitingReview || 0);
  }
  return summary;
}
