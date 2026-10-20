import { useState, useCallback, useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, Heart, MessageCircle, Send as Share2, X } from "lucide-react";
import axios from "../../../axios.jsx";
import toast from "react-hot-toast";
import { normalizeMedia } from "../lib/messageNormalize.js";
import NativeVerseTitle from '../../feed/NativeVerseTitle.jsx';
import { verseDisplayPacket } from '../../utils/verseDisplay.js';

function titleCaseVerse(key) {
  if (!key) return "Verse";
  return key.charAt(0).toUpperCase() + key.slice(1);
}

function formatCount(n) {
  const num = Number(n || 0);
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
  return String(num);
}

/**
 * @param {object} props
 * @param {object} props.sharedContent — snapshot from the DM message meta
 * @param {number} props.initialSlide
 * @param {boolean} props.isInVerse
 * @param {boolean} props.likedByMe — persisted from parent
 * @param {number} props.liveLikeCount — persisted from parent
 * @param {(liked: boolean, likeCount: number) => void} props.onLikeChange — propagate to parent
 * @param {() => void} props.onJoinVerse
 * @param {() => void} props.onClose
 */
export default function SharedPostOverlay({
  sharedContent,
  initialSlide = 0,
  isInVerse,
  likedByMe = false,
  liveLikeCount,
  onLikeChange,
  onJoinVerse,
  onClose,
}) {
  const media = normalizeMedia(sharedContent?.media);
  const images = media.filter((item) => {
    const type = String(item?.type || "").toLowerCase();
    const url = String(item?.url || "").toLowerCase();
    return type.startsWith("image") || type === "image" || /\.(png|jpe?g|webp|gif|bmp|svg)(\?|$)/.test(url);
  });
  const isSlideshow = images.length > 1;
  const [slideIndex, setSlideIndex] = useState(initialSlide);
  const safeIndex = Math.max(0, Math.min(slideIndex, images.length - 1));

  // Use parent-owned like state — local mirrors for instant UI
  const [liked, setLiked] = useState(likedByMe);
  const [likeCount, setLikeCount] = useState(
    liveLikeCount != null ? liveLikeCount : Number(sharedContent?.likeCount || 0),
  );
  const [commentCount] = useState(Number(sharedContent?.commentCount || 0));
  const [busy, setBusy] = useState("");
  const overlayRef = useRef(null);

  // Sync from parent — parent fetches fresh like status BEFORE opening this overlay
  useEffect(() => { setLiked(likedByMe); }, [likedByMe]);
  useEffect(() => { if (liveLikeCount != null) setLikeCount(liveLikeCount); }, [liveLikeCount]);

  // Touch swipe support
  const touchStateRef = useRef(null);

  const handleTouchStart = useCallback((e) => {
    if (!isSlideshow || (e.touches?.length || 0) !== 1) {
      touchStateRef.current = null;
      return;
    }
    const touch = e.touches[0];
    touchStateRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      axis: "",
    };
  }, [isSlideshow]);

  const handleTouchMove = useCallback((e) => {
    const start = touchStateRef.current;
    const touch = e.touches?.[0];
    if (!start || !touch) return;

    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    if (!start.axis && (absX > 8 || absY > 8)) {
      start.axis = absX > absY * 1.15 ? "x" : "y";
    }

    if (start.axis === "x") {
      e.stopPropagation();
      e.preventDefault();
    }
  }, []);

  const handleTouchEnd = useCallback((e) => {
    const start = touchStateRef.current;
    const touch = e.changedTouches?.[0];
    touchStateRef.current = null;
    if (!start || !touch) return;

    const diff = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    const isHorizontal = start.axis === "x" || Math.abs(diff) > Math.abs(deltaY) * 1.35;
    if (!isHorizontal || Math.abs(diff) < 42) return;

    e.stopPropagation();
    if (diff < 0) {
      setSlideIndex((prev) => (prev >= images.length - 1 ? 0 : prev + 1));
    } else if (diff > 0) {
      setSlideIndex((prev) => (prev <= 0 ? images.length - 1 : prev - 1));
    }
  }, [images.length]);

  const handleTouchCancel = useCallback(() => {
    touchStateRef.current = null;
  }, []);

  // Keyboard navigation
  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && isSlideshow) setSlideIndex((p) => (p <= 0 ? images.length - 1 : p - 1));
      if (e.key === "ArrowRight" && isSlideshow) setSlideIndex((p) => (p >= images.length - 1 ? 0 : p + 1));
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose, isSlideshow, images.length]);

  // Close on backdrop click
  const handleBackdropClick = useCallback((e) => {
    if (e.target === overlayRef.current) onClose();
  }, [onClose]);

  const contentId = sharedContent?.contentId;

  const handleLike = useCallback(async () => {
    if (!isInVerse || !contentId) return;
    setBusy("like");
    try {
      const res = await axios.post(`/rora/main/content/${contentId}/like`);
      const nowLiked = !!res.data?.liked;
      const newCount = res.data?.likeCount != null ? Number(res.data.likeCount) : (nowLiked ? likeCount + 1 : Math.max(0, likeCount - 1));
      setLiked(nowLiked);
      setLikeCount(newCount);
      if (onLikeChange) onLikeChange(nowLiked, newCount);
    } catch {
      toast.error("Could not like this post.");
    } finally {
      setBusy("");
    }
  }, [isInVerse, contentId, likeCount, onLikeChange]);

  const handleComment = useCallback(() => {
    if (!isInVerse) return;
    const target = sharedContent?.navTarget;
    if (target?.path) {
      window.open(target.path, "_blank");
    } else {
      toast("Open the verse to comment on this post.", { icon: "\uD83D\uDCAC" });
    }
  }, [isInVerse, sharedContent?.navTarget]);

  const handleShare = useCallback(() => {
    if (!isInVerse) return;
    toast("Share from the verse feed to send to more friends.", { icon: "\uD83D\uDCE4" });
  }, [isInVerse]);

  const verseLabel = sharedContent?.verseType ? titleCaseVerse(sharedContent.verseType) : null;
  const captionText = sharedContent?.text || "";

  return (
    <div className="shared-post-overlay" ref={overlayRef} onClick={handleBackdropClick}>
      {/* Join verse prompt (higher z-index) */}
      {!isInVerse ? (
        <div className="shared-post-join-prompt">
          <div className="shared-post-join-prompt-card">
            <p className="shared-post-join-prompt-title">
              Join <NativeVerseTitle packet={verseDisplayPacket(sharedContent)}>{verseLabel || 'this Verse'}</NativeVerseTitle> to interact
            </p>
            <p className="shared-post-join-prompt-subtitle">
              Like, comment, and share posts from this verse by joining it first.
            </p>
            <div className="shared-post-join-prompt-actions">
              <button type="button" className="main-inline-btn shared-post-join-btn" onClick={onJoinVerse}>
                Join Verse
              </button>
              <button type="button" className="main-inline-btn shared-post-join-dismiss" onClick={onClose}>
                Not now
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <button type="button" className="shared-post-overlay-close" onClick={onClose}>
        <X size={20} />
      </button>

      <div className="shared-post-overlay-content">
        {images.length > 0 ? (
          <div
            className="shared-post-overlay-media"
            data-message-carousel={isSlideshow ? "true" : undefined}
            onTouchStart={isSlideshow ? handleTouchStart : undefined}
            onTouchMove={isSlideshow ? handleTouchMove : undefined}
            onTouchEnd={isSlideshow ? handleTouchEnd : undefined}
            onTouchCancel={isSlideshow ? handleTouchCancel : undefined}
          >
            <img
              src={images[safeIndex]?.url}
              alt="Shared post"
              className="shared-post-overlay-img"
              draggable={false}
              referrerPolicy="no-referrer"
            />
            {isSlideshow ? (
              <>
                <button
                  type="button"
                  className="shared-post-carousel-btn shared-post-carousel-btn--left is-overlay"
                  onClick={() => setSlideIndex((p) => (p <= 0 ? images.length - 1 : p - 1))}
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  className="shared-post-carousel-btn shared-post-carousel-btn--right is-overlay"
                  onClick={() => setSlideIndex((p) => (p >= images.length - 1 ? 0 : p + 1))}
                >
                  <ChevronRight size={20} />
                </button>
                <div className="shared-post-carousel-dots is-overlay">
                  {images.map((_, idx) => (
                    <span key={idx} className={`shared-post-carousel-dot${idx === safeIndex ? " is-active" : ""}`} />
                  ))}
                </div>
              </>
            ) : null}
          </div>
        ) : null}

        {captionText ? (
          <p className="shared-post-overlay-caption">{captionText}</p>
        ) : null}

        <div className="shared-post-overlay-bar">
          <button
            type="button"
            className={`shared-post-action-btn${liked ? " is-liked" : ""}`}
            onClick={handleLike}
            disabled={busy === "like" || !isInVerse}
            title={isInVerse ? "Like" : "Join verse to like"}
          >
            <Heart size={18} fill={liked ? "currentColor" : "none"} />
            <span>{formatCount(likeCount)}</span>
          </button>
          <button
            type="button"
            className="shared-post-action-btn"
            onClick={handleComment}
            disabled={!isInVerse}
            title={isInVerse ? "Comment" : "Join verse to comment"}
          >
            <MessageCircle size={18} />
            <span>{formatCount(commentCount)}</span>
          </button>
          <button
            type="button"
            className="shared-post-action-btn"
            onClick={handleShare}
            disabled={!isInVerse}
            title={isInVerse ? "Share" : "Join verse to share"}
          >
            <Share2 size={18} />
          </button>
          {verseLabel ? (
            <NativeVerseTitle className="shared-post-overlay-verse-tag" packet={verseDisplayPacket(sharedContent)}>{verseLabel}</NativeVerseTitle>
          ) : null}
        </div>
      </div>
    </div>
  );
}
