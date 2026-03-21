/**
 * Moderation Hooks — Integration Layer
 *
 * Provides write-time and read-time hooks that existing services call.
 * This file is the bridge between the moderation engine and the rest
 * of the codebase. Both Main and Verse services import from here.
 *
 * Write-time: called after content is persisted, evaluates and applies decision.
 * Read-time: called before returning content to the client, filters by visibility.
 */

import * as decisionService from "./moderation/decisionService.js";
import * as readFilter from "./moderation/readFilter.js";
import * as normalizer from "./moderation/subjectNormalizer.js";
import { logger } from "../shared/logger.js";
import {
  VISIBILITY_STATES,
  DECISION_STATES,
  SUBJECT_TYPES,
} from "./shared/contracts.js";

// ─── Write-Time Hooks ───────────────────────────────────────────────

/**
 * Moderate a Main post after persistence.
 * Returns the decision. If removed/quarantined, caller should adjust response.
 *
 * @param {Object} row - The persisted rora_posts row
 * @returns {Promise<{ blocked: boolean, decision: Object }>}
 */
export async function moderateMainPost(row) {
  try {
    const subject = normalizer.normalizeMainPost(row);
    const decision = await decisionService.moderateAtWriteTime(subject);
    return {
      blocked: decision.visibility !== VISIBILITY_STATES.VISIBLE,
      decision,
    };
  } catch (err) {
    logger.error({ err, context: "moderationHooks.moderateMainPost" }, "Moderation hook failed");
    return { blocked: false, decision: null };
  }
}

/**
 * Moderate a Verse post after persistence.
 */
export async function moderateVersePost(row) {
  try {
    const subject = normalizer.normalizeVersePost(row);
    const decision = await decisionService.moderateAtWriteTime(subject);
    return {
      blocked: decision.visibility !== VISIBILITY_STATES.VISIBLE,
      decision,
    };
  } catch (err) {
    logger.error({ err, context: "moderationHooks.moderateVersePost" }, "Moderation hook failed");
    return { blocked: false, decision: null };
  }
}

/**
 * Moderate a comment after persistence.
 */
export async function moderateComment(row, originArch = "main") {
  try {
    const subject = normalizer.normalizeComment(row, originArch);
    const decision = await decisionService.moderateAtWriteTime(subject);
    return {
      blocked: decision.visibility !== VISIBILITY_STATES.VISIBLE,
      decision,
    };
  } catch (err) {
    logger.error({ err, context: "moderationHooks.moderateComment" }, "Moderation hook failed");
    return { blocked: false, decision: null };
  }
}

/**
 * Moderate a Main DM message after persistence.
 */
export async function moderateMainDm(row) {
  try {
    const subject = normalizer.normalizeMainDm(row);
    const decision = await decisionService.moderateAtWriteTime(subject);
    return {
      blocked: decision.visibility !== VISIBILITY_STATES.VISIBLE,
      decision,
    };
  } catch (err) {
    logger.error({ err, context: "moderationHooks.moderateMainDm" }, "Moderation hook failed");
    return { blocked: false, decision: null };
  }
}

/**
 * Moderate a Verse DM message after persistence.
 */
export async function moderateVerseDm(row, verseType) {
  try {
    const subject = normalizer.normalizeVerseDm(row, verseType);
    const decision = await decisionService.moderateAtWriteTime(subject);
    return {
      blocked: decision.visibility !== VISIBILITY_STATES.VISIBLE,
      decision,
    };
  } catch (err) {
    logger.error({ err, context: "moderationHooks.moderateVerseDm" }, "Moderation hook failed");
    return { blocked: false, decision: null };
  }
}

/**
 * Moderate a Verse chat message after persistence.
 */
export async function moderateVerseChatMessage(row, verseType) {
  try {
    const subject = normalizer.normalizeVerseChatMessage(row, verseType);
    const decision = await decisionService.moderateAtWriteTime(subject);
    return {
      blocked: decision.visibility !== VISIBILITY_STATES.VISIBLE,
      decision,
    };
  } catch (err) {
    logger.error({ err, context: "moderationHooks.moderateVerseChatMessage" }, "Moderation hook failed");
    return { blocked: false, decision: null };
  }
}

/**
 * Moderate shared model writes (sharedModels.js).
 * Called after createVersePost, createInteraction, etc.
 */
export async function moderateSharedContent(contentKind, row, opts = {}) {
  try {
    const subject = normalizer.normalize(contentKind, row, opts);
    const decision = await decisionService.moderateAtWriteTime(subject);
    return {
      blocked: decision.visibility !== VISIBILITY_STATES.VISIBLE,
      decision,
    };
  } catch (err) {
    logger.error({ err, context: "moderationHooks.moderateSharedContent" }, "Moderation hook failed");
    return { blocked: false, decision: null };
  }
}

/**
 * Moderate a user profile update (Main).
 */
export async function moderateUserProfile({ userId, textPayload, mediaPayload, metadataSnapshot }) {
  try {
    const subject = normalizer.normalizeUserProfile(userId, {
      ...metadataSnapshot,
      _textPayload: textPayload,
      _mediaPayload: mediaPayload,
    });
    const decision = await decisionService.moderateAtWriteTime(subject);
    return {
      blocked: decision.visibility !== VISIBILITY_STATES.VISIBLE,
      decision,
    };
  } catch (err) {
    logger.error({ err, context: "moderationHooks.moderateUserProfile" }, "Moderation hook failed");
    return { blocked: false, decision: null };
  }
}

/**
 * Moderate a verse subaccount profile update.
 */
export async function moderateVerseProfile({ userId, subaccountId, verseType, textPayload, mediaPayload, metadataSnapshot }) {
  try {
    const subject = normalizer.normalizeVerseProfile({
      user_id: userId,
      id: subaccountId,
      versetype: verseType,
      profiledata: metadataSnapshot,
      _textPayload: textPayload,
      _mediaPayload: mediaPayload,
    });
    const decision = await decisionService.moderateAtWriteTime(subject);
    return {
      blocked: decision.visibility !== VISIBILITY_STATES.VISIBLE,
      decision,
    };
  } catch (err) {
    logger.error({ err, context: "moderationHooks.moderateVerseProfile" }, "Moderation hook failed");
    return { blocked: false, decision: null };
  }
}

// ─── Read-Time Hooks ────────────────────────────────────────────────

/**
 * Filter a list of posts for a regular user.
 */
export async function filterPosts(posts, viewerUserId) {
  return readFilter.filterContentList(posts, {
    subjectType: SUBJECT_TYPES.POST,
    viewerUserId,
  });
}

/**
 * Filter a single post for a regular user.
 */
export async function filterSinglePost(post, viewerUserId) {
  return readFilter.filterSingleItem(post, {
    subjectType: SUBJECT_TYPES.POST,
    viewerUserId,
  });
}

/**
 * Filter a list of comments for a regular user.
 */
export async function filterComments(comments, viewerUserId) {
  return readFilter.filterContentList(comments, {
    subjectType: SUBJECT_TYPES.COMMENT,
    viewerUserId,
  });
}

/**
 * Filter messages for a regular user.
 */
export async function filterMainMessages(messages, viewerUserId) {
  return readFilter.filterContentList(messages, {
    subjectType: SUBJECT_TYPES.MAIN_DM_MESSAGE,
    viewerUserId,
  });
}

/**
 * Filter verse DM messages.
 */
export async function filterVerseDmMessages(messages, viewerUserId) {
  return readFilter.filterContentList(messages, {
    subjectType: SUBJECT_TYPES.VERSE_DM_MESSAGE,
    viewerUserId,
  });
}

/**
 * Filter verse chat messages.
 */
export async function filterVerseChatMessages(messages, viewerUserId) {
  return readFilter.filterContentList(messages, {
    subjectType: SUBJECT_TYPES.VERSE_CHAT_MESSAGE,
    viewerUserId,
  });
}

/**
 * Annotate content packets for the joined-verse feed.
 */
export async function annotatePacketsForFeed(packets, viewerUserId) {
  return readFilter.annotateContentPackets(packets, { viewerUserId });
}
