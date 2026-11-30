// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: shared core (canonical boundary-aware example)
// Policy: Cleanly branches on `is_predefined` to gate moderation behavior between predefined and self-verse paths. This is the reference pattern for shared-core boundary awareness — see lines around 91–104.
// Future-phase repair: none anticipated; later phases adding boundary-aware shared code should follow this pattern.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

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
import { queueForMediaReview } from "./moderation/asyncMediaReview.js";
import * as readFilter from "./moderation/readFilter.js";
import * as normalizer from "./moderation/subjectNormalizer.js";
import { logger } from "../shared/logger.js";
import { supabase } from "../shared/db.js";
import { isVerseModerationAssistEnabled } from "../verseArch/verseGovernance.js";
import { verseTextPolicy, TEXT_POLICIES } from "./textSafety/textPolicy.js";
import { identityTextLevel, isNameField, identityBlocklistKeeps } from "./textSafety/identityText.js";
import {
  VISIBILITY_STATES,
  DECISION_STATES,
  SUBJECT_TYPES,
  ORIGIN_ARCH,
} from "./shared/contracts.js";

const VERSE_MODERATION_CACHE_TTL_MS = 30_000;
const verseInternalModerationCache = new Map();

function normalizeVerseId(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function buildWriteModerationResult(decision, extra = {}) {
  return {
    blocked: decision.visibility !== VISIBILITY_STATES.VISIBLE,
    decision,
    ...extra,
  };
}

/** A DM's text is not matched and a DM is not rate-flagged (owner decision, 25 Nov 2026). */
const DM_OPTIONS = Object.freeze({ privateText: true, skipRateChecks: true });

/** `{ privateText: true }` for content of an invite-only Verse (textSafety/textPolicy.js), else {}. */
async function verseTextOptions({ verseId = null, verseType = null } = {}) {
  return (await verseTextPolicy({ verseId, verseType })) === TEXT_POLICIES.NONE ? { privateText: true } : {};
}

async function runWriteModeration(subject, options = {}) {
  let decision;
  try {
    decision = await decisionService.moderateAtWriteTime(subject, options);
  } finally {
    // Queued even when the text decision throws: a text-classifier outage
    // must not also leave the media unreviewed.
    queueForMediaReview(subject).catch(() => {});
  }

  // Text is decided synchronously; media cannot be. An image needs a network
  // round trip to a vision service, and blocking a member's send on that would
  // make every post with a picture feel broken.
  //
  // So media is queued here and reviewed after the fact — the message goes out,
  // and a violation is removed once the scan returns rather than never. Before
  // this call existed, `queueForMediaReview` was implemented but invoked by
  // nothing, so the async half of moderation was inert.
  //
  // Deliberately not awaited (queued in the `finally` above): a queue outage
  // must not fail the send.

  return buildWriteModerationResult(decision);
}

async function loadVerseInternalModerationState(verseId) {
  const normalizedVerseId = normalizeVerseId(verseId);
  if (normalizedVerseId == null) return null;

  const cached = verseInternalModerationCache.get(normalizedVerseId);
  const now = Date.now();
  if (cached && now - cached.loadedAt < VERSE_MODERATION_CACHE_TTL_MS) {
    return cached.value;
  }

  const { data, error } = await supabase
    .from("verses")
    .select("verse_id, is_predefined, governance")
    .eq("verse_id", normalizedVerseId)
    .maybeSingle();

  if (error) throw error;

  verseInternalModerationCache.set(normalizedVerseId, {
    loadedAt: now,
    value: data || null,
  });

  return data || null;
}

async function getVerseInternalModerationGate({ verseId = null } = {}) {
  const normalizedVerseId = normalizeVerseId(verseId);
  if (normalizedVerseId == null) {
    return {
      shouldModerate: true,
      reason: "legacy_or_predefined",
      verseId: null,
    };
  }

  const verse = await loadVerseInternalModerationState(normalizedVerseId);
  if (!verse) {
    return {
      shouldModerate: true,
      reason: "verse_missing",
      verseId: normalizedVerseId,
    };
  }

  if (verse.is_predefined === true) {
    return {
      shouldModerate: true,
      reason: "predefined",
      verseId: normalizedVerseId,
    };
  }

  const assistEnabled = isVerseModerationAssistEnabled(verse.governance);
  return {
    shouldModerate: assistEnabled,
    reason: assistEnabled ? "owner_enabled" : "owner_disabled",
    verseId: normalizedVerseId,
  };
}

export function invalidateVerseInternalModerationCache(verseId = null) {
  const normalizedVerseId = normalizeVerseId(verseId);
  if (normalizedVerseId == null) {
    verseInternalModerationCache.clear();
    return;
  }
  verseInternalModerationCache.delete(normalizedVerseId);
}

export async function moderateVerseInternalContent(contentKind, row, opts = {}) {
  try {
    const subject = normalizer.normalize(contentKind, row, opts);
    const gate = await getVerseInternalModerationGate({
      verseId: opts.verseId ?? row?.verse_id ?? row?.verseId ?? null,
    });
    const textOptions = await verseTextOptions({
      verseId: opts.verseId ?? row?.verse_id ?? row?.verseId ?? null,
      verseType: opts.verseType ?? row?.verse_type ?? null,
    });

    if (!gate.shouldModerate) {
      const floorResult = await runWriteModeration(subject, {
        platformFloorOnly: true,
        skipCleanBaseline: true,
        ...textOptions,
      });
      return {
        ...floorResult,
        skipped: true,
        platformFloorOnly: true,
        gate,
      };
    }

    return await runWriteModeration(subject, textOptions);
  } catch (err) {
    logger.error({ err, context: "moderationHooks.moderateVerseInternalContent", contentKind }, "Moderation hook failed");
    return { blocked: false, decision: null };
  }
}

// Write-Time Hooks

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
    return await runWriteModeration(subject);
  } catch (err) {
    logger.error({ err, context: "moderationHooks.moderateMainPost" }, "Moderation hook failed");
    return { blocked: false, decision: null };
  }
}

/**
 * Moderate a Verse post after persistence.
 */
export async function moderateVersePost(row, opts = {}) {
  return moderateVerseInternalContent("verse_post", row, {
    ...opts,
    verseType: opts.verseType || row?.verse_type || null,
  });
}

/**
 * Moderate a comment after persistence.
 */
export async function moderateComment(row, originArch = "main") {
  try {
    const subject = normalizer.normalizeComment(row, originArch);
    return await runWriteModeration(subject);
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
    return await runWriteModeration(subject, DM_OPTIONS);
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
    // `dm_messages` has no user column. Look Into passes the stored row as-is,
    // so the owner is resolved from the sender persona rather than left NaN,
    // which made the subject state unattributable to its owner.
    if (subject.user_id == null && subject.verse_subaccount_id != null) {
      const { data, error } = await supabase
        .from("verse_sub_accounts").select("user_id").eq("id", subject.verse_subaccount_id).maybeSingle();
      if (error) throw error;
      const owner = Number(data?.user_id);
      if (Number.isSafeInteger(owner) && owner > 0) subject.user_id = owner;
    }
    return await runWriteModeration(subject, DM_OPTIONS);
  } catch (err) {
    logger.error({ err, context: "moderationHooks.moderateVerseDm" }, "Moderation hook failed");
    return { blocked: false, decision: null };
  }
}

/**
 * Moderate a Verse chat message after persistence.
 */
export async function moderateVerseChatMessage(row, verseTypeOrOpts = null, maybeOpts = {}) {
  const opts = typeof verseTypeOrOpts === "object" && verseTypeOrOpts !== null
    ? verseTypeOrOpts
    : maybeOpts;
  const verseType = typeof verseTypeOrOpts === "string"
    ? verseTypeOrOpts
    : opts.verseType || null;

  return moderateVerseInternalContent("verse_chat", row, {
    ...opts,
    verseType,
  });
}

/**
 * Moderate shared model writes (sharedModels.js).
 * Called after createVersePost, createInteraction, etc.
 */
export async function moderateSharedContent(contentKind, row, opts = {}) {
  try {
    const isVerseInternalContent =
      contentKind === "verse_post"
      || (contentKind === "comment" && String(opts.originArch || "").trim().toLowerCase() === "verse");

    if (isVerseInternalContent) {
      return await moderateVerseInternalContent(contentKind, row, opts);
    }

    const subject = normalizer.normalize(contentKind, row, opts);
    return await runWriteModeration(subject);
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
    return await runWriteModeration(subject);
  } catch (err) {
    logger.error({ err, context: "moderationHooks.moderateUserProfile" }, "Moderation hook failed");
    return { blocked: false, decision: null };
  }
}

/**
 * Moderate a verse subaccount profile update.
 */
export async function moderateVerseProfile({ userId, subaccountId, verseType, verseId = null, textPayload, mediaPayload, metadataSnapshot }) {
  try {
    const subject = normalizer.normalizeVerseProfile({
      user_id: userId,
      id: subaccountId,
      versetype: verseType,
      profiledata: metadataSnapshot,
      _textPayload: textPayload,
      _mediaPayload: mediaPayload,
    });
    return await runWriteModeration(subject, await verseTextOptions({ verseId, verseType }));
  } catch (err) {
    logger.error({ err, context: "moderationHooks.moderateVerseProfile" }, "Moderation hook failed");
    return { blocked: false, decision: null };
  }
}

/**
 * Moderate verse identity/config text before persisting verse updates.
 * Uses the existing write-time moderation engine and verse-profile subject type
 * so decisions and audit state follow the same moderation path as other writes.
 */
export async function moderateVerseIdentityField({
  field,
  value,
  ownerUserId,
  verseType,
  verseId = null,
  traceKey = null,
  metadataSnapshot = {},
}) {
  try {
    const text = String(value || "").trim();
    if (!text) {
      return { blocked: false, decision: { decision: DECISION_STATES.CLEAN, visibility: VISIBILITY_STATES.VISIBLE } };
    }
    // Owner decision, 25 Nov 2026: an invite-only Verse's own text (its notes,
    // its identity fields) is not screened. A Verse not yet created, or one that
    // cannot be read, keeps the check (textPolicy.js).
    if (verseId != null && (await verseTextPolicy({ verseId })) === TEXT_POLICIES.NONE) {
      return { blocked: false, decision: { decision: DECISION_STATES.CLEAN, visibility: VISIBILITY_STATES.VISIBLE }, privateText: true };
    }
    // #2840 (owner, 25 Nov): public identity text gets the public levels: the
    // extreme list and level 2 always; level 3 (density) except for a name.
    // Refused in place, nothing held. Fails closed (the catch below).
    const level = identityTextLevel(text, { name: isNameField(field) });
    if (level) {
      logger.info({ context: "moderationHooks.moderateVerseIdentityField", field: String(field || "").slice(0, 60),
        rule: level.rule, refusal: level.refusal, versions: level.versions }, "Identity text refused before saving");
      return { blocked: true, refusal: level.refusal, message: level.message,
        decision: { decision: DECISION_STATES.ACTIONED, visibility: VISIBILITY_STATES.REMOVED, reasonCodes: [] } };
    }

    const stableKey =
      String(verseId || "").trim()
      || String(traceKey || "").trim()
      || String(ownerUserId || "").trim()
      || "unknown";

    const subject = {
      subject_type: SUBJECT_TYPES.VERSE_PROFILE,
      subject_id: `verse_identity:${stableKey}:${String(field || "field").trim().toLowerCase()}`,
      origin_architecture: ORIGIN_ARCH.VERSE,
      verse_type: verseType || null,
      user_id: Number(ownerUserId) || null,
      verse_subaccount_id: null,
      content_kind: "profile",
      text_payload: text,
      media_payload: null,
      metadata_snapshot: {
        field: String(field || "").trim().toLowerCase(),
        verse_id: verseId ?? null,
        trace_key: traceKey || null,
        ...metadataSnapshot,
      },
      created_at: new Date().toISOString(),
    };

    // The policy's identity blocklist, only for the entries the levels above
    // don't cover (#2840: doxxing and scam phrasings today).
    const result = await runWriteModeration(subject, { blocklistFilter: identityBlocklistKeeps });
    return {
      ...result,
      blocked:
        result.decision?.visibility !== VISIBILITY_STATES.VISIBLE
        || result.decision?.decision !== DECISION_STATES.CLEAN,
    };
  } catch (err) {
    // PS-SAFE-API-011 (owner, 29 Oct): the identity hook fails CLOSED. Its
    // callers refuse before saving, so an engine error refuses the save rather
    // than letting unscreened identity text through; `unavailable` lets them
    // say "try again" instead of "did not pass".
    logger.error({ err, context: "moderationHooks.moderateVerseIdentityField" }, "Moderation hook failed; identity text refused (fail closed)");
    return { blocked: true, unavailable: true, decision: null };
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
