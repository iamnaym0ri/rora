import { boardCountLabel, preserveBoardCounts } from "../boardCounts.js";
import usePostEngagement from "../usePostEngagement.js";
import { observeVersePosts, versePostStamp } from "../versePostCountClient.js";
import { isLocalPostId } from "../postIdentity.js";
import { AuthContext } from "../../authContext.js";
import LikeBurst from "../../components/engagement/LikeBurst.jsx";
import { useDoubleTapAction } from "../../utils/useDoubleTapAction.js";
import { canonicalAestheticPostId } from "./curatedPosts.js";
import { CommentsSheet, SaveSheet } from "./AestheticPhonePostFocus.jsx";
import useProfilePullRefresh from '../../main/mobile/useProfilePullRefresh.js';
import { PostImage, PostVideo } from '../../main/feed/PostMedia.jsx';
import useAuthoredPosts from '../useAuthoredPosts.js';
import { useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  ArrowLeft,
  Bell,
  Bookmark,
  Grid3X3,
  Heart,
  Lock,
  MessageCircle,
  Pencil,
  Settings,
  Share2,
  Sparkles,
  UserPlus,
} from "lucide-react";
import axios from "../../axios.jsx";
import { verseContentCache } from "../verseContentCache.js";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import { holdBackgroundInertAll } from "../../utils/backgroundInert.js";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import AestheticPhoneBoardCover from "./AestheticPhoneBoardCover.jsx";
import {
  buildProfileIdentity,
  extractMediaList,
  formatCount,
  normalizeBoard,
  normalizePost,
} from "./aestheticPhoneUtils.js";
import { useTrackerChangeIndicator } from "../aestheticTrackerSignal.js";
import { readTrackerSnapshot } from "../aestheticTrackerTag.js";
import { buildTrackerTagView } from "../aestheticTrackerDisplay.js";
import { loadSharedTracker } from "../aestheticTrackerShared.js";
import { useTrackerSnapshot } from "../useTrackerSnapshot.js";
import { dmOpenFailure, readDmThreadId, subscribeAestheticProfileSaved } from "./aestheticProfileActions.js";
import useAestheticAutoRefresh from "./useAestheticAutoRefresh.js";
import ErrorToast from "../../platform/ErrorToast.jsx";
import { useDismissLayer } from "../../platform/useDismissLayer.js";
import { animateSwipeBack, swipeBackFinishing, useSwipeBack } from "../../main/mobile/swipeGestures.js";

const trackerTimezone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }
};

const PROFILE_TABS = ["posts", "boards", "saved"];
const PROFILE_VIEWER_PORTAL_SELECTOR =
  '.rora-verse-runtime.is-phone[data-archetype="aesthetic"] .av-phone-shell';
const PROFILE_VIEWER_FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function isCanceledRequest(error, signal) {
  return Boolean(
    signal?.aborted ||
    error?.code === "ERR_CANCELED" ||
    error?.name === "CanceledError" ||
    error?.name === "AbortError"
  );
}

function abortCommentRequests(requests) {
  requests.forEach((request) => request?.controller?.abort?.());
  requests.clear();
}

function profileTabCountLabel(tab, counts = {}) {
  const count = formatCount(counts[tab] || 0);
  if (tab === "saved") return `Saved (${count})`;
  if (tab === "boards") return `Boards (${count})`;
  return `Posts (${count})`;
}

function readPrivacy(payload) {
  const privacy = payload?.user?.privacy || {};
  return {
    accountPrivate: privacy.accountPrivate === true,
    canViewPrivateContent: privacy.canViewPrivateContent !== false,
    canViewCanvas: privacy.canViewCanvas !== false,
    requestPendingOutgoing: privacy.requestPendingOutgoing === true || payload?.requestPendingOutgoing === true,
  };
}

function readRowsFromPayload(payload, keys = []) {
  for (const key of keys) {
    const rows = payload?.[key];
    if (Array.isArray(rows)) return rows;
  }
  return [];
}

function normalizeSavedPostRow(row) {
  const source = row?.post || row;
  const post = normalizePost(source);
  if (!post.id) return null;
  const boardTitle =
    row?.boardTitle ||
    row?.board_title ||
    row?.board?.name ||
    row?.board?.title ||
    source?.boardTitle ||
    source?.board_title ||
    "";
  return boardTitle ? { ...post, boardTitle: String(boardTitle) } : post;
}

// Release 2.2.19 (owner item 9): your display name and Edit share one row with a fixed gap. A long name keeps one
// line: it steps its size down (to 1.15rem) until it fits beside Edit, then ends in an ellipsis rather than breaking.
const NAME_SIZES = ["1.65rem", "1.5rem", "1.38rem", "1.26rem", "1.15rem"];
function useFitNameRow(row, text) {
  const [size, setSize] = useState(NAME_SIZES[0]);
  useEffect(() => {
    const name = row?.querySelector("h2");
    if (!row || !name) return undefined;
    let frame = 0;
    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        let chosen = NAME_SIZES[NAME_SIZES.length - 1];
        for (const candidate of NAME_SIZES) {
          name.style.setProperty("--av-name-size", candidate);
          if (name.scrollWidth <= name.clientWidth + 1) { chosen = candidate; break; }
        }
        name.style.setProperty("--av-name-size", chosen);
        setSize(chosen);
      });
    };
    fit();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(fit) : null;
    observer?.observe(row);
    document.fonts?.ready?.then(fit).catch(() => {});
    return () => { cancelAnimationFrame(frame); observer?.disconnect(); };
  }, [row, text]);
  return size;
}

export default function AestheticPhoneProfile({
  subAccId = null,
  mode = "own",
  onOpenScreen,
  onOpenActivity,
  onOpenBoardsDetail,
  onClose,
  initialTab = "posts",
  onOpenConnections,
}) {
  const {
    emitIntent,
    routeState,
    userSubAccount,
    verseSettings,
    patchUserSubAccount,
  } = useVerse();
  const runtime = useVerseRuntime();
  const resolvedVerseType = normalizeVerseAvailabilityKey(runtime.verseType || userSubAccount?.versetype) || "aesthetics";
  const resolvedVerseId = runtime.verseId;
  const targetSubAccId = subAccId || runtime.subaccountId || userSubAccount?.id || null;
  const isLayer = mode === "other";
  const pullRootRef = useRef(null);
  // The name row is an element in state, so the fit runs whenever the row appears (after a load, say).
  const [nameRow, setNameRow] = useState(null);

  const [activeTab, setActiveTab] = useState(PROFILE_TABS.includes(initialTab) ? initialTab : "posts");
  // Refinement list 02 correction (owner, 22 Nov 2026: "any and all data that is cachable"): a profile opened before in
  // this app session shows its header, posts, boards and saved at the first frame (verses/verseContentCache.js: per
  // account, in memory, reset with the session); its reads then run quietly over them.
  const profileCacheKey = `${runtime.userId || ""}:${runtime.subaccountId || ""}:${resolvedVerseType}:${resolvedVerseId || ""}:${targetSubAccId || ""}`;
  const [profileSeed] = useState(() => (targetSubAccId ? verseContentCache.read("aesthetic-profile", profileCacheKey) : null) || null);
  const profileSeedRef = useRef(profileSeed ? profileCacheKey : null);
  const contentSeedRef = useRef(Boolean(profileSeed));
  const [profilePayload, setProfilePayload] = useState(() => profileSeed?.payload || null);
  const [profileLoading, setProfileLoading] = useState(() => !profileSeed);
  const [profileError, setProfileError] = useState("");
  const [serverPosts, setPosts] = useState(() => profileSeed?.posts || []);
  const [postsLoading, setPostsLoading] = useState(false);
  const [postsError, setPostsError] = useState("");
  const [boards, setBoards] = useState(() => profileSeed?.boards || []);
  const [boardsLoading, setBoardsLoading] = useState(false);
  const [boardsError, setBoardsError] = useState("");
  const [savedPosts, setSavedPosts] = useState(() => profileSeed?.savedPosts || []);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState("");
  const [isFollowing, setIsFollowing] = useState(() => Boolean(profileSeed?.isFollowing));
  const [requestPending, setRequestPending] = useState(() => Boolean(profileSeed?.requestPending));
  const [followBusy, setFollowBusy] = useState(false);
  const [messageBusy, setMessageBusy] = useState(false);
  const [messageError, setMessageError] = useState("");
  const [dmThreadId, setDmThreadId] = useState(() => profileSeed?.dmThreadId || null);
  const [profileViewer, setProfileViewer] = useState(null);
  const [commentsOpenByPostId, setCommentsOpenByPostId] = useState({});
  const [commentsByPostId, setCommentsByPostId] = useState({});
  const [commentsLoadingByPostId, setCommentsLoadingByPostId] = useState({});
  const [commentsErrorByPostId, setCommentsErrorByPostId] = useState({});
  const [profilePayloadKey, setProfilePayloadKey] = useState(() => (profileSeed ? profileCacheKey : ""));
  const profileRequestRef = useRef({ sequence: 0, controller: null });
  const contentRequestRef = useRef({ sequence: 0, controller: null });
  const commentRequestsRef = useRef(new Map());
  const profilePayloadKeyRef = useRef(profileSeed ? profileCacheKey : "");
  const tabRefs = useRef([]);
  const tabIdPrefix = useId().replace(/:/g, "");
  const profileContextKey = `${runtime.userId || ""}:${runtime.subaccountId || ""}:${resolvedVerseType}:${resolvedVerseId || ""}:${targetSubAccId || ""}`;
  const profileContextRef = useRef(profileContextKey);
  profileContextRef.current = profileContextKey;

  useEffect(() => {
    setActiveTab(PROFILE_TABS.includes(initialTab) ? initialTab : "posts");
  }, [initialTab, targetSubAccId]);

  const loadProfile = useCallback(async ({ preserve = true, quiet = false } = {}) => {
    const requestKey = profileContextKey;
    const previousRequest = profileRequestRef.current;
    previousRequest.controller?.abort?.();
    const controller = new AbortController();
    const sequence = previousRequest.sequence + 1;
    profileRequestRef.current = { sequence, controller };
    const isCurrentRequest = () => (
      profileContextRef.current === requestKey &&
      profileRequestRef.current.sequence === sequence &&
      !controller.signal.aborted
    );

    if (!targetSubAccId) {
      profilePayloadKeyRef.current = "";
      setProfilePayload(null);
      setProfilePayloadKey("");
      setProfileLoading(false);
      setProfileError("Profile target is missing.");
      return;
    }

    const hasMatchingPayload = profilePayloadKeyRef.current === requestKey;
    if (!preserve || !hasMatchingPayload) {
      profilePayloadKeyRef.current = "";
      setProfilePayload(null);
      setProfilePayloadKey("");
    }
    if (!quiet) setProfileLoading(true);
    setProfileError("");
    try {
      const response = await axios.get(`/verses/users/subacc/${targetSubAccId}`, {
        params: { verseType: resolvedVerseType, verseId: resolvedVerseId },
        signal: controller.signal,
      });
      if (!isCurrentRequest()) return;
      const payload = response.data || null;
      profilePayloadKeyRef.current = requestKey;
      setProfilePayload(payload);
      setProfilePayloadKey(requestKey);
      setIsFollowing(Boolean(payload?.isFollowing));
      setRequestPending(Boolean(payload?.requestPendingOutgoing || payload?.user?.privacy?.requestPendingOutgoing));
      setDmThreadId(payload?.dmThreadId || payload?.threadId || null);
    } catch (error) {
      if (!isCurrentRequest() || isCanceledRequest(error, controller.signal)) return;
      const denied = [401, 403, 404].includes(error?.response?.status);
      if (!hasMatchingPayload || denied) {
        profilePayloadKeyRef.current = "";
        setProfilePayload(null);
        setProfilePayloadKey("");
      }
      // Over a cached profile a failed quiet read keeps what is shown.
      if (quiet && hasMatchingPayload && !denied) return;
      setProfileError(error?.response?.data?.error || "Failed to load profile.");
    } finally {
      if (isCurrentRequest()) setProfileLoading(false);
    }
  }, [profileContextKey, resolvedVerseId, resolvedVerseType, targetSubAccId]);

  useEffect(() => {
    const commentRequests = commentRequestsRef.current;
    if (profileSeedRef.current === profileContextKey) {
      // Opened from its cached copy: keep it, and read the profile again quietly.
      void loadProfile({ preserve: true, quiet: true });
      return () => {
        profileRequestRef.current.controller?.abort?.();
        contentRequestRef.current.controller?.abort?.();
        abortCommentRequests(commentRequests);
      };
    }
    profileSeedRef.current = null;
    contentSeedRef.current = false;
    contentRequestRef.current.controller?.abort?.();
    abortCommentRequests(commentRequests);
    profilePayloadKeyRef.current = "";
    setProfilePayload(null);
    setProfilePayloadKey("");
    setProfileError("");
    setPosts([]);
    setBoards([]);
    setSavedPosts([]);
    setPostsError("");
    setBoardsError("");
    setSavedError("");
    setPostsLoading(false);
    setBoardsLoading(false);
    setSavedLoading(false);
    setIsFollowing(false);
    setRequestPending(false);
    setDmThreadId(null);
    setFollowBusy(false);
    setMessageBusy(false);
    setMessageError("");
    setProfileViewer(null);
    setCommentsOpenByPostId({});
    setCommentsByPostId({});
    setCommentsLoadingByPostId({});
    setCommentsErrorByPostId({});
    void loadProfile({ preserve: false });

    return () => {
      profileRequestRef.current.controller?.abort?.();
      contentRequestRef.current.controller?.abort?.();
      abortCommentRequests(commentRequests);
    };
  }, [loadProfile, profileContextKey]);

  const profileReady = Boolean(profilePayload && profilePayloadKey === profileContextKey);
  // The profile as last read (header, posts, boards, saved), for the next visit.
  useEffect(() => {
    if (!profileReady || profileLoading || postsLoading || boardsLoading || savedLoading || profileError) return;
    verseContentCache.write("aesthetic-profile", profileContextKey, { payload: profilePayload, posts: serverPosts, boards, savedPosts,
      isFollowing, requestPending, dmThreadId });
  }, [boards, boardsLoading, dmThreadId, isFollowing, postsLoading, profileContextKey, profileError, profileLoading, profilePayload,
    profileReady, requestPending, savedLoading, savedPosts, serverPosts]);
  const viewerId = profileReady
    ? (profilePayload?.me?.id || runtime.subaccountId || userSubAccount?.id || null)
    : (runtime.subaccountId || userSubAccount?.id || null);
  const profileSubAccId = profileReady ? (profilePayload?.user?.id || targetSubAccId || null) : null;
  const isSelf = profileSubAccId != null && viewerId != null && String(profileSubAccId) === String(viewerId);
  const posts = useAuthoredPosts({ account: runtime.userId, verseId: resolvedVerseId, persona: viewerId },
    serverPosts.map(post => post.raw), isSelf && !postsError && !profileError).map(normalizePost);

  const identity = useMemo(() => (
    buildProfileIdentity({
      payload: profileReady ? profilePayload : null,
      userSubAccount: isSelf ? userSubAccount : null,
      verseSettings: isSelf ? verseSettings : null,
    })
  ), [isSelf, profilePayload, profileReady, userSubAccount, verseSettings]);
  const nameSize = useFitNameRow(nameRow, `${identity.displayName}|${isSelf}`);
  const privacy = readPrivacy(profilePayload);

  // Banner tag (2.2.17 item 14): the SAME source as the tracker screen. Every
  // tracker response lands in the shared store; the own profile asks for a
  // light read on open (shared with any read already in flight) and on pull to
  // refresh. The persona's cached copy only fills in until the first read.
  const trackerOwnerId = isSelf ? viewerId : null;
  const sharedTracker = useTrackerSnapshot({ subaccountId: trackerOwnerId, verseType: resolvedVerseType });
  const cachedTrackerSnapshot = readTrackerSnapshot(userSubAccount);
  const trackerSnapshot = sharedTracker.present ? sharedTracker.raw : cachedTrackerSnapshot;
  const trackerTag = useMemo(() => buildTrackerTagView(trackerSnapshot), [trackerSnapshot]);
  const refreshTrackerTag = useCallback((force = false) => {
    if (trackerOwnerId == null) return Promise.resolve(null);
    return loadSharedTracker(axios, {
      subaccountId: trackerOwnerId,
      verseType: resolvedVerseType,
      verseId: resolvedVerseId,
      timezone: trackerTimezone(),
      force,
    }).catch(() => null);
  }, [resolvedVerseId, resolvedVerseType, trackerOwnerId]);
  useEffect(() => { void refreshTrackerTag(false); }, [refreshTrackerTag]);

  // Tracker "your aesthetic shifted" indicator — shared signal so desktop,
  // tablet, and mobile agree on what counts as a change. It reads the same
  // shared snapshot as the tag.
  const trackerIndicatorSource = useMemo(() => (
    userSubAccount && trackerSnapshot
      ? { ...userSubAccount, acc_settings: { ...(userSubAccount.acc_settings || {}), aesthetic_tracker: trackerSnapshot } }
      : userSubAccount
  ), [trackerSnapshot, userSubAccount]);
  const { hasChange: trackerHasChange, markSeen: markTrackerSeen } = useTrackerChangeIndicator({
    userSubAccount: trackerIndicatorSource,
    verseType: resolvedVerseType,
    verseId: resolvedVerseId,
    enabled: isSelf,
  });

  const openTracker = useCallback(() => {
    markTrackerSeen();
    onOpenScreen?.("tracker");
  }, [markTrackerSeen, onOpenScreen]);
  const privateBlocked =
    !isSelf &&
    (privacy.canViewPrivateContent === false || privacy.canViewCanvas === false);

  const contentContextKey = profileReady && profileSubAccId
    ? `${profileContextKey}:${profileSubAccId}:${privateBlocked ? "blocked" : "open"}`
    : "";

  const loadContent = useCallback(async (onlyResource = null) => {
    const resources = ["posts", "boards", "saved"];
    const requestedResources = resources.includes(onlyResource) ? [onlyResource] : resources;
    const previousRequest = contentRequestRef.current;
    previousRequest.controller?.abort?.();
    const controller = new AbortController();
    const sequence = previousRequest.sequence + 1;
    contentRequestRef.current = { sequence, controller };
    const requestKey = contentContextKey;
    const isCurrentRequest = () => (
      Boolean(requestKey) &&
      profileContextRef.current === profileContextKey &&
      contentRequestRef.current.sequence === sequence &&
      !controller.signal.aborted
    );

    if (!requestKey || privateBlocked) {
      setPosts([]);
      setBoards([]);
      setSavedPosts([]);
      setPostsLoading(false);
      setBoardsLoading(false);
      setSavedLoading(false);
      return;
    }

    // The first read over a cached profile is quiet: what is shown stays until it is replaced.
    const quietContent = contentSeedRef.current;
    contentSeedRef.current = false;
    if (!quietContent) {
      setPostsLoading(requestedResources.includes("posts"));
      setBoardsLoading(requestedResources.includes("boards"));
      setSavedLoading(requestedResources.includes("saved"));
    }
    if (requestedResources.includes("posts")) {
      setPostsError("");
    }
    if (requestedResources.includes("boards")) {
      setBoardsError("");
    }
    if (requestedResources.includes("saved")) {
      setSavedError("");
    }

    const requests = requestedResources.map((resource) => {
      if (resource === "posts") {
        return axios.get(`/verses/users/subacc/${profileSubAccId}/posts`, {
          params: { verseType: resolvedVerseType, verseId: resolvedVerseId, limit: 72 },
          signal: controller.signal,
        });
      }
      if (resource === "boards") {
        return axios.get("/verses/boards", {
          params: {
            verseType: resolvedVerseType,
            verseId: resolvedVerseId,
            subAccId: profileSubAccId,
            previewPerBoard: 4,
            limit: 80,
          },
          signal: controller.signal,
        });
      }
      return axios.get(`/verses/users/subacc/${profileSubAccId}/saved`, {
        params: { verseType: resolvedVerseType, verseId: resolvedVerseId, limit: 120 },
        signal: controller.signal,
      });
    });

    const results = await Promise.allSettled(requests);
    if (!isCurrentRequest()) return;

    requestedResources.forEach((resource, index) => {
      const result = results[index];
      if (result.status === "fulfilled") {
        if (resource === "posts") {
          const rows = Array.isArray(result.value?.data?.posts) ? result.value.data.posts : [];
          setPosts(rows.map(normalizePost).filter((post) => post.id));
        } else if (resource === "boards") {
          const rows = Array.isArray(result.value?.data?.boards) ? result.value.data.boards : [];
          setBoards((previous) => preserveBoardCounts(rows.map(normalizeBoard).filter((board) => board.id), previous));
        } else {
          const rows = readRowsFromPayload(result.value?.data || {}, ["savedPosts", "posts", "saved"]);
          setSavedPosts(rows.map(normalizeSavedPostRow).filter(Boolean));
        }
        return;
      }

      if (isCanceledRequest(result.reason, controller.signal)) return;
      if ([401, 403, 404].includes(result.reason?.response?.status)) {
        if (resource === "posts") setPosts([]);
        if (resource === "boards") setBoards([]);
        if (resource === "saved") setSavedPosts([]);
      }
      const message = result.reason?.response?.data?.error;
      if (resource === "posts") setPostsError(message || "Could not load posts.");
      if (resource === "boards") setBoardsError(message || "Could not load boards.");
      if (resource === "saved") setSavedError(message || "Could not load saved posts.");
    });

    if (!isCurrentRequest()) return;
    if (requestedResources.includes("posts")) setPostsLoading(false);
    if (requestedResources.includes("boards")) setBoardsLoading(false);
    if (requestedResources.includes("saved")) setSavedLoading(false);
  }, [contentContextKey, privateBlocked, profileContextKey, profileSubAccId, resolvedVerseId, resolvedVerseType]);

  useEffect(() => {
    if (contentContextKey) void loadContent();
  }, [contentContextKey, loadContent, routeState?.boardMutationNonce, routeState?.profileBoardsNonce]);

  const refreshProfile = useCallback(
    () => Promise.all([loadProfile(), loadContent(), refreshTrackerTag(true)]),
    [loadProfile, loadContent, refreshTrackerTag]
  );
  const autoRefresh = useAestheticAutoRefresh(pullRootRef, refreshProfile);
  const pullState = useProfilePullRefresh(pullRootRef, {
    enabled: true, refresh: refreshProfile, scope: profileContextKey,
    canStart: !profileLoading && !postsLoading && !boardsLoading && !savedLoading && !profileViewer && !autoRefresh.running,
  });
  const pullSpinning = pullState === "refreshing" || autoRefresh.running;

  // After a confirmed save in the editor (2.2.17 item 11) the own profile
  // refreshes itself, with the pull spinner, once it is on screen again.
  const savedRefreshDue = useRef(false);
  const [savedRefreshTick, setSavedRefreshTick] = useState(0);
  useEffect(() => subscribeAestheticProfileSaved(() => {
    savedRefreshDue.current = true;
    setSavedRefreshTick((tick) => tick + 1);
  }), []);
  const youScreenOpen = Boolean(routeState?.phoneYouScreen);
  const runAutoRefresh = autoRefresh.run;
  useEffect(() => {
    if (!savedRefreshDue.current || !isSelf || !profileReady || youScreenOpen || profileViewer) return;
    savedRefreshDue.current = false;
    void runAutoRefresh();
  }, [isSelf, profileReady, profileViewer, runAutoRefresh, savedRefreshTick, youScreenOpen]);

  const boardPreviewSavedItems = useMemo(() => {
    const seen = new Set();
    const rows = [];
    boards.forEach((board) => {
      board.items.forEach((item) => {
        const post = normalizePost(item?.post || item);
        if (!post.id || seen.has(String(post.id))) return;
        seen.add(String(post.id));
        rows.push({ ...post, boardTitle: board.title });
      });
    });
    return rows;
  }, [boards]);
  const savedItems = savedPosts.length ? savedPosts : boardPreviewSavedItems;
  const savedGridError = savedError;

  const tabCounts = useMemo(() => ({
    posts: posts.length,
    boards: boards.length,
    saved: savedItems.length,
  }), [boards.length, posts.length, savedItems.length]);

  const openPost = useCallback((post, sourceItems = posts) => {
    if (!post?.id) return;
    const items = Array.isArray(sourceItems) && sourceItems.length ? sourceItems : [post];
    const postKey = String(post.id);
    const clicked = items.find((item) => String(item?.id || "") === postKey) || post;
    const ordered = [
      clicked,
      ...items.filter((item) => String(item?.id || "") !== postKey),
    ];
    setCommentsOpenByPostId({});
    setProfileViewer({
      postId: post.id,
      items: ordered,
      source: isSelf ? "own_profile" : "other_profile",
    });
  }, [isSelf, posts]);

  // Release 2.2.18 (owner item 16): the post view is a page on Rora's native back stack (the viewer registers it),
  // so Android Back, its back arrow and the left-edge swipe all close it, and the swipe follows the finger. It used
  // to push a browser history entry and listen for popstate, with a quick-flick gesture of its own.
  const closeProfileViewer = useCallback(() => {
    setProfileViewer(null);
    setCommentsOpenByPostId({});
  }, []);

  const loadProfilePostComments = useCallback(async (postId, { force = false } = {}) => {
    const key = String(postId || "");
    if (!key) return;
    const hasCachedComments = Object.prototype.hasOwnProperty.call(commentsByPostId, key);
    const previousRequest = commentRequestsRef.current.get(key);
    if ((!force && hasCachedComments) || (!force && previousRequest)) return;
    previousRequest?.controller?.abort?.();
    const controller = new AbortController();
    const sequence = (previousRequest?.sequence || 0) + 1;
    const requestContextKey = profileContextKey;
    commentRequestsRef.current.set(key, { sequence, controller });
    const isCurrentRequest = () => {
      const current = commentRequestsRef.current.get(key);
      return (
        profileContextRef.current === requestContextKey &&
        current?.sequence === sequence &&
        !controller.signal.aborted
      );
    };

    setCommentsLoadingByPostId((prev) => ({ ...prev, [key]: true }));
    setCommentsErrorByPostId((prev) => ({ ...prev, [key]: "" }));
    try {
      const response = await axios.get(`/verses/posts/${key}/comments`, {
        params: { verseType: resolvedVerseType, verseId: resolvedVerseId },
        signal: controller.signal,
      });
      if (!isCurrentRequest()) return;
      const data = response.data || {};
      const rows = Array.isArray(data.comments)
        ? data.comments
        : Array.isArray(data.items)
          ? data.items
          : [];
      setCommentsByPostId((prev) => ({ ...prev, [key]: rows }));
    } catch (error) {
      if (!isCurrentRequest() || isCanceledRequest(error, controller.signal)) return;
      setCommentsErrorByPostId((prev) => ({
        ...prev,
        [key]: error?.response?.data?.error || "Could not load comments.",
      }));
    } finally {
      if (isCurrentRequest()) {
        commentRequestsRef.current.delete(key);
        setCommentsLoadingByPostId((prev) => ({ ...prev, [key]: false }));
      }
    }
  }, [commentsByPostId, profileContextKey, resolvedVerseId, resolvedVerseType]);

  const toggleProfilePostComments = useCallback((postId) => {
    const key = String(postId || "");
    if (!key) return;
    setCommentsOpenByPostId((prev) => {
      const nextOpen = !prev[key];
      if (nextOpen) void loadProfilePostComments(key);
      return { ...prev, [key]: nextOpen };
    });
  }, [loadProfilePostComments]);

  const retryProfilePostComments = useCallback((postId) => {
    void loadProfilePostComments(postId, { force: true });
  }, [loadProfilePostComments]);

  const handleProfileTabKeyDown = useCallback((event, index) => {
    let nextIndex = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % PROFILE_TABS.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + PROFILE_TABS.length) % PROFILE_TABS.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = PROFILE_TABS.length - 1;
    if (nextIndex == null) return;
    event.preventDefault();
    setActiveTab(PROFILE_TABS[nextIndex]);
    tabRefs.current[nextIndex]?.focus?.();
  }, []);

  const editPost = useCallback((event, post) => {
    event?.stopPropagation?.();
    if (!post?.id || !isSelf) return;
    emitIntent({
      type: "OPEN_POST_MODAL",
      from: "AestheticPhoneProfile",
      payload: { mode: "edit", postId: post.id, verseType: resolvedVerseType },
      meta: { source: "phone_profile_grid" },
    });
  }, [emitIntent, isSelf, resolvedVerseType]);

  const shareProfilePost = useCallback((post) => {
    const postId = String(post?.id || "").trim();
    if (!postId) return;
    emitIntent({
      type: "SHARE_POST",
      from: "AestheticPhoneProfile",
      payload: {
        postId,
        post,
        text: post?.text || post?.raw?.caption || "",
        thumbnailUrl: Array.isArray(post?.mediaUrls) ? post.mediaUrls[0] : (post?.media || post?.mediaUrl || null),
        verseType: resolvedVerseType,
        // 2.2.17 item 8: the card names this profile's owner, not the sharer.
        title: identity.displayName ? `${identity.displayName} · ${resolvedVerseType}` : undefined,
      },
      meta: { source: "phone_profile_post_viewer" },
    });
  }, [emitIntent, identity.displayName, resolvedVerseType]);

  // 2.2.17 item 7: success goes straight into the thread (OPEN_DM_THREAD opens
  // the full-screen DM over Messages); every failure is said in place under the
  // button instead of the tap silently doing nothing.
  const messageContextRef = useRef(profileContextKey);
  messageContextRef.current = profileContextKey;
  const openMessage = useCallback(async () => {
    if (!profileSubAccId || isSelf || messageBusy) return;
    setMessageError("");
    const openThread = (threadId) => emitIntent({
      type: "OPEN_DM_THREAD",
      from: "AestheticPhoneProfile",
      payload: { threadId, label: identity.displayName, verseType: resolvedVerseType, verseId: resolvedVerseId },
    });
    if (dmThreadId) {
      openThread(dmThreadId);
      return;
    }

    const requestContext = profileContextKey;
    setMessageBusy(true);
    try {
      const response = await axios.post("/verses/dm/thread", {
        verseType: resolvedVerseType,
        verseId: resolvedVerseId,
        participantSubAccIds: [profileSubAccId],
        isGroup: false,
      });
      if (messageContextRef.current !== requestContext) return;
      const threadId = readDmThreadId(response);
      if (!threadId) {
        setMessageError("Couldn't open the conversation. Try again.");
        return;
      }
      setDmThreadId(threadId);
      openThread(threadId);
    } catch (error) {
      if (messageContextRef.current !== requestContext) return;
      setMessageError(dmOpenFailure(error, identity.displayName).message);
    } finally {
      if (messageContextRef.current === requestContext) setMessageBusy(false);
    }
  }, [dmThreadId, emitIntent, identity.displayName, isSelf, messageBusy, profileContextKey, profileSubAccId, resolvedVerseId, resolvedVerseType]);

  const toggleFollow = useCallback(async () => {
    if (!profileSubAccId || isSelf || followBusy) return;
    const previousFollowing = isFollowing;
    const previousPending = requestPending;
    const optimisticFollowing = previousFollowing ? false : !privacy.accountPrivate;
    const optimisticPending = previousFollowing ? false : privacy.accountPrivate;
    setIsFollowing(optimisticFollowing);
    setRequestPending(optimisticPending);
    setFollowBusy(true);
    try {
      const response = await axios.post("/verses/users/follow/toggle", {
        verseType: resolvedVerseType,
        verseId: resolvedVerseId,
        targetSubAccId: profileSubAccId,
      });
      const payload = response.data || {};
      const hasFollowing =
        Object.prototype.hasOwnProperty.call(payload, "isFollowing") ||
        Object.prototype.hasOwnProperty.call(payload, "following") ||
        Object.prototype.hasOwnProperty.call(payload, "is_following");
      const hasPending =
        Object.prototype.hasOwnProperty.call(payload, "requestPending") ||
        Object.prototype.hasOwnProperty.call(payload, "request_pending");
      const nextFollowing = hasFollowing
        ? Boolean(payload.isFollowing ?? payload.following ?? payload.is_following)
        : optimisticFollowing;
      const nextPending = hasPending
        ? Boolean(payload.requestPending ?? payload.request_pending)
        : optimisticPending;
      setIsFollowing(nextFollowing);
      setRequestPending(nextPending);
      if (payload?.me?.acc_settings && typeof patchUserSubAccount === "function") {
        patchUserSubAccount((prev) => ({
          ...(prev || {}),
          acc_settings: {
            ...((prev || {}).acc_settings || {}),
            ...payload.me.acc_settings,
          },
        }));
      }
    } catch {
      setIsFollowing(previousFollowing);
      setRequestPending(previousPending);
    } finally {
      setFollowBusy(false);
    }
  }, [
    followBusy,
    isFollowing,
    isSelf,
    patchUserSubAccount,
    privacy.accountPrivate,
    profileSubAccId,
    requestPending,
    resolvedVerseId,
    resolvedVerseType,
  ]);

  const headerActions = isSelf ? (
    <div className="av-phone-profile__actions">
      <button type="button" onClick={() => onOpenScreen?.("settings", { section: "identity" })}>
        <Pencil size={16} />
        Edit
      </button>
    </div>
  ) : (
    <div className="av-phone-profile__actions">
      <button type="button" disabled={followBusy} onClick={toggleFollow} data-follow-state={requestPending ? "pending" : isFollowing ? "following" : "follow"}>
        <UserPlus size={16} />
        {requestPending ? "Requested" : isFollowing ? "Following" : "Follow"}
      </button>
      <button
        type="button"
        disabled={messageBusy || privateBlocked}
        onClick={openMessage}
        aria-busy={messageBusy ? "true" : undefined}
        data-role="profile-message"
      >
        {messageBusy ? <span className="av-phone-profile__btnSpinner" aria-hidden="true" /> : <MessageCircle size={16} />}
        {messageBusy ? "Opening" : "Message"}
      </button>
      <ErrorToast message={messageError} id="aesthetic-profile-message-error" />
    </div>
  );

  const sectionClass = [
    "av-phone-profile",
    isLayer ? "av-phone-profile--layer" : "",
    privateBlocked ? "is-private-blocked" : "",
  ].filter(Boolean).join(" ");

  return (
    <section
      ref={pullRootRef}
      className={sectionClass}
      data-role={isLayer ? "phone-profile-stack" : "phone-profile"}
      data-profile-mode={isSelf ? "own" : "other"}
      data-private-blocked={privateBlocked ? "true" : "false"}
    >
      {/* Rora Main's pull spinner (main.css .main-profile-pull-indicator), drawn by this stylesheet. */}
      <div
        className={`av-phone-pull-indicator${pullSpinning ? " is-refreshing" : ""}`}
        role="status"
        aria-label={pullSpinning ? "Refreshing profile" : undefined}
        data-role="profile-pull-indicator"
      >
        <span />
      </div>
      {isLayer ? (
        <header className="av-phone-fullroute__bar">
          <button
            type="button"
            className="av-phone-fullroute__icon av-phone-fullroute__icon--profileBack"
            onClick={onClose}
            aria-label="Back to previous screen"
          >
            <ArrowLeft size={20} />
          </button>
          <span>Profile</span>
          <span aria-hidden="true" />
        </header>
      ) : null}

      {profileLoading && !profileReady ? (
        <ProfileState kind="loading" title="Loading profile." />
      ) : null}

      {!profileLoading && profileError && !profileReady ? (
        <ProfileState
          kind="error"
          title="Profile could not load."
          body={profileError}
          onRetry={() => loadProfile({ preserve: false })}
        />
      ) : null}

      {profileReady ? (
        <>
          {profileError ? (
            <ProfileInlineState
              message={`${profileError} Showing the last profile we loaded.`}
              onRetry={() => loadProfile({ preserve: true })}
              role="alert"
            />
          ) : null}
          {profileLoading && !pullSpinning ? (
            <p className="av-phone-profile__refreshing" role="status">Refreshing profile…</p>
          ) : null}
          <div className="av-phone-profile__hero" data-role="profile-collage-banner">
            {identity.banner ? (
              <img src={identity.banner} alt={`${identity.displayName}'s profile banner`} draggable={false} />
            ) : null}
            <div className="av-phone-profile__heroTexture" aria-hidden="true" />
            {!isLayer ? (
              // A "window" into the tracker (2.2.17 items 12/14): the same words
              // and the same aesthetic colour as the tracker hero, from the same
              // shared snapshot. Tapping it opens the tracker.
              <button
                type="button"
                className="av-phone-profile__vibe av-phone-profile__vibe--banner"
                data-role="profile-banner-vibe"
                data-tracker-status={trackerTag?.state || undefined}
                style={trackerTag?.accent ? { "--trk-accent": trackerTag.accent } : undefined}
                onClick={isSelf ? openTracker : undefined}
                disabled={!isSelf}
                aria-label={privacy.accountPrivate && isSelf ? "Private account. Open aesthetic tracker" : `Aesthetic tracker: ${trackerTag?.text || identity.vibe}`}
              >
                <Sparkles size={13} aria-hidden="true" />
                {privacy.accountPrivate && isSelf ? (
                  "private account"
                ) : trackerTag ? (
                  <>
                    <span className="av-phone-profile__vibeLabel" key={trackerTag.text}>{trackerTag.text}</span>
                    {trackerTag.showStatus ? (
                      <em className="av-phone-profile__vibeStatus">{trackerTag.statusLabel}</em>
                    ) : null}
                  </>
                ) : (
                  identity.vibe
                )}
              </button>
            ) : null}
          </div>

          <div className="av-phone-profile__identity">
            <div className="av-phone-profile__avatar" data-role="profile-avatar-overlap">
              {identity.avatar ? (
                <img src={identity.avatar} alt={`${identity.displayName}'s profile picture`} draggable={false} />
              ) : <span aria-hidden="true">{identity.displayName.slice(0, 1)}</span>}
            </div>
            <div className="av-phone-profile__nameBlock">
              {isSelf ? (
                <div className="av-phone-profile__nameRow" ref={setNameRow} data-role="profile-name-row">
                  <h2 style={{ "--av-name-size": nameSize }} title={identity.displayName}>{identity.displayName}</h2>
                  {headerActions}
                </div>
              ) : <h2>{identity.displayName}</h2>}
              <p>@{identity.username}</p>
            </div>
          </div>

          {identity.bio ? <p className="av-phone-profile__bio">{identity.bio}</p> : null}

          {!isSelf ? headerActions : null}

          {/* Release 2.2.18 (owner item 19): each count opens that list (AestheticPhoneConnections.jsx). A private
              account you can't see keeps them as plain numbers, as Instagram does. */}
          <div className="av-phone-profile__stats" data-role="profile-stats">
            {["followers", "following"].map((stat) => {
              const value = <><b>{formatCount(stat === "followers" ? identity.followersCount : identity.followingCount)}</b><em>{stat}</em></>;
              return onOpenConnections && profileSubAccId && !privateBlocked ? (
                <button key={stat} type="button" data-stat={stat} onClick={() => onOpenConnections(profileSubAccId, stat, identity.username)}>
                  {value}
                </button>
              ) : <span key={stat} data-stat={stat}>{value}</span>;
            })}
          </div>

          {isSelf ? (
            <div className="av-phone-profile__rail" data-role="profile-quick-rail">
              <button
                type="button"
                onClick={openTracker}
                data-rail="tracker"
                data-has-change={trackerHasChange ? "true" : "false"}
                style={trackerTag?.accent ? { "--trk-accent": trackerTag.accent } : undefined}
                aria-label={trackerHasChange ? "Tracker — your aesthetic shifted" : undefined}
              >
                <span className="av-phone-rail-icon">
                  <Activity size={18} />
                  {trackerHasChange ? (
                    <span
                      className="av-phone-tracker-pulse"
                      data-role="tracker-change-indicator"
                      aria-hidden="true"
                    />
                  ) : null}
                </span>
                Tracker
              </button>
              <button type="button" onClick={onOpenActivity} data-rail="activity"><Bell size={18} />Activity</button>
              <button type="button" onClick={() => onOpenScreen?.("boards")} data-rail="boards"><Grid3X3 size={18} />Boards</button>
              <button type="button" onClick={() => onOpenScreen?.("settings", { section: "identity" })} data-rail="settings"><Settings size={18} />Settings</button>
            </div>
          ) : null}

          <div
            className="av-phone-profile__tabs"
            data-role="profile-tabs"
            role="tablist"
            aria-label={`${identity.displayName}'s profile content`}
          >
            {PROFILE_TABS.map((tab, index) => (
              <button
                key={tab}
                ref={(node) => {
                  tabRefs.current[index] = node;
                }}
                type="button"
                id={`${tabIdPrefix}-${tab}-tab`}
                role="tab"
                aria-selected={activeTab === tab}
                aria-controls={`${tabIdPrefix}-${tab}-panel`}
                tabIndex={activeTab === tab ? 0 : -1}
                data-active={activeTab === tab ? "true" : "false"}
                onClick={() => setActiveTab(tab)}
                onKeyDown={(event) => handleProfileTabKeyDown(event, index)}
              >
                {profileTabCountLabel(tab, tabCounts)}
              </button>
            ))}
          </div>

          <div
            className="av-phone-profile__tabPanel"
            id={`${tabIdPrefix}-${activeTab}-panel`}
            role="tabpanel"
            aria-labelledby={`${tabIdPrefix}-${activeTab}-tab`}
            tabIndex={0}
          >
            {privateBlocked ? (
              <div className="av-phone-profile__private" data-role="profile-private-state">
                <Lock size={22} />
                <h3>This profile is restricted.</h3>
                <p>Posts, boards, and saved items stay hidden until access is granted.</p>
                {requestPending ? <span>Follow request pending</span> : null}
              </div>
            ) : null}

            {!privateBlocked && activeTab === "posts" ? (
              <ProfileGrid
                items={posts}
                loading={postsLoading}
                error={postsError}
                empty={isSelf
                  ? "Your first post lives here once you ship it from Compose."
                  : "Nothing posted on this profile yet."}
                isSelf={isSelf}
                onOpenPost={openPost}
                onEditPost={editPost}
                onRetry={() => loadContent("posts")}
                role="profile-posts-grid"
              />
            ) : null}

            {!privateBlocked && activeTab === "boards" ? (
              <ProfileBoards
                boards={boards}
                loading={boardsLoading}
                error={boardsError}
                onRetry={() => loadContent("boards")}
                onOpenBoard={(board) => onOpenBoardsDetail?.(board.id, {
                  readOnly: !isSelf,
                  subAccId: profileSubAccId,
                  title: board.title,
                })}
              />
            ) : null}

            {!privateBlocked && activeTab === "saved" ? (
              <ProfileGrid
                items={savedItems}
                loading={savedLoading}
                error={savedGridError}
                empty={isSelf ? "No saved posts yet." : "No public saved items."}
                isSelf={false}
                onOpenPost={openPost}
                onRetry={() => loadContent("saved")}
                role="profile-saved-grid"
              />
            ) : null}
          </div>

          {profileViewer ? (
            <ProfilePostViewerPortal>
              <ProfilePostScrollView
                items={profileViewer.items}
                identity={identity}
                commentsOpenByPostId={commentsOpenByPostId}
                commentsByPostId={commentsByPostId}
                commentsLoadingByPostId={commentsLoadingByPostId}
                commentsErrorByPostId={commentsErrorByPostId}
                onClose={closeProfileViewer}
                onToggleComments={toggleProfilePostComments}
                onRetryComments={retryProfilePostComments}
                onSharePost={shareProfilePost}
              />
            </ProfilePostViewerPortal>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

export function AestheticPhoneProfileLayer({ onClose, onOpenBoardsDetail }) {
  const { routeState } = useVerse();
  const stack = routeState?.phoneProfileStack || {};
  const subAccId = stack?.subAccId || stack?.id || null;
  if (!subAccId) return null;
  return (
    <div className="av-phone-fullroute av-phone-fullroute--profile" data-role="phone-profile-fullroute">
      <AestheticPhoneProfile
        subAccId={subAccId}
        mode="other"
        initialTab={stack?.tab || "posts"}
        onClose={onClose}
        onOpenBoardsDetail={onOpenBoardsDetail}
      />
    </div>
  );
}

function metricFromPost(post, keys = [], fallback = 0) {
  for (const key of keys) {
    const value = post?.[key] ?? post?.raw?.[key];
    const next = Number(value);
    if (Number.isFinite(next)) return Math.max(0, next);
  }
  return fallback;
}

function formatProfilePostDate(value) {
  const date = new Date(value || "");
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function profilePostMedia(post) {
  const decorate = (entries, source) => {
    const sourceMedia = source?.media || source?.media_items || source?.attachments;
    const sourceEntries = Array.isArray(sourceMedia) ? sourceMedia : [];
    return entries.map((entry, index) => ({
      ...entry,
      alt: String(
        sourceEntries[index]?.alt ||
        sourceEntries[index]?.altText ||
        sourceEntries[index]?.alt_text ||
        sourceEntries[index]?.description ||
        ""
      ).trim(),
    }));
  };
  const fromRaw = extractMediaList(post?.raw || null);
  if (fromRaw.length) return decorate(fromRaw, post?.raw);
  const fromPost = extractMediaList(post || null);
  if (fromPost.length) return decorate(fromPost, post);
  return post?.mediaUrl ? [{
    url: post.mediaUrl,
    type: post.mediaType || "",
    alt: String(post?.alt || post?.altText || post?.raw?.alt || post?.raw?.altText || "").trim(),
  }] : [];
}

function profilePostImageAlt(post, entry = {}, index = 0, count = 1) {
  const explicit = String(entry?.alt || "").trim();
  if (explicit) return explicit;
  const caption = String(post?.text || post?.raw?.caption || post?.caption || "").trim();
  const position = count > 1 ? ` (${index + 1} of ${count})` : "";
  return caption ? `${caption}${position}` : `Profile post image${position}`;
}

function commentDisplayName(comment = {}) {
  const profile = comment?.author?.profiledata || comment?.author || comment?.user || {};
  return String(
    profile.displayName ||
    profile.name ||
    comment?.displayName ||
    comment?.display_name ||
    profile.username ||
    comment?.username ||
    "User"
  ).trim();
}

function commentUsername(comment = {}) {
  const profile = comment?.author?.profiledata || comment?.author || comment?.user || {};
  return String(
    profile.username ||
    comment?.username ||
    comment?.authorUsername ||
    comment?.author_username ||
    "user"
  ).replace(/^@+/, "").trim();
}

function commentAvatar(comment = {}) {
  const profile = comment?.author?.profiledata || comment?.author || comment?.user || {};
  return String(
    profile.pfp ||
    profile.profile_picture ||
    profile.avatar ||
    comment?.avatar ||
    comment?.authorAvatar ||
    ""
  ).trim();
}

function commentText(comment = {}) {
  return String(comment?.text_content || comment?.text || comment?.content || comment?.body || "Comment").trim();
}

function ProfilePostViewerPortal({ children }) {
  if (typeof document === "undefined") return children;
  const mountNode = document.querySelector(PROFILE_VIEWER_PORTAL_SELECTOR);
  return mountNode ? createPortal(children, mountNode) : children;
}

function ProfilePostScrollView({
  items,
  identity,
  commentsOpenByPostId,
  commentsByPostId,
  commentsLoadingByPostId,
  commentsErrorByPostId,
  onClose,
  onToggleComments,
  onRetryComments,
  onSharePost,
}) {
  const viewerRef = useRef(null);
  const backButtonRef = useRef(null);
  const scrollRef = useRef(null);
  const titleId = `${useId().replace(/:/g, "")}-profile-posts-title`;
  // Back and the arrow slide the view away as a finished swipe does; a finished swipe has moved it off already.
  const slideClose = useCallback(() => {
    if (swipeBackFinishing()) { onClose?.(); return; }
    animateSwipeBack({ element: viewerRef, back: onClose });
  }, [onClose]);
  useDismissLayer(true, slideClose);
  // A carousel at its first picture lets the edge swipe go back; one scrolled along keeps the swipe for itself.
  useSwipeBack({ element: viewerRef, onBack: onClose });
  const rows = Array.isArray(items) ? items.filter((item) => item?.id) : [];
  const firstRowId = rows[0]?.id || "";

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || typeof document === "undefined") return undefined;
    const restoreFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const runtimeRoot = viewer.parentElement;
    // Release 2.2.17 (owner item 9, freezes): shared, counted holds; see utils/backgroundInert.js.
    const releaseBackground = holdBackgroundInertAll(
      Array.from(runtimeRoot?.children || [])
        .filter((node) => node !== viewer && !node.hasAttribute("data-av-sheet-surface")),
      { ariaHidden: true },
    );

    const focusFrame = window.requestAnimationFrame(() => {
      backButtonRef.current?.focus?.({ preventScroll: true });
    });
    const onKeyDown = (event) => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose?.();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(viewer.querySelectorAll(PROFILE_VIEWER_FOCUSABLE_SELECTOR))
        .filter((node) => node instanceof HTMLElement && node.getClientRects().length > 0);
      if (!focusable.length) {
        event.preventDefault();
        viewer.focus({ preventScroll: true });
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", onKeyDown);
      releaseBackground();
      if (restoreFocus?.isConnected) restoreFocus.focus({ preventScroll: true });
    };
  }, [onClose]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    try {
      node.scrollTo({ top: 0, behavior: "instant" });
    } catch {
      node.scrollTop = 0;
    }
  }, [firstRowId]);

  if (!rows.length) return null;

  return (
    <section
      ref={viewerRef}
      className="av-phone-profile-post-viewer"
      data-role="profile-post-scroll-view"
      data-av-profile-viewer="true"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <header className="av-phone-profile-post-viewer__bar">
        <button
          ref={backButtonRef}
          type="button"
          className="av-phone-profile-post-viewer__back"
          onClick={slideClose}
          aria-label="Back to profile"
        >
          <ArrowLeft size={19} />
          <em>Profile</em>
        </button>
        <h2 id={titleId}>Posts</h2>
        <span className="av-phone-profile-post-viewer__barSpacer" aria-hidden="true" />
      </header>

      <div ref={scrollRef} className="av-phone-profile-post-viewer__scroll" data-role="profile-post-scroll-container">
        {rows.map((post, index) => {
          const postId = String(post.id || `profile-post-${index}`);
          return (
            <ProfilePostArticle
              key={`profile-post-view-${postId}`}
              post={post}
              postId={postId}
              identity={identity}
              commentsOpen={!!commentsOpenByPostId[postId]}
              comments={Array.isArray(commentsByPostId[postId]) ? commentsByPostId[postId] : []}
              commentsLoading={!!commentsLoadingByPostId[postId]}
              commentsError={commentsErrorByPostId[postId] || ""}
              onToggleComments={onToggleComments}
              onRetryComments={onRetryComments}
              onSharePost={onSharePost}
            />
          );
        })}
      </div>
    </section>
  );
}

// Requests for liked/saved state already in flight (one per post and account).
const profileEngagementReads = new Set();

// 2.2.17 item 8 (owner): in someone's profile, like and save act at once (as in
// Post Focus), a double tap on the picture likes, the comment icon opens the
// comments as a half overlay, and "View comments" keeps its inline dropdown.
function ProfilePostArticle({
  post,
  postId,
  identity,
  commentsOpen,
  comments,
  commentsLoading,
  commentsError,
  onToggleComments,
  onRetryComments,
  onSharePost,
}) {
  const { userSubAccount, emitIntent, setRouteState } = useVerse();
  const runtime = useVerseRuntime();
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType || userSubAccount?.versetype) || "aesthetics";
  const verseId = runtime.verseId;
  const account = useContext(AuthContext)?.user?.id;
  const articleRef = useRef(null);
  const counted = useMemo(() => ({
    ...post,
    likeCount: metricFromPost(post, ["likeCount", "like_count", "likes"], 0),
    commentCount: metricFromPost(post, ["commentCount", "comment_count", "comments"], 0),
    saveCount: metricFromPost(post, ["saveCount", "save_count", "saves"], 0),
  }), [post]);
  const engagement = usePostEngagement(counted, { verseType, verseId });
  const { liked, likeKnown, saved, toggleLike: toggleEngagementLike } = engagement;
  const [sheet, setSheet] = useState(null);
  const [presentSheet, setPresentSheet] = useState(null);
  const [likeBurst, setLikeBurst] = useState(0);
  const [likePulse, setLikePulse] = useState(0);
  const canEngage = Boolean(canonicalAestheticPostId(post?.id)) && !isLocalPostId(post?.id);

  // Keep a closing sheet mounted for its exit, as Post Focus does.
  useEffect(() => {
    let timer = 0;
    if (sheet) setPresentSheet(sheet);
    else if (presentSheet) timer = window.setTimeout(() => setPresentSheet(null), 220);
    return () => { if (timer) window.clearTimeout(timer); };
  }, [sheet, presentSheet]);

  // A profile list carries no liked/saved state for the viewer. Read it from
  // the post's own endpoints the first time the card is on screen.
  const needsState = canEngage && account != null && (!likeKnown || saved === undefined);
  useEffect(() => {
    const node = articleRef.current;
    if (!needsState || !node) return undefined;
    const key = `${account}:${verseId}:${post.id}`;
    const hydrate = () => {
      if (profileEngagementReads.has(key)) return;
      profileEngagementReads.add(key);
      const stamp = versePostStamp(account);
      Promise.allSettled([
        axios.get("/verses/feed/item", { params: { verseType, verseId, postId: post.id, relatedLimit: 1 } }),
        axios.get("/verses/boards/my-saves", { params: { verseType, verseId, postId: post.id } }),
      ]).then(([item, saves]) => {
        const data = item.status === "fulfilled" ? item.value?.data || {} : {};
        const raw = data.post || data.item?.post || data.item || null;
        if (raw) observeVersePosts(account, [{ id: post.id, raw }], stamp);
        const ids = saves.status === "fulfilled" ? saves.value?.data?.boardIds : null;
        if (Array.isArray(ids)) observeVersePosts(account, [{ id: post.id, raw: { savedByMe: ids.length > 0 } }], stamp);
      }).finally(() => profileEngagementReads.delete(key));
    };
    if (typeof IntersectionObserver === "undefined") {
      hydrate();
      return undefined;
    }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      hydrate();
    }, { threshold: 0.2 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [account, needsState, post.id, verseId, verseType]);

  const toggleLike = useCallback(() => {
    if (!canEngage) return;
    if (!liked) setLikePulse((value) => value + 1);
    void toggleEngagementLike();
  }, [canEngage, liked, toggleEngagementLike]);
  const likeFromMedia = useCallback(() => {
    if (!canEngage) return;
    setLikeBurst((value) => value + 1);
    if (liked) return;
    setLikePulse((value) => value + 1);
    void toggleEngagementLike(true);
  }, [canEngage, liked, toggleEngagementLike]);

  const closeSheet = useCallback(() => {
    setSheet((current) => {
      // New comments from the overlay show in the open dropdown too.
      if (current === "comments" && commentsOpen) onRetryComments?.(postId);
      return null;
    });
  }, [commentsOpen, onRetryComments, postId]);

  const caption = post.text || post.raw?.caption || "";
  // Subaccount posts come back without author identity (the
  // /subacc/:id/posts endpoint selects post columns only), so
  // normalizePost falls back to the "anon" sentinel. Every post in this
  // viewer belongs to the profile we already loaded, so resolve the
  // author from `identity` whenever the post's subaccount matches it
  // (the avatar above already assumes this).
  const postAuthorSubAccId = post.authorSubAccId ?? post.raw?.subAccId ?? post.raw?.verse_subaccount_id;
  const isOwnerPost =
    identity.subAccId != null &&
    (postAuthorSubAccId == null || String(postAuthorSubAccId) === String(identity.subAccId));
  const authorName = (isOwnerPost ? identity.displayName : post.authorName) || identity.displayName || "User";
  const authorUsername = (isOwnerPost ? identity.username : post.authorUsername) || identity.username || "user";
  const createdAt = post.raw?.createdAt || post.raw?.created_at || post.createdAt || post.created_at;
  const profileData = userSubAccount?.profiledata || {};

  return (
    <article
      ref={articleRef}
      className="av-phone-profile-post"
      data-role="profile-post-view-item"
      data-post-id={postId}
    >
      <header className="av-phone-profile-post__author">
        <span className="av-phone-profile-post__avatar">
          {identity.avatar ? (
            <img src={identity.avatar} alt={`${authorName}'s profile picture`} />
          ) : <em aria-hidden="true">{authorName.slice(0, 1)}</em>}
        </span>
        <span className="av-phone-profile-post__authorText">
          <b>{authorName}</b>
          <em>@{authorUsername}{createdAt ? ` · ${formatProfilePostDate(createdAt)}` : ""}</em>
        </span>
      </header>

      <ProfilePostNativeCarousel post={post} onDoubleTap={canEngage ? likeFromMedia : undefined} likeBurst={likeBurst} />

      <div className="av-phone-profile-post__meta">
        <div ref={engagement.ref} className="av-phone-profile-post__stats" data-role="profile-post-inline-stats">
          <button
            type="button"
            className={`av-phone-profile-post__action${liked ? " is-on" : ""}`}
            data-action="like"
            aria-pressed={liked ? "true" : "false"}
            aria-label={`${liked ? "Unlike" : "Like"} post, ${formatCount(engagement.likeCount)} likes`}
            disabled={!canEngage}
            onClick={toggleLike}
          >
            <Heart key={likePulse} className={likePulse ? "rora-like-pop" : undefined} size={17} fill={liked ? "currentColor" : "none"} />
            {formatCount(engagement.likeCount)}
          </button>
          <button
            type="button"
            className="av-phone-profile-post__action"
            data-action="comment"
            aria-label={`Open comments, ${formatCount(engagement.commentCount)} comments`}
            disabled={!canEngage}
            onClick={() => setSheet("comments")}
          >
            <MessageCircle size={17} />
            {formatCount(engagement.commentCount)}
          </button>
          <button
            type="button"
            className={`av-phone-profile-post__action${saved ? " is-saved" : ""}`}
            data-action="save"
            aria-label={`${saved ? "Saved. Change boards" : "Save to board"}, ${formatCount(engagement.saveCount)} saves`}
            disabled={!canEngage}
            onClick={() => setSheet("save")}
          >
            <Bookmark size={17} fill={saved ? "currentColor" : "none"} />
            {formatCount(engagement.saveCount)}
          </button>
          <button type="button" aria-label="Share" onClick={() => onSharePost?.(post)}>
            <Share2 size={17} />
            Share
          </button>
        </div>

        {caption ? <p className="av-phone-profile-post__caption">{caption}</p> : null}

        <button
          type="button"
          className="av-phone-profile-post__commentsToggle"
          data-open={commentsOpen ? "true" : "false"}
          onClick={() => onToggleComments?.(postId)}
        >
          {commentsOpen ? "Hide comments" : <>View comments{engagement.commentCount ? ` (${formatCount(engagement.commentCount)})` : ""}</>}
        </button>

        {commentsOpen ? (
          <ProfilePostComments
            comments={comments}
            loading={commentsLoading}
            error={commentsError}
            onRetry={() => onRetryComments?.(postId)}
          />
        ) : null}
      </div>

      {presentSheet === "comments" && canEngage ? (
        <CommentsSheet
          open={sheet === "comments"}
          postId={String(post.id)}
          verseType={verseType}
          verseId={verseId}
          ownerSubAccId={postAuthorSubAccId ?? identity.subAccId ?? null}
          ownerUsername={authorUsername}
          viewerUserId={runtime.userId || null}
          viewerSubAccId={userSubAccount?.id || runtime.subaccountId || null}
          viewerUsername={profileData.username || userSubAccount?.username || null}
          viewerProfile={{
            username: profileData.username || userSubAccount?.username || null,
            displayName: profileData.displayName || profileData.name || null,
            pfp: profileData.pfp || profileData.profile_picture || null,
          }}
          onClose={closeSheet}
        />
      ) : null}
      {presentSheet === "save" && canEngage ? (
        <SaveSheet
          open={sheet === "save"}
          postId={String(post.id)}
          verseType={verseType}
          verseId={verseId}
          subAccId={userSubAccount?.id || runtime.subaccountId || null}
          engagement={engagement}
          onClose={closeSheet}
          onBoardMutation={() => {
            emitIntent?.({ type: "BOARD_CONTENT_UPDATED", from: "AestheticPhoneProfile", payload: { source: "profile_save_sheet" } });
            setRouteState?.((state) => ({ ...(state || {}), boardMutationNonce: Date.now() }));
          }}
        />
      ) : null}
    </article>
  );
}

function ProfilePostNativeCarousel({ post, onDoubleTap, likeBurst = 0 }) {
  const viewportRef = useRef(null);
  const media = useMemo(() => profilePostMedia(post), [post]);
  const [active, setActive] = useState(0);
  const doubleTap = useDoubleTapAction({ enabled: typeof onDoubleTap === "function", onDoubleTap });

  useEffect(() => {
    setActive(0);
    if (viewportRef.current) viewportRef.current.scrollLeft = 0;
  }, [post?.id]);

  const onScroll = useCallback(() => {
    const node = viewportRef.current;
    if (!node || media.length <= 1) return;
    const width = node.clientWidth || 1;
    const next = Math.max(0, Math.min(media.length - 1, Math.round(node.scrollLeft / width)));
    setActive((prev) => (prev === next ? prev : next));
  }, [media.length]);

  const goTo = useCallback((index) => {
    const node = viewportRef.current;
    if (!node) return;
    const next = Math.max(0, Math.min(media.length - 1, index));
    try {
      node.scrollTo({ left: next * (node.clientWidth || 1), behavior: "smooth" });
    } catch {
      node.scrollLeft = next * (node.clientWidth || 1);
    }
    setActive(next);
  }, [media.length]);

  if (!media.length) {
    return (
      <div className="av-phone-profile-post__media is-empty" data-role="profile-post-carousel">
        <span>Media unavailable</span>
      </div>
    );
  }

  return (
    <div className="av-phone-profile-post__media" data-role="profile-post-carousel" data-count={media.length}>
      <div
        ref={viewportRef}
        className="av-phone-profile-post__carouselViewport"
        onScroll={onScroll}
        onDoubleClick={doubleTap.onDoubleClick}
        onTouchStart={doubleTap.onTouchStart}
        onTouchMove={doubleTap.onTouchMove}
        onTouchEnd={doubleTap.onTouchEnd}
        onTouchCancel={doubleTap.onTouchCancel}
      >
        <div className="av-phone-profile-post__carouselTrack">
          {media.map((entry, index) => {
            const isVideo = String(entry.type || "").toLowerCase().startsWith("video");
            return (
              <div key={`profile-post-media-${post?.id || "post"}-${index}`} className="av-phone-profile-post__slide">
                {isVideo ? (
                  <PostVideo post={post.raw} src={entry.url} controls playsInline preload="metadata" />
                ) : (
                  <PostImage post={post.raw}
                    src={entry.url}
                    alt={profilePostImageAlt(post, entry, index, media.length)}
                    loading="lazy"
                    draggable={false}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
      <LikeBurst burst={likeBurst} />
      {media.length > 1 ? (
        <div className="av-phone-profile-post__dots" aria-label="Post media">
          {media.map((_, index) => (
            <button
              key={`profile-post-dot-${post?.id || "post"}-${index}`}
              type="button"
              data-active={active === index ? "true" : "false"}
              onClick={() => goTo(index)}
              aria-label={`Show media ${index + 1}`}
              aria-current={active === index ? "true" : undefined}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ProfilePostComments({ comments, loading, error, onRetry }) {
  if (loading && !comments.length) return <p className="av-phone-profile-post__commentsHint">Loading comments…</p>;
  if (error && !comments.length) {
    return (
      <ProfileInlineState message={error} onRetry={onRetry} role="alert" compact />
    );
  }
  if (!comments.length) return <p className="av-phone-profile-post__commentsHint">No comments yet.</p>;
  return (
    <div
      className="av-phone-profile-post__comments"
      data-role="profile-post-comments"
      aria-busy={loading ? "true" : "false"}
    >
      {error ? (
        <ProfileInlineState
          message={`${error} Showing the last comments we loaded.`}
          onRetry={onRetry}
          role="alert"
          compact
        />
      ) : null}
      {loading ? <p className="av-phone-profile-post__commentsHint" role="status">Refreshing comments…</p> : null}
      {comments.map((comment, index) => {
        const name = commentDisplayName(comment);
        const username = commentUsername(comment);
        const avatar = commentAvatar(comment);
        return (
          <article key={`profile-post-comment-${comment?.id || index}`} className="av-phone-profile-post__comment">
            <span className="av-phone-profile-post__commentAvatar">
              {avatar ? <img src={avatar} alt={`${name}'s profile picture`} /> : <em aria-hidden="true">{name.slice(0, 1)}</em>}
            </span>
            <span>
              <b>{name}</b>
              <em>@{username}</em>
              <p>{commentText(comment)}</p>
            </span>
          </article>
        );
      })}
    </div>
  );
}

function ProfileState({ kind, title, body = "", onRetry }) {
  return (
    <div className="av-phone-state" data-state={kind}>
      <h3>{title}</h3>
      {body ? <p>{body}</p> : null}
      {onRetry ? <button type="button" onClick={onRetry}>Retry</button> : null}
    </div>
  );
}

function ProfileInlineState({ message, onRetry, role = "status", compact = false }) {
  return (
    <div
      className={`av-phone-profile__inlineState${compact ? " is-compact" : ""}`}
      role={role}
    >
      <span>{message}</span>
      {onRetry ? <button type="button" onClick={onRetry}>Retry</button> : null}
    </div>
  );
}

function ProfileGrid({
  items,
  loading,
  error,
  empty,
  isSelf,
  onOpenPost,
  onEditPost,
  onRetry,
  role,
}) {
  if (loading && !items.length) {
    return (
      <div className="av-phone-profile-grid is-loading" data-role={role} aria-busy="true">
        {Array.from({ length: 9 }).map((_, index) => <span key={index} />)}
      </div>
    );
  }
  if (error && !items.length) {
    return (
      <div className="av-phone-profile__empty" data-state="error">
        <h4>Could not load this collection.</h4>
        <p>{error}</p>
        {onRetry ? <button type="button" onClick={onRetry}>Retry</button> : null}
      </div>
    );
  }
  if (!items.length) {
    return <div className="av-phone-profile__empty" data-state="empty">{empty}</div>;
  }
  return (
    <div
      className="av-phone-profile-grid"
      data-role={role}
      aria-busy={loading ? "true" : "false"}
    >
      {error ? (
        <ProfileInlineState
          message={`${error} Available items remain visible while you retry.`}
          onRetry={onRetry}
          role="alert"
          compact
        />
      ) : null}
      {loading ? <p className="av-phone-profile__refreshing" role="status">Refreshing…</p> : null}
      {items.map((post, index) => {
        const mediaEntry = profilePostMedia(post)[0] || {};
        const caption = String(post?.text || post?.raw?.caption || post?.caption || "").trim();
        const openLabel = caption ? `Open post: ${caption}` : `Open profile post ${index + 1}`;
        return (
          <article key={`${post.id}-${index}`} className="av-phone-profile-grid__item">
            <button
              type="button"
              className="av-phone-profile-grid__open"
              data-role="profile-post-open"
              aria-label={openLabel}
              onClick={() => onOpenPost?.(post, items)}
            >
              {post.mediaUrl ? (
                <PostImage post={post.raw}
                  src={post.mediaUrl}
                  alt={profilePostImageAlt(post, mediaEntry, 0, 1)}
                  loading="lazy"
                  draggable={false}
                />
              ) : <span>{caption || "Post without media"}</span>}
              {post.boardTitle ? <em>{post.boardTitle}</em> : null}
            </button>
            {isSelf && onEditPost ? (
              <button
                type="button"
                className="av-phone-profile-grid__edit"
                aria-label="Edit post"
                aria-description={caption ? `Edit ${caption}` : `Edit profile post ${index + 1}`}
                onClick={(event) => onEditPost(event, post)}
              >
                <Pencil size={13} />
              </button>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}

function ProfileBoards({ boards, loading, error, onRetry, onOpenBoard }) {
  if (loading && !boards.length) {
    return (
      <div className="av-phone-profile-boards is-loading" data-role="profile-boards-grid" aria-busy="true">
        {Array.from({ length: 4 }).map((_, index) => <span key={index} />)}
      </div>
    );
  }
  if (error && !boards.length) {
    return (
      <div className="av-phone-profile__empty" data-state="error">
        <h4>Could not load boards.</h4>
        <p>{error}</p>
        {onRetry ? <button type="button" onClick={onRetry}>Retry</button> : null}
      </div>
    );
  }
  if (!boards.length) {
    return (
      <div className="av-phone-profile__empty" data-state="empty">
        <h4>No boards yet.</h4>
        <p>Boards collect saved posts and references — build your first from a post&apos;s save sheet.</p>
      </div>
    );
  }
  return (
    <div
      className="av-phone-profile-boards"
      data-role="profile-boards-grid"
      aria-busy={loading ? "true" : "false"}
    >
      {error ? (
        <ProfileInlineState
          message={`${error} Showing the last boards we loaded.`}
          onRetry={onRetry}
          role="alert"
          compact
        />
      ) : null}
      {loading ? <p className="av-phone-profile__refreshing" role="status">Refreshing…</p> : null}
      {boards.map((board) => (
        <button key={board.id} type="button" className="av-phone-board-card" onClick={() => onOpenBoard?.(board)}>
          <AestheticPhoneBoardCover board={board} />
          <span className="av-phone-board-card__meta">
            <b>{board.title}</b>
            <em>{boardCountLabel(board, formatCount)} items{board.isPrivate ? " · private" : ""}</em>
          </span>
        </button>
      ))}
    </div>
  );
}
