import { filterPostReferences } from "./mainPostAccess.js";
import { projectVerseNotifications } from "./inboxVerseAccess.js";
import * as inboxModel from "../models/inboxModel.js";
import * as socialModel from "../models/socialModel.js";
import * as identityModel from "../models/identityModel.js";
import * as settingsModel from "../models/settingsModel.js";
import * as blockModel from "../models/blockModel.js";
import * as joinRequestModel from "../models/verseJoinRequestModel.js";
import { isVerseNotificationEnabled } from "../contracts/verseNotificationPreference.js";
import { logger } from "../../shared/logger.js";
import { randomUUID } from "node:crypto";
import { settingForEvent, actionsForEvent, isKnownEventType } from "../contracts/inboxEventVocabulary.js";
import { supabase } from "../../shared/db.js";
import { extractMentionUsernames } from "../contracts/mainContentContract.js";
import {
  recordOwnerAuditEvent,
  OWNER_AUDIT_ACTIONS,
} from "../../verseArch/controlPlane/ownerAuditService.js";
import { projectMediaDeep } from "../../mediaArch/mediaProjection.js";
import { inviteTokenHash, revealInviteTokenForRecipient, sealInviteTokenForRecipient } from "../contracts/inviteToken.js";
import { listInboxV2, unreadInboxV2, actInboxV2 } from "./inboxConversationService.js";
import { presentableInboxEvent } from "../contracts/inboxV2.js";
import { friendRequestAvailable, FRIEND_REQUEST_UNAVAILABLE_MESSAGE } from "./inboxFriendRequestAvailability.js";
import { refuseIfContained } from "../../verseSupportArch/verseContainmentGate.js";
import { ACCESS_CLASS, blockStatesFor } from "../../verseSupportArch/verseAccessRegistry.js";
import { isFirstGenerationVerse } from "../../verseArch/shared/firstGenerationAdmission.js";
import { noteFirstJoin } from "../../verseArch/health/healthSignalRecorder.js";
import { selfVerseJoinerProfile } from "../contracts/selfVerseJoinerProfile.js";

// ─── Moderation gating for content-related events ────────────
// Suppresses inbox events for content that has been moderated.
async function isContentModerated(postId) {
  if (!postId) return false;
  try {
    const { getSubjectState } = await import("../../moderationArch/moderation/repository.js");
    const state = await getSubjectState("post", String(postId));
    return state && state.visibility_state !== "visible";
  } catch {
    return false; // fail-open: deliver notification if moderation check fails
  }
}

// ─── Notification gating ─────────────────────────────────────
// Check if a user has a specific notification category enabled.
// Returns true (deliver) or false (suppress).
async function isNotificationEnabled(userId, category) {
  if (!category) return true; // ungated event (platform / moderation notices)
  try {
    const row = await settingsModel.getSettingsRow(userId);
    const notifications = row?.settings?.notifications;
    if (!notifications || typeof notifications !== "object") return true; // default on
    return notifications[category] !== false;
  } catch (err) {
    // fail-closed: suppress rather than notify someone who may have opted out.
    // Logged at warn because the failure mode is a silently empty inbox.
    logger.warn(
      { err, userId, category },
      "Inbox notification preference lookup failed; suppressing event"
    );
    return false;
  }
}

/**
 * The single gate every emitter runs before writing a row.
 *
 * Each emitter used to inline its own three checks and they had drifted:
 * `emitPostLiked` skipped the block check entirely, `emitCommentCreated` read
 * the "mentions" preference for a comment, and the setting key was looked up
 * in a hand-maintained EVENT_TO_SETTING map that had no entry for any
 * self-Verse event (so every new event would have been ungated by accident).
 * The category now comes from the shared vocabulary.
 *
 * @returns {Promise<{ allowed: boolean, reason: string|null }>}
 */
async function gateEvent({ eventType, recipientId, actorId = null, verseId = null }) {
  if (!recipientId) return { allowed: false, reason: "no_recipient" };
  if (actorId != null && Number(actorId) === Number(recipientId)) {
    return { allowed: false, reason: "self_actor" };
  }

  const category = settingForEvent(eventType);
  if (!(await isNotificationEnabled(recipientId, category))) {
    logger.info(
      { userId: recipientId, category, eventType },
      "Inbox event suppressed by notification settings"
    );
    return { allowed: false, reason: "setting_off" };
  }

  // Second gate: this Verse specifically. The account-level category above is
  // global, which is a blunt tool when one member holds dozens of Verses.
  // Fails OPEN by design — see verseNotificationPreference.js.
  if (verseId != null) {
    const versePreference = await isVerseNotificationEnabled({
      userId: recipientId,
      verseId,
      category,
    });
    if (!versePreference.allowed) {
      logger.info(
        { userId: recipientId, verseId, category, eventType, reason: versePreference.reason },
        "Inbox event suppressed by per-Verse notification settings"
      );
      return { allowed: false, reason: versePreference.reason };
    }
  }

  if (actorId != null) {
    try {
      if (await blockModel.isBlocked(actorId, recipientId)) {
        return { allowed: false, reason: "blocked" };
      }
    } catch (err) {
      logger.warn(
        { err, actorId, recipientId, eventType },
        "Inbox block check unavailable; suppressing event"
      );
      return { allowed: false, reason: "block_check_unavailable" };
    }
  }

  return { allowed: true, reason: null };
}

// ─── Shared shaping helpers ──────────────────────────────────

/**
 * Absolute URL for an invite token.
 *
 * `process.env.FRONTEND_URL` alone is what the Verse invite route used to
 * read, which emitted a RELATIVE `/join/<token>` in any environment that only
 * sets PUBLIC_SITE_URL. Falling back to the request's own origin keeps the
 * link pasteable wherever it is generated.
 */
function buildInviteUrl(req, token) {
  const origin = String(
    process.env.FRONTEND_URL
    || process.env.PUBLIC_SITE_URL
    || (req?.headers?.origin || "")
    || (req?.headers?.host ? `https://${req.headers.host}` : "")
  ).trim().replace(/\/+$/, "");
  const path = `/join/${encodeURIComponent(token)}`;
  return origin ? `${origin}${path}` : path;
}

function truncate(text, max = 80) {
  const value = String(text || "").trim();
  if (!value) return null;
  return value.length > max ? `${value.slice(0, max - 3)}...` : value;
}

function handleOf(username) {
  const value = String(username || "").trim();
  return value ? `@${value}` : "Someone";
}

function verseLabel({ verseName, verseSlug }) {
  return String(verseName || verseSlug || "a Verse").trim();
}

/**
 * Nav + focus payload for anything that happened to a Verse published on a
 * profile (a "Verse post"). The frontend resolves this to the owner's profile
 * Verse library and scrolls the matching card into view.
 *
 * `ownerUserId` is required: without it the deep link has no profile to open
 * and the inbox row silently falls through to /main/feed.
 */
/**
 * MAIN-B5 C5-2.09: the actor a recipient may see. When the actor is a Verse's
 * owner and the Verse is anonymous to that recipient, the event carries the
 * anonymous author and NO actor id (the comment row keeps the real author for
 * moderation; the idempotency key still dedupes). Otherwise the real actor.
 */
function anonymousOrReal(anonymousAuthor, real) {
  if (anonymousAuthor) {
    const name = anonymousAuthor.username || anonymousAuthor.displayName || "username";
    return { anonymous: true, id: null, username: name, displayName: anonymousAuthor.displayName || name,
      pfp: anonymousAuthor.profilePicture || null, handle: name };
  }
  return { anonymous: false, id: real.id, username: real.username, displayName: real.displayName || real.username,
    pfp: real.pfp, handle: handleOf(real.username) };
}

/**
 * MAIN-B5 C5-2.09: with no owner (Rora's own Verses, or a recipient the Verse
 * is anonymous to) the target is the Verse's card comments, `verse_card`, and
 * carries no profile.
 */
function versePostTargets({ verseId, verseSlug, verseName, ownerUserId, commentId = null, parentCommentId = null }) {
  const view = commentId ? "comments" : undefined;
  const onCard = ownerUserId == null;
  return {
    targetType: "verse_post",
    targetId: verseId != null ? String(verseId) : null,
    navTarget: {
      route: onCard ? "verse_card" : "profile_verse",
      verseId: verseId != null ? Number(verseId) : null,
      verseSlug: verseSlug || null,
      verseName: verseName || null,
      userId: ownerUserId != null ? Number(ownerUserId) : null,
      commentId: commentId != null ? String(commentId) : null,
      view,
    },
    focusTarget: {
      surface: onCard ? "verse_card" : "profile_verse",
      entityType: "verse_post",
      entityId: verseId != null ? String(verseId) : null,
      profileUserId: ownerUserId != null ? Number(ownerUserId) : null,
      focusCommentId: commentId != null ? String(commentId) : undefined,
      focusParentCommentId: parentCommentId != null ? String(parentCommentId) : undefined,
      action: commentId ? "scroll_to_comment" : "highlight",
      view,
    },
  };
}

/** Nav payload for the Verse's public preview page (owner-facing membership events). */
function versePreviewTargets({ verseId, verseSlug, verseName }) {
  return {
    targetType: "verse",
    targetId: verseId != null ? String(verseId) : null,
    navTarget: {
      route: "verse_preview",
      verseId: verseId != null ? Number(verseId) : null,
      slug: verseSlug || null,
      verseSlug: verseSlug || null,
      verseName: verseName || null,
    },
    focusTarget: {
      surface: "preview",
      entityType: "verse",
      entityId: verseId != null ? String(verseId) : null,
      slug: verseSlug || null,
    },
  };
}

/** Nav payload that enters the Verse runtime (member-facing membership events). */
function verseEntryTargets({ verseId, verseSlug, verseName, templateKey = null, defaultSurface = null }) {
  return {
    targetType: "verse",
    targetId: verseId != null ? String(verseId) : null,
    navTarget: {
      route: "verse_enter",
      verseId: verseId != null ? Number(verseId) : null,
      slug: verseSlug || null,
      verseSlug: verseSlug || null,
      verseName: verseName || null,
      templateKey,
      defaultSurface,
    },
    focusTarget: {
      surface: "verse",
      entityType: "verse",
      entityId: verseId != null ? String(verseId) : null,
      slug: verseSlug || null,
      defaultSurface,
    },
  };
}

// ─── Event Emitters (called from other services) ────────────

export async function emitFriendRequestReceived({ senderId, senderUsername, senderPfp, senderDisplayName, receiverId }) {
  const gate = await gateEvent({
    eventType: "friend_request_received",
    recipientId: receiverId,
    actorId: senderId,
  });
  if (!gate.allowed) return null;

  return inboxModel.createInboxEvent({
    userId: receiverId,
    actorId: senderId,
    eventType: "friend_request_received",
    status: "actionable",
    message: `${handleOf(senderUsername)} sent you a friend request.`,
    targetType: "user",
    targetId: senderId,
    navTarget: { route: "profile", userId: senderId },
    actorUsername: senderUsername,
    actorPfp: senderPfp,
    actorDisplayName: senderDisplayName || senderUsername,
    actionPayload: { senderId, actions: actionsForEvent("friend_request_received") },
    idempotencyKey: `fr_recv_${senderId}_${receiverId}`,
    focusTarget: {
      surface: "profile",
      entityType: "user",
      entityId: senderId,
    },
  });
}

export async function emitFriendRequestAccepted({ accepterId, accepterUsername, accepterPfp, senderId }) {
  // The accepter's own actionable row is resolved either way — a suppressed
  // notification for the sender must not leave a stale "pending" card behind.
  const pending = await inboxModel.findPendingFriendRequest(accepterId, senderId);
  if (pending) {
    await inboxModel.resolveEvent(pending.id, accepterId, {
      resolvedMessage: `You accepted ${handleOf(pending.actor_username)}'s friend request.`,
    });
  }

  const gate = await gateEvent({
    eventType: "friend_request_accepted",
    recipientId: senderId,
    actorId: accepterId,
  });
  if (!gate.allowed) return null;

  return inboxModel.createInboxEvent({
    userId: senderId,
    actorId: accepterId,
    eventType: "friend_request_accepted",
    status: "unread",
    message: `${handleOf(accepterUsername)} accepted your friend request.`,
    targetType: "user",
    targetId: accepterId,
    navTarget: { route: "profile", userId: accepterId },
    actorUsername: accepterUsername,
    actorPfp: accepterPfp,
    actorDisplayName: accepterUsername,
    idempotencyKey: `fr_accept_${accepterId}_${senderId}`,
    focusTarget: {
      surface: "profile",
      entityType: "user",
      entityId: accepterId,
    },
  });
}

export async function emitFriendRequestRejected({ rejecterId, senderId }) {
  const pending = await inboxModel.findPendingFriendRequest(rejecterId, senderId);
  if (pending) {
    await inboxModel.resolveEvent(pending.id, rejecterId, {
      resolvedMessage: `You rejected ${handleOf(pending.actor_username)}'s friend request.`,
    });
  }
}

/**
 * Withdraw the receiver's actionable friend-request card.
 *
 * Cancelling an outgoing request cleared the legacy row and left the inbox
 * card untouched, so the receiver kept a live Accept/Reject button for a
 * request that no longer existed — and accepting it created a friendship the
 * sender had already walked away from.
 */
export async function emitFriendRequestCancelled({ senderId, receiverId }) {
  const pending = await inboxModel.findPendingFriendRequest(receiverId, senderId);
  if (!pending) return null;
  return inboxModel.dismissEvent(pending.id, receiverId);
}

// ─── Legacy Rora Main post/tweet surface (RETIRED) ───────────
// The Main composer is no longer mounted, so nothing reaches these any more.
// They are kept callable — the legacy `/content/*` routes still exist — but
// the vocabulary marks them `retired: true` and the contract test asserts no
// live call site emits them.

export async function emitPostLiked({ likerId, likerUsername, likerPfp, postId, postType, postAuthorId }) {
  if (await isContentModerated(postId)) return null;

  const eventType = postType === "tweet" ? "tweet_liked" : "post_liked";
  const gate = await gateEvent({ eventType, recipientId: postAuthorId, actorId: likerId });
  if (!gate.allowed) return null;

  const label = postType === "tweet" ? "tweet" : "post";

  return inboxModel.createInboxEvent({
    userId: postAuthorId,
    actorId: likerId,
    eventType,
    status: "unread",
    message: `${handleOf(likerUsername)} liked your ${label}.`,
    targetType: postType || "post",
    targetId: postId,
    navTarget: { route: "post", postId },
    actorUsername: likerUsername,
    actorPfp: likerPfp,
    actorDisplayName: likerUsername,
    idempotencyKey: `like_${likerId}_${postId}`,
    focusTarget: {
      surface: "feed",
      entityType: postType || "post",
      entityId: String(postId),
      action: "highlight",
    },
  });
}

export async function emitPostUnliked({ likerId, postId }) {
  const existing = await inboxModel.findByIdempotencyKey(`like_${likerId}_${postId}`);
  if (existing) {
    await inboxModel.dismissEvent(existing.id, existing.user_id);
  }
}

export async function emitCommentCreated({
  commenterId,
  commenterUsername,
  commenterPfp,
  postId,
  postType,
  postAuthorId,
  commentId,
  commentPreview,
  parentCommentId = null,
}) {
  if (await isContentModerated(postId)) return null;

  const isReply = postType === "tweet";
  const eventType = isReply ? "tweet_replied" : "post_commented";
  const gate = await gateEvent({ eventType, recipientId: postAuthorId, actorId: commenterId });
  if (!gate.allowed) return null;

  const label = isReply ? "replied to your tweet" : "commented on your post";
  const preview = truncate(commentPreview);
  const msg = preview
    ? `${handleOf(commenterUsername)} ${label}: "${preview}"`
    : `${handleOf(commenterUsername)} ${label}.`;

  return inboxModel.createInboxEvent({
    userId: postAuthorId,
    actorId: commenterId,
    eventType,
    status: "unread",
    message: msg,
    targetType: "comment",
    targetId: commentId,
    parentType: postType || "post",
    parentId: postId,
    navTarget: { route: "post", postId, commentId, view: "comments" },
    actorUsername: commenterUsername,
    actorPfp: commenterPfp,
    actorDisplayName: commenterUsername,
    idempotencyKey: `comment_${commenterId}_${postId}_${commentId}`,
    bodyPreview: preview,
    focusTarget: {
      surface: "feed",
      entityType: postType || "post",
      entityId: String(postId),
      focusCommentId: commentId ? String(commentId) : null,
      focusParentCommentId: parentCommentId ? String(parentCommentId) : null,
      action: "scroll_to_comment",
      view: "comments",
    },
  });
}

// ─── Sharing ─────────────────────────────────────────────────

export async function emitContentShared({
  sharerId,
  sharerUsername,
  sharerPfp,
  sharerDisplayName,
  recipientId,
  contentId,
  contentType,
  contentPreview,
  navTarget,
  focusTarget = null,
}) {
  const gate = await gateEvent({
    eventType: "content_shared",
    recipientId,
    actorId: sharerId,
  });
  if (!gate.allowed) return null;

  const label = (contentType || "post").replace(/_/g, " ");

  return inboxModel.createInboxEvent({
    userId: recipientId,
    actorId: sharerId,
    eventType: "content_shared",
    status: "unread",
    message: `${handleOf(sharerUsername)} shared a ${label} with you.`,
    targetType: contentType || "post",
    targetId: contentId != null ? String(contentId) : null,
    navTarget: navTarget || { route: "post", postId: contentId },
    actorUsername: sharerUsername,
    actorPfp: sharerPfp,
    actorDisplayName: sharerDisplayName || sharerUsername,
    idempotencyKey: `share_${sharerId}_${recipientId}_${contentId}`,
    bodyPreview: contentPreview || null,
    focusTarget: focusTarget || {
      surface: "feed",
      entityType: contentType || "post",
      entityId: String(contentId),
      action: "highlight",
    },
  });
}

/**
 * Someone shared one of your Verse posts, or shared a Verse post with you.
 * Rides the repaired `content_shared` type so the Share sheet has one event
 * regardless of what was shared, but carries the Verse deep link.
 */
export async function emitVersePostShared({
  sharerId,
  sharerUsername,
  sharerPfp,
  sharerDisplayName,
  recipientId,
  verseId,
  verseSlug,
  verseName,
  ownerUserId,
}) {
  const targets = versePostTargets({ verseId, verseSlug, verseName, ownerUserId });
  return emitContentShared({
    sharerId,
    sharerUsername,
    sharerPfp,
    sharerDisplayName,
    recipientId,
    contentId: verseId,
    contentType: "verse post",
    contentPreview: verseLabel({ verseName, verseSlug }),
    navTarget: targets.navTarget,
    focusTarget: targets.focusTarget,
  });
}

// ─── Mention Events ─────────────────────────────────────────

/**
 * A generic mention across Rora Main. Callers pass the surface-specific
 * context so one event type serves every place a person can write an @handle:
 * legacy Main posts and comments, and Verse post comments.
 *
 * Mentions are Main-only by design. Verse-runtime chat and Look Into carry
 * their own unread channels and deliberately do not write inbox rows.
 */
export async function emitMentioned({
  mentionerId,
  mentionerUsername,
  mentionerPfp,
  mentionedUserId,
  preview,
  // Legacy Main post context
  postId = null,
  postType = null,
  // Verse post context
  verseId = null,
  verseSlug = null,
  verseName = null,
  verseOwnerUserId = null,
  // MAIN-B5 C5-2.08/2.09: async (recipientId) → { canRead, ownerHidden,
  // anonymousActor } — this recipient's view of the Verse (see notifyVerseComment).
  verseRecipientView = null,
  commentId = null,
  parentCommentId = null,
  surfaceLabel = null,
}) {
  const gate = await gateEvent({
    eventType: "mention",
    recipientId: mentionedUserId,
    actorId: mentionerId,
  });
  if (!gate.allowed) return null;

  const isVersePost = verseId != null;
  const view = isVersePost && verseRecipientView ? await verseRecipientView(mentionedUserId) : null;
  // C5-2.08.3 (U10): no comment text, and no event, for someone who may not read this Verse's comments.
  if (isVersePost && verseRecipientView && !view?.canRead) return null;
  const ownerForRecipient = view?.ownerHidden ? null : verseOwnerUserId;
  // C5-2.09: a hidden owner mentioning someone shows as the anonymous author.
  const actor = anonymousOrReal(view?.anonymousActor, { id: mentionerId, username: mentionerUsername, pfp: mentionerPfp, displayName: mentionerUsername });
  const targets = isVersePost
    ? versePostTargets({
        verseId,
        verseSlug,
        verseName,
        ownerUserId: ownerForRecipient,
        commentId,
        parentCommentId,
      })
    : {
        targetType: postType || "post",
        targetId: postId,
        navTarget: { route: "post", postId, commentId },
        focusTarget: {
          surface: "feed",
          entityType: postType || "post",
          entityId: String(postId),
          focusCommentId: commentId != null ? String(commentId) : undefined,
          action: commentId ? "scroll_to_comment" : "highlight",
        },
      };

  const where = surfaceLabel
    || (isVersePost
      ? `a comment on ${verseLabel({ verseName, verseSlug })}`
      : `a ${postType === "tweet" ? "tweet" : "post"}`);
  const previewText = truncate(preview);
  const msg = previewText
    ? `${actor.handle} mentioned you in ${where}: "${previewText}"`
    : `${actor.handle} mentioned you in ${where}.`;

  // The key includes the comment id so two mentions of the same person on the
  // same Verse — one per comment — are two rows, not one deduped away.
  const scope = isVersePost ? `verse_${verseId}` : `post_${postId}`;
  const idempotencyKey = `mention_${mentionerId}_${mentionedUserId}_${scope}_${commentId ?? "root"}`;

  return inboxModel.createInboxEvent({
    userId: mentionedUserId,
    actorId: actor.id,
    eventType: "mention",
    status: "unread",
    message: msg,
    targetType: targets.targetType,
    targetId: targets.targetId,
    parentType: isVersePost && commentId ? "verse_post" : null,
    parentId: isVersePost && commentId ? String(verseId) : null,
    navTarget: actor.anonymous ? { ...targets.navTarget, anonymousActor: true } : targets.navTarget,
    actorUsername: actor.username,
    actorPfp: actor.pfp,
    actorDisplayName: actor.displayName,
    idempotencyKey,
    bodyPreview: previewText,
    focusTarget: targets.focusTarget,
  });
}

/**
 * Parse @handles out of a body and notify each resolved Main user.
 *
 * `skipUserIds` carries whoever already received a first-class event for the
 * same write (the Verse owner got `verse_post_commented`, the parent commenter
 * got `verse_post_reply`). Without it, mentioning the owner in a comment on
 * their own Verse posts two rows about one sentence.
 *
 * Returns the list of user ids actually notified, so callers can log fan-out.
 */
export async function emitMentionsFromText({
  text,
  mentionerId,
  mentionerUsername,
  mentionerPfp,
  skipUserIds = [],
  ...context
}) {
  const handles = extractMentionUsernames(text);
  if (handles.length === 0) return [];

  let resolved = [];
  try {
    resolved = await identityModel.resolveUsernames(handles);
  } catch (err) {
    logger.warn({ err, mentionerId, handles }, "Mention username resolution failed");
    return [];
  }

  const skip = new Set(
    [...skipUserIds, mentionerId].filter((id) => id != null).map((id) => String(id))
  );
  const notified = [];

  for (const mention of resolved || []) {
    const mentionedUserId = mention?.userId ?? mention?.user_id ?? mention?.id;
    if (mentionedUserId == null || skip.has(String(mentionedUserId))) continue;
    skip.add(String(mentionedUserId)); // guard against a duplicate resolve row

    try {
      const row = await emitMentioned({
        mentionerId,
        mentionerUsername,
        mentionerPfp,
        mentionedUserId,
        preview: text,
        ...context,
      });
      if (row) notified.push(mentionedUserId);
    } catch (err) {
      logger.error({ err, mentionerId, mentionedUserId }, "Mention inbox event failed");
    }
  }

  return notified;
}

// ─── Verse Post Events (a Verse published to a profile) ──────
// "Verse post" is a Verse the owner published to their own Main profile
// (`profile_verse_publications`). Engagement lives in `profile_verse_likes`
// and `profile_verse_comments`; before this pass neither wrote an inbox row,
// so 56 published Verse posts had produced exactly zero notifications.

export async function emitVersePostLiked({
  likerId,
  likerUsername,
  likerPfp,
  likerDisplayName,
  verseId,
  verseSlug,
  verseName,
  ownerUserId,
}) {
  const gate = await gateEvent({
    eventType: "verse_post_liked",
    recipientId: ownerUserId,
    actorId: likerId,
    verseId,
  });
  if (!gate.allowed) return null;

  const targets = versePostTargets({ verseId, verseSlug, verseName, ownerUserId });

  return inboxModel.createInboxEvent({
    userId: ownerUserId,
    actorId: likerId,
    eventType: "verse_post_liked",
    status: "unread",
    message: `${handleOf(likerUsername)} liked ${verseLabel({ verseName, verseSlug })}.`,
    ...targets,
    actorUsername: likerUsername,
    actorPfp: likerPfp,
    actorDisplayName: likerDisplayName || likerUsername,
    // Matches emitVersePostUnliked so an unlike retracts the same row.
    idempotencyKey: `verse_like_${likerId}_${verseId}`,
  });
}

export async function emitVersePostUnliked({ likerId, verseId }) {
  const existing = await inboxModel.findByIdempotencyKey(`verse_like_${likerId}_${verseId}`);
  if (existing) {
    await inboxModel.dismissEvent(existing.id, existing.user_id);
  }
}

/**
 * A comment on a Verse post.
 *
 * Two audiences, at most one event each:
 *   - the Verse owner gets `verse_post_commented`
 *   - on a reply, the parent comment's author gets `verse_post_reply`
 *
 * When the owner IS the parent author only the reply fires, so answering the
 * owner's own comment does not post two rows for one sentence.
 */
export async function emitVersePostCommented({
  commenterId,
  commenterUsername,
  commenterPfp,
  commenterDisplayName,
  verseId,
  verseSlug,
  verseName,
  ownerUserId,
  commentId,
  parentCommentId = null,
  parentCommentAuthorId = null,
  commentBody,
  // MAIN-B5 C5-2.08/2.09: async (recipientId) → { canRead, ownerHidden, anonymousActor }.
  recipientView = null,
}) {
  const preview = truncate(commentBody);
  const label = verseLabel({ verseName, verseSlug });
  const notified = [];

  const replyRecipientId = parentCommentId != null ? parentCommentAuthorId : null;

  if (replyRecipientId != null) {
    const gate = await gateEvent({
      eventType: "verse_post_reply",
      recipientId: replyRecipientId,
      actorId: commenterId,
      verseId,
    });
    const view = recipientView ? await recipientView(replyRecipientId) : null;
    // C5-2.08.3 (U10): a recipient who may no longer read these comments gets nothing.
    if (gate.allowed && (!recipientView || view?.canRead)) {
      const actor = anonymousOrReal(view?.anonymousActor, { id: commenterId, username: commenterUsername,
        pfp: commenterPfp, displayName: commenterDisplayName || commenterUsername });
      const targets = versePostTargets({
        verseId, verseSlug, verseName, commentId, parentCommentId,
        ownerUserId: view?.ownerHidden ? null : ownerUserId,
      });
      await inboxModel.createInboxEvent({
        userId: replyRecipientId,
        actorId: actor.id,
        eventType: "verse_post_reply",
        status: "unread",
        message: preview
          ? `${actor.handle} replied to your comment on ${label}: "${preview}"`
          : `${actor.handle} replied to your comment on ${label}.`,
        ...targets,
        ...(actor.anonymous ? { navTarget: { ...targets.navTarget, anonymousActor: true } } : {}),
        parentType: "verse_post",
        parentId: String(verseId),
        actorUsername: actor.username,
        actorPfp: actor.pfp,
        actorDisplayName: actor.displayName,
        idempotencyKey: `verse_reply_${commenterId}_${verseId}_${commentId}`,
        bodyPreview: preview,
      });
      notified.push(replyRecipientId);
    }
  }

  const ownerAlreadyNotified = notified.some((id) => Number(id) === Number(ownerUserId));
  // Rora's own Verses have no owner (C5-2.08.2).
  if (ownerUserId != null && !ownerAlreadyNotified) {
    const gate = await gateEvent({
      eventType: "verse_post_commented",
      recipientId: ownerUserId,
      actorId: commenterId,
      verseId,
    });
    if (gate.allowed) {
      await inboxModel.createInboxEvent({
        userId: ownerUserId,
        actorId: commenterId,
        eventType: "verse_post_commented",
        status: "unread",
        message: preview
          ? `${handleOf(commenterUsername)} commented on ${label}: "${preview}"`
          : `${handleOf(commenterUsername)} commented on ${label}.`,
        ...versePostTargets({
          verseId, verseSlug, verseName, ownerUserId, commentId, parentCommentId,
        }),
        parentType: "verse_post",
        parentId: String(verseId),
        actorUsername: commenterUsername,
        actorPfp: commenterPfp,
        actorDisplayName: commenterDisplayName || commenterUsername,
        idempotencyKey: `verse_comment_${commenterId}_${verseId}_${commentId}`,
        bodyPreview: preview,
      });
      notified.push(ownerUserId);
    }
  }

  return notified;
}

// ─── Verse Membership Events ────────────────────────────────

export async function emitVerseMemberJoined({
  memberId,
  memberUsername,
  memberPfp,
  memberDisplayName,
  verseId,
  verseSlug,
  verseName,
  ownerUserId,
  joinPath = "direct",
}) {
  const gate = await gateEvent({
    eventType: "verse_member_joined",
    recipientId: ownerUserId,
    actorId: memberId,
    verseId,
  });
  if (!gate.allowed) return null;

  return inboxModel.createInboxEvent({
    userId: ownerUserId,
    actorId: memberId,
    eventType: "verse_member_joined",
    status: "unread",
    message: `${handleOf(memberUsername)} joined ${verseLabel({ verseName, verseSlug })}.`,
    ...versePreviewTargets({ verseId, verseSlug, verseName }),
    parentType: "verse",
    parentId: String(verseId),
    actorUsername: memberUsername,
    actorPfp: memberPfp,
    actorDisplayName: memberDisplayName || memberUsername,
    actionPayload: { verseId, verseSlug, verseName, joinPath },
    // One row per (member, verse): rejoining after a leave does not spam.
    idempotencyKey: `verse_member_joined_${verseId}_${memberId}`,
  });
}

export async function emitVerseInviteAccepted({
  accepterId,
  accepterUsername,
  accepterPfp,
  accepterDisplayName,
  inviterId,
  verseId,
  verseSlug,
  verseName,
}) {
  const gate = await gateEvent({
    eventType: "verse_invite_accepted",
    recipientId: inviterId,
    actorId: accepterId,
    verseId,
  });
  if (!gate.allowed) return null;

  return inboxModel.createInboxEvent({
    userId: inviterId,
    actorId: accepterId,
    eventType: "verse_invite_accepted",
    status: "unread",
    message: `${handleOf(accepterUsername)} accepted your invite to ${verseLabel({ verseName, verseSlug })}.`,
    ...versePreviewTargets({ verseId, verseSlug, verseName }),
    actorUsername: accepterUsername,
    actorPfp: accepterPfp,
    actorDisplayName: accepterDisplayName || accepterUsername,
    idempotencyKey: `verse_invite_accepted_${verseId}_${accepterId}`,
  });
}

// ─── Verse Invite Events ────────────────────────────────────
// Verse System V2 — Phase C2: Inbox-native verse invites.
// Token-based invites remain the underlying mechanism; this emitter simply
// wraps a directed invite so a recipient can accept/decline from Inbox.
// The inbox action handler (handleInboxAction) routes accept/decline calls
// through the existing /verses/join/:token flow, it does NOT replace it.
//
// NOTE: until 2026-08-25 every insert here raised a 23514 — `verse_invite_received`
// was absent from BOTH event_type CHECK constraints — and the fire-and-forget
// caller swallowed it. No inbox invite had ever been delivered.

export async function emitVerseInviteReceived({
  inviterId,
  inviterUsername,
  inviterPfp,
  inviterDisplayName,
  recipientId,
  verseId,
  verseSlug,
  verseName,
  verseTemplateKey,
  inviteToken,
  inviteUrl,
  expiresAt,
  verseTagline = null,
}) {
  if (!recipientId || !verseId || !inviteToken) return null;

  const gate = await gateEvent({
    eventType: "verse_invite_received",
    recipientId,
    actorId: inviterId ?? null,
  });
  if (!gate.allowed) return null;

  const label = verseLabel({ verseName, verseSlug });
  const message = inviterUsername
    ? `${handleOf(inviterUsername)} invited you to join ${label}.`
    : `You were invited to join ${label}.`;

  // idempotencyKey scopes to (verse, recipient, token) so repeat emits for
  // the same token are deduped; a fresh invite creates a new event. The key
  // carries a prefix of the token's HASH, never of the token.
  const idempotencyKey = `verse_invite_${verseId}_${recipientId}_${inviteTokenHash(inviteToken).slice(0, 16)}`;

  // The recipient's copy of the link is SEALED for them (see
  // roraArch/contracts/inviteToken.js): a reader of inbox_events cannot join
  // on their behalf. `revealInviteForRecipient` restores `token`/`inviteUrl`
  // when the inbox is served to this account or their accept action runs.
  const sealedToken = sealInviteTokenForRecipient({ token: inviteToken, verseId, recipientId });

  return inboxModel.createInboxEvent({
    userId: recipientId,
    actorId: inviterId || null,
    eventType: "verse_invite_received",
    status: "actionable",
    message,
    targetType: "verse",
    targetId: verseId != null ? String(verseId) : null,
    navTarget: { route: "verse_invite", verseId },
    actorUsername: inviterUsername || null,
    actorPfp: inviterPfp || null,
    actorDisplayName: inviterDisplayName || inviterUsername || null,
    actionPayload: {
      tokenEnc: sealedToken,
      verseId,
      verseSlug,
      verseName,
      verseTemplateKey,
      verseTagline,
      expiresAt: expiresAt || null,
      inviterId: inviterId || null,
      actions: actionsForEvent("verse_invite_received"),
    },
    idempotencyKey,
    bodyPreview: verseTagline ? String(verseTagline).slice(0, 120) : null,
    focusTarget: {
      surface: "verse_invite",
      entityType: "verse",
      entityId: String(verseId),
    },
  });
}

/**
 * The invite token behind a `verse_invite_received` event, for its recipient.
 *
 * Returns null when the event is not an invite, carries no sealed token, or
 * the sealed value does not authenticate for (verse, recipient) — a moved or
 * damaged payload is a dead card, not a join.
 */
export function revealInviteToken(event, recipientId) {
  const payload = event?.action_payload || {};
  if (typeof payload.token === "string" && payload.token) return payload.token; // pre-sealing rows
  if (typeof payload.tokenEnc !== "string") return null;
  try {
    return revealInviteTokenForRecipient({ sealed: payload.tokenEnc, verseId: payload.verseId, recipientId });
  } catch {
    return null;
  }
}

/** Serve an invite event to its recipient with the link they can open. */
export function revealInviteForRecipient(event, recipientId, req) {
  if (event?.event_type !== "verse_invite_received") return event;
  const token = revealInviteToken(event, recipientId);
  if (!token) return event;
  const payload = { ...(event.action_payload || {}) };
  delete payload.tokenEnc;
  payload.token = token;
  payload.inviteUrl = buildInviteUrl(req, token);
  return {
    ...event,
    action_payload: payload,
    nav_target: { ...(event.nav_target || {}), token },
    focus_target: event.focus_target ? { ...event.focus_target, token } : event.focus_target,
  };
}

// ─── Verse Join Request Events ──────────────────────────────
// An invite-only Verse used to be a dead end: the visibility gate answered
// 403 VERSE_INVITE_ONLY and the preview CTA read "invite_required" with no
// button behind it. A join request is the ask, and it lands in the owner's
// Requests bucket as an actionable row.

export async function emitVerseJoinRequested({
  requesterId,
  requesterUsername,
  requesterPfp,
  requesterDisplayName,
  ownerUserId,
  verseId,
  verseSlug,
  verseName,
  requestId,
  requestMessage = null,
}) {
  const gate = await gateEvent({
    eventType: "verse_join_requested",
    recipientId: ownerUserId,
    actorId: requesterId,
    verseId,
  });
  if (!gate.allowed) return null;

  const note = truncate(requestMessage, 120);
  const label = verseLabel({ verseName, verseSlug });

  return inboxModel.createInboxEvent({
    userId: ownerUserId,
    actorId: requesterId,
    eventType: "verse_join_requested",
    status: "actionable",
    message: `${handleOf(requesterUsername)} asked to join ${label}.`,
    ...versePreviewTargets({ verseId, verseSlug, verseName }),
    parentType: "verse",
    parentId: String(verseId),
    actorUsername: requesterUsername,
    actorPfp: requesterPfp,
    actorDisplayName: requesterDisplayName || requesterUsername,
    actionPayload: {
      requestId,
      requesterId,
      verseId,
      verseSlug,
      verseName,
      requestMessage: note,
      actions: actionsForEvent("verse_join_requested"),
    },
    // Scoped to the request row, so a re-ask after a decline is a NEW card
    // rather than a silent dedupe against the decided one.
    idempotencyKey: `verse_join_req_${requestId}`,
    bodyPreview: note,
  });
}

/**
 * MAIN-B5 C5-3.04 (owner answer B1): the requester's "<Verse> invitation
 * request accepted". They are already a member when it is written; tapping it
 * opens the Verse preview, whose button now reads Enter.
 *
 * Actor-less, like every outcome of a request: it names the Verse, never the
 * person who pressed Accept, so an anonymous Verse (C5-2.09) stays anonymous.
 * There is no counterpart for a decline: a decline is silent (owner answer B2).
 */
export async function emitVerseJoinAccepted({
  accepterId,
  requesterId,
  verseId,
  verseSlug,
  verseName,
  requestId,
}) {
  const gate = await gateEvent({
    eventType: "verse_join_accepted",
    recipientId: requesterId,
    actorId: accepterId,
    verseId,
  });
  if (!gate.allowed) return null;

  const label = verseLabel({ verseName, verseSlug });
  return inboxModel.createInboxEvent({
    userId: requesterId,
    actorId: null,
    eventType: "verse_join_accepted",
    status: "unread",
    message: `${label} invitation request accepted`,
    ...versePreviewTargets({ verseId, verseSlug, verseName }),
    parentType: "verse",
    parentId: String(verseId),
    actorUsername: null,
    actorPfp: null,
    actorDisplayName: label,
    actionPayload: { requestId, verseId, verseSlug, verseName },
    idempotencyKey: `verse_join_accepted_${requestId}`,
  });
}

// ─── Moderation Notice ──────────────────────────────────────

/**
 * Emit a moderation notice to a user's inbox.
 * Called from the privilege router when moderators take action.
 *
 * Like `verse_invite_received`, this type was missing from both event_type
 * CHECK constraints, so every moderation notice ever emitted was rejected.
 */
/**
 * A notice from Rora itself.
 *
 * `platform_notice` is ungated in the vocabulary (`setting: null`), so it
 * reaches people who have muted everything else. That is the point — these are
 * things that HAPPEN TO an account rather than activity it can opt out of:
 * a Verse handed to you, a Verse about to be erased, an account scheduled for
 * deletion. Use it sparingly; anything a person could reasonably want to mute
 * belongs behind a category instead.
 */
/**
 * Tell a Verse's members that its lifecycle changed.
 *
 * The lifecycle service emitted NOTHING before this — archive, restore and
 * discard all flipped `verses.status` and told nobody, so a Verse could vanish
 * from under the people using it with no notice at all.
 *
 * Fans out to every active member except the actor. Best-effort per member: one
 * bad recipient must not stop the rest, and a notice failure must never fail
 * the lifecycle transition that caused it.
 *
 * @param {"verse_archived"|"verse_restored"|"verse_removed"} eventType
 */
export async function emitVerseLifecycleChanged({
  eventType,
  verseId,
  verseName,
  verseSlug,
  actorUserId,
}) {
  if (!verseId || !isKnownEventType(eventType)) return { delivered: 0 };

  const name = String(verseName || verseSlug || `Verse ${verseId}`).trim();
  const copy = {
    verse_archived: `${name} has been archived. It is paused, not deleted.`,
    verse_restored: `${name} is active again.`,
    verse_removed:  `${name} has been removed.`,
  }[eventType];

  const { data: members, error } = await supabase
    .from("verse_memberships")
    .select("user_id")
    .eq("verse_id", verseId)
    .neq("status", "inactive");

  if (error) {
    logger.warn({ err: error, verseId, eventType, context: "verseLifecycleNotice" },
      "Could not load members to notify");
    return { delivered: 0 };
  }

  const recipients = [...new Set((members || [])
    .map((row) => Number(row.user_id))
    .filter((id) => Number.isInteger(id) && id > 0 && id !== Number(actorUserId)))];

  let delivered = 0;
  for (const recipientId of recipients) {
    try {
      const gate = await gateEvent({ eventType, recipientId, actorId: actorUserId, verseId });
      if (!gate.allowed) continue;

      await inboxModel.createInboxEvent({
        userId: recipientId,
        actorId: actorUserId ? Number(actorUserId) : null,
        eventType,
        status: "unread",
        message: copy,
        targetType: "verse",
        targetId: String(verseId),
        // A removed Verse has nowhere to navigate TO. Sending someone to a
        // 404 is worse than giving them a card that only reads.
        navTarget: eventType === "verse_removed" ? null : { route: "verse", id: verseId },
        actorUsername: "Rora",
        actorPfp: null,
        actorDisplayName: "Rora",
        idempotencyKey: `${eventType}_${verseId}_${recipientId}`,
        bodyPreview: truncate(copy),
        focusTarget: null,
      });
      delivered += 1;
    } catch (err) {
      logger.warn({ err, verseId, recipientId, eventType, context: "verseLifecycleNotice" },
        "Verse lifecycle notice failed for one member; continuing");
    }
  }

  logger.info({ verseId, eventType, delivered, of: recipients.length, context: "verseLifecycleNotice" },
    "Verse lifecycle notice fan-out");
  return { delivered, recipients: recipients.length };
}

export async function emitPlatformNotice({
  recipientId,
  title,
  body,
  targetType = "platform",
  targetId = null,
  navTarget = null,
  idempotencyKey = null,
}) {
  if (!recipientId) return null;
  const message = [title, body].filter(Boolean).join(" — ") || "A notice from Rora.";

  return inboxModel.createInboxEvent({
    userId: recipientId,
    actorId: null,
    eventType: "platform_notice",
    status: "unread",
    message,
    targetType,
    targetId: targetId != null ? String(targetId) : null,
    navTarget,
    actorUsername: "Rora",
    actorPfp: null,
    actorDisplayName: "Rora",
    idempotencyKey: idempotencyKey || `platform_notice_${recipientId}_${Date.now()}`,
    bodyPreview: truncate(message),
    focusTarget: null,
  });
}

export async function emitModerationNotice({
  userId,
  subjectType,
  subjectId,
  notificationType,
  customMessage,
  idempotencyKey = null,
}) {
  const message =
    customMessage ||
    `A moderation action (${notificationType || "review"}) was taken on your ${subjectType || "content"}.`;

  return inboxModel.createInboxEvent({
    userId,
    actorId: null,
    eventType: "moderation_notice",
    status: "unread",
    message,
    targetType: subjectType || "content",
    targetId: subjectId || null,
    navTarget: subjectId ? { route: subjectType, id: subjectId } : null,
    actorUsername: "Rora Moderation",
    actorPfp: null,
    actorDisplayName: "Rora Moderation",
    // A caller-supplied key lets a repeat evaluation landing on the SAME
    // verdict dedupe. The Date.now() fallback never dedupes anything, which is
    // fine for a one-off manual action but would spam on an automated re-run.
    idempotencyKey: idempotencyKey || `mod_notice_${userId}_${subjectType}_${subjectId}_${Date.now()}`,
    bodyPreview: truncate(message),
    focusTarget: null,
  });
}

/**
 * A Rora Main group thread changed hands.
 *
 * Reached two ways, and the distinction matters to the recipient: a
 * deliberate `transferred` hand-off was chosen for them, while `inherited`
 * means the previous owner walked out and succession landed on them with no
 * warning. Only the second is genuinely surprising, so the message says
 * which happened rather than flattening both into "you are now the owner".
 */
export async function emitGroupOwnershipTransferred({
  userId,
  actorId = null,
  actorUsername = null,
  actorPfp = null,
  actorDisplayName = null,
  threadId,
  groupTitle,
  reason = "transferred",
}) {
  const label = String(groupTitle || "a group").trim() || "a group";
  const message = reason === "inherited"
    ? `${handleOf(actorUsername)} left ${label}. You are now its owner.`
    : `${handleOf(actorUsername)} made you the owner of ${label}.`;

  return inboxModel.createInboxEvent({
    userId,
    actorId,
    eventType: "group_ownership_transferred",
    status: "unread",
    message,
    targetType: "message_thread",
    targetId: threadId != null ? String(threadId) : null,
    navTarget: { route: "messages", threadId: threadId != null ? String(threadId) : null },
    actorUsername,
    actorPfp,
    actorDisplayName: actorDisplayName || actorUsername,
    // Keyed on the thread AND the new owner, so a group that changes hands
    // twice notifies twice, but one hand-off never double-files.
    idempotencyKey: `grp_owner_${threadId}_${userId}_${reason}_${Date.now()}`,
    bodyPreview: truncate(message),
    focusTarget: {
      surface: "messages",
      entityType: "message_thread",
      entityId: threadId != null ? String(threadId) : null,
    },
  });
}

// ─── Route Handlers ─────────────────────────────────────────

// v2 is additive: legacy event acknowledgement routes keep their semantics.
function inboxV2Handler(run) {
  return async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    try { return res.status(200).json(await run(req)); }
    catch (error) {
      if (error.status && error.code) return res.status(error.status).json({ code: error.code });
      logger.error({ err: error, userId: req.user?.id }, "Inbox v2 request failed");
      return res.status(500).json({ code: "inbox_temporarily_unavailable" });
    }
  };
}
export const getInboxV2 = inboxV2Handler(async req => {
  const result = await listInboxV2(req.user.id, req.query);
  return { ...result, events: projectMediaDeep(result.events.map(event =>
    event.itemKind === "event" ? revealInviteForRecipient(event, req.user.id, req) : event)) };
});
export const getUnreadCountV2 = inboxV2Handler(req => unreadInboxV2(req.user.id));
export const acknowledgeV2 = inboxV2Handler(req => actInboxV2(req.user.id, "ack", req.body));
export const markReadV2 = inboxV2Handler(req => actInboxV2(req.user.id, "read", req.body));
export const markAllReadV2 = inboxV2Handler(req => actInboxV2(req.user.id, "read-all", req.body));
export const dismissV2 = inboxV2Handler(req => actInboxV2(req.user.id, "dismiss", req.body));

// v1 reads at most this many 100-row pages per request (#428 R7).
const INBOX_V1_SCAN_PAGES = 5;

export async function getInbox(req, res) {
  try {
    const userId = req.user.id;
    const { limit = 50, cursor, filter, bucket } = req.query;

    const pageLimit = Math.max(1, Math.min(Number(limit) || 50, 100));
    const visible = [];
    let scanCursor = cursor || null;
    let scanned = 0;
    let exhausted = false;
    // MAIN-B5 C5-2.08.3 / C5-2.09 (iMac review #428 R7): every filter, the
    // Verse-post current-access projection (as in v2) included, runs DURING the
    // scan, so a page is filled from events the reader may see and the cursor
    // always advances past what was withheld. The scan is bounded: when it stops
    // short, the response still carries a usable cursor (the last scanned row).
    while (visible.length <= pageLimit) {
      const page = await inboxModel.getInboxEvents(userId, {
        limit: 100, cursor: scanCursor, statusFilter: filter || "all", bucketFilter: bucket || null,
      });
      const referenced = await filterPostReferences(page.events, userId, event =>
        event.nav_target?.postId || event.navTarget?.postId || event.nav_target?.params?.postId || event.navTarget?.params?.postId ||
        (['post', 'tweet', 'main_post', 'main_tweet'].includes(event.target_type || event.targetType) ? event.target_id || event.targetId : null));
      visible.push(...await projectVerseNotifications(referenced, userId));
      scanned += 1;
      if (!page.hasMore || !page.nextCursor || page.nextCursor === scanCursor) { exhausted = true; break; }
      scanCursor = page.nextCursor;
      if (scanned >= INBOX_V1_SCAN_PAGES) break;
    }
    const events = visible.slice(0, pageLimit).map(({ _anonymousActor, ...event }) => presentableInboxEvent(event));
    const hasMore = visible.length > pageLimit || !exhausted;
    const result = { events, hasMore,
      nextCursor: !hasMore ? null : visible.length > pageLimit ? events.at(-1)?.created_at || null : scanCursor };
    return res.status(200).json({
      events: projectMediaDeep(result.events.map((event) => revealInviteForRecipient(event, userId, req))),
      hasMore: result.hasMore,
      nextCursor: result.nextCursor,
    });
  } catch (error) {
    logger.error({ err: error, userId: req.user?.id }, "Inbox fetch failed");
    return res.status(500).json({ message: "Failed to fetch inbox." });
  }
}

export async function getUnreadCount(req, res) {
  try {
    const userId = req.user.id;
    const count = await inboxModel.getUnreadCount(userId);
    return res.status(200).json({ count });
  } catch (error) {
    logger.error({ err: error, userId: req.user?.id }, "Inbox unread count fetch failed");
    return res.status(500).json({ message: "Failed to fetch unread count." });
  }
}

export async function markRead(req, res) {
  try {
    const userId = req.user.id;
    const { eventId } = req.body;

    if (!eventId) {
      return res.status(400).json({ message: "Missing eventId." });
    }

    const updated = await inboxModel.markEventRead(eventId, userId);
    return res.status(200).json({ updated: !!updated });
  } catch (error) {
    logger.error({ err: error, userId: req.user?.id, eventId: req.body?.eventId }, "Inbox markRead failed");
    return res.status(500).json({ message: "Failed to mark event as read." });
  }
}

export async function markAllRead(req, res) {
  try {
    const userId = req.user.id;
    const updated = await inboxModel.markAllRead(userId);
    return res.status(200).json({ markedCount: updated.length });
  } catch (error) {
    logger.error({ err: error, userId: req.user?.id }, "Inbox markAllRead failed");
    return res.status(500).json({ message: "Failed to mark all as read." });
  }
}

export async function dismissInboxEvent(req, res) {
  try {
    const userId = req.user.id;
    const { eventId } = req.body;

    if (!eventId) {
      return res.status(400).json({ message: "Missing eventId." });
    }

    const dismissed = await inboxModel.dismissEvent(eventId, userId);
    return res.status(200).json({ dismissed: !!dismissed });
  } catch (error) {
    logger.error({ err: error, userId: req.user?.id, eventId: req.body?.eventId }, "Inbox dismiss failed");
    return res.status(500).json({ message: "Failed to dismiss event." });
  }
}

export async function dismissBatch(req, res) {
  try {
    const userId = req.user.id;
    const { eventIds } = req.body;

    if (!Array.isArray(eventIds) || !eventIds.length) {
      return res.status(400).json({ message: "Missing or empty eventIds array." });
    }

    const dismissed = await inboxModel.dismissBatch(eventIds, userId);
    return res.status(200).json({ dismissedCount: dismissed.length });
  } catch (error) {
    logger.error({ err: error, userId: req.user?.id }, "Inbox dismissBatch failed");
    return res.status(500).json({ message: "Failed to dismiss events." });
  }
}

/**
 * Attach a user to a Verse as a member: subaccount + membership + owner audit.
 *
 * Both inbox-native join paths (invite accept, join-request approve) need the
 * exact same six steps. Inlining them twice is how the invite path ended up
 * with a repair branch for `subaccount_id`-less memberships that the other
 * path would have lacked.
 *
 * @returns {Promise<{ ok: true, membership: object, created: boolean } | { ok: false, code: string }>}
 */
async function attachMemberToVerse({ user, verse, verseModel, identityMod }) {
  const verseId = verse.verse_id;
  const userId = user.id;

  const existing = await verseModel.fetchActiveMembership(verseId, userId);
  let created = false;

  if (!existing) {
    await identityMod.subAccCreation(user, verse.template_key, verseId, "member");
    created = true;
  } else if (!existing.subaccount_id) {
    // Repair a historical membership that predates the instance-native
    // subaccount link. Not a new join: callers must not re-emit or re-audit.
    await identityMod.subAccCreation(user, verse.template_key, verseId, existing.role || "member");
  }

  const membership = await verseModel.fetchActiveMembership(verseId, userId);
  if (!membership?.subaccount_id) {
    return { ok: false, code: "VERSE_IDENTITY_UNAVAILABLE" };
  }
  return { ok: true, membership, created };
}

/** Shape a verse row into the payload the frontend needs to route into it. */
function verseEntryResponse(verse, fallbackName = null) {
  const manifest =
    verse.compiled_payload?.manifest && typeof verse.compiled_payload.manifest === "object"
      ? verse.compiled_payload.manifest
      : null;
  return {
    verse_id: verse.verse_id,
    slug: verse.slug,
    name: verse.compiled_payload?.name || fallbackName || null,
    template_key: verse.template_key,
    visibility: verse.visibility,
    routes: verse.compiled_payload?.routes || {},
    manifest,
    // PHASE-10B: the compiled defaultSurface routes an accept to the Verse's
    // declared landing surface instead of /feed.
    defaultSurface: manifest?.runtime?.defaultSurface || null,
  };
}

/**
 * MAIN-B5 C5-3.04: who the requester is, for the member identity an accepted
 * request creates. The same fields the joiner's own session would give
 * `subAccCreation` (name, handle, picture, banner, bio), read for them.
 */
async function loadJoinerIdentity(userId) {
  const [{ data: account, error: accountError }, { data: profile, error: profileError }] = await Promise.all([
    supabase.from("rora").select("id, username, name").eq("id", Number(userId)).maybeSingle(),
    supabase.from("user_profiles").select("profile_picture, banner_picture, bio").eq("user_id", Number(userId)).maybeSingle(),
  ]);
  if (accountError) throw accountError;
  if (profileError) throw profileError;
  if (!account) return null;
  return {
    id: Number(account.id),
    username: account.username,
    name: account.name,
    pfp: profile?.profile_picture ?? null,
    banner: profile?.banner_picture ?? null,
    bio: profile?.bio ?? null,
  };
}

/**
 * An acceptance in progress that has said nothing for this long is taken
 * over by the owner's next Accept (iMac review #496 R1). A membership write is
 * a few statements; two minutes only ever means the attempt is gone.
 */
const ACCEPTANCE_STALE_MS = 2 * 60 * 1000;
function acceptanceStale(request, now = Date.now()) {
  const startedAt = Date.parse(joinRequestModel.acceptanceOf(request)?.startedAt || "");
  return !Number.isFinite(startedAt) || now - startedAt > ACCEPTANCE_STALE_MS;
}

/**
 * Why an open request can no longer become a membership, or null. Checked at
 * the moment of Accept, because any of these can change after the ask:
 * first-generation admission is by invitation only (B4), a block either way,
 * a ban in this Verse, or an account that is gone or hidden.
 */
async function joinRequestAcceptRefusal({ verse, requesterId, ownerId }) {
  if (await isFirstGenerationVerse(verse)) return "first_generation";
  if (await blockModel.isBlocked(ownerId, requesterId)) return "blocked";
  const { data: membership, error } = await supabase.from("verse_memberships").select("status")
    .eq("verse_id", verse.verse_id).eq("user_id", requesterId).maybeSingle();
  if (error) throw error;
  if (String(membership?.status || "").toLowerCase() === "banned") return "banned";
  const { isAccountHiddenForShare } = await import("../../shareArch/shareModel.js");
  if (await isAccountHiddenForShare(requesterId)) return "account_unavailable";
  return null;
}

export async function handleInboxAction(req, res) {
  try {
    const userId = req.user.id;
    const user = req.user;
    const { eventId, action } = req.body;

    if (!eventId || !action) {
      return res.status(400).json({ message: "Missing eventId or action." });
    }

    // Direct lookup by ID — not searching through a filtered list
    const event = await inboxModel.getEventById(Number(eventId), userId);

    if (!event || event.status !== "actionable") {
      return res.status(404).json({ message: "Actionable event not found." });
    }

    // Validate the action against the shared vocabulary BEFORE any branch.
    // The frontend used to render a hardcoded Accept/Reject pair for every
    // actionable row, so declining a Verse invite posted "reject" and fell
    // through to a 400 — the invite could be accepted but never declined.
    const allowedActions = actionsForEvent(event.event_type);
    if (!allowedActions.includes(action)) {
      return res.status(400).json({
        message: `Unknown action '${action}' for event type '${event.event_type}'.`,
        allowedActions,
      });
    }

    if (event.event_type === "friend_request_received") {
      // Recheck at action time, including for older clients holding a stale
      // actionable row. Never resolve the historical record on an unavailable
      // actor/request, and never create a friendship from that record alone.
      if (!await friendRequestAvailable(event, userId)) {
        return res.status(409).json({ code: "friend_request_unavailable", message: FRIEND_REQUEST_UNAVAILABLE_MESSAGE });
      }
      const senderId = event.actor_id;
      const senderUsername = event.actor_username;

      if (action === "accept") {
        // ── FULL FRIEND ACCEPT: social graph + legacy compat + inbox ──

        // 1. Create bidirectional friendship rows (atomic transaction via RPC)
        try {
          await socialModel.createFriendship(userId, senderId);
        } catch (friendErr) {
          logger.error(
            { err: friendErr, userId, senderId, action: "accept" },
            "Inbox action friendship insert failed"
          );
          return res.status(500).json({ message: "Failed to create friendship." });
        }

        // 2. Update legacy notification status (compat with old system)
        try {
          await socialModel.updateTag(senderId, "accept");
        } catch (tagErr) {
          // Non-fatal: legacy table may not have a matching row
          logger.warn(
            { err: tagErr, senderId, action: "accept" },
            "Inbox action legacy updateTag failed"
          );
        }

        // 3. Create legacy acceptance notification for sender (compat, direct RPC)
        try {
          await socialModel.notification(
            senderId, userId, "notify", null,
            `@${user.username} accepted your friend request`,
            null, "/viewProfile", user.pfp, "accepted"
          );
        } catch (legacyErr) {
          logger.warn(
            { err: legacyErr, senderId, userId, action: "accept" },
            "Inbox action legacy notify failed"
          );
        }

        // 4 + 5. emitFriendRequestAccepted resolves this event and notifies
        // the sender. It resolves even when the sender has friend-request
        // notifications off, so the card never stays stuck on "pending".
        try {
          await emitFriendRequestAccepted({
            accepterId: userId,
            accepterUsername: user.username,
            accepterPfp: user.pfp,
            senderId,
          });
        } catch (emitErr) {
          logger.warn(
            { err: emitErr, senderId, userId, action: "accept" },
            "Inbox action emit accepted failed"
          );
          await inboxModel.resolveEvent(event.id, userId, {
            resolvedMessage: `You accepted @${senderUsername}'s friend request.`,
          });
        }

        return res.status(200).json({ resolved: true, action: "accept" });
      }

      if (action === "reject") {
        // ── FULL FRIEND REJECT: legacy compat + inbox ──
        try {
          await socialModel.updateTag(senderId, "reject");
        } catch (tagErr) {
          logger.warn(
            { err: tagErr, senderId, action: "reject" },
            "Inbox action legacy reject updateTag failed"
          );
        }

        await inboxModel.resolveEvent(event.id, userId, {
          resolvedMessage: `You rejected @${senderUsername}'s friend request.`,
        });

        return res.status(200).json({ resolved: true, action: "reject" });
      }
    }

    if (event.event_type === "verse_ownership_transfer_requested") {
      const payload = event.action_payload || {};
      const transferRequestId = Number(payload.transferRequestId || event.target_id);
      if (!Number.isInteger(transferRequestId) || transferRequestId <= 0) {
        return res.status(400).json({ message: "Ownership transfer id missing from event payload." });
      }

      try {
        const ownership = await import("./verseOwnershipService.js");
        const result = await ownership.decideVerseOwnershipTransfer({
          transferRequestId,
          recipientUserId: userId,
          action,
        });
        const verseCount = Number(result?.verseCount || payload.verseCount || 1);
        const firstName = result?.verseNames?.[0] || payload.verseNames?.[0] || "this Verse";
        await inboxModel.resolveEvent(event.id, userId, {
          resolvedMessage: action === "accept"
            ? verseCount === 1
              ? `You accepted ownership of ${firstName}.`
              : `You accepted ownership of ${verseCount} Verses.`
            : verseCount === 1
              ? `You rejected the ownership handover for ${firstName}.`
              : `You rejected the ownership handover for ${verseCount} Verses.`,
        });
        return res.status(200).json({ resolved: true, action, ownershipTransfer: result });
      } catch (err) {
        const code = String(err?.code || "").toUpperCase();
        const message = String(err?.message || "Could not decide this ownership handover.");
        if (code === "P0002") {
          await inboxModel.dismissEvent(event.id, userId);
          return res.status(404).json({ message });
        }
        if (code === "42501") return res.status(403).json({ message });
        if (code === "P0001" || code === "22023") return res.status(409).json({ message });
        logger.error(
          { err, userId, eventId: event.id, transferRequestId, action, event_type: event.event_type },
          "Inbox action ownership transfer decision failed",
        );
        return res.status(500).json({ message: "Failed to decide this ownership handover." });
      }
    }

    if (event.event_type === "verse_invite_received") {
      // Verse System V2 — inbox-native verse invite accept/decline.
      // Accept routes through the existing token-based accept flow; decline
      // only resolves the inbox event so other invite links still work.
      const token = revealInviteToken(event, userId);

      if (!token || typeof token !== "string") {
        return res.status(400).json({ message: "Invite token missing from event payload." });
      }

      if (action === "accept") {
        try {
          const verseModel  = await import("../../verseArch/verseModel.js");
          const identityMod = await import("../models/identityModel.js");

          const invite = await verseModel.fetchInviteByToken(token);
          if (!invite) {
            return res.status(404).json({ message: "Invite not found or no longer valid." });
          }
          if (invite.revoked_at) {
            await inboxModel.dismissEvent(event.id, userId);
            return res.status(410).json({ message: "This invite has been revoked.", code: "INVITE_REVOKED" });
          }
          if (new Date(invite.expires_at) < new Date()) {
            await inboxModel.dismissEvent(event.id, userId);
            return res.status(410).json({ message: "This invite has expired.", code: "INVITE_EXPIRED" });
          }

          const verse = await verseModel.fetchVerseById(invite.verse_id);
          if (!verse) {
            return res.status(404).json({ message: "Verse not found." });
          }

          // Usage is consumed only when this accept will actually create the
          // membership; an idempotent re-accept must not burn a seat.
          const alreadyMember = await verseModel.fetchActiveMembership(invite.verse_id, userId);
          if (!alreadyMember) {
            if (invite.max_uses != null && invite.use_count >= invite.max_uses) {
              await inboxModel.dismissEvent(event.id, userId);
              return res.status(410).json({ message: "This invite has reached its usage limit.", code: "INVITE_EXHAUSTED" });
            }
            const rowsUpdated = await verseModel.incrementInviteUseCount(invite.id, invite.max_uses);
            if (rowsUpdated === 0) {
              await inboxModel.dismissEvent(event.id, userId);
              return res.status(410).json({ message: "This invite has reached its usage limit.", code: "INVITE_EXHAUSTED" });
            }
          }

          const attached = await attachMemberToVerse({ user, verse, verseModel, identityMod });
          if (!attached.ok) {
            return res.status(500).json({
              message: "Verse identity is unavailable after invite accept.",
              code: attached.code,
            });
          }

          if (attached.created) {
            // PHASE 11A Task 4 — owner audit: new member joined via inbox-accept.
            recordOwnerAuditEvent({
              verseId: verse.verse_id,
              actorUserId: userId,
              actionType: OWNER_AUDIT_ACTIONS.MEMBER_JOINED,
              targetType: "user",
              targetId: String(userId),
              summary: `User ${user?.username || userId} joined verse via inbox invite`,
              metadata: {
                joinPath: "inbox_invite_accept",
                inviteId: invite.id,
                eventId: event.id,
                templateKey: verse.template_key || null,
              },
            }).catch((auditErr) => {
              logger.error(
                { err: auditErr, userId, verseId: verse.verse_id, where: "inbox.acceptVerseInvite.audit" },
                "Failed to record owner audit MEMBER_JOINED event"
              );
            });

            await notifyVerseJoined({
              verse,
              member: user,
              inviterId: payload.inviterId ?? event.actor_id ?? null,
              verseName: payload.verseName,
              joinPath: "inbox_invite_accept",
            });
          }

          await inboxModel.resolveEvent(event.id, userId, {
            resolvedMessage: `You accepted the invite to ${payload.verseName || verse.slug || "a verse"}.`,
          });

          return res.status(200).json({
            resolved: true,
            action: "accept",
            verse: verseEntryResponse(verse, payload.verseName),
          });
        } catch (err) {
          logger.error(
            { err, userId, eventId: event.id, action: "accept", event_type: "verse_invite_received" },
            "Inbox action verse invite accept failed"
          );
          return res.status(500).json({ message: "Failed to accept verse invite." });
        }
      }

      if (action === "decline") {
        await inboxModel.resolveEvent(event.id, userId, {
          resolvedMessage: `You declined the invite to ${payload.verseName || "this verse"}.`,
        });
        return res.status(200).json({ resolved: true, action: "decline" });
      }
    }

    if (event.event_type === "verse_join_requested") {
      // Owner-facing decision on an invite-only Verse's join request.
      const payload = event.action_payload || {};
      const requestId = payload.requestId;

      if (!requestId) {
        return res.status(400).json({ message: "Join request id missing from event payload." });
      }

      try {
        const verseModel = await import("../../verseArch/verseModel.js");

        const request = await joinRequestModel.getRequestById(requestId);
        if (!request) {
          await inboxModel.dismissEvent(event.id, userId);
          return res.status(404).json({ message: "Join request no longer exists." });
        }

        const verse = await verseModel.fetchVerseById(request.verse_id);
        if (!verse) {
          await inboxModel.dismissEvent(event.id, userId);
          return res.status(404).json({ message: "Verse not found." });
        }

        // Authority: only the Verse owner decides. The event row is already
        // scoped to req.user, but ownership can change between emit and click.
        if (Number(verse.owner_user_id) !== Number(userId)) {
          return res.status(403).json({ message: "Only the Verse owner can decide join requests." });
        }

        const verseName = verse.compiled_payload?.name || payload.verseName || verse.slug;
        const requesterId = Number(request.requester_user_id);
        const requesterHandle = event.actor_username ? `@${event.actor_username}` : "the requester";

        // iMac review #496 R1: an Accept already holding this request (in
        // progress until the membership exists) is not a decision yet. The
        // card stays actionable and nothing here resolves it.
        const inProgress = joinRequestModel.acceptanceInProgress(request);
        const acceptingNow = () => res.status(409).json({
          code: "join_request_accept_in_progress",
          message: "This request is being accepted. Try again in a moment.",
        });

        const acceptanceDone = request.status === "approved"
          && joinRequestModel.acceptanceOf(request)?.state === joinRequestModel.ACCEPTANCE_DONE;
        if (acceptanceDone && action === "approve") {
          // Status first (U4): D12 committed the membership but the response
          // (and so the notice and this card) was lost. Finish only those, once.
          await emitVerseJoinAccepted({
            accepterId: userId, requesterId, verseId: verse.verse_id, verseSlug: verse.slug, verseName, requestId: Number(requestId),
          }).catch((emitErr) => logger.error({ err: emitErr, requesterId, verseId: verse.verse_id }, "emitVerseJoinAccepted failed"));
          await inboxModel.resolveEvent(event.id, userId, {
            resolvedMessage: `You accepted ${requesterHandle}'s request to join ${verseName}.`,
          });
          return res.status(200).json({ resolved: true, action, alreadyDecided: "approved", reconciled: true, membershipCreated: false });
        }

        if (request.status !== "pending" && !inProgress) {
          // Withdrawn or already decided elsewhere. Resolve the card rather
          // than leaving a button that can no longer do anything.
          await inboxModel.resolveEvent(event.id, userId, {
            resolvedMessage: `This join request was already ${request.status}.`,
          });
          return res.status(200).json({ resolved: true, action, alreadyDecided: request.status });
        }
        if (inProgress && action !== "approve") return acceptingNow();

        if (action === "approve") {
          // MAIN-B5 C5-3.04 (owner answer B1): Accept makes the requester a
          // member AT ONCE. Round 2's "approval mints an invitation the
          // requester must accept" step is gone for requests; invitation
          // links and tokens are untouched and keep working.
          //
          // Containment first, and without deciding anything: a contained
          // Verse admits no one, and the card stays for when it is lifted.
          if (await refuseIfContained(res, verse.verse_id, { blockAt: blockStatesFor(ACCESS_CLASS.JOIN) })) {
            return undefined;
          }

          // The one place an acceptance ends well. Called ONLY with proof that
          // THIS operation completed it: D12 answered "accepted" for this
          // attempt, or the reconcile path's guarded completion succeeded.
          // Notifies the requester once (the notice's idempotency key) and
          // resolves the owner's card.
          const finishAcceptance = async ({ created, reconciled = false }) => {
            if (created) {
              // Health signal parity with every other self-Verse join.
              void noteFirstJoin({ verseId: verse.verse_id, userId: requesterId });
              // PHASE 11A Task 4 — owner audit: a new member, by request.
              recordOwnerAuditEvent({
                verseId: verse.verse_id,
                actorUserId: userId,
                actionType: OWNER_AUDIT_ACTIONS.MEMBER_JOINED,
                targetType: "user",
                targetId: String(requesterId),
                summary: `User ${requesterId} joined verse via an accepted join request`,
                metadata: {
                  joinPath: "join_request_accept",
                  requestId: Number(requestId),
                  eventId: event.id,
                  templateKey: verse.template_key || null,
                },
              }).catch((auditErr) => logger.error(
                { err: auditErr, verseId: verse.verse_id, requesterId, where: "inbox.acceptJoinRequest.audit" },
                "Failed to record owner audit MEMBER_JOINED event"
              ));
            }

            // The requester's Joined list and preview change now.
            const { invalidateSnapshotCache } = await import("./recommendationService.js");
            invalidateSnapshotCache(requesterId);

            await emitVerseJoinAccepted({
              accepterId: userId,
              requesterId,
              verseId: verse.verse_id,
              verseSlug: verse.slug,
              verseName,
              requestId: Number(requestId),
            }).catch((emitErr) => logger.error(
              { err: emitErr, requesterId, verseId: verse.verse_id },
              "emitVerseJoinAccepted failed"
            ));

            await inboxModel.resolveEvent(event.id, userId, {
              resolvedMessage: `You accepted ${requesterHandle}'s request to join ${verseName}.`,
            });

            logger.info(
              { context: "inbox.acceptJoinRequest", verseId: verse.verse_id, requestId, requesterId, created, reconciled },
              "Join request accepted; requester is a member"
            );

            return res.status(200).json({
              resolved: true,
              action: "approve",
              membershipCreated: created === true,
              ...(reconciled ? { reconciled: true } : {}),
              requester: { userId: requesterId, username: event.actor_username || null },
              verse: verseEntryResponse(verse, verseName),
            });
          };

          const attempt = randomUUID();
          let held = null;
          if (inProgress) {
            // Status first (U4): read what the held attempt achieved before
            // doing anything. Committed: finish it. Still running: say so and
            // leave the card. Silent past its window: take it over.
            const membership = await verseModel.fetchActiveMembership(verse.verse_id, requesterId);
            if (membership?.subaccount_id) {
              // A member already (for example by an invite meanwhile): close the
              // acceptance as done. If that guarded write does not land, it was
              // not ours to finish: no notice, no success.
              const completed = await joinRequestModel.completeAcceptance(request, { attempt: joinRequestModel.acceptanceOf(request).attempt });
              if (!completed) return acceptingNow();
              return finishAcceptance({ created: false, reconciled: true });
            }
            if (!acceptanceStale(request)) return acceptingNow();
            held = await joinRequestModel.reclaimAcceptance(request, { decidedByUserId: userId, attempt });
            if (!held) return acceptingNow();
          }

          const refusal = await joinRequestAcceptRefusal({ verse, requesterId, ownerId: userId });
          if (refusal) {
            // The ask can no longer become a membership (first generation, a
            // block, a ban, an account that is gone or hidden). It ends as a
            // silent decline: the requester is told nothing, as for Decline.
            if (held) await joinRequestModel.releaseAcceptance(held, { attempt });
            await joinRequestModel.decideRequest(requestId, { status: "declined", decidedByUserId: userId });
            await inboxModel.dismissEvent(event.id, userId);
            logger.info(
              { context: "inbox.acceptJoinRequest", verseId: verse.verse_id, requestId, reason: refusal },
              "Join request could not be accepted; closed silently"
            );
            return res.status(409).json({
              code: "join_request_unavailable",
              message: "This request can no longer be accepted.",
            });
          }

          // Claim the request FIRST, as an acceptance in progress: the
          // `status = 'pending'` guard is the concurrency point, so two taps on
          // Accept make one membership, and a cancel cannot win half-way.
          if (!held) {
            held = await joinRequestModel.claimAcceptance(request, { decidedByUserId: userId, attempt });
            if (!held) {
              const current = await joinRequestModel.getRequestById(requestId);
              if (joinRequestModel.acceptanceInProgress(current)) return acceptingNow();
              await inboxModel.resolveEvent(event.id, userId, {
                resolvedMessage: "This join request was already decided.",
              });
              return res.status(200).json({ resolved: true, action, alreadyDecided: current?.status || true });
            }
          }

          // D12 (iMac review #502 R1): the membership and "done" commit in ONE
          // transaction that re-checks, under a row lock, that this attempt
          // still holds the request. An attempt that was taken over, or whose
          // request was cancelled or released meanwhile, commits nothing.
          let outcome;
          try {
            const requester = await loadJoinerIdentity(requesterId);
            if (!requester) throw Object.assign(new Error("requester unavailable"), { code: "REQUESTER_UNAVAILABLE" });
            outcome = await joinRequestModel.acceptWithinAttempt(held, {
              attempt,
              ownerUserId: userId,
              profiledata: selfVerseJoinerProfile(requester, verse.template_key, verse.verse_id),
            });
          } catch (acceptErr) {
            // Nothing committed. Hand the request back to the owner: pending
            // again, the card still actionable, nothing resent. Only this
            // attempt can release it (a no-op if it was already taken over).
            await joinRequestModel.releaseAcceptance(held, { attempt }).catch((releaseErr) => logger.error(
              { err: releaseErr, requestId }, "Releasing a join request after a failed accept failed"
            ));
            logger.error(
              { err: acceptErr, context: "inbox.acceptJoinRequest", verseId: verse.verse_id, requestId, requesterId },
              "Join request accept could not create the membership"
            );
            return res.status(503).json({
              code: "join_request_accept_failed",
              message: "This request could not be accepted right now. Try again.",
            });
          }

          if (outcome?.outcome === "not_owner") {
            // Ownership moved mid-accept: this attempt still holds the request
            // but may not finish it. Hand it back (guarded on the attempt).
            await joinRequestModel.releaseAcceptance(held, { attempt }).catch((releaseErr) => logger.error(
              { err: releaseErr, requestId }, "Releasing a join request after an ownership change failed"
            ));
          }
          if (outcome?.outcome !== "accepted") {
            // Not this attempt's to finish (taken over, cancelled, released or
            // decided meanwhile; or no longer the owner). Nothing was written:
            // no notice, no success. Report what the request is now.
            logger.info(
              { context: "inbox.acceptJoinRequest", verseId: verse.verse_id, requestId, outcome: outcome?.outcome },
              "Join request accept superseded; nothing committed"
            );
            const current = await joinRequestModel.getRequestById(requestId);
            if (joinRequestModel.acceptanceInProgress(current)) return acceptingNow();
            return res.status(409).json({
              code: "join_request_superseded",
              message: "This request changed before it could be accepted.",
              status: current?.status || null,
            });
          }

          return finishAcceptance({ created: outcome.created === true });
        }

        if (action === "decline") {
          // MAIN-B5 C5-3.04 (owner answer B2): silent. The request disappears
          // from the owner's inbox, the requester is not notified, and their
          // request keeps reading as sent through the cool-down.
          const decided = await joinRequestModel.decideRequest(requestId, {
            status: "declined",
            decidedByUserId: userId,
          });
          if (!decided) {
            await inboxModel.resolveEvent(event.id, userId, {
              resolvedMessage: "This join request was already decided.",
            });
            return res.status(200).json({ resolved: true, action, alreadyDecided: true });
          }

          await inboxModel.dismissEvent(event.id, userId);
          return res.status(200).json({ resolved: true, action: "decline", dismissed: true });
        }
      } catch (err) {
        logger.error(
          { err, userId, eventId: event.id, action, event_type: "verse_join_requested" },
          "Inbox action verse join request decision failed"
        );
        return res.status(500).json({ message: "Failed to decide this join request." });
      }
    }

    return res.status(400).json({ message: `Unknown action '${action}' for event type '${event.event_type}'.` });
  } catch (error) {
    logger.error(
      { err: error, userId: req.user?.id, eventId: req.body?.eventId, action: req.body?.action },
      "Inbox handleAction failed"
    );
    return res.status(500).json({ message: "Failed to handle inbox action." });
  }
}

/**
 * Fan out the two events a completed join produces: the Verse owner learns a
 * member arrived, and (for an invite) the inviter learns their invite landed.
 * Both are best-effort — a failed notification must never fail the join.
 */
export async function notifyVerseJoined({ verse, member, inviterId = null, verseName = null, joinPath = "direct" }) {
  const label = verse?.compiled_payload?.name || verseName || verse?.slug || null;
  const shared = {
    verseId: verse.verse_id,
    verseSlug: verse.slug,
    verseName: label,
  };

  await emitVerseMemberJoined({
    memberId: member.id,
    memberUsername: member.username,
    memberPfp: member.pfp,
    memberDisplayName: member.name || member.username,
    ownerUserId: verse.owner_user_id,
    joinPath,
    ...shared,
  }).catch((err) => logger.error(
    { err, verseId: verse.verse_id, memberId: member.id },
    "emitVerseMemberJoined failed"
  ));

  // Skip when the inviter IS the owner: they already got "joined".
  if (inviterId != null && Number(inviterId) !== Number(verse.owner_user_id)) {
    await emitVerseInviteAccepted({
      accepterId: member.id,
      accepterUsername: member.username,
      accepterPfp: member.pfp,
      accepterDisplayName: member.name || member.username,
      inviterId,
      ...shared,
    }).catch((err) => logger.error(
      { err, verseId: verse.verse_id, inviterId },
      "emitVerseInviteAccepted failed"
    ));
  }
}
