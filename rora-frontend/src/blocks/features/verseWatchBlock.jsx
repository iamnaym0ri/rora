import VersePostCount from "../../verses/VersePostCount.jsx";
import ProtectedVideo from "../../components/media/ProtectedVideo.jsx";
import { useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

function resolveMediaUrl(url, baseUrl = "") {
  if (!url) return "";
  const value = String(url);
  if (/^https?:\/\//i.test(value) || value.startsWith("blob:") || value.startsWith("data:")) return value;
  if (!baseUrl) return value;
  if (value.startsWith("/")) return `${baseUrl}${value}`;
  return `${baseUrl}/${value}`;
}

function collectMediaUrls(post) {
  if (Array.isArray(post?.mediaUrls) && post.mediaUrls.length) {
    return post.mediaUrls.map((entry) => String(entry || "").trim()).filter(Boolean);
  }
  if (Array.isArray(post?.media) && post.media.length) {
    return post.media
      .map((entry) => String(entry?.url || entry?.src || "").trim())
      .filter(Boolean);
  }
  return [
    post?.coverUrl,
    post?.cover_url,
    post?.imageUrl,
    post?.image_url,
  ].map((entry) => String(entry || "").trim()).filter(Boolean);
}

export default function VerseWatchBlock({
  postId,
  verseType,
  viewerMode = "watch",
  seedItems = [],
  initialIndex = 0,
  initialPost = null,
}) {
  const { emitIntent, verseId } = useVerse();
  const apiBase = import.meta.env.VITE_API_BASE_URL || "";
  const orderedSeedItems = useMemo(
    () => (Array.isArray(seedItems) ? seedItems.filter((item) => item?.id != null) : []),
    [seedItems]
  );
  const [currentPostId, setCurrentPostId] = useState(postId);
  const [state, setState] = useState({
    loading: !initialPost,
    error: "",
    post: initialPost,
    stats: null,
    comments: [],
  });

  useEffect(() => {
    setCurrentPostId(postId);
  }, [postId]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!currentPostId || !verseType) return;
      setState((prev) => ({ ...prev, loading: true, error: "" }));
      try {
        const res = await axios.get(`/verses/posts/${currentPostId}/watch`, {
          params: { verseType, verseId },
        });
        if (cancelled) return;
        setState({
          loading: false,
          error: "",
          post: res.data?.post || null,
          stats: res.data?.stats || null,
          comments: Array.isArray(res.data?.comments) ? res.data.comments : [],
        });
      } catch (error) {
        if (cancelled) return;
        setState({
          loading: false,
          error: error?.response?.data?.error || "Could not open this viewer.",
          post: null,
          stats: null,
          comments: [],
        });
      }
    };

    if (!initialPost || currentPostId !== postId) {
      void run();
    }

    return () => {
      cancelled = true;
    };
  }, [currentPostId, initialPost, postId, verseType, verseId]);

  const currentIndex = useMemo(() => {
    const found = orderedSeedItems.findIndex((item) => String(item?.id) === String(currentPostId));
    if (found >= 0) return found;
    return Number.isFinite(Number(initialIndex)) ? Number(initialIndex) : 0;
  }, [currentPostId, initialIndex, orderedSeedItems]);

  const post = state.post;
  const mediaUrls = useMemo(() => collectMediaUrls(post), [post]);
  const title = String(post?.title || post?.text || post?.content || "Watch").trim();

  const selectSeedItem = (item) => {
    if (!item?.id) return;
    setCurrentPostId(item.id);
  };

  const stepRail = (delta) => {
    if (orderedSeedItems.length < 2) return;
    const nextIndex = (currentIndex + delta + orderedSeedItems.length) % orderedSeedItems.length;
    selectSeedItem(orderedSeedItems[nextIndex]);
  };

  return (
    <div className={`v-watch v-watch-mode-${viewerMode}`}>
      <div className="v-watch-head">
        <div>
          <div className="v-watch-kicker">{viewerMode === "rail" ? "Shorts rail" : "Watch"}</div>
          <h2>{title || "Watch"}</h2>
        </div>
        <button
          type="button"
          className="v-watch-close"
          onClick={() => emitIntent({ type: "CLOSE_OVERLAY", from: "VerseWatchBlock" })}
        >
          Close
        </button>
      </div>

      {state.loading ? <div className="v-watch-state">Loading…</div> : null}
      {!state.loading && state.error ? <div className="v-watch-state is-error">{state.error}</div> : null}

      {!state.loading && !state.error && post ? (
        <div className="v-watch-grid">
          <div className="v-watch-stage">
            <div className="v-watch-mediaFrame">
              {mediaUrls[0] ? (
                <ProtectedVideo
                  key={`${currentPostId}-${mediaUrls[0]}`}
                  className="v-watch-media"
                  src={resolveMediaUrl(mediaUrls[0], apiBase)}
                  controls
                  playsInline
                  autoPlay
                />
              ) : (
                <div className="v-watch-emptyMedia">No media available.</div>
              )}
            </div>

            {viewerMode === "rail" && orderedSeedItems.length > 1 ? (
              <div className="v-watch-railControls">
                <button type="button" onClick={() => stepRail(-1)}>Previous</button>
                <button type="button" onClick={() => stepRail(1)}>Next</button>
              </div>
            ) : null}
          </div>

          <aside className="v-watch-sidebar">
            <div className="v-watch-card">
              <h3>Stats</h3>
              <p><span>Views</span><strong>{Number(state.stats?.view_count || state.stats?.views || 0).toLocaleString()}</strong></p>
              <p><span>Likes</span><strong><VersePostCount item={{ id: currentPostId }} field="likeCount" value={post?.likeCount ?? post?.like_count ?? state.stats?.like_count ?? 0} format={count => Number(count).toLocaleString()} /></strong></p>
              <p><span>Comments</span><strong><VersePostCount item={{ id: currentPostId }} field="commentCount" value={post?.commentCount ?? post?.comment_count ?? 0} format={count => Number(count).toLocaleString()} /></strong></p>
            </div>

            {viewerMode === "rail" && orderedSeedItems.length > 1 ? (
              <div className="v-watch-card">
                <h3>Up next</h3>
                <div className="v-watch-railList">
                  {orderedSeedItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`v-watch-railItem${String(item.id) === String(currentPostId) ? " is-active" : ""}`}
                      onClick={() => selectSeedItem(item)}
                    >
                      <span>{String(item?.text || item?.title || "Video").slice(0, 48)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="v-watch-card">
              <h3>Comments</h3>
              {state.comments.length === 0 ? (
                <div className="v-watch-emptyComments">No comments yet.</div>
              ) : (
                <div className="v-watch-comments">
                  {state.comments.slice(0, 12).map((comment) => (
                    <div key={comment?.id || `${currentPostId}-${comment?.created_at || Math.random()}`} className="v-watch-comment">
                      <strong>{comment?.author?.displayName || comment?.author?.name || comment?.userHandle || "Member"}</strong>
                      <p>{comment?.content || comment?.text || ""}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
