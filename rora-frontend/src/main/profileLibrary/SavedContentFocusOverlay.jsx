import usePostImageGallery from '../../components/media/usePostImageGallery.jsx';
import { postImageVerseId } from '../../components/media/postImageScope.js';
import { PostImage, PostVideo, RemovedPost } from '../feed/PostMedia.jsx';
import { postMediaView } from '../contracts/postAdmission.js';
import { useDurableDraft } from '../../platform/useDurableDraft.js';
import { useReliableAction } from '../../platform/useReliableAction.js';
import RecoveryActions from '../../platform/RecoveryActions.jsx';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import useDismissLayer from "../../platform/useDismissLayer.js";
import ProtectedImage from "../../components/media/ProtectedImage.jsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import useModalFocus from "../mobile/useModalFocus.js";
import { readLayoutViewport } from "../../displayScale/displayScale.js";
import {
  BookmarkX,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  Loader2,
  MessageCircle,
  ArrowUp,
  Send as Share2,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import axios from "../../axios.jsx";
import useBodyScrollLock from "../mobile/useBodyScrollLock.js";
import {
  getSavedInteractionEndpoints,
  getSavedMediaItems,
  getSavedPacketAction,
  getSavedRecipeKey,
  getSavedTitle,
  normalizeSavedComment,
} from "./savedContentPresentation.js";

const SAVED_FOCUS_EXIT_MS = 240;

function compactCount(value) {
  const count = Math.max(0, Number(value || 0) || 0);
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(".0", "")}K`;
  return String(Math.round(count));
}

function SavedFocusMedia({ packet, mediaItems, title }) {
  const viewportRef = useRef(null);
  const mediaDimensionsRef = useRef(new Map());
  const [activeIndex, setActiveIndex] = useState(0);
  const imageGallery = usePostImageGallery({ post: packet, items: mediaItems, verseId: postImageVerseId(packet), onIndexChange: setActiveIndex });

  const applyMediaFit = useCallback((index) => {
    const viewport = viewportRef.current;
    const shell = viewport?.closest?.(".main-profile-saved-focus-shell");
    const dimensions = mediaDimensionsRef.current.get(index);
    if (!viewport || !shell || !dimensions) return;

    // Layout pixels: the fitted size is written as CSS lengths on the shell.
    const layoutViewport = readLayoutViewport();
    const viewportWidth = Math.max(320, Number(layoutViewport.width || 0));
    const viewportHeight = Math.max(480, Number(layoutViewport.height || 0));
    const phoneLayout = viewportWidth <= 720;
    const maxWidth = Math.max(260, Math.min(920, viewportWidth - (phoneLayout ? 32 : 72)));
    let maxHeight = Math.max(220, Math.min(780, viewportHeight - (phoneLayout ? 238 : 190)));
    // Where the card is capped at what the screen shows (phones, main.css), the
    // media gets what the card's other parts leave, so a tall picture is
    // restricted instead of running the card past the screen (owner, 8B).
    const frame = viewport.closest(".main-feed-post-overlay-frame");
    const cardCap = Number.parseFloat(getComputedStyle(shell).maxHeight);
    if (frame && Number.isFinite(cardCap)) {
      const rest = shell.scrollHeight - frame.offsetHeight;
      maxHeight = Math.max(160, Math.min(maxHeight, cardCap - rest));
    }
    const minimumWidth = Math.min(phoneLayout ? maxWidth : 732, maxWidth);
    const scale = Math.min(maxWidth / dimensions.width, maxHeight / dimensions.height);
    const aspectWidth = dimensions.width * scale;
    const fittedWidth = Math.max(minimumWidth, aspectWidth);
    const fittedHeight = Math.min(maxHeight, fittedWidth / (dimensions.width / dimensions.height));

    shell.style.setProperty("--saved-focus-media-width", `${Math.round(fittedWidth)}px`);
    shell.style.setProperty("--saved-focus-media-height", `${Math.round(fittedHeight)}px`);
    shell.dataset.savedMediaFit = aspectWidth < minimumWidth
      ? "minimum"
      : "intrinsic";
  }, []);

  useEffect(() => {
    setActiveIndex(0);
    mediaDimensionsRef.current.clear();
    const shell = viewportRef.current?.closest?.(".main-profile-saved-focus-shell");
    if (shell) {
      delete shell.dataset.savedMediaFit;
      shell.style.removeProperty("--saved-focus-media-width");
      shell.style.removeProperty("--saved-focus-media-height");
    }
  }, [mediaItems]);

  useEffect(() => {
    const animationFrame = window.requestAnimationFrame(() => applyMediaFit(activeIndex));
    return () => window.cancelAnimationFrame(animationFrame);
  }, [activeIndex, applyMediaFit]);

  useEffect(() => {
    const onResize = () => applyMediaFit(activeIndex);
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, [activeIndex, applyMediaFit]);

  const rememberMediaDimensions = useCallback((index, event) => {
    const media = event.currentTarget;
    const width = Number(media?.naturalWidth || media?.videoWidth || 0);
    const height = Number(media?.naturalHeight || media?.videoHeight || 0);
    if (!(width > 0 && height > 0)) return;
    mediaDimensionsRef.current.set(index, { width, height });
    if (index === activeIndex) applyMediaFit(index);
  }, [activeIndex, applyMediaFit]);

  const scrollTo = useCallback((nextIndex) => {
    if (mediaItems.length <= 1) return;
    const bounded = ((Number(nextIndex) % mediaItems.length) + mediaItems.length) % mediaItems.length;
    setActiveIndex(bounded);
  }, [mediaItems.length]);

  return (
    <>
      <div
        ref={viewportRef}
        className="main-feed-post-overlay-viewport"
      >
        {mediaItems.map((media, index) => (
          <div
            key={media.key || `${media.url}-${index}`}
            className={`main-feed-post-overlay-slide${index === activeIndex ? " is-active" : ""}`}
            aria-hidden={index !== activeIndex}
          >
            {media.kind === "video" ? (
              <PostVideo post={packet}
                src={media.url}
                controls
                autoPlay={index === activeIndex}
                preload="metadata"
                className="main-feed-post-overlay-media"
                onLoadedMetadata={(event) => rememberMediaDimensions(index, event)}
              />
            ) : (
              <PostImage post={packet} role="button" tabIndex={index === activeIndex ? 0 : -1} aria-label="Open image"
                onClick={event => { event.currentTarget.focus({ preventScroll: true }); imageGallery.open(index); }}
                onKeyDown={event => { if (['Enter', ' '].includes(event.key)) { event.preventDefault(); imageGallery.open(index); } }}
                src={media.url}
                alt={title}
                className="main-feed-post-overlay-media"
                onLoad={(event) => rememberMediaDimensions(index, event)}
              />
            )}
          </div>
        ))}
      </div>
      {imageGallery.viewer}
      {mediaItems.length > 1 ? (
        <>
          <button type="button" className="main-feed-post-overlay-nav is-left" onClick={() => scrollTo(activeIndex - 1)} aria-label="Previous media">
            <ChevronLeft size={18} />
          </button>
          <button type="button" className="main-feed-post-overlay-nav is-right" onClick={() => scrollTo(activeIndex + 1)} aria-label="Next media">
            <ChevronRight size={18} />
          </button>
          <div className="main-feed-post-overlay-indicator">{activeIndex + 1}/{mediaItems.length}</div>
          <div className="main-feed-post-overlay-dots">
            {mediaItems.map((media, index) => (
              <button
                key={`saved-focus-dot-${media.key || index}`}
                type="button"
                className={`main-feed-post-overlay-dot${index === activeIndex ? " is-active" : ""}`}
                onClick={() => scrollTo(index)}
                aria-label={`Go to media ${index + 1}`}
              />
            ))}
          </div>
        </>
      ) : null}
    </>
  );
}

export default function SavedContentFocusOverlay({
  item,
  packet,
  isOwner,
  viewer,
  onClose,
  onPacketChange,
  onShare,
  onUnsave,
  onViewInsideVerse,
  onRequireAuth,
}) {
  useBodyScrollLock(true);
  const portalRoot = useRef(document.querySelector('.main-shell-root') || document.body);
  const [likePending, setLikePending] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [commentsError, setCommentsError] = useState("");
  const [comments, setComments] = useState([]);

  const [commentPending, setCommentPending] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeTimerRef = useRef(null);

  const mediaItems = useMemo(() => getSavedMediaItems(packet, item), [item, packet]);
  const recipeKey = getSavedRecipeKey(packet, item);
  const nativeContent = packet?.payload?.extra?.recipeContent || {};
  const removed = postMediaView(packet).removed;
  const title = removed ? 'Unavailable post' : getSavedTitle(packet, item);
  const text = String(packet?.payload?.text || item?.titleSnapshot || "").trim();
  const stats = packet?.payload?.stats || {};
  const likeAction = getSavedPacketAction(packet, "like");
  const liked = likeAction?.active === true;
  // The like and comment buttons show only a number; their names say what it
  // counts (VoiceOver read "3, button").
  const likeLabel = `${liked ? "Unlike" : "Like"} post, ${compactCount(stats.likeCount)} like${Number(stats.likeCount) === 1 ? "" : "s"}`;
  const commentsLabel = `${compactCount(stats.commentCount)} comment${Number(stats.commentCount) === 1 ? "" : "s"}`;
  const interactionEndpoints = useMemo(() => getSavedInteractionEndpoints(packet, item), [item, packet]);
  const commentScope = `comment:${interactionEndpoints.postEndpoint || packet?.packetId}`;
  const [draft, setDraft, commentDraft] = useDurableDraft(commentScope, '', { accountId: viewer?.id });
  const commentScopeRef = useRef(commentScope);
  commentScopeRef.current = commentScope;
  const reliableComment = useReliableAction(commentScope, 'main_comment', interactionEndpoints.postEndpoint, viewer?.id);
  const supportsReliableComment = /^\/rora\/main\/(?:feed\/posts|posts|content)\/[^/]+\/interaction$/.test(interactionEndpoints.postEndpoint || '');

  const finishAfterExit = useCallback((callback) => {
    if (closing) return;
    setClosing(true);
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      callback?.();
    }, SAVED_FOCUS_EXIT_MS);
  }, [closing]);

  const requestClose = useCallback(() => finishAfterExit(onClose), [finishAfterExit, onClose]);
  useDismissLayer(true, requestClose);
  // The shared focus contract (its own Escape handler stays): focus moves in,
  // the app behind is inert, and focus returns to the opener on close.
  const shellRef = useRef(null);
  useModalFocus({ active: true, containerRef: shellRef });

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [requestClose]);

  const requireAccount = () => onRequireAuth?.() === true;

  const toggleLike = async () => {
    if (requireAccount() || likePending) return;
    const endpoint = String(likeAction?.endpoint || (item?.contentId ? `/rora/main/feed/posts/${item.contentId}/like` : "")).trim();
    if (!endpoint) {
      toast.error("This saved item no longer supports likes.");
      return;
    }
    setLikePending(true);
    try {
      const response = await axios.post(endpoint);
      const nextLiked = typeof response.data?.liked === "boolean" ? response.data.liked : !liked;
      const responseCount = Number(response.data?.likeCount);
      const nextCount = Number.isFinite(responseCount)
        ? responseCount
        : Math.max(0, Number(stats.likeCount || 0) + (nextLiked ? 1 : -1));
      onPacketChange((current) => ({
        ...current,
        payload: {
          ...(current.payload || {}),
          stats: { ...(current.payload?.stats || {}), likeCount: nextCount },
          actions: (current.payload?.actions || []).some((action) => action.key === "like")
            ? (current.payload?.actions || []).map((action) => (
                action.key === "like" ? { ...action, active: nextLiked } : action
              ))
            : [...(current.payload?.actions || []), { key: "like", active: nextLiked, endpoint }],
        },
      }));
    } catch (error) {
      toast.error(error?.response?.data?.error || "Could not update like state.");
    } finally {
      setLikePending(false);
    }
  };

  const loadComments = useCallback(async () => {
    if (!interactionEndpoints.getEndpoint || commentsLoading) return;
    setCommentsLoading(true);
    setCommentsError("");
    try {
      const response = await axios.get(interactionEndpoints.getEndpoint);
      const rows = Array.isArray(response.data?.interactions)
        ? response.data.interactions
        : Array.isArray(response.data?.payload)
          ? response.data.payload
          : [];
      setComments(rows.map(normalizeSavedComment).filter((comment) => comment.text));
      setCommentsLoaded(true);
    } catch (error) {
      setCommentsError(error?.response?.data?.error || "Could not load comments.");
    } finally {
      setCommentsLoading(false);
    }
  }, [commentsLoading, interactionEndpoints.getEndpoint]);

  const toggleComments = () => {
    if (requireAccount()) return;
    setCommentsOpen((current) => {
      const next = !current;
      if (next && !commentsLoaded && !commentsLoading) void loadComments();
      return next;
    });
  };

  const submitComment = async (event) => {
    event.preventDefault();
    const nextText = draft.trim();
    if (!nextText || commentPending || requireAccount()) return;
    if (!interactionEndpoints.postEndpoint) {
      toast.error("Open this content inside its Verse to join the discussion.");
      return;
    }
    if (supportsReliableComment && reliableComment.pending) return;
    const owned = recoveryOwner(viewer?.id);
    const startedScope = commentScope;
    const current = () => owned() && commentScopeRef.current === startedScope;
    setCommentPending(true);
    try {
      const response = supportsReliableComment ? await reliableComment.submit({ text: nextText }) : await axios.post(interactionEndpoints.postEndpoint, { text: nextText });
      if (!current()) return;
      if (supportsReliableComment) reliableComment.clear();
      const created = normalizeSavedComment(response.data?.comment || {
        text: nextText,
        userId: viewer?.id,
        username: viewer?.username,
        pfp: viewer?.pfp,
      }, comments.length);
      setComments((current) => [...current, created]);
      setDraft(old => old.trim() === nextText ? "" : old);
      setCommentsLoaded(true);
      onPacketChange((current) => ({
        ...current,
        payload: {
          ...(current.payload || {}),
          stats: {
            ...(current.payload?.stats || {}),
            commentCount: Number(current.payload?.stats?.commentCount || 0) + 1,
          },
        },
      }));
    } catch (error) {
      if (!current()) return;
      toast.error(error?.response?.data?.error || "Could not post your comment.");
    } finally {
      if (current()) setCommentPending(false);
    }
  };

  const frameClassName = `main-feed-post-overlay-frame${recipeKey === "reader" ? " is-reader-work" : ""}${recipeKey === "showcase_wall" ? " is-showcase-work" : ""}`;
  const focusedContent = removed ? <RemovedPost post={packet} /> : recipeKey === "reader" ? (
    <article className="main-feed-reader-overlay">
      <span>{nativeContent.topic || "Reader work"}</span>
      <h3>{nativeContent.title || title}</h3>
      {nativeContent.sourceLabel ? <small>{nativeContent.sourceLabel}</small> : null}
      <div>{text}</div>
    </article>
  ) : mediaItems.length > 0 ? (
    <SavedFocusMedia packet={packet} mediaItems={mediaItems} title={title} />
  ) : (
    <article className="main-profile-saved-focus-text">
      <span>{packet?.verse?.verseName || item?.sourceVerseKey || "Verse"}</span>
      <h3>{title}</h3>
      {text && text !== title ? <p>{text}</p> : null}
    </article>
  );

  const modal = (
    <div className={`main-feed-post-overlay-backdrop main-profile-saved-focus-backdrop${closing ? " is-closing" : ""}`} role="dialog" aria-modal="true" aria-label={`Saved content: ${title}`} onMouseDown={requestClose}>
      <div ref={shellRef} className="main-feed-post-overlay-shell main-profile-saved-focus-shell" onMouseDown={(event) => event.stopPropagation()}>
        <button type="button" className="main-profile-saved-focus-close" onClick={requestClose} aria-label="Close saved content">
          <X size={18} />
        </button>
        <div className={frameClassName}>{focusedContent}</div>

        {!removed ? <div className="main-profile-saved-focus-meta">
          <span>{packet?.verse?.verseName || item?.sourceVerseKey || "Verse"}</span>
          {recipeKey === "showcase_wall" ? <h3>{nativeContent.title || title}</h3> : null}
          {recipeKey === "showcase_wall" && [nativeContent.medium, nativeContent.year, nativeContent.series].filter(Boolean).length > 0 ? (
            <p>{[nativeContent.medium, nativeContent.year, nativeContent.series].filter(Boolean).join(" · ")}</p>
          ) : null}
          {recipeKey !== "reader" && recipeKey !== "showcase_wall" && text ? <p>{text}</p> : null}
        </div> : null}

        <div className="main-profile-saved-focus-actions" aria-label="Saved content actions">
          {!removed ? <>
          <button type="button" className={liked ? "is-active" : ""} onClick={() => void toggleLike()} disabled={likePending} aria-label={likeLabel}>
            {likePending ? <Loader2 size={15} className="spin" /> : <Heart size={15} fill={liked ? "currentColor" : "none"} />}
            <span>{compactCount(stats.likeCount)}</span>
          </button>
          <button type="button" className={commentsOpen ? "is-active" : ""} onClick={toggleComments} aria-label={commentsLabel} aria-expanded={commentsOpen}>
            <MessageCircle size={15} />
            <span>{compactCount(stats.commentCount)}</span>
          </button>
          <button type="button" onClick={onShare}><Share2 size={15} /><span>Share</span></button>
          </> : null}
          {isOwner ? (
            <button type="button" className="is-unsave" onClick={() => finishAfterExit(onUnsave)}><BookmarkX size={15} /><span>Unsave</span></button>
          ) : null}
          {!removed ? <button type="button" className="is-view-inside" onClick={() => finishAfterExit(onViewInsideVerse)}>
            <ExternalLink size={15} /><span>View Inside Verse</span>
          </button> : null}
        </div>

        {commentsOpen && !removed ? (
          <section className="main-profile-saved-focus-comments" aria-label="Comments">
            {commentsLoading ? <p><Loader2 size={15} className="spin" /> Loading comments…</p> : null}
            {!commentsLoading && commentsError ? <p className="is-error">{commentsError}</p> : null}
            {!commentsLoading && !commentsError && comments.length === 0 ? <p>No comments yet.</p> : null}
            {comments.length > 0 ? (
              <div className="main-profile-saved-focus-comment-list">
                {comments.map((comment) => (
                  <article key={comment.id}>
                    {comment.pfp ? <ProtectedImage src={comment.pfp} alt="" /> : <span>{comment.username.charAt(0).toUpperCase()}</span>}
                    <div><strong>@{comment.username}</strong><p>{comment.text}</p></div>
                  </article>
                ))}
              </div>
            ) : null}
            {commentDraft.notice ? <p role="status">{commentDraft.notice}</p> : null}
            {supportsReliableComment ? <RecoveryActions action={reliableComment} /> : null}
            <form onSubmit={submitComment}>
              <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={2000} placeholder="Add a comment…" aria-label="Add a comment" />
              <button type="submit" disabled={commentPending || Boolean(supportsReliableComment && reliableComment.pending) || !draft.trim()} aria-label="Post comment">
                {commentPending ? <Loader2 size={15} className="spin" /> : <ArrowUp size={15} />}
              </button>
            </form>
          </section>
        ) : null}
      </div>
    </div>
  );

  if (typeof document === "undefined") return modal;
  return createPortal(modal, portalRoot.current);
}
