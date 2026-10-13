import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { Sparkles } from "lucide-react";
import { CommentI, FullI, HeartI, PrivateI, StarI, TrashI, XI } from "../../../assets/svg.jsx";
import { useAuth } from "../../../useAuth.js";
import { useVerse, useVerseRuntime } from "../../../verseContext.js";
import { buildTrackerTagModel, readTrackerSnapshot } from "../../../verses/aestheticTrackerTag.js";
import axios from "../../../axios.jsx";
import LoadingState from "../../../components/LoadingState.jsx";
import { UsernameWithBadge, resolveBackerBadgeState } from "../../../components/BackerBadge.jsx";
import { normalizeAvatarSource } from "../../../main/utils/profileDefaults.js";
import { normalizeVerseAvailabilityKey } from "../../../main/utils/verseAvailability.js";
import {
  buildAestheticSelfIdentity,
  pickBanner,
  pickPfp,
  resolveCockpitBackerBadgeState,
} from "./aestheticProfileSharedView.jsx";
import "../../../verse.css";

function safeUrl(apiBase, u) {
  if (!u) return null;
  if (/^(https?:)?\/\//i.test(u)) return u; // absolute
  if (u.startsWith("data:")) return u;
  // backend-served relative like /uploads/...
  const path = u.startsWith("/") ? u : `/${u}`;
  return `${apiBase}${path}`;
}

// AESTHETIC DESKTOP/TABLET refinement (L-01; 2026-10-09, gated 2026-10-10) —
// a non-string value (a media array, an object) reaches `startsWith` in
// `safeUrl` and throws, which unmounts the whole Verse behind a black screen.
// The large-screen presentation treats it as "no URL". Without the
// large-screen marker (including a phone held in landscape) the profile
// keeps R2's `safeUrl`, defect included: that path is protected here and the
// defect is assigned to the broader Verse work (issues ledger L-01).
function safeUrlTolerant(apiBase, u) {
  if (u && typeof u !== "string") return null;
  return safeUrl(apiBase, u);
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

function getProfileItemId(item) {
  return item?.id ?? item?.postId ?? item?.post_id ?? item?.post?.id ?? null;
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
export default function AestheticProfileBlock({ data, ui, subAccId }) {
  const { emitIntent, routeState, userSubAccount, verseSettings, aestheticLargeScreen } = useVerse();
  const runtime = useVerseRuntime();
  const { user: authUser } = useAuth();
  // L-01 tolerance only under the large-screen marker; R2's `safeUrl` otherwise.
  const resolveMediaUrl = aestheticLargeScreen ? safeUrlTolerant : safeUrl;
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType || userSubAccount?.versetype) || "aesthetics";
  const verseId = runtime.verseId;

  const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

  const cfg = useMemo(
    () => ({
      showClose: ui?.showClose ?? true,
      showExpand: ui?.showExpand ?? true,
      defaultTab: ui?.defaultTab ?? "posts", // posts | tweets | media | tagged
      tabletSection: !!ui?.tabletSection,
      readOnly: !!ui?.readOnly,
    }),
    [ui]
  );

  const requestedSubAccId =
    subAccId != null &&
    String(subAccId).trim() !== "" &&
    String(subAccId).trim().toLowerCase() !== "me"
      ? String(subAccId).trim()
      : null;
  const selfSubAccId =
    userSubAccount?.id != null && String(userSubAccount.id).trim() !== ""
      ? String(userSubAccount.id).trim()
      : null;
  const isViewingSelf = !requestedSubAccId || (selfSubAccId != null && requestedSubAccId === selfSubAccId);
  const [selfBadgeState, setSelfBadgeState] = useState(null);

  // Banner "core aesthetic" tag from the viewer's cached tracker snapshot.
  // Only the viewer's own snapshot is cached client-side, so the tag is gated
  // to self profiles (other users would have no snapshot to read).
  const trackerTag = useMemo(
    () => (isViewingSelf ? buildTrackerTagModel(readTrackerSnapshot(userSubAccount)) : null),
    [isViewingSelf, userSubAccount]
  );

  // ---- identity (prefer main-account defaults, then explicit verse overrides) ----
  const ownIdentity = useMemo(() => {
    return buildAestheticSelfIdentity({
      authUser,
      userSubAccount,
      verseSettings,
      apiBase: API_BASE,
      data,
      badgeState: selfBadgeState,
      subAccId: userSubAccount?.id ?? "me",
    });
  }, [
    API_BASE,
    authUser,
    data,
    selfBadgeState,
    userSubAccount,
    verseSettings,
  ]);
  const [remoteIdentity, setRemoteIdentity] = useState(null);
  const [remotePrivacy, setRemotePrivacy] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");

  useEffect(() => {
    const selfSubaccountId = userSubAccount?.id;
    if (!isViewingSelf || selfSubaccountId == null) {
      setSelfBadgeState(null);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const response = await axios.get("/rora/main/cockpit");
        if (cancelled) return;
        setSelfBadgeState(resolveCockpitBackerBadgeState(response?.data, selfSubaccountId));
      } catch {
        if (!cancelled) setSelfBadgeState(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isViewingSelf, userSubAccount?.id]);

  useEffect(() => {
    if (isViewingSelf || !requestedSubAccId) {
      setRemoteIdentity(null);
      setRemotePrivacy(null);
      setProfileLoading(false);
      setProfileError("");
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        setProfileLoading(true);
        setProfileError("");
        const res = await axios.get(`/verses/users/subacc/${requestedSubAccId}`, {
          params: { verseType, verseId },
        });
        if (cancelled) return;

        const user = res?.data?.user || {};
        const pd = user?.profiledata || {};
        const acc = user?.acc_settings || {};
        const serverPrivacy =
          user?.privacy && typeof user.privacy === "object"
            ? user.privacy
            : {};

        const bannerUrl = resolveMediaUrl(API_BASE, pickBanner(pd, user));
        const pfpUrl = resolveMediaUrl(API_BASE, pickPfp(pd, user));

        setRemoteIdentity({
          subAccId: user?.id || requestedSubAccId,
          username: pd?.username || "user",
          displayName: pd?.displayName || pd?.name || pd?.username || "Unnamed",
          bio: pd?.bio || "",
          bannerUrl,
          bannerStyle: bannerUrl
            ? {
                backgroundImage: `url(${bannerUrl})`,
                backgroundPosition: `${clampNum(pd?.bannerPosX, 0, 100, 50)}% ${clampNum(pd?.bannerPosY, 0, 100, 50)}%`,
                backgroundSize: `${Math.max(100, clampNum(pd?.bannerZoom, 1, 3, 1) * 100)}%`,
              }
            : undefined,
          pfpUrl,
          pfpStyle: {
            objectPosition: `${clampNum(pd?.pfpPosX, 0, 100, 50)}% ${clampNum(pd?.pfpPosY, 0, 100, 50)}%`,
            transform: `scale(${clampNum(pd?.pfpZoom, 1, 3, 1)})`,
            transformOrigin: "center center",
          },
          followersCount: Number(acc?.followers_count ?? 0),
          followingCount: Number(acc?.following_count ?? 0),
          ...resolveBackerBadgeState(res?.data),
        });
        setRemotePrivacy({
          accountPrivate: !!serverPrivacy?.accountPrivate,
          canViewPrivateContent: serverPrivacy?.canViewPrivateContent !== false,
        });
      } catch (err) {
        if (cancelled) return;
        console.error("[AestheticProfileBlock] fetch remote identity failed", err);
        setRemoteIdentity(null);
        setRemotePrivacy(null);
        setProfileError(err?.response?.data?.error || "Failed to load profile.");
      } finally {
        if (!cancelled) setProfileLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [API_BASE, isViewingSelf, requestedSubAccId, resolveMediaUrl, verseId, verseType]);

  const ownPrivacy = useMemo(
    () => ({
      accountPrivate: !!verseSettings?.privacy?.accountPrivate,
      canViewPrivateContent: true,
    }),
    [verseSettings?.privacy?.accountPrivate]
  );

  const identity = useMemo(() => {
    if (isViewingSelf) return ownIdentity;
    if (remoteIdentity) return remoteIdentity;
    return {
      subAccId: requestedSubAccId,
      username: "user",
      displayName: "Profile",
      bio: "",
      bannerUrl: null,
      bannerStyle: undefined,
      pfpUrl: null,
      pfpStyle: undefined,
      followersCount: 0,
      followingCount: 0,
    };
  }, [isViewingSelf, ownIdentity, remoteIdentity, requestedSubAccId]);

  const privacy = useMemo(() => {
    const incomingPrivacy =
      data?.privacy && typeof data.privacy === "object" ? data.privacy : null;
    if (incomingPrivacy) return incomingPrivacy;
    return isViewingSelf ? ownPrivacy : (remotePrivacy || { accountPrivate: false, canViewPrivateContent: true });
  }, [data?.privacy, isViewingSelf, ownPrivacy, remotePrivacy]);

  const isAccountPrivate = !!privacy?.accountPrivate;
  const privateLocked = isAccountPrivate && privacy?.canViewPrivateContent === false;
  const targetSubAccId = identity?.subAccId ?? requestedSubAccId ?? userSubAccount?.id ?? null;
  const readOnly = cfg.readOnly || !isViewingSelf;

  // ---- posts — fetched from backend (server-paginated) ----
  const [fetchedPosts, setFetchedPosts] = useState(null);
  // `postsOffsetRef` tracks the raw server offset, advanced by rows actually
  // returned (not the deduped client length), so a post inserted at the top
  // between pages can't trigger an infinite re-fetch of the boundary row.
  const POSTS_PAGE_SIZE = 50;
  const postsOffsetRef = useRef(0);
  const loadingMorePostsRef = useRef(false);
  const [postsHasMore, setPostsHasMore] = useState(false);
  // Authoritative total from the server (the first page carries it), so the
  // "Posts" stat reflects the real count rather than the loaded page length.
  const [postsTotal, setPostsTotal] = useState(null);

  const fetchPosts = useCallback(async () => {
    const nextSubAccId = targetSubAccId;
    if (!nextSubAccId || nextSubAccId === "me") return;
    postsOffsetRef.current = 0;
    if (privateLocked) {
      setFetchedPosts([]);
      setPostsHasMore(false);
      setPostsTotal(null);
      return;
    }
    try {
      const res = await axios.get(`/verses/users/subacc/${nextSubAccId}/posts`, {
        params: { verseType, verseId, limit: POSTS_PAGE_SIZE, offset: 0 },
      });
      const page = Array.isArray(res.data?.posts) ? res.data.posts : [];
      setFetchedPosts(page);
      postsOffsetRef.current = page.length;
      setPostsHasMore(page.length >= POSTS_PAGE_SIZE);
      setPostsTotal(Number.isFinite(Number(res.data?.total)) ? Number(res.data.total) : null);
    } catch (err) {
      console.error("[AestheticProfileBlock] fetchPosts failed", err);
      setFetchedPosts([]);
      setPostsHasMore(false);
    }
  }, [privateLocked, targetSubAccId, verseId, verseType]);

  const loadMorePosts = useCallback(async () => {
    const nextSubAccId = targetSubAccId;
    if (!nextSubAccId || nextSubAccId === "me") return;
    if (privateLocked || loadingMorePostsRef.current || !postsHasMore) return;
    loadingMorePostsRef.current = true;
    try {
      const res = await axios.get(`/verses/users/subacc/${nextSubAccId}/posts`, {
        params: { verseType, verseId, limit: POSTS_PAGE_SIZE, offset: postsOffsetRef.current },
      });
      const page = Array.isArray(res.data?.posts) ? res.data.posts : [];
      postsOffsetRef.current += page.length;
      if (page.length) {
        setFetchedPosts((prev) => {
          const base = Array.isArray(prev) ? prev : [];
          const seen = new Set(base.map((p) => String(p?.id)));
          return base.concat(page.filter((p) => !seen.has(String(p?.id))));
        });
      }
      setPostsHasMore(page.length >= POSTS_PAGE_SIZE);
    } catch (err) {
      console.error("[AestheticProfileBlock] loadMorePosts failed", err);
      setPostsHasMore(false);
    } finally {
      loadingMorePostsRef.current = false;
    }
  }, [privateLocked, targetSubAccId, verseId, verseType, postsHasMore]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts, routeState?.boardMutationNonce]);

  // ---- boards (carousel) — fetched from backend ----
  const [fetchedBoards, setFetchedBoards] = useState(null);

  const fetchBoards = useCallback(async () => {
    const nextSubAccId = targetSubAccId;
    if (!nextSubAccId || nextSubAccId === "me") return;
    if (privateLocked) {
      setFetchedBoards([]);
      return;
    }
    try {
      const res = await axios.get("/verses/boards", {
        params: { verseType, verseId, subAccId: nextSubAccId, previewPerBoard: 1, limit: 80 },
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
  }, [privateLocked, targetSubAccId, verseId, verseType]);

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

  useEffect(() => {
    setFetchedBoards(null);
    setFetchedPosts(null);
    setDeletedBoardIds(new Set());
    setBoardRemoveMode(false);
  }, [targetSubAccId]);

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
        params: { verseType, verseId },
      });
      setDeletedBoardIds((prev) => new Set([...prev, key]));
      setFetchedBoards((prev) =>
        Array.isArray(prev) ? prev.filter((b) => String(b?.id) !== key) : prev
      );
      emitIntent({
        type: "BOARD_CONTENT_UPDATED",
        from: "AestheticProfileBlock",
        payload: { boardId, verseType, verseId, action: "delete" },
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
  }, [emitIntent, verseId, verseType]);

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

    if (direct) return resolveMediaUrl(API_BASE, direct);

    const first = Array.isArray(board?.items) ? board.items[0] : null;
    const fallback =
      first?.coverUrl ||
      first?.thumb ||
      first?.mediaUrl ||
      first?.media ||
      null;

    return resolveMediaUrl(API_BASE, fallback);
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

  // Infinite scroll for the post grid. Only paginate when the displayed posts
  // actually come from the server fetch (not a seeded snapshot via props /
  // routeState), and only on the posts/media tabs which derive from it.
  const paginationActive =
    !Array.isArray(data?.posts) &&
    !Array.isArray(routeState?.profilePosts) &&
    (tab === "posts" || tab === "media");
  const loadMoreSentinelRef = useRef(null);
  useEffect(() => {
    const el = loadMoreSentinelRef.current;
    if (!el || !postsHasMore || !paginationActive) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) loadMorePosts();
      },
      { rootMargin: "600px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [postsHasMore, paginationActive, loadMorePosts]);

  const openBoardCreation = () => {
    emitIntent({
      type: "OPEN_BOARD_CREATION",
      from: "AestheticProfileBlock",
      payload: {
        subAccId: identity.subAccId,
        verseType,
        verseId,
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

  const openTabletBoardSection = useCallback(() => {
    emitIntent({
      type: "OPEN_AESTHETIC_TABLET_BOARD_SECTION",
      from: "AestheticProfileBlock",
      payload: { tabletViewer: null, tabletBoardSelection: null },
    });
  }, [emitIntent]);

  const openBoard = useCallback((board) => {
    if (!board?.id) return;
    if (cfg.tabletSection) {
      emitIntent({
        type: "OPEN_AESTHETIC_TABLET_BOARD",
        from: "AestheticProfileBlock",
        payload: {
          boardId: board.id,
          boardTitle: board.title || board.name || "Board",
          board,
          items: Array.isArray(board.items) ? board.items : [],
          originProfileSubAccId: targetSubAccId || null,
          readOnly,
          profileIdentity: identity,
        },
      });
      return;
    }

    openExpanded({
      focus: { kind: "board", id: board.id },
      initialTab: "posts",
    });
  }, [cfg.tabletSection, emitIntent, identity, openExpanded, readOnly, targetSubAccId]);

  const openTimelineItem = useCallback((item) => {
    const itemId = getProfileItemId(item);
    if (!itemId) return;

    if (cfg.tabletSection) {
      emitIntent({
        type: "OPEN_AESTHETIC_TABLET_VIEWER",
        from: "AestheticProfileBlock",
        payload: {
          section: "profile",
          source: "profile",
          startPostId: itemId,
          items: timeline,
          identity,
          readOnly,
        },
      });
      return;
    }

    openExpanded({
      focus: { kind: item.kind || "post", id: itemId },
      initialTab: tab,
    });
  }, [cfg.tabletSection, emitIntent, identity, openExpanded, readOnly, tab, timeline]);

  const boardsCarouselItems = useMemo(() => {
    return [
      ...(!readOnly ? [{
        id: "__create_board__",
        isCreateTile: true,
        name: "Create Board",
        items: [],
      }] : []),
      ...(Array.isArray(visibleBoards) ? visibleBoards : []),
    ];
  }, [readOnly, visibleBoards]);

  return (
    <div className="aprof">
      {/* top bar — hidden when rendered inside viewProfile wrapper */}
      {!(cfg.readOnly && cfg.tabletSection) ? (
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
          {cfg.showExpand && !cfg.tabletSection && (
            <button
              type="button"
              className="aprof__btn"
              onClick={() => openExpanded({ focus: null })}
              title="Expand"
            >
              <FullI size={15} />
            </button>
          )}

          {cfg.showClose && !cfg.tabletSection && (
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
      ) : null}

      <div className="aprof__scroll">
        {!isViewingSelf && profileLoading && !remoteIdentity ? (
          <div className="aprof__privateState">
            <LoadingState compact className="aprof__privateStateText" />
          </div>
        ) : null}

        {!isViewingSelf && profileError && !remoteIdentity ? (
          <div className="aprof__privateState">
            <div className="aprof__privateStateTitle">Profile unavailable</div>
            <div className="aprof__privateStateText">{profileError}</div>
          </div>
        ) : null}

        {!isViewingSelf && profileLoading && !remoteIdentity ? null : !isViewingSelf && profileError && !remoteIdentity ? null : (
        <>
        {/* banner */}
        <div
          className="aprof__banner"
          style={identity.bannerStyle}
        >
          <div className="aprof__bannerShade" />

          {trackerTag ? (
            <span
              className="aprof__bannerVibe"
              data-role="profile-banner-vibe"
              data-tracker-status={trackerTag.status || undefined}
              style={
                trackerTag.accent
                  ? {
                      "--atrk-accent": trackerTag.accent,
                      borderColor: `color-mix(in oklab, ${trackerTag.accent} 45%, transparent)`,
                    }
                  : undefined
              }
            >
              <Sparkles size={13} />
              <span className="aprof__bannerVibeLabel" style={trackerTag.titleTheme}>
                {trackerTag.text}
              </span>
              {trackerTag.showStatus ? (
                <em className="aprof__bannerVibeStatus">{trackerTag.statusLabel}</em>
              ) : null}
            </span>
          ) : null}

          {/* pfp overlaps banner like twitter/discord */}
          <div className="aprof__pfpRing">
            <div className="aprof__pfp">
              <img
                src={normalizeAvatarSource(identity.pfpUrl || "")}
                alt={identity.displayName || identity.username || "Profile"}
                style={identity.pfpUrl ? identity.pfpStyle : undefined}
              />
            </div>
          </div>
        </div>

        {/* identity block */}
        <div className="aprof__meta">
          <div className="aprof__names">
            <div className="aprof__display">{identity.displayName}</div>
            <div className="aprof__user">
              <UsernameWithBadge
                username={identity.username}
                badgeState={identity}
                badgeSize={22}
                badgeYOffsetEm={0.02}
              />
            </div>
          </div>

          {identity.bio ? <div className="aprof__bio">{identity.bio}</div> : null}

          <div className="aprof__stats">
            <button className="aprof__stat" type="button">
              <span className="aprof__statNum">{formatCount(postsTotal != null ? postsTotal : posts.length)}</span>
              <span className="aprof__statLbl">Posts</span>
            </button>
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
                  {!readOnly && visibleBoards.length ? (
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
                  {boardsCarouselItems.length > 0 ? (
                    <button
                      className="aprof__linkBtn"
                      type="button"
                      onClick={cfg.tabletSection ? openTabletBoardSection : () => openExpanded({ focus: { kind: "board", id: visibleBoards?.[0]?.id } })}
                    >
                      View all
                    </button>
                  ) : null}
                </div>
              </div>

              {readOnly && !boardsCarouselItems.length ? (
                <div className="aprof__empty">
                  <div className="aprof__emptySub">{identity.displayName} has no public boards</div>
                </div>
              ) : (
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
                        className={`aprof__boardCard${boardRemoveMode && !readOnly ? " is-remove-mode" : ""}`}
                        style={cover ? { backgroundImage: `url(${cover})` } : undefined}
                        onClick={
                          !(boardRemoveMode && !readOnly)
                            ? () => openBoard(b)
                            : undefined
                        }
                        title={!(boardRemoveMode && !readOnly) ? b.name : undefined}
                      >
                        <div className="aprof__boardShade" />
                        {isPrivateBoard ? (
                          <span
                            className="aprof__boardPrivateBadge"
                            style={boardRemoveMode && !readOnly ? { right: "36px" } : undefined}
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
                      {boardRemoveMode && !readOnly ? (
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
              )}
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
                timeline.map((it, index) => (
                  <ProfileEntryCard
                    key={`${it.kind || "post"}:${getProfileItemId(it) || `fallback-${index}`}`}
                    identity={identity}
                    item={it}
                    apiBase={API_BASE}
                    tabletSection={cfg.tabletSection}
                    largeScreen={Boolean(aestheticLargeScreen)}
                    onOpen={() => openTimelineItem(it)}
                  />
                ))
              ) : null}
              {paginationActive && postsHasMore && timeline.length ? (
                <div ref={loadMoreSentinelRef} className="aprof__loadMore" aria-hidden="true" />
              ) : null}
              {!timeline.length ? (
                readOnly ? (
                  <div className="aprof__empty">
                    <div className="aprof__emptyTitle">No posts yet</div>
                    <div className="aprof__emptySub">{identity.displayName} hasn&apos;t posted here yet.</div>
                  </div>
                ) : (
                <button
                  type="button"
                  className="aprof__emptyCta"
                  onClick={() =>
                    emitIntent({
                      type: "OPEN_POST_MODAL",
                      from: "AestheticProfileBlock",
                      payload: { verseType, verseId },
                    })
                  }
                >
                  <span className="aprof__emptyCtaPlus">+</span>
                  <span className="aprof__emptyCtaText">
                    No posts yet. Create your first post
                  </span>
                </button>
                )
              ) : null}
            </div>
          </>
        )}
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

// AESTHETIC DESKTOP/TABLET refinement (2026-10-09) — posts arrive with
// `media` as a string, an array of {url}, an object or a JSON string
// (the same shapes the phone feed normalises). Pick one cover URL instead
// of handing the raw collection to `safeUrl`.
function pickEntryMediaUrl(item) {
  const direct = item?.mediaUrl || item?.media_url || item?.coverUrl || item?.cover_url || item?.thumb || item?.thumbUrl || "";
  if (typeof direct === "string" && direct) return direct;
  let media = item?.media;
  if (typeof media === "string") {
    const trimmed = media.trim();
    if (!trimmed.startsWith("[") && !trimmed.startsWith("{")) return trimmed;
    try {
      media = JSON.parse(trimmed);
    } catch {
      return trimmed;
    }
  }
  if (Array.isArray(media)) {
    const cover = media.find((entry) => entry?.isCover) || media[0];
    if (typeof cover === "string") return cover;
    return cover?.url || cover?.src || cover?.image || cover?.publicUrl || "";
  }
  if (media && typeof media === "object") {
    return media.url || media.src || media.image || media.publicUrl || "";
  }
  return "";
}

function ProfileEntryCard({ identity, item, apiBase, onOpen, tabletSection = false, largeScreen = false }) {
  // L-01: the large-screen presentation normalises the media collection;
  // without the marker the card keeps R2's expression (see safeUrlTolerant).
  const media = largeScreen
    ? safeUrlTolerant(apiBase, pickEntryMediaUrl(item) || null)
    : safeUrl(apiBase, item?.mediaUrl || item?.media || item?.thumb || null);
  const caption = item?.caption || item?.text || "";
  const likeCount = item?.likeCount ?? item?.like_count ?? 0;
  const commentCount = item?.commentCount ?? item?.comment_count ?? 0;
  const saveCount =
    item?.saveCount ??
    item?.save_count ??
    item?.saves ??
    item?.boardSaveCount ??
    item?.board_save_count ??
    0;

  // Media card (instagram-ish)
  if (media) {
    return (
      <button type="button" className="aprof__card" onClick={onOpen}>
        <div className="aprof__media">
          <img className="aprof__mediaImg" src={media} alt="" loading="lazy" draggable={false} />
          <div className="aprof__mediaShade" />
          <div className="aprof__mediaOverlay">
            <div className="aprof__mediaUser">
              <UsernameWithBadge username={identity.username} badgeState={identity} />
            </div>
            {caption ? <div className="aprof__mediaCaption">{caption}</div> : null}
          </div>
          {tabletSection ? (
            <div className="aprof__mediaStats" aria-hidden="true">
              <span className="aprof__mediaStat">
                <HeartI size={15} />
                <span>{formatCount(likeCount)}</span>
              </span>
              <span className="aprof__mediaStat">
                <CommentI size={15} />
                <span>{formatCount(commentCount)}</span>
              </span>
              <span className="aprof__mediaStat">
                <StarI size={15} />
                <span>{formatCount(saveCount)}</span>
              </span>
            </div>
          ) : null}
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
        <span className="aprof__tweetUser">
          <UsernameWithBadge username={identity.username} badgeState={identity} />
        </span>
        <span className="aprof__tweetKind">{item?.kind === "tweet" ? "tweet" : "post"}</span>
      </div>
      <div className="aprof__tweetText">{caption || "…"}</div>
      <div className={`aprof__tweetRow${tabletSection ? " is-tabletStats" : ""}`}>
        <span className="aprof__tweetStat">
          <HeartI size={15} />
          <span>{formatCount(likeCount)}</span>
        </span>
        <span className="aprof__tweetStat">
          <CommentI size={15} />
          <span>{formatCount(commentCount)}</span>
        </span>
        <span className="aprof__tweetStat">
          <StarI size={15} />
          <span>{formatCount(saveCount)}</span>
        </span>
      </div>
    </button>
  );
}
