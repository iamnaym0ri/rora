import { useEffect, useState } from "react";
import axios from "../../axios";
import Contain from "../../MainComponents/Contain";
import CardContain from "../../MainComponents/CardContain";
import { SendI, HeartI, CommentI } from "../../assets/svg";

export default function PostsBlock({
  verseId,
  variant = "default",        // "default" | "compact"
  interaction = "full",       // "full" | "readonly"
  maxWidth = "100%"
}) {
  const [posts, setPosts] = useState([]);

  useEffect(() => {
    if (!verseId) return;

    const fetchPosts = async () => {
      try {
        const res = await axios.get(`/posts?verseId=${verseId}`);
        setPosts(res.data.posts || []);
      } catch (err) {
        console.error("Failed to load posts", err);
      }
    };

    fetchPosts();
  }, [verseId]);

  return (
    <Contain width={maxWidth} bgColor="transparent" pad="0">
      {posts.map(post => (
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
