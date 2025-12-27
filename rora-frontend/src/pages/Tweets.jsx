import { useState } from "react";
import CardContain from "../MainComponents/CardContain";
import axios from "../axios.jsx"
import { SendI, HeartI, CommentI } from "../assets/svg";

import "../index.css";

export default function Tweets({ data, replies, share , adapt }) {
  const [likeCount, setLikeCount] = useState(data.like_count ?? 0);
  const [liked, setLiked] = useState(data.liked_by_me ?? false);
  const [previouslyLiked, setPreviously] = useState(false);

  const DEFAULT_PFP_URL = import.meta.env.VITE_DEFAULT_PFP_URL || "https://i.pinimg.com/736x/83/bc/8b/83bc8b88cf6bc4b4e04d153a418cde62.jpg";

  function getRelativeTime(timestamp) {
      const now = new Date();
      const then = new Date(timestamp);
      const diffInSeconds = Math.floor((now - then) / 1000);
      const diffInMinutes = Math.floor(diffInSeconds / 60);
      const diffInHours = Math.floor(diffInSeconds / 3600);
      const diffInDays = Math.floor(diffInSeconds / 86400);
      const diffInWeeks = Math.floor(diffInSeconds / 604800);

      if (diffInSeconds < 60) return "Just now";
      if (diffInSeconds < 3600) return `${diffInMinutes}m`;
      if (diffInSeconds < 86400) return `${diffInHours}h`;

      const isYesterday =
          diffInDays === 1 &&
          now.getDate() !== then.getDate(); 

      if (isYesterday) return "Yesterday";
      if (diffInSeconds < 604800) return `${diffInDays}d`;
      return `${diffInWeeks}w`;
  }

   const toggleLike = async () => {
    try {
      // optimistic UI
      setLiked(prev => !prev);
      setLikeCount(c => liked ? c - 1 : c + 1);

      const res = await axios.post(`/shell/posts/${data.id}/like`);

      setLiked(res.data.payload.liked);
      setLikeCount(res.data.payload.like_count);
      setPreviously(res.data.payload.exists);

    } catch (e) {
      // rollback if server fails
      setLiked(prev => !prev);
      setLikeCount(c => liked ? c + 1 : c - 1);
      console.error("Like failed:", e);
    }
};


  return (
    <div className="tweet-card" style={adapt ? {width: "100%"} : {width: "35%"}}>
      <div className="tweetHeader">
        <CardContain dataType="image" shape="circle" dimensions="3rem" border="1px solid rgba(255, 255, 255, 0.9)" upData={data.user?.pfp ? true : false} content={data.user?.pfp || DEFAULT_PFP_URL} />
        <h3 className="tweetDisplayUsername">{`@${data.user?.username}`}</h3>
        <span className="notif-time-posts">{getRelativeTime(data.created_at)}</span>
      </div>

      <p className="tweet-text">{data.text_content}</p>

      <div className="tweet-actions">
        <button onClick={toggleLike} className="feed-btn">
          <HeartI filled={liked} liked={previouslyLiked}/> {likeCount}
        </button>
        <button className="feed-btn" onClick={() => replies(data)}>
          <CommentI /> {data.comment_count}
        </button>
        <button className="feed-btn" onClick={() => share(data)}>
          <SendI /> 
        </button>
      </div>
    </div>
  );
}
