import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  X,
} from "lucide-react";
import axios from "../../axios.jsx";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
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
import { buildTrackerTagModel, readTrackerSnapshot } from "../aestheticTrackerTag.js";

const PROFILE_TABS = ["posts", "boards", "saved"];
const PROFILE_VIEWER_PORTAL_SELECTOR =
  '.rora-verse-runtime.is-phone[data-archetype="aesthetic"] .av-phone-shell';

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

export default function AestheticPhoneProfile({
  subAccId = null,
  mode = "own",
  onOpenScreen,
  onOpenActivity,
  onOpenBoardsDetail,
  onClose,
  initialTab = "posts",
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

  const [activeTab, setActiveTab] = useState(PROFILE_TABS.includes(initialTab) ? initialTab : "posts");
  const [profilePayload, setProfilePayload] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [posts, setPosts] = useState([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [postsError, setPostsError] = useState("");
  const [boards, setBoards] = useState([]);
  const [boardsLoading, setBoardsLoading] = useState(false);
  const [boardsError, setBoardsError] = useState("");
  const [savedPosts, setSavedPosts] = useState([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState("");
  const [isFollowing, setIsFollowing] = useState(false);
  const [requestPending, setRequestPending] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [messageBusy, setMessageBusy] = useState(false);
  const [dmThreadId, setDmThreadId] = useState(null);
  const [profileViewer, setProfileViewer] = useState(null);
  const [commentsOpenByPostId, setCommentsOpenByPostId] = useState({});
  const [commentsByPostId, setCommentsByPostId] = useState({});
  const [commentsLoadingByPostId, setCommentsLoadingByPostId] = useState({});
  const [commentsErrorByPostId, setCommentsErrorByPostId] = useState({});
  const profileViewerHistoryRef = useRef(false);

  useEffect(() => {
    setActiveTab(PROFILE_TABS.includes(initialTab) ? initialTab : "posts");
  }, [initialTab, targetSubAccId]);

  const loadProfile = useCallback(async () => {
    if (!targetSubAccId) {
      setProfileLoading(false);
      setProfileError("Profile target is missing.");
      return;
    }
    setProfileLoading(true);
    setProfileError("");
    try {
      const response = await axios.get(`/verses/users/subacc/${targetSubAccId}`, {
        params: { verseType: resolvedVerseType, verseId: resolvedVerseId },
      });
      const payload = response.data || null;
      setProfilePayload(payload);
      setIsFollowing(Boolean(payload?.isFollowing));
      setRequestPending(Boolean(payload?.requestPendingOutgoing || payload?.user?.privacy?.requestPendingOutgoing));
      setDmThreadId(payload?.dmThreadId || payload?.threadId || null);
    } catch (error) {
      setProfilePayload(null);
      setProfileError(error?.response?.data?.error || "Failed to load profile.");
    } finally {
      setProfileLoading(false);
    }
  }, [resolvedVerseId, resolvedVerseType, targetSubAccId]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const identity = useMemo(() => (
    buildProfileIdentity({ payload: profilePayload, userSubAccount, verseSettings })
  ), [profilePayload, userSubAccount, verseSettings]);

  const viewerId = profilePayload?.me?.id || runtime.subaccountId || userSubAccount?.id || null;
  const profileSubAccId = profilePayload?.user?.id || targetSubAccId || null;
  const isSelf = profileSubAccId != null && viewerId != null && String(profileSubAccId) === String(viewerId);
  const privacy = readPrivacy(profilePayload);

  // Banner "core aesthetic" tag, derived from the viewer's own cached tracker
  // snapshot. Only the viewer's snapshot is cached client-side, so this is
  // gated to the own-profile banner (which is the only place the tag renders).
  const trackerTag = useMemo(
    () => buildTrackerTagModel(readTrackerSnapshot(userSubAccount)),
    [userSubAccount]
  );

  // Tracker "your aesthetic shifted" indicator — shared signal so desktop,
  // tablet, and mobile agree on what counts as a change. Reads the cached
  // snapshot off the viewer's own subaccount (no extra request).
  const { hasChange: trackerHasChange, markSeen: markTrackerSeen } = useTrackerChangeIndicator({
    userSubAccount,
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

  const loadContent = useCallback(async () => {
    if (!profileSubAccId || privateBlocked) {
      setPosts([]);
      setBoards([]);
      setSavedPosts([]);
      setPostsLoading(false);
      setBoardsLoading(false);
      setSavedLoading(false);
      return;
    }
    setPostsLoading(true);
    setBoardsLoading(true);
    setSavedLoading(true);
    setPostsError("");
    setBoardsError("");
    setSavedError("");

    const [postsResult, boardsResult, savedResult] = await Promise.allSettled([
      axios.get(`/verses/users/subacc/${profileSubAccId}/posts`, {
        params: { verseType: resolvedVerseType, verseId: resolvedVerseId, limit: 72 },
      }),
      axios.get("/verses/boards", {
        params: {
          verseType: resolvedVerseType,
          verseId: resolvedVerseId,
          subAccId: profileSubAccId,
          previewPerBoard: 4,
          limit: 80,
        },
      }),
      axios.get(`/verses/users/subacc/${profileSubAccId}/saved`, {
        params: { verseType: resolvedVerseType, verseId: resolvedVerseId, limit: 120 },
      }),
    ]);

    if (postsResult.status === "fulfilled") {
      const rows = Array.isArray(postsResult.value?.data?.posts) ? postsResult.value.data.posts : [];
      setPosts(rows.map(normalizePost).filter((post) => post.id));
    } else {
      setPosts([]);
      setPostsError(postsResult.reason?.response?.data?.error || "Could not load posts.");
    }

    if (boardsResult.status === "fulfilled") {
      const rows = Array.isArray(boardsResult.value?.data?.boards) ? boardsResult.value.data.boards : [];
      setBoards(rows.map(normalizeBoard).filter((board) => board.id));
    } else {
      setBoards([]);
      setBoardsError(boardsResult.reason?.response?.data?.error || "Could not load boards.");
    }

    if (savedResult.status === "fulfilled") {
      const rows = readRowsFromPayload(savedResult.value?.data || {}, ["savedPosts", "posts", "saved"]);
      setSavedPosts(rows.map(normalizeSavedPostRow).filter(Boolean));
    } else {
      setSavedPosts([]);
      setSavedError(savedResult.reason?.response?.data?.error || "Could not load saved posts.");
    }

    setPostsLoading(false);
    setBoardsLoading(false);
    setSavedLoading(false);
  }, [privateBlocked, profileSubAccId, resolvedVerseId, resolvedVerseType]);

  useEffect(() => {
    void loadContent();
  }, [loadContent, routeState?.boardMutationNonce, routeState?.profileBoardsNonce]);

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
  const savedGridLoading = savedLoading && !savedItems.length;
  const savedGridError = savedItems.length ? "" : (savedError || boardsError);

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
    if (typeof window !== "undefined" && !profileViewerHistoryRef.current) {
      window.history.pushState(
        { ...(window.history.state || {}), avProfilePostViewer: true },
        "",
        window.location.href
      );
      profileViewerHistoryRef.current = true;
    }
  }, [isSelf, posts]);

  const closeProfileViewer = useCallback(() => {
    if (typeof window !== "undefined" && profileViewerHistoryRef.current && window.history.state?.avProfilePostViewer) {
      window.history.back();
      return;
    }
    profileViewerHistoryRef.current = false;
    setProfileViewer(null);
    setCommentsOpenByPostId({});
  }, []);

  useEffect(() => {
    if (!profileViewer) return undefined;
    const closeNow = () => {
      profileViewerHistoryRef.current = false;
      setProfileViewer(null);
      setCommentsOpenByPostId({});
    };
    const onPopState = () => closeNow();
    const onKey = (event) => {
      if (event.key === "Escape") closeProfileViewer();
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("keydown", onKey);
    };
  }, [closeProfileViewer, profileViewer]);

  const loadProfilePostComments = useCallback(async (postId) => {
    const key = String(postId || "");
    if (!key || commentsByPostId[key] || commentsLoadingByPostId[key]) return;
    setCommentsLoadingByPostId((prev) => ({ ...prev, [key]: true }));
    setCommentsErrorByPostId((prev) => ({ ...prev, [key]: "" }));
    try {
      const response = await axios.get(`/verses/posts/${key}/comments`, {
        params: { verseType: resolvedVerseType, verseId: resolvedVerseId },
      });
      const data = response.data || {};
      const rows = Array.isArray(data.comments)
        ? data.comments
        : Array.isArray(data.items)
          ? data.items
          : [];
      setCommentsByPostId((prev) => ({ ...prev, [key]: rows }));
    } catch (error) {
      setCommentsErrorByPostId((prev) => ({
        ...prev,
        [key]: error?.response?.data?.error || "Could not load comments.",
      }));
    } finally {
      setCommentsLoadingByPostId((prev) => ({ ...prev, [key]: false }));
    }
  }, [commentsByPostId, commentsLoadingByPostId, resolvedVerseId, resolvedVerseType]);

  const toggleProfilePostComments = useCallback((postId) => {
    const key = String(postId || "");
    if (!key) return;
    setCommentsOpenByPostId((prev) => {
      const nextOpen = !prev[key];
      if (nextOpen) void loadProfilePostComments(key);
      return { ...prev, [key]: nextOpen };
    });
  }, [loadProfilePostComments]);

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
      },
      meta: { source: "phone_profile_post_viewer" },
    });
  }, [emitIntent, resolvedVerseType]);

  const openMessage = useCallback(async () => {
    if (!profileSubAccId || isSelf || messageBusy) return;
    if (dmThreadId) {
      emitIntent({
        type: "OPEN_DM_THREAD",
        from: "AestheticPhoneProfile",
        payload: { threadId: dmThreadId, label: identity.displayName, verseType: resolvedVerseType, verseId: resolvedVerseId },
      });
      return;
    }

    setMessageBusy(true);
    try {
      const response = await axios.post("/verses/dm/thread", {
        verseType: resolvedVerseType,
        verseId: resolvedVerseId,
        participantSubAccIds: [profileSubAccId],
        isGroup: false,
      });
      const threadId = response.data?.thread?.id;
      if (threadId) {
        setDmThreadId(threadId);
        emitIntent({
          type: "OPEN_DM_THREAD",
          from: "AestheticPhoneProfile",
          payload: { threadId, label: identity.displayName, verseType: resolvedVerseType, verseId: resolvedVerseId },
        });
      }
    } catch {
      // The existing DM thread endpoint is authoritative; failed creates leave the UI unchanged.
    } finally {
      setMessageBusy(false);
    }
  }, [dmThreadId, emitIntent, identity.displayName, isSelf, messageBusy, profileSubAccId, resolvedVerseId, resolvedVerseType]);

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
      <button type="button" disabled={messageBusy || privateBlocked} onClick={openMessage}>
        <MessageCircle size={16} />
        Message
      </button>
    </div>
  );

  const sectionClass = [
    "av-phone-profile",
    isLayer ? "av-phone-profile--layer" : "",
    privateBlocked ? "is-private-blocked" : "",
  ].filter(Boolean).join(" ");

  return (
    <section
      className={sectionClass}
      data-role={isLayer ? "phone-profile-stack" : "phone-profile"}
      data-profile-mode={isSelf ? "own" : "other"}
      data-private-blocked={privateBlocked ? "true" : "false"}
    >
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

      {profileLoading ? (
        <ProfileState kind="loading" title="Loading profile." />
      ) : null}

      {!profileLoading && profileError ? (
        <ProfileState kind="error" title="Profile could not load." body={profileError} onRetry={loadProfile} />
      ) : null}

      {!profileLoading && !profileError ? (
        <>
          <div className="av-phone-profile__hero" data-role="profile-collage-banner">
            {identity.banner ? <img src={identity.banner} alt="" draggable={false} /> : null}
            <div className="av-phone-profile__heroTexture" aria-hidden="true" />
            {!isLayer ? (
              // A "window" into the tracker: it wears the same verse palette the
              // phone tracker does (gold accents + cream label), so the tag and
              // the tracker read as the same surface. The aesthetic NAME is the
              // only variable — color is intentionally the tracker's, not the
              // per-aesthetic snapshot accent.
              <span
                className="av-phone-profile__vibe av-phone-profile__vibe--banner"
                data-role="profile-banner-vibe"
                data-tracker-status={trackerTag?.status || undefined}
              >
                <Sparkles size={13} />
                {privacy.accountPrivate && isSelf ? (
                  "private account"
                ) : trackerTag ? (
                  <>
                    <span className="av-phone-profile__vibeLabel">{trackerTag.text}</span>
                    {trackerTag.showStatus ? (
                      <em className="av-phone-profile__vibeStatus">{trackerTag.statusLabel}</em>
                    ) : null}
                  </>
                ) : (
                  identity.vibe
                )}
              </span>
            ) : null}
          </div>

          <div className="av-phone-profile__identity">
            <div className="av-phone-profile__avatar" data-role="profile-avatar-overlap">
              {identity.avatar ? <img src={identity.avatar} alt="" draggable={false} /> : <span>{identity.displayName.slice(0, 1)}</span>}
            </div>
            <div className="av-phone-profile__nameBlock">
              <h2>{identity.displayName}</h2>
              <p>@{identity.username}</p>
            </div>
            {isSelf ? headerActions : null}
          </div>

          {identity.bio ? <p className="av-phone-profile__bio">{identity.bio}</p> : null}

          {!isSelf ? headerActions : null}

          <div className="av-phone-profile__stats" data-role="profile-stats">
            <span data-stat="followers"><b>{formatCount(identity.followersCount)}</b><em>followers</em></span>
            <span data-stat="following"><b>{formatCount(identity.followingCount)}</b><em>following</em></span>
          </div>

          {isSelf ? (
            <div className="av-phone-profile__rail" data-role="profile-quick-rail">
              <button
                type="button"
                onClick={openTracker}
                data-rail="tracker"
                data-has-change={trackerHasChange ? "true" : "false"}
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

          <div className="av-phone-profile__tabs" data-role="profile-tabs">
            {PROFILE_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                data-active={activeTab === tab ? "true" : "false"}
                onClick={() => setActiveTab(tab)}
              >
                {profileTabCountLabel(tab, tabCounts)}
              </button>
            ))}
          </div>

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
              role="profile-posts-grid"
            />
          ) : null}

          {!privateBlocked && activeTab === "boards" ? (
            <ProfileBoards
              boards={boards}
              loading={boardsLoading}
              error={boardsError}
              isSelf={isSelf}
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
              loading={savedGridLoading}
              error={savedGridError}
              empty={isSelf ? "No saved posts yet." : "No public saved items."}
              isSelf={false}
              onOpenPost={openPost}
              role="profile-saved-grid"
            />
          ) : null}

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
  const fromRaw = extractMediaList(post?.raw || null);
  if (fromRaw.length) return fromRaw;
  const fromPost = extractMediaList(post || null);
  if (fromPost.length) return fromPost;
  return post?.mediaUrl ? [{ url: post.mediaUrl, type: post.mediaType || "" }] : [];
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
  onSharePost,
}) {
  const scrollRef = useRef(null);
  const swipeRef = useRef(null);
  const rows = Array.isArray(items) ? items.filter((item) => item?.id) : [];
  const firstRowId = rows[0]?.id || "";

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    try {
      node.scrollTo({ top: 0, behavior: "instant" });
    } catch {
      node.scrollTop = 0;
    }
  }, [firstRowId]);

  const handlePointerDown = useCallback((event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const carousel = event.target?.closest?.(".av-phone-profile-post__carouselViewport") || null;
    swipeRef.current = {
      x: event.clientX,
      y: event.clientY,
      time: Date.now(),
      carousel,
      carouselScrollLeft: carousel?.scrollLeft || 0,
    };
  }, []);

  const handlePointerUp = useCallback((event) => {
    const start = swipeRef.current;
    swipeRef.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const elapsed = Date.now() - start.time;
    if (dx < 72 || Math.abs(dx) < Math.abs(dy) * 1.35 || elapsed > 900) return;
    if (start.carousel && start.carouselScrollLeft > 4) return;
    onClose?.();
  }, [onClose]);

  if (!rows.length) return null;

  return (
    <section
      className="av-phone-profile-post-viewer"
      data-role="profile-post-scroll-view"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        swipeRef.current = null;
      }}
    >
      <header className="av-phone-profile-post-viewer__bar">
        <button type="button" className="av-phone-profile-post-viewer__back" onClick={onClose} aria-label="Back to profile">
          <ArrowLeft size={19} />
          <em>Profile</em>
        </button>
        <span>Posts</span>
        <button type="button" onClick={onClose} aria-label="Close posts">
          <X size={19} />
        </button>
      </header>

      <div ref={scrollRef} className="av-phone-profile-post-viewer__scroll" data-role="profile-post-scroll-container">
        {rows.map((post, index) => {
          const postId = String(post.id || `profile-post-${index}`);
          const commentsOpen = !!commentsOpenByPostId[postId];
          const comments = Array.isArray(commentsByPostId[postId]) ? commentsByPostId[postId] : [];
          const commentsLoading = !!commentsLoadingByPostId[postId];
          const commentsError = commentsErrorByPostId[postId] || "";
          const commentCount = Math.max(
            metricFromPost(post, ["commentCount", "comment_count", "comments"], 0),
            comments.length
          );
          const likeCount = metricFromPost(post, ["likeCount", "like_count", "likes"], 0);
          const saveCount = metricFromPost(post, ["saveCount", "save_count", "saves"], 0);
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

          return (
            <article
              key={`profile-post-view-${postId}`}
              className="av-phone-profile-post"
              data-role="profile-post-view-item"
              data-post-id={postId}
            >
              <header className="av-phone-profile-post__author">
                <span className="av-phone-profile-post__avatar">
                  {identity.avatar ? <img src={identity.avatar} alt="" /> : <em>{authorName.slice(0, 1)}</em>}
                </span>
                <span className="av-phone-profile-post__authorText">
                  <b>{authorName}</b>
                  <em>@{authorUsername}{createdAt ? ` · ${formatProfilePostDate(createdAt)}` : ""}</em>
                </span>
              </header>

              <ProfilePostNativeCarousel post={post} />

              <div className="av-phone-profile-post__meta">
                <div className="av-phone-profile-post__stats" data-role="profile-post-inline-stats">
                  <button type="button" aria-label="Likes">
                    <Heart size={17} />
                    {formatCount(likeCount)}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleComments?.(postId)}
                    aria-label={commentsOpen ? "Hide comments" : "View comments"}
                    data-active={commentsOpen ? "true" : "false"}
                  >
                    <MessageCircle size={17} />
                    {formatCount(commentCount)}
                  </button>
                  <button type="button" aria-label="Saves">
                    <Bookmark size={17} />
                    {formatCount(saveCount)}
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
                  {commentsOpen ? "Hide comments" : `View comments${commentCount ? ` (${formatCount(commentCount)})` : ""}`}
                </button>

                {commentsOpen ? (
                  <ProfilePostComments
                    comments={comments}
                    loading={commentsLoading}
                    error={commentsError}
                  />
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function ProfilePostNativeCarousel({ post }) {
  const viewportRef = useRef(null);
  const media = useMemo(() => profilePostMedia(post), [post]);
  const [active, setActive] = useState(0);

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
      >
        <div className="av-phone-profile-post__carouselTrack">
          {media.map((entry, index) => {
            const isVideo = String(entry.type || "").toLowerCase().startsWith("video");
            return (
              <div key={`profile-post-media-${post?.id || "post"}-${index}`} className="av-phone-profile-post__slide">
                {isVideo ? (
                  <video src={entry.url} controls playsInline preload="metadata" />
                ) : (
                  <img src={entry.url} alt={post?.text || ""} loading="lazy" draggable={false} />
                )}
              </div>
            );
          })}
        </div>
      </div>
      {media.length > 1 ? (
        <div className="av-phone-profile-post__dots" aria-label="Post media">
          {media.map((_, index) => (
            <button
              key={`profile-post-dot-${post?.id || "post"}-${index}`}
              type="button"
              data-active={active === index ? "true" : "false"}
              onClick={() => goTo(index)}
              aria-label={`Show media ${index + 1}`}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ProfilePostComments({ comments, loading, error }) {
  if (loading) return <p className="av-phone-profile-post__commentsHint">Loading comments...</p>;
  if (error) return <p className="av-phone-profile-post__commentsHint" data-state="error">{error}</p>;
  if (!comments.length) return <p className="av-phone-profile-post__commentsHint">No comments yet.</p>;
  return (
    <div className="av-phone-profile-post__comments" data-role="profile-post-comments">
      {comments.map((comment, index) => {
        const name = commentDisplayName(comment);
        const username = commentUsername(comment);
        const avatar = commentAvatar(comment);
        return (
          <article key={`profile-post-comment-${comment?.id || index}`} className="av-phone-profile-post__comment">
            <span className="av-phone-profile-post__commentAvatar">
              {avatar ? <img src={avatar} alt="" /> : <em>{name.slice(0, 1)}</em>}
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

function ProfileGrid({
  items,
  loading,
  error,
  empty,
  isSelf,
  onOpenPost,
  onEditPost,
  role,
}) {
  if (loading) {
    return <div className="av-phone-profile-grid is-loading" data-role={role}>{Array.from({ length: 9 }).map((_, index) => <span key={index} />)}</div>;
  }
  if (error) {
    return <div className="av-phone-profile__empty" data-state="error">{error}</div>;
  }
  if (!items.length) {
    return <div className="av-phone-profile__empty" data-state="empty">{empty}</div>;
  }
  return (
    <div className="av-phone-profile-grid" data-role={role}>
      {items.map((post, index) => (
        <button
          key={`${post.id}-${index}`}
          type="button"
          className="av-phone-profile-grid__item"
          onClick={() => onOpenPost?.(post, items)}
        >
          {post.mediaUrl ? <img src={post.mediaUrl} alt="" loading="lazy" draggable={false} /> : <span>{post.text || "post"}</span>}
          {post.boardTitle ? <em>{post.boardTitle}</em> : null}
          {isSelf && onEditPost ? (
            <span
              role="button"
              tabIndex={0}
              className="av-phone-profile-grid__edit"
              aria-label="Edit post"
              onClick={(event) => onEditPost(event, post)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") onEditPost(event, post);
              }}
            >
              <Pencil size={13} />
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

function ProfileBoards({ boards, loading, error, onOpenBoard }) {
  if (loading) {
    return <div className="av-phone-profile-boards is-loading" data-role="profile-boards-grid">{Array.from({ length: 4 }).map((_, index) => <span key={index} />)}</div>;
  }
  if (error) return <div className="av-phone-profile__empty" data-state="error">{error}</div>;
  if (!boards.length) {
    return (
      <div className="av-phone-profile__empty" data-state="empty">
        <h4>No boards yet.</h4>
        <p>Boards collect saved posts and references — build your first from a post&apos;s save sheet.</p>
      </div>
    );
  }
  return (
    <div className="av-phone-profile-boards" data-role="profile-boards-grid">
      {boards.map((board) => (
        <button key={board.id} type="button" className="av-phone-board-card" onClick={() => onOpenBoard?.(board)}>
          <AestheticPhoneBoardCover board={board} />
          <span className="av-phone-board-card__meta">
            <b>{board.title}</b>
            <em>{formatCount(board.itemCount)} items{board.isPrivate ? " · private" : ""}</em>
          </span>
        </button>
      ))}
    </div>
  );
}
