import { useEffect, useState } from "react";
import axios from "../../axios.jsx";
import Contain from "../../MainComponents/Contain.jsx";
import { SendI, HeartI, CommentI } from "../../assets/svg";

export default function PostsBlock({
  verseId,
  variant = "default",        // "default" | "compact"
  interaction = "full",       // "full" | "readonly"
  maxWidth = "100%"
}) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  const verseType = verseId;

  useEffect(() => {
    if (!verseId) return;

    const fetchPosts = async () => {
      try {
        setLoading(true);
        const res = await axios.get(`/verses/posts?verseId=${verseId}&verseType=${verseType}`);
        setPosts(res.data.posts || []);
      } catch (err) {
        console.error("Failed to load posts", err);
        setPosts([]);
      } finally {
        setLoading(false);
      }
    };

    fetchPosts();
  }, [verseId, verseType]);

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

      {!loading && posts.map(post => (
        <PostItem
          key={post.id}
          data={post}
          variant={variant}
          interaction={interaction}
        />
      ))}
    </Contain>
  );
}

function PostItem({ data, variant, interaction }) {
  const [likeCount, setLikeCount] = useState(data.like_count ?? 0);
  const [liked, setLiked] = useState(data.liked_by_me ?? false);

  const toggleLike = async () => {
    if (interaction === "readonly") return;

    try {
      setLiked(!liked);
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
        <h4>@{data.user?.username}</h4>
        {interaction === "full" && (
          <div className="postActions">
            <button onClick={toggleLike}><HeartI /> {likeCount}</button>
            <button><CommentI /> {data.comment_count}</button>
            <button><SendI /></button>
          </div>
        )}
      </div>

      <p>{data.media?.caption}</p>
    </div>
  );
}
