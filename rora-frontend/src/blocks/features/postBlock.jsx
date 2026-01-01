import { useEffect, useState } from "react";
import axios from "../../axios.jsx";
import Contain from "../../MainComponents/Contain.jsx";
import { SendI, HeartI, CommentI } from "../../assets/svg";
import { useVerse } from "../../verseContext.js";

export default function PostsBlock({
  verseId,
  variant = "default",
  interaction = "full",
  maxWidth = "100%",
}) {
  const { emitIntent } = useVerse();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(false);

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
        const res = await axios.get(`/verses/posts?verseId=${verseId}`);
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
    return () => {
      cancelled = true;
    };
  }, [verseId]);

  return (
    <Contain width={maxWidth} bgColor="transparent" pad="0">
      {loading && (
        <div className="posts-empty">
          <p>Loading posts…</p>
        </div>
      )}

      {!loading && posts.length === 0 && (
        <div className="posts-empty">
          <p>No posts yet.</p>
          <span>Be the first to post in this verse.</span>
        </div>
      )}

      {!loading &&
        posts.map(post => (
          <PostItem
            key={post.id}
            data={post}
            variant={variant}
            interaction={interaction}
            onOpenProfile={(userId) => handleIntent("OPEN_PROFILE", { userId })}
            onOpenComments={(postId) => handleIntent("OPEN_COMMENTS", { postId })}
            onShare={(postId) => handleIntent("SHARE_POST", { postId })}
          />
        ))}
    </Contain>
  );
}

function PostItem({ data, variant, interaction, onOpenProfile, onOpenComments, onShare }) {
  const [likeCount, setLikeCount] = useState(data.like_count ?? 0);
  const [liked, setLiked] = useState(data.liked_by_me ?? false);

  const toggleLike = async () => {
    if (interaction === "readonly") return;

    try {
      // optimistic
      setLiked(prev => !prev);
      setLikeCount(c => (liked ? c - 1 : c + 1));

      const res = await axios.post(`/verses/posts/${data.id}/like`);
      setLiked(res.data.payload.liked);
      setLikeCount(res.data.payload.like_count);
    } catch (e) {
      console.error("Like failed", e);
    }
  };

  return (
    <div className={`post ${variant}`}>
      <div className="postHeader">
        <button type="button" onClick={() => onOpenProfile?.(data.user?.id)}>
          <h4>@{data.user?.username}</h4>
        </button>

        {interaction === "full" && (
          <div className="postActions">
            <button type="button" onClick={toggleLike}>
              <HeartI /> {likeCount}
            </button>
            <button type="button" onClick={() => onOpenComments?.(data.id)}>
              <CommentI /> {data.comment_count}
            </button>
            <button type="button" onClick={() => onShare?.(data.id)}>
              <SendI />
            </button>
          </div>
        )}
      </div>

      <p>{data.media?.caption}</p>
    </div>
  );
}
