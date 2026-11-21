import SharedFeedPost from './SharedFeedPost.jsx';
import NativeVerseTitle from '../../feed/NativeVerseTitle.jsx';
import { verseDisplayPacket } from '../../utils/verseDisplay.js';
import SharedVerseCard from '../../components/SharedVerseCard.jsx';
import SharedProfileCard from '../../components/SharedProfileCard.jsx';
import ProtectedVideo from "../../../components/media/ProtectedVideo.jsx";
import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import { useState, useCallback, useEffect, useRef } from "react";
import { BookOpen, ChevronLeft, ChevronRight, Eye, GalleryHorizontal, Heart, MessageCircle, Star } from "lucide-react";
import { RECIPE_READER, RECIPE_SHOWCASE, RECIPE_STANDARD, engagementOf, recipeOf } from "../../feed/recipeStats.js";
import { compactCount } from "../../utils/compactCount.js";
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

export default function SharedPostCard(props) {
  const shared = props.sharedContent || {};
  if (shared.contentType === 'verse_post' && props.messageId && props.threadId) return <SharedFeedPost {...props} />;
  if (shared.contentType === 'verse' && shared.card) return <SharedVerseCard card={shared.card} onPreview={props.onOpenPost} onAuthor={props.onOpenAuthor} />;
  // Refinement list 01: a swipe to reply or a hold may start on a card (`data-row-gesture`, MessageRow); a tap opens it.
  if (shared.access === 'locked') return <button type="button" className="shared-post-card" data-row-gesture="card" onClick={props.onOpenPost}>Invite-only Verse</button>;
  if (shared.unavailable || shared.access === 'unavailable') return <div className="shared-post-card">Shared item unavailable</div>;
  if (shared.contentType === 'profile') return <SharedProfileCard profile={shared} onOpen={props.onOpenPost} />;
  if (shared.access === 'joinable' && shared.readable !== true) return <button type="button" className="shared-post-card" data-row-gesture="card" onClick={props.onOpenPost}><NativeVerseTitle as="strong" packet={verseDisplayPacket(shared.verse)}>{shared.verse?.name || 'Public Verse'}</NativeVerseTitle><span>Join to view this post</span></button>;
  return <PostCardContent {...props} />;
}

function PostCardContent({ sharedContent, messageBody, createdAt, pending, onOpenPost }) {
  const media = normalizeMedia(sharedContent?.media || sharedContent?.visualMedia || sharedContent?.mediaUrls);
  const images = media.filter((item) => {
    const type = String(item?.type || "").toLowerCase();
    const kind = String(item?.kind || "").toLowerCase();
    const url = String(item?.url || "").toLowerCase();
    if (!item?.url) return false;
    if (type.startsWith("video") || kind === "video" || type.startsWith("audio") || kind === "audio") return false;
    return type.startsWith("image") || type === "image" || kind === "image" || !type || type === "file" || /\.(png|jpe?g|webp|gif|bmp|svg)(\?|$)/.test(url);
  });
  const videos = media.filter((item) => {
    const type = String(item?.type || item?.kind || "").toLowerCase();
    const url = String(item?.url || "");
    return !!item?.url && (type.startsWith("video") || type === "video" || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url));
  });
  const isSlideshow = images.length > 1;
  const [slideIndex, setSlideIndex] = useState(0);
  const safeIndex = Math.max(0, Math.min(slideIndex, images.length - 1));

  // Touch swipe support
  const touchStateRef = useRef(null);
  const swiped = useRef(false);
  const swipeResetTimerRef = useRef(null);

  useEffect(() => () => {
    if (swipeResetTimerRef.current) {
      clearTimeout(swipeResetTimerRef.current);
    }
  }, []);

  const markSwiped = useCallback(() => {
    swiped.current = true;
    if (swipeResetTimerRef.current) clearTimeout(swipeResetTimerRef.current);
    swipeResetTimerRef.current = setTimeout(() => {
      swiped.current = false;
    }, 260);
  }, []);

  const handleTouchStart = useCallback((e) => {
    if ((e.touches?.length || 0) !== 1) {
      touchStateRef.current = null;
      return;
    }
    const touch = e.touches[0];
    touchStateRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      axis: "",
    };
    swiped.current = false;
  }, []);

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
    markSwiped();
    if (diff < 0) {
      setSlideIndex((prev) => (prev >= images.length - 1 ? 0 : prev + 1));
    } else {
      setSlideIndex((prev) => (prev <= 0 ? images.length - 1 : prev - 1));
    }
  }, [images.length, markSwiped]);

  const handleTouchCancel = useCallback(() => {
    touchStateRef.current = null;
  }, []);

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
  const recipeKey = String(sharedContent?.recipeKey || sharedContent?.navTarget?.params?.recipeKey || "").trim().toLowerCase();
  const recipeContent = sharedContent?.recipeContent && typeof sharedContent.recipeContent === "object"
    ? sharedContent.recipeContent
    : {};
  const nativeTitle = String(recipeContent?.title || recipeContent?.name || "").trim();
  const nativeDetail = recipeKey === "showcase_wall"
    ? [recipeContent?.medium, recipeContent?.year, recipeContent?.series].filter(Boolean).join(" · ")
    : String(recipeContent?.topic || recipeContent?.sourceLabel || "").trim();
  const captionText = String(
    recipeContent?.excerpt ||
    recipeContent?.statement ||
    sharedContent?.text ||
    sharedContent?.caption ||
    sharedContent?.media?.caption ||
    messageBody ||
    ""
  ).trim();
  // Release 2.2.19k (owner, D1): an older shared post keeps its recipe's stats here too. A Showcase work counts stars
  // (its likes, kept), a Reader work its views (Reader has no like), anything else hearts. The card's engagement
  // (contract S1.1) decides first; a key it leaves out is not offered.
  const engagement = engagementOf(sharedContent?.card?.engagement ?? sharedContent?.engagement);
  const recipe = engagement ? recipeOf(engagement.kind) : recipeOf(recipeKey);
  const ReactionIcon = recipe === RECIPE_SHOWCASE ? Star : recipe === RECIPE_READER ? Eye : Heart;
  const likeCount = engagement
    ? (recipe === RECIPE_READER ? engagement.views : engagement.stars || engagement.likes)?.count
    : recipe === RECIPE_READER ? sharedContent?.viewCount : sharedContent?.likeCount;
  const commentCount = engagement
    ? (engagement.comments?.enabled === false ? null : engagement.comments?.count)
    : sharedContent?.commentCount;
  const hasCount = count => count != null && Number.isFinite(Number(count));
  const shownCount = count => (recipe === RECIPE_STANDARD ? formatCount(count) : compactCount(count));

  return (
    <div className="shared-post-card" data-row-gesture="card" onClick={handleClick} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); handleClick(); } }} role="button" tabIndex={0}>
      {verseDisplayName ? (
        <div className={`shared-post-card-verse ${verseFontClass}`}>
          <NativeVerseTitle packet={verseDisplayPacket(sharedContent)}>{verseDisplayName}</NativeVerseTitle>
        </div>
      ) : null}

      {nativeTitle ? (
        <div className={`shared-post-card-native-head is-${recipeKey || "content"}`}>
          <span aria-hidden="true">
            {recipeKey === "reader" ? <BookOpen size={15} /> : <GalleryHorizontal size={15} />}
          </span>
          <div>
            <strong>{nativeTitle}</strong>
            {nativeDetail ? <small>{nativeDetail}</small> : null}
          </div>
        </div>
      ) : null}

      {images.length > 0 ? (
        <div
          className="shared-post-card-media"
          data-message-carousel={isSlideshow ? "true" : undefined}
          onTouchStart={isSlideshow ? handleTouchStart : undefined}
          onTouchMove={isSlideshow ? handleTouchMove : undefined}
          onTouchEnd={isSlideshow ? handleTouchEnd : undefined}
          onTouchCancel={isSlideshow ? handleTouchCancel : undefined}
        >
          <ProtectedImage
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
                aria-label="Previous image"
                onClick={handlePrev}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="shared-post-carousel-btn shared-post-carousel-btn--right"
                aria-label="Next image"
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

      {images.length === 0 && videos.length > 0 ? (
        <div className="shared-post-card-media" onClick={(event) => event.stopPropagation()}>
          <ProtectedVideo className="shared-post-card-img" src={videos[0].url} controls preload="metadata" />
        </div>
      ) : null}

      {captionText ? (
        <p className="shared-post-card-caption">{captionText.length > 180 ? `${captionText.slice(0, 180)}\u2026` : captionText}</p>
      ) : null}

      {hasCount(likeCount) || hasCount(commentCount) ? <div className="shared-post-card-stats">
        {hasCount(likeCount) ? <span className="shared-post-card-stat">
          <ReactionIcon size={13} /> {shownCount(likeCount)}
        </span> : null}
        {hasCount(commentCount) ? <span className="shared-post-card-stat">
          <MessageCircle size={13} /> {shownCount(commentCount)}
        </span> : null}
      </div> : null}

      <time className="shared-post-card-time">{pending ? '' : formatShortDate(createdAt)}</time>
    </div>
  );
}
