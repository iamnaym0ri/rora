import {filterContactContent} from '../../roraArch/services/contactBoundary.js';
/**
 * Moderation Read Filter
 *
 * Filters and annotates content at read time based on moderation state.
 * Called by every content retrieval path in both Main and Verse.
 *
 * Visibility rules:
 *   removed       → stripped body (normal), "Removed" notice (owner), full+audit (mod/admin/root)
 *   quarantined   → not returned (normal), "Under review" notice (owner), full+audit (mod/admin/root)
 *   soft_hidden   → omitted from feeds (normal), may see own (owner), full+audit (mod/admin/root)
 *   pending_review → not returned (normal), "Under review" notice (owner), full+audit (mod/admin/root)
 */

import * as repository from "./repository.js";
import { filterLifecycleContent } from "../../roraArch/models/lifecycleVisibility.js";
import {
  VISIBILITY_STATES,
  DECISION_STATES,
  SUBJECT_TYPES,
  MODERATION_PACKET_FIELDS,
  isTierAtLeast,
  PRIVILEGE_TIERS,
} from "../shared/contracts.js";

/**
 * Filter a list of content items by moderation state.
 * Returns only items the viewer is allowed to see, with moderation annotations.
 *
 * @param {Object[]} items - Array of content items (must have `id` field)
 * @param {Object} opts
 * @param {string} opts.subjectType - Subject type for lookup
 * @param {number} opts.viewerUserId - Current viewer's user ID
 * @param {string|null} opts.viewerTier - Privilege tier if viewing from admin portal (null for regular users)
 * @param {Function} opts.getIdFromItem - Function to extract subject_id from item (default: item.id)
 * @returns {Object[]} Filtered and annotated items
 */
export async function filterContentList(items, {
  subjectType,
  viewerUserId,
  viewerTier = null,
  getIdFromItem = (item) => String(item.id),
} = {}) {
  if (!items || items.length === 0) return [];
  if (!viewerTier || !isTierAtLeast(viewerTier, PRIVILEGE_TIERS.MOD)) items = await filterContactContent(items, viewerUserId, subjectType, getIdFromItem);
  items = await filterLifecycleContent(items, subjectType, getIdFromItem);
  if (!items.length) return [];

  const subjectIds = items.map(getIdFromItem);
  let modMap;
  try {
    modMap = await repository.getSubjectModerationMap(subjectType, subjectIds);
  } catch (error) {
    if (error?.code === "moderation_state_unavailable") return [];
    throw error;
  }

  // Batch check which items this viewer has already reported
  const reportedIds = await repository.getUserReportedSubjectIds(
    viewerUserId,
    subjectType,
    subjectIds
  );

  const filtered = [];

  for (const item of items) {
    const sid = getIdFromItem(item);
    const modState = modMap.get(sid);
    const annotated = annotateItem(item, modState, {
      viewerUserId,
      viewerTier,
      reportedByViewer: reportedIds.has(sid),
      subjectType,
    });

    if (annotated !== null) {
      filtered.push(annotated);
    }
  }

  return filtered;
}

/**
 * Filter a single content item.
 * Returns the item (possibly redacted) or null if the viewer cannot see it.
 */
export async function filterSingleItem(item, {
  subjectType,
  viewerUserId,
  viewerTier = null,
  getIdFromItem = (it) => String(it.id),
} = {}) {
  if (!item || !(await filterLifecycleContent([item], subjectType, getIdFromItem)).length) return null;
  if ((!viewerTier || !isTierAtLeast(viewerTier, PRIVILEGE_TIERS.MOD)) && !(await filterContactContent([item], viewerUserId, subjectType, getIdFromItem)).length) return null;
  const sid = getIdFromItem(item);
  const modState = await repository.getSubjectState(subjectType, sid);
  const alreadyReported = await repository.hasUserReported(viewerUserId, subjectType, sid);

  return annotateItem(item, modState, {
    viewerUserId,
    viewerTier,
    reportedByViewer: alreadyReported,
    subjectType,
  });
}

/**
 * Annotate content packets (from contentDeliveryService) with moderation fields.
 * Used for the joined-verse feed.
 */
export async function annotateContentPackets(packets, {
  viewerUserId,
  viewerTier = null,
} = {}) {
  if (!packets || packets.length === 0) return [];
  if (!viewerTier || !isTierAtLeast(viewerTier, PRIVILEGE_TIERS.MOD)) packets = await filterContactContent(packets, viewerUserId, SUBJECT_TYPES.POST, p => p.content?.contentId);
  packets = await filterLifecycleContent(packets, SUBJECT_TYPES.POST, (p) => p.content?.contentId);
  if (!packets.length) return [];

  const subjectIds = packets.map((p) => String(p.content?.contentId));
  let modMap;
  try {
    modMap = await repository.getSubjectModerationMap(SUBJECT_TYPES.POST, subjectIds);
  } catch (error) {
    if (error?.code === "moderation_state_unavailable") return [];
    throw error;
  }
  const reportedIds = await repository.getUserReportedSubjectIds(
    viewerUserId,
    SUBJECT_TYPES.POST,
    subjectIds
  );

  const result = [];

  for (const packet of packets) {
    const sid = String(packet.content?.contentId);
    const modState = modMap.get(sid);
    const visibility = modState?.visibility_state || VISIBILITY_STATES.VISIBLE;
    const ownerUserId = modState?.owner_user_id || packet.meta?.authorUserId;
    const isOwner = Number(ownerUserId) === Number(viewerUserId);
    const isPrivileged = viewerTier && isTierAtLeast(viewerTier, PRIVILEGE_TIERS.MOD);

    // Apply visibility rules
    if (visibility === VISIBILITY_STATES.REMOVED) {
      if (!isOwner && !isPrivileged) continue; // strip from feed
    }
    if (visibility === VISIBILITY_STATES.QUARANTINED || modState?.decision_state === DECISION_STATES.PENDING_REVIEW) {
      if (!isOwner && !isPrivileged) continue;
    }
    if (visibility === VISIBILITY_STATES.SOFT_HIDDEN) {
      if (!isOwner && !isPrivileged) continue;
    }

    // Annotate packet with moderation fields
    const annotatedPacket = {
      ...packet,
      moderation: {
        moderationState: visibility,
        reportable: !reportedIds.has(sid),
        reportTarget: {
          subject_type: SUBJECT_TYPES.POST,
          subject_id: sid,
          origin_architecture: packet.verse?.verseKey ? "verse" : "main",
          verse_type: packet.verse?.verseKey || null,
        },
        viewerVisibility: resolveViewerVisibility(visibility, isOwner, isPrivileged),
        removalReasonCode: (isOwner || isPrivileged) && modState?.reason_codes?.length
          ? modState.reason_codes[0]
          : null,
      },
    };

    result.push(annotatedPacket);
  }

  return result;
}

// ─── Internal Helpers ───────────────────────────────────────────────

/**
 * Annotate a single item based on its moderation state and viewer context.
 * Returns the annotated item or null if the viewer cannot see it.
 */
function annotateItem(item, modState, { viewerUserId, viewerTier, reportedByViewer, subjectType }) {
  const visibility = modState?.visibility_state || VISIBILITY_STATES.VISIBLE;
  const ownerUserId = modState?.owner_user_id || item.user_id || item.sender_id;
  const isOwner = Number(ownerUserId) === Number(viewerUserId);
  const isPrivileged = viewerTier && isTierAtLeast(viewerTier, PRIVILEGE_TIERS.MOD);

  // ── Visibility gating ──

  if (visibility === VISIBILITY_STATES.REMOVED) {
    if (isPrivileged) {
      // Mods/admins/root see full content + audit markers
      return addModerationFields(item, modState, { reportedByViewer, subjectType, viewerVisibility: "full_audit" });
    }
    if (isOwner) {
      // Owner sees redacted version with "Removed" notice
      return addModerationFields(
        redactContent(item),
        modState,
        { reportedByViewer, subjectType, viewerVisibility: "removed_notice" }
      );
    }
    // Normal viewers: stripped body only
    return addModerationFields(
      stripContent(item),
      modState,
      { reportedByViewer, subjectType, viewerVisibility: "stripped" }
    );
  }

  if (visibility === VISIBILITY_STATES.QUARANTINED || modState?.decision_state === DECISION_STATES.PENDING_REVIEW) {
    if (isPrivileged) {
      return addModerationFields(item, modState, { reportedByViewer, subjectType, viewerVisibility: "full_audit" });
    }
    if (isOwner) {
      return addModerationFields(item, modState, { reportedByViewer, subjectType, viewerVisibility: "under_review_notice" });
    }
    return null; // not returned to normal viewers
  }

  if (visibility === VISIBILITY_STATES.SOFT_HIDDEN) {
    if (isPrivileged) {
      return addModerationFields(item, modState, { reportedByViewer, subjectType, viewerVisibility: "full_audit" });
    }
    if (isOwner) {
      return addModerationFields(item, modState, { reportedByViewer, subjectType, viewerVisibility: "own_content" });
    }
    return null; // omitted from feeds for normal viewers
  }

  // Visible content — add moderation annotation fields
  return addModerationFields(item, modState, { reportedByViewer, subjectType, viewerVisibility: "full" });
}

/**
 * Add moderation annotation fields to an item.
 */
function addModerationFields(item, modState, { reportedByViewer, subjectType, viewerVisibility }) {
  const visibility = modState?.visibility_state || VISIBILITY_STATES.VISIBLE;
  const sid = String(item.id || item.subject_id || "");

  return {
    ...item,
    _moderation: {
      moderationState: visibility,
      reportable: !reportedByViewer,
      reportTarget: {
        subject_type: subjectType,
        subject_id: sid,
        origin_architecture: modState?.origin_architecture || "main",
        verse_type: modState?.verse_type || null,
      },
      viewerVisibility,
      removalReasonCode:
        viewerVisibility === "full_audit" || viewerVisibility === "removed_notice"
          ? modState?.reason_codes?.[0] || null
          : null,
    },
  };
}

/**
 * Redact content for owner of removed content.
 * Keeps structural fields but replaces content with notice.
 */
function redactContent(item) {
  const redacted = { ...item };
  if (redacted.text_content !== undefined) redacted.text_content = "[This content has been removed]";
  if (redacted.body !== undefined) redacted.body = "[This message has been removed]";
  if (redacted.content !== undefined) redacted.content = "[This content has been removed]";
  if (redacted.caption !== undefined) redacted.caption = "[This content has been removed]";
  if (redacted.text !== undefined) redacted.text = "[This content has been removed]";
  if (redacted.media) redacted.media = [];
  return redacted;
}

/**
 * Strip content entirely for normal viewers of removed content.
 * Returns minimal shell with "removed" indicator.
 */
function stripContent(item) {
  return {
    id: item.id,
    _removed: true,
    text_content: null,
    body: null,
    content: null,
    media: [],
  };
}

/**
 * Resolve viewer visibility label.
 */
function resolveViewerVisibility(visibility, isOwner, isPrivileged) {
  if (isPrivileged) return "full_audit";
  if (visibility === VISIBILITY_STATES.VISIBLE) return "full";
  if (isOwner) return visibility === VISIBILITY_STATES.REMOVED ? "removed_notice" : "under_review_notice";
  return "restricted";
}
