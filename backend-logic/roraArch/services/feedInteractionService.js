import { isReaderWork, LIKES_NOT_OFFERED, shareRefusal } from "./postEngagement.js";
import { personaPicture } from "../contracts/profileDefaults.js";
import { memberWorkImagePath } from "../../verseArch/recipes/showcaseWorkImagePath.js";

/**
 * 2.2.19k S1.4: the refusal for sharing this Verse (`whole`) or a post of it, or null (read fresh; a missing row is
 * not decided here). Only a public Verse shares (owner, 19 Nov: "share button ( ONLY if its a public verse)").
 */
async function verseShareRefusal(verseId, { whole = false } = {}) {
  const id = Number(verseId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const { data, error } = await supabase.from("verses")
    .select("verse_id, visibility, is_predefined, compiled_payload->manifest->recipe->>key").eq("verse_id", id).maybeSingle();
  if (error) throw error;
  return data ? shareRefusal(data, { whole, recipeKey: data.key || null }) : null;
}
import { withPostMutationCounts } from "./postMutationCounts.js";
import { signalVersePostStats } from "../../realtimeArch/verseStatsSignal.js";
import { adjustPostCounterAfterCommit } from "../models/postCounterCache.js";
import { buildSharedPostRoute } from "../contracts/sharedPostTarget.js";
import { projectVerseComments } from './verseCommentProjection.js';
import { reliableCommentAccess } from '../reliability/reliableCommentAccess.js';
import { verseCommentMute, verseCommentMutedBody } from './verseCommentMute.js';
import { sendRecipeCompatibilityFailure } from '../../verseArch/shared/recipeCompatibilityGate.js';
import { requestOperation, readOperationResult, insertOperationRow, operationError, operationTombstoned } from '../reliability/operationIdentity.js';
import { collectSharedPostMedia } from "../contracts/sharedPostMedia.js";
import { accessiblePostReference, versePostParticipation, verseMembershipRequired, sharedVersePostAccess, SHARED_POST_ACCESS } from "./mainPostAccess.js";
import * as mainContent from "./mainContentService.js";
/**
 * Feed Interaction Service (V2)
 *
 * Subaccount-aware like, comment, and share endpoints for the
 * joined-verse feed. When a user interacts with verse content from Main,
 * the interaction is recorded under their verse subaccount identity.
 *
 * These endpoints live under /rora/main/feed/ and do NOT replace the
 * legacy /rora/main/posts/ endpoints which remain for Main-native content.
 */

import { supabase } from "../../shared/db.js";
import {
  emitPostLiked,
  emitPostUnliked,
  emitCommentCreated,
  emitContentShared,
  emitVersePostShared,
} from "./inboxService.js";
import { findOrCreateDirectThread, addMessage, getThreadForUser, findMessageForParticipant } from "../models/messagingModel.js";
import * as blockModel from "../models/blockModel.js";
import { checkDirectMessagePolicy } from "../contracts/directMessagePolicy.js";
import { canViewUserProfile } from "../contracts/profileVisibility.js";
import { getProfileForShare, isAccountHiddenForShare } from "../../shareArch/shareModel.js";
import { classifyCommitError, classifyPrecommitError, mediaError, sendMediaError } from "../../shared/mediaErrors.js";
import * as messageSignalModel from "../models/messageSignalModel.js";
import { moderateMainDm, moderateComment, filterComments } from "../../moderationArch/moderationHooks.js";
import { logger } from "../../shared/logger.js";
import { rateLimitKeyed, resetRateLimitKey } from "../../shared/rateLimit.js";
import { effectiveBuilderSurface } from "../../verseArch/shared/verseOwnerSurface.js";
import { TRACKER_SHARE_MESSAGE, trackerCardSnapshot, trackerShareLegacyFields } from "../../verseArch/shared/trackerShareCard.js";
import { servedTrackerSnapshot } from "../../verseArch/services/trackerShareSnapshot.js";
import {
  getAccessibleVerseForShare,
  recordShare as recordProfileVerseShare,
} from "./profileVerseLibraryService.js";
import { loadVerseCard } from "./verseEngagementService.js";
import {
  projectJoinedVerseRecipeContent,
  resolveJoinedVerseFeedProfile,
} from "../contracts/joinedVerseFeed.js";

// ─── Helpers ─────────────────────────────────────────────────

function parseMaybeJson(value) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return trimmed;
  }
}

function firstNonEmptyString(...values) {
  for (const value of values) {
    const text = String(value || "").trim();
    if (text) return text;
  }
  return "";
}

function safeInternalVersePath(value) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw, "https://rora.invalid");
    if (parsed.origin !== "https://rora.invalid" || !parsed.pathname.startsWith("/verse/")) return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

async function recipientsCanViewSharedVersePost(postData, recipientUserIds = []) {
  const authorSubaccountId = Number(postData?.verse_subaccount_id);
  if (!Number.isInteger(authorSubaccountId) || authorSubaccountId <= 0 || recipientUserIds.length === 0) return true;

  const { data: authorSubaccount, error: authorError } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, verse_id, versetype, acc_settings")
    .eq("id", authorSubaccountId)
    .maybeSingle();
  if (authorError) throw authorError;
  if (!authorSubaccount) return false;

  const { data: privacyRow, error: privacyError } = await supabase
    .from("verse_user_settings")
    .select("settings")
    .eq("user_id", authorSubaccount.user_id)
    .eq("verse_type", authorSubaccount.versetype)
    .maybeSingle();
  if (privacyError) throw privacyError;
  const settings = parseMaybeJson(privacyRow?.settings) || {};
  if (settings?.privacy?.accountPrivate !== true) return true;

  let viewerQuery = supabase
    .from("verse_sub_accounts")
    .select("id, user_id, verse_id, versetype, acc_settings")
    .in("user_id", recipientUserIds)
    .is("deactivated_at", null);
  const numericVerseId = Number(authorSubaccount.verse_id);
  viewerQuery = Number.isInteger(numericVerseId) && numericVerseId > 0
    ? viewerQuery.eq("verse_id", numericVerseId)
    : viewerQuery.eq("versetype", authorSubaccount.versetype);
  const { data: viewerSubaccounts, error: viewerError } = await viewerQuery;
  if (viewerError) throw viewerError;

  const viewerByUserId = new Map((viewerSubaccounts || []).map((row) => [Number(row.user_id), row]));
  const authorFollowing = new Set(
    (Array.isArray(parseMaybeJson(authorSubaccount.acc_settings)?.following)
      ? parseMaybeJson(authorSubaccount.acc_settings).following
      : []).map(String)
  );
  return recipientUserIds.every((recipientUserId) => {
    if (Number(recipientUserId) === Number(authorSubaccount.user_id)) return true;
    const viewer = viewerByUserId.get(Number(recipientUserId));
    if (!viewer) return false;
    const viewerSettings = parseMaybeJson(viewer.acc_settings) || {};
    const viewerFollowing = new Set(
      (Array.isArray(viewerSettings.following) ? viewerSettings.following : []).map(String)
    );
    return viewerFollowing.has(String(authorSubaccount.id)) && authorFollowing.has(String(viewer.id));
  });
}

function pickSharedPostText(postData, contentPreview) {
  const media = parseMaybeJson(postData?.media);
  const metadata = postData?.metadata && typeof postData.metadata === "object" ? postData.metadata : {};
  return firstNonEmptyString(
    postData?.text_content,
    postData?.caption,
    media?.caption,
    media?.text,
    metadata?.caption,
    metadata?.blocks?.caption,
    contentPreview
  );
}

function inferSharedPostVerseType({ postData, contentType, navTarget }) {
  const explicit = firstNonEmptyString(postData?.verse_type, navTarget?.verseType, navTarget?.verseKey);
  if (explicit) return explicit;
  const type = String(contentType || "").trim().toLowerCase();
  if (type.endsWith("_post")) return type.slice(0, -"_post".length);
  return null;
}

// ─── Like Toggle (V2) ────────────────────────────────────────

/**
 * POST /rora/main/feed/posts/:postId/like
 *
 * Toggles like for the acting user. For verse posts, records the
 * user's verse subaccount ID alongside user_id.
 *
 * Response: { liked: boolean, likeCount: number, subaccountId: number|null }
 */
export async function toggleLikeV2(req, res) {
  try {
    const userId = req.session.user.id;
    const postId = parseInt(req.params.postId);
    if (!postId) return res.status(400).json({ error: "Missing postId" });

    const postMeta = await accessiblePostReference(postId, userId);
    if (!postMeta) return res.status(404).json({ error: "Post not found" });
    // 2.2.19k S1.2: a Reader work takes no like (its existing like rows are kept, never shown).
    if (isReaderWork(postMeta)) return res.status(409).json(LIKES_NOT_OFFERED);

    if (postMeta.verse_type == null) {
      const send = res.json.bind(res);
      res.json = value => send(typeof value?.liked === 'boolean' ? { ...value, subaccountId: null } : value);
      return mainContent.toggleLike(req, res);
    }

    // Verse membership gate: a seat in the Verse the post resolves to. It used
    // to look a persona up by the post's `verse_type`, which never matches a
    // self-Verse member (`self_verse` against `aesthetic_club`).
    const seat = await versePostParticipation(postMeta, userId);
    if (!seat.participant) return res.status(403).json(verseMembershipRequired(postMeta));
    const subaccountId = seat.subaccountId;

    // Check if like already exists (PK is post_id + user_id)
    const { data: existing, error: likeReadError } = await supabase
      .from("rora_post_likes")
      .select("post_id")
      .eq("post_id", postId)
      .eq("user_id", userId)
      .maybeSingle();

    if (likeReadError) throw likeReadError;

    let liked;

    if (existing) {
      // Unlike
      const { error: delErr } = await supabase
        .from("rora_post_likes")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", userId);
      if (delErr) throw delErr;

      await adjustPostCounterAfterCommit({
        p_post_id: postId,
        p_column: "like_count",
        p_delta: -1,
      });
      liked = false;
    } else {
      // Like
      const { error: insErr } = await supabase
        .from("rora_post_likes")
        .insert({
          post_id: postId,
          user_id: userId,
          verse_subaccount_id: subaccountId,
        });
      if (insErr) throw insErr;

      await adjustPostCounterAfterCommit({
        p_post_id: postId,
        p_column: "like_count",
        p_delta: 1,
      });
      liked = true;
    }

    // Inbox event (fire-and-forget)
    if (postMeta.user_id !== userId) {
      const user = req.session.user;
      if (liked) {
        emitPostLiked({
          likerId: userId,
          likerUsername: user.username,
          likerPfp: user.pfp,
          postId,
          postType: postMeta.post_type,
          postAuthorId: postMeta.user_id,
        }).catch((err) => logger.error({ err, context: 'inboxEmit' }, 'Inbox event emission failed'));
      } else {
        emitPostUnliked({ likerId: userId, postId }).catch((err) => logger.error({ err, context: 'inboxEmit' }, 'Inbox event emission failed'));
      }
    }

    return res.json(await withPostMutationCounts({ liked, likeCount: null, subaccountId }, postId, userId, req.viewerEligibility));
  } catch (err) {
    logger.error({ err, context: 'toggleLikeV2' }, 'Failed to toggle like');
    return res.status(500).json({ error: "Failed to toggle like" });
  }
}

// ─── Comment Creation (V2) ───────────────────────────────────

/**
 * POST /rora/main/feed/posts/:postId/interaction
 *
 * Creates a comment (or reply) as the acting user's subaccount.
 * Body: { text: string, parentCommentId?: number }
 *
 * Response: { comment: { id, postId, text, createdAt, parentCommentId, username, pfp, subaccountId } }
 */
export async function createInteractionV2(req, res) {
  try {
    const userId = req.session.user.id;
    const postId = parseInt(req.params.postId);
    const { text, parentCommentId = null } = req.body;

    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: "Comment text required" });
    }

    const postMeta = await accessiblePostReference(postId, userId);
    if (!postMeta) return res.status(404).json({ error: "Post not found" });

    if (postMeta.verse_type == null) {
      req.body.parent_comment_id = parentCommentId;
      const send = res.json.bind(res);
      res.json = value => {
        if (!value?.interaction) return send(value);
        const item = value.interaction;
        return send({ comment: { id: item.id, postId, text: item.text, createdAt: item.createdAt,
          parentCommentId: item.parentCommentId, userId: item.user.userId, subaccountId: null,
          username: item.user.username, pfp: item.user.pfp }, counts: value.counts,
          ...(value.countsUnavailable ? { countsUnavailable: true } : {}) });
      };
      return mainContent.createInteraction(req, res);
    }

    const reliable = req.get?.('Idempotency-Key') || req.headers?.['idempotency-key'];
    const authority = reliable ? await reliableCommentAccess(req, postMeta, userId) : null;

    // Verse membership gate, through the post's own Verse (see toggleLikeV2).
    const seat = await versePostParticipation(postMeta, userId);
    if (!seat.participant) return res.status(403).json(verseMembershipRequired(postMeta));
    const subaccountId = authority?.subaccountId || seat.subaccountId;

    // A cached Main card is not comment authority. Match the persisted Verse
    // policy before creating a row or acknowledging a retry, including Reader's
    // opt-in discussion flag. Recipe clients still use their native adapters.
    const metadata = parseMaybeJson(postMeta.metadata) || {};
    const readerWork = metadata.reader?.kind === "work";
    const boundedDiscussion = readerWork || metadata.showcase?.kind === "work";
    if (metadata.allowComments === false || (readerWork && metadata.reader.discussionEnabled !== true)) {
      return res.status(403).json({ error: "Comments disabled", code: "comments_disabled" });
    }
    if (boundedDiscussion && String(text).trim().length > 2000) {
      return res.status(400).json({ error: "Write a shorter comment.", code: "comment_invalid" });
    }
    if (parentCommentId != null) {
      const { data: parent, error } = await supabase
        .from("rora_comments")
        .select("id, post_id, user_id, verse_subaccount_id, parent_comment_id, text, created_at")
        .eq("id", parentCommentId)
        .eq("post_id", postId)
        .maybeSingle();
      if (error) throw error;
      // Apply the same block/lifecycle/moderation filter as a discussion read.
      // A hidden or foreign parent must not be addressable by guessing its id.
      const visibleParent = parent && (await filterComments([parent], userId))[0];
      if (!visibleParent
        || (visibleParent._moderation?.moderationState && visibleParent._moderation.moderationState !== "visible")
        || (boundedDiscussion && parent.parent_comment_id != null)) {
        return res.status(404).json({ error: "Comment not found", code: "comment_not_found" });
      }
    }

    const operation = await requestOperation(req, userId, 'main_comment');
    const previous = await readOperationResult(operation);
    // Native work writes must reach the native authority/transaction. Main's
    // generic insertion cannot prove recipe activation or archive semantics.
    // Old receipts may still reconcile here; a new create must use the typed
    // Reader/Showcase route (the existing R7 clients already navigate there).
    if (boundedDiscussion && !previous) {
      return res.status(409).json({ error: "Use this work's native discussion endpoint.", code: "native_discussion_required" });
    }
    // VERSE-B6 owner Q5: a muted member can't add a comment or reply to this
    // Verse's posts from Main either. After the receipt read, so a comment
    // committed before the mute still answers its own retry.
    if (!previous) {
      const mute = await verseCommentMute(postMeta, userId);
      if (mute.muted) return res.status(403).json(verseCommentMutedBody(mute.until));
    }
    const comment = previous || await insertOperationRow('rora_comments', {
      post_id: postId, user_id: userId, verse_subaccount_id: subaccountId,
      text: String(text).trim(), parent_comment_id: parentCommentId || null,
    }, operation);
    if (!previous && !comment.operationReplayed && !parentCommentId) {
      await adjustPostCounterAfterCommit({ p_post_id: postId, p_column: "comment_count", p_delta: 1 });
    }

    if (!comment.operationReplayed) {
      // Response persona reads can fail after commit. Invoke the existing
      // write-time hook first: a later receipt replay must not skip moderation
      // that the first attempt never reached. Keep the existing replay guard.
      moderateComment({
        ...comment,
        user_id: userId,
        post_id: postId,
        verse_subaccount_id: subaccountId,
      }, postMeta.verse_type ? "verse" : "main").catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));
    }

    const user = req.session.user;
    const [projected] = await projectVerseComments({ post: postMeta, rows: [comment], viewerId: userId });

    if (!comment.operationReplayed) {
    // Inbox event (fire-and-forget)
    if (postMeta.user_id !== userId) {
      emitCommentCreated({
        commenterId: userId,
        commenterUsername: user.username,
        commenterPfp: user.pfp,
        postId,
        postType: postMeta.post_type,
        postAuthorId: postMeta.user_id,
        commentId: comment.id,
        commentPreview: String(text).trim(),
        parentCommentId: parentCommentId || null,
      }).catch((err) => logger.error({ err, context: 'inboxEmit' }, 'Inbox event emission failed'));
    }

    }

    return res.status(201).json(await withPostMutationCounts({ comment: projected }, postId, userId, req.viewerEligibility));
  } catch (err) {
    if (sendRecipeCompatibilityFailure(res, err)) return;
    const known = operationError(err);
    if (known) return res.status(known.status).json(known.body);
    logger.error({ err, context: 'createInteractionV2' }, 'Failed to create comment');
    return res.status(500).json({ error: "Failed to create comment" });
  }
}

// ─── Interactions Fetch (V2) ─────────────────────────────────

/**
 * VERSE-B6 owner Q5: `{ canComment, mutedUntil? }` for a Verse post, the same
 * gates the comment write applies: a seat in the post's Verse, the post's
 * comment setting (Reader works: discussion opted in), and the member mute.
 * If it can't be read, nothing is claimed (the write still enforces).
 */
async function verseCommentAccess(post, viewerId) {
  try {
    const metadata = parseMaybeJson(post.metadata) || {};
    const readerWork = metadata.reader?.kind === "work";
    const commentsOpen = metadata.allowComments !== false && !(readerWork && metadata.reader.discussionEnabled !== true);
    const [seat, mute] = await Promise.all([versePostParticipation(post, viewerId), verseCommentMute(post, viewerId)]);
    return {
      canComment: Boolean(seat.participant) && commentsOpen && !mute.muted,
      ...(mute.muted ? { mutedUntil: mute.until } : {}),
    };
  } catch (err) {
    logger.warn({ err, postId: post?.id, context: "verseCommentAccess" }, "Comment access could not be read");
    return {};
  }
}

/**
 * GET /rora/main/feed/posts/:postId/interactions
 *
 * Returns comments with subaccount display identity resolved.
 * Response: { interactions: [{ id, postId, text, createdAt, parentCommentId, userId, subaccountId, username, pfp }] }
 */
export async function getInteractionsV2(req, res) {
  try {
    const postId = parseInt(req.params.postId);
    if (!postId) return res.status(400).json({ error: "Missing postId" });

    const parent = await accessiblePostReference(postId, req.session.user.id);
    if (!parent) return res.status(404).json({ error: 'Post not found' });

    const { data: comments, error } = await supabase
      .from("rora_comments")
      .select("id, post_id, user_id, verse_subaccount_id, text, parent_comment_id, created_at, edited_at")
      .eq("post_id", postId)
      .order("created_at", { ascending: true });

    if (error) throw error;

    const rows = comments || [];
    // VERSE-B6 owner Q5: a Verse post's comment sheet learns whether this
    // viewer may comment, and until when a mute lasts. Main-native posts keep
    // their response exactly as before.
    const commentAccess = parent.verse_type != null ? await verseCommentAccess(parent, req.session.user.id) : {};
    if (rows.length === 0) return res.json({ interactions: [], ...commentAccess });

    const visible = await filterComments(rows, req.session.user.id);
    if (parent.verse_type != null) {
      const interactions = await projectVerseComments({ post: parent, rows: visible, viewerId: req.session.user.id });
      return res.json({ interactions, ...commentAccess });
    }
    // Main-native posts retain their own account identity contract.
    const userIds = [...new Set(visible.map(row => row.user_id))];
    const [{ data: users, error: userError }, { data: profiles, error: profileError }] = await Promise.all([
      supabase.from('rora').select('id, username').in('id', userIds),
      supabase.from('user_profiles').select('user_id, profile_picture').in('user_id', userIds),
    ]);
    if (userError) throw userError;
    if (profileError) throw profileError;
    const userMap = new Map((users || []).map(row => [row.id, row.username]));
    const pfpMap = new Map((profiles || []).map(row => [row.user_id, row.profile_picture]));
    const filtered = visible.map(row => ({
      id: row.id, postId: row.post_id, text: row.text, createdAt: row.created_at,
      editedAt: row.edited_at || null, parentCommentId: row.parent_comment_id,
      userId: row.user_id, subaccountId: null,
      username: userMap.get(row.user_id) || 'Unknown', pfp: pfpMap.get(row.user_id) || null,
      ...(row._moderation ? { _moderation: row._moderation } : {}),
    }));
    return res.json({ interactions: filtered });
  } catch (err) {
    logger.error({ err, context: 'getInteractionsV2' }, 'Failed to fetch interactions');
    return res.status(500).json({ error: "Failed to fetch interactions" });
  }
}

// ─── Internal Share ──────────────────────────────────────────

/**
 * POST /rora/main/feed/share
 *
 * Share content with a friend inside Rora Main.
 * Delivers one canonical Main message; native content stays access-bound.
 *
 * Body: { friendId, contentId, contentType, contentPreview?, navTarget? }
 * Response: { shared: true }
 */
export async function shareContent(req, res) {
  let phase = "precheck";
  let operation = null;
  let previous = null;
  const unavailable = () => res.status(410).json({ code: "operation_committed_unavailable", committed: true });
  const reject = (status, body) => previous ? unavailable() : res.status(status).json(body);
  try {
    const userId = req.session.user.id;
    const user = req.session.user;
    operation = await requestOperation(req, userId, "main_message");
    previous = await readOperationResult(operation);
    phase = previous ? "committed" : "prepare";
    if (!previous && await operationTombstoned(operation)) throw mediaError("operation_cancelled");
    const { friendId, threadId, contentId, contentType, contentPreview, navTarget, enterVerseUrl } = req.body;

    if ((!friendId && !threadId) || !contentId || !contentType) {
      return reject(400, { error: "A destination, contentId, and contentType are required" });
    }

    // Coerce IDs to numbers for DB queries (schema accepts strings but columns are bigint)
    const numericFriendId = friendId == null ? null : Number(friendId);
    const numericThreadId = threadId == null ? null : Number(threadId);
    const numericContentId = Number(contentId);
    const canonicalId = value => Number.isSafeInteger(Number(value)) && Number(value) > 0
      && (typeof value === "number" || (typeof value === "string" && /^[1-9]\d*$/.test(value)));

    if (friendId != null && !canonicalId(friendId)) {
      return reject(400, { error: "Invalid friendId" });
    }
    if (threadId != null && !canonicalId(threadId)) {
      return reject(400, { error: "Invalid threadId" });
    }
    if (!canonicalId(contentId)) return reject(400, { code: "invalid_share_content_id", error: "Invalid contentId" });

    const normalizedContentType = String(contentType || "").trim().toLowerCase();
    // MAIN-B5 C5-10.3: a profile may go to ANY Rora user whose own messaging
    // policy accepts the sender (the same rule a new DM follows), not only to
    // friends. Every other share keeps its friend-only rule.
    const isProfileShare = normalizedContentType === "profile";

    let thread = null;
    if (numericThreadId) {
      const membership = await getThreadForUser(userId, numericThreadId, { limit: 1 });
      if (!membership) return reject(404, { error: "Conversation not found" });
      if (membership.thread?.kind !== "group") {
        return reject(400, { error: "Use a friend destination for direct messages" });
      }
      thread = membership.thread;
    } else if (isProfileShare) {
      if (numericFriendId === Number(userId)) return reject(400, { error: "Choose someone else", code: "share_recipient_invalid" });
      if (await blockModel.isBlocked(userId, numericFriendId)) {
        return reject(403, { error: "Cannot send to this recipient", code: "blocked_user" });
      }
      const policy = await checkDirectMessagePolicy(numericFriendId, userId);
      if (!policy.allowed) {
        return reject(403, { error: policy.reason || "They are not accepting messages from you.", code: "dm_policy_blocked", policy: policy.policy });
      }
    } else {
      // A direct content send remains friend-only. Group destinations prove
      // authority through active thread membership above.
      const { data: friendship, error: friendErr } = await supabase
        .from("friends")
        .select("friend_id")
        .eq("user_id", userId)
        .eq("friend_id", numericFriendId)
        .maybeSingle();
      if (friendErr) throw friendErr;
      if (!friendship) return reject(403, { error: "Not friends with recipient", code: "share_recipient_not_friend" });
      if (await blockModel.isBlocked(userId, numericFriendId)) {
        return reject(403, { error: "Cannot send to this recipient", code: "blocked_user" });
      }
      // Delay creation until the source and every recipient have been authorized.
    }

    // Load content data for DM embed
    let postData = null;
    let boardData = null;
    let trackerData = null;
    let profileVerseData = null;
    let sourceVerseData = null;
    let sharedProfile = null;

    if (isProfileShare) {
      // The sender must be able to open the profile; a hidden (deleted, banned,
      // suspended) account is not shared. Answered as not found either way.
      const found = await getProfileForShare(String(numericContentId));
      const ownerId = Number(found?.user?.id);
      if (!found?.user || await isAccountHiddenForShare(ownerId)
        || !(await canViewUserProfile(userId, ownerId)).allowed) {
        return reject(404, { error: "Profile not found", code: "share_profile_unavailable" });
      }
      sharedProfile = found.user;
    } else if (normalizedContentType === "verse") {
      // MAIN-B5 C5-2.05: anyone who can see a Verse's card shares it, Rora's
      // own Verses included; the card is rebuilt for each reader (anonymous
      // Verses never name their owner).
      profileVerseData = (await loadVerseCard(numericContentId, userId))?.verse || null;
      if (!profileVerseData) {
        return reject(404, { error: "Verse not found" });
      }
      // 2.2.19k S1.4: an invite-only Verse has no share; its token invite is the only way in.
      const verseRefusal = await verseShareRefusal(numericContentId, { whole: true });
      if (verseRefusal) return reject(403, verseRefusal);
    } else if (normalizedContentType === "tracker") {
      // Tracker share — the contentId is the verse seat (subaccount) id.
      // Release 2.2.19 (owner item 8): a person shares only their own
      // persona's tracker, and the card reads the snapshot the tracker serves
      // (verse_tracker_snapshots), not the frozen acc_settings copy.
      if (Number.isFinite(numericContentId) && numericContentId > 0) {
        const { data, error: trackerErr } = await supabase
          .from("verse_sub_accounts")
          .select("id, user_id, versetype, profiledata, acc_settings, deactivated_at")
          .eq("id", numericContentId)
          .maybeSingle();

        if (trackerErr) throw trackerErr;
        trackerData = data;
      }
      if (!trackerData || Number(trackerData.user_id) !== Number(userId) || trackerData.deactivated_at) {
        return reject(404, { error: "Tracker not found", code: "share_tracker_unavailable" });
      }
    } else if (normalizedContentType === "board") {
      // Board share — load board details from verse_boards
      if (Number.isFinite(numericContentId) && numericContentId > 0) {
        const { data, error: boardErr } = await supabase
          .from("verse_boards")
          .select("id, name, description, display_image_url, cover_image_url, verse_type, is_private, item_count")
          .eq("id", numericContentId)
          .maybeSingle();

        if (boardErr) throw boardErr;
        boardData = data;
      }
    } else if (Number.isFinite(numericContentId) && numericContentId > 0) {
      // Post share — load post data from rora_posts
      const { data, error: postErr } = await supabase
        .from("rora_posts")
        .select("id, user_id, visibility, text_content, media, metadata, post_type, verse_type, verse_id, verse_subaccount_id, like_count, comment_count")
        .eq("id", numericContentId)
        .maybeSingle();

      if (postErr) throw postErr;
      postData = data;
    }

    if (
      normalizedContentType !== "verse"
      && normalizedContentType !== "tracker"
      && normalizedContentType !== "board"
      && !isProfileShare
      && !postData
    ) {
      return reject(404, { error: "Content not found" });
    }
    if (normalizedContentType === "tracker" && !trackerData) {
      return reject(404, { error: "Tracker not found" });
    }
    if (normalizedContentType === "board" && !boardData) {
      return reject(404, { error: "Board not found" });
    }
    // The sender must be able to read a post under Main's rule before anything
    // else is said about it: the Verse checks below answer 403, and a 403 would
    // confirm the post to someone the rule refuses.
    if (postData) {
      postData = await accessiblePostReference(postData.id, userId);
      if (!postData) return reject(404, { error: "Content not found" });
    }
    if (postData?.verse_type != null && numericThreadId) {
      return reject(400, { code: "share_friend_required", error: "Choose a current friend to share this Verse work" });
    }

    if (postData && Number.isInteger(Number(postData.verse_id)) && Number(postData.verse_id) > 0) {
      const { data: verseRow, error: verseError } = await supabase
        .from("verses")
        .select("verse_id, owner_user_id, slug, template_key, visibility, status, is_predefined, compiled_payload")
        .eq("verse_id", Number(postData.verse_id))
        .maybeSingle();
      if (verseError) throw verseError;
      if (!verseRow || verseRow.status !== "active") return reject(404, { error: "Content not found" });
      // 2.2.19k S1.4 (owner: "It should be impossible to send a post from an invite only server"): refused on the
      // server whatever the client offers. Messages already sent are not rewritten.
      const postRefusal = shareRefusal(verseRow, { recipeKey: verseRow.compiled_payload?.manifest?.recipe?.key || null });
      if (postRefusal) return reject(403, postRefusal);
      // Release 2.2.19c (owner: "i cant share saved posts in the saved section of someone elses profile"): a
      // predefined Verse (the Aesthetic Verse) is Rora's own and open to every account, and the sender's right to
      // read this post was decided just above (accessiblePostReference). getAccessibleVerseForShare is the profile
      // library's rule for a person's own Verses: it refuses every predefined Verse, so a post carrying one's
      // verse_id could never be shared (404 "Content not found"). A self-made Verse still needs it.
      const accessible = verseRow.is_predefined === true
        ? verseRow
        : await getAccessibleVerseForShare(verseRow.verse_id, userId);
      if (!accessible) return reject(404, { error: "Content not found" });
      sourceVerseData = verseRow;
    }

    const recipientUserIds = thread
      ? await messageSignalModel.directRecipients(thread.id, userId)
      : [numericFriendId];
    // A Verse share (contentType "verse") needs every recipient to be able to
    // see the Verse's card (C5-2.05: not its profile post; a recipient outside
    // the post's audience gets the anonymous card).
    const gatedVerseId = Number(profileVerseData?.verse_id || 0);
    if (Number.isInteger(gatedVerseId) && gatedVerseId > 0) {
      const recipientAccess = await Promise.all(
        recipientUserIds.map((recipientUserId) => loadVerseCard(gatedVerseId, recipientUserId))
      );
      if (recipientAccess.some((access) => !access)) {
        return reject(403, {
          error: "One or more recipients do not currently have access to this Verse",
          code: "share_recipient_verse_access_denied",
        });
      }
    }
    if (postData?.verse_type != null && !(await recipientsCanViewSharedVersePost(postData, [userId]))) {
      return reject(403, {
        error: "One or more recipients cannot currently view this Verse post",
        code: "share_recipient_post_access_denied",
      });
    }

    // A Main post a recipient may not read is not sent.
    if (postData && postData.verse_type == null) {
      for (const viewer of recipientUserIds) {
        if (!(await accessiblePostReference(postData.id, viewer))) return reject(404, { error: 'Content not found' });
      }
    }
    // MAIN-B5 C5-9.1: a Verse post goes to any current friend. Someone without
    // a seat receives a card for their position (a public Verse's join prompt,
    // or a locked invite-only card with nothing in it), built per viewer on
    // every read. A recipient who HOLDS a seat but may not read the post (held,
    // private author, blocked, mature for a minor) is still refused, as before.
    if (postData && postData.verse_type != null) {
      for (const viewer of recipientUserIds) {
        // C5-2.11.3: judged as the recipient will read it, in the DM.
        const position = (await sharedVersePostAccess([postData.id], viewer, { dmShared: true })).get(String(postData.id));
        if (!position || position.access === SHARED_POST_ACCESS.UNAVAILABLE) {
          if (position?.reason === "author_private") {
            return reject(403, {
              error: "One or more recipients cannot currently view this Verse post",
              code: "share_recipient_post_access_denied",
            });
          }
          return reject(404, { error: "Content not found" });
        }
      }
    }

    const trackerSnapshot = trackerData
      ? await servedTrackerSnapshot({ subaccountId: trackerData.id, verseType: trackerData.versetype, accSettings: trackerData.acc_settings })
      : null;
    // The fields an installed 2.2.18 app reads, from the same snapshot as the card.
    const trackerLegacy = trackerShareLegacyFields(trackerSnapshot);
    const sharedPostText = pickSharedPostText(postData, contentPreview);
    const sharedPostMedia = collectSharedPostMedia(postData?.media);
    const sourceManifest = sourceVerseData?.compiled_payload?.manifest || {};
    const sourceRecipeKey = String(sourceManifest?.recipe?.key || "").trim().toLowerCase() || null;
    const sourceDefaultSurface = String(sourceManifest?.runtime?.defaultSurface || "").trim() || null;
    const sourceFeedProfile = resolveJoinedVerseFeedProfile({
      recipeKey: sourceRecipeKey,
      verseKey: postData?.verse_type || null,
      isPredefined: sourceVerseData?.is_predefined === true,
    });
    const recipeContent = projectJoinedVerseRecipeContent(sourceRecipeKey, postData?.metadata);
    if (recipeContent?.archivedAt) {
      return reject(409, { error: "Archived content cannot be shared" });
    }
    if (
      sourceRecipeKey === "showcase_wall"
      && sourceVerseData?.verse_id
      && recipeContent?.coverResourceId
      && sharedPostMedia.length === 0
    ) {
      sharedPostMedia.push({
        url: memberWorkImagePath(sourceVerseData.verse_id, postData.id, recipeContent.coverResourceId),
        type: "image",
      });
    }
    const canonicalEnterVerseUrl = postData ? buildSharedPostRoute(postData, sourceVerseData)
      : safeInternalVersePath(enterVerseUrl) || safeInternalVersePath(navTarget?.enterVerseUrl) || null;
    if (postData?.verse_type != null && !canonicalEnterVerseUrl) {
      return reject(404, { error: "Content destination is unavailable", code: "share_content_unavailable" });
    }
    const canonicalNavTarget = postData
      ? {
          verseKey: sourceVerseData?.slug || postData?.verse_type || null,
          enterVerseUrl: canonicalEnterVerseUrl,
          params: {
            postId: postData.id,
            verseId: sourceVerseData?.verse_id || postData?.verse_id || null,
            slug: sourceVerseData?.slug || null,
            templateKey: sourceVerseData?.template_key || null,
            recipeKey: sourceRecipeKey,
            defaultSurface: sourceDefaultSurface,
          },
        }
      : navTarget || null;

    // The owner surface, from whichever copy is authoritative for this Verse.
    const verseSurface = effectiveBuilderSurface(profileVerseData);
    const sharedContentMeta = isProfileShare
      // A reference only: every read builds the card for its reader (C5-10.3).
      ? { contentId: String(sharedProfile.id), contentType: "profile", profileUserId: Number(sharedProfile.id) }
      : normalizedContentType === "verse"
      ? {
          contentId: String(contentId),
          contentType: "verse",
          source: "profile_verse_library",
          verseId: Number(profileVerseData?.verse_id),
          verseSlug: profileVerseData?.slug || navTarget?.slug || navTarget?.params?.slug || null,
          verseName: profileVerseData?.compiledName || verseSurface.name || profileVerseData?.slug || "Verse",
          heroImageUrl: verseSurface.showcase?.heroImageUrl || null,
          text: profileVerseData?.compiledName || verseSurface.name || profileVerseData?.slug || "Shared Verse",
          media: verseSurface.showcase?.heroImageUrl
            ? [{ url: verseSurface.showcase.heroImageUrl, type: "image" }]
            : null,
          navTarget: navTarget || null,
        }
      : normalizedContentType === "tracker"
      ? {
          contentId: String(contentId),
          contentType: "tracker",
          verseType: trackerData?.versetype || navTarget?.verseType || null,
          trackerLabel: trackerLegacy.trackerLabel,
          trackerStatus: trackerLegacy.trackerStatus,
          // 2.2.19: the card subset at send time; the app renders it through the tracker's own display.
          trackerCard: trackerCardSnapshot(trackerSnapshot),
          ownerName: trackerData?.profiledata?.name || trackerData?.profiledata?.displayName || null,
          ownerPfp: personaPicture(trackerData?.profiledata?.pfp || null),
          accent: trackerLegacy.accent,
          navTarget: navTarget || null,
        }
      : normalizedContentType === "board"
      ? {
          contentId: String(contentId),
          contentType: "board",
          verseType: boardData?.verse_type || navTarget?.verseType || null,
          boardName: boardData?.name || contentPreview || "Board",
          boardDescription: boardData?.description || null,
          displayImageUrl: boardData?.display_image_url || boardData?.cover_image_url || null,
          isPrivate: boardData?.is_private === true,
          itemCount: boardData?.item_count || 0,
          navTarget: navTarget || null,
        }
      : {
          contentId: String(contentId),
          contentType,
          source: postData?.verse_type ? "verse" : "main",
          postType: postData?.post_type || null,
          verseType: inferSharedPostVerseType({ postData, contentType, navTarget }),
          verseId: postData?.verse_id || null,
          authorUserId: postData?.user_id || null,
          authorSubaccountId: postData?.verse_subaccount_id || null,
          text: sharedPostText || null,
          media: sharedPostMedia.length > 0 ? sharedPostMedia : null,
          likeCount: postData?.like_count || 0,
          commentCount: postData?.comment_count || 0,
          verseSlug: sourceVerseData?.slug || null,
          recipeKey: sourceRecipeKey,
          defaultSurface: sourceDefaultSurface,
          contentKind: sourceFeedProfile?.contentKind || null,
          recipeContent: recipeContent || null,
          enterVerseUrl: canonicalEnterVerseUrl,
          navTarget: canonicalNavTarget,
        };

    const acknowledge = async (message, replayed = false, extra = {}) => {
      if (replayed) {
        const { ownerMainMessageView } = await import("./messagingService.js");
        const membership = await getThreadForUser(userId, message.thread_id || message.threadId, { limit: 1 });
        const current = membership && await findMessageForParticipant({ userId,
          threadId: message.thread_id || message.threadId, messageId: message.id });
        if (!current || !await ownerMainMessageView(userId, current)) return unavailable();
      }
      return res.json({ shared: true, committed: true, messageId: message.id,
        threadId: message.thread_id || message.threadId || thread?.id,
        deliveredToUserId: numericFriendId || null, ...(operation ? { operationId: operation.id } : {}), ...extra });
    };
    if (previous) return await acknowledge(previous, true);
    if (!thread) thread = await findOrCreateDirectThread(userId, numericFriendId);

    const messageBody = isProfileShare
      ? "Shared a profile with you."
      : postData
      ? "Shared a post with you."
      : normalizedContentType === "verse"
      ? contentPreview || `Shared ${sharedContentMeta.verseName} with you.`
      : normalizedContentType === "tracker"
      // 2.2.19 (owner item 7): always these words, whatever the preview says, so the DM list, the message island and
      // push previews all say it.
      ? TRACKER_SHARE_MESSAGE
      : normalizedContentType === "board"
      ? contentPreview || boardData?.name || "Shared a board with you."
      : contentPreview || sharedPostText || "Shared a post with you.";

    phase = "commit";
    const message = await addMessage({
      threadId: thread.id,
      senderUserId: userId,
      operation,
      body: messageBody,
      meta: {
        type: "shared_content",
        // The database's friend guard covers feed shares; a profile share is
        // governed by the recipient's messaging policy, checked above.
        ...(numericFriendId && !isProfileShare ? { feedShare: { recipientUserId: numericFriendId } } : {}),
        sharedContent: postData && postData.verse_type == null
          ? { contentId: String(postData.id), contentType: "post", source: "main" }
          : postData
          ? {
              // A message is a reference, not another durable copy of private
              // Verse content. Current authorized reads build the rich card.
              contentId: String(postData.id), contentType: "verse_post", source: "verse",
              postType: postData.post_type || null, verseType: postData.verse_type,
              verseId: sourceVerseData?.verse_id || postData.verse_id || null,
              verseSlug: sourceVerseData?.slug || null, recipeKey: sourceRecipeKey,
              defaultSurface: sourceDefaultSurface, contentKind: sourceFeedProfile?.contentKind || null,
              enterVerseUrl: canonicalEnterVerseUrl, navTarget: canonicalNavTarget,
            }
          : sharedContentMeta,
      },
    });

    phase = "committed";
    if (message.operationReplayed) return await acknowledge(message, true);
    moderateMainDm({ ...message, sender_id: userId }).catch((err) => logger.error(
      { err, context: "shareContent.moderation" }, "Shared message moderation failed"
    ));

    blockModel.filterRestrictorsOf(userId, recipientUserIds)
      .then(restrictors => {
        const restricted = new Set(restrictors.map(Number));
        return messageSignalModel.signalUnread({
          recipientUserIds: recipientUserIds.filter(id => !restricted.has(Number(id))),
          source: messageSignalModel.SIGNAL_SOURCES.DIRECT,
          threadId: thread.id,
        });
      })
      .catch((signalError) => logger.error(
        { err: signalError, context: "shareContent.signal", threadId: thread.id },
        "Shared content unread signal fan-out failed"
      ));

    // Persist the share. 2.2.19n S7 (owner: "they always stay linked"): the count is written before the answer so
    // the answer can carry the post's fresh shareCount (null when it could not be read; the client keeps its own).
    let shareExtra = {};
    if (postData) {
      const [shareRow, increment] = await Promise.allSettled([
        supabase.from("rora_post_shares").insert({ post_id: postData.id, user_id: userId }),
        supabase.rpc("increment_share_count", { p_post_id: postData.id }),
      ]);
      const failure = [shareRow, increment].find((r) => r.status === "rejected" || r.value?.error);
      if (failure) logger.error({ err: failure.reason || failure.value?.error, context: 'shareContent.persist' }, 'Share tracking failed');
      if (increment.status === "fulfilled" && !increment.value?.error) signalVersePostStats(postData.id);
      shareExtra = { shareCount: increment.status === "fulfilled" && !increment.value?.error ? await readPostShareCount(postData.id) : null };
    }
    if (profileVerseData) {
      recordProfileVerseShare({
        verseId: profileVerseData.verse_id,
        userId,
        channel: "internal",
        recipientUserId: numericFriendId || null,
      }).catch((err) => logger.error({ err, context: "shareContent.profileVersePersist" }, "Profile Verse share tracking failed"));
    }

    // Preserve non-post legacy notifications. Verse post activity stays in
    // its native system; the committed DM has its own delivery notification.
    const sharerIdentity = numericFriendId && !postData?.verse_type && !isProfileShare ? {
      sharerId: userId,
      sharerUsername: user.username,
      sharerPfp: user.pfp,
      sharerDisplayName: user.name || user.username,
      recipientId: numericFriendId,
    } : null;
    const shareEvent = sharerIdentity && profileVerseData
      ? (profileVerseData.owner_user_id == null ? null : emitVersePostShared({
          ...sharerIdentity,
          verseId: profileVerseData.verse_id,
          verseSlug: profileVerseData.slug,
          verseName: profileVerseData.compiledName
            || effectiveBuilderSurface(profileVerseData).name
            || profileVerseData.slug,
          ownerUserId: profileVerseData.owner_user_id,
        }))
      : sharerIdentity ? emitContentShared({
          ...sharerIdentity,
          contentId: String(contentId),
          contentType,
          contentPreview: normalizedContentType === "tracker" ? TRACKER_SHARE_MESSAGE : (contentPreview || null),
          navTarget: canonicalNavTarget || navTarget || null,
        }) : null;
    shareEvent?.catch((err) => logger.error({ err, context: 'inboxEmit' }, 'Inbox event emission failed'));

    return await acknowledge(message, false, shareExtra);
  } catch (err) {
    const known = operationError(err);
    if (known) return res.status(known.status).json(known.body);
    const text = String(err?.message || "");
    if (/blocked_contact|share_recipient_not_friend|share_recipient_unavailable/.test(text)) {
      return reject(403, { code: text.includes("blocked_contact") ? "blocked_user" : text.includes("share_recipient_not_friend") ? "share_recipient_not_friend" : "share_recipient_unavailable",
        error: "This recipient is no longer available for sharing" });
    }
    if (phase === "committed") return sendMediaError(res, mediaError("outcome_unknown"));
    const typed = phase === "commit" ? classifyCommitError(err).typed : classifyPrecommitError(err);
    if (typed) return sendMediaError(res, typed);
    logger.error({ err, context: 'shareContent' }, 'Failed to share content');
    if (!res.headersSent) {
      return res.status(500).json({ error: "Failed to share content" });
    }
  }
}

const EXTERNAL_SHARE_DEDUPE_SECONDS = 600;

/** A post's share count as every engagement read shows it (post_engagement_v1 reads this column), or null. */
async function readPostShareCount(postId) {
  try {
    const { data, error } = await supabase.from("rora_posts").select("share_count").eq("id", postId).maybeSingle();
    if (error || !data) return null;
    const n = Number(data.share_count);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return null;
  }
}

/**
 * POST /rora/main/feed/share/external
 *
 * Increment the persisted share counter when a user performs a real outbound
 * share action (copy link, X, Reddit, email, Discord copy) from the share
 * sheet. This does not run when the sheet merely opens.
 *
 * Body: { contentId, contentType, channel? }
 * Response: { tracked: true, shareCount } for a post; { tracked: false, deduped: true, shareCount } for a repeat of the
 * same person, post and channel within 10 minutes (2.2.19n S7.1); { tracked: true } for a whole Verse.
 */
export async function trackExternalShare(req, res) {
  try {
    const userId = Number(req.session?.user?.id || 0);
    const numericContentId = Number(req.body?.contentId);
    const contentType = String(req.body?.contentType || "").trim().toLowerCase();
    const channel = String(req.body?.channel || "").trim().toLowerCase() || null;

    if (!Number.isFinite(userId) || userId <= 0) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    if (!Number.isFinite(numericContentId) || numericContentId <= 0) {
      return res.status(400).json({ error: "Invalid contentId" });
    }
    if (contentType === "verse") {
      // MAIN-B5 C5-2.08.5: each external tap on a Verse card or profile post
      // adds one share; anyone who can see the card may share it.
      const verse = (await loadVerseCard(numericContentId, userId))?.verse || null;
      if (!verse) return res.status(404).json({ error: "Verse not found" });
      // 2.2.19k S1.4: an invite-only Verse offers no share, so none is counted.
      const verseRefusal = await verseShareRefusal(numericContentId, { whole: true });
      if (verseRefusal) return res.status(403).json(verseRefusal);
      await recordProfileVerseShare({
        verseId: numericContentId,
        userId,
        channel: channel || "external",
      });
      return res.json({ tracked: true });
    }

    if (contentType !== "post" && contentType !== "verse-post") {
      return res.status(400).json({ error: "Unsupported contentType" });
    }

    let postQuery = supabase
      .from("rora_posts")
      .select("id, verse_id")
      .eq("id", numericContentId)
      .limit(1)
      .maybeSingle();

    if (contentType === "post") {
      postQuery = postQuery.is("verse_type", null);
    } else {
      postQuery = postQuery.not("verse_type", "is", null);
    }

    const { data: postRow, error: postErr } = await postQuery;
    if (postErr) {
      logger.error({ err: postErr, context: "trackExternalShare.lookup", contentId: numericContentId, contentType, channel }, "External share lookup failed");
      return res.status(500).json({ error: "Failed to record external share" });
    }
    if (!postRow?.id) {
      return res.status(404).json({ error: "Content not found" });
    }

    if (contentType === 'post' && !(await accessiblePostReference(numericContentId, null))) {
      return res.status(404).json({ error: 'Content not found' });
    }
    // 2.2.19k: a Verse post is counted only for a sender who may read it (it used to check existence only), and never
    // for a post of an invite-only Verse (S1.4).
    if (contentType === 'verse-post') {
      if (!(await accessiblePostReference(numericContentId, userId))) return res.status(404).json({ error: 'Content not found' });
      const postRefusal = await verseShareRefusal(postRow.verse_id);
      if (postRefusal) return res.status(403).json(postRefusal);
    }

    // 2.2.19n S7.1: one count per person, post and channel in 10 minutes, so repeated Copy taps don't inflate it. A
    // repeat answers tracked:false with the current count (the client shows that number).
    const dedupeKey = `share-external:${userId}:${numericContentId}:${channel || "external"}`;
    const first = await rateLimitKeyed({ key: dedupeKey, windowSec: EXTERNAL_SHARE_DEDUPE_SECONDS, limit: 1 });
    if (!first.allowed) return res.json({ tracked: false, deduped: true, shareCount: await readPostShareCount(numericContentId) });

    const { error: incrementError } = await supabase.rpc("increment_share_count", { p_post_id: numericContentId });
    if (incrementError) {
      await resetRateLimitKey({ key: dedupeKey }).catch(() => {});
      logger.error({ err: incrementError, context: "trackExternalShare.increment", contentId: numericContentId, contentType, channel }, "External share increment failed");
      return res.status(500).json({ error: "Failed to record external share" });
    }

    signalVersePostStats(numericContentId);
    return res.json({ tracked: true, shareCount: await readPostShareCount(numericContentId) });
  } catch (err) {
    logger.error({ err, context: "trackExternalShare" }, "Failed to record external share");
    return res.status(500).json({ error: "Failed to record external share" });
  }
}
