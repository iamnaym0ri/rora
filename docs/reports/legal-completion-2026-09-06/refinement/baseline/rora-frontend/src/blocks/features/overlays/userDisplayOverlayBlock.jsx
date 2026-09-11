import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "../../../axios.jsx";
import { useVerse, useVerseRuntime } from "../../../verseContext.js";
import { XI, SendI, FollowI, UnfollowI } from "../../../assets/svg.jsx";
import AestheticProfileExpandedBlock from "../grunge/AestheticProfileExpandedBlock.jsx";
import LoadingState from "../../../components/LoadingState.jsx";
import { resolveBackerBadgeState } from "../../../components/BackerBadge.jsx";
import "../../../verse.css";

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

export default function UserDisplayOverlayBlock({ subAccId, verseType = "aesthetics" }) {
  const { emitIntent, routeState, userSubAccount, patchUserSubAccount, isAestheticTablet } = useVerse();
  const runtime = useVerseRuntime();
  const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
  const resolvedVerseType = String(verseType || runtime.verseType || "aesthetics").trim() || "aesthetics";
  const resolvedVerseId = runtime.verseId;

  const [profilePayload, setProfilePayload] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState("");

  const [isFollowing, setIsFollowing] = useState(false);
  const [requestPending, setRequestPending] = useState(false);
  const [profilePrivacy, setProfilePrivacy] = useState({
    accountPrivate: false,
    canViewPrivateContent: true,
    isMutualFollowing: false,
    requestPendingOutgoing: false,
  });
  const [followBusy, setFollowBusy] = useState(false);
  const [messageBusy, setMessageBusy] = useState(false);
  const [dmThreadId, setDmThreadId] = useState(null);

  const [boards, setBoards] = useState([]);
  const [posts, setPosts] = useState([]);
  const [boardsLoading, setBoardsLoading] = useState(false);
  const [, setPostsLoading] = useState(false);
  const [boardsError, setBoardsError] = useState("");
  const [, setPostsError] = useState("");

  const closeOverlay = useCallback(() => {
    emitIntent({ type: "CLOSE_OVERLAY", from: "UserDisplayOverlayBlock" });
  }, [emitIntent]);

  useEffect(() => {
    if (!subAccId) {
      setProfilePayload(null);
      setProfileLoading(false);
      setProfileError("Profile target is missing.");
      return;
    }

    let cancelled = false;

    setProfileLoading(true);
    setProfileError("");
    setProfilePayload(null);
    setIsFollowing(false);
    setRequestPending(false);
    setProfilePrivacy({
      accountPrivate: false,
      canViewPrivateContent: true,
      isMutualFollowing: false,
      requestPendingOutgoing: false,
    });
    setDmThreadId(null);
    setBoards([]);
    setPosts([]);

    (async () => {
      try {
        const res = await axios.get(`/verses/users/subacc/${subAccId}`, {
          params: { verseType: resolvedVerseType, verseId: resolvedVerseId },
        });
        if (cancelled) return;

        const payload = res.data || null;
        setProfilePayload(payload);
        setIsFollowing(!!payload?.isFollowing);
        const incomingPrivacy = payload?.user?.privacy && typeof payload.user.privacy === "object"
          ? payload.user.privacy
          : {};
        const pending = !!payload?.requestPendingOutgoing || !!incomingPrivacy?.requestPendingOutgoing;
        setRequestPending(pending);
        setProfilePrivacy({
          accountPrivate: !!incomingPrivacy?.accountPrivate,
          canViewPrivateContent: incomingPrivacy?.canViewPrivateContent !== false,
          isMutualFollowing: !!incomingPrivacy?.isMutualFollowing,
          requestPendingOutgoing: pending,
        });
        setDmThreadId(payload?.dmThreadId || payload?.threadId || null);
      } catch (err) {
        if (cancelled) return;
        console.error("[UserDisplayOverlayBlock] profile load failed", err);
        setProfileError(err?.response?.data?.error || "Failed to load profile.");
      } finally {
        if (!cancelled) setProfileLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [resolvedVerseId, resolvedVerseType, subAccId]);

  const targetSubAccId = profilePayload?.user?.id ?? subAccId ?? null;
  const viewerSubAccId = profilePayload?.me?.id ?? null;
  const isSelf =
    targetSubAccId != null &&
    viewerSubAccId != null &&
    String(targetSubAccId) === String(viewerSubAccId);
  const privateBlocked =
    !isSelf &&
    !!profilePrivacy?.accountPrivate &&
    profilePrivacy?.canViewPrivateContent === false;

  useEffect(() => {
    if (!targetSubAccId || privateBlocked) {
      if (privateBlocked) {
        setBoards([]);
        setBoardsError("");
        setBoardsLoading(false);
      }
      return;
    }
    let cancelled = false;

    (async () => {
      setBoardsLoading(true);
      setBoardsError("");
      try {
        const res = await axios.get("/verses/boards", {
          params: {
            verseType: resolvedVerseType,
            verseId: resolvedVerseId,
            subAccId: targetSubAccId,
            previewPerBoard: 1,
            limit: 80,
          },
        });
        if (cancelled) return;
        setBoards(Array.isArray(res.data?.boards) ? res.data.boards : []);
      } catch (err) {
        if (cancelled) return;
        console.error("[UserDisplayOverlayBlock] boards load failed", err);
        setBoardsError("Could not load boards.");
        setBoards([]);
      } finally {
        if (!cancelled) setBoardsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [privateBlocked, resolvedVerseId, resolvedVerseType, routeState?.profileBoardsNonce, routeState?.boardMutationNonce, targetSubAccId]);

  useEffect(() => {
    if (!targetSubAccId || privateBlocked) {
      if (privateBlocked) {
        setPosts([]);
        setPostsError("");
        setPostsLoading(false);
      }
      return;
    }
    let cancelled = false;

    (async () => {
      setPostsLoading(true);
      setPostsError("");
      try {
        const res = await axios.get(`/verses/users/subacc/${targetSubAccId}/posts`, {
          params: { verseType: resolvedVerseType, verseId: resolvedVerseId, limit: 60 },
        });
        if (cancelled) return;
        setPosts(Array.isArray(res.data?.posts) ? res.data.posts : []);
      } catch (err) {
        if (cancelled) return;
        console.error("[UserDisplayOverlayBlock] posts load failed", err);
        setPostsError("Could not load posts.");
        setPosts([]);
      } finally {
        if (!cancelled) setPostsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [privateBlocked, resolvedVerseId, resolvedVerseType, routeState?.boardMutationNonce, targetSubAccId]);

  const identity = useMemo(() => {
    const pd = profilePayload?.user?.profiledata || {};
    const user = profilePayload?.user || {};
    const acc = profilePayload?.user?.acc_settings || {};
    const rawBanner = pickBanner(pd, user);
    const rawPfp = pickPfp(pd, user);

    return {
      subAccId: targetSubAccId || null,
      username: pd?.username ?? "user",
      displayName: pd?.name ?? pd?.displayName ?? "Unnamed",
      bio: pd?.bio ?? "",
      bannerUrl: safeUrl(API_BASE, rawBanner),
      pfpUrl: safeUrl(API_BASE, rawPfp),
      followersCount:
        (typeof acc.followers_count === "number" ? acc.followers_count : null) ??
        (Array.isArray(acc.followers) ? acc.followers.length : 0),
      followingCount:
        (typeof acc.following_count === "number" ? acc.following_count : null) ??
        (Array.isArray(acc.following) ? acc.following.length : 0),
      ...resolveBackerBadgeState(profilePayload),
    };
  }, [API_BASE, profilePayload, targetSubAccId]);

  const publicAwareBoards = useMemo(() => {
    if (privateBlocked) return [];
    if (isSelf) return boards;
    return boards.filter((b) => !b?.isPrivate);
  }, [boards, isSelf, privateBlocked]);

  const boardTitle = privateBlocked ? "Boards" : (isSelf ? "Boards" : "Public Boards");
  const boardHint = boardsLoading
    ? "Loading boards…"
    : privateBlocked
    ? "Account is private."
    : boardsError || (isSelf ? "No boards yet." : "No public boards available.");

  const openThreadUi = useCallback((threadId) => {
    if (!threadId) return;
    const label = identity?.displayName || identity?.username || "Messages";

    emitIntent({
      type: "OPEN_DM_THREAD",
      from: "UserDisplayOverlayBlock",
      payload: { threadId, label, verseType: resolvedVerseType, verseId: resolvedVerseId },
    });
  }, [emitIntent, identity?.displayName, identity?.username, resolvedVerseId, resolvedVerseType]);

  const openMessage = useCallback(async () => {
    if (!targetSubAccId || isSelf || messageBusy) return;
    if (dmThreadId) {
      openThreadUi(dmThreadId);
      return;
    }

    setMessageBusy(true);
    try {
      const res = await axios.post("/verses/dm/thread", {
        verseType: resolvedVerseType,
        verseId: resolvedVerseId,
        participantSubAccIds: [targetSubAccId],
        isGroup: false,
      });
      const threadId = res.data?.thread?.id;
      if (!threadId) return;
      setDmThreadId(threadId);
      openThreadUi(threadId);
    } catch (err) {
      console.error("[UserDisplayOverlayBlock] openMessage failed", err);
    } finally {
      setMessageBusy(false);
    }
  }, [dmThreadId, isSelf, messageBusy, openThreadUi, resolvedVerseId, resolvedVerseType, targetSubAccId]);

  const toggleFollow = useCallback(async () => {
    if (!targetSubAccId || isSelf || followBusy) return;
    const idKey = String(targetSubAccId).trim();
    if (!idKey || idKey === "me") return;

    const prevIsFollowing = !!isFollowing;
    const prevRequestPending = !!requestPending;
    const prevTargetFollowers = Number(profilePayload?.user?.acc_settings?.followers_count ?? 0);
    const prevOwnFollowing = Number(userSubAccount?.acc_settings?.following_count ?? 0);

    const optimisticNextIsFollowing = prevIsFollowing
      ? false
      : (!prevRequestPending && !profilePrivacy?.accountPrivate);
    const optimisticNextRequestPending = prevIsFollowing
      ? false
      : (prevRequestPending ? false : !!profilePrivacy?.accountPrivate);
    const optimisticFollowDelta =
      prevIsFollowing === optimisticNextIsFollowing ? 0 : (optimisticNextIsFollowing ? 1 : -1);

    setIsFollowing(optimisticNextIsFollowing);
    setRequestPending(optimisticNextRequestPending);
    setProfilePrivacy((prev) => ({
      ...(prev || {}),
      requestPendingOutgoing: optimisticNextRequestPending,
      viewerFollowsTarget: optimisticNextIsFollowing,
    }));

    if (optimisticFollowDelta !== 0) {
      setProfilePayload((prev) => {
        if (!prev?.user) return prev;
        const currentFollowers = Number(prev.user?.acc_settings?.followers_count ?? 0);
        return {
          ...prev,
          user: {
            ...prev.user,
            acc_settings: {
              ...(prev.user.acc_settings || {}),
              followers_count: Math.max(0, currentFollowers + optimisticFollowDelta),
            },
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
            following_count: Math.max(0, currentFollowing + optimisticFollowDelta),
          },
        };
      });
    }

    setFollowBusy(true);
    try {
      const res = await axios.post("/verses/users/follow/toggle", {
        verseType: resolvedVerseType,
        verseId: resolvedVerseId,
        targetSubAccId: idKey,
      });
      const nextIsFollowing = !!res.data?.isFollowing;
      const nextRequestPending = !!res.data?.requestPending;
      const serverTargetFollowers = Number(
        res?.data?.user?.acc_settings?.followers_count
      );
      const serverOwnFollowing = Number(
        res?.data?.me?.acc_settings?.following_count
      );
      const serverFollowDelta =
        prevIsFollowing === nextIsFollowing ? 0 : (nextIsFollowing ? 1 : -1);
      const correctionDelta = serverFollowDelta - optimisticFollowDelta;

      setIsFollowing(nextIsFollowing);
      setRequestPending(nextRequestPending);
      setProfilePrivacy((prev) => ({
        ...(prev || {}),
        requestPendingOutgoing: nextRequestPending,
        viewerFollowsTarget: nextIsFollowing,
      }));

      setProfilePayload((prev) => {
        if (!prev?.user) return prev;
        const currentFollowers = Number(prev.user?.acc_settings?.followers_count ?? 0);
        const nextFollowers = Number.isFinite(serverTargetFollowers)
          ? Math.max(0, serverTargetFollowers)
          : Math.max(0, currentFollowers + correctionDelta);

        return {
          ...prev,
          user: {
            ...prev.user,
            acc_settings: {
              ...(prev.user.acc_settings || {}),
              followers_count: nextFollowers,
            },
          },
        };
      });

      if (Number.isFinite(serverOwnFollowing)) {
        patchUserSubAccount?.((prev) => {
          const acc = prev?.acc_settings || {};
          return {
            ...prev,
            acc_settings: {
              ...acc,
              following_count: Math.max(0, serverOwnFollowing),
            },
          };
        });
      } else if (correctionDelta !== 0) {
        patchUserSubAccount?.((prev) => {
          const acc = prev?.acc_settings || {};
          const currentFollowing = Number(acc?.following_count ?? 0);
          return {
            ...prev,
            acc_settings: {
              ...acc,
              following_count: Math.max(0, currentFollowing + correctionDelta),
            },
          };
        });
      }
    } catch (err) {
      console.error("[UserDisplayOverlayBlock] toggleFollow failed", err);
      setIsFollowing(prevIsFollowing);
      setRequestPending(prevRequestPending);
      setProfilePrivacy((prev) => ({
        ...(prev || {}),
        requestPendingOutgoing: prevRequestPending,
        viewerFollowsTarget: prevIsFollowing,
      }));
      setProfilePayload((prev) => {
        if (!prev?.user) return prev;
        return {
          ...prev,
          user: {
            ...prev.user,
            acc_settings: {
              ...(prev.user.acc_settings || {}),
              followers_count: Math.max(0, prevTargetFollowers),
            },
          },
        };
      });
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
    } finally {
      setFollowBusy(false);
    }
  }, [
    followBusy,
    isFollowing,
    isSelf,
    patchUserSubAccount,
    profilePayload?.user?.acc_settings?.followers_count,
    profilePrivacy?.accountPrivate,
    requestPending,
    resolvedVerseId,
    resolvedVerseType,
    targetSubAccId,
    userSubAccount?.acc_settings?.following_count,
  ]);

  if (profileLoading && !profilePayload) {
    return (
      <div className="aprofX2">
        <div className="aprofX2__topbar">
          <div className="aprofX2__title">Profile</div>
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
        <div className="aprofX2__empty">
          <LoadingState />
        </div>
      </div>
    );
  }

  if (profileError && !profilePayload) {
    return (
      <div className="aprofX2">
        <div className="aprofX2__topbar">
          <div className="aprofX2__title">Profile</div>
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
        <div className="aprofX2__empty">
          <div className="aprofX2__emptyTitle">Profile unavailable</div>
          <div className="aprofX2__emptySub">{profileError}</div>
        </div>
      </div>
    );
  }

  const profileActions = !isSelf ? (
    <div className="aprofX2__profileActions">
      <button
        type="button"
        className={`aprofX2__actionBtn ${!isFollowing && !requestPending ? "is-primary" : ""}`}
        onClick={toggleFollow}
        disabled={followBusy}
      >
        {followBusy ? "…" : (
          <span className="aprofX2__btnLabel">
            <span>
              {isFollowing
                ? "Unfollow"
                : requestPending
                ? "Access request sent"
                : profilePrivacy?.accountPrivate
                ? "Request access"
                : "Follow"}
            </span>
            <span className="aprofX2__btnIcon" aria-hidden="true">
              {isFollowing ? <UnfollowI size={16} /> : <FollowI size={16} />}
            </span>
          </span>
        )}
      </button>
      <button
        type="button"
        className="aprofX2__actionBtn"
        onClick={openMessage}
        disabled={messageBusy}
      >
        {messageBusy ? "…" : (
          <span className="aprofX2__btnLabel">
            <span>{dmThreadId ? "Message" : "Create DM"}</span>
            <span className="aprofX2__btnIcon" aria-hidden="true">
              <SendI size={16} />
            </span>
          </span>
        )}
      </button>
    </div>
  ) : null;

  return (
    <AestheticProfileExpandedBlock
      subAccId={targetSubAccId}
      tab="posts"
      identity={identity}
      privacy={profilePrivacy}
      boards={publicAwareBoards}
      posts={privateBlocked ? [] : posts}
      tweets={[]}
      tagged={[]}
      profileActions={profileActions}
      boardsTitle={boardTitle}
      boardsEmptyHint={boardHint}
      rootClassName="userDisplayReadOnly"
      titleOverride={identity?.displayName ? `${identity.displayName} Profile` : "Profile"}
      tabletRouteSection={isAestheticTablet ? "profile" : ""}
    />
  );
}
