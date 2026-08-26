import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BookmarkX,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  Loader2,
  MessageCircle,
  SendHorizontal,
  Share2,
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

function compactCount(value) {
  const count = Math.max(0, Number(value || 0) || 0);
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(".0", "")}K`;
  return String(Math.round(count));
}

function SavedFocusMedia({ mediaItems, title }) {
  const viewportRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => setActiveIndex(0), [mediaItems]);

  const scrollTo = useCallback((nextIndex) => {
    if (mediaItems.length <= 1) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    const bounded = ((Number(nextIndex) % mediaItems.length) + mediaItems.length) % mediaItems.length;
    const width = viewport.clientWidth || viewport.getBoundingClientRect().width || 1;
    viewport.scrollTo({ left: bounded * width, behavior: "smooth" });
    setActiveIndex(bounded);
  }, [mediaItems.length]);

  return (
    <>
      <div
        ref={viewportRef}
        className="main-feed-post-overlay-viewport"
        onScroll={(event) => {
          const width = event.currentTarget.clientWidth || event.currentTarget.getBoundingClientRect().width || 1;
          setActiveIndex(Math.max(0, Math.min(mediaItems.length - 1, Math.round(event.currentTarget.scrollLeft / width))));
        }}
      >
        {mediaItems.map((media, index) => (
          <div key={media.key || `${media.url}-${index}`} className="main-feed-post-overlay-slide">
            {media.kind === "video" ? (
              <video src={media.url} controls autoPlay={index === activeIndex} preload="metadata" className="main-feed-post-overlay-media" />
            ) : (
              <img src={media.url} alt={title} className="main-feed-post-overlay-media" />
            )}
          </div>
        ))}
      </div>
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
  const [likePending, setLikePending] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [commentsError, setCommentsError] = useState("");
  const [comments, setComments] = useState([]);
  const [draft, setDraft] = useState("");
  const [commentPending, setCommentPending] = useState(false);

  const mediaItems = useMemo(() => getSavedMediaItems(packet, item), [item, packet]);
  const recipeKey = getSavedRecipeKey(packet, item);
  const nativeContent = packet?.payload?.extra?.recipeContent || {};
  const title = getSavedTitle(packet, item);
  const text = String(packet?.payload?.text || item?.titleSnapshot || "").trim();
  const stats = packet?.payload?.stats || {};
  const likeAction = getSavedPacketAction(packet, "like");
  const liked = likeAction?.active === true;
  const interactionEndpoints = useMemo(() => getSavedInteractionEndpoints(packet, item), [item, packet]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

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
    setCommentPending(true);
    try {
      const response = await axios.post(interactionEndpoints.postEndpoint, { text: nextText });
      const created = normalizeSavedComment(response.data?.comment || {
        text: nextText,
        userId: viewer?.id,
        username: viewer?.username,
        pfp: viewer?.pfp,
      }, comments.length);
      setComments((current) => [...current, created]);
      setDraft("");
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
      toast.error(error?.response?.data?.error || "Could not post your comment.");
    } finally {
      setCommentPending(false);
    }
  };

  const frameClassName = `main-feed-post-overlay-frame${recipeKey === "reader" ? " is-reader-work" : ""}${recipeKey === "showcase_wall" ? " is-showcase-work" : ""}`;
  const focusedContent = recipeKey === "reader" ? (
    <article className="main-feed-reader-overlay">
      <span>{nativeContent.topic || "Reader work"}</span>
      <h3>{nativeContent.title || title}</h3>
      {nativeContent.sourceLabel ? <small>{nativeContent.sourceLabel}</small> : null}
      <div>{text}</div>
    </article>
  ) : mediaItems.length > 0 ? (
    <SavedFocusMedia mediaItems={mediaItems} title={title} />
  ) : (
    <article className="main-profile-saved-focus-text">
      <span>{packet?.verse?.verseName || item?.sourceVerseKey || "Verse"}</span>
      <h3>{title}</h3>
      {text && text !== title ? <p>{text}</p> : null}
    </article>
  );

  const modal = (
    <div className="main-feed-post-overlay-backdrop main-profile-saved-focus-backdrop" role="dialog" aria-modal="true" aria-label={`Saved content: ${title}`} onMouseDown={onClose}>
      <div className="main-feed-post-overlay-shell main-profile-saved-focus-shell" onMouseDown={(event) => event.stopPropagation()}>
        <button type="button" className="main-profile-saved-focus-close" onClick={onClose} aria-label="Close saved content">
          <X size={18} />
        </button>
        <div className={frameClassName}>{focusedContent}</div>

        <div className="main-profile-saved-focus-meta">
          <span>{packet?.verse?.verseName || item?.sourceVerseKey || "Verse"}</span>
          {recipeKey === "showcase_wall" ? <h3>{nativeContent.title || title}</h3> : null}
          {recipeKey === "showcase_wall" && [nativeContent.medium, nativeContent.year, nativeContent.series].filter(Boolean).length > 0 ? (
            <p>{[nativeContent.medium, nativeContent.year, nativeContent.series].filter(Boolean).join(" · ")}</p>
          ) : null}
          {recipeKey !== "reader" && recipeKey !== "showcase_wall" && text ? <p>{text}</p> : null}
        </div>

        <div className="main-profile-saved-focus-actions" aria-label="Saved content actions">
          <button type="button" className={liked ? "is-active" : ""} onClick={() => void toggleLike()} disabled={likePending}>
            {likePending ? <Loader2 size={15} className="spin" /> : <Heart size={15} fill={liked ? "currentColor" : "none"} />}
            <span>{compactCount(stats.likeCount)}</span>
          </button>
          <button type="button" className={commentsOpen ? "is-active" : ""} onClick={toggleComments}>
            <MessageCircle size={15} />
            <span>{compactCount(stats.commentCount)}</span>
          </button>
          <button type="button" onClick={onShare}><Share2 size={15} /><span>Share</span></button>
          {isOwner ? (
            <button type="button" className="is-unsave" onClick={onUnsave}><BookmarkX size={15} /><span>Unsave</span></button>
          ) : null}
          <button type="button" className="is-view-inside" onClick={onViewInsideVerse}>
            <ExternalLink size={15} /><span>View Inside Verse</span>
          </button>
        </div>

        {commentsOpen ? (
          <section className="main-profile-saved-focus-comments" aria-label="Comments">
            {commentsLoading ? <p><Loader2 size={15} className="spin" /> Loading comments…</p> : null}
            {!commentsLoading && commentsError ? <p className="is-error">{commentsError}</p> : null}
            {!commentsLoading && !commentsError && comments.length === 0 ? <p>No comments yet.</p> : null}
            {comments.length > 0 ? (
              <div className="main-profile-saved-focus-comment-list">
                {comments.map((comment) => (
                  <article key={comment.id}>
                    {comment.pfp ? <img src={comment.pfp} alt="" /> : <span>{comment.username.charAt(0).toUpperCase()}</span>}
                    <div><strong>@{comment.username}</strong><p>{comment.text}</p></div>
                  </article>
                ))}
              </div>
            ) : null}
            <form onSubmit={submitComment}>
              <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={2000} placeholder="Add a comment…" />
              <button type="submit" disabled={commentPending || !draft.trim()} aria-label="Post comment">
                {commentPending ? <Loader2 size={15} className="spin" /> : <SendHorizontal size={15} />}
              </button>
            </form>
          </section>
        ) : null}
      </div>
    </div>
  );

  if (typeof document === "undefined") return modal;
  return createPortal(modal, document.querySelector(".main-shell-root") || document.body);
}
