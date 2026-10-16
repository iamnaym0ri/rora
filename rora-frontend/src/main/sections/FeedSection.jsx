import useServiceReadRecovery from "../../platform/useServiceReadRecovery.js";
import { useDurableDraft } from '../../platform/useDurableDraft.js';
import { useReliableAction } from '../../platform/useReliableAction.js';
import RecoveryActions from '../../platform/RecoveryActions.jsx';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import useDismissLayer from "../../platform/useDismissLayer.js";
import { createPacketActionVersions, preserveNewerPacketActions, reconcilePacketAction } from "../feed/packetReconciliation.js";
import ProtectedVideo from "../../components/media/ProtectedVideo.jsx";
import ProtectedImage from "../../components/media/ProtectedImage.jsx";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toLayoutLength } from "../../displayScale/displayScale.js";
import { createPortal } from "react-dom";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flag,
  Heart,
  Loader2,
  MessageCircle,
  Send,
  Settings,
  Settings2,
  Share2,
  UsersRound,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { confirmRora } from "../../platform/confirmRora.js";
import { exitMs } from "../../platform/motionPreference.js";
import MainCommentsSheet from "../feed/MainCommentsSheet.jsx";
import { RecipeActions } from "../components/renderers/RecipePacketCards.jsx";
import { readFriendsReturn, rememberFriendsReturn, forgetFriendsReturn } from "../feed/friendsReturn.js";
import { createFriendsScrollRestore } from "../feed/friendsScrollRestore.js";
import VerseName from "../feed/VerseName.jsx";
import useVersePresentation from "../feed/useVersePresentation.js";
import { useLocation, useNavigate } from "react-router";
import axios from "../../axios.jsx";
import LoadingState from "../../components/LoadingState.jsx";
import MentionRichText from "../components/MentionRichText.jsx";
import { useUserModeration } from "../moderation/userModerationContext.js";
import { REPORT_SUBJECT_TYPES } from "../moderation/reportCatalog.js";
import MainSurfaceModal from "../components/MainSurfaceModal.jsx";
import PostMoreMenu from "../components/PostMoreMenu.jsx";
import ShareSheetModal from "../components/ShareSheetModal.jsx";
import { normalizeAvatarSource } from "../utils/profileDefaults.js";
import { buildSavePayload } from "../contracts/contentPacket.js";
import { RENDERER_COMPONENTS, resolveRenderer } from "../contracts/rendererRegistry.js";
import {
  buildJoinedVerseBundles,
  getPacketFeedPresentation,
  getPacketVerseIdentity,
} from "../feed/joinedVerseBundles.js";
import useBodyScrollLock from "../mobile/useBodyScrollLock.js";
import { MobileBottomSheet, MobileOverlayLayer } from "../mobile/MobileOverlayPrimitives.jsx";
import useModalFocus from "../mobile/useModalFocus.js";
import useMobileViewport from "../mobile/useMobileViewport.js";
import SupportQuickActionButtons from "../support/SupportQuickActionButtons.jsx";
import { MAIN_TABLET_MEDIA_QUERY } from "../utils/tabletMedia.js";
import { formatShortDate, getVerseMeta, mergeVerseMetadata } from "../utils/verseVisuals.js";
import { getSafeNavigationTarget, toClientPath } from "../utils/safeNavigation.js";
import { useDoubleTapAction } from "../../utils/useDoubleTapAction.js";
import { isTextEntry } from "../../components/threadActions/menuFocus.js";
import { useMain } from "../useMain.js";
import { emitVerseEnter } from "../verses/verseEvents.js";
import { resolveMediaUrl } from "../../blocks/features/showcase/showcaseMedia.js";
import {
  buildDeepLinkOrigin,
  deepLinkDestinationState,
  DEEP_LINK_RESTORE_STATE_KEY,
  rememberDeepLinkOrigin,
} from "../utils/deepLinkReturn.js";

const FEED_LIMIT = 30;
const packetActionFlights = new Set();
nativeSessionBoundary.onReset(() => packetActionFlights.clear());
const TRAPDOOR_CLOSE_MS = 340;
const FEED_AUTO_LOAD_END_THRESHOLD = 280;
const APPEALABLE_MODERATION_STATES = new Set(["soft_hidden", "quarantined", "removed"]);
const RECIPE_NATIVE_RENDERERS = new Set([
  "ReaderWorkCard",
  "ShowcaseWorkCard",
  "CollectionAtlasEntryCard",
  "DiscoveryLoopSignalCard",
]);

// A comment's "Confirm delete" replaces the Delete button that asked for it,
// and focus on the removed button would fall to <body> with nothing said.
// The confirmation takes focus as it appears (a stable callback ref, so React
// calls it only then), unless someone is typing: that would drop the
// keyboard.
function focusConfirmation(node) {
  if (!node || typeof document === "undefined" || isTextEntry(document.activeElement)) return;
  node.focus({ preventScroll: true });
}

// Cancel swaps the confirmation back to Delete; focus follows it there if it
// fell to <body> on the way.
function focusDeleteAfterCancel(cancelButton) {
  const actions = cancelButton?.parentElement;
  if (!actions || typeof window === "undefined") return;
  window.requestAnimationFrame(() => {
    const active = document.activeElement;
    if (active && active !== document.body) return;
    actions.querySelector("button.is-danger")?.focus({ preventScroll: true });
  });
}

function renderFeedFocusOverlay(content) {
  if (typeof document === "undefined") return content;
  return createPortal(
    content,
    document.querySelector(".main-shell-root") || document.body
  );
}

function logFriendsCornerDebug(method, ...args) {
  if (!import.meta.env.DEV) return;
  console[method](...args);
}

function dedupePackets(rows = []) {
  const seen = new Set();
  const result = [];
  for (const row of rows) {
    const key = String(row?.packetId || "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(row);
  }
  return result;
}

function feedAnchorId(kind, value) {
  const key = String(value || "").trim().replace(/[^a-zA-Z0-9_-]+/g, "-");
  return key ? `main-feed-${kind}-${key}` : "";
}

function dedupeFriendVerses(rows = []) {
  const seen = new Set();
  const result = [];
  for (const row of rows) {
    const key = String(row?.verseId || row?.versePostId || "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(row);
  }
  return result;
}

function dedupeUsersById(rows = []) {
  const seen = new Set();
  const result = [];
  for (const row of rows) {
    const id = Number(row?.userId);
    if (!Number.isFinite(id) || id <= 0 || seen.has(id)) continue;
    seen.add(id);
    result.push(row);
  }
  return result;
}

function patchPacketLiked(packet, liked, likeCount) {
  const actions = Array.isArray(packet?.payload?.actions) ? packet.payload.actions : [];
  return {
    ...packet,
    payload: {
      ...(packet.payload || {}),
      stats: { ...(packet.payload?.stats || {}), likeCount },
      actions: actions.map((action) => (
        action.key === "like" ? { ...action, active: !!liked } : action
      )),
    },
  };
}

function patchPacketSaved(packet, saved) {
  const actions = Array.isArray(packet?.payload?.actions) ? packet.payload.actions : [];
  return {
    ...packet,
    meta: { ...(packet.meta || {}), isSaved: !!saved },
    payload: {
      ...(packet.payload || {}),
      actions: actions.map((action) => (
        action.key === "save"
          ? { ...action, active: !!saved, label: saved ? "Unsave" : "Save" }
          : action
      )),
    },
  };
}

function getPacketAction(packet, key) {
  const actions = Array.isArray(packet?.payload?.actions) ? packet.payload.actions : [];
  return actions.find((action) => String(action?.key || "").toLowerCase() === String(key || "").toLowerCase()) || null;
}

function isVideoMedia(item = {}) {
  if (String(item?.kind || "").toLowerCase() === "video") return true;
  const url = String(item?.url || "").toLowerCase();
  return /(\.mp4|\.webm|\.ogg|\.mov|\.m4v)(\?|#|$)/i.test(url);
}

function normalizeMediaItem(raw, index = 0) {
  if (!raw || typeof raw !== "object") {
    return { key: `media-${index}`, kind: "image", url: "" };
  }
  const url = resolveMediaUrl(String(raw.url || raw.src || "").trim());
  const kind = String(raw.kind || raw.type || "image").toLowerCase() === "video" ? "video" : "image";
  return {
    key: `media-${index}-${url || "empty"}`,
    kind,
    url,
    width: Number(raw.w || raw.width || 0) || null,
    height: Number(raw.h || raw.height || 0) || null,
  };
}

function normalizeCommentRow(row) {
  const rawId = row?.id ?? row?.commentId ?? `comment-${Math.random().toString(16).slice(2)}`;
  const parentRaw = row?.parentCommentId ?? row?.parent_comment_id ?? row?.parentId ?? null;
  const userId = Number(row?.userId ?? row?.user_id ?? row?.user?.userId ?? 0);
  return {
    id: String(rawId),
    text: String(row?.text || "").trim(),
    createdAt: row?.createdAt || row?.created_at || new Date().toISOString(),
    editedAt: row?.editedAt || row?.edited_at || null,
    parentCommentId: parentRaw == null || parentRaw === "" ? null : String(parentRaw),
    userId: Number.isFinite(userId) ? userId : null,
    username: String(row?.username || row?.user?.username || "user").replace(/^@/, ""),
    pfp: String(row?.pfp || row?.profilePicture || row?.user?.pfp || ""),
  };
}

function buildCommentTree(comments = []) {
  const parents = [];
  const repliesByParent = {};
  for (const raw of comments) {
    const row = normalizeCommentRow(raw);
    if (!row.text) continue;
    if (!row.parentCommentId) {
      parents.push(row);
      continue;
    }
    if (!repliesByParent[row.parentCommentId]) repliesByParent[row.parentCommentId] = [];
    repliesByParent[row.parentCommentId].push(row);
  }

  const byDate = (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
  parents.sort(byDate);
  for (const key of Object.keys(repliesByParent)) repliesByParent[key].sort(byDate);

  return { parents, repliesByParent };
}

function deriveInteractionEndpoints(packet) {
  const postId = packet?.content?.contentId;
  const commentAction = getPacketAction(packet, "comment");
  const postEndpoint = String(commentAction?.endpoint || (postId ? `/rora/main/feed/posts/${postId}/interaction` : "")).trim();
  if (!postEndpoint) return { postEndpoint: "", getEndpoint: "" };

  const explicitGet = String(
    commentAction?.readEndpoint
    || commentAction?.read_endpoint
    || commentAction?.fetchEndpoint
    || commentAction?.getEndpoint
    || ""
  ).trim();

  if (explicitGet) return { postEndpoint, getEndpoint: explicitGet };
  if (postEndpoint.endsWith("/interactions")) return { postEndpoint, getEndpoint: postEndpoint };
  if (postEndpoint.endsWith("/interaction")) return { postEndpoint, getEndpoint: `${postEndpoint}s` };

  return {
    postEndpoint,
    getEndpoint: postId ? `/rora/main/feed/posts/${postId}/interactions` : "",
  };
}

function isTileEligible(packet) {
  const mp = packet?.payload?.mediaPresentation;
  if (!mp || typeof mp !== "object") return false;
  const kind = String(mp.contentKind || "").toLowerCase();
  if (!["image", "slideshow"].includes(kind)) return false;
  const mediaItems = Array.isArray(mp.mediaItems) ? mp.mediaItems : [];
  return mediaItems.length > 0;
}

function formatCount(value) {
  const count = Number(value || 0);
  if (!Number.isFinite(count) || count <= 0) return "0";
  if (count >= 1000000) return `${(count / 1000000).toFixed(1).replace(".0", "")}M`;
  if (count >= 1000) return `${(count / 1000).toFixed(1).replace(".0", "")}K`;
  return String(Math.round(count));
}

function normalizeVerseKey(raw) {
  const key = String(raw || "").trim().toLowerCase();
  return key === "aesthetic" ? "aesthetics" : key;
}

function resolvePacketVerseKey(packet) {
  return normalizeVerseKey(packet?.nav?.verseKey || packet?.verse?.verseKey || packet?.verseKey || packet?.verse_type);
}

function resolveVerseBadgeDecor(verseKey) {
  const key = normalizeVerseKey(verseKey);
  if (key === "aesthetics" || key === "aesthetic") return "✦";
  if (key === "anime") return "✿";
  if (key === "tech") return "⚙";
  if (key === "car") return "⚡";
  return "✦";
}

function resolveAppealMeta(packet, viewerUserId) {
  const moderation = packet?.moderation;
  const moderationState = String(moderation?.moderationState || "").toLowerCase();
  const ownerUserId = Number(packet?.meta?.authorUserId ?? packet?.content?.authorUserId ?? 0);
  const viewerId = Number(viewerUserId || 0);

  if (!APPEALABLE_MODERATION_STATES.has(moderationState)) return null;
  if (!viewerId || !ownerUserId || viewerId !== ownerUserId) return null;

  const target = moderation?.reportTarget && typeof moderation.reportTarget === "object" ? moderation.reportTarget : {};
  const subjectType = String(target.subject_type || packet?.content?.contentType || "").trim();
  const subjectId = String(target.subject_id || packet?.content?.contentId || "").trim();
  if (!subjectType || !subjectId) return null;

  return {
    key: `${subjectType}:${subjectId}`,
    subjectType,
    subjectId,
    moderationState,
    reasonCodes: moderation?.removalReasonCode ? [moderation.removalReasonCode] : [],
    subaccountId: packet?.content?.subaccountId || null,
  };
}

function PacketModerationNotice({ appealMeta, onAppeal }) {
  const stateLabel = String(appealMeta?.moderationState || "").replace(/_/g, " ");
  return (
    <div className="main-feed-moderation-notice">
      <div>
        <strong>Moderated content</strong>
        <p>This post is currently {stateLabel}. You can submit one appeal for review.</p>
      </div>
      <button type="button" onClick={onAppeal}>Appeal this decision</button>
    </div>
  );
}

function normalizeFriendRow(row = {}) {
  const userId = Number(row?.userId ?? row?.friend_id ?? row?.friendId ?? row?.id ?? 0);
  if (!Number.isFinite(userId) || userId <= 0) return null;

  const username = String(row?.username || row?.handle || "").replace(/^@/, "").trim();
  const displayName = String(
    row?.displayName
    || row?.name
    || row?.display_name
    || username
    || `User ${userId}`
  ).trim();

  return {
    userId,
    username,
    displayName,
    profilePicture: String(row?.profilePicture || row?.pfp || row?.avatar || ""),
    presenceStatus: String(row?.presenceStatus || row?.status || "offline").toLowerCase(),
    unseenCount: Number(row?.unseenCount || 0) || 0,
    latestActivity: row?.latestActivity || null,
    recentVerses: Array.isArray(row?.recentVerses) ? dedupeFriendVerses(row.recentVerses).slice(0, 2) : [],
    hasVersePosts: row?.hasVersePosts === true,
  };
}

function buildShareTargetsFromFriendsCorner(rows = []) {
  return dedupeUsersById(
    (rows || []).map((row) => {
      const normalized = normalizeFriendRow(row);
      if (!normalized) return null;
      return {
        userId: normalized.userId,
        username: normalized.username,
        displayName: normalized.displayName,
        profilePicture: normalized.profilePicture,
      };
    }).filter(Boolean)
  );
}

function MediaCell({ item, alt = "Verse media", maxHeightClass = "", onLoad, forceHeight }) {
  if (!item?.url) {
    return <div className="main-media-empty-cell" />;
  }

  const forcedStyle = forceHeight ? { height: forceHeight, objectFit: "cover" } : undefined;
  // Reserve the picture's box from the intrinsic size the payload recorded, so
  // the stream does not jump as each card decodes. A forced height already
  // fixes the box, so it wins.
  const reserved = !forceHeight && item.width > 0 && item.height > 0 ? `${item.width} / ${item.height}` : undefined;

  if (isVideoMedia(item)) {
    return (
      <ProtectedVideo
        src={item.url}
        className={`main-media-asset ${maxHeightClass}`.trim()}
        style={forcedStyle}
        aspectRatio={reserved}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        onLoadedMetadata={onLoad}
      />
    );
  }

  return (
    <ProtectedImage
      src={item.url}
      alt={alt}
      className={`main-media-asset ${maxHeightClass}`.trim()}
      style={forcedStyle}
      aspectRatio={reserved}
      loading="lazy"
      onLoad={onLoad}
    />
  );
}

function FeedShareModal({
  open,
  packet,
  friends,
  loading,
  error,
  sharingFriendId,
  onClose,
  onShare,
}) {
  if (!open || !packet) return null;

  return (
    <div className="main-feed-share-overlay" role="dialog" aria-modal="true" onMouseDown={onClose}>
      <div className="main-feed-share-card" onMouseDown={(event) => event.stopPropagation()}>
        <header className="main-feed-share-head">
          <div>
            <h3>Share To Friend</h3>
            <p>Select a friend to deliver this post in Rora Main.</p>
          </div>
          <button type="button" className="main-feed-share-close" onClick={onClose} aria-label="Close share modal">
            x
          </button>
        </header>

        {loading ? (
          <div className="main-empty-state">
            <LoadingState />
          </div>
        ) : error ? (
          <div className="main-empty-state is-error">
            <p>{error}</p>
          </div>
        ) : friends.length === 0 ? (
          <div className="main-empty-state">
            <p>No friends available to share with.</p>
          </div>
        ) : (
          <div className="main-feed-share-list">
            {friends.map((friend) => (
              <button
                key={`share-friend-${friend.userId}`}
                type="button"
                className="main-feed-share-row"
                onClick={() => onShare(friend.userId)}
                disabled={sharingFriendId === friend.userId}
              >
                <span className="main-feed-share-row-left">
                  {friend.profilePicture ? (
                    <img src={friend.profilePicture} alt={friend.username || "friend"} />
                  ) : (
                    <span className="main-feed-share-avatar-fallback">
                      {String(friend.displayName || friend.username || "F").charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span>
                    <strong>{friend.displayName || friend.username || "Friend"}</strong>
                    <small>@{friend.username || "user"}</small>
                  </span>
                </span>
                {sharingFriendId === friend.userId ? (
                  <Loader2 size={14} className="spin" />
                ) : (
                  <Send size={14} />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function compactCommentReply(value) { return value ? { id: value.id, username: value.username } : null; }

function JoinedVerseMediaTile({
  packet,
  meta,
  shareIncrement = 0,
  enableDoubleTapLike = false,
  onOpenAuthorProfile,
  canOpenCommentProfile,
  onOpenCommentProfile,
  onMentionClick,
  onToggleSave,
  onOpenShare,
  onEnterVerse,
  onOpenOverlay,
  onOpenComments,
  onTogglePacketLike,
  onLikeChanged,
  viewerUserId,
  mobileMode = false,
}) {
  const likeAction = getPacketAction(packet, "like");
  const { postEndpoint: commentPostEndpoint, getEndpoint: commentGetEndpoint } = deriveInteractionEndpoints(packet);

  /**
   * Reporting a post or a comment, from the post or the comment.
   *
   * The report endpoint has accepted `post` and `comment` subjects since it
   * was written, and `reportCatalog` has had copy for both — but nothing in
   * Rora Main ever called it with either. Reporting was reachable only from a
   * profile and from a DM counterpart, which means the answer to "this
   * specific post is abusive" was "go and report the person". Both stores
   * require reporting the CONTENT as well as the account.
   *
   * The ids are the ones the moderation normalizer resolves: a packet's
   * `content.contentId` is the `rora_posts` row it was built from, and a
   * comment's id is its `rora_comments` row. Filing against the wrong pair is
   * worse than not offering the button, so a packet that cannot produce a
   * numeric content id does not get one.
   */
  const { openReport } = useUserModeration();
  const reportPostId = Number(packet?.content?.contentId);
  const postAuthorUserId = Number(packet?.meta?.authorUserId ?? packet?.content?.authorUserId ?? 0);
  const reportOrigin = packet?.content?.verseType ? "verse" : "main";
  const canReportPost = Number.isFinite(reportPostId) && reportPostId > 0
    && (!viewerUserId || Number(viewerUserId) !== postAuthorUserId);

  const reportSubject = useCallback((subjectType, subjectId, person) => openReport({
    subjectType,
    subjectId,
    originArchitecture: reportOrigin,
    verseType: packet?.content?.verseType || null,
    subaccountId: packet?.content?.subaccountId || null,
    userId: person?.userId ?? null,
    username: person?.username || null,
    displayName: person?.username || null,
  }), [openReport, reportOrigin, packet?.content?.verseType, packet?.content?.subaccountId]);

  const mediaPresentation = packet?.payload?.mediaPresentation || {};
  const mediaItems = Array.isArray(mediaPresentation?.mediaItems)
    ? mediaPresentation.mediaItems.map((item, index) => normalizeMediaItem(item, index))
    : [];

  const initialLikeCount = Number(packet?.payload?.stats?.likeCount || 0);
  const initialCommentCount = Number(packet?.payload?.stats?.commentCount || 0);
  const initialShareCount = Number(packet?.payload?.stats?.shareCount || 0);
  const likeHasActive = likeAction && Object.prototype.hasOwnProperty.call(likeAction, "active");
  const initialLiked = likeHasActive ? !!likeAction?.active : false;

  const [likedByMe, setLikedByMe] = useState(initialLiked);
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  const [commentCount, setCommentCount] = useState(initialCommentCount);
  const [likePending, setLikePending] = useState(false);
  const [likeBurstKey, setLikeBurstKey] = useState(0);

  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [commentsError, setCommentsError] = useState("");
  const [commentsRows, setCommentsRows] = useState([]);
  const commentScope = `comment:${commentPostEndpoint || packet?.packetId}`;
  const [draftText, setDraftText, commentDraft] = useDurableDraft(commentScope, '', { accountId: viewerUserId });
  const commentScopeRef = useRef(commentScope);
  commentScopeRef.current = commentScope;
  const reliableComment = useReliableAction(commentScope, 'main_comment', commentPostEndpoint, viewerUserId);
  const supportsReliableComment = /^\/rora\/main\/(?:feed\/posts|posts|content)\/[^/]+\/interaction$/.test(commentPostEndpoint || '');
  const [postingComment, setPostingComment] = useState(false);
  const [replyTarget, setReplyTarget] = useDurableDraft(`${commentScope}:reply`, null, { accountId: viewerUserId, encode: compactCommentReply });
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [commentEditDraft, setCommentEditDraft] = useState("");
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState(null);
  const [mutatingCommentId, setMutatingCommentId] = useState(null);

  // Swipe-down-to-close for the phone comments sheet. Drag is captured on the
  // handle + header only (never the scrollable list), mirroring MobileBottomSheet.
  const commentsDragRef = useRef(null);
  const [commentsDragY, setCommentsDragY] = useState(0);
  const [commentsDragging, setCommentsDragging] = useState(false);
  const commentsGrabHandlers = mobileMode
    ? {
        onTouchStart: (event) => {
          const y = event.touches[0]?.clientY ?? 0;
          commentsDragRef.current = { startY: y, lastY: y };
          setCommentsDragging(true);
        },
        onTouchMove: (event) => {
          if (!commentsDragRef.current) return;
          const y = event.touches[0]?.clientY ?? 0;
          commentsDragRef.current.lastY = y;
          const delta = y - commentsDragRef.current.startY;
          setCommentsDragY(delta > 0 ? delta : delta * 0.16);
        },
        onTouchEnd: () => {
          if (!commentsDragRef.current) return;
          const delta = commentsDragRef.current.lastY - commentsDragRef.current.startY;
          commentsDragRef.current = null;
          setCommentsDragging(false);
          setCommentsDragY(0);
          if (delta > 96) setCommentsOpen(false);
        },
        onTouchCancel: () => {
          commentsDragRef.current = null;
          setCommentsDragging(false);
          setCommentsDragY(0);
        },
      }
    : {};
  // Android's Back closes the comments, as it closes the app's other sheets.
  // It used to leave the Feed for the previous section instead.
  useDismissLayer(mobileMode && commentsOpen, () => setCommentsOpen(false));
  // On a phone the comments are a sheet over the whole app: a dialog to screen
  // readers too, with the shared modal contract (the app behind is inert, focus
  // moves in and comes back to the comment button, Escape closes). It is a
  // dialog only while open: the closed sheet stays mounted, and marked modal it
  // took Android's Back from every screen. The iPhone has no Back button, so
  // the sheet also carries a close control that only screen readers see; its
  // look is unchanged.
  const commentsSheetRef = useRef(null);
  useModalFocus({
    active: mobileMode && commentsOpen,
    containerRef: commentsSheetRef,
    onEscape: () => setCommentsOpen(false),
  });

  const [carouselIndex, setCarouselIndex] = useState(0);
  const [carouselBaselineHeight, setCarouselBaselineHeight] = useState(null);
  const carouselViewportRef = useRef(null);

  useEffect(() => {
    setLikedByMe(initialLiked);
    setLikeCount(initialLikeCount);
    setCommentCount(initialCommentCount);
    setCommentsOpen(false);
    setCommentsLoading(false);
    setCommentsLoaded(false);
    setCommentsError("");
    setCommentsRows([]);
    setPostingComment(false);
    setEditingCommentId(null);
    setCommentEditDraft("");
    setConfirmDeleteCommentId(null);
    setMutatingCommentId(null);
    setCarouselIndex(0);
    setCarouselBaselineHeight(null);
    const viewport = carouselViewportRef.current;
    if (viewport) {
      viewport.scrollTo({ left: 0, behavior: "auto" });
    }
  }, [packet?.packetId, initialLiked, initialLikeCount, initialCommentCount]);

  const shareCount = Math.max(0, initialShareCount + Number(shareIncrement || 0));
  const { parents, repliesByParent } = useMemo(() => buildCommentTree(commentsRows), [commentsRows]);

  const loadComments = useCallback(async () => {
    if (!commentGetEndpoint) {
      setCommentsError("Comments endpoint unavailable.");
      setCommentsLoaded(true);
      return;
    }

    setCommentsLoading(true);
    setCommentsError("");

    try {
      const res = await axios.get(commentGetEndpoint);
      const rows = Array.isArray(res?.data?.interactions)
        ? res.data.interactions
        : Array.isArray(res?.data?.payload)
          ? res.data.payload
          : [];

      const normalized = rows.map(normalizeCommentRow).filter((row) => row.text);
      setCommentsRows(normalized);
      const topLevelCount = normalized.filter((row) => !row.parentCommentId).length;
      setCommentCount((prev) => Math.max(prev, topLevelCount));
    } catch (error) {
      setCommentsError(error?.response?.data?.error || "Failed to load comments.");
    } finally {
      setCommentsLoading(false);
      setCommentsLoaded(true);
    }
  }, [commentGetEndpoint]);

  const onToggleComments = useCallback(() => {
    if (onOpenComments) { onOpenComments(packet); return; }
    setCommentsOpen((prev) => {
      const next = !prev;
      if (next && !commentsLoaded && !commentsLoading) {
        loadComments();
      }
      return next;
    });
  }, [commentsLoaded, commentsLoading, loadComments, onOpenComments, packet]);

  const tileLikeFlight = useRef(false);
  const onToggleLike = useCallback(async () => {
    if (onTogglePacketLike) {
      if (tileLikeFlight.current) return;
      tileLikeFlight.current = true; setLikePending(true);
      if (!likedByMe) setLikeBurstKey(previous => previous + 1);
      try { await onTogglePacketLike(packet); }
      finally { tileLikeFlight.current = false; setLikePending(false); }
      return;
    }
    const endpoint = likeAction?.endpoint;
    if (!endpoint || likePending) return;

    const optimisticLike = !likedByMe;
    if (optimisticLike) {
      setLikeBurstKey((prev) => prev + 1);
    }

    setLikePending(true);
    try {
      const res = await axios.post(endpoint);
      const hasLikedResponse = typeof res?.data?.liked === "boolean";
      const nextLiked = hasLikedResponse ? !!res.data.liked : optimisticLike;
      const nextCountRaw = Number(res?.data?.likeCount);
      setLikedByMe(nextLiked);
      const resolvedCount = Number.isFinite(nextCountRaw) ? nextCountRaw : Math.max(0, likeCount + (nextLiked ? 1 : -1));
      setLikeCount(resolvedCount);
      if (nextLiked && !optimisticLike) {
        setLikeBurstKey((prev) => prev + 1);
      }
      onLikeChanged?.(packet, nextLiked, resolvedCount);
    } catch (err) {
      const code = err?.response?.data?.code;
      if (code === "VERSE_MEMBERSHIP_REQUIRED") {
        toast.error("Join this verse first to interact with its posts.");
      } else {
        toast.error("Could not update like state.");
      }
    } finally {
      setLikePending(false);
    }
  }, [likeAction?.endpoint, likePending, likedByMe, likeCount, onLikeChanged, onTogglePacketLike, packet]);

  const onSubmitComment = useCallback(async () => {
    const text = String(draftText || "").trim();
    if (!text || !commentPostEndpoint || postingComment) return;

    if (supportsReliableComment && reliableComment.pending) return;
    const owned = recoveryOwner(viewerUserId);
    const startedScope = commentScope;
    const current = () => owned() && commentScopeRef.current === startedScope;
    setPostingComment(true);
    try {
      const payload = {
        text,
        ...(replyTarget?.id ? { parentCommentId: replyTarget.id } : {}),
      };
      const res = supportsReliableComment ? await reliableComment.submit(payload) : await axios.post(commentPostEndpoint, payload);
      if (!current()) return;
      if (supportsReliableComment) reliableComment.clear();
      const createdRaw = res?.data?.comment;
      const created = normalizeCommentRow({
        ...(createdRaw || {}),
        text: createdRaw?.text || text,
        parentCommentId: createdRaw?.parentCommentId ?? payload.parentCommentId ?? null,
      });

      if (created.text) {
        setCommentsRows((prev) => [...prev, created]);
        if (!created.parentCommentId) {
          setCommentCount((prev) => prev + 1);
        }
      }

      setDraftText(old => old.trim() === text ? "" : old);
      setReplyTarget(null);
      if (!commentsOpen) setCommentsOpen(true);
      setCommentsLoaded(true);
    } catch (err) {
      if (!current()) return;
      const code = err?.response?.data?.code;
      if (code === "VERSE_MEMBERSHIP_REQUIRED") {
        toast.error("Join this verse first to interact with its posts.");
      } else {
        toast.error(err?.response?.data?.message || "Failed to post comment.");
      }
    } finally {
      if (current()) setPostingComment(false);
    }
  }, [commentScope, supportsReliableComment, reliableComment, viewerUserId, setDraftText, setReplyTarget, commentPostEndpoint, commentsOpen, draftText, postingComment, replyTarget?.id]);

  const onComposerKeyDown = useCallback((event) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    onSubmitComment();
  }, [onSubmitComment]);

  const saveCommentEdit = useCallback(async (comment) => {
    const text = String(commentEditDraft || "").trim();
    if (!comment?.id || !commentGetEndpoint || !text) return;
    setMutatingCommentId(String(comment.id));
    try {
      const res = await axios.patch(`${commentGetEndpoint}/${comment.id}`, { text });
      const acknowledged = res.data?.interaction;
      if (!acknowledged || String(acknowledged.id) !== String(comment.id) || acknowledged.text !== text) {
        throw new Error('The edited comment could not be confirmed. Refresh to check it.');
      }
      const updated = normalizeCommentRow(acknowledged);
      setCommentsRows((prev) => prev.map((row) => String(row.id) === String(comment.id) ? { ...row, ...updated } : row));
      setEditingCommentId(null);
      setCommentEditDraft("");
    } catch (error) {
      toast.error(error?.response?.data?.error || "Could not edit this comment.");
    } finally {
      setMutatingCommentId(null);
    }
  }, [commentEditDraft, commentGetEndpoint]);

  const deleteComment = useCallback(async (comment) => {
    if (!comment?.id || !commentGetEndpoint) return;
    setMutatingCommentId(String(comment.id));
    try {
      await axios.delete(`${commentGetEndpoint}/${comment.id}`);
      setCommentsRows((prev) => prev.filter((row) => (
        String(row.id) !== String(comment.id) && String(row.parentCommentId || "") !== String(comment.id)
      )));
      if (!comment.parentCommentId) setCommentCount((prev) => Math.max(0, prev - 1));
      if (String(replyTarget?.id || "") === String(comment.id)) setReplyTarget(null);
      setConfirmDeleteCommentId(null);
      setEditingCommentId(null);
      setCommentEditDraft("");
    } catch (error) {
      toast.error(error?.response?.data?.error || "Could not delete this comment.");
    } finally {
      setMutatingCommentId(null);
    }
  }, [commentGetEndpoint, replyTarget?.id, setReplyTarget]);

  const scrollCarouselTo = useCallback((nextIndex, behavior = "smooth") => {
    if (mediaItems.length <= 1) return;
    const viewport = carouselViewportRef.current;
    if (!viewport) return;

    const bounded = ((Number(nextIndex) % mediaItems.length) + mediaItems.length) % mediaItems.length;
    const width = viewport.clientWidth || viewport.getBoundingClientRect().width || 1;
    viewport.scrollTo({ left: bounded * width, behavior });
    setCarouselIndex(bounded);
  }, [mediaItems.length]);

  const onPrevPage = useCallback(() => {
    if (mediaItems.length <= 1) return;
    scrollCarouselTo(carouselIndex - 1);
  }, [carouselIndex, mediaItems.length, scrollCarouselTo]);

  const onNextPage = useCallback(() => {
    if (mediaItems.length <= 1) return;
    scrollCarouselTo(carouselIndex + 1);
  }, [carouselIndex, mediaItems.length, scrollCarouselTo]);

  const onFirstMediaLoad = useCallback((event) => {
    if (carouselBaselineHeight) return;
    const el = event.currentTarget;
    // Measured in viewport pixels, applied as a CSS height on the other
    // slides: convert once so the baseline survives large-display root zoom.
    const h = toLayoutLength(el.getBoundingClientRect().height);
    if (h > 0) setCarouselBaselineHeight(h);
  }, [carouselBaselineHeight]);

  const onCarouselScroll = useCallback((event) => {
    if (mediaItems.length <= 1) return;
    const viewport = event.currentTarget;
    const width = viewport.clientWidth || viewport.getBoundingClientRect().width || 1;
    const maxIndex = mediaItems.length - 1;
    const nextIndex = Math.max(0, Math.min(maxIndex, Math.round(viewport.scrollLeft / width)));
    setCarouselIndex((prev) => (prev === nextIndex ? prev : nextIndex));
  }, [mediaItems.length]);

  const openMediaOverlay = useCallback(() => {
    onOpenOverlay?.(packet, carouselIndex);
  }, [carouselIndex, onOpenOverlay, packet]);

  const handleMediaDoubleLike = useCallback(() => {
    if (!enableDoubleTapLike || likedByMe || likePending || !likeAction?.endpoint) return;
    void onToggleLike();
  }, [enableDoubleTapLike, likeAction?.endpoint, likePending, likedByMe, onToggleLike]);

  const mediaDoubleTap = useDoubleTapAction({
    enabled: enableDoubleTapLike,
    onDoubleTap: handleMediaDoubleLike,
    onSingleTap: mobileMode ? undefined : openMediaOverlay,
  });

  const mediaInteractionHandlers = enableDoubleTapLike
    ? {
        onClick: mediaDoubleTap.onClick,
        onDoubleClick: mediaDoubleTap.onDoubleClick,
        onTouchStart: mediaDoubleTap.onTouchStart,
        onTouchMove: mediaDoubleTap.onTouchMove,
        onTouchEnd: mediaDoubleTap.onTouchEnd,
        onTouchCancel: mediaDoubleTap.onTouchCancel,
      }
    : {};

  const renderMediaArea = () => {
    if (mediaItems.length === 0) {
      return <div className="main-media-empty">Media unavailable</div>;
    }

    if (mediaItems.length > 1) {
      return (
        <div className="main-media-carousel">
          <div
            ref={carouselViewportRef}
            className="main-media-carousel-viewport"
            style={carouselBaselineHeight ? { height: carouselBaselineHeight } : undefined}
            onScroll={onCarouselScroll}
            {...mediaInteractionHandlers}
          >
            {mediaItems.map((item, index) => (
              <div key={`page-${packet?.packetId}-${index}`} className="main-media-carousel-slide">
                <MediaCell
                  item={item}
                  alt={packet?.payload?.text || "Verse media"}
                  maxHeightClass="is-single"
                  onLoad={index === 0 ? onFirstMediaLoad : undefined}
                  forceHeight={index > 0 && carouselBaselineHeight ? carouselBaselineHeight : undefined}
                />
              </div>
            ))}
          </div>

          <button
            type="button"
            className="main-media-carousel-nav is-left"
            onClick={(event) => {
              event.stopPropagation();
              onPrevPage();
            }}
            aria-label="Previous media page"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            className="main-media-carousel-nav is-right"
            onClick={(event) => {
              event.stopPropagation();
              onNextPage();
            }}
            aria-label="Next media page"
          >
            <ChevronRight size={14} />
          </button>
          <div className="main-media-carousel-indicator">{carouselIndex + 1}/{mediaItems.length}</div>
        </div>
      );
    }

    return (
      <div className="main-media-single" {...mediaInteractionHandlers}>
        <MediaCell item={mediaItems[0]} alt={packet?.payload?.text || "Verse media"} maxHeightClass="is-single" />
      </div>
    );
  };

  const authorUsername = String(packet?.content?.authorUsername || "user").replace(/^@/, "");
  const verseName = packet?.verse?.verseName || meta?.displayName || "Verse";
  const verseKey = packet?.verse?.verseKey || packet?.nav?.verseKey || "";
  const verseDecor = resolveVerseBadgeDecor(verseKey);
  const timestamp = formatShortDate(packet?.meta?.createdAt);
  const renderCommentAvatar = (comment = {}) => {
    const username = String(comment?.username || "user").replace(/^@/, "") || "user";
    // No picture means the black default, as everywhere else (owner).
    const avatar = <img src={normalizeAvatarSource(comment.pfp)} alt={username} />;
    const isClickable = canOpenCommentProfile?.(comment?.userId) === true;
    if (!isClickable) return avatar;
    return (
      <button
        type="button"
        className="main-media-comment-avatar-button"
        onClick={() => onOpenCommentProfile?.(comment)}
        aria-label={`Open @${username} profile`}
      >
        {avatar}
      </button>
    );
  };

  const renderCommentAuthor = (comment = {}) => {
    const isClickable = canOpenCommentProfile?.(comment?.userId) === true;
    if (!isClickable) {
      return <p>@{comment.username}</p>;
    }
    return (
      <button
        type="button"
        className="main-media-comment-author-link"
        onClick={() => onOpenCommentProfile?.(comment)}
      >
        @{comment.username}
      </button>
    );
  };

  const isSaved = !!packet?.meta?.isSaved;
  const reportPost = () => void reportSubject(REPORT_SUBJECT_TYPES.POST, reportPostId, {
    userId: postAuthorUserId || null,
    username: authorUsername,
  });
  const likeButton = (
    <button
      type="button"
      className={`main-media-tile-action${likedByMe ? " is-on is-liked" : ""}`}
      onClick={onToggleLike}
      disabled={likePending || !likeAction?.endpoint}
      aria-label={`${likedByMe ? "Unlike" : "Like"} post, ${formatCount(likeCount)} like${Number(likeCount) === 1 ? "" : "s"}`}
    >
      <Heart size={14} fill={likedByMe ? "currentColor" : "none"} />
      {formatCount(likeCount)}
    </button>
  );
  const commentButton = (
    <button
      type="button"
      className={`main-media-tile-action${commentsOpen ? " is-on" : ""}`}
      onClick={onToggleComments}
      aria-label={`${formatCount(commentCount)} comment${Number(commentCount) === 1 ? "" : "s"}`}
      aria-expanded={commentsOpen}
    >
      <MessageCircle size={14} />
      {formatCount(commentCount)}
    </button>
  );
  const shareButton = (
    <button
      type="button"
      className="main-media-tile-action"
      onClick={() => onOpenShare?.(packet)}
      aria-label="Share post"
    >
      <Share2 size={14} />
      {formatCount(shareCount)}
    </button>
  );
  const enterButton = (
    <button
      type="button"
      className="main-media-tile-action is-enter"
      onClick={() => onEnterVerse?.(packet)}
      aria-label="Enter verse"
    >
      <ExternalLink size={14} />
      Enter
    </button>
  );

  return (
    <article className={`main-media-tile${mobileMode ? " is-mobile-feed-card" : ""}`}>
      <header className="main-media-tile-head">
        <button
          type="button"
          className="main-media-tile-author"
          onClick={() => onOpenAuthorProfile?.(packet?.meta?.authorUserId)}
        >
          {/* No picture (or one the server can no longer find) is the black
              default, never a letter or the Verse's icon (owner). */}
          <img
            src={normalizeAvatarSource(packet?.content?.authorPfp)}
            alt={authorUsername}
            className="main-media-tile-avatar"
          />
          <span>
            <strong>@{authorUsername}</strong>
            <small>{timestamp}</small>
          </span>
        </button>
        {/* On a phone the corner holds Save and Report behind one button, so
            the action row keeps like, comment and share with Enter apart. */}
        {mobileMode ? (
          <PostMoreMenu
            items={[
              {
                key: "save",
                label: isSaved ? "Unsave" : "Save",
                active: isSaved,
                icon: <Bookmark size={15} fill={isSaved ? "currentColor" : "none"} aria-hidden="true" />,
                onClick: () => onToggleSave?.(packet),
              },
              canReportPost ? {
                key: "report",
                label: "Report",
                destructive: true,
                icon: <Flag size={15} aria-hidden="true" />,
                onClick: reportPost,
              } : null,
            ]}
          />
        ) : (
          <span className="main-media-tile-verse-pill" data-verse={normalizeVerseKey(verseKey)}>
            <span aria-hidden="true">{verseDecor}</span>
            <span>{verseName}</span>
            <span aria-hidden="true">{verseDecor}</span>
          </span>
        )}
      </header>

      <div
        className={`main-media-tile-media${likeBurstKey > 0 ? " has-like-burst" : ""}`}
        role={mobileMode ? undefined : "button"}
        tabIndex={mobileMode ? undefined : 0}
        onClick={!enableDoubleTapLike ? openMediaOverlay : undefined}
        onKeyDown={(event) => {
          if (mobileMode) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openMediaOverlay();
          }
        }}
      >
        {renderMediaArea()}
        {likeBurstKey > 0 ? (
          <span key={`like-burst-${likeBurstKey}`} className="main-media-like-burst" aria-hidden="true">
            <Heart size={52} fill="currentColor" />
          </span>
        ) : null}
      </div>

      {packet?.payload?.text ? (
        <p className="main-media-tile-caption">
          <MentionRichText
            text={packet.payload.text}
            mentionClassName="main-mention-inline-btn"
            onMentionClick={onMentionClick}
          />
        </p>
      ) : null}

      <div className="main-media-tile-actions">
        {mobileMode ? (
          <>
            <div className="main-media-tile-actions-main">
              {likeButton}
              {commentButton}
              {shareButton}
            </div>
            {enterButton}
          </>
        ) : (
          <>
            {likeButton}
            {commentButton}
            <button
              type="button"
              className={`main-media-tile-action${isSaved ? " is-on is-saved" : ""}`}
              onClick={() => onToggleSave?.(packet)}
              aria-label={isSaved ? "Unsave post" : "Save post"}
            >
              <Bookmark size={14} fill={isSaved ? "currentColor" : "none"} />
              {isSaved ? "Saved" : "Save"}
            </button>
            {shareButton}
            {enterButton}
            {canReportPost ? (
              <button
                type="button"
                className="main-media-tile-action"
                onClick={reportPost}
                aria-label="Report post"
              >
                <Flag size={14} />
                Report
              </button>
            ) : null}
          </>
        )}
      </div>

      {/* On a phone the comments mount at the shell root, like the app's other
          sheets: every phone section is paint-contained for view transitions,
          so this fixed sheet was drawn inside the Feed and under the dock. */}
      <MobileOverlayLayer enabled={mobileMode}>
        <div className={`main-media-tile-comments${commentsOpen ? " is-open" : ""}`}>
          <div
            ref={commentsSheetRef}
            className={`main-media-tile-comments-inner${commentsDragging ? " is-dragging" : ""}`}
            {...(mobileMode && commentsOpen ? { role: "dialog", "aria-modal": "true", "aria-label": "Comments", tabIndex: -1 } : {})}
            style={mobileMode && (commentsDragY || commentsDragging)
              ? { transform: `translateY(${commentsDragY}px)`, transition: commentsDragging ? "none" : undefined }
              : undefined}
          >
            {mobileMode ? (
              <>
                <button type="button" className="rora-sr-only" onClick={() => setCommentsOpen(false)}>Close comments</button>
                <span className="main-media-comments-handle" aria-hidden="true" {...commentsGrabHandlers} />
                <div className="main-media-comments-mobile-head" {...commentsGrabHandlers}>
                  <div>
                    <p>Comments</p>
                    <span>{formatCount(commentCount)} total</span>
                  </div>
                </div>
              </>
            ) : null}
            {commentsLoading ? (
              <LoadingState compact className="main-muted-copy" />
            ) : commentsError ? (
              <p className="main-muted-copy">{commentsError}</p>
            ) : parents.length === 0 ? (
              <p className="main-muted-copy">No comments yet.</p>
            ) : (
              <div className="main-media-comments-list">
                {parents.map((comment) => {
                  const replies = repliesByParent[comment.id] || [];
                  return (
                    <div key={`comment-${packet?.packetId}-${comment.id}`} className="main-media-comment-item">
                      <div className="main-media-comment-head">
                        {renderCommentAvatar(comment)}
                        <div>
                          {renderCommentAuthor(comment)}
                          <small>{formatShortDate(comment.createdAt)}{comment.editedAt ? " · edited" : ""}</small>
                        </div>
                      </div>
                      {String(editingCommentId || "") === String(comment.id) ? (
                        <form className="main-media-comment-edit" onSubmit={(event) => { event.preventDefault(); void saveCommentEdit(comment); }}>
                          <textarea value={commentEditDraft} onChange={(event) => setCommentEditDraft(event.target.value)} maxLength={2000} autoFocus />
                          <div><button type="submit" disabled={!commentEditDraft.trim() || String(mutatingCommentId || "") === String(comment.id)}>Save</button><button type="button" onClick={() => setEditingCommentId(null)}>Cancel</button></div>
                        </form>
                      ) : (
                        <p className="main-media-comment-text">
                          <MentionRichText text={comment.text} mentionClassName="main-mention-inline-btn" onMentionClick={onMentionClick} />
                        </p>
                      )}
                      <div className="main-media-comment-actions">
                        <button type="button" className="main-media-comment-reply" onClick={() => setReplyTarget({ id: comment.id, username: comment.username })}>Reply</button>
                        {Number(comment.userId) === Number(viewerUserId) && String(editingCommentId || "") !== String(comment.id) ? (
                          <button type="button" onClick={() => { setConfirmDeleteCommentId(null); setEditingCommentId(String(comment.id)); setCommentEditDraft(comment.text); }}>Edit</button>
                        ) : null}
                        {Number(comment.userId) === Number(viewerUserId) ? (
                          String(confirmDeleteCommentId || "") === String(comment.id) ? (
                            <><button ref={focusConfirmation} type="button" className="is-danger" aria-label="Confirm: Delete comment" onClick={() => void deleteComment(comment)} disabled={String(mutatingCommentId || "") === String(comment.id)}>Confirm delete</button><button type="button" onClick={(event) => { focusDeleteAfterCancel(event.currentTarget); setConfirmDeleteCommentId(null); }}>Cancel</button></>
                          ) : <button type="button" className="is-danger" onClick={() => { setEditingCommentId(null); setConfirmDeleteCommentId(String(comment.id)); }}>Delete</button>
                        ) : null}
                        {Number(comment.userId) && Number(comment.userId) !== Number(viewerUserId) ? (
                          <button type="button" onClick={() => void reportSubject(REPORT_SUBJECT_TYPES.COMMENT, comment.id, comment)}>Report</button>
                        ) : null}
                      </div>

                      {replies.length > 0 ? (
                        <div className="main-media-comment-replies">
                          {replies.map((reply) => (
                            <div key={`reply-${packet?.packetId}-${reply.id}`} className="main-media-comment-item is-reply">
                              <div className="main-media-comment-head">
                                {renderCommentAvatar(reply)}
                                <div>
                                  {renderCommentAuthor(reply)}
                                  <small>{formatShortDate(reply.createdAt)}{reply.editedAt ? " · edited" : ""}</small>
                                </div>
                              </div>
                              {String(editingCommentId || "") === String(reply.id) ? (
                                <form className="main-media-comment-edit" onSubmit={(event) => { event.preventDefault(); void saveCommentEdit(reply); }}>
                                  <textarea value={commentEditDraft} onChange={(event) => setCommentEditDraft(event.target.value)} maxLength={2000} autoFocus />
                                  <div><button type="submit" disabled={!commentEditDraft.trim() || String(mutatingCommentId || "") === String(reply.id)}>Save</button><button type="button" onClick={() => setEditingCommentId(null)}>Cancel</button></div>
                                </form>
                              ) : (
                                <p className="main-media-comment-text">
                                  <MentionRichText text={reply.text} mentionClassName="main-mention-inline-btn" onMentionClick={onMentionClick} />
                                </p>
                              )}
                              {/* A reply used to show an action row only to its
                                  own author, so a reply from someone else had
                                  no actions at all — and therefore nowhere to
                                  report it from. */}
                              {Number(reply.userId) ? (
                                <div className="main-media-comment-actions">
                                  {Number(reply.userId) === Number(viewerUserId) ? <>
                                    {String(editingCommentId || "") !== String(reply.id) ? <button type="button" onClick={() => { setConfirmDeleteCommentId(null); setEditingCommentId(String(reply.id)); setCommentEditDraft(reply.text); }}>Edit</button> : null}
                                    {String(confirmDeleteCommentId || "") === String(reply.id) ? (
                                      <><button ref={focusConfirmation} type="button" className="is-danger" aria-label="Confirm: Delete reply" onClick={() => void deleteComment(reply)} disabled={String(mutatingCommentId || "") === String(reply.id)}>Confirm delete</button><button type="button" onClick={(event) => { focusDeleteAfterCancel(event.currentTarget); setConfirmDeleteCommentId(null); }}>Cancel</button></>
                                    ) : <button type="button" className="is-danger" onClick={() => { setEditingCommentId(null); setConfirmDeleteCommentId(String(reply.id)); }}>Delete</button>}
                                  </> : (
                                    <button type="button" onClick={() => void reportSubject(REPORT_SUBJECT_TYPES.COMMENT, reply.id, reply)}>Report</button>
                                  )}
                                </div>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="main-media-comment-composer">
              {replyTarget ? (
                <p className="main-media-comment-replying">
                  Replying to @{replyTarget.username}
                  <button type="button" onClick={() => setReplyTarget(null)}>Cancel</button>
                </p>
              ) : null}
              {commentDraft.notice ? <p role="status">{commentDraft.notice}</p> : null}
              {supportsReliableComment ? <RecoveryActions action={reliableComment} /> : null}
              <textarea
                value={draftText}
                onChange={(event) => setDraftText(event.target.value)}
                onKeyDown={onComposerKeyDown}
                placeholder={replyTarget ? "Write a reply..." : "Write a comment..."}
              />
              <button
                type="button"
                className="main-media-comment-submit"
                onClick={onSubmitComment}
                disabled={postingComment || Boolean(supportsReliableComment && reliableComment.pending) || !String(draftText || "").trim()}
              >
                {postingComment ? "Posting..." : "Post"}
              </button>
            </div>
          </div>
        </div>
      </MobileOverlayLayer>
    </article>
  );
}

export default function FeedSection({ versePriorityContext = null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    openProfileByUsername,
    openProfileForUser,
    pushInboxFocusIntent,
    setVerseSettingsOpen,
  } = useMain();
  const defaultPriorityVerse = normalizeVerseKey(versePriorityContext?.defaultVerse);
  const defaultPriorityVerseId = useMemo(() => {
    const row = (versePriorityContext?.joinedVerses || []).find((candidate) => candidate?.isDefault === true);
    const verseId = Number(row?.verseId);
    return Number.isFinite(verseId) && verseId > 0 ? verseId : null;
  }, [versePriorityContext?.joinedVerses]);

  const [metaMap, setMetaMap] = useState(mergeVerseMetadata());
  const [packets, setPackets] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const nextCursorRef = useRef(null);
  const [hasMorePackets, setHasMorePackets] = useState(false);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [feedError, setFeedError] = useState("");
  const [feedFeedback, setFeedFeedback] = useState(false);
  const [feedDenial, setFeedDenial] = useState(null);
  const feedReadSequence = useRef(0);
  const feedMounted = useRef(true);
  const denyFeedRead = useRef(null);

  const friendsEntryKey = `friends:${user?.id}:${location.key}`;
  const friendsReturnKey = useRef(location.state?.feedFriendsReturn || friendsEntryKey);
  const friendsSnapshot = useRef(readFriendsReturn(friendsEntryKey) || readFriendsReturn(friendsReturnKey.current)).current;
  const mobileFriendsRef = useRef(null);
  const friendsTriggerRef = useRef(null);
  const friendsOwner = useMemo(() => recoveryOwner(user?.id), [user?.id]);
  const [mobileFriendsNode, setMobileFriendsNode] = useState(null);
  const attachMobileFriends = useCallback((node) => { mobileFriendsRef.current = node; setMobileFriendsNode(node); }, []);
  const friendsScrollRestore = useRef(createFriendsScrollRestore(friendsSnapshot));
  const [friends, setFriends] = useState(friendsSnapshot?.friends || []);
  const [loadingFriends, setLoadingFriends] = useState(!friendsSnapshot);
  const [friendsError, setFriendsError] = useState("");
  const [expandedFriendId, setExpandedFriendId] = useState(friendsSnapshot?.expandedFriendId || null);
  const [closingFriendId, setClosingFriendId] = useState(null);
  const trapdoorTimerRef = useRef(null);

  const [friendVerseState, setFriendVerseState] = useState(friendsSnapshot?.friendVerseState || {});
  const friendVerseStateRef = useRef({});

  const [shareModalState, setShareModalState] = useState({ open: false, packet: null, target: null });
  const [shareTargets, setShareTargets] = useState([]);
  const [shareTargetsLoading, setShareTargetsLoading] = useState(false);
  const [shareTargetsError, setShareTargetsError] = useState("");
  const [sharingFriendId, setSharingFriendId] = useState(null);
  const [shareIncrementsByPacketId, setShareIncrementsByPacketId] = useState({});
  const [appealModalState, setAppealModalState] = useState({ open: false, appealMeta: null });
  const [appealDraft, setAppealDraft] = useState("");
  const [appealSubmitting, setAppealSubmitting] = useState(false);
  const [hiddenAppeals, setHiddenAppeals] = useState({});
  const [commentsSelection, setCommentsSelection] = useState(null);
  const packetVersions = useRef(createPacketActionVersions());
  const advancePacket = useCallback((packet, action) => packetVersions.current.advance(packet, action), []);
  const reconcilePacket = useCallback(async (packet, action) => {
    const current = recoveryOwner(user?.id);
    const readSequence = feedReadSequence.current;
    const version = advancePacket(packet, action);
    const ownsRead = () => current() && packetVersions.current.current(packet, action, version);
    try {
      // Existing authorized feed projection; do not borrow Main-only reads for Verse works.
      const response = await axios.get("/rora/main/feed/joined-verses", { params: { limit: FEED_LIMIT } });
      if (!ownsRead()) return false;
      const fresh = response.data?.packets?.find(row => String(row.packetId) === String(packet.packetId));
      if (!fresh || !reconcilePacketAction(packet, fresh, action)) return false;
      setPackets(previous => !ownsRead() ? previous : previous.map(row => row.packetId === packet.packetId
        ? reconcilePacketAction(row, fresh, action) || row : row));
      return true;
    } catch (error) {
      if (ownsRead() && readSequence === feedReadSequence.current) denyFeedRead.current?.(error);
      return false;
    }
  }, [advancePacket, user?.id]);
  const openComments = useCallback(packet => setCommentsSelection({ packet, open: true }), []);
  const changeCommentCount = useCallback((packet, delta) => {
    advancePacket(packet, "comments");
    if (delta) setPackets(previous => previous.map(row => row.packetId === packet.packetId ? {
      ...row, payload: { ...row.payload, stats: { ...row.payload?.stats, commentCount: Math.max(0, Number(row.payload?.stats?.commentCount || 0) + delta) } },
    } : row));
    void reconcilePacket(packet, "comments");
  }, [advancePacket, reconcilePacket]);
  const [postOverlayState, setPostOverlayState] = useState(null);
  const previewPresentation = useVersePresentation(postOverlayState?.packet, postOverlayState?.recipeKey === 'reader', { workTitle: true });
  const [postOverlayIndex, setPostOverlayIndex] = useState(0);
  const overlayViewportRef = useRef(null);
  const [postOverlayClosing, setPostOverlayClosing] = useState(false);
  const postOverlayCloseTimerRef = useRef(null);
  const tabletActionPillRef = useRef(null);
  const [tabletFriendsOpen, setTabletFriendsOpen] = useState(false);
  const [tabletActionsOpen, setTabletActionsOpen] = useState(false);
  const [isTabletFeedLayout, setIsTabletFeedLayout] = useState(false);
  const [mobileFriendsOpen, setMobileFriendsOpen] = useState(Boolean(friendsSnapshot));
  const packetListRef = useRef(null);
  const restoredOriginRef = useRef("");
  const feedAutoLoadLockRef = useRef(false);
  const { isPhone: isPhoneFeedLayout } = useMobileViewport();
  useBodyScrollLock(isPhoneFeedLayout && mobileFriendsOpen);
  const cancelFriendsReturn = useCallback(() => {
    friendsScrollRestore.current.cancel();
    forgetFriendsReturn(friendsEntryKey, friendsReturnKey.current);
  }, [friendsEntryKey]);
  const closeFriends = useCallback(() => {
    cancelFriendsReturn();
    setMobileFriendsOpen(false);
  }, [cancelFriendsReturn]);
  const openFriendProfile = useCallback((friendId) => {
    if (!isPhoneFeedLayout) return openProfileForUser(friendId);
    const list = mobileFriendsRef.current?.querySelector(".main-friends-list");
    const snapshot = { friends, expandedFriendId, friendVerseState, scrollTop: list?.scrollTop || 0, current: recoveryOwner(user?.id) };
    friendsScrollRestore.current = createFriendsScrollRestore(snapshot);
    rememberFriendsReturn(friendsEntryKey, snapshot);
    rememberFriendsReturn(friendsReturnKey.current, snapshot);
    return openProfileForUser(friendId, { returnTo: {
      section: "feed", path: `${location.pathname}${location.search}${location.hash}`,
      state: { ...location.state, feedFriendsReturn: friendsReturnKey.current },
      historyIndex: window.history.state?.idx,
    } });
  }, [expandedFriendId, friendVerseState, friends, friendsEntryKey, isPhoneFeedLayout, location, openProfileForUser, user?.id]);
  useLayoutEffect(() => {
    const wrapper = mobileFriendsRef.current;
    const list = wrapper?.querySelector(".main-friends-list");
    if (!mobileFriendsOpen || !list) return undefined;
    let stopped = false;
    let frame = 0;
    const getList = () => mobileFriendsRef.current?.querySelector(".main-friends-list");
    const measure = () => {
      // Resize callbacks can outlive the portal/ref they observed. Never
      // measure or restore its detached predecessor.
      if (stopped || wrapper !== mobileFriendsRef.current || list !== getList()
        || !list.isConnected || !list.clientHeight || !list.clientWidth) return;
      const rows = Array.from(list.children);
      const last = rows[Math.min(rows.length, 5) - 1];
      // Measure border boxes and gaps at their actual fractional size. With
      // <=5 rows natural content sizing needs no cap (or trailing margin).
      // Only the available-height flex constraint may then enable scrolling.
      if (last && rows.length > 5) {
        const style = getComputedStyle(list);
        const edges = [style.paddingTop, style.paddingBottom, style.borderTopWidth, style.borderBottomWidth]
          .reduce((sum, value) => sum + (parseFloat(value) || 0), 0);
        const height = last.getBoundingClientRect().bottom - rows[0].getBoundingClientRect().top + edges;
        wrapper.style.setProperty("--friends-five-rows", `${Math.ceil(height * (window.devicePixelRatio || 1)) / (window.devicePixelRatio || 1)}px`);
      } else wrapper.style.setProperty("--friends-five-rows", "none");
      friendsScrollRestore.current.restore(getList);
    };
    measure();
    frame = window.requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    Array.from(list.children).slice(0, 5).forEach((row) => observer.observe(row));
    const userIntent = () => friendsScrollRestore.current.cancel();
    const scrollKey = event => { if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) userIntent(); };
    list.addEventListener("pointerdown", userIntent, { passive: true });
    list.addEventListener("touchstart", userIntent, { passive: true });
    list.addEventListener("wheel", userIntent, { passive: true });
    list.addEventListener("keydown", scrollKey);
    const stop = () => {
      stopped = true;
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
    const unsubscribe = nativeSessionBoundary.onReset(() => { friendsScrollRestore.current.cancel(); stop(); });
    return () => {
      stop(); unsubscribe();
      list.removeEventListener("pointerdown", userIntent);
      list.removeEventListener("touchstart", userIntent);
      list.removeEventListener("wheel", userIntent);
      list.removeEventListener("keydown", scrollKey);
    };
  }, [friends, loadingFriends, mobileFriendsNode, mobileFriendsOpen]);
  // On a phone Friends Corner opens from the top bar, between search and the
  // inbox, and the Feed's own heading row is gone, so the feed starts right
  // under the bar (owner). The slot is MainShell's (the Verse Library filter
  // uses it the same way).
  const [phoneTopbarSlot, setPhoneTopbarSlot] = useState(null);
  useEffect(() => {
    setPhoneTopbarSlot(isPhoneFeedLayout ? document.getElementById("main-mobile-topbar-slot") : null);
  }, [isPhoneFeedLayout]);
  const viewerFriendIdSet = useMemo(
    () => new Set(
      (friends || [])
        .map((row) => Number(row?.userId))
        .filter((id) => Number.isFinite(id) && id > 0)
    ),
    [friends]
  );

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const shellRoot = document.querySelector(".main-shell-root");
    const shouldFlagOpen = isTabletFeedLayout && tabletFriendsOpen;
    shellRoot?.classList.toggle("is-feed-friends-open", shouldFlagOpen);
    document.body.classList.toggle("is-feed-friends-open", shouldFlagOpen);
    return () => {
      shellRoot?.classList.remove("is-feed-friends-open");
      document.body.classList.remove("is-feed-friends-open");
    };
  }, [isTabletFeedLayout, tabletFriendsOpen]);

  useEffect(() => {
    friendVerseStateRef.current = friendVerseState;
  }, [friendVerseState]);

  useEffect(() => {
    nextCursorRef.current = nextCursor;
  }, [nextCursor]);

  useEffect(() => {
    if (isTabletFeedLayout) return;
    setTabletActionsOpen(false);
  }, [isTabletFeedLayout]);

  useEffect(() => {
    if (!isPhoneFeedLayout) {
      setMobileFriendsOpen(false);
    }
  }, [isPhoneFeedLayout]);

  useEffect(() => {
    if (!tabletActionsOpen) return undefined;

    const handlePointerDown = (event) => {
      const target = event?.target;
      if (tabletActionPillRef.current?.contains(target)) return;
      setTabletActionsOpen(false);
    };

    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [tabletActionsOpen]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const mediaQueryList = window.matchMedia(MAIN_TABLET_MEDIA_QUERY);
    const syncLayout = () => {
      setIsTabletFeedLayout(mediaQueryList.matches);
    };

    syncLayout();

    if (typeof mediaQueryList.addEventListener === "function") {
      mediaQueryList.addEventListener("change", syncLayout);
      return () => mediaQueryList.removeEventListener("change", syncLayout);
    }

    mediaQueryList.addListener(syncLayout);
    return () => mediaQueryList.removeListener(syncLayout);
  }, []);

  useEffect(() => () => {
    if (trapdoorTimerRef.current) {
      window.clearTimeout(trapdoorTimerRef.current);
      trapdoorTimerRef.current = null;
    }
    if (postOverlayCloseTimerRef.current) {
      window.clearTimeout(postOverlayCloseTimerRef.current);
      postOverlayCloseTimerRef.current = null;
    }
  }, []);

  const loadMetadata = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/verses/metadata");
      setMetaMap(mergeVerseMetadata(res.data?.metadata || {}));
    } catch {
      setMetaMap(mergeVerseMetadata());
    }
  }, []);

  // Ref keeps all same-endpoint read consumers on the current view boundary.
  // A denial removes protected projections/overlays, never durable work.
  denyFeedRead.current = error => {
    if (!feedMounted.current || ![401, 403].includes(Number(error?.response?.status))) return false;
    setFeedDenial(error.response.data?.message || error.response.data?.error || "You do not have access to this Feed.");
    setPackets([]); setNextCursor(null); nextCursorRef.current = null; setHasMorePackets(false);
    setCommentsSelection(null); setPostOverlayState(null);
    setShareModalState({ open: false, packet: null, target: null });
    setMobileFriendsOpen(false); cancelFriendsReturn();
    setTabletFriendsOpen(false); setTabletActionsOpen(false);
    setAppealModalState({ open: false, appealMeta: null });
    return true;
  };
  const failedFeedAppend = useRef(false);
  useEffect(() => { feedMounted.current = true; return () => { feedMounted.current = false; }; }, []);
  const loadFeed = useCallback(async ({ append = false } = {}) => {
    const owner = recoveryOwner(user?.id);
    const sequence = ++feedReadSequence.current;
    const actionSnapshot = packetVersions.current.snapshot();
    const current = () => feedMounted.current && owner() && sequence === feedReadSequence.current;
    const before = append ? nextCursorRef.current : null;
    if (append) {
      if (!before) return;
      setLoadingMore(true);
    } else {
      setLoadingFeed(true);
      setFeedError("");
      setFeedFeedback(false);
    }

    try {
      const res = await axios.get("/rora/main/feed/joined-verses", {
        params: { limit: FEED_LIMIT, ...(before ? { before } : {}) },
      });
      if (!current()) return;
      setFeedDenial(null); setFeedError(""); setFeedFeedback(false);
      const nextPackets = Array.isArray(res.data?.packets) ? res.data.packets : [];
      setPackets(previous => {
        const fresh = nextPackets.map(row => preserveNewerPacketActions(row, previous.find(old => old.packetId === row.packetId), packetVersions.current, actionSnapshot));
        return append ? dedupePackets([...previous, ...fresh]) : dedupePackets(fresh);
      });
      const next = res.data?.nextCursor || null;
      nextCursorRef.current = next;
      setNextCursor(next);
      setHasMorePackets(!!res.data?.hasMore && !!next);
    } catch (error) {
      if (!current()) return;
      failedFeedAppend.current = append;
      if (denyFeedRead.current(error)) failedFeedAppend.current = false;
      const message = error?.response?.data?.message || error?.response?.data?.error || error?.message || "Failed to load joined-verse feed.";
      setFeedError(message);
      // A definitive non-access refusal (for example429/422) must remain
      // visible even when cached cards survive. Infrastructure stays in the
      // service notice; it does not turn into an access decision.
      setFeedFeedback(Boolean(error?.response) && !error?.roraServiceError?.infrastructure);
    } finally {
      if (current()) {
        if (append) setLoadingMore(false);
        else setLoadingFeed(false);
      }
    }
  }, [user?.id]);
  useServiceReadRecovery("/rora/main/feed/joined-verses", () => loadFeed({ append: failedFeedAppend.current }));

  const friendLoadSeq = useRef(0);
  const loadFriends = useCallback(async () => {
    const current = recoveryOwner(user?.id);
    const sequence = ++friendLoadSeq.current;
    if (!friendsSnapshot) setLoadingFriends(true);
    setFriendsError("");
    try {
      const res = await axios.get("/rora/main/friends-corner");
      if (!current() || sequence !== friendLoadSeq.current) return;
      const rows = Array.isArray(res.data?.friends) ? res.data.friends : [];
      setFriends(rows.map(normalizeFriendRow).filter(Boolean));
    } catch (error) {
      if (current() && sequence === friendLoadSeq.current) setFriendsError(error?.response?.data?.error || "Failed to load friends corner.");
    } finally {
      if (current() && sequence === friendLoadSeq.current) setLoadingFriends(false);
    }
  }, [friendsSnapshot, user?.id]);

  useServiceReadRecovery("/rora/main/friends-corner", loadFriends);
  useServiceReadRecovery("/rora/main/verses/metadata", loadMetadata);

  useEffect(() => {
    loadMetadata();
    loadFeed({ append: false });
    loadFriends();
  }, [loadFeed, loadFriends, loadMetadata]);

  useEffect(() => {
    const restore = location.state?.[DEEP_LINK_RESTORE_STATE_KEY];
    if (!restore || loadingFeed || packets.length === 0) return undefined;
    const restoreKey = `${restore.createdAt || ""}:${restore.focusId || ""}`;
    if (restoredOriginRef.current === restoreKey) return undefined;
    restoredOriginRef.current = restoreKey;

    let firstFrame = 0;
    let secondFrame = 0;
    firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        const focusNode = restore.focusId ? document.getElementById(String(restore.focusId)) : null;
        if (focusNode) {
          focusNode.scrollIntoView({ block: "center", behavior: "auto" });
          focusNode.focus?.({ preventScroll: true });
        } else if (Number.isFinite(Number(restore.scrollY))) {
          window.scrollTo({ top: Math.max(0, Number(restore.scrollY)), behavior: "auto" });
        }

        const nextState = { ...(location.state || {}) };
        delete nextState[DEEP_LINK_RESTORE_STATE_KEY];
        navigate(
          { pathname: location.pathname, search: location.search, hash: location.hash },
          { replace: true, state: nextState },
        );
      });
    });

    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
    };
  }, [loadingFeed, location.hash, location.pathname, location.search, location.state, navigate, packets.length]);

  const handleLikeChanged = useCallback((packet, liked, likeCount) => {
    setPackets((prev) => prev.map((p) => (
      p.packetId === packet.packetId ? patchPacketLiked(p, liked, likeCount) : p
    )));
  }, []);

  const packetActionsRef = useRef(packetActionFlights);
  const togglePacketLike = useCallback(async (packet) => {
    const endpoint = String(getPacketAction(packet, "like")?.endpoint || "").trim();
    const key = `${nativeSessionBoundary.capture()}:like:${packet.packetId}`;
    if (!endpoint || packetActionsRef.current.has(key)) return;
    const current = recoveryOwner(user?.id);
    if (!current()) return;
    packetActionsRef.current.add(key);
    if (packet?.meta?.likeUncertain) {
      const confirmed = await reconcilePacket(packet, "like");
      packetActionsRef.current.delete(key);
      if (current() && !confirmed) toast.error("The like outcome is still unknown. Reopen Feed to refresh this post.");
      return;
    }
    advancePacket(packet, "like");
    const likedBefore = getPacketAction(packet, "like")?.active === true;
    const countBefore = Number(packet?.payload?.stats?.likeCount || 0);
    handleLikeChanged(packet, !likedBefore, Math.max(0, countBefore + (likedBefore ? -1 : 1)));
    try {
      const res = await axios.post(endpoint);
      if (!current()) return;
      if (typeof res?.data?.liked !== "boolean" || !Number.isFinite(Number(res.data.likeCount))) throw new Error("Like acknowledgment missing");
      advancePacket(packet, "like");
      const liked = res.data.liked;
      const count = Number(res?.data?.likeCount);
      handleLikeChanged(packet, liked, Number.isFinite(count) ? count : Math.max(0, countBefore + (liked === likedBefore ? 0 : liked ? 1 : -1)));
    } catch (error) {
      if (!current()) return;
      const definite = [400, 403, 404, 422, 429].includes(error?.response?.status);
      if (definite) {
        advancePacket(packet, "like");
        handleLikeChanged(packet, likedBefore, countBefore);
      }
      else {
        const confirmed = await reconcilePacket(packet, "like");
        if (!current()) return;
        if (confirmed) return;
        handleLikeChanged(packet, likedBefore, countBefore);
        setPackets(previous => previous.map(row => row.packetId === packet.packetId ? { ...row, meta: { ...row.meta, likeUncertain: true } } : row));
        toast.error("The like outcome is unknown. Tap its button to check before trying again.");
        return;
      }
      toast.error(error?.response?.data?.code === "VERSE_MEMBERSHIP_REQUIRED" ? "Join this verse first to interact with its content." : "Could not update like state.");
    } finally { packetActionsRef.current.delete(key); }
  }, [advancePacket, handleLikeChanged, reconcilePacket, user?.id]);

  const toggleSave = useCallback(async (packet) => {
    const key = `${nativeSessionBoundary.capture()}:save:${packet.packetId}`;
    if (packetActionsRef.current.has(key)) return;
    const current = recoveryOwner(user?.id);
    if (!current()) return;
    packetActionsRef.current.add(key);
    if (packet?.meta?.saveUncertain) {
      const confirmed = await reconcilePacket(packet, "save");
      packetActionsRef.current.delete(key);
      if (current() && !confirmed) toast.error("The save outcome is still unknown. Reopen Feed to refresh this post.");
      return;
    }
    advancePacket(packet, "save");
    try {
      const identity = getPacketVerseIdentity(packet);
      const recipe = getPacketFeedPresentation(packet).recipeKey;
      const res = recipe === "reader" && identity.verseId
        ? await axios.put(`/verses/${encodeURIComponent(identity.verseId)}/reader/works/${encodeURIComponent(packet.content.contentId)}/save`, { saved: packet?.meta?.isSaved !== true })
        : await axios.post("/rora/main/saved/toggle", buildSavePayload(packet));
      if (!current()) return;
      if (typeof res.data?.saved !== "boolean") throw new Error("Save acknowledgment missing");
      advancePacket(packet, "save");
      const saved = res.data.saved;
      setPackets((prev) => prev.map((p) => p.packetId === packet.packetId ? patchPacketSaved(p, saved) : p));
      confirmRora(saved ? "Saved" : "Removed from saved");
    } catch (error) {
      if (!current()) return;
      if (![400, 403, 404, 409, 422, 429].includes(error?.response?.status)) {
        const confirmed = await reconcilePacket(packet, "save");
        if (!current()) return;
        if (!confirmed) setPackets(previous => previous.map(row => row.packetId === packet.packetId ? { ...row, meta: { ...row.meta, saveUncertain: true } } : row));
        toast.error(confirmed ? "Save request interrupted. Its current state has been refreshed." : "The save outcome is unknown. Tap Save to check before trying again.");
      } else {
        advancePacket(packet, "save");
        toast.error("Could not update save state.");
      }
    } finally { packetActionsRef.current.delete(key); }
  }, [advancePacket, reconcilePacket, user?.id]);

  const startClosingAnimation = useCallback((friendId) => {
    if (!friendId) return;
    setClosingFriendId(friendId);
    if (trapdoorTimerRef.current) {
      window.clearTimeout(trapdoorTimerRef.current);
    }
    trapdoorTimerRef.current = window.setTimeout(() => {
      setClosingFriendId((prev) => (prev === friendId ? null : prev));
      trapdoorTimerRef.current = null;
    }, TRAPDOOR_CLOSE_MS);
  }, []);

  const loadFriendVerses = useCallback(async (friendId) => {
    setFriendVerseState((prev) => ({
      ...prev,
      [friendId]: {
        ...(prev[friendId] || {}),
        loading: true,
        error: "",
      },
    }));

    try {
      const res = await axios.get(`/rora/main/friends-corner/${friendId}/verses`);
      const rows = Array.isArray(res.data?.verses) ? res.data.verses : [];
      setFriendVerseState((prev) => ({
        ...prev,
        [friendId]: {
          rows: dedupeFriendVerses(rows).slice(0, 2),
          loading: false,
          error: "",
        },
      }));
    } catch (error) {
      setFriendVerseState((prev) => ({
        ...prev,
        [friendId]: {
          ...(prev[friendId] || {}),
          loading: false,
          error: error?.response?.data?.error || "Failed to load recent Verses.",
        },
      }));
    }
  }, []);

  const markFriendSeen = useCallback(async (friend, fallbackRows = []) => {
    const friendId = Number(friend?.userId);
    if (!Number.isFinite(friendId) || friendId <= 0) return;

    const unseenCount = Number(friend?.unseenCount || 0);
    if (unseenCount <= 0) return;

    const latestFromFriend = Number(friend?.latestActivity?.verseId || friend?.latestActivity?.versePostId || 0);
    const latestFromRows = Number(fallbackRows?.[0]?.verseId || fallbackRows?.[0]?.versePostId || 0);
    const lastSeenVerseId = latestFromFriend || latestFromRows;
    if (!Number.isFinite(lastSeenVerseId) || lastSeenVerseId <= 0) return;

    try {
      await axios.post(`/rora/main/friends-corner/${friendId}/seen`, {
        lastSeenVerseId,
      });
      setFriends((prev) => prev.map((row) => (
        Number(row.userId) === friendId ? { ...row, unseenCount: 0 } : row
      )));
    } catch {
      // non-blocking
    }
  }, []);

  const onFriendToggle = useCallback(async (friend) => {
    const friendId = Number(friend?.userId);
    if (!Number.isFinite(friendId) || friendId <= 0) return;

    if (expandedFriendId === friendId) {
      setExpandedFriendId(null);
      startClosingAnimation(friendId);
      return;
    }

    if (expandedFriendId && expandedFriendId !== friendId) {
      startClosingAnimation(expandedFriendId);
    }

    setExpandedFriendId(friendId);

    const state = friendVerseStateRef.current?.[friendId];
    if (!state?.rows?.length && !state?.loading) {
      if (friend?.recentVerses?.length) {
        setFriendVerseState((prev) => ({
          ...prev,
          [friendId]: { rows: friend.recentVerses.slice(0, 2), loading: false, error: "" },
        }));
      } else if (friend?.hasVersePosts) {
        loadFriendVerses(friendId);
      }
    }

    markFriendSeen(friend, state?.rows || friend?.recentVerses || []);
  }, [expandedFriendId, loadFriendVerses, markFriendSeen, startClosingAnimation]);

  const orderedFriends = useMemo(() => friends, [friends]);
  const unseenFriendUpdates = useMemo(
    () => orderedFriends.reduce((sum, friend) => sum + Number(friend.unseenCount || 0), 0),
    [orderedFriends]
  );
  const feedBundles = useMemo(() => buildJoinedVerseBundles(packets, {
    preferredVerseId: defaultPriorityVerseId,
    preferredVerseKey: defaultPriorityVerse,
  }), [defaultPriorityVerse, defaultPriorityVerseId, packets]);

  const canOpenCommentProfile = useCallback((actorUserId) => {
    const actorId = Number(actorUserId);
    if (!Number.isFinite(actorId) || actorId <= 0) return false;
    if (actorId === Number(user?.id)) return true;
    return viewerFriendIdSet.has(actorId);
  }, [user?.id, viewerFriendIdSet]);

  const openCommentProfile = useCallback((comment = {}) => {
    const actorUserId = Number(comment?.userId ?? comment);
    if (!canOpenCommentProfile(actorUserId)) return;
    const username = String(comment?.username || "").replace(/^@/, "").trim();
    if (username) {
      openProfileByUsername(username);
      return;
    }
    openProfileForUser(actorUserId);
  }, [canOpenCommentProfile, openProfileByUsername, openProfileForUser]);

  const openMentionProfile = useCallback((rawUsername) => {
    const username = String(rawUsername || "").replace(/^@/, "").trim();
    if (!username) return;
    openProfileByUsername(username);
  }, [openProfileByUsername]);

  const maybeAutoLoadFeed = useCallback(() => {
    if (loadingFeed || loadingMore || feedError || !hasMorePackets) return;
    if (feedAutoLoadLockRef.current) return;

    const scrollSurface = packetListRef.current;
    if (!scrollSurface) return;

    const remainingScroll = scrollSurface.scrollHeight - scrollSurface.scrollTop - scrollSurface.clientHeight;
    if (remainingScroll > FEED_AUTO_LOAD_END_THRESHOLD) return;

    feedAutoLoadLockRef.current = true;
    void loadFeed({ append: true }).finally(() => {
      feedAutoLoadLockRef.current = false;
    });
  }, [feedError, hasMorePackets, loadFeed, loadingFeed, loadingMore]);

  useEffect(() => {
    const scrollSurface = packetListRef.current;
    if (!scrollSurface) return undefined;

    const onScroll = () => {
      maybeAutoLoadFeed();
    };

    const onResize = () => {
      window.requestAnimationFrame(() => {
        maybeAutoLoadFeed();
      });
    };

    scrollSurface.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    const frameId = window.requestAnimationFrame(() => {
      maybeAutoLoadFeed();
    });

    return () => {
      scrollSurface.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.cancelAnimationFrame(frameId);
    };
  }, [maybeAutoLoadFeed, packets.length]);

  const loadShareTargets = useCallback(async ({ force = false } = {}) => {
    if (!force && shareTargets.length > 0) return;
    if (shareTargetsLoading) return;

    setShareTargetsLoading(true);
    setShareTargetsError("");

    try {
      let candidates = buildShareTargetsFromFriendsCorner(friends);

      if (candidates.length === 0) {
        const res = await axios.get("/rora/main/friends");
        const rawRows = Array.isArray(res.data?.friends) ? res.data.friends : [];
        const baseRows = rawRows
          .map((row) => normalizeFriendRow(row))
          .filter(Boolean)
          .map((row) => ({
            userId: row.userId,
            username: row.username,
            displayName: row.displayName,
            profilePicture: row.profilePicture,
          }));

        const hydrated = await Promise.all(baseRows.map(async (row) => {
          if (row.username && row.displayName && row.profilePicture) return row;
          try {
            const detailRes = await axios.post("/rora/main/pullUser", { identifier: row.userId });
            const fullUser = detailRes.data?.fUser;
            if (!fullUser) return row;
            return {
              userId: row.userId,
              username: String(fullUser.username || row.username || "").replace(/^@/, ""),
              displayName: String(fullUser.name || fullUser.username || row.displayName || row.username || `User ${row.userId}`),
              profilePicture: String(fullUser.pfp || row.profilePicture || ""),
            };
          } catch {
            return row;
          }
        }));

        candidates = dedupeUsersById(hydrated);
      }

      setShareTargets(candidates);
      if (candidates.length === 0) {
        setShareTargetsError("No friends available to share with.");
      }
    } catch (error) {
      setShareTargetsError(error?.response?.data?.error || "Failed to load friends for sharing.");
    } finally {
      setShareTargetsLoading(false);
    }
  }, [friends, shareTargets.length, shareTargetsLoading]);

  const buildFeedShareTarget = useCallback((packet) => {
    const contentId = String(packet?.content?.contentId || "").trim();
    if (!contentId) return null;

    const authorUsername = String(packet?.content?.authorUsername || "").replace(/^@/, "").trim();
    const authorDisplayName = String(
      packet?.content?.authorDisplayName
        || packet?.content?.authorName
        || packet?.content?.authorUsername
        || "Rora user"
    ).trim();
    const text = String(packet?.payload?.text || "").trim();
    const mediaItems = Array.isArray(packet?.payload?.mediaPresentation?.mediaItems)
      ? packet.payload.mediaPresentation.mediaItems.map((item, index) => normalizeMediaItem(item, index))
      : [];
    const thumbnailUrl = mediaItems.find((item) => !!item?.url)?.url || "";
    const packetId = String(packet?.packetId || contentId);
    const contentType = String(packet?.content?.contentType || "post").trim() || "post";
    const previewKind = contentType.toLowerCase().includes("tweet") ? "tweet" : "post";

    // Joined-verse feed packets carry a verseKey/verse_type — those rows live in
    // rora_posts with verse_type SET, so they must resolve via the verse-post
    // share path (getVersePostForShare). Sending type:"post" for them hits the
    // Main resolver which filters verse_type IS NULL and 404s.
    const packetVerseKey = resolvePacketVerseKey(packet);
    const isVersePacket = !!packetVerseKey;
    const shareType = isVersePacket ? "verse-post" : "post";

    return {
      type: shareType,
      id: contentId,
      slugSource: text || authorUsername || `post-${contentId}`,
      title: authorUsername ? `@${authorUsername} on Rora` : "Rora post",
      subtitle: packet?.verse?.verseName || "Rora Main",
      description: text || "Shared from Rora Main.",
      thumbnailUrl,
      preview: {
        kind: previewKind,
        text,
        mediaUrls: mediaItems.map((item) => item?.url).filter(Boolean),
        actor: {
          username: authorUsername,
          displayName: authorDisplayName,
          profilePicture: String(packet?.content?.authorPfp || packet?.content?.authorProfilePicture || "").trim(),
        },
        counts: {
          likeCount: Number(packet?.payload?.stats?.likeCount || 0) || 0,
          commentCount: Number(packet?.payload?.stats?.commentCount || 0) || 0,
          shareCount: Number(packet?.payload?.stats?.shareCount || 0) || 0,
        },
        createdAt: packet?.meta?.createdAt || packet?.content?.createdAt || null,
      },
      internalShare: {
        contentId,
        contentType,
        contentPreview: text.slice(0, 100) || null,
        enterVerseUrl: packet?.enterVerseUrl || null,
        navTarget: packet?.nav || null,
      },
      onInternalShareSuccess: () => {
        setShareIncrementsByPacketId((prev) => ({
          ...prev,
          [packetId]: Number(prev[packetId] || 0) + 1,
        }));
      },
    };
  }, []);

  const openShareModal = useCallback((packet) => {
    if (!packet) return;
    const target = buildFeedShareTarget(packet);
    if (!target) {
      toast.error("Missing packet details for share.");
      return;
    }
    setShareModalState({ open: true, packet, target });
  }, [buildFeedShareTarget]);

  const closeShareModal = useCallback(() => {
    setShareModalState({ open: false, packet: null, target: null });
    setSharingFriendId(null);
  }, []);

  const closeAppealModal = useCallback(() => {
    if (appealSubmitting) return;
    setAppealModalState({ open: false, appealMeta: null });
    setAppealDraft("");
  }, [appealSubmitting]);

  // The shared modal contract leaves Escape to the top layer, including
  // comments or Share opened over this preview.
  const postOverlayShellRef = useRef(null);

  const closePostOverlay = useCallback(() => {
    if (!postOverlayState || postOverlayCloseTimerRef.current) return;
    setPostOverlayClosing(true);
    postOverlayCloseTimerRef.current = window.setTimeout(() => {
      setPostOverlayState(null);
      setPostOverlayIndex(0);
      setPostOverlayClosing(false);
      postOverlayCloseTimerRef.current = null;
    }, exitMs(240));
  }, [postOverlayState]);
  useModalFocus({ active: Boolean(postOverlayState), containerRef: postOverlayShellRef, onEscape: closePostOverlay });

  const openPostOverlay = useCallback((packet, startIndex = 0) => {
    const presentation = getPacketFeedPresentation(packet);
    const recipeKey = String(presentation.recipeKey || "").toLowerCase();
    const nativeContent = packet?.payload?.extra?.recipeContent || {};
    const mediaRows = Array.isArray(packet?.payload?.mediaPresentation?.mediaItems)
      ? packet.payload.mediaPresentation.mediaItems
      : [];
    const mediaItems = mediaRows
      .map((row, index) => normalizeMediaItem(row, index))
      .filter((item) => !!item.url);
    if (mediaItems.length === 0 && recipeKey !== "reader") return;

    const boundedIndex = Math.max(0, Math.min(Number(startIndex || 0), mediaItems.length - 1));
    if (postOverlayCloseTimerRef.current) {
      window.clearTimeout(postOverlayCloseTimerRef.current);
      postOverlayCloseTimerRef.current = null;
    }
    setPostOverlayClosing(false);
    setPostOverlayState({
      postKey: String(packet?.packetId || packet?.content?.contentId || ""),
      text: String(packet?.payload?.text || "Shared on Main."),
      mediaItems,
      recipeKey,
      nativeContent,
      verseName: String(packet?.verse?.verseName || "Verse"),
      packet,
    });
    setPostOverlayIndex(boundedIndex);
  }, []);

  const overlayMediaItems = Array.isArray(postOverlayState?.mediaItems) ? postOverlayState.mediaItems : [];
  const overlayMediaCount = overlayMediaItems.length;
  const overlayActiveIndex = overlayMediaCount > 0
    ? Math.min(Number(postOverlayIndex || 0), overlayMediaCount - 1)
    : 0;

  const scrollOverlayToIndex = useCallback((nextIndex, behavior = "smooth") => {
    if (overlayMediaCount <= 1) return;
    const viewport = overlayViewportRef.current;
    if (!viewport) return;
    const bounded = ((Number(nextIndex) % overlayMediaCount) + overlayMediaCount) % overlayMediaCount;
    const width = viewport.clientWidth || viewport.getBoundingClientRect().width || 1;
    viewport.scrollTo({ left: bounded * width, behavior });
    setPostOverlayIndex((prev) => (prev === bounded ? prev : bounded));
  }, [overlayMediaCount]);

  const shiftPostOverlay = useCallback((delta) => {
    if (overlayMediaCount <= 1) return;
    scrollOverlayToIndex(overlayActiveIndex + delta);
  }, [overlayActiveIndex, overlayMediaCount, scrollOverlayToIndex]);

  const onOverlayViewportScroll = useCallback((event) => {
    if (overlayMediaCount <= 1) return;
    const viewport = event.currentTarget;
    const width = viewport.clientWidth || viewport.getBoundingClientRect().width || 1;
    const maxIndex = overlayMediaCount - 1;
    const nextIndex = Math.max(0, Math.min(maxIndex, Math.round(viewport.scrollLeft / width)));
    setPostOverlayIndex((prev) => (prev === nextIndex ? prev : nextIndex));
  }, [overlayMediaCount]);

  // Hardware back closes the focused post and lands back on the stream at the
  // same scroll position; it never leaves the feed.
  useDismissLayer(Boolean(postOverlayState), closePostOverlay);

  useEffect(() => {
    if (!postOverlayState) return;
    if (overlayMediaCount <= 0) return;
    const viewport = overlayViewportRef.current;
    if (!viewport) return;
    const width = viewport.clientWidth || viewport.getBoundingClientRect().width || 1;
    const bounded = Math.max(0, Math.min(overlayMediaCount - 1, Number(postOverlayIndex || 0)));
    viewport.scrollTo({ left: bounded * width, behavior: "auto" });
  }, [overlayMediaCount, postOverlayIndex, postOverlayState]);

  const sharePacketToFriend = useCallback(async (friendId) => {
    const packet = shareModalState.packet;
    if (!packet) return;

    const normalizedFriendId = Number(friendId);
    const contentId = String(packet?.content?.contentId || "").trim();
    const contentType = String(packet?.content?.contentType || "").trim();
    if (!normalizedFriendId || !contentId || !contentType) {
      toast.error("Missing packet details for share.");
      return;
    }

    const shareAction = getPacketAction(packet, "share");
    const endpoint = String(shareAction?.endpoint || "/rora/main/feed/share").trim();

    setSharingFriendId(normalizedFriendId);
    try {
      await axios.post(endpoint, {
        friendId: normalizedFriendId,
        contentId,
        contentType,
        contentPreview: String(packet?.payload?.text || "").trim().slice(0, 100) || null,
        navTarget: packet?.nav || null,
      });
      setShareIncrementsByPacketId((prev) => ({
        ...prev,
        [String(packet.packetId)]: Number(prev[String(packet.packetId)] || 0) + 1,
      }));
      toast.success("Shared with friend.");
      closeShareModal();
    } catch (error) {
      toast.error(error?.response?.data?.error || "Failed to share post.");
      setSharingFriendId(null);
    }
  }, [closeShareModal, shareModalState.packet]);

  const submitAppeal = useCallback(async (event) => {
    event.preventDefault();
    const appealMeta = appealModalState.appealMeta;
    if (!appealMeta || !String(appealDraft || "").trim()) return;

    setAppealSubmitting(true);
    try {
      await axios.post("/rora/main/moderation/appeal", {
        subject_type: appealMeta.subjectType,
        subject_id: appealMeta.subjectId,
        appellant_statement: String(appealDraft || "").trim(),
        subaccount_id: appealMeta.subaccountId || undefined,
      }, { withCredentials: true });

      toast.success("Your appeal has been submitted. You'll be notified of the outcome.");
      setHiddenAppeals((prev) => ({ ...prev, [appealMeta.key]: true }));
      closeAppealModal();
    } catch (error) {
      const status = Number(error?.response?.status || 0);
      const message = String(error?.response?.data?.error || "").toLowerCase();

      if (status === 409) {
        toast.error("You've already submitted an appeal for this content.");
      } else if (status === 400 && (message.includes("24-hour") || message.includes("cooling-off"))) {
        toast.error("Appeals can be submitted 24 hours after a decision is made. Please try again later.");
      } else if (status === 400) {
        setHiddenAppeals((prev) => ({ ...prev, [appealMeta.key]: true }));
        closeAppealModal();
      } else {
        toast.error("Something went wrong. Please try again.");
      }
    } finally {
      setAppealSubmitting(false);
    }
  }, [appealDraft, appealModalState.appealMeta, closeAppealModal]);

  const enterVerseFromPacket = useCallback(async (packet, options = {}) => {
    const deepLink = String(
      packet?.enterVerseUrl
      || getPacketAction(packet, "enter_verse")?.endpoint
      || ""
    ).trim();

    const safeDeepLink = deepLink
      ? getSafeNavigationTarget(deepLink, { allowExternal: false })
      : null;
    let deepLinkVerseKey = "";
    if (safeDeepLink) {
      try {
        const match = String(safeDeepLink.pathname || "").match(/\/verse\/([^/?#]+)/i);
        deepLinkVerseKey = normalizeVerseKey(match?.[1] ? decodeURIComponent(match[1]) : "");
      } catch {
        deepLinkVerseKey = "";
      }
    }

    const verseKey = normalizeVerseKey(packet?.nav?.verseKey || packet?.verse?.verseKey || deepLinkVerseKey);
    if (verseKey) {
      try {
        await Promise.race([
          emitVerseEnter({
            verseKey,
            surface: "feed",
            context: {
              source: "feed",
              ui: "packetCard",
              packetId: packet?.packetId || undefined,
            },
          }),
          new Promise((resolve) => setTimeout(resolve, 350)),
        ]);
      } catch {
        // Do not block deep-link navigation.
      }
    }

    const origin = rememberDeepLinkOrigin(buildDeepLinkOrigin(location, {
      focusId: options.focusId || feedAnchorId("packet", packet?.packetId),
      scrollY: typeof window !== "undefined" ? window.scrollY : null,
    }));
    const routeState = deepLinkDestinationState(origin, {
      // Legacy predefined posts carry a template key (e.g. "aesthetics") in
      // nav.params.verseId. Only a numeric instance ID can skip slug resolution.
      verseId: getPacketVerseIdentity(packet).verseId || undefined,
    });

    if (options.bundleEntry === true) {
      const slug = String(
        packet?.verse?.slug
        || packet?.nav?.params?.slug
        || packet?.nav?.verseKey
        || packet?.verse?.verseKey
        || deepLinkVerseKey
        || ""
      ).trim();
      const surface = String(packet?.nav?.params?.defaultSurface || "feed").trim() || "feed";
      const safeBundleTarget = slug
        ? getSafeNavigationTarget(`/verse/${encodeURIComponent(slug)}/${encodeURIComponent(surface)}`, { allowExternal: false })
        : null;
      if (safeBundleTarget) {
        navigate(toClientPath(safeBundleTarget), { state: routeState });
        return;
      }
    }

    if (safeDeepLink) {
      navigate(toClientPath(safeDeepLink), { state: routeState });
      return;
    }
    if (deepLink && !safeDeepLink) {
      toast.error("Blocked an unsafe verse link.");
    }

    if (!verseKey) return;
    const safeFallback = getSafeNavigationTarget(`/verse/${encodeURIComponent(verseKey)}`, {
      allowExternal: false,
    });
    if (!safeFallback) return;
    navigate(toClientPath(safeFallback), { state: routeState });
  }, [location, navigate]);

  const openFriendVersePost = useCallback((friendId, verseId, versePost = null) => {
    const parsedFriendId = Number(friendId);
    const verseKey = String(verseId || "").trim();
    if (!Number.isFinite(parsedFriendId) || parsedFriendId <= 0 || !verseKey) {
      logFriendsCornerDebug("error", "[FriendsCornerVerseDeepLink] Invalid deep-link inputs", {
        friendId,
        parsedFriendId,
        verseId,
        verseKey,
        versePost,
      });
      return;
    }

    const intentPayload = {
      surface: "profile",
      profileUserId: parsedFriendId,
      mode: "content",
      navTarget: {
        route: "profile",
        userId: parsedFriendId,
        verseId: verseKey,
        verseSlug: versePost?.slug || null,
        view: "content",
      },
      focusTarget: {
        surface: "profile",
        entityType: "verse_post",
        entityId: verseKey,
        action: "highlight",
        view: "content",
      },
    };

    logFriendsCornerDebug("info", "[FriendsCornerVerseDeepLink] Clicked Verse post", {
      verseId: verseKey,
      source: versePost,
      intent: intentPayload,
    });

    pushInboxFocusIntent(intentPayload);
    const profileSearch = `?versePost=${encodeURIComponent(verseKey)}`;
    logFriendsCornerDebug("info", "[FriendsCornerVerseDeepLink] Opening profile Verse post", {
      userId: parsedFriendId,
      verseId: verseKey,
      profileSearch,
    });
    openProfileForUser(parsedFriendId, { search: profileSearch });
  }, [openProfileForUser, pushInboxFocusIntent]);

  const renderPacketCard = useCallback((packet) => {
    const verseKey = packet?.verse?.verseKey;
    const meta = getVerseMeta(verseKey, metaMap);
    const presentation = getPacketFeedPresentation(packet);
    const appealMeta = resolveAppealMeta(packet, user?.id);
    const packetKey = String(packet?.packetId || packet?.content?.contentId || Math.random().toString(16).slice(2));
    const packetAnchorId = feedAnchorId("packet", packetKey);
    let card = null;
    const resolvedRendererId = resolveRenderer(
      presentation.recipeKey || verseKey,
      packet?.packetType,
      packet?.renderVariant
    );

    if (RECIPE_NATIVE_RENDERERS.has(resolvedRendererId)) {
      const Renderer = RENDERER_COMPONENTS[resolvedRendererId];
      card = (
        <Renderer
          packet={packet}
          meta={meta}
          onToggleLike={togglePacketLike}
          onComment={openComments}
          onSave={toggleSave}
          onShare={openShareModal}
          onEnterVerse={(nextPacket) => enterVerseFromPacket(nextPacket, { focusId: packetAnchorId })}
          onOpenOverlay={openPostOverlay}
          onOpenAuthorProfile={(userId) => openProfileForUser(userId)}
        />
      );
    } else if (isTileEligible(packet)) {
      card = (
        <JoinedVerseMediaTile
          packet={packet}
          meta={meta}
          shareIncrement={shareIncrementsByPacketId[String(packet.packetId)] || 0}
          enableDoubleTapLike={isTabletFeedLayout || isPhoneFeedLayout}
          canOpenCommentProfile={canOpenCommentProfile}
          onOpenCommentProfile={openCommentProfile}
          onMentionClick={openMentionProfile}
          onToggleSave={toggleSave}
          onOpenComments={openComments}
          onTogglePacketLike={togglePacketLike}
          onLikeChanged={handleLikeChanged}
          onOpenShare={openShareModal}
          onEnterVerse={(nextPacket) => enterVerseFromPacket(nextPacket, { focusId: packetAnchorId })}
          onOpenOverlay={openPostOverlay}
          onOpenAuthorProfile={(userId) => openProfileForUser(userId)}
          viewerUserId={user?.id}
          mobileMode={isPhoneFeedLayout}
        />
      );
    } else {
      const Renderer = RENDERER_COMPONENTS[resolvedRendererId] || RENDERER_COMPONENTS.GenericPacketCard;

      card = (
        <Renderer
          packet={packet}
          meta={meta}
          onToggleLike={togglePacketLike}
          onComment={openComments}
          onSave={toggleSave}
          onShare={openShareModal}
          onEnterVerse={(nextPacket) => enterVerseFromPacket(nextPacket, { focusId: packetAnchorId })}
          onOpenAuthorProfile={(userId) => openProfileForUser(userId)}
        />
      );
    }

    return (
      <div key={packetKey} id={packetAnchorId} className="main-feed-packet-shell" tabIndex={-1}>
        {card}
        {appealMeta && !hiddenAppeals[appealMeta.key] ? (
          <PacketModerationNotice
            appealMeta={appealMeta}
            onAppeal={() => setAppealModalState({ open: true, appealMeta })}
          />
        ) : null}
      </div>
    );
  }, [
    enterVerseFromPacket,
    handleLikeChanged,
    openComments,
    hiddenAppeals,
    metaMap,
    canOpenCommentProfile,
    openCommentProfile,
    openMentionProfile,
    openPostOverlay,
    openProfileForUser,
    openShareModal,
    shareIncrementsByPacketId,
    toggleSave,
    togglePacketLike,
    isTabletFeedLayout,
    isPhoneFeedLayout,
    user?.id,
  ]);

  const friendsCornerContent = (
    <>
      <div className="main-friends-corner-tablet-head">
        <div className="main-section-head main-friends-corner-head-copy">
          <h3>Friends Corner</h3>
          <p>Open a profile, or use its status bar to expand Verse activity.</p>
        </div>
      </div>
      <button
        type="button"
        className="main-friends-corner-tablet-close"
        onClick={() => {
          setTabletFriendsOpen(false);
          setMobileFriendsOpen(false);
        }}
        aria-label="Close Friends Corner"
        title="Close Friends Corner"
      >
        <ChevronLeft size={18} />
      </button>

      {loadingFriends ? (
        <div className="main-empty-state">
          <LoadingState />
        </div>
      ) : friendsError ? (
        <div className="main-empty-state is-error">
          <p>{friendsError}</p>
          <button type="button" onClick={loadFriends}>Retry</button>
        </div>
      ) : orderedFriends.length === 0 ? (
        <div className="main-empty-state">
          <p>No friends found.</p>
        </div>
      ) : (
        <div className="main-friends-list">
          {orderedFriends.map((friend) => {
            const friendId = Number(friend.userId);
            const isExpanded = expandedFriendId === friendId;
            const isClosing = closingFriendId === friendId;
            const isTrapdoorVisible = isExpanded || isClosing;
            const state = friendVerseState[friendId] || {};
            const rows = Array.isArray(state.rows)
              ? state.rows
              : (Array.isArray(friend.recentVerses) ? friend.recentVerses : []);

            return (
              <article key={`friend-row-${friendId}`} className={`main-friend-row${isExpanded ? " is-expanded" : ""}${isClosing ? " is-closing" : ""}`}>
                <div className="main-friend-sticky-shell">
                  <button
                    type="button"
                    className="main-friend-sticky"
                    onClick={() => void openFriendProfile(friendId)}
                    aria-label={`Open ${friend.displayName || friend.username || "friend"}'s profile`}
                  >
                    <span className="main-friend-main">
                      <span className="main-friend-avatar-wrap">
                        {friend.profilePicture ? (
                          <img src={friend.profilePicture} alt={friend.username || friend.displayName || "friend"} className="main-friend-avatar" />
                        ) : (
                          <span className="main-friend-avatar-fallback">
                            {String(friend.displayName || friend.username || "F").charAt(0).toUpperCase()}
                          </span>
                        )}
                        <span className={`main-presence-dot status-${friend.presenceStatus || "offline"}`} />
                      </span>

                      <span className="main-friend-row-copy">
                        <p>{friend.displayName || friend.username || `User ${friendId}`}</p>
                        <span>@{friend.username || `user-${friendId}`}</span>
                      </span>
                    </span>
                  </button>

                  <div className="main-friend-row-status-bar">
                    <button
                      type="button"
                      className={`main-friend-row-status-trigger${Number(friend.unseenCount || 0) > 0 ? " is-unseen" : ""}`}
                      onClick={() => onFriendToggle(friend)}
                      aria-expanded={isExpanded}
                      aria-label={friend.hasVersePosts ? "Toggle recent Verse posts" : "Toggle Verse activity"}
                    >
                      {Number(friend.unseenCount || 0) > 0 ? (
                        <span className="main-friend-unseen-pill">{friend.unseenCount} new</span>
                      ) : (
                        <span className="main-friend-row-status-note">{friend.hasVersePosts ? "No new Verses" : "No Verses yet"}</span>
                      )}
                    </button>
                  </div>
                </div>

                <div className={`main-friend-trapdoor${isTrapdoorVisible ? " is-visible" : ""}${isExpanded ? " is-open" : ""}`}>
                  <div className="main-friend-trapdoor-inner">
                    {!friend.hasVersePosts ? (
                      <p className="main-muted-copy">@{friend.username || "friend"} has not published a Verse yet.</p>
                    ) : state.loading && rows.length === 0 ? (
                      <LoadingState compact className="main-muted-copy" />
                    ) : state.error ? (
                      <p className="main-muted-copy">{state.error}</p>
                    ) : rows.length === 0 ? (
                      <p className="main-muted-copy">No recent Verse posts available.</p>
                    ) : (
                      <div className="main-friend-verse-list">
                        {rows.slice(0, 2).map((versePost) => {
                          const versePostId = versePost.verseId || versePost.versePostId;
                          const visual = versePost.heroImageUrl || versePost.backgroundImageUrl || "";
                          return (
                          <button
                            key={`friend-verse-${friendId}-${versePostId}`}
                            type="button"
                            className={`main-friend-verse-entry${visual ? " has-visual" : ""}`}
                            style={visual ? {
                              backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.12), rgba(0,0,0,.86)), url(${visual})`,
                              backgroundPosition: versePost.heroImagePosition || versePost.backgroundImagePosition || "50% 50%",
                            } : undefined}
                            onClick={() => {
                              openFriendVersePost(friendId, versePostId, versePost);
                              if (isPhoneFeedLayout) setMobileFriendsOpen(false);
                            }}
                          >
                            <span className="main-friend-verse-recipe">
                              {String(versePost.recipeKey || "Verse").replace(/_/g, " ")}
                            </span>
                            <span className="main-friend-verse-copy">
                              <strong>{versePost.name || versePost.slug || "Untitled Verse"}</strong>
                              {versePost.tagline || versePost.description ? <small>{versePost.tagline || versePost.description}</small> : null}
                              <time>{formatShortDate(versePost.createdAt)}</time>
                            </span>
                          </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );

  if (feedDenial) return <section className={`main-section main-feed-section${isPhoneFeedLayout ? " is-phone-feed" : ""}`} data-feed-access-denied="true">
    <div className="main-empty-state is-error" role="alert">
      <p>{feedDenial}</p>
      <button type="button" disabled={loadingFeed || loadingMore} onClick={() => loadFeed({ append: false })}>Try again</button>
    </div>
  </section>;

  return (
    <section className={`main-section main-feed-section${isPhoneFeedLayout ? " is-phone-feed" : ""}`}>
      <div className={`main-feed-tablet-fab-shell${tabletFriendsOpen ? " is-hidden" : ""}`}>
        <button
          type="button"
          className="main-feed-tablet-fab"
          onClick={() => setTabletFriendsOpen(true)}
          aria-label="Open Friends Corner"
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="main-feed-grid">
        <div className="main-feed-stream" data-tutorial-anchor="feed-stream">
          {isPhoneFeedLayout ? null : (
            <div className="main-section-head main-feed-head">
              <div>
                <h2>Joined Verse Feed</h2>
              </div>
            </div>
          )}
          {phoneTopbarSlot ? createPortal(
            <button
              type="button"
              className="main-mobile-icon-btn main-feed-topbar-friends"
              ref={friendsTriggerRef}
              onClick={() => setMobileFriendsOpen(true)}
              aria-label="Open Friends Corner"
              title="Friends Corner"
            >
              <UsersRound size={18} aria-hidden="true" />
              {unseenFriendUpdates > 0 ? (
                <span>{unseenFriendUpdates > 99 ? "99+" : unseenFriendUpdates}</span>
              ) : null}
            </button>,
            phoneTopbarSlot,
          ) : null}

          {feedFeedback && feedError && packets.length > 0 ? <div className="main-empty-state is-error" role="alert">
            <p>{feedError}</p>
            <button type="button" disabled={loadingFeed || loadingMore} onClick={() => loadFeed({ append: failedFeedAppend.current })}>Try again</button>
          </div> : null}
          {loadingFeed && packets.length === 0 ? (
            <div className="main-empty-state">
              <LoadingState />
            </div>
          ) : feedError && packets.length === 0 ? (
            <div className="main-empty-state is-error">
              <p>{feedError}</p>
              <button type="button" disabled={loadingMore} onClick={() => loadFeed({ append: failedFeedAppend.current })}>Retry</button>
            </div>
          ) : packets.length === 0 ? (
            <div className="main-empty-state">
              <p>{hasMorePackets ? 'No posts in this part of the feed.' : 'No verse packets yet.'}</p>
              {hasMorePackets ? <button type="button" disabled={loadingMore} onClick={() => loadFeed({ append: true })}>
                {loadingMore ? 'Loading more posts…' : 'Load more posts'}
              </button> : null}
            </div>
          ) : (
            <>
              <div ref={packetListRef} className="main-packet-list">
                <div className={`main-feed-bundle-list main-joined-grid${isTabletFeedLayout ? " is-tablet-single-column" : ""}${isPhoneFeedLayout ? " is-phone-single-column" : ""}`}>
                  {feedBundles.map((bundle) => {
                    const count = bundle.packets.length;
                    const noun = bundle.presentation.itemLabel || "item";
                    const firstPacket = bundle.packets[0] || null;
                    const bundleAnchorId = feedAnchorId("bundle", bundle.bundleId);
                    return (
                      <section
                        key={bundle.bundleId}
                        id={bundleAnchorId}
                        tabIndex={-1}
                        className={`main-feed-bundle is-${bundle.presentation.layout}${bundle.isRemainder ? " is-remainder" : ""}`}
                        aria-labelledby={`${bundle.bundleId}-title`}
                      >
                        <header className="main-feed-bundle-head">
                          <div>
                            <span>{bundle.presentation.bundleLabel}</span>
                            <h3 id={`${bundle.bundleId}-title`}>{bundle.verse.verseName}</h3>
                            <p>
                              {count} {noun}{count === 1 ? "" : "s"} from this Verse
                              {bundle.isRemainder ? " · more from the same source" : ""}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => firstPacket && enterVerseFromPacket(firstPacket, {
                              bundleEntry: true,
                              focusId: bundleAnchorId,
                            })}
                          >
                            Open Verse <ExternalLink size={13} />
                          </button>
                        </header>
                        <div className="main-feed-bundle-grid">
                          {bundle.packets.map((packet) => renderPacketCard(packet))}
                        </div>
                      </section>
                    );
                  })}
                </div>
                {loadingMore ? (
                  <div className="main-feed-infinite-loader" role="status" aria-live="polite">
                    <Loader2 size={15} className="spin" aria-hidden="true" />
                    <span>Loading more posts…</span>
                  </div>
                ) : hasMorePackets ? (
                  <div className="main-feed-infinite-sentinel" aria-hidden="true" />
                ) : null}
              </div>
            </>
          )}
        </div>

        <aside className={`main-friends-corner${tabletFriendsOpen ? " is-tablet-open" : ""}`}>
          {friendsCornerContent}
        </aside>
      </div>

      {isPhoneFeedLayout ? (
        <MobileBottomSheet
          open={mobileFriendsOpen}
          title="Friends Corner"
          kicker="Feed"
          onClose={closeFriends}
          onDismissStart={cancelFriendsReturn}
          returnFocus={() => friendsOwner() ? friendsTriggerRef.current : null}
          className="main-friends-sheet"
          labelledBy="main-feed-mobile-friends-title"
        >
          <div className="main-feed-mobile-friends-sheet" ref={attachMobileFriends}>
            {friendsCornerContent}
          </div>
        </MobileBottomSheet>
      ) : null}

      {isTabletFeedLayout ? (
        <div
          ref={tabletActionPillRef}
          className={`main-feed-tablet-actions-shell${tabletActionsOpen ? " is-open" : ""}`}
        >
          <div className={`main-feed-tablet-actions-panel${tabletActionsOpen ? " is-open" : ""}`} aria-hidden={!tabletActionsOpen}>
            <>
              <button
                type="button"
                className="main-feed-tablet-actions-close"
                onClick={() => setTabletActionsOpen(false)}
                aria-label="Close feed actions"
              >
                <ChevronRight size={16} />
              </button>
              <div className="main-feed-tablet-actions-pill" role="menu" aria-label="Feed tablet actions">
                <button
                  type="button"
                  className="main-circle-btn"
                  onClick={() => {
                    setVerseSettingsOpen((prev) => !prev);
                    setTabletActionsOpen(false);
                  }}
                  aria-label="Verse settings"
                  title="Verse settings"
                >
                  <Settings2 size={16} />
                </button>
                <button
                  type="button"
                  className="main-circle-btn"
                  onClick={() => {
                    navigate("/settings");
                    setTabletActionsOpen(false);
                  }}
                  aria-label="Main settings"
                  title="Main settings"
                >
                  <Settings size={16} />
                </button>
                <SupportQuickActionButtons onAfterAction={() => setTabletActionsOpen(false)} />
              </div>
            </>
          </div>
          <button
            type="button"
            className={`main-feed-tablet-actions-fab${tabletActionsOpen ? " is-hidden" : ""}`}
            onClick={() => setTabletActionsOpen(true)}
            aria-label="Open feed actions"
          >
            <ChevronLeft size={18} />
          </button>
        </div>
      ) : null}

      {commentsSelection ? <MainCommentsSheet packet={commentsSelection.packet} open={commentsSelection.open}
        onClose={() => setCommentsSelection(previous => previous ? { ...previous, open: false } : null)}
        onCountChange={changeCommentCount} canOpenProfile={canOpenCommentProfile} onProfile={openCommentProfile} onMention={openMentionProfile} /> : null}
      <ShareSheetModal
        open={shareModalState.open}
        target={shareModalState.target}
        onClose={closeShareModal}
      />
      {postOverlayState ? renderFeedFocusOverlay(
        <div
          className={`main-feed-post-overlay-backdrop${postOverlayClosing ? " is-closing" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-label="Post"
          onMouseDown={closePostOverlay}
        >
          <div
            ref={postOverlayShellRef}
            className={`main-feed-post-overlay-shell${postOverlayState.recipeKey === "reader" ? " is-reader-preview" : ""}`}
            onMouseDown={(event) => event.stopPropagation()}
          >
            {postOverlayState.recipeKey === "reader" ? <header className="main-reader-preview-header">
              <strong><VerseName packet={postOverlayState.packet} presentation={previewPresentation} /></strong>
              <button type="button" className="main-subtle-close" aria-label="Close preview" onClick={closePostOverlay}><X size={17} /></button>
            </header> : null}
            <div className={`main-feed-post-overlay-frame${postOverlayState.recipeKey === "reader" ? " is-reader-work" : ""}${postOverlayState.recipeKey === "showcase_wall" ? " is-showcase-work" : ""}`}>
              {postOverlayState.recipeKey === "reader" ? (
                <article className="main-feed-reader-overlay">
                  <span>{postOverlayState.nativeContent?.topic || "Reader work"}</span>
                  <h3 style={{ fontFamily: previewPresentation.workFont }}>{postOverlayState.nativeContent?.title || "Untitled work"}</h3>
                  {postOverlayState.nativeContent?.sourceLabel ? <small>{postOverlayState.nativeContent.sourceLabel}</small> : null}
                  <div>{postOverlayState.text}</div>
                </article>
              ) : null}
              {postOverlayState.recipeKey !== "reader" && overlayMediaCount > 0 ? (
                <div
                  ref={overlayViewportRef}
                  className="main-feed-post-overlay-viewport"
                  onScroll={onOverlayViewportScroll}
                >
                  {overlayMediaItems.map((item, index) => (
                    <div key={`overlay-media-${postOverlayState?.postKey}-${index}`} className="main-feed-post-overlay-slide">
                      {isVideoMedia(item) ? (
                        <ProtectedVideo
                          src={item.url}
                          controls
                          autoPlay={index === overlayActiveIndex}
                          preload="metadata"
                          className="main-feed-post-overlay-media"
                        />
                      ) : (
                        <ProtectedImage
                          src={item.url}
                          alt={postOverlayState.text || "Focused post"}
                          className="main-feed-post-overlay-media"
                        />
                      )}
                    </div>
                  ))}
                </div>
              ) : postOverlayState.recipeKey !== "reader" ? (
                <div className="main-media-empty">Media unavailable</div>
              ) : null}

              {overlayMediaCount > 1 ? (
                <>
                  <button
                    type="button"
                    className="main-feed-post-overlay-nav is-left"
                    onClick={() => shiftPostOverlay(-1)}
                    aria-label="Previous media"
                    title="Previous media"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    className="main-feed-post-overlay-nav is-right"
                    onClick={() => shiftPostOverlay(1)}
                    aria-label="Next media"
                    title="Next media"
                  >
                    <ChevronRight size={18} />
                  </button>
                  <div className="main-feed-post-overlay-indicator">{overlayActiveIndex + 1}/{overlayMediaCount}</div>
                  <div className="main-feed-post-overlay-dots">
                    {overlayMediaItems.map((_, index) => (
                      <button
                        key={`overlay-dot-${postOverlayState?.postKey}-${index}`}
                        type="button"
                        className={`main-feed-post-overlay-dot${index === overlayActiveIndex ? " is-active" : ""}`}
                        onClick={() => scrollOverlayToIndex(index)}
                        aria-label={`Go to media ${index + 1}`}
                      />
                    ))}
                  </div>
                </>
              ) : null}
            </div>
            {postOverlayState.recipeKey === "showcase_wall" ? (
              <div className="main-feed-showcase-overlay-meta">
                <div>
                  <span>{postOverlayState.verseName}</span>
                  <h3>{postOverlayState.nativeContent?.title || "Untitled work"}</h3>
                  {[postOverlayState.nativeContent?.medium, postOverlayState.nativeContent?.year, postOverlayState.nativeContent?.series].filter(Boolean).length ? (
                    <p>{[postOverlayState.nativeContent?.medium, postOverlayState.nativeContent?.year, postOverlayState.nativeContent?.series].filter(Boolean).join(" · ")}</p>
                  ) : null}
                  {postOverlayState.nativeContent?.statement ? <p>{postOverlayState.nativeContent.statement}</p> : null}
                  {postOverlayState.nativeContent?.credits ? <small>Credits · {postOverlayState.nativeContent.credits}</small> : null}
                </div>
                <button type="button" onClick={() => { enterVerseFromPacket(postOverlayState.packet); closePostOverlay(); }}>
                  Enter Verse <ExternalLink size={14} />
                </button>
              </div>
            ) : postOverlayState.recipeKey === "reader" ? (
              <div className="main-feed-reader-overlay-footer">
                <RecipeActions packet={packets.find((packet) => packet.packetId === postOverlayState.packet.packetId) || postOverlayState.packet}
                  onToggleLike={togglePacketLike}
                  onComment={openComments} onSave={toggleSave} onShare={openShareModal} onEnterVerse={enterVerseFromPacket} hideEnter compact />
                <button type="button" onClick={() => { enterVerseFromPacket(postOverlayState.packet); closePostOverlay(); }}>
                  Enter Verse <ExternalLink size={14} />
                </button>
              </div>
            ) : (
              <p className="main-feed-post-overlay-caption">
                <MentionRichText text={postOverlayState.text || "Shared on Main."} mentionClassName="main-mention-inline-btn" onMentionClick={openMentionProfile} />
              </p>
            )}
          </div>
        </div>
      ) : null}

      <MainSurfaceModal
        open={appealModalState.open}
        title="Appeal this decision"
        subtitle="You can submit one appeal for this content. If approved, it will be restored."
        onClose={closeAppealModal}
      >
        <form className="main-support-form" onSubmit={submitAppeal}>
          <div className="main-feed-appeal-meta">
            <span>Content type: {appealModalState.appealMeta?.subjectType || "post"}</span>
            <span>Status: {String(appealModalState.appealMeta?.moderationState || "").replace(/_/g, " ")}</span>
          </div>

          {appealModalState.appealMeta?.reasonCodes?.length ? (
            <div className="main-feed-appeal-reasons">
              {appealModalState.appealMeta.reasonCodes.map((reasonCode) => (
                <span key={reasonCode}>{reasonCode}</span>
              ))}
            </div>
          ) : null}

          <label className="main-support-field">
            <span>Appellant statement</span>
            <textarea
              value={appealDraft}
              onChange={(event) => setAppealDraft(event.target.value)}
              placeholder="Explain why you believe this decision was made in error"
              rows={5}
              required
            />
          </label>

          <div className="main-support-actions">
            <button type="submit" className="main-settings-connected-btn" disabled={appealSubmitting}>
              {appealSubmitting ? "Submitting..." : "Submit appeal"}
            </button>
          </div>
        </form>
      </MainSurfaceModal>
    </section>
  );
}
