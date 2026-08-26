import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import axios from "../../../axios.jsx";
import LoadingState from "../../../components/LoadingState.jsx";
import { XI, HeartI, CommentI, EyeI, StarI, EyeOffI, CrownI } from "../../../assets/svg.jsx";
import { getPacketLikedByMe, getPacketMetricCounts, getPacketPostText } from "../../../main/contracts/contentPacket.js";
import { UsernameWithBadge, resolveBackerBadgeState } from "../../../components/BackerBadge.jsx";
import { normalizeAvatarSource } from "../../../main/utils/profileDefaults.js";
import "../../../verse.css";

export function safeUrl(apiBase, u) {
  if (typeof u !== "string") return null;
  const value = u.trim();
  if (!value) return null;
  if (/^(https?:)?\/\//i.test(value)) return value;
  if (value.startsWith("data:") || value.startsWith("blob:")) return value;
  const path = value.startsWith("/") ? value : `/${value}`;
  return `${apiBase}${path}`;
}

export function pickField(obj, keys = []) {
  if (!obj || typeof obj !== "object") return null;
  for (const key of keys) {
    const value = obj?.[key];
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
      continue;
    }
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (typeof entry === "string" && entry.trim()) return entry.trim();
        if (entry && typeof entry === "object") {
          const nested = pickField(entry, ["publicUrl", "url", "src", "path", "mediaUrl", "media_url", "image", "image_url"]);
          if (nested) return nested;
        }
      }
      continue;
    }
    if (value && typeof value === "object") {
      const nested = pickField(value, ["publicUrl", "url", "src", "path", "mediaUrl", "media_url", "image", "image_url"]);
      if (nested) return nested;
    }
  }
  return null;
}

export function pickPfp(profile = {}, fallback = {}) {
  return (
    pickField(profile, [
      "pfp",
      "profile_picture",
      "profilePicture",
      "profilePic",
      "avatar",
      "avatar_url",
      "avatarUrl",
      "pfp_url",
      "photo",
    ]) ||
    pickField(fallback, [
      "pfp",
      "profile_picture",
      "profilePicture",
      "profilePic",
      "avatar",
      "avatar_url",
      "avatarUrl",
      "pfp_url",
      "photo",
    ]) ||
    null
  );
}

export function pickBanner(profile = {}, fallback = {}) {
  return (
    pickField(profile, [
      "banner",
      "banner_url",
      "bannerUrl",
      "cover",
      "cover_image",
      "coverImage",
      "cover_url",
      "coverUrl",
      "header",
      "header_image",
      "headerImage",
    ]) ||
    pickField(fallback, [
      "banner",
      "banner_url",
      "bannerUrl",
      "cover",
      "cover_image",
      "coverImage",
      "cover_url",
      "coverUrl",
      "header",
      "header_image",
      "headerImage",
    ]) ||
    null
  );
}

export function formatCount(n) {
  const v = Number(n || 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1).replace(".0", "")}K`;
  return String(v);
}

export function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function trimString(value) {
  return typeof value === "string" ? value.trim() : "";
}

function readSubaccountProfile(userSubAccount) {
  return (
    userSubAccount?.profiledata ||
    userSubAccount?.profileData ||
    userSubAccount?.profile ||
    {}
  );
}

export function buildAestheticSelfIdentity({
  authUser,
  userSubAccount,
  verseSettings = null,
  apiBase,
  data = null,
  badgeState = null,
  subAccId = null,
}) {
  const pd = readSubaccountProfile(userSubAccount);
  const acc = userSubAccount?.acc_settings || {};
  const profileSettings =
    verseSettings?.profile && typeof verseSettings.profile === "object"
      ? verseSettings.profile
      : {};

  const mainUsername = trimString(authUser?.username).replace(/^@/, "");
  const fallbackUsername = trimString(pd?.username).replace(/^@/, "");
  const mainDisplayName =
    trimString(authUser?.displayName)
    || trimString(authUser?.name)
    || mainUsername;
  const fallbackDisplayName =
    trimString(pd?.displayName)
    || trimString(pd?.name)
    || fallbackUsername;
  const settingsDisplayName = trimString(profileSettings?.displayName);
  const settingsBio = trimString(profileSettings?.bio);

  const username =
    trimString(data?.username).replace(/^@/, "")
    || mainUsername
    || fallbackUsername
    || "user";
  const displayName =
    trimString(data?.displayName)
    || settingsDisplayName
    || mainDisplayName
    || fallbackDisplayName
    || "Unnamed";
  const bio =
    trimString(data?.bio)
    || settingsBio
    || trimString(authUser?.bio)
    || trimString(pd?.bio)
    || "";

  const bannerUrl =
    safeUrl(apiBase, data?.bannerUrl) ||
    safeUrl(apiBase, profileSettings?.banner) ||
    safeUrl(apiBase, authUser?.banner) ||
    safeUrl(apiBase, pickBanner(pd, userSubAccount || {})) ||
    null;

  const pfpUrl =
    safeUrl(apiBase, data?.pfpUrl) ||
    safeUrl(apiBase, profileSettings?.pfp) ||
    safeUrl(apiBase, authUser?.pfp) ||
    safeUrl(apiBase, pickPfp(pd, userSubAccount || {})) ||
    null;

  const bannerStyle = bannerUrl
    ? {
        backgroundImage: `url(${bannerUrl})`,
        backgroundPosition: `${clampNum(profileSettings?.bannerPosX, 0, 100, 50)}% ${clampNum(profileSettings?.bannerPosY, 0, 100, 50)}%`,
        backgroundSize: `${Math.max(100, clampNum(profileSettings?.bannerZoom, 1, 3, 1) * 100)}%`,
      }
    : undefined;

  const pfpStyle = {
    objectPosition: `${clampNum(profileSettings?.pfpPosX, 0, 100, 50)}% ${clampNum(profileSettings?.pfpPosY, 0, 100, 50)}%`,
    transform: `scale(${clampNum(profileSettings?.pfpZoom, 1, 3, 1)})`,
    transformOrigin: "center center",
  };

  const followersCount =
    (typeof acc.followers_count === "number" ? acc.followers_count : null) ??
    (Array.isArray(acc.followers) ? acc.followers.length : 0);

  const followingCount =
    (typeof acc.following_count === "number" ? acc.following_count : null) ??
    (Array.isArray(acc.following) ? acc.following.length : 0);

  return {
    subAccId: subAccId ?? userSubAccount?.id ?? null,
    username,
    displayName,
    bio,
    bannerUrl,
    bannerStyle,
    pfpUrl,
    pfpStyle,
    followersCount,
    followingCount,
    ...resolveBackerBadgeState(authUser, userSubAccount, badgeState),
  };
}

function inferMediaType(url, explicitType) {
  if (explicitType) return String(explicitType);
  const u = String(url || "").toLowerCase();
  if (/\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i.test(u)) return "video";
  return "image";
}

function normalizeMediaList(rawMedia) {
  if (!rawMedia) return [];

  if (typeof rawMedia === "string") {
    return [{ url: rawMedia, type: inferMediaType(rawMedia) }];
  }

  if (Array.isArray(rawMedia)) {
    return rawMedia
      .map((x) => {
        const url =
          x?.url ||
          x?.src ||
          x?.media_url ||
          x?.mediaUrl ||
          x?.publicUrl ||
          x?.path ||
          null;
        if (!url) return null;
        return { url, type: inferMediaType(url, x?.type || x?.media_type || x?.mime_type) };
      })
      .filter(Boolean);
  }

  if (Array.isArray(rawMedia?.items)) return normalizeMediaList(rawMedia.items);

  const singleUrl =
    rawMedia?.url ||
    rawMedia?.src ||
    rawMedia?.media_url ||
    rawMedia?.mediaUrl ||
    rawMedia?.publicUrl ||
    rawMedia?.path ||
    null;
  if (!singleUrl) return [];
  return [{ url: singleUrl, type: inferMediaType(singleUrl, rawMedia?.type || rawMedia?.media_type) }];
}

export function itemMediaList(item) {
  if (!item) return [];

  const fromMedia = normalizeMediaList(item.media);
  if (fromMedia.length) return fromMedia;

  const fromMediaItems = normalizeMediaList(item.mediaItems || item.media_items);
  if (fromMediaItems.length) return fromMediaItems;

  const fallback =
    item.mediaUrl ||
    item.media_url ||
    item.thumb ||
    item.image ||
    null;
  if (!fallback) return [];

  return [{ url: fallback, type: inferMediaType(fallback, item?.mediaType || item?.type) }];
}

export function firstMediaUrl(item) {
  return itemMediaList(item)[0]?.url || null;
}

export function itemCaption(item) {
  return getPacketPostText(item);
}

export function getItemCounts(item) {
  return getPacketMetricCounts(item);
}

export function getLikedByMe(item) {
  return getPacketLikedByMe(item);
}

export function getBoardItemPostId(x) {
  return x?.postId || x?.post_id || x?.post?.id || x?.id || null;
}

export function isBoardPrivate(board) {
  const privateFlag = board?.isPrivate ?? board?.is_private;
  if (privateFlag === true || String(privateFlag).toLowerCase() === "true") return true;

  if (board?.isPublic === false || board?.public === false) return true;

  const visibility = String(board?.visibility || board?.privacy || board?.access || "").toLowerCase();
  return visibility === "private";
}

export function sortBoardsPrivateFirst(list = []) {
  return list
    .map((board, index) => ({ board, index }))
    .sort((a, b) => {
      const aRank = isBoardPrivate(a.board) ? 0 : 1;
      const bRank = isBoardPrivate(b.board) ? 0 : 1;
      if (aRank !== bRank) return aRank - bRank;
      return a.index - b.index;
    })
    .map(({ board }) => board);
}

export function resolveCockpitBackerBadgeState(payload, subaccountId) {
  const targetId = String(subaccountId || "").trim();
  if (!targetId) return null;

  const rows = [
    ...(Array.isArray(payload?.visible) ? payload.visible : []),
    ...(Array.isArray(payload?.overflow) ? payload.overflow : []),
  ];
  const match = rows.find((row) => String(row?.id || "").trim() === targetId);
  if (!match) return null;

  return resolveBackerBadgeState(match);
}

export function BoardFocusPane({
  board,
  apiBase,
  onOpenBoardItem,
  onShare,
  removeMode = false,
  removingIds,
  onEnterRemoveMode,
  onExitRemoveMode,
  onRemoveItem,
  readOnly = false,
}) {
  if (!board) {
    return (
      <div className="aprofX2__empty">
        <div className="aprofX2__emptyTitle">Board not found</div>
      </div>
    );
  }

  const items = Array.isArray(board.items) ? board.items : [];

  return (
    <section className="aprofX2__pane">
      <div className="aprofX2__paneHead">
        <div>
          <div className="aprofX2__paneEyebrow">Board</div>
          <div className="aprofX2__paneTitle">{board.name || board.title || "Untitled Board"}</div>
        </div>
        <div className="aprofX2__paneMeta">
          <span>{items.length} items</span>
          <button
            type="button"
            className="aprofX2__removeModeBtn"
            onClick={() => onShare?.(board)}
          >
            Share board
          </button>
          {!readOnly && items.length > 0 ? (
            !removeMode ? (
              <button
                type="button"
                className="aprofX2__removeModeBtn"
                onClick={onEnterRemoveMode}
              >
                Remove items
              </button>
            ) : (
              <button
                type="button"
                className="aprofX2__removeModeBtn is-done"
                onClick={onExitRemoveMode}
              >
                Done
              </button>
            )
          ) : null}
        </div>
      </div>

      {!items.length ? (
        <div className="aprofX2__hint">This board is empty.</div>
      ) : (
        <div className="aprofX2__boardGrid">
          {items.map((x, i) => {
            const media = safeUrl(
              apiBase,
              x?.thumb || x?.coverUrl || x?.mediaUrl || x?.media || x?.image || null
            );
            const postId = getBoardItemPostId(x);
            const isRemoving = removingIds?.has(String(postId));

            return (
              <div key={`${x?.id || i}`} className="aprofX2__boardGridItemWrap">
                <button
                  type="button"
                  className={`aprofX2__boardGridItem${removeMode && !readOnly ? " is-remove-mode" : ""}`}
                  onClick={!(removeMode && !readOnly) ? () => onOpenBoardItem?.(x) : undefined}
                  title={!(removeMode && !readOnly) ? (x?.caption || "Open") : undefined}
                >
                  {media ? (
                    <img src={media} alt="" loading="lazy" draggable={false} />
                  ) : (
                    <div className="aprofX2__boardGridFallback" />
                  )}
                </button>
                {removeMode && !readOnly ? (
                  <button
                    type="button"
                    className="aprofX2__boardGridRemove"
                    onClick={() => onRemoveItem?.(postId)}
                    disabled={isRemoving}
                    title="Remove from board"
                  >
                    {isRemoving ? "…" : <XI size={12} />}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function PostViewerPane({
  item,
  identity,
  viewerUserId = null,
  viewerSubAccId = null,
  viewerUsername = null,
  apiBase,
  verseType = "aesthetics",
  verseId = null,
  onShare,
  showCaptionOverlay,
  onToggleCaption,
  showBack,
  onBack,
  showGoToPost,
  onGoToPost,
  enableDoubleTapLike = false,
}) {
  const COMMENT_TOGGLE_ANIM_MS = 240;
  const [likedByMe, setLikedByMe] = useState(getLikedByMe(item));
  const [counts, setCounts] = useState(() => getItemCounts(item));
  const [resolvedItem, setResolvedItem] = useState(item);
  const [mediaIdx, setMediaIdx] = useState(0);
  const [liking, setLiking] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsMounted, setCommentsMounted] = useState(false);
  const commentsAnchorRef = useRef(null);
  const commentScrollHostRef = useRef(null);
  const commentScrollBeforeOpenRef = useRef(0);
  const commentsCloseInitRef = useRef(false);
  const commentStickBottomUntilRef = useRef(0);
  const lastTapRef = useRef({ time: 0, x: 0, y: 0 });

  const getCommentScrollHost = useCallback(() => {
    const existing = commentScrollHostRef.current;
    if (existing && existing.isConnected) return existing;

    const anchor = commentsAnchorRef.current;
    if (!anchor) return null;

    const host = anchor.closest(".aprofX2__rightScroll") || anchor.closest(".aest-tablet-viewer__body");
    commentScrollHostRef.current = host || null;
    return commentScrollHostRef.current;
  }, []);

  useEffect(() => {
    setResolvedItem(item);
    setLikedByMe(getLikedByMe(item));
    setCounts(getItemCounts(item));
    setCommentsOpen(false);
    setLiking(false);
    setMediaIdx(0);
  }, [item]);

  useEffect(() => {
    if (!item?.id) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await axios.get("/verses/feed/item", {
          params: { verseType, verseId, postId: item.id, relatedLimit: 0 },
        });

        const payloadPost =
          res.data?.post ||
          res.data?.item?.post ||
          res.data?.item ||
          null;

        if (!payloadPost || cancelled) return;

        setResolvedItem((prev) => ({ ...(prev || {}), ...payloadPost }));
        setLikedByMe(getLikedByMe(payloadPost));
        setCounts((prev) => ({
          ...prev,
          ...getItemCounts(payloadPost),
        }));
      } catch (err) {
        console.error("[AestheticProfileSharedView] rehydrate post like state failed", err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [item?.id, verseId, verseType]);

  useEffect(() => {
    if (!(commentsOpen && commentsMounted)) return;

    const host = getCommentScrollHost();
    const anchor = commentsAnchorRef.current;
    if (!host || !anchor) return;

    commentStickBottomUntilRef.current = Date.now() + COMMENT_TOGGLE_ANIM_MS + 900;

    const stickToBottom = (behavior = "auto") => {
      host.scrollTo({ top: host.scrollHeight, behavior });
    };

    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      stickToBottom("smooth");
    });
    raf2 = requestAnimationFrame(() => {
      requestAnimationFrame(() => stickToBottom("auto"));
    });

    const t1 = setTimeout(() => stickToBottom("auto"), COMMENT_TOGGLE_ANIM_MS + 50);
    const t2 = setTimeout(() => stickToBottom("auto"), COMMENT_TOGGLE_ANIM_MS + 260);

    let resizeObserver = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        if (Date.now() > commentStickBottomUntilRef.current) return;
        stickToBottom("auto");
      });
      resizeObserver.observe(anchor);
    }

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(t1);
      clearTimeout(t2);
      resizeObserver?.disconnect();
    };
  }, [commentsOpen, commentsMounted, getCommentScrollHost, COMMENT_TOGGLE_ANIM_MS]);

  useEffect(() => {
    if (commentsOpen) {
      setCommentsMounted(true);
      return;
    }

    const timer = setTimeout(() => {
      setCommentsMounted(false);
    }, COMMENT_TOGGLE_ANIM_MS);

    return () => clearTimeout(timer);
  }, [commentsOpen]);

  useEffect(() => {
    if (!commentsCloseInitRef.current) {
      commentsCloseInitRef.current = true;
      return;
    }
    if (commentsOpen) return;

    const host = getCommentScrollHost();
    if (!host) return;

    const target = Number.isFinite(commentScrollBeforeOpenRef.current)
      ? Math.max(0, commentScrollBeforeOpenRef.current)
      : 0;
    const raf = requestAnimationFrame(() => {
      host.scrollTo({ top: target, behavior: "smooth" });
    });
    return () => cancelAnimationFrame(raf);
  }, [commentsOpen, getCommentScrollHost]);

  const handleToggleComments = useCallback(() => {
    setCommentsOpen((prev) => {
      if (!prev) {
        const host = getCommentScrollHost();
        if (host) commentScrollBeforeOpenRef.current = host.scrollTop;
      }
      return !prev;
    });
  }, [getCommentScrollHost]);

  const toggleLike = useCallback(async () => {
    if (!item?.id || liking) return;

    const prevLiked = likedByMe;
    const prevLikes = counts.likes;
    const optimisticLiked = !prevLiked;
    const optimisticLikes = Math.max(0, prevLikes + (optimisticLiked ? 1 : -1));

    setLikedByMe(optimisticLiked);
    setCounts((prev) => ({ ...prev, likes: optimisticLikes }));
    setLiking(true);

    try {
      const res = await axios.post(`/verses/posts/${item.id}/like`, { verseType, verseId });
      const payload = res.data?.payload || {};
      const nextLiked = !!payload.liked;
      const nextLikes = Number(payload.like_count ?? optimisticLikes);

      setLikedByMe(nextLiked);
      setCounts((prev) => ({ ...prev, likes: nextLikes }));
    } catch (err) {
      console.error("[AestheticProfileSharedView] toggleLike failed", err);
      setLikedByMe(prevLiked);
      setCounts((prev) => ({ ...prev, likes: prevLikes }));
    } finally {
      setLiking(false);
    }
  }, [counts.likes, item?.id, likedByMe, liking, verseId, verseType]);

  const handleMediaDoubleLike = useCallback(() => {
    if (!enableDoubleTapLike || likedByMe || liking) return;
    toggleLike();
  }, [enableDoubleTapLike, likedByMe, liking, toggleLike]);

  const handleMediaTouchEnd = useCallback((event) => {
    if (!enableDoubleTapLike || likedByMe || liking) return;
    const touch = event.changedTouches?.[0];
    if (!touch) return;

    const now = Date.now();
    const last = lastTapRef.current;
    const elapsed = now - Number(last.time || 0);
    const dx = Math.abs(Number(last.x || 0) - touch.clientX);
    const dy = Math.abs(Number(last.y || 0) - touch.clientY);

    if (elapsed > 0 && elapsed < 280 && dx < 24 && dy < 24) {
      lastTapRef.current = { time: 0, x: 0, y: 0 };
      toggleLike();
      return;
    }

    lastTapRef.current = {
      time: now,
      x: touch.clientX,
      y: touch.clientY,
    };
  }, [enableDoubleTapLike, likedByMe, liking, toggleLike]);

  if (!item) {
    return (
      <div className="aprofX2__empty">
        <div className="aprofX2__emptyTitle">Post not found</div>
      </div>
    );
  }

  const displayItem = resolvedItem || item;
  const mediaItems = itemMediaList(displayItem);
  const mediaCount = mediaItems.length;
  const isCarousel = mediaCount > 1;
  const clampedMediaIdx = Math.max(0, Math.min(mediaIdx, Math.max(0, mediaCount - 1)));
  const mediaIndexLabel = isCarousel ? `${clampedMediaIdx + 1}/${mediaCount}` : null;
  const caption = itemCaption(displayItem);

  return (
    <section className={`aprofX2__pane aprofX2__pane--post${commentsOpen ? " is-comments-open" : ""}`}>
      <div className="aprofX2__paneHead">
        <div className="aprofX2__postAuthor">
          <div className="aprofX2__postAuthorPfp">
            <img
              src={normalizeAvatarSource(identity?.pfpUrl || "")}
              alt=""
              style={identity?.pfpUrl ? identity?.pfpStyle : undefined}
            />
          </div>
          <div className="aprofX2__postAuthorMeta">
            <div className="aprofX2__postAuthorName">{identity?.displayName || "User"}</div>
            <div className="aprofX2__postAuthorUser">
              <UsernameWithBadge username={identity?.username} badgeState={identity} />
            </div>
          </div>
        </div>

        <div className="aprofX2__paneActions">
          {item?.id ? (
            <button type="button" className="aprofX2__actionBtn" onClick={() => onShare?.(displayItem)}>
              Share
            </button>
          ) : null}
          {showBack ? (
            <button type="button" className="aprofX2__actionBtn" onClick={onBack}>
              Back to post
            </button>
          ) : null}
          {showGoToPost ? (
            <button type="button" className="aprofX2__actionBtn is-primary" onClick={onGoToPost}>
              Go to post
            </button>
          ) : null}
        </div>
      </div>

      <div className="aprofX2__viewer">
        {mediaItems.length ? (
          <div
            className="aprofX2__viewerMediaWrap"
            onDoubleClick={handleMediaDoubleLike}
            onTouchEnd={handleMediaTouchEnd}
          >
            <AprofX2MediaCarousel
              items={mediaItems}
              apiBase={apiBase}
              postId={displayItem?.id}
              className="aprofX2__carouselMedia"
              fillContainer
              showHud={isCarousel}
              showCount={false}
              onIndexChange={setMediaIdx}
            />

            {showCaptionOverlay && caption ? (
              <div className="aprofX2__viewerCaptionOverlay">
                <div className="aprofX2__viewerCaptionText">{caption}</div>
              </div>
            ) : null}

            {isCarousel ? (
              <div className="aprofX2__mediaTopOverlay">
                {mediaIndexLabel ? <span className="aprofX2__mediaCount">{mediaIndexLabel}</span> : null}
                <button
                  type="button"
                  className="aprofX2__captionToggle"
                  onClick={onToggleCaption}
                  title={showCaptionOverlay ? "Hide caption overlay" : "Show caption overlay"}
                >
                  {showCaptionOverlay ? <EyeOffI size={18} /> : <EyeI size={18} />}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="aprofX2__captionToggle is-standalone"
                onClick={onToggleCaption}
                title={showCaptionOverlay ? "Hide caption overlay" : "Show caption overlay"}
              >
                {showCaptionOverlay ? <EyeOffI size={18} /> : <EyeI size={18} />}
              </button>
            )}
          </div>
        ) : (
          <div className="aprofX2__viewerTextOnly">
            <div className="aprofX2__viewerTextOnlyBody">{caption || "No media, just vibes."}</div>
          </div>
        )}

        <div className="aprofX2__viewerMeta">
          <div className="aprofX2__viewerStats">
            <button
              type="button"
              className={`viewetStatsStyle aprofX2__viewerStatBtn ${likedByMe ? "is-on" : ""}`}
              onClick={toggleLike}
              disabled={liking}
              title={likedByMe ? "Unlike" : "Like"}
            >
              <HeartI filled={likedByMe} size={20} />
              {counts.likes}
            </button>
            <button
              type="button"
              className={`viewetStatsStyle aprofX2__viewerStatBtn ${commentsOpen ? "is-on" : ""}`}
              onClick={handleToggleComments}
              title={commentsOpen ? "Hide comments" : "View comments"}
            >
              <CommentI size={20} />
              {counts.comments}
            </button>
            <span className="viewetStatsStyle"><EyeI /> {counts.views}</span>
            <span className="viewetStatsStyle"><StarI size={20} /> {counts.saves}</span>
          </div>

          {!showCaptionOverlay && caption ? (
            <div className="aprofX2__viewerCaptionBelow">{caption}</div>
          ) : null}

          <div
            className={`aprofX2__commentDropDownContain ${commentsOpen ? "is-open" : "is-closed"}`}
            ref={commentsAnchorRef}
          >
            <div className="aprofX2__commentDropDownInner">
              {commentsMounted ? (
                <>
                  <div className="aprofX2__commentDropDownTitle">Comments</div>
                  <PostCommentsDropdown
                    postId={displayItem?.id}
                    verseType={verseType}
                    verseId={verseId}
                    apiBase={apiBase}
                    viewerUserId={viewerUserId}
                    viewerSubAccId={viewerSubAccId}
                    viewerUsername={viewerUsername}
                    postOwnerSubAccId={
                      displayItem?.subAccId ??
                      displayItem?.subAccID ??
                      displayItem?.sub_acc_id ??
                      displayItem?.verse_subaccount_id ??
                      displayItem?.author?.id ??
                      identity?.subAccId
                    }
                    postOwnerUsername={
                      displayItem?.author?.username ||
                      displayItem?.username ||
                      identity?.username ||
                      null
                    }
                    onOptimisticAdd={() => setCounts((prev) => ({ ...prev, comments: prev.comments + 1 }))}
                    onOptimisticRollback={() => setCounts((prev) => ({ ...prev, comments: Math.max(0, prev.comments - 1) }))}
                  />
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function AprofX2MediaCarousel({
  items = [],
  apiBase = "",
  postId,
  fillContainer = false,
  showHud = true,
  showCount = true,
  className = "",
  onIndexChange,
}) {
  const viewportRef = useRef(null);
  const rafRef = useRef(null);
  const [idx, setIdx] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [mediaRatios, setMediaRatios] = useState({});

  const count = items.length;
  const clamp = useCallback((n) => Math.max(0, Math.min(count - 1, n)), [count]);

  const scrollAnimRef = useRef(null);
  const scrollToIndex = useCallback((next) => {
    const vp = viewportRef.current;
    if (!vp) return;
    if (scrollAnimRef.current) cancelAnimationFrame(scrollAnimRef.current);
    const target = clamp(next);
    const width = vp.clientWidth || viewportWidth || 0;
    const dest = target * width;
    const start = vp.scrollLeft;
    const delta = dest - start;
    if (Math.abs(delta) < 1) return;
    const duration = 420;
    let t0 = null;
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const step = (ts) => {
      if (!t0) t0 = ts;
      const elapsed = ts - t0;
      const progress = Math.min(elapsed / duration, 1);
      vp.scrollLeft = start + delta * ease(progress);
      if (progress < 1) scrollAnimRef.current = requestAnimationFrame(step);
      else scrollAnimRef.current = null;
    };
    scrollAnimRef.current = requestAnimationFrame(step);
  }, [clamp, viewportWidth]);

  useEffect(() => {
    onIndexChange?.(idx);
  }, [idx, onIndexChange]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return undefined;

    const measure = () => {
      const width = Math.max(0, Math.round(vp.clientWidth || 0));
      setViewportWidth((prev) => (prev === width ? prev : width));
    };

    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }

    const ro = new ResizeObserver(() => measure());
    ro.observe(vp);
    return () => ro.disconnect();
  }, [postId]);

  useEffect(() => {
    setIdx(0);
    const vp = viewportRef.current;
    if (vp) vp.scrollLeft = 0;
  }, [postId, count]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return undefined;

    const onScroll = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const width = vp.clientWidth || 1;
        const next = clamp(Math.round(vp.scrollLeft / width));
        setIdx((prev) => (prev === next ? prev : next));
      });
    };

    vp.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      vp.removeEventListener("scroll", onScroll);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (scrollAnimRef.current) cancelAnimationFrame(scrollAnimRef.current);
    };
  }, [clamp]);

  const handleMediaLoad = useCallback((mediaUrl, event) => {
    const target = event?.currentTarget;
    if (!target) return;
    const nextRatio =
      target?.videoWidth && target?.videoHeight
        ? target.videoWidth / target.videoHeight
        : target?.naturalWidth && target?.naturalHeight
          ? target.naturalWidth / target.naturalHeight
          : null;
    if (!nextRatio || !Number.isFinite(nextRatio) || nextRatio <= 0) return;
    setMediaRatios((prev) => {
      if (prev?.[mediaUrl] === nextRatio) return prev;
      return { ...prev, [mediaUrl]: nextRatio };
    });
  }, []);

  const frameRatio = useMemo(() => {
    const current = items[idx];
    if (!current) return 1;
    const known = mediaRatios?.[current.url];
    if (known) return known;
    return current?.type === "video" ? 9 / 16 : 4 / 5;
  }, [idx, items, mediaRatios]);

  const maxFrameHeight = fillContainer ? "min(78vh, 920px)" : "520px";
  const frameStyle = fillContainer
    ? {
        aspectRatio: String(frameRatio || 1),
        maxHeight: maxFrameHeight,
      }
    : undefined;

  const canNav = count > 1;

  return (
    <div className={["v-carousel", className].filter(Boolean).join(" ")}>
      <div ref={viewportRef} className={`v-carouselViewport${count <= 1 ? " is-single" : ""}`}>
        {items.map((media, i) => {
          const mediaUrl = safeUrl(apiBase, media?.url || media?.src || null);
          const type = String(media?.type || "image").toLowerCase();
          return (
            <div key={`${mediaUrl || i}-${i}`} className="v-carouselSlide">
              <div className="v-carouselFrame aprofX2__carouselFrame" style={frameStyle}>
                {type === "video" ? (
                  <video
                    src={mediaUrl || ""}
                    controls
                    playsInline
                    preload="metadata"
                    className="v-carouselMedia"
                    onLoadedMetadata={(event) => handleMediaLoad(media?.url || mediaUrl || `media-${i}`, event)}
                  />
                ) : (
                  <img
                    src={mediaUrl || ""}
                    alt=""
                    loading="lazy"
                    draggable={false}
                    className="v-carouselMedia"
                    onLoad={(event) => handleMediaLoad(media?.url || mediaUrl || `media-${i}`, event)}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {canNav ? (
        <>
          <button
            type="button"
            className="v-carouselNav is-prev"
            onClick={() => scrollToIndex(idx - 1)}
            aria-label="Previous media"
          >
            ‹
          </button>
          <button
            type="button"
            className="v-carouselNav is-next"
            onClick={() => scrollToIndex(idx + 1)}
            aria-label="Next media"
          >
            ›
          </button>
        </>
      ) : null}

      {canNav && showHud ? (
        <div className="v-carouselHud">
          <div className="v-carouselDots">
            {items.map((_, i) => (
              <span
                key={i}
                className={`v-carouselDot ${i === idx ? "is-on" : ""}`}
                onClick={() => scrollToIndex(i)}
                aria-label={`Go to media ${i + 1}`}
              />
            ))}
          </div>
          {showCount ? (
            <div className="v-carouselCount">
              {idx + 1}/{count}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function PostCommentsDropdown({
  postId,
  verseType = "aesthetics",
  verseId = null,
  apiBase = "",
  viewerUserId = null,
  viewerSubAccId = null,
  viewerUsername = null,
  postOwnerSubAccId,
  postOwnerUsername = null,
  onOptimisticAdd,
  onOptimisticRollback,
}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [openReplies, setOpenReplies] = useState(() => new Set());
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);
  const [mutatingId, setMutatingId] = useState(null);
  const inputRef = useRef(null);

  const parseList = (data) =>
    Array.isArray(data?.comments) ? data.comments :
    Array.isArray(data?.items) ? data.items : [];

  const isPostOwnerComment = useCallback((comment) => {
    if (!comment || typeof comment !== "object") return false;

    const pd = comment?.user || comment?.user_profile || comment?.profiledata || {};
    const username = pd?.username || comment?.username || "";
    const commenterSubAccId =
      comment?.subAccId ??
      comment?.sub_acc_id ??
      comment?.verse_subaccount_id ??
      pd?.id ??
      comment?.user_id ??
      comment?.userId ??
      null;

    const isById =
      postOwnerSubAccId != null &&
      commenterSubAccId != null &&
      String(commenterSubAccId) === String(postOwnerSubAccId);
    const isByUsername =
      !isById &&
      postOwnerUsername &&
      username &&
      String(username).toLowerCase() === String(postOwnerUsername).toLowerCase();

    return isById || isByUsername;
  }, [postOwnerSubAccId, postOwnerUsername]);

  const byOwnerFirstThenCreatedAt = useCallback((a, b) => {
    const ownerA = isPostOwnerComment(a);
    const ownerB = isPostOwnerComment(b);
    if (ownerA !== ownerB) return ownerA ? -1 : 1;

    return new Date(a?.created_at || 0) - new Date(b?.created_at || 0);
  }, [isPostOwnerComment]);

  const refresh = useCallback(async () => {
    const res = await axios.get(`/verses/posts/${postId}/comments`, {
      params: { verseType, verseId, limit: 200 },
    });
    setRows(parseList(res.data));
  }, [postId, verseId, verseType]);

  useEffect(() => {
    if (!postId) return;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const res = await axios.get(`/verses/posts/${postId}/comments`, {
          params: { verseType, verseId, limit: 200 },
        });
        if (!cancelled) setRows(parseList(res.data));
      } catch (err) {
        console.error("[AestheticProfileSharedView] fetch comments failed", err);
        if (!cancelled) {
          setRows([]);
          setError("Could not load comments.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [postId, verseId, verseType]);

  const { parents, repliesByParent, replyCountByParent } = useMemo(() => {
    const parentRows = [];
    const byParent = new Map();
    const countByParent = new Map();

    for (const c of rows) {
      const pid = c?.parent_comment_id == null ? null : String(c.parent_comment_id);
      if (pid == null) {
        parentRows.push(c);
      } else {
        if (!byParent.has(pid)) byParent.set(pid, []);
        byParent.get(pid).push(c);
      }
    }

    parentRows.sort(byOwnerFirstThenCreatedAt);
    for (const p of parentRows) {
      const key = String(p.id);
      countByParent.set(key, (byParent.get(key) || []).length);
    }
    for (const [k, list] of byParent.entries()) {
      list.sort(byOwnerFirstThenCreatedAt);
      byParent.set(k, list);
    }

    return { parents: parentRows, repliesByParent: byParent, replyCountByParent: countByParent };
  }, [rows, byOwnerFirstThenCreatedAt]);

  const toggleReplies = (parentId) => {
    setOpenReplies((prev) => {
      const key = String(parentId);
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const startReply = (comment) => {
    const pd = comment?.user || comment?.user_profile || {};
    setReplyTo({ id: comment.id, username: pd?.username || "user" });
    inputRef.current?.focus();
  };

  const cancelReply = () => setReplyTo(null);

  const send = async () => {
    const t = text.trim();
    if (!t || !postId || sending) return;

    const parentId = replyTo?.id ?? null;
    if (parentId == null) onOptimisticAdd?.();

    setSending(true);
    setText("");

    const tempId = `tmp_${Date.now()}`;
    setRows((prev) => [...prev, {
      id: tempId,
      post_id: Number(postId),
      user_id: viewerUserId,
      subAccId: viewerSubAccId,
      text: t,
      parent_comment_id: parentId,
      created_at: new Date().toISOString(),
      user: { id: viewerSubAccId, username: viewerUsername || "you", name: "you", pfp: null },
    }]);

    try {
      await axios.post(`/verses/posts/${postId}/comments`, { verseType, verseId, text: t, parent_comment_id: parentId });
      await refresh();
      if (parentId != null) {
        setOpenReplies((prev) => {
          const next = new Set(prev);
          next.add(String(parentId));
          return next;
        });
      }
      setReplyTo(null);
    } catch {
      setRows((prev) => prev.filter((x) => x.id !== tempId));
      if (parentId == null) onOptimisticRollback?.();
      setText(t);
    } finally {
      setSending(false);
    }
  };

  const editComment = async (commentId) => {
    const value = String(editing?.text || "").trim();
    if (!value || mutatingId) return;
    setMutatingId(commentId);
    setError("");
    try {
      await axios.patch(
        `/verses/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
        { text: value },
        { params: { verseType, verseId } }
      );
      setEditing(null);
      await refresh();
    } catch (err) {
      setError(err?.response?.data?.error || "Could not edit that comment.");
    } finally {
      setMutatingId(null);
    }
  };

  const deleteComment = async (comment) => {
    if (!comment?.id || mutatingId) return;
    setMutatingId(comment.id);
    setError("");
    try {
      await axios.delete(
        `/verses/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(comment.id)}`,
        { params: { verseType, verseId } }
      );
      setRows((current) => current.filter((entry) => (
        String(entry.id) !== String(comment.id)
        && String(entry.parent_comment_id || "") !== String(comment.id)
      )));
      if (comment.parent_comment_id == null) onOptimisticRollback?.();
      setConfirmRemoveId(null);
      if (editing?.id === comment.id) setEditing(null);
    } catch (err) {
      setError(err?.response?.data?.error || "Could not remove that comment.");
    } finally {
      setMutatingId(null);
    }
  };

  const renderRow = (c, { isReply = false } = {}) => {
    const pd = c?.user || c?.user_profile || c?.profiledata || {};
    const username = pd?.username || "user";
    const name = pd?.displayName || pd?.name || username;
    const pfp = safeUrl(apiBase, pd?.pfp || pd?.profile_picture || null);
    const body = c?.text || c?.content || "";
    const key = c?.id ?? `${username}-${c?.created_at || body}`;
    const commenterSubAccId =
      c?.subAccId ??
      c?.sub_acc_id ??
      c?.verse_subaccount_id ??
      pd?.id ??
      c?.user_id ??
      c?.userId ??
      null;
    const isOwnerById =
      postOwnerSubAccId != null &&
      commenterSubAccId != null &&
      String(commenterSubAccId) === String(postOwnerSubAccId);
    const isOwnerByUsername =
      !isOwnerById &&
      postOwnerUsername &&
      username &&
      String(username).toLowerCase() === String(postOwnerUsername).toLowerCase();
    const isOwner = isOwnerById || isOwnerByUsername;
    const isOwn = (
      (viewerUserId != null && c?.user_id != null && String(c.user_id) === String(viewerUserId))
      || (viewerSubAccId != null && commenterSubAccId != null && String(commenterSubAccId) === String(viewerSubAccId))
      || (viewerUsername && username && String(username).toLowerCase() === String(viewerUsername).toLowerCase())
    );

    return (
      <div key={key} className={`aprofX2__commentRow ${isReply ? "is-reply" : ""}`}>
        <div className="aprofX2__commentAvatar">
          {pfp ? <img src={pfp} alt="" /> : <span>{String(name || "?").slice(0, 1)}</span>}
        </div>
        <div className="aprofX2__commentBody">
          <div className="aprofX2__commentMeta">
            <span className="aprofX2__commentName">{name}</span>
            <span className="aprofX2__commentUser">@{username}</span>
            {isOwner ? (
              <span className="aprofX2__commentOwnerBadge" title="Post owner">
                <CrownI size={12} />
              </span>
            ) : null}
          </div>
          {editing?.id === c.id ? (
            <form className="aprofX2__commentEdit" onSubmit={(event) => { event.preventDefault(); editComment(c.id); }}>
              <input
                maxLength={2000}
                value={editing.text}
                disabled={mutatingId === c.id}
                onChange={(event) => setEditing({ id: c.id, text: event.target.value })}
              />
              <button type="submit" disabled={!editing.text.trim() || mutatingId === c.id}>Save</button>
              <button type="button" disabled={mutatingId === c.id} onClick={() => setEditing(null)}>Cancel</button>
            </form>
          ) : (
            <div className="aprofX2__commentText">
              {body}{c?.editedAt || c?.edited_at ? <em> (edited)</em> : null}
            </div>
          )}
          {editing?.id !== c.id ? (
            <div className="aprofX2__commentActions">
              <button type="button" onClick={() => startReply(c)}>Reply</button>
              {isOwn ? (
                <>
                  <button
                    type="button"
                    disabled={Boolean(mutatingId)}
                    onClick={() => setEditing({ id: c.id, text: body })}
                  >
                    Edit
                  </button>
                  {confirmRemoveId === c.id ? (
                    <>
                      <button type="button" disabled={Boolean(mutatingId)} onClick={() => setConfirmRemoveId(null)}>Keep</button>
                      <button type="button" className="is-danger" disabled={Boolean(mutatingId)} onClick={() => deleteComment(c)}>Remove</button>
                    </>
                  ) : (
                    <button type="button" disabled={Boolean(mutatingId)} onClick={() => setConfirmRemoveId(c.id)}>Remove</button>
                  )}
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div className="aprofX2__commentsDrop">
      {loading ? <LoadingState compact className="aprofX2__commentsHint" /> : null}
      {!loading && error ? <div className="aprofX2__commentsHint">{error}</div> : null}
      {!loading && !error && !parents.length ? (
        <div className="aprofX2__commentsHint">No comments yet. Be the first!</div>
      ) : null}

      {!loading && !error ? (
        <div className="aprofX2__commentsList">
          {parents.map((p) => {
            const pid = String(p?.id);
            const replies = repliesByParent.get(pid) || [];
            const count = replyCountByParent.get(pid) || 0;
            const isOpen = openReplies.has(pid);

            return (
              <div key={pid} className="aprofX2__commentThread">
                {renderRow(p)}
                {count > 0 ? (
                  <button type="button" className="aprofX2__commentRepliesToggle" onClick={() => toggleReplies(pid)}>
                    {isOpen ? "Hide replies" : `View ${count} repl${count === 1 ? "y" : "ies"}`}
                  </button>
                ) : null}
                {isOpen && replies.length ? (
                  <div className="aprofX2__commentReplies">
                    {replies.map((r) => renderRow(r, { isReply: true }))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {replyTo ? (
        <div className="aprofX2__commentReplyMode">
          <button type="button" className="aprofX2__commentCancelReply" onClick={cancelReply}>
            <XI size={12} />
          </button>
          <span>Replying to @{replyTo.username}</span>
        </div>
      ) : null}

      <div className="aprofX2__commentCompose">
        <input
          ref={inputRef}
          className="aprofX2__commentInput"
          value={replyTo ? `@${replyTo.username}: ${text}` : text}
          onChange={(e) => {
            const v = e.target.value;
            if (replyTo) {
              const prefix = `@${replyTo.username}: `;
              setText(v.startsWith(prefix) ? v.slice(prefix.length) : v);
            } else {
              setText(v);
            }
          }}
          placeholder={replyTo ? `Reply to @${replyTo.username}…` : "Leave a comment…"}
          onKeyDown={(e) => {
            if (e.key === "Escape" && replyTo) {
              e.preventDefault();
              cancelReply();
              return;
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button
          type="button"
          className={`aprofX2__commentSendBtn ${!text.trim() || sending ? "" : "action"}`}
          onClick={send}
          disabled={!text.trim() || sending}
        >
          {sending ? "…" : "Send"}
        </button>
      </div>
    </div>
  );
}
