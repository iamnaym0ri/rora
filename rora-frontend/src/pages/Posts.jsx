import { useState } from "react";
import "../index.css";
import Contain from "../MainComponents/Contain";
import CardContain from "../MainComponents/CardContain";
import axios from "../axios.jsx"
import { SendI, HeartI, CommentI, LeftI, RightI } from "../assets/svg";

export default function Posts({ data, comment, share, adapt}) {
  const [likeCount, setLikeCount] = useState(data.like_count ?? 0);
  const [liked, setLiked] = useState(data.liked_by_me ?? false);
  const [current, setCurrent] = useState(0);

  const media = data.media?.visualMedia || [];
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
  const DEFAULT_PFP_URL = import.meta.env.VITE_DEFAULT_PFP_URL || "https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg";
  const resolveMediaUrl = (url) => {
    if (!url) return "";
    const u = String(url);
    if (/^https?:\/\//i.test(u) || u.startsWith("data:") || u.startsWith("blob:")) return u;
    if (!API_BASE_URL) return u;
    if (u.startsWith("/")) return `${API_BASE_URL}${u}`;
    return `${API_BASE_URL}/${u}`;
  };

  const handleNext = () => {
    setCurrent((prev) => (prev + 1) % media.length);
  };

  const handlePrev = () => {
    setCurrent((prev) => (prev - 1 + media.length) % media.length);
  };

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
    console.log("toggle activated");
    // optimistic UI
    setLiked(prev => !prev);
    setLikeCount(c => liked ? c - 1 : c + 1);

    const res = await axios.post(`/rora/main/posts/${data.id}/like`);

    setLiked(res.data.payload.liked);
    setLikeCount(res.data.payload.like_count);

  } catch (e) {
    // rollback if server fails
    setLiked(prev => !prev);
    setLikeCount(c => liked ? c + 1 : c - 1);
    console.error("Like failed:", e);
  }
};


  return (
    <Contain classN="mainPost" bgColor="transparent" pad="10px" width={adapt ? "65%" : "35%"} > 
      <div className="postContainer">
        <div className="postHeader">
          <h3 className="postDisplayUsername">{`@${data.user?.username}`}</h3>
          <div className="post-actions">
            <button onClick={toggleLike} className="feed-btn">
              <HeartI filled={liked} /> {likeCount}
            </button>
            {!adapt && (
              <button className="feed-btn" onClick={() => comment(data)}>
                <CommentI /> {data.comment_count}
              </button>
            )}
            <button className="feed-btn" onClick={() => share(data)}>
              <SendI />
            </button>
          </div>
        </div>
        
        {media.length > 0 && (
          <div className="carouselContainer">
            <div
              className="carouselInner"
              style={{ transform: `translateX(-${current * 100}%)` }}
            >
              {media.map((url, i) => (
                <div key={i} className="carouselItem">
                  {url.match(/\.(mp4|webm|ogg)$/) ? (
                    <video
                      src={resolveMediaUrl(url)}
                      controls
                      className="carouselMedia"
                    />
                  ) : (
                    <img
                      src={resolveMediaUrl(url)}
                      alt={`post-${i}`}
                      className="carouselMedia"
                    />
                  )}
                </div>
              ))}
            </div>

            {media.length > 1 && (
              <>
                <button className="carouselControl left" onClick={handlePrev}>
                  <LeftI />
                </button>
                <button className="carouselControl right" onClick={handleNext}>
                  <RightI />
                </button>
              </>
            )}

            {/* Dots / Indicators */}
            {media.length > 1 && (
              <div className="carouselIndicators">
                {media.map((_, i) => (
                  <span
                    key={i}
                    className={`dot ${i === current ? "active" : ""}`}
                    onClick={() => setCurrent(i)}
                  ></span>
                ))}
              </div>
            )}

            {/* Counter (e.g., 2 / 5) */}
            {media.length > 1 && (
              <div className="carouselCounter">
                {current + 1} / {media.length}
              </div>
            )}
          </div>
        )}
        
        {/*caption */}
        <div className="postCaption">
          <CardContain dataType="image" shape="circle" dimensions="3rem" border="1px solid rgba(255, 255, 255, 0.9)" upData={data.user?.pfp ? true : false} content={data.user?.pfp || DEFAULT_PFP_URL} /> 
          <p className="post-caption">{`${data.media?.caption || ""} `}<span className="notif-time-posts">{getRelativeTime(data.created_at)}</span></p> 
        </div>
        
        {/* Hashtags */}
        {Array.isArray(data.hashtags) && data.hashtags.length > 0 && (
          <div className="postHashtags">
            {data.hashtags.map((tag, i) => (
              <span key={i} className="hashtag">
                {tag}
              </span>
            ))}
          </div>
        )}       

      </div>
    </Contain>
  );
}
