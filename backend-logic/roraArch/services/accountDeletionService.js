/**
 * Account deletion — eligibility, the request, the cancel, and the sweep.
 *
 * The shape and the reasoning live in `contracts/accountDeletion.js`. This is
 * the plumbing.
 *
 * The one rule worth restating here: NOTHING is destroyed at request time. The
 * hold is a real window in which the owner can change their mind and lose
 * nothing, and members of a Verse that is going to be erased get that same
 * window to leave or take their things out.
 */
import bcrypt from "bcrypt";

import * as deletionModel from "../models/accountDeletionModel.js";
import * as identityModel from "../models/identityModel.js";
import * as sessionModel from "../models/sessionModel.js";
import * as lifecycleModel from "../models/accountLifecycleModel.js";
import { loadOwnedVerseSummaries } from "./verseOwnershipService.js";
import { notifyLifecycleMembers, recordLifecycleFeedback } from "./accountLifecycleService.js";
import { supabase } from "../../shared/db.js";
import {
  DELETION_HOLD_DAYS,
  assessDeletionEligibility,
  buildPurgeDate,
  daysRemaining,
} from "../contracts/accountDeletion.js";
import { coarsenAddress } from "../contracts/sessionDevice.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { logger } from "../../shared/logger.js";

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
    const [eligibility, pending] = await Promise.all([
      buildEligibility(userId),
      deletionModel.findPendingRequest(userId),
    ]);

    return res.status(200).json({
      holdDays: DELETION_HOLD_DAYS,
      canDelete: eligibility.canDelete,
      blockers: eligibility.blockers,
      willErase: eligibility.willErase,
      pending: pending
        ? {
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
 * Refused outright while any Verse blocks. The password is required because
 * this is the single most destructive thing an account can do, and an unlocked
 * browser should not be enough to start the clock.
 */
export async function requestDeletion(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  const password = String(req.body?.password || "");
  const reason = String(req.body?.reason || "");
  const additionalInfo = String(req.body?.additionalInfo || "").trim();
  const force = req.body?.force === true;
  if (!password) {
    return res.status(400).json({ message: "Your password is required.", code: "missing_fields" });
  }

  const { allowed } = await rateLimitKeyed({ key: `account_delete:${userId}`, windowSec: 900, limit: 5 });
  if (!allowed) {
    return res.status(429).json({ message: "Too many attempts. Try again later.", code: "rate_limited" });
  }

  let dormancyStarted = false;
  let requestCreated = false;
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
    if (!user?.password) {
      return res.status(400).json({ message: "This account has no password.", code: "password_login_unavailable" });
    }
    if (!(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: "Password is incorrect.", code: "invalid_credentials" });
    }

    const eligibility = await buildEligibility(userId);
    if (!eligibility.canDelete && !force) {
      return res.status(409).json({
        message: "Hand over or close these Verses before deleting your account.",
        code: "verses_block_deletion",
        blockers: eligibility.blockers,
      });
    }

    const purgeAfter = buildPurgeDate();
    if (force && eligibility.blockers.length > 0) {
      await lifecycleModel.beginVerseDormancy({ userId, kind: "deletion" });
      dormancyStarted = true;
    }
    const request = await deletionModel.createRequest({
      userId,
      purgeAfter,
      planSnapshot: {
        willErase: eligibility.willErase,
        dormantVerses: dormancyStarted ? eligibility.owned : [],
        holdDays: DELETION_HOLD_DAYS,
        force: dormancyStarted,
      },
      requestedFrom: coarsenAddress(req.ip || req.headers?.["x-forwarded-for"]),
      reason,
      additionalInfo,
      force: dormancyStarted,
    });
    requestCreated = true;

    // Warn everyone whose Verse is about to disappear, so the hold window is
    // theirs to use as well. Best-effort: a notice that fails must not undo a
    // deletion the owner has already authorised.
    if (dormancyStarted) {
      await notifyLifecycleMembers({ userId, verses: eligibility.owned, kind: "deletion" });
    } else {
      await notifyMembersOfErasure(userId, eligibility.willErase, purgeAfter);
    }
    await recordLifecycleFeedback({ userId, kind: "deletion", reason, additionalInfo });

    // Sign out everywhere else. A pending deletion should not be sitting live
    // on a device the owner has forgotten about.
    await sessionModel.deleteOtherSessionsForUser(userId, [req.sessionID]).catch((sessionError) => {
      logger.warn({ err: sessionError, userId, context: "requestDeletion.sessions" }, "Deletion scheduled but other sessions could not be revoked");
    });

    logger.info(
      { userId, purgeAfter, erasing: eligibility.willErase.length, dormant: dormancyStarted ? eligibility.owned.length : 0, context: "requestDeletion" },
      "Account deletion scheduled",
    );
    return res.status(200).json({
      message: `Your account will be deleted in ${DELETION_HOLD_DAYS} days. You can cancel any time before then.`,
      purgeAfter: request.purge_after,
      daysRemaining: daysRemaining(request.purge_after),
      willErase: eligibility.willErase,
    });
  } catch (error) {
    if (dormancyStarted && !requestCreated) {
      await lifecycleModel.restoreVerseDormancy({ userId, kind: "deletion", resolution: "deletion_cancelled" }).catch((restoreError) => {
        logger.error({ err: restoreError, userId, context: "requestDeletion.rollback" }, "Failed to roll back forced Verse dormancy");
      });
    }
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

    const dormantVerses = cancelled.plan_snapshot?.dormantVerses || [];
    if (dormantVerses.length > 0) {
      await lifecycleModel.restoreVerseDormancy({ userId, kind: "deletion", resolution: "deletion_cancelled" });
      await notifyLifecycleMembers({ userId, verses: dormantVerses, kind: "deletion", restored: true });
    } else {
      const plan = cancelled.plan_snapshot?.willErase || [];
      await notifyMembersOfCancellation(userId, plan);
    }

    logger.info({ userId, context: "cancelDeletion" }, "Account deletion cancelled");
    return res.status(200).json({ message: "Deletion cancelled. Your account is active again." });
  } catch (error) {
    logger.error({ err: error, userId, context: "cancelDeletion" }, "Failed to cancel deletion");
    return res.status(500).json({ message: "Could not cancel deletion." });
  }
}

// ─── Member notices ──────────────────────────────────────────────────

async function verseMemberIds(verseIds, excludeUserId) {
  if (!verseIds.length) return new Map();
  const { data, error } = await supabase
    .from("verse_memberships")
    .select("verse_id, user_id, status")
    .in("verse_id", verseIds)
    .neq("status", "inactive");
  if (error) throw error;

  const byVerse = new Map();
  for (const row of data || []) {
    if (Number(row.user_id) === Number(excludeUserId)) continue;
    const key = Number(row.verse_id);
    if (!byVerse.has(key)) byVerse.set(key, []);
    byVerse.get(key).push(Number(row.user_id));
  }
  return byVerse;
}

async function notifyMembersOfErasure(userId, willErase, purgeAfter) {
  try {
    const verses = (willErase || []).filter((v) => v.otherMemberCount > 0);
    if (verses.length === 0) return;

    const byVerse = await verseMemberIds(verses.map((v) => v.verseId), userId);
    const { emitPlatformNotice } = await import("./inboxService.js");
    const when = new Date(purgeAfter).toLocaleDateString();

    for (const verse of verses) {
      for (const memberId of byVerse.get(verse.verseId) || []) {
        await emitPlatformNotice({
          recipientId: memberId,
          title: `${verse.name} is closing`,
          body: `Its owner is deleting their account. This Verse will be removed on ${when} — take anything you need before then.`,
          targetType: "verse",
          targetId: verse.verseId,
          navTarget: { route: "verse", id: verse.verseId },
          idempotencyKey: `verse_erase_notice_${verse.verseId}_${memberId}`,
        });
      }
    }
  } catch (error) {
    logger.error(
      { err: error, userId, context: "notifyMembersOfErasure" },
      "Deletion scheduled but members could not be warned",
    );
  }
}

async function notifyMembersOfCancellation(userId, willErase) {
  try {
    const verses = (willErase || []).filter((v) => v.otherMemberCount > 0);
    if (verses.length === 0) return;

    const byVerse = await verseMemberIds(verses.map((v) => v.verseId), userId);
    const { emitPlatformNotice } = await import("./inboxService.js");

    for (const verse of verses) {
      for (const memberId of byVerse.get(verse.verseId) || []) {
        await emitPlatformNotice({
          recipientId: memberId,
          title: `${verse.name} is staying`,
          body: "Its owner cancelled their account deletion. Nothing is being removed.",
          targetType: "verse",
          targetId: verse.verseId,
          navTarget: { route: "verse", id: verse.verseId },
          idempotencyKey: `verse_erase_cancelled_${verse.verseId}_${memberId}_${Date.now()}`,
        });
      }
    }
  } catch (error) {
    logger.warn({ err: error, userId, context: "notifyMembersOfCancellation" }, "Cancellation notice failed");
  }
}

// ─── The sweep ───────────────────────────────────────────────────────

/**
 * Erase one account whose hold has elapsed.
 *
 * Verses go FIRST. If the account row disappeared before its Verses, those
 * Verses would be left pointing at an owner that no longer exists — orphaned
 * rather than erased.
 */
export async function purgeAccount(request, { dryRun = false } = {}) {
  const userId = Number(request.user_id);
  const forced = request?.forced === true || request?.plan_snapshot?.force === true;

  if (forced) {
    const dormantVerses = request?.plan_snapshot?.dormantVerses || [];
    if (dryRun) {
      return {
        ok: true,
        dryRun: true,
        versesRetainedDormant: dormantVerses.length,
        manifest: deletionModel.describeManifest(),
      };
    }

    const detached = await lifecycleModel.finalizeDeletedOwnerVerses(userId);
    const result = await deletionModel.purgeUserData(userId);
    if (result.ok) {
      await deletionModel.markPurged(request.id);
      logger.info({ userId, detached, steps: result.steps.length, context: "purgeAccount.force" }, "Forced account deletion purged; Verses retained dormant");
    }
    return { ...result, versesRetainedDormant: detached };
  }

  // Recomputed rather than trusted from the snapshot: 30 days is long enough
  // for a Verse to have been handed over, archived, or filled with members.
  const eligibility = await buildEligibility(userId);
  if (!eligibility.canDelete) {
    // Someone joined a Verse during the hold. Refusing is correct — erasing a
    // community that now has members would be the worst possible outcome.
    logger.warn(
      { userId, blockers: eligibility.blockers.map((b) => b.verseId), context: "purgeAccount" },
      "Purge skipped: a Verse gained members during the hold",
    );
    return { ok: false, skipped: true, reason: "verses_block_deletion", blockers: eligibility.blockers };
  }

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      verses: eligibility.willErase.length,
      manifest: deletionModel.describeManifest(),
    };
  }

  for (const verse of eligibility.willErase) {
    const { error } = await supabase
      .from("verses")
      .update({ status: "discarded" })
      .eq("verse_id", verse.verseId)
      .eq("owner_user_id", userId);
    if (error) {
      logger.error({ err: error, userId, verseId: verse.verseId, context: "purgeAccount" }, "Verse erase failed");
      return { ok: false, reason: "verse_erase_failed", verseId: verse.verseId };
    }
  }

  const result = await deletionModel.purgeUserData(userId);
  if (result.ok) {
    await deletionModel.markPurged(request.id);
    logger.info({ userId, steps: result.steps.length, context: "purgeAccount" }, "Account purged");
  }
  return { ...result, verses: eligibility.willErase.length };
}

export async function runDeletionSweep({ dryRun = false } = {}) {
  const due = await deletionModel.listDueRequests();
  const summary = { due: due.length, purged: 0, skipped: 0, failed: 0, details: [] };

  for (const request of due) {
    try {
      const result = await purgeAccount(request, { dryRun });
      if (result.skipped) summary.skipped += 1;
      else if (result.ok) summary.purged += 1;
      else summary.failed += 1;
      summary.details.push({ userId: request.user_id, ...result });
    } catch (error) {
      summary.failed += 1;
      logger.error({ err: error, userId: request.user_id, context: "runDeletionSweep" }, "Purge threw");
    }
  }

  return summary;
}
