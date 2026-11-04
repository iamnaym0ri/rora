import { acknowledgedVerseLikeCount } from "../../verses/postCountsStore.js";
import { withVersePostCounts } from "../../verses/versePostCountClient.js";
import VersePostCount from "../../verses/VersePostCount.jsx";
import { useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import Contain from "../../MainComponents/Contain.jsx";
import { SendI, HeartI, CommentI } from "../../assets/svg";
import { useVerse } from "../../verseContext.js";
import LoadingState from "../../components/LoadingState.jsx";

export default function PostsBlock({
  verseId,
  variant = "default",        // "default" | "compact"
  interaction = "full",       // "full" | "readonly"
  maxWidth = "100%",
}) {
  const { emitIntent } = useVerse();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(false);

  const canInteract = interaction !== "readonly";

  const handleIntent = (type, payload = {}, meta = {}) => {
    emitIntent({ type, from: "PostsBlock", payload, meta });
  };

  useEffect(() => {
    if (!verseId) {
      setLoading(false);
      setPosts([]);
      return;
    }

    let cancelled = false;

    const fetchPosts = async () => {
      try {
        setLoading(true);
        const res = await axios.get(`/verses/posts`, { params: { verseId } });
        if (!cancelled) setPosts(res.data.posts || []);
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to load posts", err);
          setPosts([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchPosts();
    return () => { cancelled = true; };
  }, [verseId]);

  const empty = !loading && posts.length === 0;

  return (
    <Contain width={maxWidth} bgColor="transparent" pad="0">
      <div className={`v-posts v-posts--${variant} v-posts--${interaction}`}>
        {loading && (
          <div className="v-posts-empty">
            <LoadingState />
            <p className="v-posts-emptySub">Fetching fresh drops.</p>
          </div>
        )}

        {empty && (
          <div className="v-posts-empty">
            <p className="v-posts-emptyTitle">No posts yet.</p>
            <p className="v-posts-emptySub">Be the first to post in this verse✨.</p>
          </div>
        )}

        {!loading && posts.map((post) => (
          <PostItem
            key={post.id}
            data={post}
            variant={variant}
            canInteract={canInteract}
            onOpenProfile={(userId) => handleIntent("OPEN_PROFILE", { userId })}
            onOpenComments={(postId) => handleIntent("OPEN_COMMENTS", { postId })}
            onShare={(postData) => handleIntent("SHARE_POST", { postId: postData?.id, post: postData })}
          />
        ))}
      </div>
    </Contain>
  );
}

function PostItem({ data, variant, canInteract, onOpenProfile, onOpenComments, onShare }) {
  const [likeCount, setLikeCount] = useState(data.like_count ?? 0);
  const [liked, setLiked] = useState(data.liked_by_me ?? false);
  const [busy, setBusy] = useState(false);
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
  const resolveMediaUrl = (url) => {
    if (!url) return "";
    const u = String(url);
    if (/^https?:\/\//i.test(u) || u.startsWith("data:") || u.startsWith("blob:")) return u;
    if (!API_BASE_URL) return u;
    if (u.startsWith("/")) return `${API_BASE_URL}${u}`;
    return `${API_BASE_URL}/${u}`;
  };

  const username = data.user?.username || "unknown";
  const userId = data.user?.id;

  // Try hard to find media fields (since schema differs per verse)
  const mediaUrl =
    data.media?.image ||
    data.media?.url ||
    data.media_url ||
    data.image ||
    null;

  const caption =
    data.media?.caption ||
    data.caption ||
    data.text ||
    "";

  const createdAt = data.created_at || data.createdAt || null;

  const timeLabel = useMemo(() => {
    if (!createdAt) return "";
    const d = new Date(createdAt);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString(undefined, { month: "short", day: "numeric" });
  }, [createdAt]);

  const toggleLike = async () => {
    if (!canInteract) return;
    if (busy) return;

    // optimistic + correct count math (no stale closure)
    setBusy(true);
    setLiked((prev) => {
      setLikeCount((c) => c + (prev ? -1 : 1));
      return !prev;
    });

    try {
      const res = await withVersePostCounts(data.id, "likeCount", () => axios.post(`/verses/posts/${data.id}/like`));
      const payload = res.data?.payload;
      if (payload) {
        setLiked(!!payload.liked);
        setLikeCount(acknowledgedVerseLikeCount(res.data, data.id, likeCount));
      }
    } catch (e) {
      console.error("Like failed", e);
      // optional: revert if you want; leaving as-is for now
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className={`v-post v-post--${variant}`}>
      <header className="v-post-h">
        <button
          type="button"
          className="v-post-user"
          onClick={() => userId && onOpenProfile?.(userId)}
          disabled={!userId}
          title={userId ? `Open @${username}` : "No user attached"}
        >
          <span className="v-post-avatar" aria-hidden="true" />
          <span className="v-post-handle">@{username}</span>
          {timeLabel && <span className="v-post-time">{timeLabel}</span>}
        </button>

        <div className="v-post-actions">
          <button
            type="button"
            className={`v-post-action ${liked ? "is-liked" : ""}`}
            onClick={toggleLike}
            disabled={!canInteract || busy}
            title="Like"
            aria-label={liked ? "Unlike" : "Like"}
          >
            <HeartI liked={liked} />
            <span className="v-post-actionCount"><VersePostCount item={data} field="likeCount" value={likeCount} /></span>
          </button>

          <button
            type="button"
            className="v-post-action"
            onClick={() => onOpenComments?.(data.id)}
            disabled={!canInteract}
            title="Comments"
            aria-label="Comments"
          >
            <CommentI />
            <span className="v-post-actionCount"><VersePostCount item={data} field="commentCount" value={data.comment_count ?? 0} /></span>
          </button>

          <button
            type="button"
            className="v-post-action"
            onClick={() => onShare?.(data)}
            disabled={!canInteract}
            title="Share"
          >
            <SendI />
          </button>
        </div>
      </header>

      {mediaUrl && (
        <div className="v-post-media">
          <img className="v-post-img" src={resolveMediaUrl(mediaUrl)} alt="" loading="lazy" />
        </div>
      )}

      {(caption || variant !== "compact") && (
        <div className="v-post-b">
          {caption ? (
            <p className="v-post-caption">{caption}</p>
          ) : (
            <p className="v-post-caption v-post-caption--muted">No caption.</p>
          )}
        </div>
      )}
    </article>
  );
}
