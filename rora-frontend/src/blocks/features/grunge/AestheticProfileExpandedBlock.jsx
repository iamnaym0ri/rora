import { useMemo, useState, useEffect, useCallback, useRef } from "react";
import { useVerse } from "../../../verseContext.js";
import { XI, HeartI, CommentI, EyeI, StarI, EyeOffI } from "../../../assets/svg.jsx";
import axios from "../../../axios.jsx";
import "../../../verse.css";

function safeUrl(apiBase, u) {
  if (!u) return null;
  if (/^(https?:)?\/\//i.test(u)) return u;
  if (u.startsWith("data:") || u.startsWith("blob:")) return u;
  const path = u.startsWith("/") ? u : `/${u}`;
  return `${apiBase}${path}`;
}

function formatCount(n) {
  const v = Number(n || 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1).replace(".0", "")}K`;
  return String(v);
}

function firstMediaUrl(item) {
  if (!item) return null;

  if (item.mediaUrl) return item.mediaUrl;
  if (item.media) {
    if (typeof item.media === "string") return item.media;
    if (Array.isArray(item.media) && item.media[0]?.url) return item.media[0].url;
    if (item.media?.url) return item.media.url;
    if (Array.isArray(item.media?.items) && item.media.items[0]?.url) return item.media.items[0].url;
  }
  if (item.thumb) return item.thumb;
  if (item.image) return item.image;
  return null;
}

function itemCaption(item) {
  return item?.caption || item?.text || item?.text_content || "";
}

function getItemCounts(item) {
  return {
    likes: Number(item?.likeCount ?? item?.like_count ?? 0),
    comments: Number(item?.commentCount ?? item?.comment_count ?? 0),
    views: Number(item?.viewCount ?? item?.view_count ?? 0),
    saves: Number(item?.saveCount ?? item?.save_count ?? 0),
  };
}

function getLikedByMe(item) {
  return !!(item?.likedByMe ?? item?.liked_by_me ?? item?.liked ?? false);
}

function getBoardItemPostId(x) {
  return x?.postId || x?.post_id || x?.id || null;
}

export default function AestheticProfileExpandedBlock({
  subAccId,
  focus, // { kind, id } | null
  tab = "posts",
  identity: identityProp,
  boards: boardsProp,
  posts: postsProp,
  tweets: tweetsProp,
  tagged: taggedProp,
}) {
  const { emitIntent, userSubAccount, routeState } = useVerse();
  const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

  const identity = useMemo(() => {
    if (identityProp) return identityProp;

    const pd =
      userSubAccount?.profiledata ||
      userSubAccount?.profileData ||
      userSubAccount?.profile ||
      {};

    const acc = userSubAccount?.acc_settings || {};

    return {
      subAccId: subAccId || userSubAccount?.id || null,
      username: pd?.username ?? "user",
      displayName: pd?.name ?? "Unnamed",
      bio: pd?.bio ?? "",
      bannerUrl: safeUrl(API_BASE, pd?.banner),
      pfpUrl: safeUrl(API_BASE, pd?.pfp),
      followersCount:
        (typeof acc.followers_count === "number" ? acc.followers_count : null) ??
        (Array.isArray(acc.followers) ? acc.followers.length : 0),
      followingCount:
        (typeof acc.following_count === "number" ? acc.following_count : null) ??
        (Array.isArray(acc.following) ? acc.following.length : 0),
    };
  }, [API_BASE, identityProp, subAccId, userSubAccount]);
  const profileSubAccId = subAccId || identity?.subAccId || userSubAccount?.id || null;

  const [fetchedBoards, setFetchedBoards] = useState(null);
  const [boards, setBoards] = useState(() => (Array.isArray(boardsProp) ? boardsProp : []));
  useEffect(() => {
    if (Array.isArray(fetchedBoards)) {
      setBoards(fetchedBoards);
      return;
    }
    setBoards(Array.isArray(boardsProp) ? boardsProp : []);
  }, [boardsProp, fetchedBoards]);

  const [fetchedPosts, setFetchedPosts] = useState(null);
  const posts = useMemo(() => {
    if (Array.isArray(fetchedPosts)) return fetchedPosts;
    return Array.isArray(postsProp) ? postsProp : [];
  }, [fetchedPosts, postsProp]);
  const tweets = useMemo(() => (Array.isArray(tweetsProp) ? tweetsProp : []), [tweetsProp]);
  const tagged = useMemo(() => (Array.isArray(taggedProp) ? taggedProp : []), [taggedProp]);

  // Full-item board cache: boardId → board object with all items loaded
  const [fullBoardCache, setFullBoardCache] = useState({});
  const fetchingBoardRef = useRef(new Set());

  // Remove-from-board mode
  const [removeModeForBoard, setRemoveModeForBoard] = useState(null); // boardId | null
  const [removingIds, setRemovingIds] = useState(new Set());
  const [boardRemoveMode, setBoardRemoveMode] = useState(false);
  const [deletingBoardIds, setDeletingBoardIds] = useState(() => new Set());

  const enterRemoveMode = useCallback((boardId) => setRemoveModeForBoard(String(boardId)), []);
  const exitRemoveMode = useCallback(() => setRemoveModeForBoard(null), []);

  const removeItemFromBoard = useCallback(async (boardId, postId) => {
    const key = String(postId);
    setRemovingIds((prev) => new Set([...prev, key]));
    try {
      await axios.delete(`/verses/boards/${boardId}/items/${postId}`, {
        params: { verseType: "aesthetics" },
      });
      setFullBoardCache((prev) => {
        const board = prev[String(boardId)];
        if (!board) return prev;
        return {
          ...prev,
          [String(boardId)]: {
            ...board,
            items: (board.items || []).filter((x) => String(x.id) !== key),
            itemCount: Math.max(0, (board.itemCount || 0) - 1),
          },
        };
      });
      setBoards((prev) =>
        prev.map((b) => {
          if (String(b?.id) !== String(boardId)) return b;
          const nextItems = Array.isArray(b?.items)
            ? b.items.filter((x) => String(x?.id) !== key)
            : b?.items;
          return {
            ...b,
            items: nextItems,
            itemCount: Math.max(0, Number(b?.itemCount || 0) - 1),
          };
        })
      );
      setFetchedPosts((prev) =>
        Array.isArray(prev)
          ? prev.map((p) => {
              if (String(p?.id) !== key) return p;
              const cur = Number(p?.saveCount ?? p?.save_count ?? 0);
              const next = Math.max(0, cur - 1);
              return { ...p, saveCount: next, save_count: next };
            })
          : prev
      );
      emitIntent({
        type: "BOARD_CONTENT_UPDATED",
        from: "AestheticProfileExpandedBlock",
        payload: { boardId, postId, verseType: "aesthetics", action: "remove-item" },
      });
    } catch (err) {
      console.error("[AestheticProfileExpandedBlock] removeItemFromBoard failed", err);
    } finally {
      setRemovingIds((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }, [emitIntent]);

  const deleteBoardFromCarousel = useCallback(async (boardId) => {
    if (!boardId) return;

    const key = String(boardId);
    setDeletingBoardIds((prev) => new Set([...prev, key]));

    try {
      await axios.delete(`/verses/boards/${boardId}`, {
        params: { verseType: "aesthetics" },
      });

      setBoards((prev) => {
        const nextBoards = prev.filter((b) => String(b?.id) !== key);

        setRightPane((prevPane) => {
          const deletingOpenBoard =
            prevPane?.type === "board" && String(prevPane?.boardId) === key;
          const deletingOriginBoard =
            prevPane?.type === "post" && String(prevPane?.fromBoardId ?? "") === key;

          if (!deletingOpenBoard && !deletingOriginBoard) return prevPane;

          const firstMediaPost = posts.find((p) => !!firstMediaUrl(p));
          if (firstMediaPost?.id != null) {
            return { type: "post", postId: firstMediaPost.id, source: "profile" };
          }

          const firstAnyPost = posts[0] || tweets[0] || tagged[0] || null;
          if (firstAnyPost?.id != null) {
            return { type: "post", postId: firstAnyPost.id, source: "profile" };
          }

          if (nextBoards[0]?.id != null) {
            return { type: "board", boardId: nextBoards[0].id };
          }

          return { type: "empty" };
        });

        return nextBoards;
      });

      setFullBoardCache((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });

      emitIntent({
        type: "BOARD_CONTENT_UPDATED",
        from: "AestheticProfileExpandedBlock",
        payload: { boardId, verseType: "aesthetics", action: "delete" },
      });
    } catch (err) {
      console.error("[AestheticProfileExpandedBlock] deleteBoardFromCarousel failed", err);
    } finally {
      setDeletingBoardIds((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }, [emitIntent, posts, tagged, tweets]);

  const fetchBoards = useCallback(async () => {
    const targetSubAccId = profileSubAccId;
    if (!targetSubAccId || targetSubAccId === "me") return;

    try {
      const res = await axios.get("/verses/boards", {
        params: { verseType: "aesthetics", subAccId: targetSubAccId, previewPerBoard: 1, limit: 80 },
      });
      setFetchedBoards(Array.isArray(res.data?.boards) ? res.data.boards : []);
    } catch (err) {
      console.error("[AestheticProfileExpandedBlock] fetchBoards failed", err);
      setFetchedBoards(null);
    }
  }, [profileSubAccId]);

  const fetchPosts = useCallback(async () => {
    const targetSubAccId = profileSubAccId;
    if (!targetSubAccId || targetSubAccId === "me") return;

    try {
      const res = await axios.get(`/verses/users/subacc/${targetSubAccId}/posts`, {
        params: { verseType: "aesthetics", limit: 60 },
      });
      setFetchedPosts(Array.isArray(res.data?.posts) ? res.data.posts : []);
    } catch (err) {
      console.error("[AestheticProfileExpandedBlock] fetchPosts failed", err);
      setFetchedPosts(null);
    }
  }, [profileSubAccId]);

  useEffect(() => {
    fetchBoards();
  }, [fetchBoards, routeState?.profileBoardsNonce, routeState?.boardMutationNonce]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts, routeState?.boardMutationNonce]);

  const fetchFullBoard = useCallback(async (boardId) => {
    if (!boardId || fetchingBoardRef.current.has(boardId)) return;
    fetchingBoardRef.current.add(boardId);
    try {
      const res = await axios.get(`/verses/boards/${boardId}`, {
        params: { verseType: "aesthetics" },
      });
      const board = res.data?.board;
      if (board) {
        setFullBoardCache((prev) => ({ ...prev, [boardId]: board }));
      }
    } catch (err) {
      console.error("[AestheticProfileExpandedBlock] fetchFullBoard failed", {
        message: err?.message,
        status: err?.response?.status,
        data: err?.response?.data,
      });
    } finally {
      fetchingBoardRef.current.delete(boardId);
    }
  }, []);

  const mediaOnly = useMemo(
    () => posts.filter((p) => !!firstMediaUrl(p)),
    [posts]
  );

  const allItemsById = useMemo(() => {
    const m = new Map();
    [...posts, ...tweets, ...tagged].forEach((x) => {
      if (x?.id != null) m.set(String(x.id), x);
    });
    return m;
  }, [posts, tweets, tagged]);

  const [leftTab, setLeftTab] = useState(tab || "posts");
  useEffect(() => setLeftTab(tab || "posts"), [tab]);

  const leftList = useMemo(() => {
    if (leftTab === "posts") return posts;
    if (leftTab === "tweets") return tweets;
    if (leftTab === "media") return mediaOnly;
    if (leftTab === "tagged") return tagged;
    return posts;
  }, [leftTab, posts, tweets, mediaOnly, tagged]);

  const findBoardById = useCallback(
    (id) => {
      if (!id) return null;
      const key = String(id);
      // Prefer fully-loaded board from cache
      if (fullBoardCache[key]) return fullBoardCache[key];
      return boards.find((b) => String(b?.id) === key) || null;
    },
    [boards, fullBoardCache]
  );

  const findPostById = useCallback(
    (id) => {
      const key = String(id);
      const fromProfile = allItemsById.get(key);
      if (fromProfile) return fromProfile;
      // Also search fully-loaded board cache items (board item data has mediaUrl, caption etc.)
      for (const board of Object.values(fullBoardCache)) {
        const found = (board?.items || []).find((x) => String(x.id) === key);
        if (found) return found;
      }
      return null;
    },
    [allItemsById, fullBoardCache]
  );

  // right pane state:
  // { type:'empty' }
  // { type:'board', boardId }
  // { type:'post', postId, source:'board'|'profile', fromBoardId?:any }
  const buildInitialRightPane = useCallback(() => {
    if (
      focus?.kind === "board" &&
      focus?.id &&
      boards.some((b) => String(b?.id) === String(focus.id))
    ) {
      return { type: "board", boardId: focus.id };
    }

    if (focus?.kind && focus?.id) {
      return { type: "post", postId: focus.id, source: "profile" };
    }

    const firstMediaPost = posts.find((p) => !!firstMediaUrl(p));
    if (firstMediaPost?.id != null) {
      return { type: "post", postId: firstMediaPost.id, source: "profile" };
    }

    const firstAnyPost = posts[0] || tweets[0] || tagged[0] || null;
    if (firstAnyPost?.id != null) {
      return { type: "post", postId: firstAnyPost.id, source: "profile" };
    }

    if (boards[0]?.id != null) {
      return { type: "board", boardId: boards[0].id };
    }

    return { type: "empty" };
  }, [boards, focus, posts, tagged, tweets]);

  const [rightPane, setRightPane] = useState(buildInitialRightPane);
  useEffect(() => {
    const initial = buildInitialRightPane();
    setRightPane(initial);
    // Eagerly fetch full board if the overlay opened focused on a board
    if (initial.type === "board" && initial.boardId) {
      fetchFullBoard(initial.boardId);
    }
  }, [buildInitialRightPane, fetchFullBoard]);

  useEffect(() => {
    if (!boards.length) setBoardRemoveMode(false);
  }, [boards.length]);

  useEffect(() => {
    if (rightPane?.type !== "board" || !rightPane?.boardId) return;
    fetchFullBoard(rightPane.boardId);
  }, [rightPane?.type, rightPane?.boardId, fetchFullBoard, routeState?.boardMutationNonce]);

  const [showCaptionOverlay, setShowCaptionOverlay] = useState(true);

  const openBoardOnRight = (boardId) => {
    if (!boardId) return;
    setRightPane({ type: "board", boardId });
    setRemoveModeForBoard(null);
    setBoardRemoveMode(false);
    // Fetch full items if not already cached
    if (!fullBoardCache[String(boardId)]) {
      fetchFullBoard(boardId);
    }
  };

  const openPostOnRight = (postId, opts = {}) => {
    if (!postId) return;
    setRightPane({
      type: "post",
      postId,
      source: opts.source || "profile",
      fromBoardId: opts.fromBoardId || null,
    });
  };

  const activeBoard = useMemo(() => {
    if (rightPane?.type !== "board") return null;
    return findBoardById(rightPane.boardId);
  }, [findBoardById, rightPane]);

  const activePost = useMemo(() => {
    if (rightPane?.type !== "post") return null;
    return findPostById(rightPane.postId);
  }, [findPostById, rightPane]);

  const rightIsBoardPost = rightPane?.type === "post" && rightPane?.source === "board";
  const canBackToBoard = rightIsBoardPost && rightPane?.fromBoardId;

  const closeOverlay = () =>
    emitIntent({ type: "CLOSE_OVERLAY", from: "AestheticProfileExpandedBlock" });

  const goToPostFocus = () => {
    if (!activePost?.id) return;
    emitIntent({
      type: "PROFILE_EXPANDED_GO_TO_POST",
      from: "AestheticProfileExpandedBlock",
      payload: {
        postId: activePost.id,
        verseType: "aesthetics",
      },
    });
  };

  return (
    <div className="aprofX2">
      <div className="aprofX2__topbar">
        <div className="aprofX2__title">
          {identity?.displayName ? `${identity.displayName}'s Profile` : "Profile"}
        </div>

        <button
          type="button"
          className="aprofX2__iconBtn"
          onClick={closeOverlay}
          aria-label="Close"
          title="Close"
        >
          <span className="v-nav-ic" aria-hidden="true">
            <XI />
          </span>
        </button>
      </div>

      <div className="aprofX2__split">
        {/* LEFT REGION */}
        <aside className="aprofX2__left">
          <div className="aprofX2__leftScroll">
            <ProfileHeaderCard identity={identity} />

            <BoardsCarouselCard
              apiBase={API_BASE}
              boards={boards}
              onOpenBoard={openBoardOnRight}
              removeMode={boardRemoveMode}
              deletingBoardIds={deletingBoardIds}
              onEnableRemoveMode={() => setBoardRemoveMode(true)}
              onDisableRemoveMode={() => setBoardRemoveMode(false)}
              onDeleteBoard={deleteBoardFromCarousel}
            />

            <div className="aprofX2__leftSection">
              <div className="aprofX2__tabs">
                <TabBtn label="Posts" active={leftTab === "posts"} onClick={() => setLeftTab("posts")} />
                <TabBtn label="Media" active={leftTab === "media"} onClick={() => setLeftTab("media")} />
                <TabBtn label="Tagged" active={leftTab === "tagged"} onClick={() => setLeftTab("tagged")} />
              </div>

              <CompactFeedGrid
                apiBase={API_BASE}
                items={leftList}
                username={identity?.username}
                onOpenItem={(item) =>
                  openPostOnRight(item?.id, { source: "profile" })
                }
              />
            </div>
          </div>
        </aside>

        {/* RIGHT REGION */}
        <main className="aprofX2__right">
          <div className="aprofX2__rightScroll">
            {rightPane?.type === "board" ? (
              <BoardFocusPane
                apiBase={API_BASE}
                board={activeBoard}
                removeMode={removeModeForBoard === String(activeBoard?.id)}
                removingIds={removingIds}
                onEnterRemoveMode={() => enterRemoveMode(activeBoard?.id)}
                onExitRemoveMode={exitRemoveMode}
                onRemoveItem={(postId) => removeItemFromBoard(activeBoard?.id, postId)}
                onOpenBoardItem={(boardItem) => {
                  const postId = getBoardItemPostId(boardItem);
                  if (!postId) return;
                  openPostOnRight(postId, { source: "board", fromBoardId: activeBoard?.id });
                }}
              />
            ) : null}

            {rightPane?.type === "post" ? (
              <PostViewerPane
                apiBase={API_BASE}
                item={activePost}
                identity={identity}
                verseType="aesthetics"
                showCaptionOverlay={showCaptionOverlay}
                onToggleCaption={() => setShowCaptionOverlay((v) => !v)}
                showBack={!!canBackToBoard}
                onBack={canBackToBoard ? () => openBoardOnRight(rightPane.fromBoardId) : null}
                showGoToPost={!!rightIsBoardPost}
                onGoToPost={rightIsBoardPost ? goToPostFocus : null}
              />
            ) : null}

            {rightPane?.type === "empty" ? (
              <div className="aprofX2__empty">
                <div className="aprofX2__emptyTitle">Click something to preview</div>
                <div className="aprofX2__emptySub">
                  Boards and posts you click on the left will open here.
                </div>
              </div>
            ) : null}
          </div>
        </main>
      </div>
    </div>
  );
}

/* -------------------- mini components -------------------- */

function TabBtn({ label, active, onClick }) {
  return (
    <button
      type="button"
      className={`aprofX2__tab ${active ? "is-active" : ""}`}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function ProfileHeaderCard({ identity }) {
  return (
    <section className=" aprofX2__card aprofX2__profileCard">
      <div
        className="aprofX2__banner"
        style={identity?.bannerUrl ? { backgroundImage: `url(${identity.bannerUrl})` } : undefined}
      >
        <div className="aprofX2__bannerShade" />
        <div className="aprofX2__pfpRing">
          <div className="aprofX2__pfp">
            {identity?.pfpUrl ? <img src={identity.pfpUrl} alt="" /> : <span />}
          </div>
        </div>
      </div>

      <div className="aprofX2__meta">
        <div className="aprofX2__display">{identity?.displayName || "Unnamed"}</div>
        <div className="aprofX2__user">@{identity?.username || "user"}</div>
        {identity?.bio ? <div className="aprofX2__bio">{identity.bio}</div> : null}

        <div className="aprofX2__stats">
          <div className="aprofX2__stat">
            <span className="aprofX2__statNum">{formatCount(identity?.followersCount)}</span>
            <span className="aprofX2__statLbl">Followers</span>
          </div>
          <div className="aprofX2__stat">
            <span className="aprofX2__statNum">{formatCount(identity?.followingCount)}</span>
            <span className="aprofX2__statLbl">Following</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function BoardsCarouselCard({
  boards = [],
  apiBase,
  onOpenBoard,
  removeMode = false,
  deletingBoardIds,
  onEnableRemoveMode,
  onDisableRemoveMode,
  onDeleteBoard,
}) {
  return (
    <section className="aprofX2__card aprofX2__card1">
      <div className="aprofX2__sectionHead">
        <div className="aprofX2__sectionTitle">Boards</div>
        {boards.length ? (
          <div className="aprofX2__sectionHeadActions">
            {!removeMode ? (
              <button
                type="button"
                className="aprofX2__removeModeBtn"
                onClick={onEnableRemoveMode}
              >
                Delete boards
              </button>
            ) : (
              <button
                type="button"
                className="aprofX2__removeModeBtn is-done"
                onClick={onDisableRemoveMode}
              >
                Done
              </button>
            )}
          </div>
        ) : null}
      </div>

      {!boards.length ? (
        <div className="aprofX2__hint">No boards yet.</div>
      ) : (
        <div className="aprofX2__carousel">
          {boards.map((b) => {
            const first = Array.isArray(b?.items) ? b.items[0] : null;
            const cover = safeUrl(
              apiBase,
              b?.displayImageUrl ||
                b?.cover_image_url ||
                b?.coverUrl ||
                first?.coverUrl ||
                first?.thumb ||
                first?.mediaUrl ||
                first?.media ||
                first?.image ||
                null
            );
            const count = b?.itemCount ?? (Array.isArray(b?.items) ? b.items.length : 0);
            const key = String(b?.id);
            const deleting = deletingBoardIds?.has(key);

            return (
              <div key={b.id} className="aprofX2__boardCardWrap">
                <button
                  type="button"
                  className={`aprofX2__boardCard${removeMode ? " is-remove-mode" : ""}`}
                  style={cover ? { backgroundImage: `url(${cover})` } : undefined}
                  onClick={!removeMode ? () => onOpenBoard?.(b.id) : undefined}
                  title={!removeMode ? (b?.name || "Board") : undefined}
                >
                  <div className="aprofX2__boardShade" />
                  <div className="aprofX2__boardOverlay">
                    <div className="aprofX2__boardName">{b?.name || "Untitled"}</div>
                    <div className="aprofX2__boardCount">{count}</div>
                  </div>
                </button>

                {removeMode ? (
                  <button
                    type="button"
                    className="aprofX2__boardCardRemove"
                    onClick={() => onDeleteBoard?.(b.id)}
                    disabled={deleting}
                    title="Delete board"
                  >
                    {deleting ? "…" : <XI size={12} />}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function CompactFeedGrid({ items = [], apiBase, username, onOpenItem }) {
  if (!items.length) {
    return <div className="aprofX2__hint">Nothing here yet.</div>;
  }

  return (
    <div className="aprofX2__compactGrid">
      {items.map((it) => {
        const media = safeUrl(apiBase, firstMediaUrl(it));
        const cap = itemCaption(it);
        const counts = getItemCounts(it);

        if (media) {
          return (
            <button
              key={`${it.kind || "post"}:${it.id}`}
              type="button"
              className="aprofX2__compactTile"
              onClick={() => onOpenItem?.(it)}
            >
              <img className="aprofX2__compactImg" src={media} alt="" loading="lazy" draggable={false} />
              <div className="aprofX2__compactShade" />
              <div className="aprofX2__compactTop">@{username}</div>
              <div className="aprofX2__compactBottom">
                {cap ? <div className="aprofX2__compactCap">{cap}</div> : null}
                <div className="aprofX2__compactStats">♡ {counts.likes} • 💬 {counts.comments} • ★ {counts.saves}</div>
              </div>
            </button>
          );
        }

        return (
          <button
            key={`${it.kind || "post"}:${it.id}`}
            type="button"
            className="aprofX2__compactText"
            onClick={() => onOpenItem?.(it)}
          >
            <div className="aprofX2__compactTextTop">
              <span>@{username}</span>
              <span>{it?.kind || "post"}</span>
            </div>
            <div className="aprofX2__compactTextBody">{cap || "…"}</div>
            <div className="aprofX2__compactTextStats">♡ {counts.likes} • 💬 {counts.comments} • ★ {counts.saves}</div>
          </button>
        );
      })}
    </div>
  );
}

function BoardFocusPane({
  board,
  apiBase,
  onOpenBoardItem,
  removeMode = false,
  removingIds,
  onEnterRemoveMode,
  onExitRemoveMode,
  onRemoveItem,
}) {
  if (!board) {
    return (
      <div className="aprofX2__empty">
        <div className="aprofX2__emptyTitle">Board not found</div>
      </div>
    );
  }

  const items = Array.isArray(board.items) ? board.items : [];

  return (
    <section className="aprofX2__pane">
      <div className="aprofX2__paneHead">
        <div>
          <div className="aprofX2__paneEyebrow">Board</div>
          <div className="aprofX2__paneTitle">{board.name || "Untitled Board"}</div>
        </div>
        <div className="aprofX2__paneMeta">
          <span>{items.length} items</span>
          {items.length > 0 ? (
            !removeMode ? (
              <button
                type="button"
                className="aprofX2__removeModeBtn"
                onClick={onEnterRemoveMode}
              >
                Remove items
              </button>
            ) : (
              <button
                type="button"
                className="aprofX2__removeModeBtn is-done"
                onClick={onExitRemoveMode}
              >
                Done
              </button>
            )
          ) : null}
        </div>
      </div>

      {!items.length ? (
        <div className="aprofX2__hint">This board is empty.</div>
      ) : (
        <div className="aprofX2__boardGrid">
          {items.map((x, i) => {
            const media = safeUrl(
              apiBase,
              x?.thumb || x?.coverUrl || x?.mediaUrl || x?.media || x?.image || null
            );
            const postId = getBoardItemPostId(x);
            const isRemoving = removingIds?.has(String(postId));

            return (
              <div key={`${x?.id || i}`} className="aprofX2__boardGridItemWrap">
                <button
                  type="button"
                  className={`aprofX2__boardGridItem${removeMode ? " is-remove-mode" : ""}`}
                  onClick={!removeMode ? () => onOpenBoardItem?.(x) : undefined}
                  title={!removeMode ? (x?.caption || "Open") : undefined}
                >
                  {media ? (
                    <img src={media} alt="" loading="lazy" draggable={false} />
                  ) : (
                    <div className="aprofX2__boardGridFallback" />
                  )}
                </button>
                {removeMode ? (
                  <button
                    type="button"
                    className="aprofX2__boardGridRemove"
                    onClick={() => onRemoveItem?.(postId)}
                    disabled={isRemoving}
                    title="Remove from board"
                  >
                    {isRemoving ? "…" : <XI size={12} />}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function PostViewerPane({
  item,
  identity,
  apiBase,
  verseType = "aesthetics",
  showCaptionOverlay,
  onToggleCaption,
  showBack,
  onBack,
  showGoToPost,
  onGoToPost,
}) {
  const [likedByMe, setLikedByMe] = useState(getLikedByMe(item));
  const [counts, setCounts] = useState(() => getItemCounts(item));
  const [liking, setLiking] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const commentsAnchorRef = useRef(null);

  useEffect(() => {
    setLikedByMe(getLikedByMe(item));
    setCounts(getItemCounts(item));
    setCommentsOpen(false);
    setLiking(false);
  }, [item]);

  useEffect(() => {
    if (!commentsOpen) return;
    const raf = requestAnimationFrame(() => {
      commentsAnchorRef.current?.scrollIntoView({
        block: "start",
        behavior: "smooth",
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [commentsOpen, item?.id]);

  if (!item) {
    return (
      <div className="aprofX2__empty">
        <div className="aprofX2__emptyTitle">Post not found</div>
      </div>
    );
  }

  const media = safeUrl(apiBase, firstMediaUrl(item));
  const caption = itemCaption(item);

  const toggleLike = async () => {
    if (!item?.id || liking) return;

    const prevLiked = likedByMe;
    const prevLikes = counts.likes;
    const optimisticLiked = !prevLiked;
    const optimisticLikes = Math.max(0, prevLikes + (optimisticLiked ? 1 : -1));

    setLikedByMe(optimisticLiked);
    setCounts((prev) => ({ ...prev, likes: optimisticLikes }));
    setLiking(true);

    try {
      const res = await axios.post(`/verses/posts/${item.id}/like`, { verseType });
      const payload = res.data?.payload || {};
      const nextLiked = !!payload.liked;
      const nextLikes = Number(payload.like_count ?? optimisticLikes);

      setLikedByMe(nextLiked);
      setCounts((prev) => ({ ...prev, likes: nextLikes }));
    } catch (err) {
      console.error("[AestheticProfileExpanded] toggleLike failed", err);
      setLikedByMe(prevLiked);
      setCounts((prev) => ({ ...prev, likes: prevLikes }));
    } finally {
      setLiking(false);
    }
  };

  return (
    <section className="aprofX2__pane aprofX2__pane--post">
      <div className="aprofX2__paneHead">
        <div className="aprofX2__postAuthor">
          <div className="aprofX2__postAuthorPfp">
            {identity?.pfpUrl ? <img src={identity.pfpUrl} alt="" /> : <span />}
          </div>
          <div className="aprofX2__postAuthorMeta">
            <div className="aprofX2__postAuthorName">{identity?.displayName || "User"}</div>
            <div className="aprofX2__postAuthorUser">@{identity?.username || "user"}</div>
          </div>
        </div>

        <div className="aprofX2__paneActions">
          {showBack ? (
            <button type="button" className="aprofX2__actionBtn" onClick={onBack}>
              Back to board
            </button>
          ) : null}
          {showGoToPost ? (
            <button type="button" className="aprofX2__actionBtn is-primary" onClick={onGoToPost}>
              Go to post
            </button>
          ) : null}
        </div>
      </div>

      <div className="aprofX2__viewer">
        {media ? (
          <div className="aprofX2__viewerMediaWrap">
            <img className="aprofX2__viewerMedia" src={media} alt="" draggable={false} />

            {showCaptionOverlay && caption ? (
              <div className="aprofX2__viewerCaptionOverlay">
                <div className="aprofX2__viewerCaptionText">{caption}</div>
              </div>
            ) : null}

            <button
              type="button"
              className="aprofX2__captionToggle"
              onClick={onToggleCaption}
              title={showCaptionOverlay ? "Hide caption overlay" : "Show caption overlay"}
            >
              {showCaptionOverlay ? <EyeOffI size={18} /> : <EyeI size={18} />}
            </button>
          </div>
        ) : (
          <div className="aprofX2__viewerTextOnly">
            <div className="aprofX2__viewerTextOnlyBody">{caption || "No media, just vibes."}</div>
          </div>
        )}

        <div className="aprofX2__viewerMeta">
          <div className="aprofX2__viewerStats">
            <button
              type="button"
              className={`viewetStatsStyle aprofX2__viewerStatBtn ${likedByMe ? "is-on" : ""}`}
              onClick={toggleLike}
              disabled={liking}
              title={likedByMe ? "Unlike" : "Like"}
            >
              <HeartI filled={likedByMe} size={20} />
              {counts.likes}
            </button>
            <button
              type="button"
              className={`viewetStatsStyle aprofX2__viewerStatBtn ${commentsOpen ? "is-on" : ""}`}
              onClick={() => setCommentsOpen((v) => !v)}
              title={commentsOpen ? "Hide comments" : "View comments"}
            >
              <CommentI size={20} />
              {counts.comments}
            </button>
            <span className="viewetStatsStyle"><EyeI /> {counts.views}</span>
            <span className="viewetStatsStyle"><StarI size={20} /> {counts.saves}</span>
          </div>

          {!showCaptionOverlay && caption ? (
            <div className="aprofX2__viewerCaptionBelow">{caption}</div>
          ) : null}

          <div className={`${commentsOpen ? "aprofX2__commentDropDownContain" : "aprofX2__commentDropDownContain_r"}`} ref={commentsAnchorRef}>
            {commentsOpen ? (
                <>
                  <div className="aprofX2__commentDropDownTitle">Comments</div>
                  <PostCommentsDropdown
                    postId={item?.id}
                    verseType={verseType}
                    apiBase={apiBase}
                  />
                </>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function PostCommentsDropdown({ postId, verseType = "aesthetics", apiBase = "" }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [openReplies, setOpenReplies] = useState(() => new Set());

  useEffect(() => {
    if (!postId) return;

    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const res = await axios.get(`/verses/posts/${postId}/comments`, {
          params: { verseType, limit: 200 },
        });
        const list = Array.isArray(res.data?.comments)
          ? res.data.comments
          : Array.isArray(res.data?.items)
            ? res.data.items
            : [];
        if (!cancelled) setRows(list);
      } catch (err) {
        console.error("[AestheticProfileExpanded] fetch comments failed", err);
        if (!cancelled) {
          setRows([]);
          setError("Could not load comments.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [postId, verseType]);

  const { parents, repliesByParent } = useMemo(() => {
    const parentRows = [];
    const byParent = new Map();

    for (const c of rows) {
      const pid = c?.parent_comment_id == null ? null : String(c.parent_comment_id);
      if (pid == null) {
        parentRows.push(c);
      } else {
        if (!byParent.has(pid)) byParent.set(pid, []);
        byParent.get(pid).push(c);
      }
    }

    parentRows.sort((a, b) => new Date(b?.created_at || 0) - new Date(a?.created_at || 0));
    for (const [k, list] of byParent.entries()) {
      list.sort((a, b) => new Date(a?.created_at || 0) - new Date(b?.created_at || 0));
      byParent.set(k, list);
    }

    return { parents: parentRows, repliesByParent: byParent };
  }, [rows]);

  const toggleReplies = (parentId) => {
    setOpenReplies((prev) => {
      const key = String(parentId);
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const renderRow = (c, { isReply = false } = {}) => {
    const pd = c?.user || c?.user_profile || c?.profiledata || {};
    const username = pd?.username || "user";
    const name = pd?.displayName || pd?.name || username;
    const pfp = safeUrl(apiBase, pd?.pfp || pd?.profile_picture || null);
    const text = c?.text || c?.content || "";
    const key = c?.id ?? `${username}-${c?.created_at || c?.createdAt || text}`;

    return (
      <div key={key} className={`aprofX2__commentRow ${isReply ? "is-reply" : ""}`}>
        <div className="aprofX2__commentAvatar">
          {pfp ? <img src={pfp} alt="" /> : <span>{String(name || "?").slice(0, 1)}</span>}
        </div>
        <div className="aprofX2__commentBody">
          <div className="aprofX2__commentMeta">
            <span className="aprofX2__commentName">{name}</span>
            <span className="aprofX2__commentUser">@{username}</span>
          </div>
          <div className="aprofX2__commentText">{text}</div>
        </div>
      </div>
    );
  };

  return (
    <div className="aprofX2__commentsDrop">
      {loading ? <div className="aprofX2__commentsHint">Loading comments…</div> : null}
      {!loading && error ? <div className="aprofX2__commentsHint">{error}</div> : null}
      {!loading && !error && !parents.length ? (
        <div className="aprofX2__commentsHint">No comments yet.</div>
      ) : null}

      {!loading && !error ? (
        <div className="aprofX2__commentsList">
          {parents.map((p) => {
            const pid = String(p?.id);
            const replies = repliesByParent.get(pid) || [];
            const isOpen = openReplies.has(pid);

            return (
              <div key={pid} className="aprofX2__commentThread">
                {renderRow(p)}
                {replies.length ? (
                  <button
                    type="button"
                    className="aprofX2__commentRepliesToggle"
                    onClick={() => toggleReplies(pid)}
                  >
                    {isOpen ? "Hide replies" : `View ${replies.length} repl${replies.length === 1 ? "y" : "ies"}`}
                  </button>
                ) : null}

                {isOpen && replies.length ? (
                  <div className="aprofX2__commentReplies">
                    {replies.map((r) => renderRow(r, { isReply: true }))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
