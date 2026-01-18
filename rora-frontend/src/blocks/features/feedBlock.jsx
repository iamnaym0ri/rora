import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import CardContain from "../../MainComponents/CardContain.jsx";
import "../../verse.css";

export default function FeedBlock({ verseId: verseIdProp, mode = "media", data, ui, behavior }) {
  const {
    emitIntent,
    verseId: verseIdCtx,
    routeState,
    routeParams,
    userSubAccount,
    verseName,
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

  const uiCfg = useMemo(
    () => ({
      title: ui?.title ?? "",
      dense: ui?.dense ?? false,
      variant: ui?.variant || (mode === "media" ? "masonry" : "list"),
      card: ui?.card || (mode === "media" ? "media" : "default"),
    }),
    [ui, mode]
  );

  // Endpoint + paging
  const cfg = useMemo(
    () => ({
      autoFetch: behavior?.autoFetch ?? true,
      // 👇 change this to your real algo route
      endpoint: behavior?.endpoint || "/verses/feed/recommend",
      limit: behavior?.limit ?? 48,
      // optional: pass extra filters into backend
      filters: behavior?.filters || {},
    }),
    [behavior]
  );

  const [items, setItems] = useState(Array.isArray(data?.items) ? data.items : []);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const scrollRef = useRef(null);

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "FeedBlock", payload, meta });

  const getCoverUrl = (media) => {
    // supports: jsonb array [{url}] OR object {url} OR legacy string
    if (!media) return null;
    if (typeof media === "string") return media;
    if (Array.isArray(media)) return media?.[0]?.url || media?.[0]?.src || null;
    if (typeof media === "object") return media.url || media.src || null;
    return null;
  };

  const normalizePost = (p) => {
    const profile = p.user_profile || p.userProfile || {};
    return {
      id: p.id,
      verseSubaccountId: p.verse_subaccount_id ?? p.verseSubaccountId ?? null,
      userId: p.user_id ?? p.userId ?? null,

      // content
      postType: p.post_type ?? p.postType ?? "media",
      text: p.text_content ?? p.textContent ?? "",
      hashtags: p.hashtags ?? [],

      media: p.media ?? null,
      coverUrl: getCoverUrl(p.media),

      // counts
      likeCount: p.like_count ?? p.likeCount ?? 0,
      commentCount: p.comment_count ?? p.commentCount ?? 0,
      likedByMe: p.liked_by_me ?? p.likedByMe ?? false,

      // author
      author: {
        id: profile.id ?? p.user_id ?? null,
        username: profile.username ?? "anon",
        name: profile.name ?? profile.username ?? "anon",
        pfp: profile.pfp ?? null,
      },

      // algo (optional)
      score: p.score ?? null,
      reasons: p.reasons ?? p.reasonTags ?? null,
    };
  };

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
            cursor: reset ? null : cursor,
            aestheticId: aestheticId || undefined,
            ...cfg.filters,
          },
        });

        // Expected response shape (adjust to your backend):
        // { items: [], nextCursor: "abc" | null }
        const rows = Array.isArray(res.data?.items) ? res.data.items : [];
        const nextCursor = res.data?.nextCursor ?? null;

        const normalized = rows.map(normalizePost);

        setItems((prev) => (reset ? normalized : [...prev, ...normalized]));
        setCursor(nextCursor);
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
    [cfg.autoFetch, cfg.endpoint, cfg.limit, cfg.filters, verseId, verseType, mode, cursor, aestheticId, data?.items]
  );

  // Reset + refetch when filter context changes
  useEffect(() => {
    setItems([]);
    setCursor(null);
    setHasMore(true);
    fetchPage({ reset: true });
  }, [verseId, verseType, mode, aestheticId, fetchPage]);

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

  return (
    <div className={`feed-block mode-${mode} variant-${uiCfg.variant} ${uiCfg.dense ? "dense" : ""}`}>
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

      {!loading && items.length === 0 && (
        <div className="feed-empty">
          <p>Nothing here yet.</p>
          <span>Try another aesthetic or check back later.</span>
        </div>
      )}

      {!loading && (
        <div className="feed-scroll" ref={scrollRef}>
          <div className="feed-list">
            {items.map((p) => (
              <FeedCard
                key={p.id}
                post={p}
                card={uiCfg.card}
                onOpen={() =>
                  handleIntent("OPEN_POST_FOCUS", {
                    postId: p.id,
                    verseType,
                    // optional: pass the post so PostFocus can render instantly
                    post: p,
                  })
                }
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

function FeedCard({ post, card = "media", onOpen, onUser }) {
  const isMedia = card === "media";

  return (
    <article
      className={`feed-card card-${card} type-${post.postType}`}
      onClick={onOpen}
      role="button"
      tabIndex={0}
    >
      {isMedia && post.coverUrl ? (
        <div className="fc-media">
          <img className="fc-img" src={post.coverUrl} alt={post.text || ""} loading="lazy" />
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
                <span>❤ {post.likeCount}</span>
                <span>💬 {post.commentCount}</span>
              </div>
            </div>

            {post.text ? <div className="fc-caption">{post.text}</div> : null}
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
