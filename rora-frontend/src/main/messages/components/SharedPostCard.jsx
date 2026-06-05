import { useState, useCallback, useRef } from "react";
import { ChevronLeft, ChevronRight, Heart, MessageCircle, Share2 } from "lucide-react";
import { normalizeMedia } from "../lib/messageNormalize.js";
import { formatShortDate, getVerseMeta } from "../../utils/verseVisuals.js";

function resolveVerseFontClass(verseType) {
  if (!verseType) return "verse-font-default";
  const meta = getVerseMeta(verseType);
  return meta?.fontClass || "verse-font-default";
}

function resolveVerseDisplayName(verseType) {
  if (!verseType) return "Verse";
  const meta = getVerseMeta(verseType);
  return meta?.displayName || `${verseType.charAt(0).toUpperCase()}${verseType.slice(1)} Verse`;
}

function formatCount(n) {
  const num = Number(n || 0);
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
  return String(num);
}

export default function SharedPostCard({ sharedContent, messageBody, createdAt, pending, onOpenPost }) {
  const media = normalizeMedia(sharedContent?.media || sharedContent?.visualMedia || sharedContent?.mediaUrls);
  const images = media.filter((item) => {
    const type = String(item?.type || "").toLowerCase();
    const kind = String(item?.kind || "").toLowerCase();
    const url = String(item?.url || "").toLowerCase();
    if (!item?.url) return false;
    if (type.startsWith("video") || kind === "video" || type.startsWith("audio") || kind === "audio") return false;
    return type.startsWith("image") || type === "image" || kind === "image" || !type || type === "file" || /\.(png|jpe?g|webp|gif|bmp|svg)(\?|$)/.test(url);
  });
  const isSlideshow = images.length > 1;
  const [slideIndex, setSlideIndex] = useState(0);
  const safeIndex = Math.max(0, Math.min(slideIndex, images.length - 1));

  // Touch swipe support
  const touchStartRef = useRef(null);
  const swiped = useRef(false);

  const handleTouchStart = useCallback((e) => {
    touchStartRef.current = e.touches[0]?.clientX ?? null;
    swiped.current = false;
  }, []);

  const handleTouchEnd = useCallback((e) => {
    if (touchStartRef.current == null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartRef.current;
    const diff = endX - touchStartRef.current;
    touchStartRef.current = null;
    if (Math.abs(diff) < 40) return;
    swiped.current = true;
    if (diff < 0) {
      setSlideIndex((prev) => (prev >= images.length - 1 ? 0 : prev + 1));
    } else {
      setSlideIndex((prev) => (prev <= 0 ? images.length - 1 : prev - 1));
    }
  }, [images.length]);

  const handlePrev = useCallback((e) => {
    e.stopPropagation();
    setSlideIndex((prev) => (prev <= 0 ? images.length - 1 : prev - 1));
  }, [images.length]);

  const handleNext = useCallback((e) => {
    e.stopPropagation();
    setSlideIndex((prev) => (prev >= images.length - 1 ? 0 : prev + 1));
  }, [images.length]);

  const handleClick = useCallback(() => {
    // Don't open overlay if user just swiped
    if (swiped.current) { swiped.current = false; return; }
    if (onOpenPost) onOpenPost(safeIndex);
  }, [onOpenPost, safeIndex]);

  const verseType = sharedContent?.verseType || null;
  const verseFontClass = verseType ? resolveVerseFontClass(verseType) : "";
  const verseDisplayName = verseType ? resolveVerseDisplayName(verseType) : null;
  const captionText = String(
    sharedContent?.text ||
    sharedContent?.caption ||
    sharedContent?.media?.caption ||
    messageBody ||
    ""
  ).trim();
  const likeCount = Number(sharedContent?.likeCount || 0);
  const commentCount = Number(sharedContent?.commentCount || 0);

  return (
    <div className="shared-post-card" onClick={handleClick} role="button" tabIndex={0}>
      {verseDisplayName ? (
        <div className={`shared-post-card-verse ${verseFontClass}`}>
          <span>{verseDisplayName}</span>
        </div>
      ) : null}

      {images.length > 0 ? (
        <div
          className="shared-post-card-media"
          onTouchStart={isSlideshow ? handleTouchStart : undefined}
          onTouchEnd={isSlideshow ? handleTouchEnd : undefined}
        >
          <img
            src={images[safeIndex]?.url}
            alt="Shared post"
            className="shared-post-card-img"
            draggable={false}
            referrerPolicy="no-referrer"
          />
          {isSlideshow ? (
            <>
              <button
                type="button"
                className="shared-post-carousel-btn shared-post-carousel-btn--left"
                onClick={handlePrev}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="shared-post-carousel-btn shared-post-carousel-btn--right"
                onClick={handleNext}
              >
                <ChevronRight size={16} />
              </button>
              <div className="shared-post-carousel-dots">
                {images.map((_, idx) => (
                  <span key={idx} className={`shared-post-carousel-dot${idx === safeIndex ? " is-active" : ""}`} />
                ))}
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      {captionText ? (
        <p className="shared-post-card-caption">{captionText.length > 180 ? `${captionText.slice(0, 180)}\u2026` : captionText}</p>
      ) : null}

      <div className="shared-post-card-stats">
        <span className="shared-post-card-stat">
          <Heart size={13} /> {formatCount(likeCount)}
        </span>
        <span className="shared-post-card-stat">
          <MessageCircle size={13} /> {formatCount(commentCount)}
        </span>
      </div>

      <time className="shared-post-card-time">{pending ? "Sending..." : formatShortDate(createdAt)}</time>
    </div>
  );
}
