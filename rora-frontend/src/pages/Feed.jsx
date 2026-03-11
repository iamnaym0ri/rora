import Contain from "../MainComponents/Contain";
import "../index.css";
import { useState, useEffect } from "react";
import Tweets from "./Tweets";
import Posts from "./Posts";
import axios from "../axios.jsx"
import LoadingState from "../components/LoadingState.jsx";

export default function Feed({reRender, clear, interactions, share}){
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedMeta, setFeedMeta] = useState({ rankingMode: "friends_first", friendPostCount: 0, totalPosts: 0 });

  useEffect(() => {
    const fetchPosts = async () => {
        try {
            const res = await axios.get("/rora/main/posts");
            const allPosts = res.data.payload || [];
            setFeedMeta(res.data.meta || { rankingMode: "friends_first", friendPostCount: 0, totalPosts: allPosts.length });

            const tweets = allPosts.filter(p => p.post_type === "tweet");
            const normalPosts = allPosts.filter(p => p.post_type === "post");

            console.log(tweets);
            console.log(normalPosts);

            // alternative merge
            const merged = [];
            const maxLength = Math.max(tweets.length, normalPosts.length);
            for (let i = 0; i < maxLength; i++) {
                if (normalPosts[i]) merged.push(normalPosts[i]);
                if (tweets[i]) merged.push(tweets[i]);
            }

            setPosts(merged);
            clear();
        } catch (err) {
            console.error("Failed to load posts:", err);
        } finally {
            setLoading(false);
        }
        };

        fetchPosts();
    }, [reRender, clear]);
    return(
        <>
            <Contain classN="alignment personalPage" width="100%" height="100%"  >
                <Contain classN="pContent" width="100%" height="100%">
                    {!loading && posts.length > 0 && (
                        <div className="main-feed-meta">
                            {feedMeta.rankingMode === "friends_first"
                                ? `Friends-first ranking active (${feedMeta.friendPostCount}/${feedMeta.totalPosts} posts from friends).`
                                : "Recent ranking active."}
                        </div>
                    )}
                    {
                     loading ? ( <LoadingState />) 
                        : 
                        posts.length === 0 ? (<h2>No posts yet!</h2>) 
                        : 
                        (
                            <div className="feedContainer">
                                {posts.map(post =>
                                post.post_type === "tweet" ? (
                                    <Tweets key={post.id} data={post} replies={(data) => interactions(data)} share={(data) => share(data)} />
                                ) : (
                                    <Posts key={post.id} data={post} comment={(data) => interactions(data)} share={(data) => share(data)} />
                                )
                                )}
                            </div>
                        )
                    }
                </Contain>
            </Contain>
            
        </>
    );
}
