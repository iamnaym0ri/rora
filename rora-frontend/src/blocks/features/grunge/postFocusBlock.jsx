import { useEffect, useMemo, useState, useCallback } from "react";
import axios from "../../../axios.jsx";
import { useVerse } from "../../../verseContext.js";
import CardContain from "../../../MainComponents/CardContain.jsx";
import PostCommentsDisplayBlock from "./PostCommentsDisplayBlock.jsx";
import PostBoardSavesDisplayBlock from "./PostBoardSavesDisplayBlock.jsx";
import "../../../verse.css";

export default function PostFocusBlock({ data, ui, behavior }) {
  const { emitIntent, userSubAccount, verseName } = useVerse();

  // You can pass either: data.post (full object) or data.postId (fetch later)
  const initialPost = data?.post || null;
  const [post, setPost] = useState(initialPost);
  const [activePostId, setActivePostId] = useState(
    data?.postId || initialPost?.id || null
  );

  // Local overrides (left + right)
  const [leftView, setLeftView] = useState("stats"); // stats | comments | saves
  const [rightView, setRightView] = useState("breakdown"); // breakdown | future
  const [related, setRelated] = useState(Array.isArray(data?.related) ? data.related : []);
  const [loading, setLoading] = useState(false);
  const [liking, setLiking] = useState(false);

  const verseType =
    behavior?.verseType ||
    data?.verseType ||
    userSubAccount?.versetype ||
    verseName;

  const cfg = useMemo(() => {
    const endpointBase = behavior?.endpointBase || "/verses";
    return {
      endpointBase,
      autoFetch: behavior?.autoFetch ?? true,

      // Default endpoints (adjust if your backend differs)
      endpoints: {
        // Should return: { post }
        getPost: behavior?.endpoints?.getPost || `${endpointBase}/posts/:postId`,

        // Should return: { items } (related posts)
        getRelated:
          behavior?.endpoints?.getRelated || `${endpointBase}/feed/related`,

        // Existing in your backend: POST /verses/posts/:postId/like
        toggleLike:
          behavior?.endpoints?.toggleLike ||
          `${endpointBase}/posts/:postId/like`,
      },
    };
  }, [behavior]);

  const handleIntent = useCallback(
    (type, payload = {}, meta = {}) =>
      emitIntent({ type, from: "PostFocusBlock", payload, meta }),
    [emitIntent]
  );

  const buildUrl = (tpl, params) =>
    String(tpl).replace(/:([a-zA-Z0-9_]+)/g, (_, k) => params?.[k] ?? `:${k}`);

  const normalizePost = (p) => {
    if (!p) return null;

    // Supports your RPC shape (user_profile, like_count, comment_count, liked_by_me)
    const profile = p.user_profile || p.userProfile || p.author || {};
    const media = p.media || null;

    return {
      id: p.id,
      postType: p.post_type || p.postType || "post",
      text: p.text_content || p.text || "",
      hashtags: p.hashtags || [],
      createdAt: p.created_at || p.createdAt || null,

      likeCount: p.like_count ?? p.likeCount ?? 0,
      commentCount: p.comment_count ?? p.commentCount ?? 0,
      saveCount: p.save_count ?? p.saveCount ?? 0, // may not exist yet

      likedByMe: !!(p.liked_by_me ?? p.likedByMe),

      author: {
        id: profile.id,
        username: profile.username,
        name: profile.name || profile.username,
        pfp: profile.pfp || profile.profile_picture || null,
      },

      media, // raw (we’ll extract below)
    };
  };

  const extractMediaItems = (rawMedia) => {
    // Your media is jsonb; handle common shapes safely:
    // - array of items: [{url,type}, ...]
    // - object with items: { items: [...] }
    // - single item: { url, type }
    if (!rawMedia) return [];

    if (Array.isArray(rawMedia)) {
      return rawMedia
        .map((x) => ({
          url: x.url || x.src || x.media_url,
          type: x.type || x.media_type || "image",
        }))
        .filter((x) => !!x.url);
    }

    if (Array.isArray(rawMedia.items)) return extractMediaItems(rawMedia.items);

    if (rawMedia.url || rawMedia.src) {
      return [
        {
          url: rawMedia.url || rawMedia.src,
          type: rawMedia.type || "image",
        },
      ];
    }

    return [];
  };

  const mediaItems = useMemo(
    () => extractMediaItems(post?.media),
    [post?.media]
  );

  // Fetch post (optional) + related
  useEffect(() => {
    if (!cfg.autoFetch) return;
    if (!activePostId) return;

    let cancelled = false;

    const run = async () => {
      try {
        setLoading(true);

        // If you already pass full `data.post`, skip fetching unless you want refresh.
        // We’ll fetch if post is missing or mismatched.
        const shouldFetchPost = !post || String(post.id) !== String(activePostId);

        let nextPost = post;

        if (shouldFetchPost && cfg.endpoints.getPost?.includes(":postId")) {
          const url = buildUrl(cfg.endpoints.getPost, { postId: activePostId });
          const res = await axios.get(url, { params: { verseType } });
          nextPost = normalizePost(res.data?.post || res.data);
        }

        // Related (optional endpoint)
        let nextRelated = related;
        try {
          if (cfg.endpoints.getRelated) {
            const rel = await axios.get(cfg.endpoints.getRelated, {
              params: { verseType, postId: activePostId, limit: 24 },
            });
            nextRelated = Array.isArray(rel.data?.items) ? rel.data.items : [];
          }
        } catch (_) {
          // best-effort
        }

        if (!cancelled) {
          if (nextPost) setPost(nextPost);
          setRelated(nextRelated);
          setLeftView("stats");
          setRightView("breakdown");
        }
      } catch (e) {
        if (!cancelled) console.error("[PostFocus] fetch failed:", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [cfg, activePostId, verseType]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleLike = async () => {
    if (!post?.id) return;
    if (liking) return;

    // Optimistic UI
    const nextLiked = !post.likedByMe;
    setPost((p) =>
      p
        ? {
            ...p,
            likedByMe: nextLiked,
            likeCount: Math.max(0, (p.likeCount || 0) + (nextLiked ? 1 : -1)),
          }
        : p
    );

    setLiking(true);
    try {
      const url = buildUrl(cfg.endpoints.toggleLike, { postId: post.id });
      const res = await axios.post(url, { verseType });

      // If backend returns counts, reconcile
      const server = res.data?.post || res.data;
      if (server) {
        const normalized = normalizePost(server);
        if (normalized) setPost(normalized);
      }
    } catch (e) {
      // Rollback on failure
      setPost((p) =>
        p
          ? {
              ...p,
              likedByMe: !nextLiked,
              likeCount: Math.max(0, (p.likeCount || 0) + (!nextLiked ? 1 : -1)),
            }
          : p
      );
      console.error("[PostFocus] toggleLike failed:", e);
    } finally {
      setLiking(false);
    }
  };

  const openProfile = (subAccIdOrUserId) => {
    if (!subAccIdOrUserId) return;
    handleIntent("OPEN_USER_OVERLAY", {
      subAccId: subAccIdOrUserId,
      verseType,
    });
  };

  const close = () => {
    handleIntent("CLOSE_POST_FOCUS");
  };

  const focusRelated = (id) => {
    if (!id) return;
    // Keep user inside session loop (no route change required)
    setActivePostId(id);
  };

  const title = ui?.title || post?.author?.name || "Post";
  const subtitle = ui?.subtitle || (post?.author?.username ? `@${post.author.username}` : "");

  return (
    <div className="v-postFocus">
      <div className="v-postFocus-head">
        <button type="button" className="v-postFocus-back" onClick={close}>
          ←
        </button>

        <div className="v-postFocus-headMeta">
          <div className="v-postFocus-title">{title}</div>
          <div className="v-postFocus-sub">{subtitle}</div>
        </div>

        <div className="v-postFocus-headActions">
          <button
            type="button"
            className={`v-postFocus-like ${post?.likedByMe ? "is-on" : ""}`}
            onClick={toggleLike}
            disabled={!post?.id}
            title="Like"
          >
            ♥
          </button>
          <button
            type="button"
            className="v-postFocus-close"
            onClick={close}
            title="Close"
          >
            ×
          </button>
        </div>
      </div>

      <div className="v-postFocus-grid">
        {/* LEFT PANEL */}
        <aside className="v-postFocus-panel v-postFocus-left">
          <div className="v-postFocus-panelHead">
            <div className="v-postFocus-panelTitle">Activity</div>

            <div className="v-postFocus-tabs">
              <button
                type="button"
                className={`v-postFocus-tab ${leftView === "stats" ? "is-on" : ""}`}
                onClick={() => setLeftView("stats")}
              >
                Stats
              </button>
              <button
                type="button"
                className={`v-postFocus-tab ${leftView === "comments" ? "is-on" : ""}`}
                onClick={() => setLeftView("comments")}
              >
                Comments
              </button>
              <button
                type="button"
                className={`v-postFocus-tab ${leftView === "saves" ? "is-on" : ""}`}
                onClick={() => setLeftView("saves")}
              >
                Saves
              </button>
            </div>
          </div>

          <div className="v-postFocus-panelScroll">
            {leftView === "stats" ? (
              <div className="v-postFocus-stats">
                <div className="v-postFocus-statRow">
                  <div className="v-postFocus-statLabel">Likes</div>
                  <div className="v-postFocus-statValue">{post?.likeCount ?? 0}</div>
                </div>
                <div className="v-postFocus-statRow">
                  <div className="v-postFocus-statLabel">Comments</div>
                  <div className="v-postFocus-statValue">{post?.commentCount ?? 0}</div>
                </div>
                <div className="v-postFocus-statRow">
                  <div className="v-postFocus-statLabel">Saves</div>
                  <div className="v-postFocus-statValue">{post?.saveCount ?? 0}</div>
                </div>

                <div className="v-postFocus-quickActions">
                  <button type="button" className="v-postFocus-action" onClick={toggleLike}>
                    {post?.likedByMe ? "Unlike" : "Like"}
                  </button>
                  <button type="button" className="v-postFocus-action" onClick={() => setLeftView("comments")}>
                    View comments
                  </button>
                  <button type="button" className="v-postFocus-action" onClick={() => setLeftView("saves")}>
                    View saves
                  </button>
                </div>
              </div>
            ) : null}

            {leftView === "comments" ? (
              <PostCommentsDisplayBlock
                data={{ postId: post?.id, verseType }}
                behavior={behavior?.commentsBehavior}
                ui={{ title: "Comments" }}
              />
            ) : null}

            {leftView === "saves" ? (
              <PostBoardSavesDisplayBlock
                data={{ postId: post?.id, verseType }}
                behavior={behavior?.savesBehavior}
                ui={{ title: "Board saves" }}
              />
            ) : null}
          </div>
        </aside>

        {/* CENTER PANEL */}
        <main className="v-postFocus-panel v-postFocus-center">
          <div className="v-postFocus-panelScroll v-postFocus-centerScroll">
            {loading && !post ? (
              <div className="v-postFocus-loading">Loading…</div>
            ) : null}

            {post ? (
              <>
                <div className="v-postFocus-authorRow">
                  <button
                    type="button"
                    className="v-postFocus-author"
                    onClick={() => openProfile(post.author?.id)}
                  >
                    {post.author?.pfp ? (
                      <CardContain
                        dataType="image"
                        dimensions="2.6rem"
                        border="1px solid rgba(255,255,255,0.10)"
                        shape="circle"
                        upData={true}
                        content={post.author.pfp}
                      />
                    ) : (
                      <div className="v-postFocus-authorFallback">
                        {(post.author?.name || "?")[0]}
                      </div>
                    )}
                    <div className="v-postFocus-authorMeta">
                      <div className="v-postFocus-authorName">{post.author?.name || "User"}</div>
                      <div className="v-postFocus-authorHandle">
                        {post.author?.username ? `@${post.author.username}` : ""}
                      </div>
                    </div>
                  </button>

                  <div className="v-postFocus-authorRight">
                    <div className="v-postFocus-pill">{post.postType}</div>
                    {post.createdAt ? (
                      <div className="v-postFocus-time">
                        {new Date(post.createdAt).toLocaleString()}
                      </div>
                    ) : null}
                  </div>
                </div>

                {mediaItems.length ? (
                  <div className="v-postFocus-media">
                    {mediaItems.map((m, idx) => (
                      <div key={idx} className="v-postFocus-mediaItem">
                        {/* MVP: assume images; extend for video */}
                        <img src={m.url} alt="" loading="lazy" />
                      </div>
                    ))}
                  </div>
                ) : null}

                {post.text ? (
                  <div className="v-postFocus-text">{post.text}</div>
                ) : null}

                {Array.isArray(post.hashtags) && post.hashtags.length ? (
                  <div className="v-postFocus-tags">
                    {post.hashtags.map((t, i) => (
                      <span key={i} className="v-postFocus-tag">
                        #{String(t).replace(/^#/, "")}
                      </span>
                    ))}
                  </div>
                ) : null}

                {/* RELATED LOOP */}
                {Array.isArray(related) && related.length ? (
                  <div className="v-postFocus-related">
                    <div className="v-postFocus-relatedHead">More like this</div>
                    <div className="v-postFocus-relatedGrid">
                      {related.slice(0, 12).map((it) => {
                        const thumb =
                          it.image ||
                          it.media?.[0]?.url ||
                          it.media?.url ||
                          null;

                        return (
                          <button
                            key={it.id}
                            type="button"
                            className="v-postFocus-relatedCard"
                            onClick={() => focusRelated(it.id)}
                            title="Open"
                          >
                            {thumb ? <img src={thumb} alt="" loading="lazy" /> : <div className="v-postFocus-relatedFallback" />}
                            <div className="v-postFocus-relatedCap">
                              {it.caption || it.text_content || it.text || ""}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </>
            ) : (
              !loading && <div className="v-postFocus-empty">No post selected.</div>
            )}
          </div>
        </main>

        {/* RIGHT PANEL */}
        <aside className="v-postFocus-panel v-postFocus-right">
          <div className="v-postFocus-panelHead">
            <div className="v-postFocus-panelTitle">Breakdown</div>
            <div className="v-postFocus-tabs">
              <button
                type="button"
                className={`v-postFocus-tab ${rightView === "breakdown" ? "is-on" : ""}`}
                onClick={() => setRightView("breakdown")}
              >
                Insight
              </button>
              {/* Future override slots */}
              {/* <button ...>Boards</button> */}
            </div>
          </div>

          <div className="v-postFocus-panelScroll">
            {rightView === "breakdown" ? (
              <div className="v-postFocus-breakdown">
                <div className="v-postFocus-breakTitle">What’s going on here</div>
                <div className="v-postFocus-breakText">
                  {/* MVP placeholder until your verse AI endpoint exists */}
                  This is where your verse AI will explain the vibe, motifs, and how it could
                  strengthen <span className="v-postFocus-breakStrong">your</span> aesthetic profile.
                </div>

                <div className="v-postFocus-breakList">
                  <div className="v-postFocus-breakItem">
                    <span className="v-postFocus-dot" />
                    Key motifs: texture, contrast, silhouette (placeholder)
                  </div>
                  <div className="v-postFocus-breakItem">
                    <span className="v-postFocus-dot" />
                    Matches boards: Soft Pink / Rock (placeholder)
                  </div>
                  <div className="v-postFocus-breakItem">
                    <span className="v-postFocus-dot" />
                    Suggestion: save to “Studio” to reinforce your palette (placeholder)
                  </div>
                </div>

                <button
                  type="button"
                  className="v-postFocus-primary"
                  onClick={() => handleIntent("SAVE_POST_FLOW", { postId: post?.id, verseType })}
                  disabled={!post?.id}
                >
                  Save to board
                </button>
              </div>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
