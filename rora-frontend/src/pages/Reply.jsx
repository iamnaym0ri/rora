import { useEffect, useState } from "react";
import CardContain from "../MainComponents/CardContain.jsx";
import Tweets from "./Tweets.jsx";
import axios from "../axios.jsx";
import "../index.css"
import { Car } from "lucide-react";

export default function Reply({ tweet, enter, leave }) {
  const [replies, setReplies] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false)

  const DEFAULT_PFP_URL = import.meta.env.VITE_DEFAULT_PFP_URL || "https://i.pinimg.com/736x/83/bc/8b/83bc8b88cf6bc4b4e04d153a418cde62.jpg";

  useEffect(() => {
    let alive = true;

    async function load() {
        try {
            setLoading(true);
            const res = await axios.get(`/shell/posts/${tweet.id}/interactions`);
            if (!alive) return;
            setReplies(res.data.payload || []);
        } catch (e) {
            console.error("Load Replies failed:", e);
        } finally {
            if (alive) setLoading(false);
        }
    }

    load();
    return () => { alive = false; };

    }, [tweet.id]);

  useEffect(() => {
    console.log("This is what the tweet object is: ", tweet);
  }, [tweet])

  const submit = async () => {
    if (!text.trim()) return;
    try {
      setSending(true);

      const res = await axios.post(`/shell/posts/${tweet.id}/interaction`, { text });
      const created = res.data.payload;

      // optimistic append
      setReplies((prev) => [created, ...prev]);
      setText("");
    } catch (e) {
      console.error("Reply create failed:", e);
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
    <div className="overlay"  onMouseEnter={enter()} onMouseLeave={leave()}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>

        <h2 className="interTitle">Replies</h2>

        <div className="modalTop">
          <Tweets data={tweet} adapt={true}  />
        </div>

        {/* Replies */}
        <div className="modalBottom">
          <div className="commentComposer">
            <textarea
              className="commentInput"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Post your reply"
            />
            <button className="commentSend" onClick={submit}>{sending ? "Replying..." : "Reply"}</button>
          </div>

          <div className="replyList">
            {loading ? (
              <p className="muted">Loading replies…</p>
            ) : replies.length === 0 ? (
              <p className="muted">No replies yet.</p>
            ) : (
              replies.map((reply) => (
                <div key={reply.id} className="replyItem">

                  <CardContain dataType="image" shape="circle" dimensions="36px" border="1px solid rgba(255, 255, 255, 0.20)" upData={reply.user?.pfp ? true : false} content={reply.user?.pfp || DEFAULT_PFP_URL} />

                  <div className="commentBody">
                    <div className="commentMeta">
                      <span className="commentUser">
                        @{reply.user?.username}
                      </span>
                      <span className="commentTime">
                        {getRelativeTime(reply.created_at)}
                      </span>
                    </div>

                    <div className="commentText">{reply.text}</div>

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
