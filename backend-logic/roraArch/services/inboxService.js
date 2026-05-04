import * as inboxModel from "../models/inboxModel.js";
import * as socialModel from "../models/socialModel.js";
import * as identityModel from "../models/identityModel.js";
import * as settingsModel from "../models/settingsModel.js";
import * as blockModel from "../models/blockModel.js";
import { logger } from "../../shared/logger.js";
import {
  recordOwnerAuditEvent,
  OWNER_AUDIT_ACTIONS,
} from "../../verseArch/controlPlane/ownerAuditService.js";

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
  try {
    const row = await settingsModel.getSettingsRow(userId);
    const notifications = row?.settings?.notifications;
    if (!notifications || typeof notifications !== "object") return true; // default on
    return notifications[category] !== false;
  } catch {
    return false; // fail-closed: suppress notification if we can't verify preference
  }
}

// Map event types to notification setting keys
const EVENT_TO_SETTING = {
  friend_request_received: "friendRequests",
  friend_request_accepted: "friendRequests",
  friend_request_rejected: "friendRequests",
  post_liked: "mentions",
  tweet_liked: "mentions",
  post_commented: "mentions",
  tweet_replied: "mentions",
  mention: "mentions",
  content_shared: "directMessages",
  verse_invite_received: "friendRequests",
};

// ─── Event Emitters (called from other services) ────────────

export async function emitFriendRequestReceived({ senderId, senderUsername, senderPfp, senderDisplayName, receiverId }) {
  // Gate: check receiver's notification settings
  if (!(await isNotificationEnabled(receiverId, "friendRequests"))) {
    logger.info(
      { userId: receiverId, category: "friendRequests", eventType: "friend_request_received" },
      "Inbox event suppressed by notification settings"
    );
    return null;
  }

  // Gate: suppress if blocked
  try {
    if (await blockModel.isBlocked(senderId, receiverId)) return null;
  } catch (err) {
    logger.warn(
      { err, senderId, receiverId, eventType: "friend_request_received" },
      "Inbox block check unavailable; suppressing event"
    );
    return null;
  }

  const idempotencyKey = `fr_recv_${senderId}_${receiverId}`;

  return inboxModel.createInboxEvent({
    userId: receiverId,
    actorId: senderId,
    eventType: "friend_request_received",
    status: "actionable",
    message: `@${senderUsername} sent you a friend request.`,
    targetType: "user",
    targetId: senderId,
    navTarget: { route: "profile", userId: senderId },
    actorUsername: senderUsername,
    actorPfp: senderPfp,
    actorDisplayName: senderDisplayName || senderUsername,
    actionPayload: { senderId, actions: ["accept", "reject"] },
    idempotencyKey,
    focusTarget: {
      surface: "profile",
      entityType: "user",
      entityId: senderId,
    },
  });
}

export async function emitFriendRequestAccepted({ accepterId, accepterUsername, accepterPfp, senderId }) {
  // Gate: check original sender's notification settings
  if (!(await isNotificationEnabled(senderId, "friendRequests"))) {
    logger.info(
      { userId: senderId, category: "friendRequests", eventType: "friend_request_accepted" },
      "Inbox event suppressed by notification settings"
    );
    // Still resolve the actionable event for the accepter even if notification is suppressed
    const pending = await inboxModel.findPendingFriendRequest(accepterId, senderId);
    if (pending) {
      await inboxModel.resolveEvent(pending.id, accepterId, {
        resolvedMessage: `You accepted @${pending.actor_username}'s friend request.`,
      });
    }
    return null;
  }

  // Resolve the original actionable event for the accepter
  const pending = await inboxModel.findPendingFriendRequest(accepterId, senderId);
  if (pending) {
    await inboxModel.resolveEvent(pending.id, accepterId, {
      resolvedMessage: `You accepted @${pending.actor_username}'s friend request.`,
    });
  }

  // Notify the original sender that their request was accepted
  return inboxModel.createInboxEvent({
    userId: senderId,
    actorId: accepterId,
    eventType: "friend_request_accepted",
    status: "unread",
    message: `@${accepterUsername} accepted your friend request.`,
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

export async function emitFriendRequestRejected({ rejecterId, rejectorUsername, senderId }) {
  const pending = await inboxModel.findPendingFriendRequest(rejecterId, senderId);
  if (pending) {
    await inboxModel.resolveEvent(pending.id, rejecterId, {
      resolvedMessage: `You rejected @${pending.actor_username}'s friend request.`,
    });
  }
}

export async function emitPostLiked({ likerId, likerUsername, likerPfp, postId, postType, postAuthorId }) {
  if (likerId === postAuthorId) return null;

  // Gate: suppress if post is moderated
  if (await isContentModerated(postId)) return null;

  // Gate: check post author's notification settings
  if (!(await isNotificationEnabled(postAuthorId, "mentions"))) {
    return null;
  }

  const eventType = postType === "tweet" ? "tweet_liked" : "post_liked";
  const label = postType === "tweet" ? "tweet" : "post";

  return inboxModel.createInboxEvent({
    userId: postAuthorId,
    actorId: likerId,
    eventType,
    status: "unread",
    message: `@${likerUsername} liked your ${label}.`,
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
  if (commenterId === postAuthorId) return null;

  // Gate: suppress if post is moderated
  if (await isContentModerated(postId)) return null;

  // Gate: check post author's notification settings
  if (!(await isNotificationEnabled(postAuthorId, "mentions"))) {
    return null;
  }

  const isReply = postType === "tweet";
  const eventType = isReply ? "tweet_replied" : "post_commented";
  const label = isReply ? "replied to your tweet" : "commented on your post";

  const preview = commentPreview
    ? commentPreview.length > 80
      ? commentPreview.slice(0, 77) + "..."
      : commentPreview
    : null;

  const msg = preview
    ? `@${commenterUsername} ${label}: "${preview}"`
    : `@${commenterUsername} ${label}.`;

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
    navTarget: {
      route: "post",
      postId,
      commentId,
      view: "comments",
    },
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
}) {
  // Gate: check recipient's DM notification settings
  if (!(await isNotificationEnabled(recipientId, "directMessages"))) {
    return null;
  }

  // Gate: suppress if blocked
  try {
    if (await blockModel.isBlocked(sharerId, recipientId)) return null;
  } catch (err) {
    logger.warn(
      { err, sharerId, recipientId, eventType: "content_shared" },
      "Inbox block check unavailable; suppressing event"
    );
    return null;
  }

  const label = (contentType || "post").replace(/_/g, " ");

  return inboxModel.createInboxEvent({
    userId: recipientId,
    actorId: sharerId,
    eventType: "content_shared",
    status: "unread",
    message: `@${sharerUsername} shared a ${label} with you.`,
    targetType: contentType || "post",
    targetId: contentId != null ? String(contentId) : null,
    navTarget: navTarget || { route: "post", postId: contentId },
    actorUsername: sharerUsername,
    actorPfp: sharerPfp,
    actorDisplayName: sharerDisplayName || sharerUsername,
    idempotencyKey: `share_${sharerId}_${recipientId}_${contentId}`,
    bodyPreview: contentPreview || null,
    focusTarget: {
      surface: "feed",
      entityType: contentType || "post",
      entityId: String(contentId),
      action: "highlight",
    },
  });
}

// ─── Mention Events ─────────────────────────────────────────

export async function emitMentioned({
  mentionerId,
  mentionerUsername,
  mentionerPfp,
  mentionedUserId,
  postId,
  postType,
  preview,
}) {
  if (mentionerId === mentionedUserId) return null;

  // Gate: check mentioned user's notification settings
  if (!(await isNotificationEnabled(mentionedUserId, "mentions"))) {
    return null;
  }

  // Gate: suppress if blocked
  try {
    if (await blockModel.isBlocked(mentionerId, mentionedUserId)) return null;
  } catch (err) {
    logger.warn(
      { err, mentionerId, mentionedUserId, eventType: "mention" },
      "Inbox block check unavailable; suppressing event"
    );
    return null;
  }

  const label = postType === "tweet" ? "tweet" : "post";
  const previewText = preview
    ? preview.length > 80 ? preview.slice(0, 77) + "..." : preview
    : null;

  const msg = previewText
    ? `@${mentionerUsername} mentioned you in a ${label}: "${previewText}"`
    : `@${mentionerUsername} mentioned you in a ${label}.`;

  return inboxModel.createInboxEvent({
    userId: mentionedUserId,
    actorId: mentionerId,
    eventType: "mention",
    status: "unread",
    message: msg,
    targetType: postType || "post",
    targetId: postId,
    navTarget: { route: "post", postId },
    actorUsername: mentionerUsername,
    actorPfp: mentionerPfp,
    actorDisplayName: mentionerUsername,
    idempotencyKey: `mention_${mentionerId}_${mentionedUserId}_${postId}`,
    bodyPreview: previewText,
    focusTarget: {
      surface: "feed",
      entityType: postType || "post",
      entityId: String(postId),
      action: "highlight",
    },
  });
}

// ─── Verse Invite Events ────────────────────────────────────
// Verse System V2 — Phase C2: Inbox-native verse invites.
// Token-based invites remain the underlying mechanism; this emitter simply
// wraps a directed invite so a recipient can accept/decline from Inbox.
// The inbox action handler (handleInboxAction) routes accept/decline calls
// through the existing /verses/join/:token flow, it does NOT replace it.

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

  // Gate: check recipient's notification settings. Verse invites piggyback
  // on the friendRequests category since they are a directed social ask.
  if (!(await isNotificationEnabled(recipientId, "friendRequests"))) {
    logger.info(
      { userId: recipientId, category: "friendRequests", eventType: "verse_invite_received" },
      "Inbox event suppressed by notification settings"
    );
    return null;
  }

  // Gate: suppress if blocked
  try {
    if (await blockModel.isBlocked(inviterId, recipientId)) return null;
  } catch (err) {
    logger.warn(
      { err, inviterId, recipientId, eventType: "verse_invite_received" },
      "Inbox block check unavailable; suppressing event"
    );
    return null;
  }

  const verseLabel = verseName || verseSlug || "a verse";
  const message = inviterUsername
    ? `@${inviterUsername} invited you to join ${verseLabel}.`
    : `You were invited to join ${verseLabel}.`;

  // idempotencyKey scopes to (verse, recipient, token) so repeat emits for
  // the same token are deduped; a fresh invite creates a new event.
  const idempotencyKey = `verse_invite_${verseId}_${recipientId}_${inviteToken.slice(0, 16)}`;

  return inboxModel.createInboxEvent({
    userId: recipientId,
    actorId: inviterId || null,
    eventType: "verse_invite_received",
    status: "actionable",
    message,
    targetType: "verse",
    targetId: verseId != null ? String(verseId) : null,
    navTarget: { route: "verse_invite", token: inviteToken, verseId },
    actorUsername: inviterUsername || null,
    actorPfp: inviterPfp || null,
    actorDisplayName: inviterDisplayName || inviterUsername || null,
    actionPayload: {
      token: inviteToken,
      verseId,
      verseSlug,
      verseName,
      verseTemplateKey,
      verseTagline,
      inviteUrl: inviteUrl || null,
      expiresAt: expiresAt || null,
      actions: ["accept", "decline"],
    },
    idempotencyKey,
    bodyPreview: verseTagline ? String(verseTagline).slice(0, 120) : null,
    focusTarget: {
      surface: "verse_invite",
      entityType: "verse",
      entityId: String(verseId),
      token: inviteToken,
    },
  });
}

// ─── Moderation Notice ──────────────────────────────────────

/**
 * Emit a moderation notice to a user's inbox.
 * Called from the privilege router when moderators take action.
 */
export async function emitModerationNotice({
  userId,
  subjectType,
  subjectId,
  notificationType,
  customMessage,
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
    idempotencyKey: `mod_notice_${userId}_${subjectType}_${subjectId}_${Date.now()}`,
    bodyPreview: message.slice(0, 80),
    focusTarget: null,
  });
}

// ─── Route Handlers ─────────────────────────────────────────

export async function getInbox(req, res) {
  try {
    const userId = req.user.id;
    const { limit = 50, cursor, filter, bucket } = req.query;

    const result = await inboxModel.getInboxEvents(userId, {
      limit: Math.min(Number(limit) || 50, 100),
      cursor: cursor || null,
      statusFilter: filter || "all",
      bucketFilter: bucket || null,
    });

    return res.status(200).json({
      events: result.events,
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

    if (event.event_type === "friend_request_received") {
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

        // 4. Resolve the inbox event
        await inboxModel.resolveEvent(event.id, userId, {
          resolvedMessage: `You accepted @${senderUsername}'s friend request.`,
        });

        // 5. Emit acceptance event to sender in new inbox system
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
        }

        return res.status(200).json({ resolved: true, action: "accept" });
      }

      if (action === "reject") {
        // ── FULL FRIEND REJECT: legacy compat + inbox ──

        // 1. Update legacy notification status
        try {
          await socialModel.updateTag(senderId, "reject");
        } catch (tagErr) {
          logger.warn(
            { err: tagErr, senderId, action: "reject" },
            "Inbox action legacy reject updateTag failed"
          );
        }

        // 2. Resolve the inbox event
        await inboxModel.resolveEvent(event.id, userId, {
          resolvedMessage: `You rejected @${senderUsername}'s friend request.`,
        });

        return res.status(200).json({ resolved: true, action: "reject" });
      }
    }

    if (event.event_type === "verse_invite_received") {
      // Verse System V2 — inbox-native verse invite accept/decline.
      // Accept routes through the existing token-based accept flow; decline
      // only dismisses the inbox event so other invite links still work.
      const payload = event.action_payload || {};
      const token = payload.token;

      if (!token || typeof token !== "string") {
        return res.status(400).json({ message: "Invite token missing from event payload." });
      }

      if (action === "accept") {
        try {
          const verseModel   = await import("../../verseArch/verseModel.js");
          const identityMod  = await import("../models/identityModel.js");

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
          const manifest =
            verse.compiled_payload?.manifest && typeof verse.compiled_payload.manifest === "object"
              ? verse.compiled_payload.manifest
              : null;

          // Idempotent join if already a member.
          const existingMembership = await verseModel.fetchActiveMembership(invite.verse_id, userId);
          if (!existingMembership) {
            if (invite.max_uses != null && invite.use_count >= invite.max_uses) {
              await inboxModel.dismissEvent(event.id, userId);
              return res.status(410).json({ message: "This invite has reached its usage limit.", code: "INVITE_EXHAUSTED" });
            }
            const rowsUpdated = await verseModel.incrementInviteUseCount(invite.id, invite.max_uses);
            if (rowsUpdated === 0) {
              await inboxModel.dismissEvent(event.id, userId);
              return res.status(410).json({ message: "This invite has reached its usage limit.", code: "INVITE_EXHAUSTED" });
            }
            // Create subaccount + membership through the instance-native
            // identity layer so the membership is linked to subaccount_id.
            await identityMod.subAccCreation(user, verse.template_key, verse.verse_id, "member");

            // PHASE 11A Task 4 — owner audit: new member joined via inbox-accept.
            // Only on the new-membership branch; the idempotent already-member
            // path (existingMembership truthy) does not refire audit.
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
          } else if (!existingMembership.subaccount_id) {
            // Repair a historical/partial active membership that predates
            // the instance-native subaccount link. Do not increment invite
            // usage for this idempotent repair path.
            await identityMod.subAccCreation(
              user,
              verse.template_key,
              verse.verse_id,
              existingMembership.role || "member"
            );
          }

          const activeMembership = await verseModel.fetchActiveMembership(invite.verse_id, userId);
          if (!activeMembership?.subaccount_id) {
            return res.status(500).json({
              message: "Verse identity is unavailable after invite accept.",
              code: "VERSE_IDENTITY_UNAVAILABLE",
            });
          }

          await inboxModel.resolveEvent(event.id, userId, {
            resolvedMessage: `You accepted the invite to ${payload.verseName || verse.slug || "a verse"}.`,
          });

          // PHASE-10B: surface the compiled defaultSurface so the frontend
          // entry-path helper routes inbox-accepts to the verse's declared
          // landing surface instead of /feed.
          const defaultSurface =
            verse.compiled_payload?.manifest?.runtime?.defaultSurface || null;

          return res.status(200).json({
            resolved: true,
            action: "accept",
            verse: {
              verse_id: verse.verse_id,
              slug: verse.slug,
              name: verse.compiled_payload?.name || payload.verseName || null,
              template_key: verse.template_key,
              visibility: verse.visibility,
              routes: verse.compiled_payload?.routes || {},
              manifest,
              defaultSurface,
            },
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

    return res.status(400).json({ message: `Unknown action '${action}' for event type '${event.event_type}'.` });
  } catch (error) {
    logger.error(
      { err: error, userId: req.user?.id, eventId: req.body?.eventId, action: req.body?.action },
      "Inbox handleAction failed"
    );
    return res.status(500).json({ message: "Failed to handle inbox action." });
  }
}
