import bcrypt from "bcrypt";

import * as lifecycleModel from "../models/accountLifecycleModel.js";
import * as deletionModel from "../models/accountDeletionModel.js";
import * as identityModel from "../models/identityModel.js";
import * as sessionModel from "../models/sessionModel.js";
import { loadOwnedVerseSummaries } from "./verseOwnershipService.js";
import { assessDeletionEligibility } from "../contracts/accountDeletion.js";
import { coarsenAddress } from "../contracts/sessionDevice.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { logger } from "../../shared/logger.js";
import { supabase } from "../../shared/db.js";
import { submitFeedback } from "../../moderationArch/feedback/feedbackService.js";
import { revokeAccountLinks } from "./accountDevices.js";

function requireUserId(req, res) {
  const userId = Number(req.session?.user?.id ?? req.user?.id);
  if (!Number.isFinite(userId) || userId <= 0) {
    res.status(401).json({ message: "Unauthorized" });
    return null;
  }
  return userId;
}

function reasonLabel(value) {
  return String(value || "other").replaceAll("_", " ");
}

async function verifyPassword(userId, password) {
  const user = await identityModel.findUserByIdentifier(String(userId));
  if (!user?.password) {
    return { ok: false, status: 400, message: "This account has no password.", code: "password_login_unavailable" };
  }
  if (!(await bcrypt.compare(String(password || ""), user.password))) {
    return { ok: false, status: 401, message: "Password is incorrect.", code: "invalid_credentials" };
  }
  return { ok: true };
}

async function memberIdsByVerse(verseIds, excludeUserId) {
  if (!verseIds.length) return new Map();
  const { data, error } = await supabase
    .from("verse_memberships")
    .select("verse_id, user_id, status")
    .in("verse_id", verseIds)
    .neq("status", "inactive");
  if (error) throw error;
  const result = new Map();
  for (const row of data || []) {
    if (Number(row.user_id) === Number(excludeUserId)) continue;
    const verseId = Number(row.verse_id);
    if (!result.has(verseId)) result.set(verseId, []);
    result.get(verseId).push(Number(row.user_id));
  }
  return result;
}

export async function notifyLifecycleMembers({ userId, verses, kind, restored = false }) {
  try {
    const list = Array.isArray(verses) ? verses : [];
    const byVerse = await memberIdsByVerse(list.map((verse) => Number(verse.verseId)), userId);
    const { emitPlatformNotice } = await import("./inboxService.js");
    for (const verse of list) {
      for (const memberId of byVerse.get(Number(verse.verseId)) || []) {
        const isDeletion = kind === "deletion";
        await emitPlatformNotice({
          recipientId: memberId,
          title: restored ? `${verse.name} is available again` : `${verse.name} is temporarily unavailable`,
          body: restored
            ? "The owner has returned. You can enter this Verse again."
            : isDeletion
              ? "The owner scheduled account deletion and may not return. The Verse is dormant; you will be notified if it reopens."
              : "The owner is taking a break. The Verse is dormant; you will be notified when they return.",
          targetType: "verse",
          targetId: Number(verse.verseId),
          navTarget: { route: "verse_preview", verseId: Number(verse.verseId), slug: verse.slug || null },
          idempotencyKey: `verse_${kind}_${restored ? "restored" : "dormant"}_${verse.verseId}_${memberId}_${restored ? Date.now() : "active"}`,
        });
      }
    }
  } catch (error) {
    logger.warn({ err: error, userId, kind, restored, context: "notifyLifecycleMembers" }, "Verse lifecycle member notice failed");
  }
}

export async function recordLifecycleFeedback({ userId, kind, reason, additionalInfo }) {
  try {
    await submitFeedback({
      reporterUserId: Number(userId),
      category: kind === "deletion" ? "deletion_event" : "deactivation_event",
      subject: `${kind === "deletion" ? "Account deletion" : "Account deactivation"}: ${reasonLabel(reason)}`,
      body: String(additionalInfo || "No additional feedback supplied.").trim(),
      originArchitecture: "main",
    });
  } catch (error) {
    logger.warn({ err: error, userId, kind, context: "recordLifecycleFeedback" }, "Lifecycle state saved but feedback trend record failed");
  }
}

export async function requestDeactivation(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  const { password, reason, additionalInfo = "", force = false, durationDays = 7 } = req.body || {};
  const { allowed } = await rateLimitKeyed({ key: `account_deactivate:${userId}`, windowSec: 900, limit: 5 });
  if (!allowed) return res.status(429).json({ message: "Too many attempts. Try again later.", code: "rate_limited" });

  let dormancyStarted = false;
  let requestCreated = false;
  try {
    const [active, pendingDeletion] = await Promise.all([
      lifecycleModel.findActiveDeactivation(userId),
      deletionModel.findPendingRequest(userId),
    ]);
    if (active) return res.status(409).json({ message: "Your account is already deactivated.", code: "already_deactivated" });
    if (pendingDeletion) return res.status(409).json({ message: "Cancel your scheduled deletion before deactivating.", code: "deletion_pending" });

    const passwordResult = await verifyPassword(userId, password);
    if (!passwordResult.ok) return res.status(passwordResult.status).json({ message: passwordResult.message, code: passwordResult.code });

    const owned = await loadOwnedVerseSummaries(userId);
    const eligibility = assessDeletionEligibility(owned);
    if (eligibility.blockers.length > 0 && force !== true) {
      return res.status(409).json({
        message: "Hand over your active community Verses or enable force deactivation.",
        code: "verses_block_deactivation",
        blockers: eligibility.blockers,
      });
    }

    const reactivateAfter = new Date(Date.now() + Number(durationDays) * 86400000).toISOString();
    await lifecycleModel.beginVerseDormancy({ userId, kind: "deactivation", restoreAfter: reactivateAfter });
    dormancyStarted = true;
    await lifecycleModel.createDeactivation({
      userId,
      reactivateAfter,
      reason,
      additionalInfo,
      force,
      planSnapshot: { verses: owned, durationDays: Number(durationDays) },
      requestedFrom: coarsenAddress(req.ip || req.headers?.["x-forwarded-for"]),
    });
    requestCreated = true;

    await recordLifecycleFeedback({ userId, kind: "deactivation", reason, additionalInfo });
    await notifyLifecycleMembers({ userId, verses: owned, kind: "deactivation" });
    await sessionModel.deleteOtherSessionsForUser(userId, []).catch((sessionError) => {
      logger.warn({ err: sessionError, userId, context: "requestDeactivation.sessions" }, "Account deactivated but sessions could not all be revoked");
    });
    // 2.2.19k S3: a dormant account is not switched into; it comes back by signing in.
    await revokeAccountLinks(userId, "deactivated");

    logger.info({ userId, reactivateAfter, verseCount: owned.length, force, context: "requestDeactivation" }, "Account deactivated");
    const payload = {
      message: `Your account is dormant until ${new Date(reactivateAfter).toLocaleDateString()}.`,
      reactivateAfter,
    };
    if (typeof req.session?.destroy === "function") {
      return req.session.destroy(() => res.status(200).json(payload));
    }
    return res.status(200).json(payload);
  } catch (error) {
    if (dormancyStarted && !requestCreated) {
      await lifecycleModel.restoreVerseDormancy({ userId, kind: "deactivation", resolution: "reactivated" }).catch((restoreError) => {
        logger.error({ err: restoreError, userId, context: "requestDeactivation.rollback" }, "Failed to roll back Verse dormancy");
      });
    }
    logger.error({ err: error, userId, context: "requestDeactivation" }, "Failed to deactivate account");
    return res.status(500).json({ message: "Could not deactivate your account." });
  }
}

/** Called after password verification, before a login session or 2FA challenge. */
export async function resolveDeactivationForLogin(userId) {
  const active = await lifecycleModel.findActiveDeactivation(userId);
  if (!active) return null;
  if (new Date(active.reactivate_after).getTime() > Date.now()) {
    return { reactivateAfter: active.reactivate_after };
  }

  const verses = active.plan_snapshot?.verses || [];
  await lifecycleModel.restoreVerseDormancy({ userId, kind: "deactivation", resolution: "reactivated" });
  await lifecycleModel.markDeactivationReactivated(userId);
  await notifyLifecycleMembers({ userId, verses, kind: "deactivation", restored: true });
  logger.info({ userId, context: "resolveDeactivationForLogin" }, "Account reactivated at sign-in");
  return null;
}
