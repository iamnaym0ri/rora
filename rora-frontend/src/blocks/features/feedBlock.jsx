import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import { HeartI, CommentI } from "../../assets/svg.jsx";
import "../../verse.css";

function resolveMediaUrl(url, baseUrl = "") {
  if (!url) return "";
  const u = String(url);

  // already absolute or special schemes
  if (/^https?:\/\//i.test(u) || u.startsWith("data:") || u.startsWith("blob:")) return u;

  // relative path => prefix base
  if (!baseUrl) return u;
  if (u.startsWith("/")) return `${baseUrl}${u}`;
  return `${baseUrl}/${u}`;
}

const FEED_EVENT_ENDPOINT = "/verses/feed/event";

export default function FeedBlock({ verseId: verseIdProp, mode = "media", data, ui, behavior, interaction}) {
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

  // Feed context
  const verseType =
    behavior?.verseType ||
    data?.verseType ||
    userSubAccount?.versetype ||
    verseName ||
    "aesthetics";

  // Aesthetic filter can come from:
  // - SET_AESTHETIC_FILTER => routeState.aestheticFilter
  // - FOCUS_AESTHETIC route => routeParams.id
  const aestheticId =
    behavior?.aestheticId ||
    data?.aestheticId ||
    routeState?.aestheticFilter ||
    routeParams?.id ||
    null;

  // defaultLane is a feed category (fits, bands, albums…), not an aestheticId.
  // Pass it as a separate filter param so the backend can use it independently.
  const defaultLane = verseSettings?.feed?.defaultLane || null;

  const uiCfg = useMemo(
    () => ({
      title: ui?.title ?? "",
      dense: ui?.dense ?? false,
      variant: ui?.variant || (mode === "media" ? "masonry" : "list"),
      card: ui?.card || (mode === "media" ? "media" : "default"),
    }),
    [ui, mode]
  );

  // --- seed from routeState (SET_FEED_SEED) ---
  const feedSeed = routeState?.feedSeed || null;

  // Normalize seed fields
  const seedIdQ = feedSeed?.seedId || undefined;

  const seedKindQ = feedSeed?.kind || (seedIdQ ? "aesthetic" : undefined);

  const seedTextQ = feedSeed?.seedText || undefined;

  const seedTagsQRaw = feedSeed?.seedTags || undefined;
  const seedTagsQ =
    Array.isArray(seedTagsQRaw)
      ? seedTagsQRaw.map((t) => String(t).replace(/^#/, "").trim()).filter(Boolean).join(",")
      : (typeof seedTagsQRaw === "string" ? seedTagsQRaw : undefined);

  // use this to trigger refetches when the seed changes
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
    // Apply defaultSort from settings only when it's a non-default value
    // and no explicit sort filter is already set by the block behavior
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

    // media may be json string (rpc) or array (normal) or object (single)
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

  const normalizePost = useCallback((p) => {
    const cover = pickCoverUrl(p);

    const username =
      p.userHandle ||
      p.user_handle ||
      p.user_profile?.username ||
      p.userProfile?.username ||
      "anon";

    return {
      id: p.id,
      verseSubaccountId:
        p.verse_subaccount_id ??
        p.verseSubaccountId ??
        p.subAccId ??
        p.sub_acc_id ??
        p.subaccountId ??
        p.authorSubAccId ??
        p.author_sub_acc_id ??
        null,
      userId: p.user_id ?? p.userId ?? null,
      postType: p.post_type ?? p.postType ?? p.type ?? "media",
      text: p.text_content ?? p.textContent ?? p.caption ?? p.text ?? "",
      coverUrl: cover,
      likeCount: p.like_count ?? p.likeCount ?? 0,
      commentCount: p.comment_count ?? p.commentCount ?? 0,
      likedByMe: p.liked_by_me ?? p.likedByMe ?? false,
      viewCount: Number(p.view_count ?? p.viewCount ?? 0),
      author: { username: p.author?.username || username },
      score: p.score ?? null,
      reasons: p.reasons ?? null,
      sensitive: p.sensitive ?? p.is_sensitive ?? false,
    };
  }, [pickCoverUrl]);

  const visibleItems = useMemo(
    () => items.filter((p) => !hiddenSet.has(String(p.id))),
    [items, hiddenSet]
  );


  const fetchPage = useCallback(
    async ({ reset = false } = {}) => {
      if (!cfg.autoFetch) return;
      if (!verseId) return;

      // if parent supplies items, don’t fetch
      if (Array.isArray(data?.items)) return;

      if (reset) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }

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

        // Expected response shape (adjust to your backend):
        // { items: [], nextCursor: "abc" | null }
        const rows = Array.isArray(res.data?.items) ? res.data.items : [];
        const nextCursor = res.data?.nextCursor ?? null;

        const normalized = rows.map(normalizePost);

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
      normalizePost,
    ]
  );

  const onOpen = async (p) => {
    const key = `${userSubAccount?.id || "me"}:${p.id}`;

    let vc = p.viewCount; // default

    if (!viewedOnceRef.current.has(key)) {
      try {
        const r = await axios.post(`/verses/posts/${p.id}/view`, { verseType });
        viewedOnceRef.current.add(key);
        vc = r.data?.viewCount ?? vc;
      } catch (e) {
        console.error("view failed:", e?.response?.data || e.message);
      }
    }

    handleIntent("OPEN_POST_FOCUS", {
      postId: p.id,
      verseType,
      post: { ...p, viewCount: vc }
    });
  };

  useEffect(() => {
    if (!Array.isArray(data?.items)) return;
    setItems(data.items.map(normalizePost));
    cursorRef.current = null;
    setHasMore(false); 
  }, [data?.items, normalizePost]);


  // Reset + refetch when filter context changes
  const filtersKey = useMemo(() => JSON.stringify(cfg.filters || {}), [cfg.filters]);

  useEffect(() => {
    if (Array.isArray(data?.items)) return;

    setItems([]);
    cursorRef.current = null;
    setHasMore(true);
    fetchPage({ reset: true });
  }, [verseId, verseType, mode, aestheticId, filtersKey, cfg.endpoint, cfg.limit, seedKey, data?.items, fetchPage]);

  // Infinite scroll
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

  // Part 3: IntersectionObserver for view events — fires when a post card
  // is >= 50% visible for at least 500ms.
  useEffect(() => {
    const container = scrollRef.current;
    if (!container || !verseType) return;

    const timers = new Map();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const postId = entry.target.dataset.feedPostId;
          if (!postId) continue;

          if (entry.isIntersecting) {
            if (viewEmittedRef.current.has(postId)) continue;
            if (timers.has(postId)) continue;
            const tid = setTimeout(() => {
              timers.delete(postId);
              if (viewEmittedRef.current.has(postId)) return;
              viewEmittedRef.current.add(postId);
              axios.post(FEED_EVENT_ENDPOINT, {
                verseType,
                postId: Number(postId),
                eventType: "view",
              }).catch(() => {});
            }, 500);
            timers.set(postId, tid);
          } else {
            const tid = timers.get(postId);
            if (tid != null) {
              clearTimeout(tid);
              timers.delete(postId);
            }
          }
        }
      },
      { root: container, threshold: 0.5 }
    );

    const cards = container.querySelectorAll("[data-feed-post-id]");
    cards.forEach((card) => observer.observe(card));

    return () => {
      observer.disconnect();
      for (const tid of timers.values()) clearTimeout(tid);
      timers.clear();
    };
  }, [visibleItems, verseType]);

  return (
    <div className={`feed-block mode-${mode} ${items.length === 0 ? "feedBlock-empty" : ""} variant-${uiCfg.variant} ${uiCfg.dense ? "dense" : ""}`}>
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

      {!loading && visibleItems.length != 0 && (
        <div className="feed-scroll" ref={scrollRef}>
          <div className="feed-list">
            {visibleItems.map((p) => (
              <FeedCard
                key={p.id}
                post={p}
                card={uiCfg.card}
                actionMode={interaction?.mode || "open"}  // "open" | "hide"
                showSensitive={verseSettings?.feed?.showSensitive ?? true}
                autoPlay={verseSettings?.feed?.autoplay ?? false}
                onHide={() => interaction?.onHide?.(p)}
                onOpen={() => (interaction?.onOpen ? interaction.onOpen(p) : onOpen(p))}
                onLongPress={(meta) => interaction?.onLongPress?.(p, meta)}
                longPressMs={interaction?.longPressMs}
                onUser={() =>
                  handleIntent("OPEN_USER_OVERLAY", {
                    subAccId: p.verseSubaccountId,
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
  post,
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
  const isSensitiveBlurred = post.sensitive && !showSensitive;
  const isVideo = /\.(mp4|webm|mov|ogg)(\?|$)/i.test(post.coverUrl || "");
  const BASE_URL = import.meta.env.VITE_API_BASE_URL;
  const longPressTimerRef = useRef(null);
  const longPressHandledRef = useRef(false);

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
      className={`feed-card card-${card} type-${post.postType}${isSensitiveBlurred ? " is-sensitive" : ""}`}
      data-feed-post-id={post.id}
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
      {isMedia && post.coverUrl ? (
        <div className="fc-media">
          {isVideo ? (
            <video
              className="fc-img"
              src={resolveMediaUrl(post.coverUrl, BASE_URL)}
              autoPlay={autoPlay}
              muted
              loop
              playsInline
              loading="lazy"
            />
          ) : (
            <img className="fc-img" src={resolveMediaUrl(post.coverUrl, BASE_URL)} alt={post.text || ""} loading="lazy" />
          )}
          <div className="fc-overlay">
            <div className="fc-meta">
              <button
                type="button"
                className="fc-user"
                onClick={(e) => {
                  e.stopPropagation();
                  onUser?.();
                }}
              >
                @{post.author.username}
              </button>

              <div className="fc-stats">
                <span><HeartI size={25} />{post.likeCount}</span>
                <span><CommentI size={25} /> {post.commentCount}</span>
              </div>
            </div>

            {post.text ? <div className="fc-caption">{post.text}</div> : null}

            {actionMode === "hide" ? <div className="fc-hideBadge">Hide</div> : null}
          </div>
        </div>
      ) : (
        <div className="feed-card-body">
          <div className="feed-card-top">
            <button
              type="button"
              className="feed-user"
              onClick={(e) => {
                e.stopPropagation();
                onUser?.();
              }}
            >
              @{post.author.username}
            </button>
          </div>
          <h4 className="feed-title">{post.text?.slice(0, 80) || "Post"}</h4>
        </div>
      )}
    </article>
  );
}
