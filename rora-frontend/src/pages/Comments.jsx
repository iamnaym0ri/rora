import { useEffect, useState } from "react";
import Posts from "./Posts.jsx";
import axios from "../axios.jsx";
import "../index.css"
import CardContain from "../MainComponents/CardContain.jsx";
import LoadingState from "../components/LoadingState.jsx";

export default function Comment({ post, enter, leave }) {
  const [comments, setComments] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const DEFAULT_PFP_URL = import.meta.env.VITE_DEFAULT_PFP_URL || "https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg";

  useEffect(() => {
    let alive = true;

    async function load() {
      try {
        setLoading(true);
        const res = await axios.get(`/rora/main/posts/${post.id}/interactions`);
        if (!alive) return;
        setComments(res.data.payload || []);
      } catch (e) {
        console.error("Load comments failed:", e);
      } finally {
        if (alive) setLoading(false);
      }
    }

    load();
    return () => { alive = false; };
  }, [post.id]);

  const submit = async () => {
    if (!text.trim()) return;
    try {
      setSending(true);

      const res = await axios.post(`/rora/main/posts/${post.id}/interaction`, { text });
      const created = res.data.payload;

      // optimistic append
      setComments((prev) => [created, ...prev]);
      setText("");
    } catch (e) {
      console.error("Comment create failed:", e);
    } finally {
      setSending(false); 
    }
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

  return (
    <div className="overlay" onMouseEnter={enter} onMouseLeave={leave}>
        <div className="modal" onClick={(e) => e.stopPropagation()}> 

            <h2 className="interTitle">Comments</h2>
            
            <div className="modalTop">
                <Posts data={post} adapt={true}  />
            </div>

            {/* Bottom: comments */}
            <div className="modalBottom">
                <div className="commentComposer">
                    <textarea
                        className="commentInput"
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder="Write a comment…"
                        maxLength={500}
                    />
                    <button className="commentSend" onClick={submit} disabled={sending}>
                        {sending ? "Posting…" : "Post"}
                    </button>
                </div>

                <div className="commentList">
                    {loading ? (
                        <LoadingState />
                    ) : comments.length === 0 ? (
                        <p className="muted">No comments yet.</p>
                    ) : (
                        comments.map((c) => (
                            <div key={c.id} className="commentItem">
                                <CardContain dataType="image" shape="circle" dimensions="36px" border="1px solid rgba(255, 255, 255, .20)" upData={c.user?.pfp ? true : false} content={c.user?.pfp || DEFAULT_PFP_URL} />
                                <div className="commentBody">
                                    <div className="commentMeta">
                                        <span className="commentUser">@{c.user?.username}</span>
                                        <span className="commentTime">{getRelativeTime(c.created_at) || ""}</span>
                                    </div>

                                    <div className="commentText">{c.text}</div>

                                    <div className="commentActions">
                                        <button className="miniBtn">Like</button>
                                        <button className="miniBtn">Reply</button>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    </div>
  );
}
