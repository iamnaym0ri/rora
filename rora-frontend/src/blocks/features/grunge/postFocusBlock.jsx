import { useEffect, useMemo, useState, useCallback } from "react";
import axios from "../../../axios.jsx";
import { useVerse } from "../../../verseContext.js";
import CardContain from "../../../MainComponents/CardContain.jsx";
import "../../../verse.css";

export default function PostFocusBlock({ data, ui, behavior }) {
  const { emitIntent, userSubAccount, verseName } = useVerse();

  const initialPost = data?.post || null;
  const [post, setPost] = useState(initialPost);
  const [activePostId, setActivePostId] = useState(data?.postId || initialPost?.id || null);

  const [leftView, setLeftView] = useState("stats"); // stats | comments | saves
  const [rightView, setRightView] = useState("breakdown");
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
      endpoints: {
        getPost: behavior?.endpoints?.getPost || `${endpointBase}/feed/item`,
        toggleLike: behavior?.endpoints?.toggleLike || `${endpointBase}/posts/:postId/like`,
      },
      comments: {
        getComments: behavior?.commentsBehavior?.getComments || `${endpointBase}/posts/:postId/comments`,
        addComment: behavior?.commentsBehavior?.addComment || `${endpointBase}/posts/:postId/comments`,
        autoFetch: behavior?.commentsBehavior?.autoFetch ?? true,
      },
      saves: {
        getSaves: behavior?.savesBehavior?.getSaves || `${endpointBase}/posts/:postId/saves`,
        autoFetch: behavior?.savesBehavior?.autoFetch ?? true,
      },
    };
  }, [behavior]);

  const handleIntent = useCallback(
    (type, payload = {}, meta = {}) => emitIntent({ type, from: "PostFocusBlock", payload, meta }),
    [emitIntent]
  );

  const buildUrl = (tpl, params) =>
    String(tpl).replace(/:([a-zA-Z0-9_]+)/g, (_, k) => (params?.[k] ?? `:${k}`));

  const normalizePost = (p) => {
    if (!p) return null;

    const profile = p.user_profile || p.userProfile || p.author || {};
    const username = profile.username || p.userHandle || p.user_handle || "anon";

    // support getFeedItem `image` when no `media`
    const media = p.media || (p.image ? [{ url: p.image, type: "image" }] : null);

    return {
      id: p.id,
      verseSubaccountId: p.verse_subaccount_id ?? p.verseSubaccountId ?? null,
      postType: p.post_type || p.postType || "post",

      // ✅ caption fallback
      text: p.text_content || p.textContent || p.caption || p.text || "",

      hashtags: p.hashtags || [],
      createdAt: p.created_at || p.createdAt || null,

      likeCount: p.like_count ?? p.likeCount ?? 0,
      commentCount: p.comment_count ?? p.commentCount ?? 0,
      saveCount: p.save_count ?? p.saveCount ?? 0,

      likedByMe: !!(p.liked_by_me ?? p.likedByMe),

      author: {
        id: profile.id ?? p.user_id ?? p.userId ?? null,
        username,
        name: profile.name || username,
        pfp: profile.pfp || profile.profile_picture || null,
      },

      media,
    };
  };

  const extractMediaItems = (rawMedia) => {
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
      return [{ url: rawMedia.url || rawMedia.src, type: rawMedia.type || "image" }];
    }

    return [];
  };

  const mediaItems = useMemo(() => extractMediaItems(post?.media), [post?.media]);

  // Fetch post + related
  useEffect(() => {
    if (!cfg.autoFetch) return;
    if (!activePostId) return;

    let cancelled = false;

    const run = async () => {
      try {
        setLoading(true);

        const res = await axios.get(cfg.endpoints.getPost, {
          params: { verseType, postId: activePostId, relatedLimit: 24 },
        });

        const payloadPost =
          res.data?.post ||
          res.data?.item?.post ||
          res.data?.item ||
          res.data;

        const nextPost = normalizePost(payloadPost);
        const nextRelated = Array.isArray(res.data?.related) ? res.data.related : [];

        if (!cancelled) {
          setPost(nextPost);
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
    return () => { cancelled = true; };
  }, [cfg.autoFetch, cfg.endpoints.getPost, activePostId, verseType]);


  const toggleLike = async () => {
    if (!post?.id || liking) return;

    const nextLiked = !post.likedByMe;

    setPost((p) =>
      p
        ? { ...p, likedByMe: nextLiked, likeCount: Math.max(0, (p.likeCount || 0) + (nextLiked ? 1 : -1)) }
        : p
    );

    setLiking(true);
    try {
      const url = buildUrl(cfg.endpoints.toggleLike, { postId: post.id });
      const res = await axios.post(url, { verseType });

      const server = res.data?.post || res.data;
      if (server) {
        const normalized = normalizePost(server);
        if (normalized) setPost(normalized);
      }
    } catch (e) {
      // rollback
      setPost((p) =>
        p
          ? { ...p, likedByMe: !nextLiked, likeCount: Math.max(0, (p.likeCount || 0) + (!nextLiked ? 1 : -1)) }
          : p
      );
      console.error("[PostFocus] toggleLike failed:", e);
    } finally {
      setLiking(false);
    }
  };

  const openProfile = (subAccIdOrUserId) => {
    if (!subAccIdOrUserId) return;
    handleIntent("OPEN_USER_OVERLAY", { subAccId: subAccIdOrUserId, verseType });
  };

  const close = () => handleIntent("CLOSE_POST_FOCUS");

  const focusRelated = (id) => {
    if (!id) return;
    setActivePostId(id);
  };

  const title = ui?.title || post?.author?.name || "Post";
  const subtitle = ui?.subtitle || (post?.author?.username ? `@${post.author.username}` : "");

  return (
    <div className="v-postFocus">
      <div className="v-postFocus-head">
        <button type="button" className="v-postFocus-back" onClick={close}>←</button>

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
          <button type="button" className="v-postFocus-close" onClick={close} title="Close">×</button>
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
                disabled={!post?.id}
              >
                Comments
              </button>
              <button
                type="button"
                className={`v-postFocus-tab ${leftView === "saves" ? "is-on" : ""}`}
                onClick={() => setLeftView("saves")}
                disabled={!post?.id}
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
                  <button type="button" className="v-postFocus-action" onClick={toggleLike} disabled={!post?.id}>
                    {post?.likedByMe ? "Unlike" : "Like"}
                  </button>
                  <button type="button" className="v-postFocus-action" onClick={() => setLeftView("comments")} disabled={!post?.id}>
                    View comments
                  </button>
                  <button type="button" className="v-postFocus-action" onClick={() => setLeftView("saves")} disabled={!post?.id}>
                    View saves
                  </button>
                </div>
              </div>
            ) : null}

            {leftView === "comments" ? (
              <PostFocusCommentsPanel
                postId={post?.id}
                verseType={verseType}
                cfg={cfg.comments}
                onOpenProfile={openProfile}
              />
            ) : null}

            {leftView === "saves" ? (
              <PostFocusSavesPanel
                postId={post?.id}
                verseType={verseType}
                cfg={cfg.saves}
                onOpenProfile={openProfile}
              />
            ) : null}
          </div>
        </aside>

        {/* CENTER PANEL */}
        <main className="v-postFocus-panel v-postFocus-center">
          <div className="v-postFocus-panelScroll v-postFocus-centerScroll">
            {loading && !post ? <div className="v-postFocus-loading">Loading…</div> : null}

            {post ? (
              <>
                <div className="v-postFocus-authorRow">
                  <button type="button" className="v-postFocus-author" onClick={() => openProfile(post.author?.id)}>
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
                      <div className="v-postFocus-authorFallback">{(post.author?.name || "?")[0]}</div>
                    )}
                    <div className="v-postFocus-authorMeta">
                      <div className="v-postFocus-authorName">{post.author?.name || "User"}</div>
                      <div className="v-postFocus-authorHandle">{post.author?.username ? `@${post.author.username}` : ""}</div>
                    </div>
                  </button>

                  <div className="v-postFocus-authorRight">
                    <div className="v-postFocus-pill">{post.postType}</div>
                    {post.createdAt ? <div className="v-postFocus-time">{new Date(post.createdAt).toLocaleString()}</div> : null}
                  </div>
                </div>

                {mediaItems.length ? (
                  <div className="v-postFocus-media">
                    {mediaItems.map((m, idx) => (
                      <div key={idx} className="v-postFocus-mediaItem">
                        <img src={m.url} alt="" loading="lazy" />
                      </div>
                    ))}
                  </div>
                ) : null}

                {post.text ? <div className="v-postFocus-text">{post.text}</div> : null}

                {Array.isArray(post.hashtags) && post.hashtags.length ? (
                  <div className="v-postFocus-tags">
                    {post.hashtags.map((t, i) => (
                      <span key={i} className="v-postFocus-tag">#{String(t).replace(/^#/, "")}</span>
                    ))}
                  </div>
                ) : null}

                <div className="v-postFocus-related">
                  <div className="v-postFocus-relatedHead">More like this</div>

                  {Array.isArray(related) && related.length >= 3 ? (
                    <div className="v-postFocus-relatedGrid">
                      {related.slice(0, 12).map((it) => {
                        const thumb = it.image || it.media?.[0]?.url || it.media?.url || null;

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
                  ) : (
                    <div className="v-postFocus-relatedEmpty">
                      {Array.isArray(related) && related.length > 0
                        ? "Not enough related posts yet. Post a few more and the similarity stuff will kick in."
                        : "No related posts yet. You currently have one lonely post in this verse. Make it some friends."}
                    </div>
                  )}
                </div>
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
            </div>
          </div>

          <div className="v-postFocus-panelScroll">
            {rightView === "breakdown" ? (
              <div className="v-postFocus-breakdown">
                <div className="v-postFocus-breakTitle">What’s going on here</div>
                <div className="v-postFocus-breakText">
                  This is where your verse AI will explain the vibe, motifs, and how it could
                  strengthen <span className="v-postFocus-breakStrong">your</span> aesthetic profile.
                </div>

                <div className="v-postFocus-breakList">
                  <div className="v-postFocus-breakItem"><span className="v-postFocus-dot" />Key motifs (placeholder)</div>
                  <div className="v-postFocus-breakItem"><span className="v-postFocus-dot" />Matches boards (placeholder)</div>
                  <div className="v-postFocus-breakItem"><span className="v-postFocus-dot" />Suggestion (placeholder)</div>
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

/* -----------------------------
   INTERNAL PANELS (not blocks)
------------------------------*/

function PostFocusCommentsPanel({ postId, verseType, cfg, onOpenProfile }) {
  const [rows, setRows] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);

  const buildUrl = (tpl, params) =>
    String(tpl).replace(/:([a-zA-Z0-9_]+)/g, (_, k) => (params?.[k] ?? `:${k}`));

  useEffect(() => {
    if (!cfg?.autoFetch) return;
    if (!postId) return;
    if (!cfg.getComments?.includes(":postId")) return;

    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        const url = buildUrl(cfg.getComments, { postId });
        const res = await axios.get(url, { params: { verseType, limit: 60 } });
        const list = Array.isArray(res.data?.comments) ? res.data.comments : [];
        if (!cancelled) setRows(list);
      } catch (_) {
        if (!cancelled) setRows([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [cfg?.autoFetch, cfg?.getComments, postId, verseType]);

  const send = async () => {
    const t = text.trim();
    if (!t || !postId) return;
    if (sending) return;
    if (!cfg.addComment?.includes(":postId")) return;

    setSending(true);
    setText("");

    try {
      const url = buildUrl(cfg.addComment, { postId });
      await axios.post(url, { verseType, text: t });

      // refresh
      const ref = await axios.get(buildUrl(cfg.getComments, { postId }), {
        params: { verseType, limit: 60 },
      });
      const list = Array.isArray(ref.data?.comments) ? ref.data.comments : [];
      setRows(list);
    } catch (_) {
      setText(t);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="v-postComments">
      <div className="v-postComments-head">
        <div className="v-postComments-title">Comments</div>
      </div>

      <div className="v-postComments-list">
        {loading && !rows.length ? <div className="v-postComments-hint">Loading…</div> : null}
        {!loading && !rows.length ? <div className="v-postComments-hint">No comments yet.</div> : null}

        {rows.map((c) => {
          const pd = c.profiledata || c.user_profile || {};
          const name = pd.name || pd.username || "user";
          const username = pd.username || "user";
          const profileId = c.user_id || c.subAccId || pd.id;

          return (
            <button
              key={c.id}
              type="button"
              className="v-postComments-row"
              onClick={() => onOpenProfile?.(profileId)}
              title="Open profile"
            >
              <div className="v-postComments-meta">
                <div className="v-postComments-name">{name}</div>
                <div className="v-postComments-handle">@{username}</div>
              </div>
              <div className="v-postComments-text">{c.text || c.content || ""}</div>
            </button>
          );
        })}
      </div>

      <div className="v-postComments-compose">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a comment…"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button type="button" onClick={send} disabled={!text.trim() || sending}>
          {sending ? "…" : "Send"}
        </button>
      </div>
    </div>
  );
}

function PostFocusSavesPanel({ postId, verseType, cfg, onOpenProfile }) {
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(false);

  const buildUrl = (tpl, params) =>
    String(tpl).replace(/:([a-zA-Z0-9_]+)/g, (_, k) => (params?.[k] ?? `:${k}`));

  useEffect(() => {
    if (!cfg?.autoFetch) return;
    if (!postId) return;
    if (!cfg.getSaves?.includes(":postId")) return;

    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        const url = buildUrl(cfg.getSaves, { postId });
        const res = await axios.get(url, { params: { verseType, limit: 80 } });
        if (!cancelled) setPayload(res.data || null);
      } catch (_) {
        if (!cancelled) setPayload(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [cfg?.autoFetch, cfg?.getSaves, postId, verseType]);

  const boards = Array.isArray(payload?.boards) ? payload.boards : [];
  const users = Array.isArray(payload?.users) ? payload.users : [];
  const total = payload?.total ?? users.length ?? 0;

  return (
    <div className="v-postSaves">
      <div className="v-postSaves-head">
        <div className="v-postSaves-title">Board saves</div>
        <div className="v-postSaves-sub">{total} saves</div>
      </div>

      <div className="v-postSaves-list">
        {loading && !payload ? <div className="v-postSaves-hint">Loading…</div> : null}
        {!loading && payload && !boards.length && !users.length ? (
          <div className="v-postSaves-hint">No saves yet.</div>
        ) : null}
        {!loading && !payload ? <div className="v-postSaves-hint">Not wired yet.</div> : null}

        {boards.length ? (
          <div className="v-postSaves-section">
            <div className="v-postSaves-sectionTitle">Boards</div>
            <div className="v-postSaves-chips">
              {boards.map((b, i) => (
                <span key={b.id || `${b.name || "board"}-${i}`} className="v-postSaves-chip">
                  {b.name || b.title || "Board"}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {users.length ? (
          <div className="v-postSaves-section">
            <div className="v-postSaves-sectionTitle">People</div>
            <div className="v-postSaves-users">
              {users.map((u, i) => {
                const pd = u.profiledata || u.user_profile || {};
                const name = pd.name || pd.username || "user";
                const username = pd.username || "user";
                const id = u.id || pd.id || `${username}-${i}`;

                return (
                  <button
                    key={id}
                    type="button"
                    className="v-postSaves-user"
                    onClick={() => onOpenProfile?.(u.id || pd.id)}
                  >
                    <div className="v-postSaves-userName">{name}</div>
                    <div className="v-postSaves-userHandle">@{username}</div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
