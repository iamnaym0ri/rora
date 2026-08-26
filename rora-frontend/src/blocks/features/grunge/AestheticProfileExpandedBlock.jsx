import { useMemo, useState, useEffect, useCallback, useRef } from "react";
import { useVerse, useVerseRuntime } from "../../../verseContext.js";
import { useAuth } from "../../../useAuth.js";
import { XI, Back, HeartI, CommentI, EyeI, StarI, EyeOffI, CrownI, PrivateI } from "../../../assets/svg.jsx";
import axios from "../../../axios.jsx";
import BoardCreationBlock from "../overlays/boardCreation.jsx";
import LoadingState from "../../../components/LoadingState.jsx";
import { getPacketLikedByMe, getPacketMetricCounts, getPacketPostText } from "../../../main/contracts/contentPacket.js";
import { UsernameWithBadge, resolveBackerBadgeState } from "../../../components/BackerBadge.jsx";
import { normalizeAvatarSource } from "../../../main/utils/profileDefaults.js";
import { normalizeVerseAvailabilityKey } from "../../../main/utils/verseAvailability.js";
import {
  BoardFocusPane as SharedBoardFocusPane,
  PostViewerPane as SharedPostViewerPane,
  buildAestheticSelfIdentity,
  resolveCockpitBackerBadgeState,
} from "./aestheticProfileSharedView.jsx";
import "../../../verse.css";

const AESTHETIC_EXPANDED_BADGE_PROPS = {
  badgeSize: 22,
  badgeYOffsetEm: 0.02,
};

function safeUrl(apiBase, u) {
  if (typeof u !== "string") return null;
  const value = u.trim();
  if (!value) return null;
  if (/^(https?:)?\/\//i.test(value)) return value;
  if (value.startsWith("data:") || value.startsWith("blob:")) return value;
  const path = value.startsWith("/") ? value : `/${value}`;
  return `${apiBase}${path}`;
}

function pickField(obj, keys = []) {
  if (!obj || typeof obj !== "object") return null;
  for (const key of keys) {
    const value = obj?.[key];
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
      continue;
    }
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (typeof entry === "string" && entry.trim()) return entry.trim();
        if (entry && typeof entry === "object") {
          const nested = pickField(entry, ["publicUrl", "url", "src", "path", "mediaUrl", "media_url", "image", "image_url"]);
          if (nested) return nested;
        }
      }
      continue;
    }
    if (value && typeof value === "object") {
      const nested = pickField(value, ["publicUrl", "url", "src", "path", "mediaUrl", "media_url", "image", "image_url"]);
      if (nested) return nested;
    }
  }
  return null;
}

function pickPfp(profile = {}, fallback = {}) {
  return (
    pickField(profile, [
      "pfp",
      "profile_picture",
      "profilePicture",
      "profilePic",
      "avatar",
      "avatar_url",
      "avatarUrl",
      "pfp_url",
      "photo",
    ]) ||
    pickField(fallback, [
      "pfp",
      "profile_picture",
      "profilePicture",
      "profilePic",
      "avatar",
      "avatar_url",
      "avatarUrl",
      "pfp_url",
      "photo",
    ]) ||
    null
  );
}

function pickBanner(profile = {}, fallback = {}) {
  return (
    pickField(profile, [
      "banner",
      "banner_url",
      "bannerUrl",
      "cover",
      "cover_image",
      "coverImage",
      "cover_url",
      "coverUrl",
      "header",
      "header_image",
      "headerImage",
    ]) ||
    pickField(fallback, [
      "banner",
      "banner_url",
      "bannerUrl",
      "cover",
      "cover_image",
      "coverImage",
      "cover_url",
      "coverUrl",
      "header",
      "header_image",
      "headerImage",
    ]) ||
    null
  );
}

function formatCount(n) {
  const v = Number(n || 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1).replace(".0", "")}K`;
  return String(v);
}

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function inferMediaType(url, explicitType) {
  if (explicitType) return String(explicitType);
  const u = String(url || "").toLowerCase();
  if (/\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i.test(u)) return "video";
  return "image";
}

function normalizeMediaList(rawMedia) {
  if (!rawMedia) return [];

  if (typeof rawMedia === "string") {
    return [{ url: rawMedia, type: inferMediaType(rawMedia) }];
  }

  if (Array.isArray(rawMedia)) {
    return rawMedia
      .map((x) => {
        const url =
          x?.url ||
          x?.src ||
          x?.media_url ||
          x?.mediaUrl ||
          x?.publicUrl ||
          x?.path ||
          null;
        if (!url) return null;
        return { url, type: inferMediaType(url, x?.type || x?.media_type || x?.mime_type) };
      })
      .filter(Boolean);
  }

  if (Array.isArray(rawMedia?.items)) return normalizeMediaList(rawMedia.items);

  const singleUrl =
    rawMedia?.url ||
    rawMedia?.src ||
    rawMedia?.media_url ||
    rawMedia?.mediaUrl ||
    rawMedia?.publicUrl ||
    rawMedia?.path ||
    null;
  if (!singleUrl) return [];
  return [{ url: singleUrl, type: inferMediaType(singleUrl, rawMedia?.type || rawMedia?.media_type) }];
}

function itemMediaList(item) {
  if (!item) return [];

  const fromMedia = normalizeMediaList(item.media);
  if (fromMedia.length) return fromMedia;

  const fromMediaItems = normalizeMediaList(item.mediaItems || item.media_items);
  if (fromMediaItems.length) return fromMediaItems;

  const fallback =
    item.mediaUrl ||
    item.media_url ||
    item.thumb ||
    item.image ||
    null;
  if (!fallback) return [];

  return [{ url: fallback, type: inferMediaType(fallback, item?.mediaType || item?.type) }];
}

function firstMediaUrl(item) {
  return itemMediaList(item)[0]?.url || null;
}

function itemCaption(item) {
  return getPacketPostText(item);
}

function getItemCounts(item) {
  return getPacketMetricCounts(item);
}

function getLikedByMe(item) {
  return getPacketLikedByMe(item);
}

function getBoardItemPostId(x) {
  return x?.postId || x?.post_id || x?.post?.id || x?.id || null;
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

function normalizeConnectionUser(raw = {}) {
  return {
    id: raw?.id ?? null,
    username: raw?.username || "user",
    displayName: raw?.displayName || raw?.name || raw?.username || "Unnamed",
    bio: raw?.bio || "",
    pfp: pickPfp(raw, raw?.profiledata || {}),
    banner: pickBanner(raw, raw?.profiledata || {}),
    followersCount: Number(raw?.followers_count ?? raw?.followersCount ?? 0),
    followingCount: Number(raw?.following_count ?? raw?.followingCount ?? 0),
    isFollowing: !!raw?.isFollowing,
    requestPending: !!raw?.requestPending,
    ...resolveBackerBadgeState(raw),
  };
}

export default function AestheticProfileExpandedBlock({
  subAccId,
  focus, // { kind, id } | null
  tab = "posts",
  focusBoards = false,
  identity: identityProp,
  privacy: privacyProp = null,
  boards: boardsProp,
  posts: postsProp,
  tweets: tweetsProp,
  tagged: taggedProp,
  profileActions = null,
  boardsTitle = "Boards",
  boardsEmptyHint = "No boards yet.",
  rootClassName = "",
  titleOverride = "",
  showCloseButton = true,
  tabletRouteSection = "",
}) {
  const { emitIntent, userSubAccount, routeState, verseSettings, patchUserSubAccount } = useVerse();
  const runtime = useVerseRuntime();
  const { user: authUser } = useAuth();
  const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType || userSubAccount?.versetype) || "aesthetics";
  const verseId = runtime.verseId;
  const selfSubAccId = userSubAccount?.id || null;
  const [profileOverrideSubAccId, setProfileOverrideSubAccId] = useState(null);
  const [connectionReturnStack, setConnectionReturnStack] = useState([]);
  const [identityCountersBySubAccId, setIdentityCountersBySubAccId] = useState({});
  const [selfBadgeState, setSelfBadgeState] = useState(null);
  const effectiveSubAccInput = profileOverrideSubAccId ?? subAccId;
  const normalizedEffectiveSubAccId =
    effectiveSubAccInput != null &&
    String(effectiveSubAccInput).trim() !== "" &&
    String(effectiveSubAccInput).trim() !== "me"
      ? String(effectiveSubAccInput).trim()
      : null;
  const hasConnectionReturn = connectionReturnStack.length > 0;
  const useProvidedProfilePayload = profileOverrideSubAccId == null;

  const ownIdentity = useMemo(() => {
    return buildAestheticSelfIdentity({
      authUser,
      userSubAccount,
      verseSettings,
      apiBase: API_BASE,
      badgeState: selfBadgeState,
      subAccId: normalizedEffectiveSubAccId || userSubAccount?.id || null,
    });
  }, [
    API_BASE,
    authUser,
    normalizedEffectiveSubAccId,
    selfBadgeState,
    userSubAccount,
    verseSettings,
  ]);
  const [remoteIdentity, setRemoteIdentity] = useState(null);
  const [remotePrivacy, setRemotePrivacy] = useState(null);

  useEffect(() => {
    if (selfSubAccId == null) {
      setSelfBadgeState(null);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const response = await axios.get("/rora/main/cockpit");
        if (cancelled) return;
        setSelfBadgeState(resolveCockpitBackerBadgeState(response?.data, selfSubAccId));
      } catch {
        if (!cancelled) setSelfBadgeState(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selfSubAccId]);

  useEffect(() => {
    setProfileOverrideSubAccId(null);
    setConnectionReturnStack([]);
  }, [subAccId]);

  useEffect(() => {
    let alive = true;

    const targetSubAccId = normalizedEffectiveSubAccId || "";
    if (
      (useProvidedProfilePayload && identityProp) ||
      !targetSubAccId ||
      String(targetSubAccId) === String(selfSubAccId)
    ) {
      setRemoteIdentity(null);
      setRemotePrivacy(null);
      return () => {
        alive = false;
      };
    }

    setRemoteIdentity(null);
    setRemotePrivacy(null);

    (async () => {
      try {
        const res = await axios.get(`/verses/users/subacc/${targetSubAccId}`, {
          params: { verseType, verseId },
        });

        const user = res?.data?.user || {};
        const pd = user?.profiledata || {};
        const acc = user?.acc_settings || {};
        const serverPrivacy = user?.privacy && typeof user.privacy === "object"
          ? user.privacy
          : {};

        const bannerUrl = safeUrl(API_BASE, pickBanner(pd, user));
        const pfpUrl = safeUrl(API_BASE, pickPfp(pd, user));
        const nextIdentity = {
          subAccId: user?.id || targetSubAccId,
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
        };

        if (alive) setRemoteIdentity(nextIdentity);
        if (alive) {
          setRemotePrivacy({
            accountPrivate: !!serverPrivacy?.accountPrivate,
            canViewPrivateContent: serverPrivacy?.canViewPrivateContent !== false,
            isMutualFollowing: !!serverPrivacy?.isMutualFollowing,
            viewerFollowsTarget: !!res?.data?.isFollowing,
            targetFollowsViewer: !!serverPrivacy?.targetFollowsViewer,
            requestPendingOutgoing: !!serverPrivacy?.requestPendingOutgoing || !!res?.data?.requestPendingOutgoing,
          });
        }
      } catch (err) {
        console.error("[AestheticProfileExpandedBlock] fetch remote identity failed", err);
        if (alive) {
          setRemoteIdentity(null);
          setRemotePrivacy(null);
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [API_BASE, normalizedEffectiveSubAccId, identityProp, selfSubAccId, useProvidedProfilePayload, verseId, verseType]);

  const loadingIdentityFallback = useMemo(
    () => ({
      subAccId: normalizedEffectiveSubAccId || null,
      username: "user",
      displayName: "Profile",
      bio: "",
      bannerUrl: null,
      bannerStyle: undefined,
      pfpUrl: null,
      pfpStyle: undefined,
      followersCount: 0,
      followingCount: 0,
    }),
    [normalizedEffectiveSubAccId]
  );

  const identityBase = useMemo(() => {
    const providedIdentity = useProvidedProfilePayload ? identityProp : null;
    const providedSubAccId =
      providedIdentity?.subAccId ??
      normalizedEffectiveSubAccId ??
      userSubAccount?.id ??
      null;
    const providedIsSelf =
      providedSubAccId != null &&
      selfSubAccId != null &&
      String(providedSubAccId) === String(selfSubAccId);

    if (providedIdentity && providedIsSelf) {
      return ownIdentity;
    }
    if (providedIdentity) {
      return providedSubAccId != null
        ? { ...providedIdentity, subAccId: providedSubAccId }
        : providedIdentity;
    }
    if (remoteIdentity) return remoteIdentity;
    if (profileOverrideSubAccId != null) return loadingIdentityFallback;
    return ownIdentity;
  }, [
    identityProp,
    loadingIdentityFallback,
    normalizedEffectiveSubAccId,
    ownIdentity,
    profileOverrideSubAccId,
    remoteIdentity,
    selfSubAccId,
    userSubAccount?.id,
    useProvidedProfilePayload,
  ]);
  const identity = useMemo(() => {
    const key = identityBase?.subAccId != null ? String(identityBase.subAccId) : "";
    if (!key) return identityBase;
    const override = identityCountersBySubAccId[key];
    if (!override) return identityBase;
    return {
      ...identityBase,
      followersCount:
        override?.followersCount != null
          ? Number(override.followersCount)
          : identityBase?.followersCount,
      followingCount:
        override?.followingCount != null
          ? Number(override.followingCount)
          : identityBase?.followingCount,
    };
  }, [identityBase, identityCountersBySubAccId]);
  const ownPrivacy = useMemo(
    () => ({
      accountPrivate: !!verseSettings?.privacy?.accountPrivate,
      canViewPrivateContent: true,
      isMutualFollowing: true,
      viewerFollowsTarget: true,
      targetFollowsViewer: true,
      requestPendingOutgoing: false,
    }),
    [verseSettings?.privacy?.accountPrivate]
  );
  const privacy = useMemo(() => {
    const providedPrivacy = useProvidedProfilePayload ? privacyProp : null;
    return providedPrivacy || remotePrivacy || ownPrivacy;
  }, [ownPrivacy, privacyProp, remotePrivacy, useProvidedProfilePayload]);
  const effectiveProfileActions = useProvidedProfilePayload ? profileActions : null;
  const isPrivateAccount = !!privacy?.accountPrivate;
  const privateLocked = isPrivateAccount && privacy?.canViewPrivateContent === false;
  const normalizedIdentitySubAccId =
    identity?.subAccId != null && String(identity.subAccId) !== "me"
      ? identity.subAccId
      : null;
  const profileSubAccId =
    normalizedEffectiveSubAccId ||
    normalizedIdentitySubAccId ||
    userSubAccount?.id ||
    null;

  const [fetchedBoards, setFetchedBoards] = useState(null);
  const [boards, setBoards] = useState(() =>
    Array.isArray(boardsProp) ? sortBoardsPrivateFirst(boardsProp) : []
  );
  useEffect(() => {
    if (Array.isArray(fetchedBoards)) {
      setBoards(sortBoardsPrivateFirst(fetchedBoards));
      return;
    }
    if (profileOverrideSubAccId != null) {
      setBoards([]);
      return;
    }
    setBoards(Array.isArray(boardsProp) ? sortBoardsPrivateFirst(boardsProp) : []);
  }, [boardsProp, fetchedBoards, profileOverrideSubAccId]);

  const [fetchedPosts, setFetchedPosts] = useState(null);
  // Server-paginated post grid. `postsOffsetRef` tracks the raw server offset
  // (advanced by rows actually returned, never by the deduped client length, so
  // a post inserted at the top between pages can't trigger an infinite re-fetch
  // of the boundary row). See the IntersectionObserver sentinel below the grid.
  const POSTS_PAGE_SIZE = 60;
  const postsOffsetRef = useRef(0);
  const loadingMorePostsRef = useRef(false);
  const [postsHasMore, setPostsHasMore] = useState(false);
  // Authoritative total from the server (first page carries it) for the
  // "Posts" stat, independent of how many pages are currently loaded.
  const [postsTotal, setPostsTotal] = useState(null);
  const posts = useMemo(() => {
    if (Array.isArray(fetchedPosts)) return fetchedPosts;
    if (profileOverrideSubAccId != null) return [];
    return Array.isArray(postsProp) ? postsProp : [];
  }, [fetchedPosts, postsProp, profileOverrideSubAccId]);
  const tweets = useMemo(
    () => (profileOverrideSubAccId != null ? [] : Array.isArray(tweetsProp) ? tweetsProp : []),
    [profileOverrideSubAccId, tweetsProp]
  );
  const tagged = useMemo(
    () => (profileOverrideSubAccId != null ? [] : Array.isArray(taggedProp) ? taggedProp : []),
    [profileOverrideSubAccId, taggedProp]
  );

  // Full-item board cache: boardId → board object with all items loaded
  const [fullBoardCache, setFullBoardCache] = useState({});
  const fetchingBoardRef = useRef(new Set());

  // Remove-from-board mode
  const [removeModeForBoard, setRemoveModeForBoard] = useState(null); // boardId | null
  const [removingIds, setRemovingIds] = useState(new Set());
  const [boardRemoveMode, setBoardRemoveMode] = useState(false);
  const [boardEditMode, setBoardEditMode] = useState(false);
  const [deletingBoardIds, setDeletingBoardIds] = useState(() => new Set());

  const enterRemoveMode = useCallback((boardId) => setRemoveModeForBoard(String(boardId)), []);
  const exitRemoveMode = useCallback(() => setRemoveModeForBoard(null), []);

  const removeItemFromBoard = useCallback(async (boardId, postId) => {
    const key = String(postId);
    setRemovingIds((prev) => new Set([...prev, key]));
    try {
      await axios.delete(`/verses/boards/${boardId}/items/${postId}`, {
        params: { verseType, verseId },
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
        sortBoardsPrivateFirst(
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
        )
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
        payload: { boardId, postId, verseType, verseId, action: "remove-item" },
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
  }, [emitIntent, verseId, verseType]);

  const deleteBoardFromCarousel = useCallback(async (boardId) => {
    if (!boardId) return;

    const key = String(boardId);
    setDeletingBoardIds((prev) => new Set([...prev, key]));

    try {
      await axios.delete(`/verses/boards/${boardId}`, {
        params: { verseType, verseId },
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

        return sortBoardsPrivateFirst(nextBoards);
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
        payload: { boardId, verseType, verseId, action: "delete" },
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
  }, [emitIntent, posts, tagged, tweets, verseId, verseType]);

  const fetchBoards = useCallback(async () => {
    const targetSubAccId = profileSubAccId;
    if (!targetSubAccId || targetSubAccId === "me") return;
    if (privateLocked) {
      setFetchedBoards([]);
      return;
    }

    try {
      const res = await axios.get("/verses/boards", {
        params: { verseType, verseId, subAccId: targetSubAccId, previewPerBoard: 1, limit: 80 },
      });
      setFetchedBoards(Array.isArray(res.data?.boards) ? res.data.boards : []);
    } catch (err) {
      console.error("[AestheticProfileExpandedBlock] fetchBoards failed", err);
      setFetchedBoards(null);
    }
  }, [privateLocked, profileSubAccId, verseId, verseType]);

  const fetchPosts = useCallback(async () => {
    const targetSubAccId = profileSubAccId;
    if (!targetSubAccId || targetSubAccId === "me") return;
    postsOffsetRef.current = 0;
    if (privateLocked) {
      setFetchedPosts([]);
      setPostsHasMore(false);
      setPostsTotal(null);
      return;
    }

    try {
      const res = await axios.get(`/verses/users/subacc/${targetSubAccId}/posts`, {
        params: { verseType, verseId, limit: POSTS_PAGE_SIZE, offset: 0 },
      });
      const page = Array.isArray(res.data?.posts) ? res.data.posts : [];
      setFetchedPosts(page);
      postsOffsetRef.current = page.length;
      setPostsHasMore(page.length >= POSTS_PAGE_SIZE);
      setPostsTotal(Number.isFinite(Number(res.data?.total)) ? Number(res.data.total) : null);
    } catch (err) {
      console.error("[AestheticProfileExpandedBlock] fetchPosts failed", err);
      setFetchedPosts(null);
      setPostsHasMore(false);
    }
  }, [privateLocked, profileSubAccId, verseId, verseType]);

  const loadMorePosts = useCallback(async () => {
    const targetSubAccId = profileSubAccId;
    if (!targetSubAccId || targetSubAccId === "me") return;
    if (privateLocked || loadingMorePostsRef.current || !postsHasMore) return;
    loadingMorePostsRef.current = true;
    try {
      const res = await axios.get(`/verses/users/subacc/${targetSubAccId}/posts`, {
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
      console.error("[AestheticProfileExpandedBlock] loadMorePosts failed", err);
      setPostsHasMore(false);
    } finally {
      loadingMorePostsRef.current = false;
    }
  }, [privateLocked, profileSubAccId, verseId, verseType, postsHasMore]);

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
        params: { verseType, verseId },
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
  }, [verseId, verseType]);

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

  // Infinite scroll for the post grid. Observing viewport intersection (rather
  // than a specific scroll container) keeps this working across the desktop
  // modal and the phone profile route, which scroll different elements. Only
  // the posts/media tabs are server-paginated; tweets/tagged come from props.
  const loadMoreSentinelRef = useRef(null);
  const postsTabActive = leftTab === "posts" || leftTab === "media";
  useEffect(() => {
    const el = loadMoreSentinelRef.current;
    if (!el || !postsHasMore || !postsTabActive) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) loadMorePosts();
      },
      { rootMargin: "600px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [postsHasMore, postsTabActive, loadMorePosts]);

  const leftList = useMemo(() => {
    if (leftTab === "posts") return posts;
    if (leftTab === "tweets") return tweets;
    if (leftTab === "media") return mediaOnly;
    if (leftTab === "tagged") return tagged;
    return posts;
  }, [leftTab, posts, tweets, mediaOnly, tagged]);

  const [connections, setConnections] = useState({ followers: [], following: [] });
  const [connectionsLoading, setConnectionsLoading] = useState(false);
  const [connectionsLoadedKey, setConnectionsLoadedKey] = useState("");
  const [connectionsError, setConnectionsError] = useState("");
  const [connectionsQuery, setConnectionsQuery] = useState("");
  const [connectionFollowBusyIds, setConnectionFollowBusyIds] = useState(() => new Set());

  const connectionsKey = `${String(profileSubAccId || "")}:${String(verseType || "")}`;
  const syncIdentityCountsFromConnections = useCallback((lists) => {
    if (!profileSubAccId) return;
    const followersLen = Array.isArray(lists?.followers) ? lists.followers.length : null;
    const followingLen = Array.isArray(lists?.following) ? lists.following.length : null;
    if (followersLen == null && followingLen == null) return;

    const key = String(profileSubAccId);
    setIdentityCountersBySubAccId((prev) => {
      const prevForKey = prev?.[key] || {};
      return {
        ...prev,
        [key]: {
          ...prevForKey,
          ...(followersLen != null ? { followersCount: Math.max(0, followersLen) } : null),
          ...(followingLen != null ? { followingCount: Math.max(0, followingLen) } : null),
        },
      };
    });

    if (selfSubAccId != null && String(profileSubAccId) === String(selfSubAccId)) {
      patchUserSubAccount?.((prev) => {
        const acc = prev?.acc_settings || {};
        return {
          ...prev,
          acc_settings: {
            ...acc,
            ...(followersLen != null ? { followers_count: Math.max(0, followersLen) } : null),
            ...(followingLen != null ? { following_count: Math.max(0, followingLen) } : null),
          },
        };
      });
    }
  }, [patchUserSubAccount, profileSubAccId, selfSubAccId]);

  const fetchConnections = useCallback(async () => {
    if (!profileSubAccId || !verseType) return;
    setConnectionsLoading(true);
    setConnectionsError("");

    try {
      const res = await axios.get(`/verses/users/subacc/${profileSubAccId}/connections`, {
        params: { verseType, verseId },
      });

      const nextConnections = {
        followers: Array.isArray(res.data?.followers)
          ? res.data.followers.map(normalizeConnectionUser)
          : [],
        following: Array.isArray(res.data?.following)
          ? res.data.following.map(normalizeConnectionUser)
          : [],
      };
      setConnections(nextConnections);
      syncIdentityCountsFromConnections(nextConnections);
      setConnectionsLoadedKey(connectionsKey);
    } catch (err) {
      console.error("[AestheticProfileExpandedBlock] fetchConnections failed", err);
      setConnections({ followers: [], following: [] });
      setConnectionsError("Could not load followers and following right now.");
      setConnectionsLoadedKey("");
    } finally {
      setConnectionsLoading(false);
    }
  }, [connectionsKey, profileSubAccId, syncIdentityCountsFromConnections, verseId, verseType]);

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

  const normalizeSeedPost = useCallback((rawItem, fallbackPostId = null) => {
    if (!rawItem || typeof rawItem !== "object") return null;
    const resolvedPostId = getBoardItemPostId(rawItem) ?? fallbackPostId ?? rawItem?.id ?? null;
    if (resolvedPostId == null) return null;
    const media = itemMediaList(rawItem);
    return {
      ...rawItem,
      id: resolvedPostId,
      postId: resolvedPostId,
      mediaUrl:
        rawItem?.mediaUrl ||
        rawItem?.media_url ||
        media[0]?.url ||
        null,
      media: media.length ? media : rawItem?.media,
      caption:
        rawItem?.caption ??
        rawItem?.text ??
        rawItem?.text_content ??
        "",
    };
  }, []);

  const findPostById = useCallback(
    (id) => {
      if (id == null) return null;
      const key = String(id);
      const fromProfile = allItemsById.get(key);
      if (fromProfile) return fromProfile;
      // Also search fully-loaded board cache items (board item data has mediaUrl, caption etc.)
      for (const board of Object.values(fullBoardCache)) {
        const found = (board?.items || []).find((x) => {
          const candidateId = getBoardItemPostId(x) ?? x?.id;
          return candidateId != null && String(candidateId) === key;
        });
        if (found) return normalizeSeedPost(found, key);
      }
      return null;
    },
    [allItemsById, fullBoardCache, normalizeSeedPost]
  );

  // right pane state:
  // { type:'empty' }
  // { type:'board', boardId }
  // { type:'post', postId, source:'board'|'profile', fromBoardId?:any, seedItem?:object|null }
  const buildInitialRightPane = useCallback(() => {
    if (privateLocked) return { type: "empty" };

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

    // Only show the first board when deep-linked from "View All" in Rora Main
    if (focusBoards && boards[0]?.id != null) {
      return { type: "board", boardId: boards[0].id };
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
  }, [boards, focus, focusBoards, posts, privateLocked, tagged, tweets]);

  const [rightPane, setRightPane] = useState(buildInitialRightPane);
  useEffect(() => {
    if (rightPane?.type === "connections" || rightPane?.type === "connectionProfile") return;

    const keepCurrentBoard =
      rightPane?.type === "board"
      && rightPane?.boardId != null
      && boards.some((board) => String(board?.id) === String(rightPane.boardId));
    const keepCurrentPost =
      rightPane?.type === "post"
      && rightPane?.postId != null
      && (Boolean(findPostById(rightPane.postId)) || Boolean(rightPane?.seedItem));

    if (keepCurrentBoard || keepCurrentPost || rightPane?.type === "editBoard") {
      return;
    }

    const initial = buildInitialRightPane();
    setRightPane(initial);
    // Eagerly fetch full board if the overlay opened focused on a board
    if (initial.type === "board" && initial.boardId) {
      fetchFullBoard(initial.boardId);
    }
  }, [boards, buildInitialRightPane, fetchFullBoard, findPostById, rightPane]);

  useEffect(() => {
    setConnections({ followers: [], following: [] });
    setConnectionsLoading(false);
    setConnectionsError("");
    setConnectionsLoadedKey("");
    setConnectionsQuery("");
    setConnectionFollowBusyIds(new Set());
  }, [connectionsKey]);

  useEffect(() => {
    if (!boards.length) {
      setBoardRemoveMode(false);
      setBoardEditMode(false);
    }
  }, [boards.length]);

  useEffect(() => {
    if (rightPane?.type !== "board" || !rightPane?.boardId) return;
    fetchFullBoard(rightPane.boardId);
  }, [rightPane?.type, rightPane?.boardId, fetchFullBoard, routeState?.boardMutationNonce]);

  useEffect(() => {
    if (privateLocked) {
      setConnections({ followers: [], following: [] });
      return;
    }
    if (rightPane?.type !== "connections") return;
    if (connectionsLoadedKey === connectionsKey || connectionsLoading) return;
    fetchConnections();
  }, [rightPane?.type, connectionsLoadedKey, connectionsKey, connectionsLoading, fetchConnections, privateLocked]);

  const [showCaptionOverlay, setShowCaptionOverlay] = useState(true);
  const useTabletRouteNavigation = tabletRouteSection === "profile";
  const routeReadOnly =
    !!effectiveProfileActions ||
    (profileSubAccId != null &&
      selfSubAccId != null &&
      String(profileSubAccId) !== String(selfSubAccId));

  const openBoardOnRight = (boardId) => {
    if (!boardId) return;
    if (useTabletRouteNavigation) {
      const board = findBoardById(boardId);
      emitIntent({
        type: "OPEN_AESTHETIC_TABLET_BOARD",
        from: "AestheticProfileExpandedBlock",
        payload: {
          boardId,
          boardTitle: board?.title || board?.name || "Board",
          board,
          items: Array.isArray(board?.items) ? board.items : [],
          originProfileSubAccId: profileSubAccId || identity?.subAccId || null,
          readOnly: routeReadOnly,
          profileIdentity: identity,
        },
      });
      return;
    }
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
    const seedItem = normalizeSeedPost(opts.seedItem, postId);
    if (useTabletRouteNavigation) {
      emitIntent({
        type: "OPEN_AESTHETIC_TABLET_VIEWER",
        from: "AestheticProfileExpandedBlock",
        payload: {
          section: "profile",
          source: opts.source || "profile",
          startPostId: seedItem?.id ?? postId,
          items: Array.isArray(opts.items) ? opts.items : (seedItem ? [seedItem] : []),
          identity,
          readOnly: routeReadOnly,
          fromBoardId: opts.fromBoardId || null,
        },
      });
      return;
    }
    setRightPane({
      type: "post",
      postId: seedItem?.id ?? postId,
      source: opts.source || "profile",
      fromBoardId: opts.fromBoardId || null,
      seedItem: seedItem || null,
    });
  };

  const openConnectionsOnRight = useCallback((mode) => {
    const safeMode = mode === "following" ? "following" : "followers";
    setConnectionsQuery("");
    setRightPane({ type: "connections", mode: safeMode });
  }, []);

  const openConnectionAsFullProfile = useCallback((user, mode) => {
    if (!user?.id) return;
    const targetId = String(user.id);
    if (profileSubAccId != null && String(profileSubAccId) === targetId) return;

    const safeMode = mode === "following" ? "following" : "followers";
    setConnectionReturnStack((prev) => [
      ...prev,
      {
        subAccId: profileSubAccId,
        pane: { type: "connections", mode: safeMode },
        query: connectionsQuery,
      },
    ]);

    setProfileOverrideSubAccId(targetId);
    setConnectionsQuery("");
    setFetchedBoards(null);
    setFetchedPosts(null);
    setFullBoardCache({});
    setRightPane({ type: "empty" });
    setLeftTab("posts");
  }, [connectionsQuery, profileSubAccId]);

  const backToConnectionList = useCallback(() => {
    if (!connectionReturnStack.length) return;
    const restore = connectionReturnStack[connectionReturnStack.length - 1] || null;
    const parentSubAccId =
      subAccId != null && String(subAccId) !== "me"
        ? String(subAccId)
        : null;
    const restoreSubAccId =
      restore?.subAccId != null && String(restore.subAccId).trim() !== ""
        ? String(restore.subAccId)
        : parentSubAccId;

    setConnectionReturnStack((prev) => prev.slice(0, -1));
    if (restoreSubAccId && parentSubAccId && restoreSubAccId !== parentSubAccId) {
      setProfileOverrideSubAccId(restoreSubAccId);
    } else {
      setProfileOverrideSubAccId(null);
    }

    setConnectionsQuery(String(restore?.query || ""));
    setFetchedBoards(null);
    setFetchedPosts(null);
    setFullBoardCache({});
    setRightPane(
      restore?.pane?.type === "connections"
        ? {
            type: "connections",
            mode: restore.pane.mode === "following" ? "following" : "followers",
          }
        : { type: "connections", mode: "followers" }
    );
  }, [connectionReturnStack, subAccId]);

  const patchConnectionsForFollowResult = useCallback(
    (prevLists, { idKey, nextIsFollowing, nextRequestPending, followerCountOverride = null }) => {
      const patchList = (list, mode) =>
        (Array.isArray(list) ? list : [])
          .map((entry) => {
            if (String(entry?.id) !== idKey) return entry;
            const prevIsFollowing = !!entry?.isFollowing;
            const currentFollowers = Number(entry?.followersCount ?? 0);
            const followerDelta =
              prevIsFollowing === nextIsFollowing ? 0 : (nextIsFollowing ? 1 : -1);
            const resolvedFollowers = Number.isFinite(followerCountOverride)
              ? Math.max(0, Number(followerCountOverride))
              : Math.max(0, currentFollowers + followerDelta);
            return {
              ...entry,
              isFollowing: nextIsFollowing,
              requestPending: nextRequestPending,
              followersCount: resolvedFollowers,
            };
          })
          .filter(
            (entry) =>
              !(
                mode === "following" &&
                profileSubAccId != null &&
                selfSubAccId != null &&
                String(profileSubAccId) === String(selfSubAccId) &&
                !nextIsFollowing &&
                String(entry?.id) === idKey
              )
          );

      return {
        followers: patchList(prevLists?.followers || [], "followers"),
        following: patchList(prevLists?.following || [], "following"),
      };
    },
    [profileSubAccId, selfSubAccId]
  );

  const toggleFollowConnection = useCallback(async (targetSubAccId) => {
    const idKey = targetSubAccId != null ? String(targetSubAccId).trim() : "";
    if (!idKey || idKey === "me") return;
    if (selfSubAccId != null && idKey === String(selfSubAccId)) return;

    if (connectionFollowBusyIds.has(idKey)) return;

    const currentEntry =
      (connections?.following || []).find((entry) => String(entry?.id) === idKey) ||
      (connections?.followers || []).find((entry) => String(entry?.id) === idKey) ||
      null;
    const wasFollowing = !!currentEntry?.isFollowing;
    const isSelfProfile =
      profileSubAccId != null &&
      selfSubAccId != null &&
      String(profileSubAccId) === String(selfSubAccId);
    const isViewingTargetProfile = profileSubAccId != null && String(profileSubAccId) === idKey;
    const prevOwnFollowing = Number(userSubAccount?.acc_settings?.following_count ?? 0);
    const optimisticNextIsFollowing = wasFollowing
      ? false
      : (!currentEntry?.requestPending);
    const optimisticNextRequestPending = wasFollowing
      ? false
      : false;
    const optimisticFollowingDelta =
      wasFollowing === optimisticNextIsFollowing ? 0 : (optimisticNextIsFollowing ? 1 : -1);
    const prevConnections = connections;
    const prevRightPaneUser =
      rightPane?.type === "connectionProfile" && String(rightPane?.user?.id) === idKey
        ? rightPane.user
        : null;
    const prevIdentityCounters = identityCountersBySubAccId;

    setConnectionFollowBusyIds((prev) => new Set([...prev, idKey]));

    setConnections((prev) =>
      patchConnectionsForFollowResult(prev, {
        idKey,
        nextIsFollowing: optimisticNextIsFollowing,
        nextRequestPending: optimisticNextRequestPending,
      })
    );

    setRightPane((prev) => {
      if (prev?.type === "connectionProfile" && String(prev?.user?.id) === idKey) {
        const prevIsFollowing = !!prev?.user?.isFollowing;
        const currentFollowers = Number(prev?.user?.followersCount ?? 0);
        const followerDelta =
          prevIsFollowing === optimisticNextIsFollowing ? 0 : (optimisticNextIsFollowing ? 1 : -1);
        return {
          ...prev,
          user: {
            ...prev.user,
            isFollowing: optimisticNextIsFollowing,
            requestPending: optimisticNextRequestPending,
            followersCount: Math.max(0, currentFollowers + followerDelta),
          },
        };
      }
      return prev;
    });

    if (isSelfProfile && optimisticFollowingDelta !== 0) {
      const selfKey = String(profileSubAccId);
      setIdentityCountersBySubAccId((prev) => {
        const prevForKey = prev?.[selfKey] || {};
        const baseFollowing =
          Number(
            prevForKey?.followingCount ??
            (Array.isArray(connections?.following) ? connections.following.length : null) ??
            identity?.followingCount ??
            0
          ) || 0;
        return {
          ...prev,
          [selfKey]: {
            ...prevForKey,
            followingCount: Math.max(0, baseFollowing + optimisticFollowingDelta),
          },
        };
      });
      patchUserSubAccount?.((prev) => {
        const acc = prev?.acc_settings || {};
        const currentFollowing = Number(acc?.following_count ?? 0);
        return {
          ...prev,
          acc_settings: {
            ...acc,
            following_count: Math.max(0, currentFollowing + optimisticFollowingDelta),
          },
        };
      });
    }

    let nextIsFollowing = null;
    let nextRequestPending = null;
    try {
      const res = await axios.post("/verses/users/follow/toggle", {
        verseType,
        verseId,
        targetSubAccId: idKey,
      });

      nextIsFollowing = !!res.data?.isFollowing;
      nextRequestPending = !!res.data?.requestPending;
      const serverUserFollowers = Number(
        res?.data?.user?.acc_settings?.followers_count
      );
      const serverMeFollowing = Number(
        res?.data?.me?.acc_settings?.following_count
      );
      const serverFollowDelta =
        wasFollowing === nextIsFollowing ? 0 : (nextIsFollowing ? 1 : -1);
      const correctionFollowingDelta = serverFollowDelta - optimisticFollowingDelta;

      setConnections((prev) => {
        return patchConnectionsForFollowResult(prev, {
          idKey,
          nextIsFollowing,
          nextRequestPending,
          followerCountOverride: Number.isFinite(serverUserFollowers)
            ? serverUserFollowers
            : null,
        });
      });

      setRightPane((prev) => {
        if (prev?.type === "connectionProfile" && String(prev?.user?.id) === idKey) {
          const prevIsFollowing = !!prev?.user?.isFollowing;
          const currentFollowers = Number(prev?.user?.followersCount ?? 0);
          const followerDelta =
            prevIsFollowing === nextIsFollowing ? 0 : (nextIsFollowing ? 1 : -1);
          const resolvedFollowers = Number.isFinite(serverUserFollowers)
            ? Math.max(0, serverUserFollowers)
            : Math.max(0, currentFollowers + followerDelta);
          return {
            ...prev,
            user: {
              ...prev.user,
              isFollowing: nextIsFollowing,
              requestPending: nextRequestPending,
              followersCount: resolvedFollowers,
            },
          };
        }
        return prev;
      });

      if (profileSubAccId != null) {
        const currentKey = String(profileSubAccId);
        if (isSelfProfile) {
          setIdentityCountersBySubAccId((prev) => {
            const prevForKey = prev?.[currentKey] || {};
            const baseFollowing =
              Number(
                prevForKey?.followingCount ??
                (Array.isArray(connections?.following) ? connections.following.length : null) ??
                identity?.followingCount ??
                0
              ) || 0;
            const followDelta =
              wasFollowing === nextIsFollowing ? 0 : (nextIsFollowing ? 1 : -1);
            const resolvedFollowing = Number.isFinite(serverMeFollowing)
              ? Math.max(0, serverMeFollowing)
              : Math.max(0, baseFollowing + followDelta);
            return {
              ...prev,
              [currentKey]: {
                ...prevForKey,
                followingCount: resolvedFollowing,
              },
            };
          });

          if (Number.isFinite(serverMeFollowing)) {
            patchUserSubAccount?.((prev) => {
              const acc = prev?.acc_settings || {};
              return {
                ...prev,
                acc_settings: {
                  ...acc,
                  following_count: Math.max(0, serverMeFollowing),
                },
              };
            });
          } else if (correctionFollowingDelta !== 0) {
            patchUserSubAccount?.((prev) => {
              const acc = prev?.acc_settings || {};
              const currentFollowing = Number(acc?.following_count ?? 0);
              return {
                ...prev,
                acc_settings: {
                  ...acc,
                  following_count: Math.max(0, currentFollowing + correctionFollowingDelta),
                },
              };
            });
          }
        }

        if (isViewingTargetProfile) {
          setIdentityCountersBySubAccId((prev) => {
            const prevForKey = prev?.[currentKey] || {};
            const baseFollowers =
              Number(
                prevForKey?.followersCount ??
                (Array.isArray(connections?.followers) ? connections.followers.length : null) ??
                identity?.followersCount ??
                0
              ) || 0;
            const followerDelta =
              wasFollowing === nextIsFollowing ? 0 : (nextIsFollowing ? 1 : -1);
            const resolvedFollowers = Number.isFinite(serverUserFollowers)
              ? Math.max(0, serverUserFollowers)
              : Math.max(0, baseFollowers + followerDelta);
            return {
              ...prev,
              [currentKey]: {
                ...prevForKey,
                followersCount: resolvedFollowers,
              },
            };
          });
        }
      }

      // Hard re-sync in background so list totals/counters always converge to backend truth.
      fetchConnections().catch((syncErr) => {
        console.error("[AestheticProfileExpandedBlock] toggleFollowConnection sync failed", syncErr);
      });
    } catch (err) {
      console.error("[AestheticProfileExpandedBlock] toggleFollowConnection failed", err);
      setConnections(prevConnections);
      if (prevRightPaneUser) {
        setRightPane((prev) =>
          prev?.type === "connectionProfile" && String(prev?.user?.id) === idKey
            ? { ...prev, user: prevRightPaneUser }
            : prev
        );
      }
      setIdentityCountersBySubAccId(prevIdentityCounters);
      if (isSelfProfile) {
        patchUserSubAccount?.((prev) => {
          const acc = prev?.acc_settings || {};
          return {
            ...prev,
            acc_settings: {
              ...acc,
              following_count: Math.max(0, prevOwnFollowing),
            },
          };
        });
      }
    } finally {
      setConnectionFollowBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(idKey);
        return next;
      });
    }
  }, [
    connectionFollowBusyIds,
    connections,
    identity?.followersCount,
    identity?.followingCount,
    identityCountersBySubAccId,
    patchUserSubAccount,
    patchConnectionsForFollowResult,
    fetchConnections,
    profileSubAccId,
    rightPane,
    selfSubAccId,
    userSubAccount?.acc_settings?.following_count,
    verseId,
    verseType,
  ]);

  const activeBoard = useMemo(() => {
    if (rightPane?.type !== "board") return null;
    return findBoardById(rightPane.boardId);
  }, [findBoardById, rightPane]);

  const activePost = useMemo(() => {
    if (rightPane?.type !== "post") return null;
    const found = findPostById(rightPane.postId);
    if (found) return found;
    return normalizeSeedPost(rightPane?.seedItem, rightPane?.postId);
  }, [findPostById, normalizeSeedPost, rightPane]);

  const activeConnectionsMode = rightPane?.type === "connections"
    ? (rightPane?.mode === "following" ? "following" : "followers")
    : null;

  const filteredConnections = useMemo(() => {
    if (!activeConnectionsMode) return [];
    const list = Array.isArray(connections?.[activeConnectionsMode])
      ? connections[activeConnectionsMode]
      : [];

    const q = String(connectionsQuery || "").trim().toLowerCase();
    if (!q) return list;

    return list.filter((entry) => {
      const name = String(entry?.displayName || "").toLowerCase();
      const username = String(entry?.username || "").toLowerCase();
      return name.includes(q) || username.includes(q);
    });
  }, [activeConnectionsMode, connections, connectionsQuery]);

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
        verseType,
        verseId,
      },
    });
  };

  return (
    <div className={["aprofX2", rootClassName].filter(Boolean).join(" ")}>
      <div className="aprofX2__topbar">
        <div className="aprofX2__titleWrap">
          <div className="aprofX2__title">
            {titleOverride || (identity?.displayName ? `${identity.displayName}'s Profile` : "Profile")}
          </div>
          {isPrivateAccount ? (
            <div className="aprofX2__privateBadge" title="Private account">
              <PrivateI size={13} />
              <span>private</span>
            </div>
          ) : null}
        </div>

        <div className="aprofX2__topActions">
          {hasConnectionReturn ? (
            <button
              type="button"
              className="aprofX2__iconBtn aprofX2__iconBtn--wide"
              onClick={backToConnectionList}
              aria-label="Back to list"
              title="Back to list"
            >
              <span className="v-nav-ic" aria-hidden="true">
                <Back size={16} />
              </span>
              <span className="aprofX2__iconBtnLabel">Back to list</span>
            </button>
          ) : null}

          {showCloseButton ? (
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
          ) : null}
        </div>
      </div>

      <div className="aprofX2__split">
        {/* LEFT REGION */}
        <aside className="aprofX2__left">
          <div className="aprofX2__leftScroll">
            <ProfileHeaderCard
              identity={identity}
              postsCount={postsTotal != null ? postsTotal : posts.length}
              profileActions={effectiveProfileActions}
              onOpenFollowers={
                privateLocked ? null : () => openConnectionsOnRight("followers")
              }
              onOpenFollowing={
                privateLocked ? null : () => openConnectionsOnRight("following")
              }
            />
            {privateLocked ? (
              <PrivateAccessPane />
            ) : (
              <>
                <BoardsCarouselCard
                  apiBase={API_BASE}
                  title={boardsTitle}
                  emptyHint={boardsEmptyHint}
                  boards={boards}
                  onOpenBoard={openBoardOnRight}
                  removeMode={boardRemoveMode}
                  editMode={boardEditMode}
                  deletingBoardIds={deletingBoardIds}
                  onEnableRemoveMode={() => { setBoardRemoveMode(true); setBoardEditMode(false); }}
                  onDisableRemoveMode={() => setBoardRemoveMode(false)}
                  onEnableEditMode={() => { setBoardEditMode(true); setBoardRemoveMode(false); }}
                  onDisableEditMode={() => {
                    setBoardEditMode(false);
                    setRightPane((prev) => prev?.type === "editBoard" ? { type: "empty" } : prev);
                  }}
                  onDeleteBoard={deleteBoardFromCarousel}
                  onEditBoard={(b) => {
                    setRightPane({ type: "editBoard", board: b });
                  }}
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
                    badgeState={identity}
                    onOpenItem={(item) =>
                      openPostOnRight(item?.id, { source: "profile", seedItem: item, items: leftList })
                    }
                  />
                  {postsTabActive && postsHasMore ? (
                    <div ref={loadMoreSentinelRef} className="aprofX2__loadMore" aria-hidden="true" />
                  ) : null}
                </div>
              </>
            )}
          </div>
        </aside>

        {/* RIGHT REGION */}
        <main className="aprofX2__right">
          <div className="aprofX2__rightScroll">
            {privateLocked ? <PrivateAccessPane /> : null}

            {!privateLocked && rightPane?.type === "board" ? (
              <SharedBoardFocusPane
                apiBase={API_BASE}
                board={activeBoard}
                onShare={(board) => emitIntent({
                  type: "SHARE_BOARD",
                  from: "AestheticProfileExpandedBlock",
                  payload: {
                    boardId: board?.id,
                    boardTitle: board?.name || board?.title || "Board",
                    board,
                    verseType,
                  },
                })}
                removeMode={removeModeForBoard === String(activeBoard?.id)}
                removingIds={removingIds}
                onEnterRemoveMode={() => enterRemoveMode(activeBoard?.id)}
                onExitRemoveMode={exitRemoveMode}
                onRemoveItem={(postId) => removeItemFromBoard(activeBoard?.id, postId)}
                onOpenBoardItem={(boardItem) => {
                  const postId = getBoardItemPostId(boardItem);
                  if (!postId) return;
                  openPostOnRight(postId, {
                    source: "board",
                    fromBoardId: activeBoard?.id,
                    seedItem: boardItem,
                  });
                }}
              />
            ) : null}

            {!privateLocked && rightPane?.type === "post" ? (
              <SharedPostViewerPane
                apiBase={API_BASE}
                item={activePost}
                identity={identity}
                viewerUserId={authUser?.id}
                viewerSubAccId={userSubAccount?.id}
                viewerUsername={ownIdentity?.username}
                verseType={verseType}
                verseId={verseId}
                onShare={(post) => emitIntent({
                  type: "SHARE_POST",
                  from: "AestheticProfileExpandedBlock",
                  payload: {
                    postId: post?.id,
                    post,
                    verseType,
                  },
                })}
                showCaptionOverlay={showCaptionOverlay}
                onToggleCaption={() => setShowCaptionOverlay((v) => !v)}
                showBack={!!canBackToBoard}
                onBack={canBackToBoard ? () => openBoardOnRight(rightPane.fromBoardId) : null}
                showGoToPost={!!rightIsBoardPost}
                onGoToPost={rightIsBoardPost ? goToPostFocus : null}
              />
            ) : null}

            {!privateLocked && rightPane?.type === "connections" ? (
              <ConnectionsPane
                apiBase={API_BASE}
                ownerIdentity={identity}
                mode={activeConnectionsMode}
                items={filteredConnections}
                totalCount={Array.isArray(connections?.[activeConnectionsMode]) ? connections[activeConnectionsMode].length : 0}
                loading={connectionsLoading}
                error={connectionsError}
                query={connectionsQuery}
                selfSubAccId={selfSubAccId}
                followBusyIds={connectionFollowBusyIds}
                onQueryChange={setConnectionsQuery}
                onRefresh={fetchConnections}
                onSelectUser={(entry) => openConnectionAsFullProfile(entry, activeConnectionsMode)}
                onToggleFollow={toggleFollowConnection}
              />
            ) : null}

            {!privateLocked && rightPane?.type === "connectionProfile" ? (
              <ConnectionProfilePane
                apiBase={API_BASE}
                ownerIdentity={identity}
                mode={rightPane?.mode}
                user={rightPane?.user}
                selfSubAccId={selfSubAccId}
                followBusyIds={connectionFollowBusyIds}
                onBack={() => setRightPane({ type: "connections", mode: rightPane?.mode === "following" ? "following" : "followers" })}
                onToggleFollow={toggleFollowConnection}
                onOpenOverlay={(subAccId) => emitIntent({
                  type: "OPEN_USER_OVERLAY",
                  from: "AestheticProfileExpandedBlock",
                  payload: { subAccId, verseType, verseId },
                })}
              />
            ) : null}

            {!privateLocked && rightPane?.type === "editBoard" ? (
              <div className="aprofX2__editBoardPane">
                <BoardCreationBlock
                  verseType={verseType}
                  verseId={verseId}
                  editBoard={rightPane.board}
                  onSaved={(updated) => {
                    // Update boards list with the new data
                    if (updated) {
                      setBoards((prev) =>
                        sortBoardsPrivateFirst(
                          prev.map((b) =>
                            String(b?.id) === String(updated.id || updated.boardId)
                              ? { ...b, ...updated }
                              : b
                          )
                        )
                      );
                      setFullBoardCache((prev) => {
                        const key = String(updated.id || updated.boardId);
                        if (!prev[key]) return prev;
                        return { ...prev, [key]: { ...prev[key], ...updated } };
                      });
                    }
                    setBoardEditMode(false);
                    setRightPane({ type: "empty" });
                  }}
                />
              </div>
            ) : null}

            {!privateLocked && rightPane?.type === "empty" ? (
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

function PrivateAccessPane() {
  return (
    <div className="aprofX2__privateState">
      <div className="aprofX2__privateStateIcon" aria-hidden="true">
        <PrivateI size={16} />
      </div>
      <div className="aprofX2__privateStateTitle">Account is private</div>
      <div className="aprofX2__privateStateText">
        Follow each other to unlock posts, boards, followers, and following.
      </div>
    </div>
  );
}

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

function ProfileHeaderCard({
  identity,
  postsCount = null,
  profileActions = null,
  onOpenFollowers = null,
  onOpenFollowing = null,
}) {
  return (
    <section className=" aprofX2__card aprofX2__profileCard">
      <div
        className="aprofX2__banner"
        style={identity?.bannerStyle}
      >
        <div className="aprofX2__bannerShade" />
        <div className="aprofX2__pfpRing">
          <div className="aprofX2__pfp">
            <img
              src={normalizeAvatarSource(identity?.pfpUrl || "")}
              alt=""
              style={identity?.pfpUrl ? identity?.pfpStyle : undefined}
            />
          </div>
        </div>
      </div>

      <div className="aprofX2__meta">
        <div className="aprofX2__display">{identity?.displayName || "Unnamed"}</div>
        <div className="aprofX2__user">
          <UsernameWithBadge
            username={identity?.username}
            badgeState={identity}
            {...AESTHETIC_EXPANDED_BADGE_PROPS}
          />
        </div>
        {identity?.bio ? <div className="aprofX2__bio">{identity.bio}</div> : null}

        <div className="aprofX2__stats">
          <div className="aprofX2__stat">
            <span className="aprofX2__statNum">{formatCount(postsCount)}</span>
            <span className="aprofX2__statLbl">Posts</span>
          </div>
          <div
            className={`aprofX2__stat ${onOpenFollowers ? "is-clickable" : ""}`}
            onClick={onOpenFollowers || undefined}
            onKeyDown={(e) => {
              if (!onOpenFollowers) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpenFollowers();
              }
            }}
            role={onOpenFollowers ? "button" : undefined}
            tabIndex={onOpenFollowers ? 0 : undefined}
            title={onOpenFollowers ? "View followers" : undefined}
          >
            <span className="aprofX2__statNum">{formatCount(identity?.followersCount)}</span>
            <span className="aprofX2__statLbl">Followers</span>
          </div>
          <div
            className={`aprofX2__stat ${onOpenFollowing ? "is-clickable" : ""}`}
            onClick={onOpenFollowing || undefined}
            onKeyDown={(e) => {
              if (!onOpenFollowing) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpenFollowing();
              }
            }}
            role={onOpenFollowing ? "button" : undefined}
            tabIndex={onOpenFollowing ? 0 : undefined}
            title={onOpenFollowing ? "View following" : undefined}
          >
            <span className="aprofX2__statNum">{formatCount(identity?.followingCount)}</span>
            <span className="aprofX2__statLbl">Following</span>
          </div>
        </div>
        {profileActions}
      </div>
    </section>
  );
}

function ConnectionsPane({
  apiBase,
  ownerIdentity,
  mode = "followers",
  items = [],
  totalCount = 0,
  loading = false,
  error = "",
  query = "",
  selfSubAccId = null,
  followBusyIds,
  onQueryChange,
  onRefresh,
  onSelectUser,
  onToggleFollow,
}) {
  const safeMode = mode === "following" ? "following" : "followers";
  const headingName = ownerIdentity?.displayName || ownerIdentity?.username || "User";
  const title = `${headingName}'s ${safeMode}`;

  return (
    <section className="aprofX2__pane aprofX2__connectionsPane">
      <div className="aprofX2__paneHead">
        <div>
          <div className="aprofX2__paneEyebrow">{safeMode === "followers" ? "Followers" : "Following"}</div>
          <div className="aprofX2__paneTitle">{title}</div>
        </div>
        <div className="aprofX2__paneMeta">
          <span>{totalCount} total</span>
          <button
            type="button"
            className="aprofX2__removeModeBtn"
            onClick={onRefresh}
            disabled={loading}
          >
            Refresh
          </button>
        </div>
      </div>

      <div className="aprofX2__connectionsSearchWrap">
        <input
          className="aprofX2__connectionsSearch"
          value={query}
          placeholder={`Search ${safeMode}`}
          onChange={(e) => onQueryChange?.(e.target.value)}
        />
      </div>

      <div className="aprofX2__connectionsList">
        {loading ? <LoadingState compact className="aprofX2__hint" /> : null}
        {!loading && error ? <div className="aprofX2__hint">{error}</div> : null}
        {!loading && !error && !items.length ? (
          <div className="aprofX2__hint">
            {query.trim()
              ? `No ${safeMode} match that search yet.`
              : `No ${safeMode} yet.`}
          </div>
        ) : null}

        {!loading && !error && items.map((entry) => {
          const id = String(entry?.id || "");
          const banner = safeUrl(apiBase, pickBanner(entry));
          const pfp = safeUrl(apiBase, pickPfp(entry));
          const isSelf = selfSubAccId != null && String(selfSubAccId) === id;
          const busy = !!followBusyIds?.has(id);

          return (
            <div
              key={`conn-${id}`}
              className="aprofX2__connectionRow"
              style={banner ? { backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0.72), rgba(0,0,0,0.82)), url(${banner})` } : undefined}
              role="button"
              tabIndex={0}
              onClick={() => onSelectUser?.(entry)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectUser?.(entry);
                }
              }}
              title="Open profile"
            >
              <div className="aprofX2__connectionAvatar">
                {pfp ? <img src={pfp} alt="" /> : <span>{(entry?.displayName || "?")[0]}</span>}
              </div>

              <div className="aprofX2__connectionMeta">
                <div className="aprofX2__connectionIdentityLine">
                  <span className="aprofX2__connectionDisplay">{entry?.displayName || "Unnamed"}</span>
                  <span className="aprofX2__connectionUser">
                    <UsernameWithBadge
                      username={entry?.username || "user"}
                      badgeState={entry}
                      {...AESTHETIC_EXPANDED_BADGE_PROPS}
                    />
                  </span>
                </div>
                <div className="aprofX2__connectionStatsLine">
                  <span>{formatCount(entry?.followersCount)} followers</span>
                  <span className="aprofX2__connectionStatsDot">•</span>
                  <span>{formatCount(entry?.followingCount)} following</span>
                </div>
              </div>

              {!isSelf ? (
                <button
                  type="button"
                  className={`aprofX2__connectionFollowBtn ${entry?.isFollowing || entry?.requestPending ? "" : "is-primary"}`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onToggleFollow?.(entry?.id);
                  }}
                  disabled={busy}
                >
                  {busy
                    ? "…"
                    : entry?.isFollowing
                  ? "Unfollow"
                  : entry?.requestPending
                    ? "Access request sent"
                    : "Follow"}
                </button>
              ) : (
                <span className="aprofX2__connectionSelf">You</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function ConnectionProfilePane({
  apiBase,
  ownerIdentity,
  mode = "followers",
  user = null,
  selfSubAccId = null,
  followBusyIds,
  onBack,
  onToggleFollow,
  onOpenOverlay,
}) {
  if (!user?.id) {
    return (
      <div className="aprofX2__empty">
        <div className="aprofX2__emptyTitle">User unavailable</div>
      </div>
    );
  }

  const id = String(user.id);
  const isSelf = selfSubAccId != null && String(selfSubAccId) === id;
  const busy = !!followBusyIds?.has(id);
  const banner = safeUrl(apiBase, pickBanner(user));
  const pfp = safeUrl(apiBase, pickPfp(user));
  const headingName = ownerIdentity?.displayName || ownerIdentity?.username || "User";
  const safeMode = mode === "following" ? "following" : "followers";

  return (
    <section className="aprofX2__pane aprofX2__connectionProfilePane">
      <div className="aprofX2__paneHead">
        <div>
          <div className="aprofX2__paneEyebrow">{headingName}'s {safeMode}</div>
          <div className="aprofX2__paneTitle">{user?.displayName || "Unnamed"}</div>
        </div>
        <div className="aprofX2__paneActions">
          <button
            type="button"
            className="aprofX2__actionBtn"
            onClick={onBack}
          >
            Back to list
          </button>
        </div>
      </div>

      <div className="aprofX2__connectionProfileCard">
        <div
          className="aprofX2__connectionProfileBanner"
          style={banner ? { backgroundImage: `url(${banner})` } : undefined}
        >
          <div className="aprofX2__connectionProfileShade" />
          <div className="aprofX2__connectionProfilePfp">
            <img src={normalizeAvatarSource(pfp || "")} alt="" />
          </div>
        </div>

        <div className="aprofX2__connectionProfileBody">
          <div className="aprofX2__connectionProfileDisplay">{user?.displayName || "Unnamed"}</div>
          <div className="aprofX2__connectionProfileUser">
            <UsernameWithBadge
              username={user?.username || "user"}
              badgeState={user}
              {...AESTHETIC_EXPANDED_BADGE_PROPS}
            />
          </div>
          {user?.bio ? <div className="aprofX2__connectionProfileBio">{user.bio}</div> : null}

          <div className="aprofX2__connectionProfileStats">
            <span>{formatCount(user?.followersCount)} followers</span>
            <span>{formatCount(user?.followingCount)} following</span>
          </div>

          <div className="aprofX2__connectionProfileActions">
            {!isSelf ? (
              <button
                type="button"
                className={`aprofX2__actionBtn ${user?.isFollowing || user?.requestPending ? "" : "is-primary"}`}
                onClick={() => onToggleFollow?.(user?.id)}
                disabled={busy}
              >
                {busy
                  ? "…"
                  : user?.isFollowing
                  ? "Unfollow"
                  : user?.requestPending
                  ? "Access request sent"
                  : "Follow"}
              </button>
            ) : null}
            <button
              type="button"
              className="aprofX2__actionBtn"
              onClick={() => onOpenOverlay?.(user?.id)}
            >
              Open profile
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function BoardsCarouselCard({
  title = "Boards",
  emptyHint = "No boards yet.",
  boards = [],
  apiBase,
  onOpenBoard,
  removeMode = false,
  editMode = false,
  deletingBoardIds,
  onEnableRemoveMode,
  onDisableRemoveMode,
  onEnableEditMode,
  onDisableEditMode,
  onDeleteBoard,
  onEditBoard,
}) {
  const anyMode = removeMode || editMode;
  const loadingEmptyHint = /^loading/i.test(String(emptyHint || "").trim());

  return (
    <section className="aprofX2__card aprofX2__card1">
      <div className="aprofX2__sectionHead">
        <div className="aprofX2__sectionTitle">{title}</div>
        {boards.length ? (
          <div className="aprofX2__sectionHeadActions">
            {!anyMode ? (
              <>
                <button
                  type="button"
                  className="aprofX2__removeModeBtn"
                  onClick={onEnableEditMode}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="aprofX2__removeModeBtn"
                  onClick={onEnableRemoveMode}
                >
                  Delete
                </button>
              </>
            ) : (
              <button
                type="button"
                className="aprofX2__removeModeBtn is-done"
                onClick={editMode ? onDisableEditMode : onDisableRemoveMode}
              >
                Done
              </button>
            )}
          </div>
        ) : null}
      </div>

      {!boards.length ? (
        loadingEmptyHint ? <LoadingState compact className="aprofX2__hint" /> : <div className="aprofX2__hint">{emptyHint}</div>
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
            const isPrivateBoard = isBoardPrivate(b);
            const key = String(b?.id);
            const deleting = deletingBoardIds?.has(key);

            return (
              <div key={b.id} className="aprofX2__boardCardWrap">
                <button
                  type="button"
                  className={`aprofX2__boardCard${removeMode ? " is-remove-mode" : ""}${editMode ? " is-edit-mode" : ""}`}
                  style={cover ? { backgroundImage: `url(${cover})` } : undefined}
                  onClick={
                    editMode
                      ? () => onEditBoard?.(b)
                      : !removeMode
                      ? () => onOpenBoard?.(b.id)
                      : undefined
                  }
                  title={
                    editMode
                      ? `Edit "${b?.name || "Board"}"`
                      : !removeMode
                      ? (b?.name || "Board")
                      : undefined
                  }
                >
                  <div className="aprofX2__boardShade" />
                  {isPrivateBoard ? (
                    <span
                      className="aprofX2__boardPrivateBadge"
                      style={anyMode ? { right: "34px" } : undefined}
                      title="Private board"
                    >
                      <PrivateI size={14} />
                    </span>
                  ) : null}
                  <div className="aprofX2__boardOverlay">
                    <div className="aprofX2__boardName">{b?.name || "Untitled"}</div>
                    <div className="aprofX2__boardCount">{count}</div>
                  </div>
                  {editMode ? (
                    <div className="aprofX2__boardEditHint">✎</div>
                  ) : null}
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

function CompactFeedGrid({ items = [], apiBase, username, badgeState = null, onOpenItem }) {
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
              <div className="aprofX2__compactTop">
                <UsernameWithBadge
                  username={username}
                  badgeState={badgeState}
                  {...AESTHETIC_EXPANDED_BADGE_PROPS}
                />
              </div>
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
              <UsernameWithBadge
                username={username}
                badgeState={badgeState}
                {...AESTHETIC_EXPANDED_BADGE_PROPS}
              />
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
  verseId = null,
  showCaptionOverlay,
  onToggleCaption,
  showBack,
  onBack,
  showGoToPost,
  onGoToPost,
}) {
  const COMMENT_TOGGLE_ANIM_MS = 240;
  const [likedByMe, setLikedByMe] = useState(getLikedByMe(item));
  const [counts, setCounts] = useState(() => getItemCounts(item));
  const [resolvedItem, setResolvedItem] = useState(item);
  const [mediaIdx, setMediaIdx] = useState(0);
  const [liking, setLiking] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsMounted, setCommentsMounted] = useState(false);
  const commentsAnchorRef = useRef(null);
  const commentScrollHostRef = useRef(null);
  const commentScrollBeforeOpenRef = useRef(0);
  const commentsCloseInitRef = useRef(false);
  const commentStickBottomUntilRef = useRef(0);

  const getCommentScrollHost = useCallback(() => {
    const existing = commentScrollHostRef.current;
    if (existing && existing.isConnected) return existing;

    const anchor = commentsAnchorRef.current;
    if (!anchor) return null;

    const host = anchor.closest(".aprofX2__rightScroll");
    commentScrollHostRef.current = host || null;
    return commentScrollHostRef.current;
  }, []);

  useEffect(() => {
    setResolvedItem(item);
    setLikedByMe(getLikedByMe(item));
    setCounts(getItemCounts(item));
    setCommentsOpen(false);
    setLiking(false);
  }, [item]);

  useEffect(() => {
    if (!item?.id) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await axios.get("/verses/feed/item", {
          params: { verseType, verseId, postId: item.id, relatedLimit: 0 },
        });

        const payloadPost =
          res.data?.post ||
          res.data?.item?.post ||
          res.data?.item ||
          null;

        if (!payloadPost || cancelled) return;

        setResolvedItem((prev) => ({ ...(prev || {}), ...payloadPost }));
        setLikedByMe(getLikedByMe(payloadPost));
        setCounts((prev) => ({
          ...prev,
          ...getItemCounts(payloadPost),
        }));
      } catch (err) {
        // Keep optimistic/local state if detail fetch fails.
        console.error("[AestheticProfileExpanded] rehydrate post like state failed", err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [item?.id, verseId, verseType]);

  useEffect(() => {
    if (!(commentsOpen && commentsMounted)) return;

    const host = getCommentScrollHost();
    const anchor = commentsAnchorRef.current;
    if (!host || !anchor) return;

    commentStickBottomUntilRef.current = Date.now() + COMMENT_TOGGLE_ANIM_MS + 900;

    const stickToBottom = (behavior = "auto") => {
      host.scrollTo({ top: host.scrollHeight, behavior });
    };

    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      stickToBottom("smooth");
    });
    raf2 = requestAnimationFrame(() => {
      requestAnimationFrame(() => stickToBottom("auto"));
    });

    const t1 = setTimeout(() => stickToBottom("auto"), COMMENT_TOGGLE_ANIM_MS + 50);
    const t2 = setTimeout(() => stickToBottom("auto"), COMMENT_TOGGLE_ANIM_MS + 260);

    let resizeObserver = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        if (Date.now() > commentStickBottomUntilRef.current) return;
        stickToBottom("auto");
      });
      resizeObserver.observe(anchor);
    }

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(t1);
      clearTimeout(t2);
      resizeObserver?.disconnect();
    };
  }, [commentsOpen, commentsMounted, getCommentScrollHost, COMMENT_TOGGLE_ANIM_MS]);

  useEffect(() => {
    if (commentsOpen) {
      setCommentsMounted(true);
      return;
    }

    const timer = setTimeout(() => {
      setCommentsMounted(false);
    }, COMMENT_TOGGLE_ANIM_MS);

    return () => clearTimeout(timer);
  }, [commentsOpen]);

  useEffect(() => {
    if (!commentsCloseInitRef.current) {
      commentsCloseInitRef.current = true;
      return;
    }
    if (commentsOpen) return;

    const host = getCommentScrollHost();
    if (!host) return;

    const target = Number.isFinite(commentScrollBeforeOpenRef.current)
      ? Math.max(0, commentScrollBeforeOpenRef.current)
      : 0;
    const raf = requestAnimationFrame(() => {
      host.scrollTo({ top: target, behavior: "smooth" });
    });
    return () => cancelAnimationFrame(raf);
  }, [commentsOpen, getCommentScrollHost]);

  const handleToggleComments = useCallback(() => {
    setCommentsOpen((prev) => {
      if (!prev) {
        const host = getCommentScrollHost();
        if (host) commentScrollBeforeOpenRef.current = host.scrollTop;
      }
      return !prev;
    });
  }, [getCommentScrollHost]);

  if (!item) {
    return (
      <div className="aprofX2__empty">
        <div className="aprofX2__emptyTitle">Post not found</div>
      </div>
    );
  }

  const displayItem = resolvedItem || item;
  const mediaItems = itemMediaList(displayItem);
  const mediaCount = mediaItems.length;
  const isCarousel = mediaCount > 1;
  const clampedMediaIdx = Math.max(0, Math.min(mediaIdx, Math.max(0, mediaCount - 1)));
  const mediaIndexLabel = isCarousel ? `${clampedMediaIdx + 1}/${mediaCount}` : null;
  const caption = itemCaption(displayItem);

  const toggleLike = async () => {
    if (!displayItem?.id || liking) return;

    const prevLiked = likedByMe;
    const prevLikes = counts.likes;
    const optimisticLiked = !prevLiked;
    const optimisticLikes = Math.max(0, prevLikes + (optimisticLiked ? 1 : -1));

    setLikedByMe(optimisticLiked);
    setCounts((prev) => ({ ...prev, likes: optimisticLikes }));
    setLiking(true);

    try {
      const res = await axios.post(`/verses/posts/${displayItem.id}/like`, { verseType, verseId });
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
    <section className={`aprofX2__pane aprofX2__pane--post${commentsOpen ? " is-comments-open" : ""}`}>
      <div className="aprofX2__paneHead">
        <div className="aprofX2__postAuthor">
          <div className="aprofX2__postAuthorPfp">
            <img
              src={normalizeAvatarSource(identity?.pfpUrl || "")}
              alt=""
              style={identity?.pfpUrl ? identity?.pfpStyle : undefined}
            />
          </div>
          <div className="aprofX2__postAuthorMeta">
            <div className="aprofX2__postAuthorName">{identity?.displayName || "User"}</div>
            <div className="aprofX2__postAuthorUser">
              <UsernameWithBadge
                username={identity?.username}
                badgeState={identity}
                {...AESTHETIC_EXPANDED_BADGE_PROPS}
              />
            </div>
          </div>
        </div>

        <div className="aprofX2__paneActions">
          {showBack ? (
            <button type="button" className="aprofX2__actionBtn" onClick={onBack}>
              Back to post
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
        {mediaItems.length ? (
          <div className="aprofX2__viewerMediaWrap">
            <AprofX2MediaCarousel
              items={mediaItems}
              apiBase={apiBase}
              postId={displayItem?.id}
              className="aprofX2__carouselMedia"
              fillContainer
              showHud={isCarousel}
              showCount={false}
              onIndexChange={setMediaIdx}
            />

            {showCaptionOverlay && caption ? (
              <div className="aprofX2__viewerCaptionOverlay">
                <div className="aprofX2__viewerCaptionText">{caption}</div>
              </div>
            ) : null}

            {isCarousel ? (
              <div className="aprofX2__mediaTopOverlay">
                {mediaIndexLabel ? <span className="aprofX2__mediaCount">{mediaIndexLabel}</span> : null}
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
              <button
                type="button"
                className="aprofX2__captionToggle is-standalone"
                onClick={onToggleCaption}
                title={showCaptionOverlay ? "Hide caption overlay" : "Show caption overlay"}
              >
                {showCaptionOverlay ? <EyeOffI size={18} /> : <EyeI size={18} />}
              </button>
            )}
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
              onClick={handleToggleComments}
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

          <div
            className={`aprofX2__commentDropDownContain ${commentsOpen ? "is-open" : "is-closed"}`}
            ref={commentsAnchorRef}
          >
            <div className="aprofX2__commentDropDownInner">
              {commentsMounted ? (
                <>
                  <div className="aprofX2__commentDropDownTitle">Comments</div>
                  <PostCommentsDropdown
                    postId={displayItem?.id}
                    verseType={verseType}
                    apiBase={apiBase}
                    postOwnerSubAccId={
                      displayItem?.subAccId ??
                      displayItem?.subAccID ??
                      displayItem?.sub_acc_id ??
                      displayItem?.verse_subaccount_id ??
                      displayItem?.author?.id ??
                      identity?.subAccId
                    }
                    postOwnerUsername={
                      displayItem?.author?.username ||
                      displayItem?.username ||
                      identity?.username ||
                      null
                    }
                    onOptimisticAdd={() => setCounts((prev) => ({ ...prev, comments: prev.comments + 1 }))}
                    onOptimisticRollback={() => setCounts((prev) => ({ ...prev, comments: Math.max(0, prev.comments - 1) }))}
                  />
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function AprofX2MediaCarousel({
  items = [],
  apiBase = "",
  postId,
  fillContainer = false,
  showHud = true,
  showCount = true,
  className = "",
  onIndexChange,
}) {
  const viewportRef = useRef(null);
  const rafRef = useRef(null);
  const [idx, setIdx] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [mediaRatios, setMediaRatios] = useState({});

  const count = items.length;
  const clamp = useCallback((n) => Math.max(0, Math.min(count - 1, n)), [count]);

  const scrollToIndex = useCallback((next) => {
    const i = clamp(next);
    const vp = viewportRef.current;
    if (!vp) return;

    const w = vp.clientWidth || 1;
    vp.scrollTo({ left: i * w, behavior: "smooth" });
    setIdx(i);
  }, [clamp]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    vp.scrollTo({ left: 0, behavior: "auto" });
    setIdx(0);
    setMediaRatios({});
  }, [postId]);

  useEffect(() => {
    setIdx((prev) => clamp(prev));
  }, [clamp]);

  const onScroll = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const vp = viewportRef.current;
      if (!vp) return;
      const w = vp.clientWidth || 1;
      setIdx(clamp(Math.round(vp.scrollLeft / w)));
    });
  }, [clamp]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const updateWidth = () => {
      setViewportWidth(vp.clientWidth || 0);
    };
    updateWidth();

    let ro = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(updateWidth);
      ro.observe(vp);
    }

    window.addEventListener("resize", updateWidth);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", updateWidth);
    };
  }, [postId]);

  const onMediaSize = useCallback((i, w, h) => {
    if (fillContainer) return;
    const width = Number(w);
    const height = Number(h);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;

    const ratio = height / width; // renderedHeight = viewportWidth * ratio
    setMediaRatios((prev) => {
      if (Number.isFinite(prev[i])) return prev;
      return { ...prev, [i]: ratio };
    });
  }, [fillContainer]);

  const minHeightRatio = useMemo(() => {
    const vals = Object.values(mediaRatios).filter((v) => Number.isFinite(v) && v > 0);
    if (!vals.length) return null;
    return Math.min(...vals);
  }, [mediaRatios]);

  const normalizedFrameHeight = useMemo(() => {
    if (fillContainer) return null;
    if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) return null;
    if (!Number.isFinite(minHeightRatio) || minHeightRatio <= 0) return null;
    return Math.max(1, Math.round(viewportWidth * minHeightRatio));
  }, [fillContainer, viewportWidth, minHeightRatio]);

  useEffect(() => {
    onIndexChange?.(idx);
  }, [idx, onIndexChange]);

  const canNav = count > 1;

  return (
    <div className={`v-carousel ${className}`.trim()}>
      {canNav ? (
        <button
          type="button"
          className="v-carouselNav is-prev action"
          onClick={() => scrollToIndex(idx - 1)}
          aria-label="Previous media"
        >
          ‹
        </button>
      ) : null}

      <div ref={viewportRef} className="v-carouselViewport" onScroll={onScroll}>
        {items.map((m, i) => {
          const mediaSrc = safeUrl(apiBase, m?.url);
          const mediaType = String(m?.type || "image").toLowerCase();
          const isVideo = mediaType.startsWith("video");

          return (
            <div key={`${postId || "post"}:${i}`} className="v-carouselSlide">
              <div
                className="v-carouselFrame aprofX2__carouselFrame"
                style={fillContainer
                  ? { height: "100%", aspectRatio: "auto" }
                  : normalizedFrameHeight
                    ? { height: `${normalizedFrameHeight}px`, aspectRatio: "auto" }
                    : undefined}
              >
                {isVideo ? (
                  <video
                    className="v-carouselMedia"
                    src={mediaSrc || ""}
                    controls
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={(e) =>
                      onMediaSize(i, e.currentTarget.videoWidth, e.currentTarget.videoHeight)
                    }
                  />
                ) : (
                  <img
                    className="v-carouselMedia"
                    src={mediaSrc || ""}
                    alt=""
                    loading="lazy"
                    draggable={false}
                    onLoad={(e) =>
                      onMediaSize(i, e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)
                    }
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {canNav ? (
        <button
          type="button"
          className="v-carouselNav is-next action"
          onClick={() => scrollToIndex(idx + 1)}
          aria-label="Next media"
        >
          ›
        </button>
      ) : null}

      {canNav && showHud ? (
        <div className="v-carouselHud">
          <div className="v-carouselDots">
            {items.map((_, i) => (
              <span
                key={i}
                className={`v-carouselDot ${i === idx ? "is-on" : ""}`}
                onClick={() => scrollToIndex(i)}
                aria-label={`Go to media ${i + 1}`}
              />
            ))}
          </div>
          {showCount ? (
            <div className="v-carouselCount">
              {idx + 1}/{count}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function PostCommentsDropdown({
  postId,
  verseType = "aesthetics",
  verseId = null,
  apiBase = "",
  postOwnerSubAccId,
  postOwnerUsername = null,
  onOptimisticAdd,
  onOptimisticRollback,
}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [openReplies, setOpenReplies] = useState(() => new Set());
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState(null); // { id, username } | null
  const inputRef = useRef(null);

  const parseList = (data) =>
    Array.isArray(data?.comments) ? data.comments :
    Array.isArray(data?.items) ? data.items : [];

  const isPostOwnerComment = useCallback((comment) => {
    if (!comment || typeof comment !== "object") return false;

    const pd = comment?.user || comment?.user_profile || comment?.profiledata || {};
    const username = pd?.username || comment?.username || "";
    const commenterSubAccId =
      comment?.subAccId ??
      comment?.sub_acc_id ??
      comment?.verse_subaccount_id ??
      pd?.id ??
      comment?.user_id ??
      comment?.userId ??
      null;

    const isById =
      postOwnerSubAccId != null &&
      commenterSubAccId != null &&
      String(commenterSubAccId) === String(postOwnerSubAccId);
    const isByUsername =
      !isById &&
      postOwnerUsername &&
      username &&
      String(username).toLowerCase() === String(postOwnerUsername).toLowerCase();

    return isById || isByUsername;
  }, [postOwnerSubAccId, postOwnerUsername]);

  const byOwnerFirstThenCreatedAt = useCallback((a, b) => {
    const ownerA = isPostOwnerComment(a);
    const ownerB = isPostOwnerComment(b);
    if (ownerA !== ownerB) return ownerA ? -1 : 1;

    return new Date(a?.created_at || 0) - new Date(b?.created_at || 0);
  }, [isPostOwnerComment]);

  const refresh = useCallback(async () => {
    const res = await axios.get(`/verses/posts/${postId}/comments`, {
      params: { verseType, verseId, limit: 200 },
    });
    setRows(parseList(res.data));
  }, [postId, verseId, verseType]);

  useEffect(() => {
    if (!postId) return;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const res = await axios.get(`/verses/posts/${postId}/comments`, {
          params: { verseType, verseId, limit: 200 },
        });
        if (!cancelled) setRows(parseList(res.data));
      } catch (err) {
        console.error("[AestheticProfileExpanded] fetch comments failed", err);
        if (!cancelled) { setRows([]); setError("Could not load comments."); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [postId, verseId, verseType]);

  const { parents, repliesByParent, replyCountByParent } = useMemo(() => {
    const parentRows = [];
    const byParent = new Map();
    const countByParent = new Map();

    for (const c of rows) {
      const pid = c?.parent_comment_id == null ? null : String(c.parent_comment_id);
      if (pid == null) {
        parentRows.push(c);
      } else {
        if (!byParent.has(pid)) byParent.set(pid, []);
        byParent.get(pid).push(c);
      }
    }

    parentRows.sort(byOwnerFirstThenCreatedAt);
    for (const p of parentRows) {
      const key = String(p.id);
      countByParent.set(key, (byParent.get(key) || []).length);
    }
    for (const [k, list] of byParent.entries()) {
      list.sort(byOwnerFirstThenCreatedAt);
      byParent.set(k, list);
    }

    return { parents: parentRows, repliesByParent: byParent, replyCountByParent: countByParent };
  }, [rows, byOwnerFirstThenCreatedAt]);

  const toggleReplies = (parentId) => {
    setOpenReplies((prev) => {
      const key = String(parentId);
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const startReply = (comment) => {
    const pd = comment?.user || comment?.user_profile || {};
    setReplyTo({ id: comment.id, username: pd?.username || "user" });
    inputRef.current?.focus();
  };

  const cancelReply = () => setReplyTo(null);

  const send = async () => {
    const t = text.trim();
    if (!t || !postId || sending) return;

    const parentId = replyTo?.id ?? null;
    if (parentId == null) onOptimisticAdd?.();

    setSending(true);
    setText("");

    const tempId = `tmp_${Date.now()}`;
    setRows((prev) => [...prev, {
      id: tempId,
      post_id: Number(postId),
      text: t,
      parent_comment_id: parentId,
      created_at: new Date().toISOString(),
      user: { username: "you", name: "you", pfp: null },
    }]);

    try {
      await axios.post(`/verses/posts/${postId}/comments`, { verseType, verseId, text: t, parent_comment_id: parentId });
      await refresh();
      if (parentId != null) {
        setOpenReplies((prev) => {
          const next = new Set(prev);
          next.add(String(parentId));
          return next;
        });
      }
      setReplyTo(null);
    } catch {
      setRows((prev) => prev.filter((x) => x.id !== tempId));
      if (parentId == null) onOptimisticRollback?.();
      setText(t);
    } finally {
      setSending(false);
    }
  };

  const renderRow = (c, { isReply = false } = {}) => {
    const pd = c?.user || c?.user_profile || c?.profiledata || {};
    const username = pd?.username || "user";
    const name = pd?.displayName || pd?.name || username;
    const pfp = safeUrl(apiBase, pd?.pfp || pd?.profile_picture || null);
    const body = c?.text || c?.content || "";
    const key = c?.id ?? `${username}-${c?.created_at || body}`;
    const commenterSubAccId =
      c?.subAccId ??
      c?.sub_acc_id ??
      c?.verse_subaccount_id ??
      pd?.id ??
      c?.user_id ??
      c?.userId ??
      null;
    const isOwnerById =
      postOwnerSubAccId != null &&
      commenterSubAccId != null &&
      String(commenterSubAccId) === String(postOwnerSubAccId);
    const isOwnerByUsername =
      !isOwnerById &&
      postOwnerUsername &&
      username &&
      String(username).toLowerCase() === String(postOwnerUsername).toLowerCase();
    const isOwner = isOwnerById || isOwnerByUsername;

    return (
      <div key={key} className={`aprofX2__commentRow ${isReply ? "is-reply" : ""}`}>
        <div className="aprofX2__commentAvatar">
          {pfp ? <img src={pfp} alt="" /> : <span>{String(name || "?").slice(0, 1)}</span>}
        </div>
        <div className="aprofX2__commentBody">
          <div className="aprofX2__commentMeta">
            <span className="aprofX2__commentName">{name}</span>
            <span className="aprofX2__commentUser">@{username}</span>
            {isOwner ? (
              <span className="aprofX2__commentOwnerBadge" title="Post owner">
                <CrownI size={12} />
              </span>
            ) : null}
          </div>
          <div className="aprofX2__commentText">{body}</div>
          <span className="aprofX2__commentReplyTrigger" onClick={() => startReply(c)}>reply</span>
        </div>
      </div>
    );
  };

  return (
    <div className="aprofX2__commentsDrop">
      {loading ? <LoadingState compact className="aprofX2__commentsHint" /> : null}
      {!loading && error ? <div className="aprofX2__commentsHint">{error}</div> : null}
      {!loading && !error && !parents.length ? (
        <div className="aprofX2__commentsHint">No comments yet. Be the first!</div>
      ) : null}

      {!loading && !error ? (
        <div className="aprofX2__commentsList">
          {parents.map((p) => {
            const pid = String(p?.id);
            const replies = repliesByParent.get(pid) || [];
            const count = replyCountByParent.get(pid) || 0;
            const isOpen = openReplies.has(pid);

            return (
              <div key={pid} className="aprofX2__commentThread">
                {renderRow(p)}
                {count > 0 ? (
                  <button type="button" className="aprofX2__commentRepliesToggle" onClick={() => toggleReplies(pid)}>
                    {isOpen ? "Hide replies" : `View ${count} repl${count === 1 ? "y" : "ies"}`}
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

      {replyTo ? (
        <div className="aprofX2__commentReplyMode">
          <button type="button" className="aprofX2__commentCancelReply" onClick={cancelReply}>
            <XI size={12} />
          </button>
          <span>Replying to @{replyTo.username}</span>
        </div>
      ) : null}

      <div className="aprofX2__commentCompose">
        <input
          ref={inputRef}
          className="aprofX2__commentInput"
          value={replyTo ? `@${replyTo.username}: ${text}` : text}
          onChange={(e) => {
            const v = e.target.value;
            if (replyTo) {
              const prefix = `@${replyTo.username}: `;
              setText(v.startsWith(prefix) ? v.slice(prefix.length) : v);
            } else {
              setText(v);
            }
          }}
          placeholder={replyTo ? `Reply to @${replyTo.username}…` : "Leave a comment…"}
          onKeyDown={(e) => {
            if (e.key === "Escape" && replyTo) { e.preventDefault(); cancelReply(); return; }
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
          }}
        />
        <button
          type="button"
          className={`aprofX2__commentSendBtn ${!text.trim() || sending ? "" : "action"}`}
          onClick={send}
          disabled={!text.trim() || sending}
        >
          {sending ? "…" : "Send"}
        </button>
      </div>
    </div>
  );
}
