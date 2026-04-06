import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import { HeartI, CommentI } from "../../assets/svg.jsx";
import {
  getPacketAuthorUsername,
  getPacketLikedByMe,
  getPacketMetricCounts,
  getPacketPostText,
  getPacketPostType,
  getPacketSubaccountId,
} from "../../main/contracts/contentPacket.js";
import "../../verse.css";

const FEED_EVENT_ENDPOINT = "/verses/feed/event";
const FEED_SEED_EVENT_ENDPOINT = "/verses/feed/seed-event";
const SEED_ASSET_CONTENT_ORIGIN = "editorial_seed";
const RORA_EDITORIAL_NAME = "Rora";
const RORA_EDITORIAL_USERNAME = "rora";
const RORA_EDITORIAL_HANDLE = "@rora";

function resolveMediaUrl(url, baseUrl = "") {
  if (!url) return "";
  const u = String(url);

  if (/^https?:\/\//i.test(u) || u.startsWith("data:") || u.startsWith("blob:")) return u;

  if (!baseUrl) return u;
  if (u.startsWith("/")) return `${baseUrl}${u}`;
  return `${baseUrl}/${u}`;
}

function normalizeDisplayHandle(handle, username = RORA_EDITORIAL_USERNAME) {
  const cleanHandle = String(handle || "").trim();
  if (cleanHandle) {
    const normalized = cleanHandle.replace(/^@+/, "");
    return normalized ? `@${normalized}` : RORA_EDITORIAL_HANDLE;
  }

  const normalizedUsername = String(username || RORA_EDITORIAL_USERNAME).trim().replace(/^@+/, "");
  return normalizedUsername ? `@${normalizedUsername}` : RORA_EDITORIAL_HANDLE;
}

function isSeedAssetLikeItem(item) {
  const entityType = String(item?.entity_type || item?.entityType || "").trim().toLowerCase();
  const contentKind = String(item?.content_kind || item?.contentKind || "").trim().toLowerCase();
  const contentOrigin = String(item?.contentOrigin || item?.content_origin || "").trim().toLowerCase();
  const postType = String(item?.postType || item?.post_type || "").trim().toLowerCase();
  const seedAssetId = String(
    item?.seedAssetId ||
    item?.seed_asset_id ||
    item?.assetId ||
    item?.asset_id ||
    ""
  ).trim();

  return (
    contentOrigin === SEED_ASSET_CONTENT_ORIGIN
    || postType === "editorial_seed"
    || entityType === "seed_asset"
    || contentKind === "seed_asset"
    || Boolean(seedAssetId)
  );
}

function extractSeedMediaCandidate(value, depth = 0) {
  if (depth > 4) return null;
  if (!value) return null;

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || trimmed === "null" || trimmed === "undefined") return null;
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        return extractSeedMediaCandidate(JSON.parse(trimmed), depth + 1);
      } catch {
        return null;
      }
    }
    return trimmed;
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      const next = extractSeedMediaCandidate(entry, depth + 1);
      if (next) return next;
    }
    return null;
  }

  if (typeof value !== "object") return null;

  for (const key of [
    "url",
    "src",
    "image",
    "imageUrl",
    "image_url",
    "coverUrl",
    "cover_url",
    "thumbUrl",
    "thumb_url",
    "publicUrl",
    "public_url",
    "mediaUrl",
    "media_url",
    "path",
  ]) {
    const next = extractSeedMediaCandidate(value?.[key], depth + 1);
    if (next) return next;
  }

  for (const key of ["file", "asset", "media", "value", "data", "source_payload", "sourcePayload"]) {
    const next = extractSeedMediaCandidate(value?.[key], depth + 1);
    if (next) return next;
  }

  return null;
}

function normalizeSeedMedia(item) {
  const mediaItems = [];
  const pushMedia = (entry) => {
    if (!entry) return;
    if (typeof entry === "string") {
      const url = extractSeedMediaCandidate(entry);
      if (!url) return;
      mediaItems.push({ url, type: "image", thumbUrl: url, altText: item?.text || "Curated by Rora" });
      return;
    }

    const url = extractSeedMediaCandidate(
      entry?.url ||
      entry?.src ||
      entry?.image ||
      entry?.imageUrl ||
      entry?.image_url ||
      entry?.coverUrl ||
      entry?.cover_url ||
      entry?.thumbUrl ||
      entry?.thumb_url
    );
    if (!url) return;

    const thumbUrl = extractSeedMediaCandidate(entry?.thumbUrl || entry?.thumb_url) || url;
    mediaItems.push({
      url,
      type: String(entry?.type || entry?.kind || "image"),
      thumbUrl,
      altText: String(entry?.altText || entry?.alt || item?.text || "Curated by Rora"),
    });
  };

  if (Array.isArray(item?.media)) {
    item.media.forEach(pushMedia);
  } else if (item?.media) {
    pushMedia(item.media);
  }

  if (!mediaItems.length) {
    [
      item?.coverUrl,
      item?.cover_url,
      item?.imageUrl,
      item?.image_url,
      item?.thumbUrl,
      item?.thumb_url,
      item?.sourceUrl,
      item?.source_url,
      item?.sourcePayload,
      item?.source_payload,
    ].forEach(pushMedia);
  }

  const deduped = [];
  const seen = new Set();
  for (const entry of mediaItems) {
    const key = String(entry?.url || "").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(entry);
  }
  return deduped;
}

function normalizeSeedAuthor(item) {
  const rawAuthor = item?.author && typeof item.author === "object" ? item.author : {};
  const username = String(
    rawAuthor?.username ||
    item?.displayUsername ||
    item?.displayHandle ||
    RORA_EDITORIAL_USERNAME
  )
    .trim()
    .replace(/^@+/, "") || RORA_EDITORIAL_USERNAME;
  const displayName = String(
    rawAuthor?.displayName ||
    rawAuthor?.name ||
    item?.displayName ||
    RORA_EDITORIAL_NAME
  ).trim() || RORA_EDITORIAL_NAME;

  return {
    ...rawAuthor,
    username,
    handle: normalizeDisplayHandle(rawAuthor?.handle || item?.displayHandle, username),
    name: displayName,
    displayName,
    isSystem: item?.isSystem !== false,
    pfp: rawAuthor?.pfp || null,
  };
}

export default function FeedBlock({ verseId: verseIdProp, mode = "media", data, ui, behavior, interaction }) {
  const {
    emitIntent,
    verseId: verseIdCtx,
    routeState,
    routeParams,
    userSubAccount,
    verseName,
    verseSettings,
  } = useVerse();

  const verseId = verseIdProp || verseIdCtx;
  const verseType =
    behavior?.verseType ||
    data?.verseType ||
    userSubAccount?.versetype ||
    verseName ||
    "aesthetics";

  const aestheticId =
    behavior?.aestheticId ||
    data?.aestheticId ||
    routeState?.aestheticFilter ||
    routeParams?.id ||
    null;

  const defaultLane = verseSettings?.feed?.defaultLane || null;

  const uiCfg = useMemo(
    () => {
      const resolvedVariant = ui?.variant || (mode === "media" ? "masonry" : "list");
      const resolvedDisplayMode =
        ui?.displayMode ||
        (resolvedVariant === "masonry" ? "masonry" : "grid");

      return {
        title: ui?.title ?? "",
        dense: ui?.dense ?? false,
        variant: resolvedVariant,
        card: ui?.card || (mode === "media" ? "media" : "default"),
        displayMode: resolvedDisplayMode,
        cardWeight: ui?.cardWeight || "medium",
        contentDensity: ui?.contentDensity || "normal",
      };
    },
    [ui, mode]
  );

  const feedSeed = routeState?.feedSeed || null;
  const seedIdQ = feedSeed?.seedId || undefined;
  const seedKindQ = feedSeed?.kind || (seedIdQ ? "aesthetic" : undefined);
  const seedTextQ = feedSeed?.seedText || undefined;
  const seedTagsQRaw = feedSeed?.seedTags || undefined;
  const seedTagsQ =
    Array.isArray(seedTagsQRaw)
      ? seedTagsQRaw.map((t) => String(t).replace(/^#/, "").trim()).filter(Boolean).join(",")
      : (typeof seedTagsQRaw === "string" ? seedTagsQRaw : undefined);

  const seedKey = useMemo(
    () => JSON.stringify({ seedIdQ, seedKindQ, seedTextQ, seedTagsQ }),
    [seedIdQ, seedKindQ, seedTextQ, seedTagsQ]
  );

  const [items, setItems] = useState(Array.isArray(data?.items) ? data.items : []);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const scrollRef = useRef(null);
  const cursorRef = useRef(null);
  const viewedOnceRef = useRef(new Set());
  const viewEmittedRef = useRef(new Set());

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "FeedBlock", payload, meta });

  const cfg = useMemo(() => {
    const baseFilters = behavior?.filters || {};
    const settingsSort = verseSettings?.feed?.defaultSort;
    const sort = baseFilters.sort || (settingsSort && settingsSort !== "trending" ? settingsSort : undefined);
    return {
      autoFetch: behavior?.autoFetch ?? true,
      endpoint: behavior?.endpoint || "/verses/feed",
      limit: behavior?.limit ?? 48,
      filters: sort ? { ...baseFilters, sort } : baseFilters,
    };
  }, [behavior, verseSettings?.feed?.defaultSort]);

  const hiddenSet = useMemo(() => {
    const ids = interaction?.hiddenIds || [];
    return new Set(ids.map(String));
  }, [interaction?.hiddenIds]);

  const pickCoverUrl = useCallback((p) => {
    if (p.image) return p.image;

    const m = p.media;
    if (!m) return null;

    let arr = null;
    if (Array.isArray(m)) {
      arr = m;
    } else if (typeof m === "string") {
      try {
        const parsed = JSON.parse(m);
        arr = Array.isArray(parsed) ? parsed : null;
        if (!arr && typeof parsed === "string") return parsed;
      } catch {
        return m;
      }
    } else if (typeof m === "object") {
      return m.url || m.src || m.image || null;
    }

    if (!arr || arr.length === 0) return null;

    const cover = arr.find((x) => x?.isCover) || arr[0];
    return cover?.url || cover?.src || cover?.image || null;
  }, []);

  const normalizeFeedItem = useCallback((item) => {
    if (isSeedAssetLikeItem(item)) {
      const seedAssetId = String(
        item?.seedAssetId ||
        item?.seed_asset_id ||
        item?.assetId ||
        item?.asset_id ||
        item?.id ||
        ""
      ).trim();
      const author = normalizeSeedAuthor(item);
      const media = normalizeSeedMedia(item);
      const primaryMedia = media[0] || null;
      const cover =
        primaryMedia?.url ||
        item?.coverUrl ||
        item?.cover_url ||
        item?.imageUrl ||
        item?.image_url ||
        item?.thumbUrl ||
        item?.thumb_url ||
        null;
      if (!cover) return null;

      return {
        id: item?.id || `seed:${seedAssetId}`,
        contentOrigin: SEED_ASSET_CONTENT_ORIGIN,
        seedAssetId,
        verseSubaccountId: null,
        userId: null,
        postType: "editorial_seed",
        text: item?.text || item?.caption_raw || item?.captionRaw || "",
        hashtags: Array.isArray(item?.hashtags) ? item.hashtags : [],
        createdAt:
          item?.createdAt ||
          item?.created_at ||
          item?.publishedAt ||
          item?.published_at ||
          item?.processedAt ||
          item?.processed_at ||
          null,
        coverUrl: cover,
        imageUrl: item?.imageUrl || item?.image_url || primaryMedia?.url || cover,
        thumbUrl: item?.thumbUrl || item?.thumb_url || primaryMedia?.thumbUrl || cover,
        media,
        likeCount: Number(item?.likeCount ?? item?.like_count ?? 0) || 0,
        commentCount: Number(item?.commentCount ?? item?.comment_count ?? 0) || 0,
        saveCount: Number(item?.saveCount ?? item?.save_count ?? 0) || 0,
        viewCount: Number(item?.viewCount ?? item?.view_count ?? 0) || 0,
        author,
        displayName: item?.displayName || author.displayName || RORA_EDITORIAL_NAME,
        displayHandle: normalizeDisplayHandle(item?.displayHandle || author.handle, author.username),
        isSystem: item?.isSystem !== false,
        curatedLabel: item?.curatedLabel || item?.curated_label || "Curated by Rora",
        sourcePlatform: item?.sourcePlatform || item?.source_platform || null,
        sourcePageUrl: item?.sourcePageUrl || item?.source_page_url || null,
        sourceUrl: item?.sourceUrl || item?.source_url || item?.imageUrl || item?.image_url || cover || null,
        creatorName: item?.creatorName || item?.creator_name || null,
        creatorUrl: item?.creatorUrl || item?.creator_url || null,
        licenseType: item?.licenseType || item?.license_type || null,
        licenseUrl: item?.licenseUrl || item?.license_url || null,
        attributionText: item?.attributionText || item?.attribution_text || null,
        likedByMe: Boolean(item?.likedByMe),
        savedByMe: Boolean(item?.savedByMe),
        hiddenByMe: Boolean(item?.hiddenByMe),
        dismissedByMe: Boolean(item?.dismissedByMe),
        score: item?.score ?? null,
        reasons: item?.reasons ?? null,
        sensitive: false,
      };
    }

    const cover = pickCoverUrl(item);
    const counts = getPacketMetricCounts(item);
    const username = getPacketAuthorUsername(item);

    return {
      id: item.id,
      contentOrigin: "post",
      verseSubaccountId: getPacketSubaccountId(item),
      userId: item.user_id ?? item.userId ?? null,
      postType: getPacketPostType(item),
      text: getPacketPostText(item),
      coverUrl: cover,
      likeCount: counts.likes,
      commentCount: counts.comments,
      likedByMe: getPacketLikedByMe(item),
      viewCount: counts.views,
      author: { username: item.author?.username || username },
      score: item.score ?? null,
      reasons: item.reasons ?? null,
      sensitive: item.sensitive ?? item.is_sensitive ?? false,
    };
  }, [pickCoverUrl]);

  const emitSeedEvent = useCallback(async (assetId, eventType, metadata = {}) => {
    if (!assetId) return null;
    const response = await axios.post(FEED_SEED_EVENT_ENDPOINT, {
      verseType,
      assetId,
      eventType,
      metadata,
    });
    return response?.data || null;
  }, [verseType]);

  const visibleItems = useMemo(
    () => items.filter((item) => !hiddenSet.has(String(item.id))),
    [items, hiddenSet]
  );

  const fetchPage = useCallback(
    async ({ reset = false } = {}) => {
      if (!cfg.autoFetch || !verseId) return;
      if (Array.isArray(data?.items)) return;

      if (reset) setLoading(true);
      else setLoadingMore(true);

      try {
        const res = await axios.get(cfg.endpoint, {
          params: {
            verseId,
            verseType,
            mode,
            limit: cfg.limit,
            cursor: reset ? null : cursorRef.current,
            aestheticId: aestheticId || undefined,
            lane: defaultLane || undefined,
            seedId: seedIdQ,
            seedKind: seedKindQ,
            seedText: seedTextQ,
            seedTags: seedTagsQ,
            ...cfg.filters,
          },
        });

        const rows = Array.isArray(res.data?.items) ? res.data.items : [];
        const nextCursor = res.data?.nextCursor ?? null;
        const normalized = rows.map(normalizeFeedItem).filter(Boolean);

        setItems((prev) => {
          if (reset) return normalized;
          const merged = [...prev, ...normalized];
          const deduped = [];
          const seen = new Set();
          for (const row of merged) {
            const key = String(row?.id ?? "");
            if (!key || seen.has(key)) continue;
            seen.add(key);
            deduped.push(row);
          }
          return deduped;
        });
        cursorRef.current = nextCursor;
        setHasMore(Boolean(nextCursor) && normalized.length > 0);
      } catch (e) {
        console.error("FeedBlock fetch failed:", e);
        if (reset) setItems([]);
        setHasMore(false);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [
      cfg.autoFetch,
      cfg.endpoint,
      cfg.limit,
      cfg.filters,
      verseId,
      verseType,
      mode,
      aestheticId,
      defaultLane,
      data?.items,
      seedIdQ,
      seedKindQ,
      seedTextQ,
      seedTagsQ,
      normalizeFeedItem,
    ]
  );

  const onOpen = async (item) => {
    if (item?.contentOrigin === SEED_ASSET_CONTENT_ORIGIN) {
      try {
        await emitSeedEvent(item.seedAssetId, "open", { surface: "feed_card" });
      } catch {
        // best-effort analytics only
      }

      handleIntent("OPEN_POST_FOCUS", {
        postId: item.id,
        verseType,
        post: item,
      });
      return;
    }

    const key = `${userSubAccount?.id || "me"}:${item.id}`;
    let vc = item.viewCount;

    if (!viewedOnceRef.current.has(key)) {
      try {
        const r = await axios.post(`/verses/posts/${item.id}/view`, { verseType });
        viewedOnceRef.current.add(key);
        vc = r.data?.viewCount ?? vc;
      } catch (e) {
        console.error("view failed:", e?.response?.data || e.message);
      }
    }

    handleIntent("OPEN_POST_FOCUS", {
      postId: item.id,
      verseType,
      post: { ...item, viewCount: vc },
    });
  };

  useEffect(() => {
    if (!Array.isArray(data?.items)) return;
    setItems(data.items.map(normalizeFeedItem).filter(Boolean));
    cursorRef.current = null;
    setHasMore(false);
  }, [data?.items, normalizeFeedItem]);

  const filtersKey = useMemo(() => JSON.stringify(cfg.filters || {}), [cfg.filters]);

  useEffect(() => {
    if (Array.isArray(data?.items)) return;

    setItems([]);
    cursorRef.current = null;
    setHasMore(true);
    fetchPage({ reset: true });
  }, [verseId, verseType, mode, aestheticId, filtersKey, cfg.endpoint, cfg.limit, seedKey, data?.items, fetchPage]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const onScroll = () => {
      if (!hasMore || loadingMore || loading) return;
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 800;
      if (nearBottom) fetchPage({ reset: false });
    };

    el.addEventListener("scroll", onScroll);
    return () => el.removeEventListener("scroll", onScroll);
  }, [hasMore, loadingMore, loading, fetchPage]);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container || !verseType) return;

    const timers = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const entityId = entry.target.dataset.feedEntityId;
          const entityKind = entry.target.dataset.feedEntityKind || "post";
          if (!entityId) continue;

          const seenKey = `${entityKind}:${entityId}`;
          if (entry.isIntersecting) {
            if (viewEmittedRef.current.has(seenKey) || timers.has(seenKey)) continue;
            const tid = setTimeout(() => {
              timers.delete(seenKey);
              if (viewEmittedRef.current.has(seenKey)) return;
              viewEmittedRef.current.add(seenKey);

              if (entityKind === "seed_asset") {
                axios.post(FEED_SEED_EVENT_ENDPOINT, {
                  verseType,
                  assetId: entityId,
                  eventType: "view",
                  metadata: { surface: "feed_card" },
                }).catch(() => {});
                return;
              }

              axios.post(FEED_EVENT_ENDPOINT, {
                verseType,
                postId: Number(entityId),
                eventType: "view",
              }).catch(() => {});
            }, 500);
            timers.set(seenKey, tid);
          } else {
            const tid = timers.get(seenKey);
            if (tid != null) {
              clearTimeout(tid);
              timers.delete(seenKey);
            }
          }
        }
      },
      { root: container, threshold: 0.5 }
    );

    const cards = container.querySelectorAll("[data-feed-entity-id]");
    cards.forEach((card) => observer.observe(card));

    return () => {
      observer.disconnect();
      for (const tid of timers.values()) clearTimeout(tid);
      timers.clear();
    };
  }, [visibleItems, verseType]);

  return (
    <div className={`feed-block mode-${mode} ${items.length === 0 ? "feedBlock-empty" : ""} variant-${uiCfg.variant} ${uiCfg.dense ? "dense" : ""} display-${uiCfg.displayMode} weight-${uiCfg.cardWeight} density-${uiCfg.contentDensity}`}>
      {uiCfg.title ? (
        <div className="feed-header">
          <h3>{uiCfg.title}</h3>
        </div>
      ) : null}

      {loading && (
        <div className="feed-skeleton">
          <div className="sk-row" />
          <div className="sk-row" />
          <div className="sk-row" />
        </div>
      )}

      {!loading && visibleItems.length === 0 && (
        <div className="feed-empty">
          <p>No posts Yet</p>
        </div>
      )}

      {!loading && visibleItems.length !== 0 && (
        <div className="feed-scroll" ref={scrollRef}>
          <div className="feed-list">
            {visibleItems.map((item) => (
              <FeedCard
                key={item.id}
                item={item}
                card={uiCfg.card}
                actionMode={interaction?.mode || "open"}
                showSensitive={verseSettings?.feed?.showSensitive ?? true}
                autoPlay={verseSettings?.feed?.autoplay ?? false}
                onHide={() => interaction?.onHide?.(item)}
                onOpen={() => (interaction?.onOpen ? interaction.onOpen(item) : onOpen(item))}
                onLongPress={(meta) => interaction?.onLongPress?.(item, meta)}
                longPressMs={interaction?.longPressMs}
                onUser={
                  item.contentOrigin === SEED_ASSET_CONTENT_ORIGIN
                    ? null
                    : () => handleIntent("OPEN_USER_OVERLAY", {
                        subAccId: item.verseSubaccountId,
                        verseType,
                      })
                }
              />
            ))}
          </div>

          {loadingMore && (
            <div className="feed-skeleton" style={{ padding: 10 }}>
              <div className="sk-row" />
              <div className="sk-row" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function FeedCard({
  item,
  actionMode = "open",
  onHide,
  onOpen,
  onLongPress,
  longPressMs = 450,
  onUser,
  card = "media",
  showSensitive = true,
  autoPlay = false,
}) {
  const isMedia = card === "media";
  const isSeedAsset = item?.contentOrigin === SEED_ASSET_CONTENT_ORIGIN;
  const isSensitiveBlurred = item.sensitive && !showSensitive;
  const isVideo = /\.(mp4|webm|mov|ogg)(\?|$)/i.test(item.coverUrl || "");
  const entityKind = isSeedAsset ? "seed_asset" : "post";
  const entityId = isSeedAsset ? item.seedAssetId : item.id;
  const BASE_URL = import.meta.env.VITE_API_BASE_URL;
  const longPressTimerRef = useRef(null);
  const longPressHandledRef = useRef(false);
  const authorUsername = String(item?.author?.username || "anon").trim().replace(/^@+/, "") || "anon";
  const authorDisplayName = String(item?.author?.displayName || item?.author?.name || "").trim();
  const authorLabel =
    authorDisplayName && authorDisplayName.toLowerCase() !== authorUsername.toLowerCase()
      ? `${authorDisplayName} · @${authorUsername}`
      : `@${authorUsername}`;

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => () => clearLongPress(), []);

  const onClick = () => {
    if (longPressHandledRef.current) {
      longPressHandledRef.current = false;
      return;
    }
    if (actionMode === "hide") onHide?.();
    else onOpen?.();
  };

  const startLongPress = (event) => {
    if (typeof onLongPress !== "function") return;
    clearLongPress();
    longPressHandledRef.current = false;
    const target = event.currentTarget;
    const rect = target?.getBoundingClientRect?.() || null;
    longPressTimerRef.current = setTimeout(() => {
      longPressHandledRef.current = true;
      onLongPress({
        anchorRect: rect
          ? { x: rect.left, y: rect.top, w: rect.width, h: rect.height }
          : null,
      });
    }, Math.max(250, Number(longPressMs) || 450));
  };

  const cancelLongPress = () => {
    clearLongPress();
    setTimeout(() => {
      longPressHandledRef.current = false;
    }, 0);
  };

  return (
    <article
      className={`feed-card card-${card} type-${item.postType}${isSensitiveBlurred ? " is-sensitive" : ""}`}
      data-feed-entity-id={entityId}
      data-feed-entity-kind={entityKind}
      onClick={onClick}
      onPointerDown={startLongPress}
      onPointerUp={cancelLongPress}
      onPointerLeave={cancelLongPress}
      onPointerCancel={cancelLongPress}
      role="button"
      tabIndex={0}
      title={actionMode === "hide" ? "Click to hide" : "Open"}
    >
      {isSensitiveBlurred && (
        <div className="fc-sensitive-overlay">
          <span>Sensitive content</span>
        </div>
      )}

      {isMedia && item.coverUrl ? (
        <div className="fc-media">
          {isVideo ? (
            <video
              className="fc-img"
              src={resolveMediaUrl(item.coverUrl, BASE_URL)}
              autoPlay={autoPlay}
              muted
              loop
              playsInline
              loading="lazy"
            />
          ) : (
            <img className="fc-img" src={resolveMediaUrl(item.coverUrl, BASE_URL)} alt={item.text || ""} loading="lazy" />
          )}

          <div className="fc-overlay">
            <>
              <div className="fc-meta">
                {onUser ? (
                  <button
                    type="button"
                    className="fc-user"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUser?.();
                    }}
                  >
                    {authorLabel}
                  </button>
                ) : (
                  <div className="fc-user">{authorLabel}</div>
                )}

                <div className="fc-stats">
                  <span><HeartI size={25} />{item.likeCount}</span>
                  <span><CommentI size={25} /> {item.commentCount}</span>
                </div>
              </div>

              {item.text ? <div className="fc-caption">{item.text}</div> : null}
              {actionMode === "hide" ? <div className="fc-hideBadge">Hide</div> : null}
            </>
          </div>
        </div>
      ) : (
        <div className="feed-card-body">
          <>
            <div className="feed-card-top">
              {onUser ? (
                <button
                  type="button"
                  className="feed-user"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUser?.();
                  }}
                >
                  {authorLabel}
                </button>
              ) : (
                <div className="feed-user">{authorLabel}</div>
              )}
            </div>
            <h4 className="feed-title">{item.text?.slice(0, 80) || "Post"}</h4>
          </>
        </div>
      )}
    </article>
  );
}
