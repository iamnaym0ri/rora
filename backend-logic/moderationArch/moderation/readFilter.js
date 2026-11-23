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
import { holdStageOf } from "./publicationGate.js";
import { filterLifecycleContent } from "../../roraArch/models/lifecycleVisibility.js";
import { ownerAdmissionView } from "../../shared/mediaAdmission.js";
import {
  VISIBILITY_STATES,
  DECISION_STATES,
  SUBJECT_TYPES,
  MODERATION_PACKET_FIELDS,
  isTierAtLeast,
  ownerSafeReasonCode,
  PRIVILEGE_TIERS,
} from "../shared/contracts.js";

// Private read context; never serialized into a response or written to the DB.
const CURRENT_ADMISSION = Symbol("current admission");
const MESSAGE_ADMISSIONS = new Set(["main_dm_message", "verse_dm_message", "verse_chat_message"]);

async function reconcileOwnerAdmissions(modMap, subjectType, viewerUserId, viewerTier) {
  if (!MESSAGE_ADMISSIONS.has(subjectType)) return;
  const privileged = viewerTier && isTierAtLeast(viewerTier, PRIVILEGE_TIERS.MOD);
  const states = new Map([...modMap].filter(([, state]) => state.metadata?.admission
    && (privileged || Number(state.owner_user_id) === Number(viewerUserId))));
  if (!states.size) return;
  const rows = await repository.getMatchingMediaAdmissions(subjectType, states);
  for (const [id, state] of states) modMap.set(id, { ...state, [CURRENT_ADMISSION]: rows.get(id) || null });
}

// An anonymous viewer (the public share page `/s/...`, crawlers) has filed no reports, so content_reports is never
// asked for one: its reporter_user_id is bigint, and a null id there answers 22P02, not "none" (logged on every
// `GET /s/verse-post/:n` since 2.2.19t). The answer only drives `reportable`; it never gates visibility.
function reporterIdOf(viewerUserId) {
  const id = Number(viewerUserId);
  return viewerUserId != null && Number.isSafeInteger(id) && id > 0 ? id : null;
}

async function viewerReportedIds(viewerUserId, subjectType, subjectIds) {
  if (reporterIdOf(viewerUserId) === null) return new Set();
  return repository.getUserReportedSubjectIds(viewerUserId, subjectType, subjectIds);
}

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
 * @param {boolean} opts.failOnUnavailable - Propagate suppression-store failure for authoritative aggregates
 * @returns {Object[]} Filtered and annotated items
 */
export async function filterContentList(items, {
  subjectType,
  viewerUserId,
  viewerTier = null,
  getIdFromItem = (item) => String(item.id),
  failOnUnavailable = false,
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
    if (!failOnUnavailable && error?.code === "moderation_state_unavailable") return [];
    throw error;
  }
  await reconcileOwnerAdmissions(modMap, subjectType, viewerUserId, viewerTier);

  // Batch check which items this viewer has already reported
  const reportedIds = await viewerReportedIds(viewerUserId, subjectType, subjectIds);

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
  const modMap = new Map([[sid, await repository.getSubjectState(subjectType, sid)]]);
  if (modMap.get(sid)) await reconcileOwnerAdmissions(modMap, subjectType, viewerUserId, viewerTier);
  const modState = modMap.get(sid);
  const alreadyReported = reporterIdOf(viewerUserId) !== null
    && await repository.hasUserReported(viewerUserId, subjectType, sid);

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
  const reportedIds = await viewerReportedIds(viewerUserId, SUBJECT_TYPES.POST, subjectIds);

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
        // MAIN-B5 C5-6.7: the owner never sees a child-safety code.
        removalReasonCode: !modState?.reason_codes?.length ? null
          : isPrivileged ? modState.reason_codes[0]
            : isOwner ? ownerSafeReasonCode(modState.reason_codes[0]) : null,
        ...((isOwner || isPrivileged) ? (describeAdmission(modState, { privileged: Boolean(isPrivileged) }) || {}) : {}),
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
      return addModerationFields(item, modState, { reportedByViewer, subjectType, viewerVisibility: "full_audit", ownerOrPrivileged: true });
    }
    if (isOwner) {
      // Owner sees redacted version with "Removed" notice
      return addModerationFields(
        redactContent(item),
        modState,
        { reportedByViewer, subjectType, viewerVisibility: "removed_notice", ownerOrPrivileged: true }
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
      return addModerationFields(item, modState, { reportedByViewer, subjectType, viewerVisibility: "full_audit", ownerOrPrivileged: true });
    }
    if (isOwner) {
      return addModerationFields(item, modState, { reportedByViewer, subjectType, viewerVisibility: "under_review_notice", ownerOrPrivileged: true });
    }
    return null; // not returned to normal viewers
  }

  if (visibility === VISIBILITY_STATES.SOFT_HIDDEN) {
    if (isPrivileged) {
      return addModerationFields(item, modState, { reportedByViewer, subjectType, viewerVisibility: "full_audit", ownerOrPrivileged: true });
    }
    if (isOwner) {
      return addModerationFields(item, modState, { reportedByViewer, subjectType, viewerVisibility: "own_content", ownerOrPrivileged: true });
    }
    return null; // omitted from feeds for normal viewers
  }

  // Visible content — add moderation annotation fields. Its owner also learns
  // that an admitted submission was released.
  return addModerationFields(item, modState, {
    reportedByViewer, subjectType, viewerVisibility: "full", ownerOrPrivileged: Boolean(isOwner || isPrivileged),
    privileged: Boolean(isPrivileged),
  });
}

/**
 * Add moderation annotation fields to an item.
 */
function addModerationFields(item, modState, { reportedByViewer, subjectType, viewerVisibility, ownerOrPrivileged = false, privileged = false }) {
  const visibility = modState?.visibility_state || VISIBILITY_STATES.VISIBLE;
  const sid = String(item.id || item.subject_id || "");
  // "full_audit" is only ever given to privileged viewers.
  const privilegedViewer = privileged || viewerVisibility === "full_audit";
  const admissionFields = ownerOrPrivileged ? describeAdmission(modState, { privileged: privilegedViewer }) : null;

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
        viewerVisibility === "full_audit" ? modState?.reason_codes?.[0] || null
          : viewerVisibility === "removed_notice" ? ownerSafeReasonCode(modState?.reason_codes?.[0] || null)
            : null,
      // Owner/privileged only, additive (contract §4.3). `viewerVisibility`
      // above is unchanged so C5 clients keep working.
      ...(admissionFields || {}),
    },
  };
}

/**
 * The owner-facing admission state of a held (or decided) submission:
 *   admission = { state: checking | awaiting_review | refused | released, since, reasonCode? }
 *   review    = { stage: automated | human }
 *
 * "Checking" is the automated stage (a scan that has not answered yet);
 * "awaiting review" is a person's queue. A post gate hold distinguishes them
 * by whether the worker could release it on its own (`holdStageOf`); a message
 * admission identifies its current ledger row in `metadata.admission` (§3.3).
 * Its initial state marker can lag retry exhaustion, so message reads reconcile
 * against that exact admission before exposing an owner status.
 * Returns null for content that was never admitted under a hold.
 */
export function describeAdmission(modState, { privileged = true } = {}) {
  const view = describeAdmissionView(modState);
  // MAIN-B5 C5-6.7: an owner's view never names a child-safety code.
  if (privileged || !view?.admission?.reasonCode || ownerSafeReasonCode(view.admission.reasonCode)) return view;
  const { reasonCode: _withheld, ...admission } = view.admission;
  return { ...view, admission };
}

function describeAdmissionView(modState) {
  if (!modState) return null;
  const metadata = modState.metadata && typeof modState.metadata === "object" ? modState.metadata : {};
  const admission = metadata.admission && typeof metadata.admission === "object" ? metadata.admission : null;
  const gate = metadata.publicationGate && typeof metadata.publicationGate === "object" ? metadata.publicationGate : null;
  if (!admission && !gate) return null;
  const visibility = modState.visibility_state || VISIBILITY_STATES.VISIBLE;
  const decision = modState.decision_state || DECISION_STATES.CLEAN;
  const codes = Array.isArray(modState.reason_codes) ? modState.reason_codes : [];
  // The database's hold marker records `heldAt`; a gate block records `heldAt` too.
  const since = admission?.since || admission?.heldAt || admission?.admittedAt || gate?.heldAt
    || modState.updated_at || modState.created_at || null;

  let state;
  if (visibility === VISIBILITY_STATES.REMOVED) state = "refused";
  else if (visibility === VISIBILITY_STATES.VISIBLE && decision !== DECISION_STATES.PENDING_REVIEW) state = "released";
  else if (visibility === VISIBILITY_STATES.QUARANTINED) state = "awaiting_review";
  else if (modState.actioned_by) state = "awaiting_review";
  else if (admission?.state === "awaiting_review" || admission?.state === "checking" || admission?.state === "failed") state = admission.state;
  else if (gate) state = holdStageOf(gate) === "automated" ? "checking" : "awaiting_review";
  else state = "awaiting_review";

  const reasonCode = state === "released" || state === "failed" ? null
    : admission?.reasonCode || codes[0] || (Array.isArray(gate?.reasonCodes) ? gate.reasonCodes[0] : null) || null;
  const stage = modState.actioned_by ? "human" : state === "checking" || state === "failed" ? "automated"
    : state === "refused" && !modState.actioned_by ? "automated"
      : state === "released" && !metadata.humanClearedAt && !modState.actioned_by ? "automated"
        : "human";
  const view = {
    admission: { state, since, ...(reasonCode ? { reasonCode } : {}) },
    review: { stage },
  };
  if (!Object.hasOwn(modState, CURRENT_ADMISSION)) return view;
  const current = ownerAdmissionView(modState[CURRENT_ADMISSION]);
  // Moderation remains the authority for visibility and human decisions. A
  // read straddling a release may omit status, never announce release early.
  if (modState.actioned_by || metadata.humanClearedAt || visibility === VISIBILITY_STATES.QUARANTINED) {
    return current?.admission.state === state
      ? { admission: { ...current.admission, ...(reasonCode ? { reasonCode } : {}) }, review: { stage: "human" } }
      : view;
  }
  if (!current) return null;
  const decided = (value) => value === "released" || value === "refused" || value === "failed";
  if (decided(state) || decided(current.admission.state)) {
    return current.admission.state === state ? current : null;
  }
  return current;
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
