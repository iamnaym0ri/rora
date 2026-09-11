// DISCOVERY LOOP — Phase 5 Moderation Cleanup for the Self-Verse Adaptive Layer
//
// When a post is removed / quarantined (or restored), its instance-native
// adaptive footprint must stop influencing the loop. The authoritative guard
// is READ-TIME: the ranker (discoveryLoopRankingService) and the related-target
// KNN both exclude any target whose moderation_subject_state is not `visible`.
// This module is the WRITE-TIME defense in depth that neutralizes stored
// influence so a stale vector or a featured/pinned flag can never resurface
// removed content even if a read path forgot to check:
//
//   on remove/quarantine of a post:
//     * self_verse_target_features rows for the post → status 'skipped'
//       (inert: excluded from KNN / cluster / rank vector inputs, not re-armed)
//     * pending/processing self_verse_target_feature_jobs for the post → 'skipped'
//     * self_verse_target_signal_stats.safety_state → 'removed' (best effort)
//
//   on clear/restore:
//     * skipped feature rows → 'stale' so the next update re-embeds them
//     * safety_state cleared
//
// Everything is:
//   * scoped by verse_id (features/jobs) — never global, never verse_type;
//   * NON-BLOCKING and FAIL-SAFE — a moderation action must never fail because
//     the adaptive layer is unavailable (missing store → silent no-op);
//   * a no-op for non-self-verse posts (main posts, non-discovery verses) —
//     their scope simply matches zero rows.

import { logger } from "../../shared/logger.js";
import * as featureModel from "../selfVerseMediaFeatures/selfVerseMediaFeatureModel.js";
import * as signalModel from "../selfVerseSignals/selfVerseSignalModel.js";
import { FEATURE_STORE_ABSENT } from "../selfVerseMediaFeatures/selfVerseMediaFeatureService.js";

const REMOVAL_ACTIONS = new Set(["remove", "quarantine", "soft_hide", "soft-hide"]);
const RESTORE_ACTIONS = new Set(["clear", "restore", "unhide"]);

function numericPostId(subjectId) {
  const s = String(subjectId ?? "").trim();
  return /^\d+$/.test(s) ? s : null;
}

/**
 * Neutralize (or restore) a self-verse post's adaptive footprint on moderation.
 *
 * @param {object} args
 *   subjectType  moderation subject type (only "post" is handled)
 *   subjectId    the post id
 *   action       "remove" | "quarantine" | "soft_hide" | "clear" | "restore"
 * @param {object} deps  { featureModel, signalModel, resolveRecipeKey?, fetchPost? }
 * @returns {Promise<{ ok, handled, reason?, skippedFeatures?, skippedJobs?, ... }>}
 */
export async function cleanupSelfVerseTargetOnModeration(
  { subjectType, subjectId, action },
  deps = {}
) {
  try {
    if (String(subjectType) !== "post") return { ok: true, handled: false, reason: "not_a_post" };
    const postId = numericPostId(subjectId);
    if (!postId) return { ok: true, handled: false, reason: "non_numeric_post" };

    const fModel = deps.featureModel || featureModel;
    const sModel = deps.signalModel || signalModel;

    // Resolve the post's verse (self-verse feature/job/stat rows are verse-scoped).
    let verseId = null;
    try {
      const fetchPost = deps.fetchPost || fModel.fetchFeatureTargetPost;
      const res = await fetchPost(postId);
      verseId = res?.ok ? res.post?.verse_id ?? null : null;
    } catch {
      verseId = null;
    }
    if (verseId == null) return { ok: true, handled: false, reason: "no_verse" };

    const isRestore = RESTORE_ACTIONS.has(String(action));
    const isRemoval = REMOVAL_ACTIONS.has(String(action));
    if (!isRestore && !isRemoval) return { ok: true, handled: false, reason: "action_ignored" };

    const out = { ok: true, handled: true, verseId: Number(verseId), postId, action: String(action) };

    if (isRemoval) {
      const skf = await fModel.skipTargetFeaturesForPost({ verseId, postId, error: `moderation_${action}` });
      out.skippedFeatures = skf.ok ? skf.skipped : 0;
      if (!skf.ok && skf.code !== FEATURE_STORE_ABSENT) out.featureError = skf.code;

      const skj = await fModel.skipFeatureJobsForPost({ verseId, postId });
      out.skippedJobs = skj.ok ? skj.skipped : 0;
    } else {
      // Restore: skipped rows become stale so the next post update re-embeds them.
      const st = await fModel.markTargetFeaturesStaleForPost({ verseId, postId });
      out.staledFeatures = st.ok ? st.staled : 0;
    }

    // Best-effort safety_state on the aggregate stats (needs recipe_key).
    let recipeKey = null;
    if (typeof deps.resolveRecipeKey === "function") {
      try { recipeKey = await deps.resolveRecipeKey(Number(verseId)); } catch { recipeKey = null; }
    }
    if (recipeKey) {
      const safety = await sModel.setTargetSignalStatsSafetyState({
        verseId, recipeKey, targetType: "post", targetId: postId,
        safetyState: isRemoval ? "removed" : null,
      });
      out.safetyUpdated = safety.ok ? safety.updated : 0;
    } else {
      out.safetyUpdated = 0;
      out.safetyReason = "recipe_unresolved";
    }

    return out;
  } catch (err) {
    // Fail-safe: cleanup must never break a moderation action.
    logger.warn({ err, subjectId, action, context: "discoveryLoopModerationCleanup" }, "self-verse moderation cleanup failed (non-blocking)");
    return { ok: false, handled: false, reason: "cleanup_error" };
  }
}

/**
 * Lazy recipe resolver (verse manifest) usable as deps.resolveRecipeKey. Kept
 * out of the module top-level to avoid an import cycle with verseModel.
 */
export async function resolveVerseRecipeKeyLazy(verseId) {
  try {
    const verseModel = await import("../verseModel.js");
    const payload = await verseModel.fetchVersePayload(Number(verseId));
    const manifest = payload && typeof payload === "object" ? payload.manifest : null;
    return manifest?.recipe?.key ? String(manifest.recipe.key) : null;
  } catch {
    return null;
  }
}
