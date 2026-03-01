import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import axios from "../../axios.jsx";
import { buildSavePayload } from "../contracts/contentPacket.js";
import { RENDERER_COMPONENTS, resolveRenderer } from "../contracts/rendererRegistry.js";
import { formatShortDate, getVerseMeta, groupByCalendarDate, mergeVerseMetadata } from "../utils/verseVisuals.js";
import { useMain } from "../useMain.js";

const FEED_LIMIT = 14;
const FRIEND_POST_LIMIT = 10;

function patchPacketSaved(packet, saved) {
  const actions = Array.isArray(packet?.payload?.actions) ? packet.payload.actions : [];
  return {
    ...packet,
    meta: { ...(packet.meta || {}), isSaved: !!saved },
    payload: {
      ...(packet.payload || {}),
      actions: actions.map((action) => (
        action.key === "save"
          ? { ...action, active: !!saved, label: saved ? "Unsave" : "Save" }
          : action
      )),
    },
  };
}

export default function FeedSection() {
  const navigate = useNavigate();
  const { openProfileForUser } = useMain();

  const [metaMap, setMetaMap] = useState(mergeVerseMetadata());
  const [packets, setPackets] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMorePackets, setHasMorePackets] = useState(false);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [feedError, setFeedError] = useState("");

  const [friends, setFriends] = useState([]);
  const [loadingFriends, setLoadingFriends] = useState(true);
  const [friendsError, setFriendsError] = useState("");
  const [expandedFriendId, setExpandedFriendId] = useState(null);
  const [friendPostsState, setFriendPostsState] = useState({});

  const loadMetadata = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/verses/metadata");
      setMetaMap(mergeVerseMetadata(res.data?.metadata || {}));
    } catch {
      setMetaMap(mergeVerseMetadata());
    }
  }, []);

  const loadFeed = useCallback(async ({ append = false } = {}) => {
    const before = append ? nextCursor : null;
    if (append) {
      if (!nextCursor) return;
      setLoadingMore(true);
    } else {
      setLoadingFeed(true);
      setFeedError("");
    }

    try {
      const res = await axios.get("/rora/main/feed/joined-verses", {
        params: { limit: FEED_LIMIT, ...(before ? { before } : {}) },
      });
      const nextPackets = res.data?.packets || [];
      setPackets((prev) => (append ? [...prev, ...nextPackets] : nextPackets));
      setNextCursor(res.data?.nextCursor || null);
      setHasMorePackets(!!res.data?.hasMore);
    } catch (error) {
      const message = error?.response?.data?.error || "Failed to load joined-verse feed.";
      setFeedError(message);
    } finally {
      if (append) setLoadingMore(false);
      else setLoadingFeed(false);
    }
  }, [nextCursor]);

  const loadFriends = useCallback(async () => {
    setLoadingFriends(true);
    setFriendsError("");
    try {
      const res = await axios.get("/rora/main/friends-corner");
      setFriends(res.data?.friends || []);
    } catch (error) {
      const message = error?.response?.data?.error || "Failed to load friends corner.";
      setFriendsError(message);
    } finally {
      setLoadingFriends(false);
    }
  }, []);

  useEffect(() => {
    loadMetadata();
    loadFeed({ append: false });
    loadFriends();
  }, [loadFeed, loadFriends, loadMetadata]);

  const toggleSave = useCallback(async (packet) => {
    try {
      const payload = buildSavePayload(packet);
      const res = await axios.post("/rora/main/saved/toggle", payload);
      const saved = !!res.data?.saved;
      setPackets((prev) => prev.map((p) => (
        p.packetId === packet.packetId ? patchPacketSaved(p, saved) : p
      )));
    } catch {
      toast.error("Could not update save state.");
    }
  }, []);

  const sharePacket = useCallback(async (packet) => {
    const verseKey = packet?.nav?.verseKey || packet?.verse?.verseKey;
    const text = packet?.payload?.text || `${packet?.content?.authorUsername || "User"} shared from ${packet?.verse?.verseName || "Verse"}`;
    const shareUrl = `${window.location.origin}/verse/${verseKey || ""}`;
    try {
      if (navigator.share) {
        await navigator.share({ text, url: shareUrl });
      } else {
        await navigator.clipboard.writeText(`${text}\n${shareUrl}`);
        toast.success("Share link copied.");
      }
    } catch {
      toast.error("Share failed.");
    }
  }, []);

  const enterVerseFromPacket = useCallback((packet) => {
    const verseKey = packet?.nav?.verseKey || packet?.verse?.verseKey;
    if (!verseKey) return;
    navigate(`/verse/${verseKey}`);
  }, [navigate]);

  const loadFriendPosts = useCallback(async (friendId, { append = false } = {}) => {
    const current = friendPostsState[friendId] || {};
    const before = append ? current.before : null;

    setFriendPostsState((prev) => ({
      ...prev,
      [friendId]: {
        ...(prev[friendId] || {}),
        loading: true,
        error: "",
      },
    }));

    try {
      const res = await axios.get(`/rora/main/friends-corner/${friendId}/posts`, {
        params: { limit: FRIEND_POST_LIMIT, ...(before ? { before } : {}) },
      });
      const rows = res.data?.posts || [];
      const hasMore = !!res.data?.hasMore;
      const nextBefore = hasMore ? rows[rows.length - 1]?.createdAt || null : null;

      setFriendPostsState((prev) => ({
        ...prev,
        [friendId]: {
          rows: append ? [...(prev[friendId]?.rows || []), ...rows] : rows,
          hasMore,
          before: nextBefore,
          loading: false,
          error: "",
        },
      }));
    } catch (error) {
      setFriendPostsState((prev) => ({
        ...prev,
        [friendId]: {
          ...(prev[friendId] || {}),
          loading: false,
          error: error?.response?.data?.error || "Failed to load posts.",
        },
      }));
    }
  }, [friendPostsState]);

  const onFriendToggle = useCallback(async (friend) => {
    const id = friend.userId;
    if (expandedFriendId === id) {
      setExpandedFriendId(null);
      return;
    }

    setExpandedFriendId(id);
    if (!friendPostsState[id]) {
      loadFriendPosts(id, { append: false });
    }

    if (friend.unseenCount > 0 && friend.latestActivity?.postId) {
      try {
        await axios.post(`/rora/main/friends-corner/${id}/seen`, {
          lastSeenPostId: friend.latestActivity.postId,
        });
        setFriends((prev) => prev.map((row) => (
          row.userId === id ? { ...row, unseenCount: 0 } : row
        )));
      } catch {
        // no-op: non-blocking mark seen
      }
    }
  }, [expandedFriendId, friendPostsState, loadFriendPosts]);

  const groupedFriendPosts = useMemo(() => {
    if (!expandedFriendId) return {};
    const rows = friendPostsState[expandedFriendId]?.rows || [];
    return groupByCalendarDate(rows, (row) => row.createdAt);
  }, [expandedFriendId, friendPostsState]);

  return (
    <section className="main-section main-feed-section">
      <div className="main-feed-grid">
        <div className="main-feed-stream">
          <div className="main-section-head">
            <h2>Joined-Verse Feed</h2>
            <p>Verse packets rendered through Main registry, preserving origin identity.</p>
          </div>

          {loadingFeed ? (
            <div className="main-empty-state">
              <Loader2 size={16} className="spin" />
              <p>Loading joined verses...</p>
            </div>
          ) : feedError ? (
            <div className="main-empty-state is-error">
              <p>{feedError}</p>
              <button type="button" onClick={() => loadFeed({ append: false })}>Retry</button>
            </div>
          ) : packets.length === 0 ? (
            <div className="main-empty-state">
              <p>No verse packets yet.</p>
            </div>
          ) : (
            <>
              <div className="main-packet-list">
                {packets.map((packet) => {
                  const verseKey = packet?.verse?.verseKey;
                  const meta = getVerseMeta(verseKey, metaMap);
                  const rendererId = resolveRenderer(verseKey, packet?.packetType, packet?.renderVariant);
                  const Renderer = RENDERER_COMPONENTS[rendererId] || RENDERER_COMPONENTS.GenericPacketCard;
                  return (
                    <Renderer
                      key={packet.packetId}
                      packet={packet}
                      meta={meta}
                      onSave={toggleSave}
                      onShare={sharePacket}
                      onEnterVerse={enterVerseFromPacket}
                      onOpenAuthorProfile={(userId) => openProfileForUser(userId)}
                    />
                  );
                })}
              </div>
              {hasMorePackets ? (
                <button
                  type="button"
                  className="main-load-more"
                  onClick={() => loadFeed({ append: true })}
                  disabled={loadingMore}
                >
                  {loadingMore ? (
                    <>
                      <Loader2 size={14} className="spin" />
                      Loading...
                    </>
                  ) : (
                    <>
                      <ArrowDown size={14} />
                      Load more
                    </>
                  )}
                </button>
              ) : null}
            </>
          )}
        </div>

        <aside className="main-friends-corner">
          <div className="main-section-head">
            <h3>Friends Corner</h3>
            <p>Main-native friend activity only.</p>
          </div>

          {loadingFriends ? (
            <div className="main-empty-state">
              <Loader2 size={14} className="spin" />
              <p>Loading friends...</p>
            </div>
          ) : friendsError ? (
            <div className="main-empty-state is-error">
              <p>{friendsError}</p>
              <button type="button" onClick={loadFriends}>Retry</button>
            </div>
          ) : friends.length === 0 ? (
            <div className="main-empty-state">
              <p>No friends found.</p>
            </div>
          ) : (
            <div className="main-friends-list">
              {friends.map((friend) => {
                const isExpanded = expandedFriendId === friend.userId;
                const state = friendPostsState[friend.userId] || {};
                return (
                  <div key={friend.userId} className={`main-friend-row${isExpanded ? " is-expanded" : ""}`}>
                    <div className="main-friend-row-head">
                      <button type="button" className="main-friend-avatar-btn" onClick={() => openProfileForUser(friend.userId)}>
                        <img src={friend.profilePicture || ""} alt={friend.username} className="main-friend-avatar" />
                        <span className={`main-presence-dot status-${friend.presenceStatus || "offline"}`} />
                      </button>
                      <div className="main-friend-row-copy">
                        <p>@{friend.username}</p>
                        <span>{friend.unseenCount > 0 ? `${friend.unseenCount} new` : "No new activity"}</span>
                      </div>
                      <button type="button" className="main-friend-expand-btn" onClick={() => onFriendToggle(friend)}>
                        {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      </button>
                    </div>

                    {isExpanded ? (
                      <div className="main-friend-expanded">
                        {!friend.hasPosted ? (
                          <p className="main-muted-copy">({friend.username}) hasn’t posted anything on their profile</p>
                        ) : (
                          <>
                            {friend.unseenCount > 0 && friend.latestActivity ? (
                              <article className="main-friend-post is-unseen">
                                <p className="main-friend-post-date">Newest unseen</p>
                                <p>{friend.latestActivity.text || "Shared a post"}</p>
                                <span>{formatShortDate(friend.latestActivity.createdAt)}</span>
                              </article>
                            ) : null}

                            {state.loading && !state.rows?.length ? (
                              <p className="main-muted-copy">Loading posts...</p>
                            ) : state.error ? (
                              <p className="main-muted-copy">{state.error}</p>
                            ) : (
                              Object.entries(groupedFriendPosts).map(([dateKey, rows]) => (
                                <div key={dateKey} className="main-friend-date-group">
                                  <p className="main-friend-date">{dateKey}</p>
                                  {(rows || []).map((post) => (
                                    <article key={`${friend.userId}-${post.postId}`} className="main-friend-post">
                                      <p>{post.text || "Shared media content"}</p>
                                      <span>
                                        {post.likeCount || 0} likes · {post.commentCount || 0} comments · {formatShortDate(post.createdAt)}
                                      </span>
                                    </article>
                                  ))}
                                </div>
                              ))
                            )}

                            {state.hasMore ? (
                              <button
                                type="button"
                                className="main-inline-btn"
                                onClick={() => loadFriendPosts(friend.userId, { append: true })}
                                disabled={state.loading}
                              >
                                {state.loading ? "Loading..." : "Load older"}
                              </button>
                            ) : null}
                          </>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
