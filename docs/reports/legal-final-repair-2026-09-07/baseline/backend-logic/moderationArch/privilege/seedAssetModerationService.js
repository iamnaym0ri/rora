import { logger } from "../../shared/logger.js";
import { getSeedAssetById, updateSeedAsset } from "../../verseArch/seedAssetModel.js";
import { ensureSeedAssetPromotionState } from "../../verseArch/seedAssetPromotionService.js";
import * as repository from "../moderation/repository.js";
import { DECISION_STATES, SUBJECT_TYPES, VISIBILITY_STATES } from "../shared/contracts.js";

function buildSeedAssetPatch(actionKey, asset) {
  const approved = actionKey === "clear" || actionKey === "restore";
  const moderationStatus = approved
    ? "approved"
    : actionKey === "quarantine"
      ? "review"
      : "blocked";
  const feedEligible = approved && asset?.status === "processed";

  return {
    moderation_status: moderationStatus,
    feed_eligible: feedEligible,
    published_at: feedEligible ? (asset?.published_at || new Date().toISOString()) : asset?.published_at || null,
  };
}

function buildRollbackModUpdates(prevModState, { includeReasons = false, includeActionedBy = false } = {}) {
  const updates = {
    visibility_state: prevModState.visibility_state,
    decision_state: prevModState.decision_state,
  };

  if (includeReasons) updates.reason_codes = prevModState.reason_codes || [];
  if (includeActionedBy) updates.actioned_by = prevModState.actioned_by || null;
  return updates;
}

function buildActionModUpdates(actionKey, prevModState, actorId, reasonCodes = []) {
  if (actionKey === "clear") {
    return {
      visibility_state: VISIBILITY_STATES.VISIBLE,
      decision_state: DECISION_STATES.CLEAN,
    };
  }

  if (actionKey === "quarantine") {
    return {
      visibility_state: VISIBILITY_STATES.QUARANTINED,
      decision_state: DECISION_STATES.PENDING_REVIEW,
      reason_codes: reasonCodes.length ? reasonCodes : prevModState.reason_codes,
      actioned_by: actorId,
    };
  }

  if (actionKey === "remove") {
    return {
      visibility_state: VISIBILITY_STATES.REMOVED,
      decision_state: DECISION_STATES.ACTIONED,
      reason_codes: reasonCodes.length ? reasonCodes : prevModState.reason_codes,
      actioned_by: actorId,
    };
  }

  throw Object.assign(new Error(`Unsupported seed asset action: ${actionKey}`), { status: 400 });
}

async function rollbackSubjectState(subjectId, prevModState, options) {
  try {
    await repository.updateSubjectState(SUBJECT_TYPES.SEED_ASSET, subjectId, buildRollbackModUpdates(prevModState, options));
  } catch (rollbackErr) {
    logger.error(
      { err: rollbackErr, context: "seedAssetModeration.rollbackSubjectState", subjectId },
      "Failed to roll back seed asset moderation subject state"
    );
  }
}

async function rollbackSeedAssetRecord(subjectId, prevAsset) {
  if (!prevAsset) return;
  try {
    await updateSeedAsset(subjectId, {
      moderation_status: prevAsset.moderation_status,
      feed_eligible: Boolean(prevAsset.feed_eligible),
      published_at: prevAsset.published_at || null,
      promoted_post_id: prevAsset.promoted_post_id || null,
    });
  } catch (rollbackErr) {
    logger.error(
      { err: rollbackErr, context: "seedAssetModeration.rollbackSeedAssetRecord", subjectId },
      "Failed to roll back seed asset record"
    );
  }
}

async function syncPromotedPostForSeedAsset({ asset, modState }) {
  return ensureSeedAssetPromotionState({
    assetRow: asset,
    visibilityState: modState?.visibility_state || null,
    decisionState: modState?.decision_state || null,
  });
}

export function isSeedAssetSubjectType(subjectType) {
  return String(subjectType || "") === SUBJECT_TYPES.SEED_ASSET;
}

export function buildSeedAssetAuditState({ modState, asset, note = null } = {}) {
  return {
    visibility: modState?.visibility_state || null,
    decision: modState?.decision_state || null,
    moderation_status: asset?.moderation_status || null,
    feed_eligible: Boolean(asset?.feed_eligible),
    asset_status: asset?.status || null,
    published_at: asset?.published_at || null,
    promoted_post_id: asset?.promoted_post_id || null,
    note: note || null,
  };
}

export async function applySeedAssetModerationAction({
  actionKey,
  subjectId,
  actorId,
  reasonCodes = [],
}) {
  const [prevModState, prevAsset] = await Promise.all([
    repository.getSubjectState(SUBJECT_TYPES.SEED_ASSET, subjectId),
    getSeedAssetById(subjectId),
  ]);

  if (!prevModState || !prevAsset) {
    throw Object.assign(new Error("Seed asset not found"), { status: 404 });
  }

  const updatedModState = await repository.updateSubjectState(
    SUBJECT_TYPES.SEED_ASSET,
    subjectId,
    buildActionModUpdates(actionKey, prevModState, actorId, reasonCodes),
  );

  try {
    let updatedAsset = await updateSeedAsset(subjectId, buildSeedAssetPatch(actionKey, prevAsset));
    const promotionResult = await syncPromotedPostForSeedAsset({
      asset: updatedAsset,
      modState: updatedModState,
    });
    updatedAsset = promotionResult?.asset || updatedAsset;
    return { prevModState, prevAsset, updatedModState, updatedAsset };
  } catch (err) {
    await rollbackSubjectState(subjectId, prevModState, {
      includeReasons: true,
      includeActionedBy: true,
    });
    await rollbackSeedAssetRecord(subjectId, prevAsset);
    throw err;
  }
}

export async function restoreSeedAssetModerationAction({ subjectId, actor }) {
  const [prevModState, prevAsset] = await Promise.all([
    repository.getSubjectState(SUBJECT_TYPES.SEED_ASSET, subjectId),
    getSeedAssetById(subjectId),
  ]);

  if (!prevModState || !prevAsset) {
    throw Object.assign(new Error("Seed asset not found"), { status: 404 });
  }

  const { updated: updatedModState, restoredOwnDecision } = await repository.restoreSubject(
    SUBJECT_TYPES.SEED_ASSET,
    subjectId,
    {
      actorAccountId: actor.id,
      actorTier: actor.tier,
    },
  );

  try {
    let updatedAsset = await updateSeedAsset(subjectId, buildSeedAssetPatch("restore", prevAsset));
    const promotionResult = await syncPromotedPostForSeedAsset({
      asset: updatedAsset,
      modState: updatedModState,
    });
    updatedAsset = promotionResult?.asset || updatedAsset;
    return { prevModState, prevAsset, updatedModState, updatedAsset, restoredOwnDecision };
  } catch (err) {
    await rollbackSubjectState(subjectId, prevModState, {
      includeReasons: true,
      includeActionedBy: true,
    });
    await rollbackSeedAssetRecord(subjectId, prevAsset);
    throw err;
  }
}
