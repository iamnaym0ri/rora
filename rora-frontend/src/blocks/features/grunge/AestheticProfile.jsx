import { useEffect, useMemo, useState, useCallback } from "react";
import { FullI, TrashI, XI, PrivateI } from "../../../assets/svg.jsx";
import { useVerse } from "../../../verseContext.js";
import axios from "../../../axios.jsx";
import "../../../verse.css";

function safeUrl(apiBase, u) {
  if (!u) return null;
  if (/^(https?:)?\/\//i.test(u)) return u; // absolute
  if (u.startsWith("data:")) return u;
  // backend-served relative like /uploads/...
  const path = u.startsWith("/") ? u : `/${u}`;
  return `${apiBase}${path}`;
}

function formatCount(n) {
  if (n == null) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(".0", "")}K`;
  return String(n);
}

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function isBoardPrivate(board) {
  const privateFlag = board?.isPrivate ?? board?.is_private;
  if (privateFlag === true || String(privateFlag).toLowerCase() === "true") return true;

  if (board?.isPublic === false || board?.public === false) return true;

  const visibility = String(board?.visibility || board?.privacy || board?.access || "").toLowerCase();
  return visibility === "private";
}

function sortBoardsPrivateFirst(list = []) {
  return list
    .map((board, index) => ({ board, index }))
    .sort((a, b) => {
      const aRank = isBoardPrivate(a.board) ? 0 : 1;
      const bRank = isBoardPrivate(b.board) ? 0 : 1;
      if (aRank !== bRank) return aRank - bRank;
      return a.index - b.index;
    })
    .map(({ board }) => board);
}

/**
 * AestheticProfileBlock (RIGHT PANEL)
 * Props:
 *  - data?: { boards?, posts?, tweets?, bio?, bannerUrl?, pfpUrl?, displayName?, username? }
 *  - ui?: { showClose?, showExpand?, defaultTab? }
 *
 * NOTE: This is intentionally UI-first.
 * Hook your real posts/tweets later via props or routeState injection.
 */
export default function AestheticProfileBlock({ data, ui }) {
  const { emitIntent, routeState, userSubAccount, verseSettings } = useVerse();

  const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

  const cfg = useMemo(
    () => ({
      showClose: ui?.showClose ?? true,
      showExpand: ui?.showExpand ?? true,
      defaultTab: ui?.defaultTab ?? "posts", // posts | tweets | media | tagged
    }),
    [ui]
  );

  // ---- identity (prefer props > subaccount profiledata) ----
  const pd =
    userSubAccount?.profiledata ||
    userSubAccount?.profileData ||
    userSubAccount?.profile ||
    {};

  const acc = userSubAccount?.acc_settings || {};
  const profileDisplayNameSetting = verseSettings?.profile?.displayName;
  const profileBioSetting = verseSettings?.profile?.bio;
  const profileBannerSetting = verseSettings?.profile?.banner;
  const profilePfpSetting = verseSettings?.profile?.pfp;
  const profileBannerPosX = verseSettings?.profile?.bannerPosX;
  const profileBannerPosY = verseSettings?.profile?.bannerPosY;
  const profileBannerZoom = verseSettings?.profile?.bannerZoom;
  const profilePfpPosX = verseSettings?.profile?.pfpPosX;
  const profilePfpPosY = verseSettings?.profile?.pfpPosY;
  const profilePfpZoom = verseSettings?.profile?.pfpZoom;

  const identity = useMemo(() => {
    const username = data?.username ?? pd?.username ?? "user";
    const settingsDisplayName =
      typeof profileDisplayNameSetting === "string"
        ? profileDisplayNameSetting.trim()
        : "";
    const displayName =
      data?.displayName ??
      (settingsDisplayName || pd?.displayName || pd?.name || "Unnamed");
    const settingsBio =
      typeof profileBioSetting === "string" ? profileBioSetting.trim() : "";
    const bio = data?.bio ?? (settingsBio || pd?.bio || "");

    const bannerUrl =
      data?.bannerUrl ??
      safeUrl(API_BASE, profileBannerSetting) ??
      safeUrl(API_BASE, pd?.banner) ??
      null;

    const pfpUrl =
      data?.pfpUrl ??
      safeUrl(API_BASE, profilePfpSetting) ??
      safeUrl(API_BASE, pd?.pfp) ??
      null;

    const bannerStyle = bannerUrl
      ? {
          backgroundImage: `url(${bannerUrl})`,
          backgroundPosition: `${clampNum(profileBannerPosX, 0, 100, 50)}% ${clampNum(profileBannerPosY, 0, 100, 50)}%`,
          backgroundSize: `${Math.max(100, clampNum(profileBannerZoom, 1, 3, 1) * 100)}%`,
        }
      : undefined;

    const pfpStyle = {
      objectPosition: `${clampNum(profilePfpPosX, 0, 100, 50)}% ${clampNum(profilePfpPosY, 0, 100, 50)}%`,
      transform: `scale(${clampNum(profilePfpZoom, 1, 3, 1)})`,
      transformOrigin: "center center",
    };

    const followersCount =
      (typeof acc.followers_count === "number" ? acc.followers_count : null) ??
      (Array.isArray(acc.followers) ? acc.followers.length : 0);

    const followingCount =
      (typeof acc.following_count === "number" ? acc.following_count : null) ??
      (Array.isArray(acc.following) ? acc.following.length : 0);

    return {
      subAccId: userSubAccount?.id ?? "me",
      username,
      displayName,
      bio,
      bannerUrl,
      bannerStyle,
      pfpUrl,
      pfpStyle,
      followersCount,
      followingCount,
    };
  }, [
    API_BASE,
    acc,
    data,
    pd,
    profileBannerSetting,
    profileBannerPosX,
    profileBannerPosY,
    profileBannerZoom,
    profileBioSetting,
    profileDisplayNameSetting,
    profilePfpPosX,
    profilePfpPosY,
    profilePfpZoom,
    profilePfpSetting,
    userSubAccount?.id,
  ]);
  const incomingPrivacy =
    data?.privacy && typeof data.privacy === "object" ? data.privacy : null;
  const isAccountPrivate =
    incomingPrivacy?.accountPrivate ?? !!verseSettings?.privacy?.accountPrivate;
  const privateLocked =
    !!incomingPrivacy?.accountPrivate &&
    incomingPrivacy?.canViewPrivateContent === false;

  // ---- posts — fetched from backend ----
  const [fetchedPosts, setFetchedPosts] = useState(null);

  const fetchPosts = useCallback(async () => {
    const subAccId = identity.subAccId;
    if (!subAccId || subAccId === "me") return;
    if (privateLocked) {
      setFetchedPosts([]);
      return;
    }
    try {
      const res = await axios.get(`/verses/users/subacc/${subAccId}/posts`, {
        params: { verseType: "aesthetics", limit: 50 },
      });
      setFetchedPosts(Array.isArray(res.data?.posts) ? res.data.posts : []);
    } catch (err) {
      console.error("[AestheticProfileBlock] fetchPosts failed", err);
      setFetchedPosts([]);
    }
  }, [identity.subAccId, privateLocked]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts, routeState?.boardMutationNonce]);

  // ---- boards (carousel) — fetched from backend ----
  const [fetchedBoards, setFetchedBoards] = useState(null);

  const fetchBoards = useCallback(async () => {
    const subAccId = identity.subAccId;
    if (!subAccId || subAccId === "me") return;
    if (privateLocked) {
      setFetchedBoards([]);
      return;
    }
    try {
      const res = await axios.get("/verses/boards", {
        params: { verseType: "aesthetics", subAccId, previewPerBoard: 1 },
      });
      if (Array.isArray(res.data?.boards)) {
        setFetchedBoards(res.data.boards);
      } else {
        setFetchedBoards([]);
      }
    } catch (err) {
      console.error("[AestheticProfileBlock] fetchBoards failed", err);
      setFetchedBoards([]);
    }
  }, [identity.subAccId, privateLocked]);

  useEffect(() => {
    fetchBoards();
  }, [fetchBoards, routeState?.profileBoardsNonce, routeState?.boardMutationNonce]);

  const boards = useMemo(() => {
    const b = data?.boards ?? routeState?.profileBoards ?? fetchedBoards ?? null;
    if (Array.isArray(b) && b.length) return sortBoardsPrivateFirst(b);
    return [];
  }, [data?.boards, routeState?.profileBoards, fetchedBoards]);
  const [boardRemoveMode, setBoardRemoveMode] = useState(false);
  const [deletingBoardIds, setDeletingBoardIds] = useState(() => new Set());
  const [deletedBoardIds, setDeletedBoardIds] = useState(() => new Set());

  const visibleBoards = useMemo(
    () => boards.filter((b) => !deletedBoardIds.has(String(b?.id))),
    [boards, deletedBoardIds]
  );

  useEffect(() => {
    if (!visibleBoards.length) setBoardRemoveMode(false);
  }, [visibleBoards.length]);

  const deleteBoardFromCarousel = useCallback(async (boardId) => {
    if (!boardId) return;

    const key = String(boardId);
    setDeletingBoardIds((prev) => new Set([...prev, key]));
    try {
      await axios.delete(`/verses/boards/${boardId}`, {
        params: { verseType: "aesthetics" },
      });
      setDeletedBoardIds((prev) => new Set([...prev, key]));
      setFetchedBoards((prev) =>
        Array.isArray(prev) ? prev.filter((b) => String(b?.id) !== key) : prev
      );
      emitIntent({
        type: "BOARD_CONTENT_UPDATED",
        from: "AestheticProfileBlock",
        payload: { boardId, verseType: "aesthetics", action: "delete" },
      });
    } catch (err) {
      console.error("[AestheticProfileBlock] deleteBoardFromCarousel failed", err);
    } finally {
      setDeletingBoardIds((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }, [emitIntent]);

  useEffect(() => {
    setDeletedBoardIds(new Set());
  }, [routeState?.profileBoardsNonce, routeState?.boardMutationNonce]);

  const getBoardCover = (board) => {
    const direct =
      board?.displayImageUrl ||
      board?.cover_image_url ||
      board?.coverUrl ||
      board?.cover ||
      null;

    if (direct) return safeUrl(API_BASE, direct);

    const first = Array.isArray(board?.items) ? board.items[0] : null;
    const fallback =
      first?.coverUrl ||
      first?.thumb ||
      first?.mediaUrl ||
      first?.media ||
      null;

    return safeUrl(API_BASE, fallback);
  };

  // ---- timeline items (posts/tweets/media/tagged) ----
  const [tab, setTab] = useState(cfg.defaultTab);

  useEffect(() => {
    setTab(cfg.defaultTab);
  }, [cfg.defaultTab]);

  const posts = useMemo(() => {
    const p = data?.posts ?? routeState?.profilePosts ?? fetchedPosts ?? null;
    return Array.isArray(p) ? p : [];
  }, [data?.posts, routeState?.profilePosts, fetchedPosts]);

  const tweets = useMemo(() => {
    const t = data?.tweets ?? routeState?.profileTweets ?? null;
    return Array.isArray(t) ? t : [];
  }, [data?.tweets, routeState?.profileTweets]);

  const media = useMemo(() => {
    // basic derive: anything with mediaUrl
    return posts.filter((p) => !!p.mediaUrl);
  }, [posts]);

  const tagged = useMemo(() => {
    const tg = data?.tagged ?? routeState?.profileTagged ?? null;
    return Array.isArray(tg) ? tg : [];
  }, [data?.tagged, routeState?.profileTagged]);

  const timeline = useMemo(() => {
    if (tab === "posts") return posts;
    if (tab === "tweets") return tweets;
    if (tab === "media") return media;
    if (tab === "tagged") return tagged;
    return posts;
  }, [media, posts, tab, tagged, tweets]);

  const openBoardCreation = () => {
    emitIntent({
      type: "OPEN_BOARD_CREATION",
      from: "AestheticProfileBlock",
      payload: {
        subAccId: identity.subAccId,
        verseType: "aesthetics",
      },
    });
  };

  const openExpanded = useCallback(({ focus = null, initialTab = tab } = {}) => {
    emitIntent({
      type: "OPEN_PROFILE_EXPANDED",
      from: "AestheticProfileBlock",
      payload: {
        subAccId: identity.subAccId,
        tab: initialTab,
        focus, // { kind:'post'|'tweet'|'board', id }
        // Optional: pass minimal identity if you want overlay to not refetch
        identity: {
          subAccId: identity.subAccId,
          username: identity.username,
          displayName: identity.displayName,
          bio: identity.bio,
          bannerUrl: identity.bannerUrl,
          bannerStyle: identity.bannerStyle,
          pfpUrl: identity.pfpUrl,
          pfpStyle: identity.pfpStyle,
          followersCount: identity.followersCount,
          followingCount: identity.followingCount,
        },
        // Optional: pass current lists
        boards: visibleBoards,
        posts,
        tweets,
        tagged,
      },
    });
  }, [emitIntent, identity, posts, tab, tagged, tweets, visibleBoards]);

  const boardsCarouselItems = useMemo(() => {
    return [
      {
        id: "__create_board__",
        isCreateTile: true,
        name: "Create Board",
        items: [],
      },
      ...(Array.isArray(visibleBoards) ? visibleBoards : []),
    ];
  }, [visibleBoards]);

  return (
    <div className="aprof">
      {/* top bar */}
      <div className="aprof__topbar">
        <div className="aprof__titleWrap">
          <div className="aprof__title">Profile</div>
          {isAccountPrivate ? (
            <div className="aprof__privateBadge" title="Private account">
              <PrivateI size={13} />
              <span>private</span>
            </div>
          ) : null}
        </div>

        <div className="aprof__topActions">
          {cfg.showExpand && (
            <button
              type="button"
              className="aprof__btn"
              onClick={() => openExpanded({ focus: null })}
              title="Expand"
            >
              <FullI size={15} />
            </button>
          )}

          {cfg.showClose && (
            <button
              type="button"
              className="aprof__iconBtn"
              onClick={() =>
                emitIntent({ type: "CLOSE_PROFILE_PANEL", from: "AestheticProfileBlock" })
              }
              aria-label="Close"
              title="Close"
            >
              <span className="v-nav-ic" aria-hidden="true">
                <XI />
              </span>
            </button>
          )}
        </div>
      </div>

      <div className="aprof__scroll">
        {/* banner */}
        <div
          className="aprof__banner"
          style={identity.bannerStyle}
        >
          <div className="aprof__bannerShade" />

          {/* pfp overlaps banner like twitter/discord */}
          <div className="aprof__pfpRing">
            <div className="aprof__pfp">
              {identity.pfpUrl ? <img src={identity.pfpUrl} alt="" style={identity.pfpStyle} /> : <span />}
            </div>
          </div>
        </div>

        {/* identity block */}
        <div className="aprof__meta">
          <div className="aprof__names">
            <div className="aprof__display">{identity.displayName}</div>
            <div className="aprof__user">@{identity.username}</div>
          </div>

          {identity.bio ? <div className="aprof__bio">{identity.bio}</div> : null}

          <div className="aprof__stats">
            <button className="aprof__stat" type="button">
              <span className="aprof__statNum">{formatCount(identity.followersCount)}</span>
              <span className="aprof__statLbl">Followers</span>
            </button>
            <button className="aprof__stat" type="button">
              <span className="aprof__statNum">{formatCount(identity.followingCount)}</span>
              <span className="aprof__statLbl">Following</span>
            </button>
          </div>
        </div>

        {privateLocked ? (
          <div className="aprof__privateState">
            <div className="aprof__privateStateIcon" aria-hidden="true">
              <PrivateI size={16} />
            </div>
            <div className="aprof__privateStateTitle">Account is private</div>
            <div className="aprof__privateStateText">
              Follow each other to view this profile&apos;s boards and posts.
            </div>
          </div>
        ) : (
          <>
            {/* boards carousel */}
            <div className="aprof__section">
              <div className="aprof__sectionHead">
                <div className="aprof__sectionTitle">Boards</div>
                <div className="aprof__sectionHeadActions">
                  {visibleBoards.length ? (
                    !boardRemoveMode ? (
                      <button
                        className="aprof__linkBtn"
                        type="button"
                        onClick={() => setBoardRemoveMode(true)}
                        aria-label="Delete Board"
                        title="Delete Board"
                      >
                        <TrashI size={19} />
                      </button>
                    ) : (
                      <button
                        className="aprof__linkBtn"
                        type="button"
                        onClick={() => setBoardRemoveMode(false)}
                      >
                        Done
                      </button>
                    )
                  ) : null}
                  <button
                    className="aprof__linkBtn"
                    type="button"
                    onClick={() => openExpanded({ focus: { kind: "board", id: visibleBoards?.[0]?.id } })}
                  >
                    View all
                  </button>
                </div>
              </div>

              <div className="aprof__carousel">
                {boardsCarouselItems.map((b) => {
                  if (b.isCreateTile) {
                    return (
                      <div key={b.id} className="aprof__boardCardWrap aprof__boardCardWrap--create">
                        <button
                          type="button"
                          className={`aprof__boardCard aprof__hover aprof__boardCard--create${boardRemoveMode ? " is-remove-mode" : ""}`}
                          onClick={!boardRemoveMode ? openBoardCreation : undefined}
                          title="Create Board"
                        >
                          <div className="aprof__boardShade" />
                          <div className="aprof__createBoardInner">
                            <div className="aprof__createBoardPlus">+</div>
                            <div className="aprof__createBoardText">Create a board</div>
                          </div>
                        </button>
                      </div>
                    );
                  }

                  const cover = getBoardCover(b);
                  const count = b?.itemCount ?? (Array.isArray(b.items) ? b.items.length : 0);
                  const isPrivateBoard = isBoardPrivate(b);
                  const deleting = deletingBoardIds.has(String(b?.id));

                  return (
                    <div key={b.id} className="aprof__boardCardWrap">
                      <button
                        type="button"
                        className={`aprof__boardCard${boardRemoveMode ? " is-remove-mode" : ""}`}
                        style={cover ? { backgroundImage: `url(${cover})` } : undefined}
                        onClick={
                          !boardRemoveMode
                            ? () =>
                                openExpanded({
                                  focus: { kind: "board", id: b.id },
                                  initialTab: "posts",
                                })
                            : undefined
                        }
                        title={!boardRemoveMode ? b.name : undefined}
                      >
                        <div className="aprof__boardShade" />
                        {isPrivateBoard ? (
                          <span
                            className="aprof__boardPrivateBadge"
                            style={boardRemoveMode ? { right: "36px" } : undefined}
                            title="Private board"
                          >
                            <PrivateI size={14} />
                          </span>
                        ) : null}
                        <div className="aprof__boardMeta">
                          <div className="aprof__boardName">{b.name}</div>
                          <div className="aprof__boardCount">{count}</div>
                        </div>
                      </button>
                      {boardRemoveMode ? (
                        <button
                          type="button"
                          className="aprof__boardRemoveBtn"
                          onClick={() => deleteBoardFromCarousel(b.id)}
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
            </div>

            {/* tabs */}
            <div className="aprof__tabs">
              <TabBtn label="Posts" active={tab === "posts"} onClick={() => setTab("posts")} />
              <TabBtn label="Media" active={tab === "media"} onClick={() => setTab("media")} />
              <TabBtn label="Tagged" active={tab === "tagged"} onClick={() => setTab("tagged")} />
            </div>

            {/* timeline */}
            <div className="aprof__feed">
              {timeline.length ? (
                timeline.map((it) => (
                  <ProfileEntryCard
                    key={`${it.kind || "post"}:${it.id}`}
                    identity={identity}
                    item={it}
                    apiBase={API_BASE}
                    onOpen={() =>
                      openExpanded({
                        focus: { kind: it.kind || "post", id: it.id },
                        initialTab: tab,
                      })
                    }
                  />
                ))
              ) : (
                <button
                  type="button"
                  className="aprof__emptyCta"
                  onClick={() =>
                    emitIntent({
                      type: "OPEN_POST_MODAL",
                      from: "AestheticProfileBlock",
                      payload: { verseType: "aesthetics" },
                    })
                  }
                >
                  <span className="aprof__emptyCtaPlus">+</span>
                  <span className="aprof__emptyCtaText">
                    No posts yet. Create your first post
                  </span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function TabBtn({ label, active, onClick }) {
  return (
    <button
      type="button"
      className={`aprof__tab ${active ? "is-active" : ""}`}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function ProfileEntryCard({ identity, item, apiBase, onOpen }) {
  const media = safeUrl(apiBase, item?.mediaUrl || item?.media || item?.thumb || null);
  const caption = item?.caption || item?.text || "";
  const likeCount = item?.likeCount ?? 0;
  const commentCount = item?.commentCount ?? 0;

  // Media card (instagram-ish)
  if (media) {
    return (
      <button type="button" className="aprof__card" onClick={onOpen}>
        <div className="aprof__media">
          <img className="aprof__mediaImg" src={media} alt="" loading="lazy" draggable={false} />
          <div className="aprof__mediaShade" />
          <div className="aprof__mediaOverlay">
            <div className="aprof__mediaUser">@{identity.username}</div>
            {caption ? <div className="aprof__mediaCaption">{caption}</div> : null}
          </div>
        </div>
        <div className="aprof__cardRow">
          <span>♡ {likeCount}</span>
          <span>💬 {commentCount}</span>
        </div>
      </button>
    );
  }

  // Tweet-ish text card
  return (
    <button type="button" className="aprof__tweet" onClick={onOpen}>
      <div className="aprof__tweetTop">
        <span className="aprof__tweetUser">@{identity.username}</span>
        <span className="aprof__tweetKind">{item?.kind === "tweet" ? "tweet" : "post"}</span>
      </div>
      <div className="aprof__tweetText">{caption || "…"}</div>
      <div className="aprof__tweetRow">
        <span>♡ {likeCount}</span>
        <span>💬 {commentCount}</span>
      </div>
    </button>
  );
}
