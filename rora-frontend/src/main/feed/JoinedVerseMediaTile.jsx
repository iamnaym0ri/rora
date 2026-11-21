import usePostImageGallery from '../../components/media/usePostImageGallery.jsx';
import { postImageVerseId } from '../../components/media/postImageScope.js';
import { acknowledgedLikeCount } from './postCounts.js';
import { PostImage, PostVideo } from './PostMedia.jsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Bookmark, ChevronLeft, ChevronRight, ExternalLink, Flag, Heart, MessageCircle, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import axios from '../../axios.jsx';
import CommentTime, { EditedMark } from '../../components/discussion/CommentTime.jsx';
import { isTextEntry } from '../../components/threadActions/menuFocus.js';
import { toLayoutLength } from '../../displayScale/displayScale.js';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import { useDurableDraft } from '../../platform/useDurableDraft.js';
import { useReliableAction } from '../../platform/useReliableAction.js';
import RecoveryActions from '../../platform/RecoveryActions.jsx';
import useDismissLayer from '../../platform/useDismissLayer.js';
import { useDoubleTapAction } from '../../utils/useDoubleTapAction.js';
import LoadingState from '../../components/LoadingState.jsx';
import MentionRichText from '../components/MentionRichText.jsx';
import PostMoreMenu from '../components/PostMoreMenu.jsx';
import { useUserModeration } from '../moderation/userModerationContext.js';
import { postReportSubject } from '../moderation/reportSubmission.js';
import { REPORT_SUBJECT_TYPES } from '../moderation/reportCatalog.js';
import { MobileOverlayLayer } from '../mobile/MobileOverlayPrimitives.jsx';
import useModalFocus from '../mobile/useModalFocus.js';
import { normalizeAvatarSource } from '../utils/profileDefaults.js';
import { formatShortDate } from '../utils/verseVisuals.js';
import { getPacketAction, isVideoMedia, normalizeMediaItem, normalizeVerseKey } from './packetMedia.js';
import { packetShareAvailable } from './recipeStats.js';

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


function formatCount(value) {
  const count = Number(value || 0);
  if (!Number.isFinite(count) || count <= 0) return "0";
  if (count >= 1000000) return `${(count / 1000000).toFixed(1).replace(".0", "")}M`;
  if (count >= 1000) return `${(count / 1000).toFixed(1).replace(".0", "")}K`;
  return String(Math.round(count));
}


function resolveVerseBadgeDecor(verseKey) {
  const key = normalizeVerseKey(verseKey);
  if (key === "aesthetics" || key === "aesthetic") return "✦";
  if (key === "anime") return "✿";
  if (key === "tech") return "⚙";
  if (key === "car") return "⚡";
  return "✦";
}


function MediaCell({ packet, item, alt = "Verse media", maxHeightClass = "", onLoad, forceHeight, eager = false }) {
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
      <PostVideo post={packet}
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
    <PostImage post={packet}
      src={item.url}
      alt={alt}
      className={`main-media-asset ${maxHeightClass}`.trim()}
      style={forcedStyle}
      aspectRatio={reserved}
      loading={eager ? "eager" : "lazy"}
      onLoad={onLoad}
    />
  );
}


function compactCommentReply(value) { return value ? { id: value.id, username: value.username } : null; }


export default function JoinedVerseMediaTile({
  staticPreview = false,
  mainChrome = false,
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

  const { openReport } = useUserModeration();
  const postReport = postReportSubject(packet, viewerUserId);
  const reportOrigin = packet?.content?.verseType ? "verse" : "main";
  const canReportPost = Boolean(postReport);

  const reportSubject = useCallback((subjectType, subjectId, person) => openReport({
    subjectType,
    subjectId,
    originArchitecture: reportOrigin,
    verseType: packet?.content?.verseType || null,
    subaccountId: null,
    userId: person?.userId ?? null,
    username: person?.username || null,
    displayName: person?.username || null,
  }), [openReport, reportOrigin, packet?.content?.verseType]);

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
  }, [packet?.packetId, initialLiked]);
  useEffect(() => {
    setLikeCount(initialLikeCount);
  }, [packet?.packetId, initialLikeCount]);
  useEffect(() => {
    setCommentCount(initialCommentCount);
  }, [packet?.packetId, initialCommentCount]);

  useEffect(() => {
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
  }, [packet?.packetId]);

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
      setLikedByMe(nextLiked);
      const resolvedCount = acknowledgedLikeCount(res?.data, packet, likeCount);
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

  const imageGallery = usePostImageGallery({ post: packet, items: mediaItems, verseId: postImageVerseId(packet), onIndexChange: index => scrollCarouselTo(index, 'auto') });
  const openMediaOverlay = () => {
    if (staticPreview) { onOpenOverlay?.(packet, carouselIndex); return; }
    if (!isVideoMedia(mediaItems[carouselIndex])) imageGallery.open(carouselIndex);
    else onOpenOverlay?.(packet, carouselIndex);
  };

  // 2.2.17 item 3: a double tap always answers with the heart; it likes an
  // unliked post and never unlikes.
  const handleMediaDoubleLike = useCallback(() => {
    if (!enableDoubleTapLike || !likeAction?.endpoint) return;
    if (likedByMe || likePending) { setLikeBurstKey((prev) => prev + 1); return; }
    void onToggleLike();
  }, [enableDoubleTapLike, likeAction?.endpoint, likePending, likedByMe, onToggleLike]);

  const mediaDoubleTap = useDoubleTapAction({
    enabled: enableDoubleTapLike,
    onDoubleTap: handleMediaDoubleLike,
    onSingleTap: openMediaOverlay,
  });

  const mediaInteractionHandlers = enableDoubleTapLike
    ? {
        onClick: event => { if (!event.target.closest('video, button')) { event.currentTarget.closest('.main-media-tile-media')?.focus({ preventScroll: true }); mediaDoubleTap.onClick(event); } },
        onDoubleClick: event => { if (!event.target.closest('video, button')) mediaDoubleTap.onDoubleClick(event); },
        onTouchStart: event => { if (!event.target.closest('video, button')) mediaDoubleTap.onTouchStart(event); },
        onTouchMove: event => { if (!event.target.closest('video, button')) mediaDoubleTap.onTouchMove(event); },
        onTouchEnd: event => { if (!event.target.closest('video, button')) mediaDoubleTap.onTouchEnd(event); },
        onTouchCancel: event => { if (!event.target.closest('video, button')) mediaDoubleTap.onTouchCancel(event); },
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
            className={`main-media-carousel-viewport${enableDoubleTapLike ? " is-double-tap" : ""}`}
            style={carouselBaselineHeight ? { height: carouselBaselineHeight } : undefined}
            onScroll={onCarouselScroll}
            {...mediaInteractionHandlers}
          >
            {mediaItems.map((item, index) => (
              <div key={`page-${packet?.packetId}-${index}`} className="main-media-carousel-slide">
                <MediaCell packet={packet} eager={staticPreview}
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
      // 2.2.19p (iMac): `is-double-tap` lets main.css stop iOS's image menu on a hold, as on a Showcase picture.
      <div className={`main-media-single${enableDoubleTapLike ? " is-double-tap" : ""}`} {...mediaInteractionHandlers}>
        <MediaCell packet={packet} eager={staticPreview} item={mediaItems[0]} alt={packet?.payload?.text || "Verse media"} maxHeightClass="is-single" />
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
  const reportPost = () => { if (postReport) void openReport(postReport); };
  const likeButton = (
    <button
      type="button"
      className={`main-media-tile-action${likedByMe ? " is-on is-liked" : ""}`}
      onClick={onToggleLike}
      disabled={!likeAction?.endpoint}
      aria-busy={likePending ? "true" : undefined}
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
  // Release 2.2.19k (owner, E15): a post of an invite-only Verse has no share button (recipeStats.js).
  const shareButton = !packetShareAvailable(packet) ? null : (
    <button
      type="button"
      className="main-media-tile-action"
      onClick={() => onOpenShare?.(packet)}
      aria-label="Share post"
    >
      <Send size={14} />
      {formatCount(shareCount)}
    </button>
  );
  const enterButton = (
    <button
      type="button"
      className="main-media-tile-action is-enter"
      onClick={() => onEnterVerse?.(packet)}
      aria-label="Enter verse"
      data-post-enter="true"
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
        {mainChrome ? null : mobileMode ? (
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
        role="button"
        tabIndex={0}
        onClick={!enableDoubleTapLike ? event => { if (!event.target.closest('button, video, a')) { event.currentTarget.focus({ preventScroll: true }); openMediaOverlay(); } } : undefined}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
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
        {staticPreview ? <div className="main-media-tile-actions-main">
          <span className="main-media-tile-action"><Heart size={14} />{formatCount(initialLikeCount)}</span>
          <span className="main-media-tile-action"><MessageCircle size={14} />{formatCount(initialCommentCount)}</span>
        </div> : mobileMode ? (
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
      {imageGallery.viewer}
      {!staticPreview ? <MobileOverlayLayer enabled={mobileMode}>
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
                          <small><CommentTime value={comment.createdAt} /></small>
                        </div>
                      </div>
                      {String(editingCommentId || "") === String(comment.id) ? (
                        <form className="main-media-comment-edit" onSubmit={(event) => { event.preventDefault(); void saveCommentEdit(comment); }}>
                          <textarea value={commentEditDraft} onChange={(event) => setCommentEditDraft(event.target.value)} maxLength={2000} autoFocus />
                          <div><button type="submit" disabled={!commentEditDraft.trim() || String(mutatingCommentId || "") === String(comment.id)}>Save</button><button type="button" onClick={() => setEditingCommentId(null)}>Cancel</button></div>
                        </form>
                      ) : (
                        <p className="main-media-comment-text">
                          <MentionRichText text={comment.text} mentionClassName="main-mention-inline-btn" onMentionClick={onMentionClick} /><EditedMark edited={comment.editedAt} />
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
                                  <small><CommentTime value={reply.createdAt} /></small>
                                </div>
                              </div>
                              {String(editingCommentId || "") === String(reply.id) ? (
                                <form className="main-media-comment-edit" onSubmit={(event) => { event.preventDefault(); void saveCommentEdit(reply); }}>
                                  <textarea value={commentEditDraft} onChange={(event) => setCommentEditDraft(event.target.value)} maxLength={2000} autoFocus />
                                  <div><button type="submit" disabled={!commentEditDraft.trim() || String(mutatingCommentId || "") === String(reply.id)}>Save</button><button type="button" onClick={() => setEditingCommentId(null)}>Cancel</button></div>
                                </form>
                              ) : (
                                <p className="main-media-comment-text">
                                  <MentionRichText text={reply.text} mentionClassName="main-mention-inline-btn" onMentionClick={onMentionClick} /><EditedMark edited={reply.editedAt} />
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
                aria-label="Send comment"
                onClick={onSubmitComment}
                disabled={postingComment || Boolean(supportsReliableComment && reliableComment.pending) || !String(draftText || "").trim()}
              >
                <ArrowUp size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </MobileOverlayLayer> : null}
    </article>
  );
}
