import PostImageGallery from '../../components/media/PostImageGallery.jsx';
import { postImageVerseId } from '../../components/media/postImageScope.js';
import { postMediaView } from '../contracts/postAdmission.js';
import { createProfilePostCounts, mainPostCountId } from '../profileLibrary/profilePostCounts.js';
import { packetCountPostId, POST_COUNTS_RELEASE } from '../feed/postCounts.js';
import useVisiblePostCounts from '../feed/useVisiblePostCounts.js';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import { unusableFileError, unusableFileMessage } from '../../platform/mediaRefusal.js';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { confirmRora } from '../../platform/confirmRora.js';
import ErrorToast from '../../platform/ErrorToast.jsx';
import useHeldText from '../../platform/useHeldText.js';
import { mainProfileHeldItems, mainProfileHeldReceipt, mainProfileHeldScope } from '../../platform/profileHeldSave.js';
import ProfileSaveReview from '../components/ProfileSaveReview.jsx';
import useProfilePullRefresh from '../mobile/useProfilePullRefresh.js';
import CommentTime, { EditedMark } from '../../components/discussion/CommentTime.jsx';
import NativeFileInput from "../../platform/NativeFileInput.jsx";
import { useProtectedMedia } from "../../platform/useProtectedMedia.js";
import ProtectedVideo from "../../components/media/ProtectedVideo.jsx";
import ProtectedImage from "../../components/media/ProtectedImage.jsx";
import { applyOwnIdentityChange, ownVisuals, OWN_IDENTITY_CHANGED, replaceUrls } from "../profileLibrary/ownIdentityFreshness.js";
import { createElement, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toLayoutLength } from "../../displayScale/displayScale.js";
import { createPortal } from "react-dom";
import { ArrowUpRight, Bookmark, Check, CheckCheck, ChevronLeft, ChevronRight, EllipsisVertical, Heart, Image as ImageIcon, ImagePlus, MessageCircle, RotateCcw, Send, SendHorizontal, Settings, Settings2, Share2, SquarePen, Trash2, UserPlus, UserRound, Wallpaper, X } from "lucide-react";
import toast from "react-hot-toast";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import axios from "../../axios.jsx";
import { useMain } from "../useMain.js";
import { useAuth } from "../../useAuth.js";
import LoadingState from "../../components/LoadingState.jsx";
import { UsernameWithBadge } from "../../components/BackerBadge.jsx";
import { formatShortDate, getVerseMeta, mergeVerseMetadata, normalizeVerseKey } from "../utils/verseVisuals.js";
import { CrownI } from "../../assets/svg.jsx";
import MentionRichText from "../components/MentionRichText.jsx";
import ProfileActivityBar from "../profileActivity/ProfileActivityBar.jsx";
import ShareSheetModal from "../components/ShareSheetModal.jsx";
import { useUserModeration } from "../moderation/userModerationContext.js";
import { REPORT_SUBJECT_TYPES } from "../moderation/reportCatalog.js";
import { AUTH_PROVIDER_FLAGS } from "../utils/authProviders.js";
import { buildBackendUrl } from "../utils/backendUrl.js";
import { normalizeAvatarSource, normalizeBioText, normalizeImageSource } from "../utils/profileDefaults.js";
import { changedProfileVisuals, checkingProfileSlots, profileMediaRecheckDelay, withPublishedProfileVisuals } from "../utils/profileMediaPublishWatch.js";
import { withNextQuery } from "../utils/authNext.js";
import { setPendingOAuthIntent } from "../utils/oauthIntent.js";
import SupportQuickActionButtons from "../support/SupportQuickActionButtons.jsx";
import { MAIN_TABLET_MEDIA_QUERY } from "../utils/tabletMedia.js";
import useMobileViewport from "../mobile/useMobileViewport.js";
import useBodyScrollLock from "../mobile/useBodyScrollLock.js";
import { announceFirstStepProgress } from "../tutorial/tutorialEvents.js";
import { MobileBottomSheet, MobileActionSheet } from "../mobile/MobileOverlayPrimitives.jsx";
import ProfileVerseLibrary from "../profileLibrary/ProfileVerseLibrary.jsx";
import { readLinkedMainPost, linkedMainPostError } from "../profileLibrary/readLinkedMainPost.js";
import {
  getSavedMediaItems,
  getSavedTitle,
  packetFromSaved,
} from "../profileLibrary/savedContentPresentation.js";
import OAuthProviderIcon from "../components/OAuthProviderIcon.jsx";
import { isNativeTrial } from "../../platform/native.js";
import { clearTranslate, overlayOpen, settleTranslate, startsOnSideways, trackSidewaysSwipe } from "../mobile/swipeGestures.js";
import { profileShareUrl } from '../../platform/shareLinks.js';
import { cachedGet, resourceCache } from "../../platform/resourceCache.js";

const PROFILE_EDIT_CLOSE_MS = 190;

function resolveProfileOuterScrollContainer(frame) {
  if (!frame) return null;
  const panel = frame.closest?.(".main-profile-content-panel") || null;
  if (panel && panel.scrollHeight > panel.clientHeight + 2) return panel;
  const phoneSection = frame.closest?.(".main-profile-section.is-phone-profile") || null;
  if (phoneSection && phoneSection.scrollHeight > phoneSection.clientHeight + 2) return phoneSection;
  return panel || phoneSection;
}

function syncProfileMediaAspect(event) {
  const media = event.currentTarget;
  const width = Number(media?.naturalWidth || media?.videoWidth || 0);
  const height = Number(media?.naturalHeight || media?.videoHeight || 0);
  if (!(width > 0 && height > 0)) return;
  const card = media.closest?.(".main-profile-media-card");
  if (!card) return;
  card.style.setProperty("--profile-media-aspect", String(Math.max(0.58, Math.min(2.5, width / height))));
  card.style.setProperty("--profile-media-natural-width", `${Math.round(width)}px`);
}

// On phone the profile section is a `contain: layout paint` + `overflow-y: auto`
// scroll container, which traps `position: fixed` descendants: they scroll with
// the section and clip to its (padded) box. Portal phone overlays up to the
// uncontained `.main-shell-root` so `position: fixed` resolves against the
// viewport while keeping the `.main-shell-root.is-phone …` CSS scope + vars.
function PhoneOverlayPortal({ enabled, children }) {
  if (!enabled || typeof document === "undefined") return children;
  const mountNode =
    document.querySelector(".main-shell-root.is-phone") ||
    document.querySelector(".main-shell-root") ||
    document.body;
  return mountNode ? createPortal(children, mountNode) : children;
}

function dedupeByKey(rows = [], keyFn = (row) => row?.id) {
  const map = new Map();
  for (const row of rows) {
    const key = keyFn(row);
    if (key == null) continue;
    map.set(String(key), row);
  }
  return [...map.values()];
}

function statusClass(status) {
  switch (String(status || "").toLowerCase()) {
    case "active":
      return "status-active";
    case "idle":
      return "status-idle";
    case "inactive":
      return "status-inactive";
    case "dnd":
      return "status-dnd";
    default:
      return "status-offline";
  }
}

function normalizePresenceStatus(status, lastActiveAt = null) {
  const base = String(status || "").toLowerCase();
  if (base === "dnd" || base === "offline" || base === "hidden") return base;

  const stamp = new Date(lastActiveAt || "").getTime();
  if (!Number.isFinite(stamp) || stamp <= 0) return base || "offline";

  const elapsed = Date.now() - stamp;
  if (!Number.isFinite(elapsed) || elapsed < 0) return base || "offline";

  if (elapsed < 5 * 60 * 1000) return "active";
  if (elapsed < 30 * 60 * 1000) return "idle";
  if (elapsed < 60 * 60 * 1000) return "inactive";
  return "offline";
}

function resolveFirstMediaUrl(media) {
  if (!media) return "";
  if (typeof media === "string") return media;
  if (Array.isArray(media)) {
    if (media.length === 0) return "";
    return resolveFirstMediaUrl(media[0]);
  }
  if (typeof media === "object") {
    if (typeof media.url === "string") return media.url;
    if (typeof media.src === "string") return media.src;
    if (typeof media.previewUrl === "string") return media.previewUrl;
    if (Array.isArray(media.visualMedia) && media.visualMedia.length > 0) {
      return resolveFirstMediaUrl(media.visualMedia[0]);
    }
    if (typeof media.visualMedia === "string") return media.visualMedia;
    if (Array.isArray(media.media) && media.media.length > 0) {
      return resolveFirstMediaUrl(media.media[0]);
    }
  }
  return "";
}

function resolveMediaUrls(media) {
  if (!media) return [];
  if (typeof media === "string") return media ? [media] : [];
  if (Array.isArray(media)) {
    const merged = media.flatMap((entry) => resolveMediaUrls(entry));
    return [...new Set(merged.filter(Boolean))];
  }
  if (typeof media === "object") {
    if (Array.isArray(media.visualMedia)) return resolveMediaUrls(media.visualMedia);
    if (typeof media.visualMedia === "string") return [media.visualMedia];
    if (Array.isArray(media.media)) return resolveMediaUrls(media.media);
    const candidate = media.url || media.src || media.previewUrl || media.poster || media.thumbnail;
    if (typeof candidate === "string" && candidate) return [candidate];
  }
  return [];
}

function logProfileDebug(method, ...args) {
  if (!import.meta.env.DEV) return;
  console[method](...args);
}

function resolveMediaCaption(media) {
  if (!media) return "";
  if (Array.isArray(media)) {
    for (const entry of media) {
      const caption = resolveMediaCaption(entry);
      if (caption) return caption;
    }
    return "";
  }
  if (typeof media === "string") return "";
  if (typeof media === "object") {
    const captionRaw = media.caption ?? media.text ?? media.description ?? "";
    const caption = String(captionRaw || "").trim();
    if (caption) return caption;
    if (media.media) return resolveMediaCaption(media.media);
    if (media.visualMedia) return resolveMediaCaption(media.visualMedia);
  }
  return "";
}

function firstFiniteNumber(...values) {
  for (const value of values) {
    const next = Number(value);
    if (Number.isFinite(next)) return next;
  }
  return null;
}

function isVideoUrl(url = "") {
  const src = String(url || "").toLowerCase();
  return /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i.test(src);
}

function normalizeReplyPermission(value) {
  const next = String(value || "").trim().toLowerCase();
  return ["everyone", "friends", "mentioned_only", "nobody"].includes(next) ? next : "everyone";
}

function normalizeVideoMeta(raw = null) {
  const source = raw && typeof raw === "object" ? raw : null;
  if (!source) return null;

  const toNumber = (value) => {
    const next = Number(value);
    return Number.isFinite(next) ? next : null;
  };

  const trimStartMs = toNumber(source.trimStartMs ?? source.trim_start_ms ?? source.trimStart ?? source.startMs);
  const trimEndMs = toNumber(source.trimEndMs ?? source.trim_end_ms ?? source.trimEnd ?? source.endMs);
  const coverTimeMs = toNumber(source.coverTimeMs ?? source.cover_time_ms ?? source.coverTime ?? source.cover);

  if (!Number.isFinite(trimStartMs) && !Number.isFinite(trimEndMs) && !Number.isFinite(coverTimeMs)) {
    return null;
  }

  return {
    trimStartMs: Number.isFinite(trimStartMs) ? trimStartMs : null,
    trimEndMs: Number.isFinite(trimEndMs) ? trimEndMs : null,
    coverTimeMs: Number.isFinite(coverTimeMs) ? coverTimeMs : null,
  };
}

function formatRelativeAge(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
  if (seconds < 2419200) return `${Math.floor(seconds / 604800)}w`;
  if (seconds < 31536000) return `${Math.floor(seconds / 2419200)}mo`;
  return `${Math.floor(seconds / 31536000)}y`;
}

function normalizeHandle(value = "") {
  return String(value || "").replace(/^@/, "").trim();
}

function buildRouteProfileState(overrides = {}) {
  return {
    status: "idle",
    username: "",
    canonicalUsername: "",
    userId: null,
    isPrivate: false,
    ...overrides,
  };
}

function buildLimitedProfilePayload(resolved = {}, viewerUserId = null) {
  const routeProfile = resolved?.profile && typeof resolved.profile === "object" ? resolved.profile : {};
  const routeCore = routeProfile?.core && typeof routeProfile.core === "object" ? routeProfile.core : {};
  const profileUserId = firstFiniteNumber(resolved?.userId, routeCore?.userId, routeCore?.id);
  const canonicalUsername = normalizeHandle(
    resolved?.canonicalUsername || routeCore?.username || resolved?.username || ""
  );
  const viewerId = firstFiniteNumber(viewerUserId);
  const isSelf = Number.isFinite(viewerId) && Number.isFinite(profileUserId) && viewerId === profileUserId;

  return {
    core: {
      userId: profileUserId,
      username: canonicalUsername,
      name: String(routeCore?.name || routeCore?.displayName || canonicalUsername || "User"),
      bio: String(routeCore?.bio || ""),
      profilePicture: routeCore?.profilePicture || "",
      profileVisibility: String(routeCore?.profileVisibility || "private"),
    },
    banner: {
      bannerPicture: "",
      backgroundImage: "",
    },
    presence: {
      status: "offline",
      lastActiveAt: null,
    },
    viewerRelation: isSelf ? "self" : "outsider",
    friends: {
      totalCount: 0,
      friends: [],
    },
    publicCounts: {
      subaccountCount: 0,
      joinedVerseCount: 0,
      contentCount: 0,
    },
    subaccounts: [],
    activity: {},
    content: {
      items: [],
      hasMore: false,
      nextCursor: null,
    },
    savedContent: null,
  };
}

function actorDisplayName(actor = {}) {
  const display = String(actor?.displayName || "").trim();
  if (display) return display;
  return normalizeHandle(actor?.username || "user") || "user";
}

function actorKey(actor = {}) {
  if (Number.isFinite(Number(actor?.userId))) return `id:${Number(actor.userId)}`;
  return `username:${normalizeHandle(actor?.username || "").toLowerCase()}`;
}

function normalizeViewerFriendIds(rows = []) {
  return Array.from(
    new Set(
      (rows || [])
        .map((row) => Number(row?.friend_id ?? row?.friendId ?? row?.userId ?? row?.id))
        .filter((id) => Number.isFinite(id) && id > 0)
    )
  );
}

function isOwnerActor(actor = {}, ownerUserId = null, ownerUsername = "") {
  const ownerId = Number(ownerUserId);
  if (Number.isFinite(ownerId) && Number.isFinite(Number(actor?.userId)) && Number(actor.userId) === ownerId) {
    return true;
  }
  const actorHandle = normalizeHandle(actor?.username || "").toLowerCase();
  const ownerHandle = normalizeHandle(ownerUsername || "").toLowerCase();
  return !!actorHandle && !!ownerHandle && actorHandle === ownerHandle;
}

function sortCommentsOwnerFirst(comments = [], ownerUserId = null, ownerUsername = "") {
  const ownerRows = [];
  const otherRows = [];
  for (const row of comments) {
    if (isOwnerActor(row?.actor, ownerUserId, ownerUsername)) {
      ownerRows.push(row);
    } else {
      otherRows.push(row);
    }
  }
  const byChronological = (a, b) => new Date(a?.createdAt || 0).getTime() - new Date(b?.createdAt || 0).getTime();
  ownerRows.sort(byChronological);
  otherRows.sort(byChronological);
  return [...ownerRows, ...otherRows];
}

function extractUniqueReplyActors(comments = {}) {
  const parents = comments?.parents || [];
  const repliesByParent = comments?.repliesByParent || {};
  const map = new Map();

  const pushActor = (actor) => {
    if (!actor || typeof actor !== "object") return;
    const key = actorKey(actor);
    if (!key) return;
    if (!map.has(key)) map.set(key, actor);
  };

  for (const parent of parents) {
    pushActor(parent?.actor);
    const replies = repliesByParent[String(parent?.id)] || [];
    for (const reply of replies) pushActor(reply?.actor);
  }

  return [...map.values()];
}

function formatPeopleWord(count) {
  return count === 1 ? "other person" : "other people";
}

function formatLikeSentence({
  likes = [],
  viewerUserId = null,
  viewerUsername = "",
  fallbackCount = 0,
  canonicalCount = null,
  ownerPerspective = "your",
}) {
  const viewerId = Number(viewerUserId);
  const viewerHandle = normalizeHandle(viewerUsername).toLowerCase();
  const unique = [];
  const seen = new Set();
  for (const actor of likes) {
    const key = actorKey(actor);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(actor);
  }

  if (Number.isSafeInteger(canonicalCount) && canonicalCount >= 0 && canonicalCount !== unique.length) {
    const noun = ownerPerspective === "the" ? "the post" : "your post";
    return { text: canonicalCount === 0 ? "No likes yet." : canonicalCount === 1
      ? `1 person liked ${noun}` : `${canonicalCount} people liked ${noun}`, hiddenActors: [] };
  }

  const viewerLiked = unique.some((actor) => {
    if (Number.isFinite(viewerId) && Number.isFinite(Number(actor?.userId)) && Number(actor.userId) === viewerId) return true;
    return normalizeHandle(actor?.username).toLowerCase() === viewerHandle;
  });

  const others = unique.filter((actor) => {
    if (Number.isFinite(viewerId) && Number.isFinite(Number(actor?.userId)) && Number(actor.userId) === viewerId) return false;
    return normalizeHandle(actor?.username).toLowerCase() !== viewerHandle;
  });

  const primary = others[0];
  const secondary = others[1];
  const ownerNoun = ownerPerspective === "the" ? "the post" : "your post";

  if (!viewerLiked && others.length === 0) {
    if (fallbackCount > 0) {
      return {
        text: fallbackCount === 1 ? `1 person liked ${ownerNoun}` : `${fallbackCount} people liked ${ownerNoun}`,
        hiddenActors: [],
      };
    }
    return { text: "No likes yet.", hiddenActors: [] };
  }

  if (viewerLiked && others.length === 0) return { text: `You liked ${ownerNoun}`, hiddenActors: [] };
  if (viewerLiked && others.length === 1) return { text: `You and ${actorDisplayName(others[0])} liked ${ownerNoun}`, hiddenActors: [] };
  if (viewerLiked && others.length === 2) {
    return { text: `You, ${actorDisplayName(primary)} and ${actorDisplayName(secondary)} liked ${ownerNoun}`, hiddenActors: [] };
  }
  if (viewerLiked && others.length > 2) {
    const hidden = others.slice(1);
    return {
      text: `You, ${actorDisplayName(primary)} and ${hidden.length} ${formatPeopleWord(hidden.length)} liked ${ownerNoun}`,
      hiddenActors: hidden,
    };
  }

  if (others.length === 1) return { text: `${actorDisplayName(others[0])} liked ${ownerNoun}`, hiddenActors: [] };
  if (others.length === 2) return { text: `${actorDisplayName(primary)} and ${actorDisplayName(secondary)} liked ${ownerNoun}`, hiddenActors: [] };

  const hidden = others.slice(2);
  return {
    text: `${actorDisplayName(primary)}, ${actorDisplayName(secondary)} and ${hidden.length} others liked ${ownerNoun}`,
    hiddenActors: hidden,
  };
}

function formatTweetReplySentence({
  actors = [],
  viewerUserId = null,
  viewerUsername = "",
  ownerPerspective = "your",
  fallbackCount = 0,
  canonicalCount = null,
}) {
  const viewerId = Number(viewerUserId);
  const viewerHandle = normalizeHandle(viewerUsername).toLowerCase();
  const unique = [];
  const seen = new Set();
  for (const actor of actors) {
    const key = actorKey(actor);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(actor);
  }

  if (Number.isSafeInteger(canonicalCount) && canonicalCount >= 0 && canonicalCount !== unique.length) {
    const noun = ownerPerspective === "the" ? "the tweet" : "your tweet";
    return canonicalCount === 0 ? "No replies yet." : canonicalCount === 1
      ? `1 reply to ${noun}` : `${canonicalCount} replies to ${noun}`;
  }
  const viewerReplied = unique.some((actor) => {
    if (Number.isFinite(viewerId) && Number.isFinite(Number(actor?.userId)) && Number(actor.userId) === viewerId) return true;
    return normalizeHandle(actor?.username).toLowerCase() === viewerHandle;
  });

  const others = unique.filter((actor) => {
    if (Number.isFinite(viewerId) && Number.isFinite(Number(actor?.userId)) && Number(actor.userId) === viewerId) return false;
    return normalizeHandle(actor?.username).toLowerCase() !== viewerHandle;
  });

  const primary = others[0];
  const secondary = others[1];
  const ownerNoun = ownerPerspective === "the" ? "the tweet" : "your tweet";

  if (!viewerReplied && others.length === 0) {
    if (fallbackCount > 0) {
      return fallbackCount === 1 ? `1 reply to ${ownerNoun}` : `${fallbackCount} replies to ${ownerNoun}`;
    }
    return "No replies yet.";
  }
  if (viewerReplied && others.length === 0) return `You replied to ${ownerNoun}`;
  if (viewerReplied && others.length === 1) return `You and ${actorDisplayName(others[0])} replied to ${ownerNoun}`;
  if (viewerReplied && others.length === 2) return `You, ${actorDisplayName(primary)} and ${actorDisplayName(secondary)} replied to ${ownerNoun}`;
  if (viewerReplied && others.length > 2) {
    return `You, ${actorDisplayName(primary)} and ${others.length - 1} ${formatPeopleWord(others.length - 1)} replied to ${ownerNoun}`;
  }
  if (others.length === 1) return `${actorDisplayName(others[0])} replied to ${ownerNoun}`;
  if (others.length === 2) return `${actorDisplayName(primary)} and ${actorDisplayName(secondary)} replied to ${ownerNoun}`;
  return `${actorDisplayName(primary)}, ${actorDisplayName(secondary)} and ${others.length - 2} others replied to ${ownerNoun}`;
}

function resolveInteractionType(row = {}) {
  const raw = String(
    row?.interaction_type ||
    row?.interactionType ||
    row?.type ||
    row?.kind ||
    row?.action ||
    ""
  ).toLowerCase();
  const text = String(row?.text || row?.comment || row?.content || row?.body || "").trim();
  const hasParentComment = row?.parent_comment_id != null || row?.parentId != null || row?.parent_comment?.id != null;
  const hasLikeMarker = row?.is_like === true || row?.liked === true || row?.like_id != null || row?.likeId != null;

  if (raw.includes("like")) return "like";
  if (raw.includes("comment") || raw.includes("reply")) return "comment";
  if (hasLikeMarker) return "like";
  if (hasParentComment) return "comment";
  if (text) return "comment";
  // RPC can return like rows without an explicit interaction_type; if there is
  // no comment text and no parent linkage, treat it as a like interaction.
  return "like";
}

function resolveInteractionActor(row = {}) {
  const profile = row?.user || row?.user_profile || row?.userProfile || row?.actor || row?.author || {};
  const usernameRaw = profile?.username || row?.username || row?.handle || row?.user_name || "user";
  const username = String(usernameRaw || "user").replace(/^@/, "");
  const displayName = profile?.displayName || profile?.display_name || profile?.name || username;
  const profilePicture = profile?.pfp || profile?.profile_picture || profile?.profilePicture || row?.avatar || "";
  const profileVisibilityRaw = profile?.profile_visibility || profile?.profileVisibility || row?.profile_visibility || row?.profileVisibility || "public";
  const userIdRaw = profile?.id ?? row?.user_id ?? row?.userId ?? null;
  const parsedUserId = Number(userIdRaw);

  return {
    userId: Number.isFinite(parsedUserId) ? parsedUserId : null,
    username,
    displayName: String(displayName || username),
    profilePicture,
    profileVisibility: String(profileVisibilityRaw || "public").toLowerCase(),
  };
}

function normalizePostInteractions(rows = [], viewerUserId = null) {
  const likes = [];
  const comments = [];

  for (const row of Array.isArray(rows) ? rows : []) {
    const type = resolveInteractionType(row);
    const actor = resolveInteractionActor(row);

    if (type === "like") {
      likes.push(actor);
      continue;
    }

    if (type === "comment") {
      const text = String(row?.text || row?.comment || row?.content || row?.body || "").trim();
      if (!text) continue;
      comments.push({
        id: row?.id ?? `comment-${actor.username}-${row?.created_at || row?.createdAt || Math.random()}`,
        text,
        createdAt: row?.created_at || row?.createdAt || null,
        editedAt: row?.edited_at || row?.editedAt || null,
        parentId: row?.parent_comment_id ?? row?.parentId ?? row?.parent_comment?.id ?? null,
        actor,
      });
    }
  }

  const uniqueLikes = [];
  const seenLikeKeys = new Set();
  for (const like of likes) {
    const key = String(like.userId ?? like.username ?? "").toLowerCase();
    if (!key || seenLikeKeys.has(key)) continue;
    seenLikeKeys.add(key);
    uniqueLikes.push(like);
  }

  const commentsSorted = [...comments].sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
  const parents = [];
  const repliesByParent = {};
  for (const comment of commentsSorted) {
    const parentKey = comment.parentId == null ? null : String(comment.parentId);
    if (!parentKey) {
      parents.push(comment);
      continue;
    }
    if (!repliesByParent[parentKey]) repliesByParent[parentKey] = [];
    repliesByParent[parentKey].push(comment);
  }

  const numericViewerId = Number(viewerUserId);
  const viewerLiked = uniqueLikes.some((like) => (
    Number.isFinite(numericViewerId) &&
    Number.isFinite(Number(like.userId)) &&
    Number(like.userId) === numericViewerId
  ));

  return {
    likes: uniqueLikes,
    comments: {
      parents,
      repliesByParent,
    },
    viewerLiked,
  };
}

function friendPresenceCopy(status, username = "user") {
  const key = String(status || "").toLowerCase();
  if (key === "active") return "Active";
  if (key === "idle") return "Idle";
  if (key === "dnd") return "Do not disturb";
  return `@${String(username || "user").replace(/^@/, "")} is offline`;
}

function firstTextId(...values) {
  for (const value of values) {
    if (value == null) continue;
    const next = String(value).trim();
    if (next) return next;
  }
  return "";
}

function postKeySelector(postKey) {
  const key = String(postKey || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return key ? `[data-post-key="${key}"]` : "";
}

function profileVerseSelector(verseId) {
  const key = String(verseId || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return key ? `[data-profile-verse-id="${key}"]` : "";
}

function startOfDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function resolveTimeBucket(createdAt, now = new Date()) {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) {
    return { key: "unknown", label: "Unknown date" };
  }

  const todayStart = startOfDay(now);
  const dateStart = startOfDay(date);
  const diffDays = Math.floor((todayStart.getTime() - dateStart.getTime()) / 86400000);

  if (diffDays <= 0) return { key: "today", label: "Today" };
  if (diffDays === 1) return { key: "yesterday", label: "Yesterday" };
  if (diffDays < 7) return { key: "this-week", label: "This Week" };

  const label = date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
  return { key: `date-${label}`, label };
}

function buildTimelineRows(items = []) {
  const rows = [];

  for (let index = 0; index < items.length;) {
    const current = items[index];
    if (current.kind === "post") {
      const next = items[index + 1];
      if (next?.kind === "post") {
        rows.push({
          key: `post-row-${current.id}-${next.id}`,
          kind: "post-row",
          items: [current, next],
        });
        index += 2;
        continue;
      }
      rows.push({
        key: `post-row-${current.id}`,
        kind: "post-row",
        items: [current],
      });
      index += 1;
      continue;
    }

    rows.push({
      key: `single-row-${current.id}`,
      kind: "single-row",
      item: current,
    });
    index += 1;
  }

  return rows;
}

function buildTimelineGroups(items = []) {
  const sorted = [...(items || [])].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const map = new Map();
  const ordered = [];

  for (const item of sorted) {
    const bucket = resolveTimeBucket(item.createdAt);
    if (!map.has(bucket.key)) {
      const group = {
        key: bucket.key,
        label: bucket.label,
        items: [],
      };
      map.set(bucket.key, group);
      ordered.push(group);
    }
    map.get(bucket.key).items.push(item);
  }

  return ordered.map((group) => ({
    ...group,
    rows: buildTimelineRows(group.items),
  }));
}

function normalizeContentTimelineItems(rows = [], profileCore = {}) {
  return (rows || []).map((row, index) => {
    const postType = String(row?.postType || "").toLowerCase();
    const kind = postType.includes("tweet") ? "tweet" : "post";
    const mediaUrls = resolveMediaUrls(row?.media);
    const mediaCaption = resolveMediaCaption(row?.media);
    const cleanText = String(row?.text || "").trim();
    return {
      id: `content-${row?.id ?? index}`,
      rawPostId: row?.id ?? null,
      countPostId: mainPostCountId(row?.id),
      source: "content",
      imageVerseId: postImageVerseId(row, true),
      kind,
      review: row?.review || null,
      publication: row?.publication || null,
      unavailable: row?.unavailable === true,
      moderation: row?.moderation || row?._moderation,
      createdAt: row?.createdAt || null,
      text: cleanText || (kind === "tweet" ? "Untitled tweet." : mediaCaption || "Shared on Main."),
      mediaUrls,
      mediaUrl: mediaUrls[0] || resolveFirstMediaUrl(row?.media),
      likeCount: Number(row?.likeCount || 0),
      commentCount: Number(row?.commentCount || 0),
      userId: Number.isFinite(Number(profileCore?.userId)) ? Number(profileCore?.userId) : null,
      username: profileCore?.username || "user",
      displayName: profileCore?.name || profileCore?.username || "User",
      profilePicture: profileCore?.profilePicture || "",
      profileVisibility: String(profileCore?.profileVisibility || "public").toLowerCase(),
      metaLine: formatShortDate(row?.createdAt),
      sourceVerseKey: null,
      replyKey: `content-${row?.id ?? index}`,
      enableReplies: kind === "tweet",
      videoMeta: normalizeVideoMeta(
        row?.videoMeta ||
        row?.video_meta ||
        row?.metadata?.videoMeta ||
        row?.metadata?.video_meta ||
        row?.metadata?.blocks?.video
      ),
    };
  });
}

function buildProfileVisualDraft(profile = null) {
  return {
    pfpUrl: String(profile?.core?.profilePicture || "").trim(),
    bannerUrl: String(profile?.banner?.bannerPicture || "").trim(),
    backgroundUrl: String(profile?.banner?.backgroundImage || "").trim(),
  };
}

function normalizeSavedTimelineItems(rows = [], profileCore = {}) {
  return (rows || []).map((row, index) => {
    const savedPacket = packetFromSaved(row);
    const packetContent = savedPacket?.content || {};
    const packetStats = savedPacket?.payload?.stats || {};
    const contentType = String(packetContent?.contentType || row?.contentType || "").toLowerCase();
    const mediaUrls = getSavedMediaItems(savedPacket, row)
      .map((item) => String(item?.url || "").trim())
      .filter(Boolean);
    const mediaUrl = mediaUrls[0] || "";
    const cleanTitle = String(getSavedTitle(savedPacket, row) || "").trim();
    let kind = "saved";
    if (contentType.includes("tweet")) {
      kind = "tweet";
    } else if (contentType.includes("post") || mediaUrl) {
      kind = "post";
    }

    const sourceVerseKey = normalizeVerseKey(
      savedPacket?.verse?.verseKey
      || savedPacket?.verse?.slug
      || row?.sourceVerseKey
    );
    const snapshotStats = row?.mediaSnapshot && typeof row.mediaSnapshot === "object"
      ? (
        row.mediaSnapshot?.stats
        || row.mediaSnapshot?.counters
        || row.mediaSnapshot?.metrics
        || {}
      )
      : {};
    const likeCount = firstFiniteNumber(
      row?.likeCount,
      row?.like_count,
      row?.likes,
      packetStats?.likeCount,
      packetStats?.like_count,
      packetStats?.likes,
      snapshotStats?.likeCount,
      snapshotStats?.like_count,
      snapshotStats?.likes
    );
    const commentCount = firstFiniteNumber(
      row?.commentCount,
      row?.comment_count,
      row?.comments,
      packetStats?.commentCount,
      packetStats?.comment_count,
      packetStats?.comments,
      snapshotStats?.commentCount,
      snapshotStats?.comment_count,
      snapshotStats?.comments
    );

    return {
      id: `saved-${row?.id ?? row?.contentId ?? index}`,
      rawPostId: packetCountPostId(savedPacket) ?? row?.contentId ?? row?.id ?? null,
      countPostId: packetCountPostId(savedPacket),
      source: "saved",
      imageVerseId: postImageVerseId(savedPacket),
      moderation: savedPacket?.moderation || savedPacket?._moderation,
      kind,
      createdAt: row?.savedAt || null,
      text: cleanTitle || (kind === "post" ? "Shared on Main." : "Saved content"),
      mediaUrls,
      mediaUrl,
      likeCount,
      commentCount,
      userId: Number.isFinite(Number(savedPacket?.meta?.authorUserId ?? packetContent?.authorUserId ?? row?.authorUserId))
        ? Number(savedPacket?.meta?.authorUserId ?? packetContent?.authorUserId ?? row?.authorUserId)
        : (Number.isFinite(Number(profileCore?.userId)) ? Number(profileCore.userId) : null),
      username: packetContent?.authorUsername || row?.authorUsername || profileCore?.username || "user",
      displayName: packetContent?.authorDisplayName || row?.authorDisplayName || packetContent?.authorUsername || row?.authorUsername || profileCore?.name || profileCore?.username || "User",
      profilePicture: packetContent?.authorPfp || row?.authorPfp || profileCore?.profilePicture || "",
      profileVisibility: String(row?.authorProfileVisibility || profileCore?.profileVisibility || "public").toLowerCase(),
      metaLine: row?.savedAt ? `Saved ${formatShortDate(row.savedAt)}` : "Saved item",
      sourceVerseKey: sourceVerseKey || null,
      replyKey: `saved-${row?.id ?? row?.contentId ?? index}`,
      enableReplies: kind === "tweet",
      videoMeta: normalizeVideoMeta(
        savedPacket?.payload?.extra?.videoMeta ||
        savedPacket?.payload?.extra?.video_meta ||
        row?.videoMeta ||
        row?.video_meta ||
        row?.metadata?.videoMeta ||
        row?.metadata?.video_meta ||
        row?.metadata?.blocks?.video
      ),
    };
  });
}


function omitObjectKeys(map = {}, keys = []) {
  if (!map || typeof map !== "object") return map;
  if (!Array.isArray(keys) || keys.length === 0) return map;
  const next = { ...(map || {}) };
  let changed = false;
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(next, key)) continue;
    delete next[key];
    changed = true;
  }
  return changed ? next : map;
}

function omitObjectKeysByPrefix(map = {}, prefixes = []) {
  if (!map || typeof map !== "object") return map;
  if (!Array.isArray(prefixes) || prefixes.length === 0) return map;
  const next = {};
  let changed = false;
  for (const [key, value] of Object.entries(map || {})) {
    const shouldDelete = prefixes.some((prefix) => key === prefix || key.startsWith(prefix));
    if (shouldDelete) {
      changed = true;
      continue;
    }
    next[key] = value;
  }
  return changed ? next : map;
}

function isLongPressInteractiveTarget(target) {
  const node = target instanceof Element ? target : null;
  if (!node) return false;
  return !!node.closest("button, a, input, textarea, select, option, label, video, audio");
}

function isProfileModeSwipeExcludedTarget(target) {
  const node = target instanceof Element ? target : null;
  if (!node) return false;
  if (node.closest("[data-saved-tile]")) return false;
  return !!node.closest([
    "button",
    "a",
    "input",
    "textarea",
    "select",
    "option",
    "label",
    "video",
    "audio",
    "[data-profile-carousel='true']",
    ".main-profile-focused-post-media",
    ".main-profile-focused-post-media-viewport",
    ".main-profile-focused-media-slide",
    ".main-profile-phone-post-strip",
    ".main-profile-phone-post-stage",
  ].join(", "));
}

// The account's own profile as it last loaded, in memory only (never stored).
// Coming back to it (the dock, out of Settings, back from a friend's profile)
// shows it at once and refreshes it quietly, instead of two seconds of
// "Loading" every time (8B device test; owner: navigating should feel
// smooth). Only the viewer's own profile: anyone else's always loads fresh.
const ownProfileMemory = { userId: null, payload: null };
// Refinement list 02 A7: every Main profile the viewer opens (their own and
// others': banner, picture, background, names, first page) is kept in the
// account's resource cache (platform/resourceCache.js): persisted, shown at once
// when opened again, and read again at most once per 5 minutes (with
// If-None-Match), or at once on a change heard of. So are the username lookup,
// the viewer's friends and the Verse card metadata.
const PROFILE_KEY = (userId) => `profile:${userId}`;
const RESOLVE_KEY = (username) => `profile.resolve:${String(username || "").toLowerCase()}`;
const FRIENDS_KEY = "main.friends";
const META_KEY = "verses.metadata";
function rememberedOwnProfile(userId) {
  if (userId != null && ownProfileMemory.userId === String(userId)) return ownProfileMemory.payload;
  return resourceCache.data(userId, PROFILE_KEY(userId));
}
// Someone's profile as last seen, by their id or the username in the route.
function rememberedProfile(viewerId, { userId = null, username = "" } = {}) {
  const id = Number(userId) > 0 ? Number(userId) : resourceCache.data(viewerId, RESOLVE_KEY(username))?.userId;
  return Number(id) > 0 ? resourceCache.data(viewerId, PROFILE_KEY(id)) : null;
}
function opensOwnProfile(routeUsername, profileTargetUserId, user) {
  if (!user?.id) return false;
  const routeName = normalizeHandle(routeUsername).toLowerCase();
  if (routeName) return routeName === normalizeHandle(user.username || "").toLowerCase();
  return Number(profileTargetUserId || user.id) === Number(user.id);
}

export default function ProfileSection() {
  const navigate = useNavigate();
  const location = useLocation();
  const { username: routeUsernameParam = "" } = useParams();
  const { user: authUser, refreshUser } = useAuth();
  const { openBlock, openReport } = useUserModeration();
  const {
    user,
    profileTargetUserId,
    profileReturn,
    returnFromProfile,
    openProfileForUser,
    openProfileByUsername,
    openOwnProfile,
    setProfileTargetUserId,
    setProfileShellBackground,
    setVerseSettingsOpen,
    inboxFocusIntent,
    pushInboxFocusIntent,
    clearInboxFocusIntent,
  } = useMain();

  const { isPhone } = useMobileViewport();
  const [phoneActionsOpen, setPhoneActionsOpen] = useState(false);
  const [phoneFriendsOpen, setPhoneFriendsOpen] = useState(false);

  const [metaMap, setMetaMap] = useState(() => mergeVerseMetadata(resourceCache.data(user?.id, META_KEY) || undefined));
  const [profile, setProfile] = useState(() => (
    opensOwnProfile(routeUsernameParam, profileTargetUserId, user) ? rememberedOwnProfile(user?.id)
      : rememberedProfile(user?.id, { userId: routeUsernameParam ? null : profileTargetUserId, username: routeUsernameParam })
  ));
  const [loading, setLoading] = useState(() => !profile);
  const [error, setError] = useState("");


  // The person whose profile this is, when the viewer has blocked them.
  const [blockedByViewer, setBlockedByViewer] = useState(null);
  const [mode, setMode] = useState("content");
  const [profileStreamPinned, setProfileStreamPinned] = useState(false);
  // When the user flips between Posts and Saved, snap the stream pane into
  // view so the new tab is read from the top instead of starting mid-scroll
  // at whatever offset the previous tab had. Skip the very first mount so
  // landing on /profile doesn't auto-scroll past the user header.
  useEffect(() => {
    if (initialModeMountRef.current) {
      initialModeMountRef.current = false;
      return;
    }
    const stream = streamWrapperRef.current;
    if (!stream) return;
    stream.scrollTo?.({ top: 0, behavior: "auto" });
    // On a phone the profile stays where it is: scrolling the switcher to the
    // top on every switch moved the whole page and read as rough with the
    // header in view (owner). The new tab still reads from its own top.
    if (isPhone) return;
    const tabs = profileTabsRef.current;
    if (tabs && typeof tabs.scrollIntoView === "function") tabs.scrollIntoView({ block: "start", behavior: "smooth" });
    // isPhone is read at the switch; a layout change alone must not scroll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  const [friendsCollapsed, setFriendsCollapsed] = useState(true);
  const [friendsPanelMode, setFriendsPanelMode] = useState("friends");
  const [friendsCollapsedBeforePosts, setFriendsCollapsedBeforePosts] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [expandedReplies, setExpandedReplies] = useState({});
  const [focusedPostId, setFocusedPostId] = useState(null);
  const [focusedPostSource, setFocusedPostSource] = useState("content");
  const [phonePostViewerOpen, setPhonePostViewerOpen] = useState(false);
  // Which post's image the phone full-screen viewer is showing (tapped from
  // within the inline focused-post feed). Null falls back to the first focused
  // post. The viewer shares postMediaIndexByPostId, so it opens on whatever
  // carousel frame the feed was showing.
  const [phoneViewerPostKey, setPhoneViewerPostKey] = useState(null);
  const [postInteractionsById, setPostInteractionsById] = useState({});
  const [loadingPostInteractionsById, setLoadingPostInteractionsById] = useState({});
  const [contentPolicyByPostId, setContentPolicyByPostId] = useState({});
  const [postMediaIndexByPostId, setPostMediaIndexByPostId] = useState({});
  const [postBaselineAspectByPostId, setPostBaselineAspectByPostId] = useState({});
  const [postLikeCountOverrideById, setPostLikeCountOverrideById] = useState({});
  const [viewerLikedOverrideByPostId, setViewerLikedOverrideByPostId] = useState({});
  // Per-post counter that increments each time the viewer toggles ON a like
  // for a tweet/post row. Mirrors the Feed's likeBurstKey pattern so the
  // overlaid heart burst remounts and replays its animation every press.
  const [likeBurstByPostKey, setLikeBurstByPostKey] = useState({});
  const [likesExpandedByPostId, setLikesExpandedByPostId] = useState({});
  const [likesSearchByPostId, setLikesSearchByPostId] = useState({});
  const [commentsExpandedByPostId, setCommentsExpandedByPostId] = useState({});
  const [repliesExpandedByCommentKey, setRepliesExpandedByCommentKey] = useState({});
  const [newCommentOpenByPostId, setNewCommentOpenByPostId] = useState({});
  const [newCommentDraftByPostId, setNewCommentDraftByPostId] = useState({});
  const [replyDraftByCommentKey, setReplyDraftByCommentKey] = useState({});
  const [replyOpenByCommentKey, setReplyOpenByCommentKey] = useState({});
  const [submittingCommentByPostId, setSubmittingCommentByPostId] = useState({});
  const [submittingReplyByCommentKey, setSubmittingReplyByCommentKey] = useState({});
  const [editingComment, setEditingComment] = useState(null);
  const [confirmDeleteCommentKey, setConfirmDeleteCommentKey] = useState("");
  const [mutatingCommentKey, setMutatingCommentKey] = useState("");
  const [overlayCycleTick, setOverlayCycleTick] = useState(0);
  const [persistedLikedByPostId, setPersistedLikedByPostId] = useState({});
  const [friendRequestState, setFriendRequestState] = useState("idle");
  const [friendActionBusy, setFriendActionBusy] = useState(false);
  const [friendActionError, setFriendActionError] = useState("");
  const [shareModalState, setShareModalState] = useState({ open: false, target: null });
  const [friendMenuOpen, setFriendMenuOpen] = useState(false);
  const [ownerMenuOpen, setOwnerMenuOpen] = useState(false);
  const [deleteSelectionMode, setDeleteSelectionMode] = useState(false);
  const [deleteSelectedIds, setDeleteSelectedIds] = useState([]);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletePendingTarget, setDeletePendingTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [profileEditOpen, setProfileEditOpen] = useState(false);
  const [profileEditClosing, setProfileEditClosing] = useState(false);
  const [profileEditSaving, setProfileEditSaving] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState('');
  const profileSaveEpoch = useRef(0);
  const [profileEditDraft, setProfileEditDraft] = useState(() => buildProfileVisualDraft(null));
  const [profileEditBaseline, setProfileEditBaseline] = useState(() => buildProfileVisualDraft(null));
  const [profileEditFiles, setProfileEditFiles] = useState({
    pfp: null,
    banner: null,
    background: null,
  });
  const [profileEditPreviewUrls, setProfileEditPreviewUrls] = useState({
    pfp: "",
    banner: "",
    background: "",
  });
  const [profileEditDragField, setProfileEditDragField] = useState("");
  // Phone-only: drag-down-to-close offset for the edit sheet (mirrors MobileBottomSheet).
  const [editSheetDragY, setEditSheetDragY] = useState(0);
  const editSheetDragRef = useRef(null);
  const editSheetCloseTimerRef = useRef(null);
  const editSheetMouseCleanupRef = useRef(null);
  const [dmThreadState, setDmThreadState] = useState({ loading: false, hasThread: false, threadId: null });
  const [dmActionBusy, setDmActionBusy] = useState(false);
  const [highlightedPostKey, setHighlightedPostKey] = useState("");
  const [highlightedCommentKey, setHighlightedCommentKey] = useState("");
  const [isTabletProfileLayout, setIsTabletProfileLayout] = useState(false);
  const [tabletFriendsOpen, setTabletFriendsOpen] = useState(false);
  const [tabletActionsOpen, setTabletActionsOpen] = useState(false);
  const [viewerFriendIds, setViewerFriendIds] = useState(() => resourceCache.data(user?.id, FRIENDS_KEY) || []);
  const [routeProfileState, setRouteProfileState] = useState(() => buildRouteProfileState());
  const resolveGenerationRef = useRef(0);
  const profileReadGenerationRef = useRef(0);
  const fetchedPostInteractionsRef = useRef(new Set());
  const handledInboxFocusTokensRef = useRef(new Set());
  const handledPreviewReturnTokensRef = useRef(new Set());
  const friendsPanelRef = useRef(null);
  const profileTabsRef = useRef(null);
  const streamWrapperRef = useRef(null);
  const profileLoadMoreSentinelRef = useRef(null);
  const profileLoadMorePendingRef = useRef(false);
  const profileStreamTouchRef = useRef(null);
  const profileStreamInertiaRef = useRef({ frame: 0 });
  // Scroll-independent geometry for the pin boundary. Measured on mount and on
  // resize only: reading it during a gesture costs a full style recalc of the
  // panel subtree (~27ms measured at 1637 nodes) because the gesture itself
  // dirties style, and that recalc is what made the handoff drop frames.
  const profileStreamGeometryRef = useRef({ ready: false, contentHeight: -1, pinScrollTop: 0, stickyTop: 45, activeHeight: 420 });
  const initialModeMountRef = useRef(true);
  const profileTabletDrawerRef = useRef(null);
  const profileTabletActionsRef = useRef(null);
  const ownerMenuRef = useRef(null);
  const profileRef = useRef(null);
  const profileEditFileInputRefs = useRef({
    pfp: null,
    banner: null,
    background: null,
  });
  const focusedCarouselViewportRefs = useRef({});
  // Bind the full-image selection to its profile and account.
  const phoneViewerScopeRef = useRef(null);
  const focusedPostLastTapRef = useRef({ postKey: "", time: 0, x: 0, y: 0 });
  const focusedPostTouchStartRef = useRef(null);
  const focusedPostTouchMovedRef = useRef(false);
  const focusedPostTouchLikedAtRef = useRef(0);
  const focusedPostLikePendingRef = useRef(false);
  const deleteLongPressRef = useRef({
    postKey: "",
    timer: null,
    fired: false,
    x: 0,
    y: 0,
  });
  const suppressDeleteTapUntilRef = useRef(0);

  // Measure the pin boundary once per layout change. Everything here is
  // scroll-independent, so a gesture never has to re-run it.
  const measureProfileStreamLayout = useCallback(() => {
    const stream = streamWrapperRef.current;
    const tabs = profileTabsRef.current;
    const outer = resolveProfileOuterScrollContainer(stream);
    const geometry = profileStreamGeometryRef.current;
    if (!stream || !tabs || !outer) {
      geometry.ready = false;
      return null;
    }

    const outerStyle = window.getComputedStyle(outer);
    const tabsStyle = window.getComputedStyle(tabs);
    const pinInset = Number.parseFloat(outerStyle.paddingTop || "0") || 0;
    const bottomInset = Number.parseFloat(outerStyle.paddingBottom || "0") || 0;
    const borderTop = Number.parseFloat(outerStyle.borderTopWidth || "0") || 0;
    const tabsStickyTop = Number.parseFloat(tabsStyle.top || "0") || 0;

    // `top` is what makes the switcher stick, so once we are past the boundary
    // its rect reports the stuck position and the pin point can no longer be
    // derived from it. Drop it out of sticky flow for a single measurement to
    // read where it actually sits in the scrolled content.
    const previousPosition = tabs.style.position;
    tabs.style.position = "static";
    // Rects are viewport pixels; scrollTop, offsets and the computed insets
    // are layout pixels. Convert the two rect reads so the pin point survives
    // large-display root zoom.
    const tabsFlowTop = toLayoutLength(tabs.getBoundingClientRect().top);
    const tabsHeight = tabs.offsetHeight;
    tabs.style.position = previousPosition;

    const stickyEdge = toLayoutLength(outer.getBoundingClientRect().top) + borderTop + pinInset + tabsStickyTop;
    const pinScrollTop = Math.max(0, Math.round(outer.scrollTop + tabsFlowTop - stickyEdge));
    const stickyTop = Math.round(tabsStickyTop + tabsHeight + 12);

    // Everything the profile scrolls after the stream: the panel's clearance
    // for the dock and the profile's own bottom padding. The stream must end
    // exactly that far above the bottom, so the profile cannot scroll past the
    // pin point. It used to subtract only the profile's padding (plus 12px),
    // which left the dock clearance (~84px) to scroll: once the switcher had
    // pinned, the stream kept moving up and slid under it (owner: "the
    // container holding the verse posts should not be moving after the
    // stickiness activates").
    const previousStreamPosition = stream.style.position;
    stream.style.position = "static";
    const streamFlowBottom = toLayoutLength(stream.getBoundingClientRect().bottom);
    stream.style.position = previousStreamPosition;
    const outerContentTop = toLayoutLength(outer.getBoundingClientRect().top) + borderTop;
    const trailing = Math.max(0, outer.scrollHeight - (outer.scrollTop + streamFlowBottom - outerContentTop));
    const fallbackTrailing = bottomInset + 12;
    const activeHeight = Math.max(280, Math.round(outer.clientHeight - stickyTop - (Number.isFinite(trailing) ? trailing : fallbackTrailing)));

    geometry.ready = true;
    geometry.contentHeight = outer.scrollHeight;
    geometry.pinScrollTop = pinScrollTop;
    geometry.stickyTop = stickyTop;

    // Only write when the value actually moves: a custom property on this
    // subtree invalidates ~1600 nodes, and a dirtied style turns the otherwise
    // free reads above into a full recalc on the next frame.
    if (geometry.activeHeight !== activeHeight) {
      geometry.activeHeight = activeHeight;
      stream.style.setProperty("--profile-stream-active-height", `${activeHeight}px`);
    }
    if (geometry.writtenStickyTop !== stickyTop) {
      geometry.writtenStickyTop = stickyTop;
      stream.style.setProperty("--profile-stream-sticky-top", `${stickyTop}px`);
    }
    return geometry;
  }, []);

  // The header keeps growing after mount — connection cards, avatars and hero
  // images all land late — and every one of them moves the pin point. Now that
  // the stream is a fixed-height box, the profile's own `scrollHeight` tracks
  // exactly that and nothing else, so it is the cheap staleness signal.
  const readProfileStreamGeometry = useCallback((outer) => {
    const geometry = profileStreamGeometryRef.current;
    if (geometry.ready && outer.scrollHeight === geometry.contentHeight) return geometry;
    return measureProfileStreamLayout();
  }, [measureProfileStreamLayout]);

  useEffect(() => {
    if (loading) return undefined;
    const stream = streamWrapperRef.current;
    const outer = resolveProfileOuterScrollContainer(stream);
    if (!stream || !outer) return undefined;

    measureProfileStreamLayout();

    // Per scroll frame this is one comparison against the cached pin point.
    // `is-scroll-active` is now cosmetic — the stream keeps the same size and
    // position on both sides of the boundary — so a late flip cannot move
    // anything the user is looking at.
    let frame = 0;
    const syncPinnedState = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const geometry = readProfileStreamGeometry(outer);
        if (!geometry?.ready) return;
        setProfileStreamPinned((current) => {
          const pinned = outer.scrollTop >= geometry.pinScrollTop - (current ? 2 : 0.75);
          return current === pinned ? current : pinned;
        });
      });
    };
    const remeasure = () => {
      measureProfileStreamLayout();
      syncPinnedState();
    };

    syncPinnedState();
    outer.addEventListener("scroll", syncPinnedState, { passive: true });
    window.addEventListener("resize", remeasure, { passive: true });
    const resizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(remeasure) : null;
    resizeObserver?.observe(outer);
    if (profileTabsRef.current) resizeObserver?.observe(profileTabsRef.current);

    return () => {
      window.cancelAnimationFrame(frame);
      outer.removeEventListener("scroll", syncPinnedState);
      window.removeEventListener("resize", remeasure);
      resizeObserver?.disconnect();
      // Clear the written-value cache alongside the properties themselves, or a
      // re-measure that lands on the same numbers would skip the write and leave
      // the stream on the stylesheet fallback height.
      const geometry = profileStreamGeometryRef.current;
      geometry.ready = false;
      geometry.activeHeight = null;
      geometry.writtenStickyTop = null;
      stream.style.removeProperty("--profile-stream-sticky-top");
      stream.style.removeProperty("--profile-stream-active-height");
    };
  }, [isPhone, isTabletProfileLayout, loading, measureProfileStreamLayout, mode, profile?.core?.userId, readProfileStreamGeometry]);

  const routeUsername = useMemo(
    () => normalizeHandle(routeUsernameParam),
    [routeUsernameParam]
  );
  const isRouteDrivenProfile = !!routeUsername;
  const isGuestProfileShareMode = useMemo(() => {
    if (!isRouteDrivenProfile || user?.id) return false;
    const params = new URLSearchParams(location.search || "");
    return params.get("share") === "1";
  }, [isRouteDrivenProfile, location.search, user?.id]);
  const guestProfileNextPath = useMemo(
    () => `${location.pathname || "/"}${location.search || ""}${location.hash || ""}`,
    [location.hash, location.pathname, location.search]
  );
  const guestProfileLoginHref = useMemo(
    () => withNextQuery("/login", guestProfileNextPath),
    [guestProfileNextPath]
  );
  const guestProfileRegisterHref = useMemo(
    () => withNextQuery("/register", guestProfileNextPath),
    [guestProfileNextPath]
  );
  const targetUserId = useMemo(() => {
    if (isRouteDrivenProfile) {
      const resolvedRouteUserId = Number(routeProfileState.userId);
      return Number.isFinite(resolvedRouteUserId) && resolvedRouteUserId > 0 ? resolvedRouteUserId : null;
    }
    const fallbackUserId = Number(profileTargetUserId || user?.id);
    return Number.isFinite(fallbackUserId) && fallbackUserId > 0 ? fallbackUserId : null;
  }, [isRouteDrivenProfile, profileTargetUserId, routeProfileState.userId, user?.id]);
  const profileCountVisit = useRef(null);
  const profileCountsModel = useMemo(() => {
    const ownsAccount = recoveryOwner(user?.id);
    const model = createProfilePostCounts(() => profileCountVisit.current?.model === model && profileCountVisit.current?.scope === targetUserId && ownsAccount());
    return model;
  }, [user?.id, targetUserId]);
  profileCountVisit.current = { model: profileCountsModel, scope: targetUserId };
  useEffect(() => {
    profileCountVisit.current = { model: profileCountsModel, scope: targetUserId };
    return () => { if (profileCountVisit.current?.model === profileCountsModel) profileCountVisit.current = null; };
  }, [profileCountsModel, targetUserId]);
  const profilePostCounts = useSyncExternalStore(profileCountsModel.subscribe, profileCountsModel.snapshot);
  const canLoadAggregatedProfile = !isRouteDrivenProfile || routeProfileState.status === "ready";
  const viewerRelation = profile?.viewerRelation || (targetUserId === Number(user?.id) ? "self" : "outsider");
  const isSelf = viewerRelation === "self";
  const isFriend = viewerRelation === "friend";
  // The remembered own profile (ownProfileMemory) is the one on screen, edits,
  // deletions and loaded pages included.
  useEffect(() => {
    if (!profile || isGuestProfileShareMode || !user?.id) return;
    if (Number(profile?.core?.userId ?? profile?.core?.id) !== Number(user.id)) return;
    ownProfileMemory.userId = String(user.id);
    ownProfileMemory.payload = profile;
  }, [isGuestProfileShareMode, profile, user?.id]);
  // Our own new picture replaces the old URL in the profile on screen too (its
  // posts' author picture included), before it is kept again below (list 03 A4).
  useEffect(() => {
    const onOwnChange = (event) => {
      const { account, pairs } = event?.detail || {};
      if (!pairs?.length || String(account) !== String(user?.id)) return;
      setProfile((previous) => (previous ? replaceUrls(previous, pairs) : previous));
    };
    window.addEventListener(OWN_IDENTITY_CHANGED, onOwnChange);
    return () => window.removeEventListener(OWN_IDENTITY_CHANGED, onOwnChange);
  }, [user?.id]);
  // What the profile on screen came to show (an own edit, a follow, a loaded
  // page) is what opens next time (list 02 A7).
  useEffect(() => {
    const shownId = Number(profile?.core?.userId ?? profile?.core?.id);
    if (!profile || isGuestProfileShareMode || !user?.id || !(shownId > 0) || shownId !== Number(targetUserId)) return;
    resourceCache.update(user.id, PROFILE_KEY(shownId), () => profile);
  }, [isGuestProfileShareMode, profile, targetUserId, user?.id]);
  const profileHeaderBadgeState = useMemo(() => {
    const core = profile?.core && typeof profile.core === "object" ? profile.core : null;
    if (!isSelf) return core;

    const sessionSource = authUser && typeof authUser === "object" ? authUser : null;
    if (!core && !sessionSource) return null;

    // The live profile API can lag behind the current session contract, so
    // self-profile headers merge both sources and let session badge fields fill
    // any missing entitlement state.
    return {
      ...(core || {}),
      ...(sessionSource || {}),
    };
  }, [authUser, isSelf, profile?.core]);
  const likesStorageKey = useMemo(() => `rora.main.profile.likes.${Number(user?.id || 0)}`, [user?.id]);
  const viewerFriendIdSet = useMemo(
    () => new Set(
      (viewerFriendIds || [])
        .map((id) => Number(id))
        .filter((id) => Number.isFinite(id) && id > 0)
    ),
    [viewerFriendIds]
  );
  const selectedDeleteIdSet = useMemo(
    () => new Set((deleteSelectedIds || []).map((id) => String(id))),
    [deleteSelectedIds]
  );
  const isDesktopDeleteSelectionMode = deleteSelectionMode && !isTabletProfileLayout;
  const [guestAuthPromptOpen, setGuestAuthPromptOpen] = useState(false);
  const [guestAuthOauthBusy, setGuestAuthOauthBusy] = useState("");
  useBodyScrollLock(isPhone && (
    phoneActionsOpen
    || phoneFriendsOpen
    || phonePostViewerOpen
    || shareModalState.open
    || profileEditOpen
    || guestAuthPromptOpen
  ));

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const mediaQueryList = window.matchMedia(MAIN_TABLET_MEDIA_QUERY);
    const syncLayout = () => setIsTabletProfileLayout(mediaQueryList.matches);

    syncLayout();
    if (typeof mediaQueryList.addEventListener === "function") {
      mediaQueryList.addEventListener("change", syncLayout);
      return () => mediaQueryList.removeEventListener("change", syncLayout);
    }
    mediaQueryList.addListener(syncLayout);
    return () => mediaQueryList.removeListener(syncLayout);
  }, []);

  useEffect(() => {
    if (isTabletProfileLayout && (isSelf || (!!user?.id && routeProfileState.status !== "private"))) return;
    setTabletFriendsOpen(false);
    setTabletActionsOpen(false);
  }, [isSelf, isTabletProfileLayout, routeProfileState.status, user?.id]);

  useEffect(() => {
    if (!tabletFriendsOpen) return undefined;

    const handlePointerDown = (event) => {
      const target = event?.target;
      if (profileTabletDrawerRef.current?.contains(target)) return;
      setTabletFriendsOpen(false);
    };

    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [tabletFriendsOpen]);

  useEffect(() => {
    if (!tabletActionsOpen) return undefined;

    const handlePointerDown = (event) => {
      const target = event?.target;
      if (profileTabletActionsRef.current?.contains(target)) return;
      setTabletActionsOpen(false);
    };

    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [tabletActionsOpen]);

  useEffect(() => {
    if (!guestAuthPromptOpen) return;
    if (isGuestProfileShareMode) return;
    setGuestAuthPromptOpen(false);
  }, [guestAuthPromptOpen, isGuestProfileShareMode]);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const isOpen = isTabletProfileLayout && tabletFriendsOpen;
    const rootNode = document.querySelector(".main-shell-root");
    rootNode?.classList.toggle("is-profile-friends-open", isOpen);
    document.body.classList.toggle("is-profile-friends-open", isOpen);

    return () => {
      rootNode?.classList.remove("is-profile-friends-open");
      document.body.classList.remove("is-profile-friends-open");
    };
  }, [isTabletProfileLayout, tabletFriendsOpen]);

  const setPersistedLike = useCallback((postKey, liked) => {
    const key = String(postKey || "");
    if (!key) return;
    setPersistedLikedByPostId((prev) => {
      const next = { ...(prev || {}) };
      if (liked) next[key] = true;
      else delete next[key];
      try {
        localStorage.setItem(likesStorageKey, JSON.stringify(next));
      } catch {
        // storage failures are non-fatal for UI
      }
      return next;
    });
  }, [likesStorageKey]);

  const updateProfileEditDraftField = useCallback((field, value) => {
    setProfileEditDraft((prev) => ({ ...(prev || {}), [field]: value }));
  }, []);

  const updateProfileEditFile = useCallback((field, file) => {
    setProfileEditFiles((prev) => ({ ...(prev || {}), [field]: file || null }));
    setProfileEditPreviewUrls((prev) => {
      const previousUrl = String(prev?.[field] || "");
      if (previousUrl.startsWith("blob:")) {
        try { URL.revokeObjectURL(previousUrl); } catch { /* no-op */ }
      }

      return {
        ...(prev || {}),
        [field]: file ? URL.createObjectURL(file) : "",
      };
    });
  }, []);

  const openProfileEditFilePicker = useCallback((field) => {
    const input = profileEditFileInputRefs.current?.[field] || null;
    if (!input) return;
    input.click();
  }, []);

  const onProfileEditDrop = useCallback((field, event) => {
    event.preventDefault();
    event.stopPropagation();
    setProfileEditDragField("");

    const file = event.dataTransfer?.files?.[0] || null;
    if (!file) return;
    if (!String(file.type || "").toLowerCase().startsWith("image/")) {
      toast.error("Drop an image file.");
      return;
    }
    updateProfileEditFile(field, file);
  }, [updateProfileEditFile]);

  const onProfileEditDragEnter = useCallback((field, event) => {
    event.preventDefault();
    event.stopPropagation();
    setProfileEditDragField(field);
  }, []);

  const onProfileEditDragOver = useCallback((event) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "copy";
    }
  }, []);

  const onProfileEditDragLeave = useCallback((field, event) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setProfileEditDragField((prev) => (prev === field ? "" : prev));
  }, []);

  useEffect(() => () => {
    for (const url of Object.values(profileEditPreviewUrls || {})) {
      const value = String(url || "");
      if (!value.startsWith("blob:")) continue;
      try { URL.revokeObjectURL(value); } catch { /* no-op */ }
    }
  }, [profileEditPreviewUrls]);

  const openProfileByMention = useCallback((rawUsername) => {
    const username = normalizeHandle(rawUsername);
    if (!username) return;
    openProfileByUsername(username);
  }, [openProfileByUsername]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    if (!user?.id) {
      setPersistedLikedByPostId({});
      return;
    }
    try {
      const raw = localStorage.getItem(likesStorageKey);
      if (!raw) {
        setPersistedLikedByPostId({});
        return;
      }
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        setPersistedLikedByPostId(parsed);
        return;
      }
      setPersistedLikedByPostId({});
    } catch {
      setPersistedLikedByPostId({});
    }
  }, [likesStorageKey, user?.id]);

  const loadViewerFriendIds = useCallback(async () => {
    if (!user?.id) {
      setViewerFriendIds([]);
      return;
    }
    if (!resourceCache.due(user.id, FRIENDS_KEY)) return;
    const kept = resourceCache.peek(user.id, FRIENDS_KEY);
    try {
      const answer = await cachedGet(axios, "/rora/main/friends", { etag: kept?.etag });
      if (answer.status === 304) { resourceCache.touch(user.id, FRIENDS_KEY); return; }
      const ids = normalizeViewerFriendIds(answer.data?.friends || []);
      setViewerFriendIds(ids);
      resourceCache.put(user.id, FRIENDS_KEY, ids, { etag: answer.etag });
    } catch {
      if (!kept) setViewerFriendIds([]);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadViewerFriendIds();
  }, [loadViewerFriendIds]);

  const loadMetadata = useCallback(async () => {
    if (!resourceCache.due(user?.id, META_KEY)) return;
    const kept = resourceCache.peek(user?.id, META_KEY);
    try {
      const answer = await cachedGet(axios, "/rora/main/verses/metadata", { etag: kept?.etag });
      if (answer.status === 304) { resourceCache.touch(user?.id, META_KEY); return; }
      setMetaMap(mergeVerseMetadata(answer.data?.metadata || {}));
      resourceCache.put(user?.id, META_KEY, answer.data?.metadata || {}, { etag: answer.etag });
    } catch {
      if (!kept) setMetaMap(mergeVerseMetadata());
    }
  }, [user?.id]);

  const startGuestProfileOAuth = useCallback((provider) => {
    const cleanProvider = String(provider || "").trim().toLowerCase();
    if (!cleanProvider) return;

    setGuestAuthOauthBusy(cleanProvider);
    const pending = setPendingOAuthIntent({
      provider: cleanProvider,
      intent: "login",
      next: guestProfileNextPath,
    });

    const query = new URLSearchParams({ intent: "login", next: guestProfileNextPath });
    if (pending?.trace) {
      query.set("trace", pending.trace);
    }
    window.location.href = buildBackendUrl(`/rora/main/auth/${cleanProvider}/start?${query.toString()}`);
  }, [guestProfileNextPath]);

  const guardGuestProfileInteraction = useCallback(() => {
    if (!isGuestProfileShareMode) return false;
    setGuestAuthPromptOpen(true);
    return true;
  }, [isGuestProfileShareMode]);

  const resolveRouteProfile = useCallback(async () => {
    if (!isRouteDrivenProfile) {
      const idleState = buildRouteProfileState();
      setRouteProfileState(idleState);
      return idleState;
    }

    const generation = ++resolveGenerationRef.current;
    ++profileReadGenerationRef.current;
    setLoadingMore(false);

    setRouteProfileState(buildRouteProfileState({
      status: "resolving",
      username: routeUsername,
      canonicalUsername: routeUsername,
    }));
    setBlockedByViewer(null);
    // Your own profile, remembered, stays on screen while it is looked up; so
    // does anyone's seen before (list 02 A7).
    const viewer = { id: user?.id, username: user?.username };
    const remembered = opensOwnProfile(routeUsername, null, viewer) ? rememberedOwnProfile(viewer.id)
      : !isGuestProfileShareMode ? rememberedProfile(viewer.id, { username: routeUsername }) : null;
    setProfile(remembered);
    setLoading(!remembered);
    setError("");

    // Looked up within 5 minutes (list 02 A7): the same person, no read.
    const knownRoute = !isGuestProfileShareMode ? resourceCache.peek(viewer.id, RESOLVE_KEY(routeUsername)) : null;
    if (knownRoute?.data?.userId > 0 && !resourceCache.due(viewer.id, RESOLVE_KEY(routeUsername))) {
      setProfileTargetUserId(knownRoute.data.userId);
      const knownState = buildRouteProfileState({
        status: "ready",
        username: knownRoute.data.canonicalUsername || routeUsername,
        canonicalUsername: knownRoute.data.canonicalUsername || routeUsername,
        userId: knownRoute.data.userId,
        isPrivate: false,
      });
      setRouteProfileState(knownState);
      return knownState;
    }

    try {
      const endpoint = isGuestProfileShareMode
        ? `/rora/main/profile/public/resolve/${encodeURIComponent(routeUsername)}`
        : `/rora/main/profile/resolve/${encodeURIComponent(routeUsername)}`;
      const res = await axios.get(endpoint);
      if (resolveGenerationRef.current !== generation) return buildRouteProfileState();

      const payload = res?.data || {};
      const canonicalUsername = normalizeHandle(payload?.canonicalUsername || routeUsername);
      const resolvedUserId = firstFiniteNumber(
        payload?.userId,
        payload?.profile?.core?.userId,
        payload?.profile?.core?.id
      );

      if (canonicalUsername && canonicalUsername.toLowerCase() !== routeUsername.toLowerCase()) {
        navigate(`/profile/${encodeURIComponent(canonicalUsername)}${location.search}`, { replace: true, state: location.state });
        const redirectState = buildRouteProfileState({
          status: "redirecting",
          username: routeUsername,
          canonicalUsername,
          userId: resolvedUserId,
          isPrivate: payload?.isPrivate === true,
        });
        setRouteProfileState(redirectState);
        return redirectState;
      }

      if (!Number.isFinite(resolvedUserId) || resolvedUserId <= 0) {
        throw new Error("Profile resolver returned an invalid user.");
      }

      setProfileTargetUserId(resolvedUserId);

      if (payload?.isPrivate === true) {
        const privateState = buildRouteProfileState({
          status: "private",
          username: canonicalUsername || routeUsername,
          canonicalUsername: canonicalUsername || routeUsername,
          userId: resolvedUserId,
          isPrivate: true,
        });
        setRouteProfileState(privateState);
        setProfile(buildLimitedProfilePayload(payload, user?.id));
        setLoading(false);
        setError("");
        return privateState;
      }

      const readyState = buildRouteProfileState({
        status: "ready",
        username: canonicalUsername || routeUsername,
        canonicalUsername: canonicalUsername || routeUsername,
        userId: resolvedUserId,
        isPrivate: false,
      });
      if (!isGuestProfileShareMode) {
        resourceCache.put(user?.id, RESOLVE_KEY(routeUsername), { userId: resolvedUserId, canonicalUsername: canonicalUsername || routeUsername });
      }
      setRouteProfileState(readyState);
      return readyState;
    } catch (err) {
      if (resolveGenerationRef.current !== generation) return buildRouteProfileState();

      const status = Number(err?.response?.status || 0);
      // Your own profile, remembered, stays on screen when the lookup fails
      // for now (the profile rate limit, the server, the network), as
      // loadProfile keeps it; the next visit looks it up again. On the A16 a
      // 429 on the way back from a friend's profile had replaced it with
      // "Something went wrong" (8B follow-through).
      if (remembered && status !== 404 && status !== 403) {
        const keptState = buildRouteProfileState({
          status: "error",
          username: routeUsername,
          canonicalUsername: routeUsername,
        });
        setRouteProfileState(keptState);
        setLoading(false);
        return keptState;
      }
      const nextError = status === 404
        ? "Profile not found."
        : status === 403
          ? "This profile is unavailable."
          : err?.response?.data?.error || err?.message || "Failed to resolve profile.";
      const nextStatus = status === 404
        ? "not_found"
        : status === 403
          ? "unavailable"
          : "error";

      // The server answers 403 either way a block runs, on purpose (it never
      // tells someone they were blocked). The viewer's own block list says
      // whether they blocked this person: then the page says so and offers
      // Unblock, instead of a Retry that can never work (8B Main acceptance,
      // found blocking from a profile on the A16).
      if (status === 403 && !isGuestProfileShareMode) {
        const mine = await axios.get("/rora/main/settings/blocks")
          .then((res) => (res?.data?.blocks || []).find((row) => normalizeHandle(row?.user?.username || "").toLowerCase() === routeUsername.toLowerCase()))
          .catch(() => null);
        if (resolveGenerationRef.current !== generation) return buildRouteProfileState();
        if (mine?.user?.id != null) setBlockedByViewer({ id: Number(mine.user.id), username: mine.user.username, name: mine.user.name || mine.user.username });
      }

      setRouteProfileState(buildRouteProfileState({
        status: nextStatus,
        username: routeUsername,
        canonicalUsername: routeUsername,
      }));
      setProfile(null);
      setLoading(false);
      setError(nextError);
      return buildRouteProfileState({
        status: nextStatus,
        username: routeUsername,
        canonicalUsername: routeUsername,
      });
    }
  }, [isGuestProfileShareMode, isRouteDrivenProfile, navigate, routeUsername, setProfileTargetUserId, user?.id, user?.username, location.search, location.state]);

  const loadProfile = useCallback(async ({
    contentBefore = null,
    savedBefore = null,
    append = false,
    appendMode = "content",
    targetUserIdOverride = null,
    silent = false,
  } = {}) => {
    const overrideUserId = Number(targetUserIdOverride);
    const effectiveTargetUserId = Number.isFinite(overrideUserId) && overrideUserId > 0
      ? overrideUserId
      : targetUserId;
    if (!Number.isFinite(effectiveTargetUserId) || effectiveTargetUserId <= 0) return;
    const generation = ++profileReadGenerationRef.current;
    const ownProfile = !isGuestProfileShareMode && effectiveTargetUserId === Number(user?.id);
    // A profile seen before (yours or anyone's, list 02 A7) shows at once, and
    // is read again only when due; this load refreshes it.
    const cacheKey = !append && !isGuestProfileShareMode && !contentBefore && !savedBefore ? PROFILE_KEY(effectiveTargetUserId) : "";
    const kept = cacheKey ? resourceCache.peek(user?.id, cacheKey) : null;
    const remembered = !append ? (ownProfile ? rememberedOwnProfile(user?.id) : null) || kept?.data || null : null;
    if (remembered) {
      setProfile((prev) => (Number(prev?.core?.userId ?? prev?.core?.id) === effectiveTargetUserId ? prev : remembered));
      setError("");
      // Refinement list 03 A4: someone else's profile shows from the cache and is
      // always checked on open (If-None-Match: a 304 costs nothing, a change
      // swaps in). Only our own, which our own changes keep current, waits until due.
      if (kept && !silent && ownProfile && !resourceCache.due(user?.id, cacheKey)) {
        setLoading(false);
        return;
      }
    } else if (!append && !silent) {
      setLoading(true);
      setError("");
    } else if (append) {
      setLoadingMore(true);
    }

    try {
      const endpoint = isGuestProfileShareMode
        ? `/rora/main/profile/public/${effectiveTargetUserId}`
        : `/rora/main/profile/${effectiveTargetUserId}`;
      const answer = await cachedGet(axios, endpoint, {
        etag: kept && remembered ? kept.etag : null,
        params: {
          contentLimit: 24,
          savedLimit: 24,
          ...(contentBefore ? { contentBefore } : {}),
          ...(savedBefore ? { savedBefore } : {}),
        },
      });
      if (generation !== profileReadGenerationRef.current) return;
      if (answer.status === 304) {
        resourceCache.touch(user?.id, cacheKey);
        return;
      }
      const next = answer.data || null;
      if (cacheKey && next) resourceCache.put(user?.id, cacheKey, next, { etag: answer.etag });

      setProfile((prev) => {
        if (!append || !prev) return next;
        if (appendMode === "content") {
          return {
            ...next,
            savedContent: prev.savedContent || next.savedContent,
            content: {
              ...(next.content || {}),
              items: dedupeByKey([...(prev.content?.items || []), ...(next.content?.items || [])], (row) => row?.id),
            },
          };
        }
        return {
          ...next,
          content: prev.content || next.content,
          savedContent: {
            ...(next.savedContent || {}),
            items: dedupeByKey([...(prev.savedContent?.items || []), ...(next.savedContent?.items || [])], (row) => row?.id || row?.contentId),
          },
        };
      });
    } catch (err) {
      // Gone or not ours to see any more: not kept.
      if (cacheKey && [403, 404].includes(Number(err?.response?.status))) resourceCache.remove(user?.id, cacheKey);
      if (silent) throw err;
      // A remembered profile that could not be refreshed stays as it was.
      if (generation === profileReadGenerationRef.current && !remembered) setError(err?.response?.data?.error || "Failed to load profile.");
    } finally {
      if (generation === profileReadGenerationRef.current) { setLoading(false); setLoadingMore(false); }
    }
  }, [isGuestProfileShareMode, targetUserId, user?.id]);

  const pullRefreshRoot = useRef(null);
  const refreshProfileRead = useCallback(() => loadProfile({ silent: true }), [loadProfile]);
  const pullRefreshState = useProfilePullRefresh(pullRefreshRoot, {
    enabled: isPhone && !loading && Boolean(profile?.core), refresh: refreshProfileRead, scope: targetUserId,
  });

  const reloadProfileSurface = useCallback(async () => {
    if (isRouteDrivenProfile) {
      const resolved = await resolveRouteProfile();
      const resolvedUserId = Number(resolved?.userId);
      if (resolved?.status !== "ready" || !Number.isFinite(resolvedUserId) || resolvedUserId <= 0) {
        return;
      }
      await loadProfile({ append: false, targetUserIdOverride: resolvedUserId });
      return;
    }
    await loadProfile({ append: false });
  }, [isRouteDrivenProfile, loadProfile, resolveRouteProfile]);

  useEffect(() => {
    if (!isRouteDrivenProfile) {
      setRouteProfileState(buildRouteProfileState());
      return;
    }
    void resolveRouteProfile();
  }, [isRouteDrivenProfile, resolveRouteProfile]);

  useEffect(() => {
    const handleContentCreated = (event) => {
      const payloadAuthorId = Number(event?.detail?.authorUserId || 0);
      if (!Number.isFinite(payloadAuthorId) || payloadAuthorId <= 0) return;
      if (payloadAuthorId !== Number(targetUserId)) return;
      resourceCache.invalidate(PROFILE_KEY(targetUserId), user?.id);
      void reloadProfileSurface();
    };

    window.addEventListener("rora:main-content-created", handleContentCreated);
    return () => window.removeEventListener("rora:main-content-created", handleContentCreated);
  }, [reloadProfileSurface, targetUserId]);

  const applyPolicyHintFromError = useCallback((rawPostId, errorMessage) => {
    const postId = String(rawPostId || "");
    if (!postId) return;
    const message = String(errorMessage || "").trim().toLowerCase();
    if (!message) return;

    setContentPolicyByPostId((prev) => {
      const current = prev[postId] || {};
      const next = { ...current };
      if (message.includes("likes disabled")) {
        next.allowLikes = false;
      }
      if (message.includes("comments disabled")) {
        next.allowComments = false;
      }
      if (message.includes("replies disabled for this tweet")) {
        next.replyPermission = "nobody";
      } else if (message.includes("only friends can reply")) {
        next.replyPermission = "friends";
      } else if (message.includes("only mentioned users can reply")) {
        next.replyPermission = "mentioned_only";
      }
      return { ...prev, [postId]: next };
    });
  }, []);

  const fetchContentPolicy = useCallback(async (rawPostId, { force = false } = {}) => {
    const postId = String(rawPostId || "");
    if (!postId) return null;

    if (!force && contentPolicyByPostId[postId]) {
      return contentPolicyByPostId[postId];
    }

    try {
      const res = await axios.get(`/rora/main/content/${postId}`);
      const row = res.data || {};
      const policy = row?.contentPolicy || {};
      const allowLikes = policy?.allowLikes !== false;
      const allowComments = policy?.allowComments !== false;
      const replyPermission = normalizeReplyPermission(policy?.replyPermission);
      const authorUserId = Number(row?.author?.userId);
      const mentions = Array.isArray(row?.mentions) ? row.mentions : [];
      const postType = String(row?.postType || "").toLowerCase() || "post";

      const nextPolicy = {
        allowLikes,
        allowComments,
        replyPermission,
        mentions,
        postType,
        authorUserId: Number.isFinite(authorUserId) ? authorUserId : null,
        fetchedAt: Date.now(),
      };

      if (!profileCountsModel.current()) return null;
      setContentPolicyByPostId((prev) => ({ ...prev, [postId]: nextPolicy }));
      return nextPolicy;
    } catch {
      return contentPolicyByPostId[postId] || null;
    }
  }, [contentPolicyByPostId, profileCountsModel]);

  const resolveCommentRestriction = useCallback((policyEntry = null, { postKind = "post", authorUserId = null } = {}) => {
    if (!policyEntry) return "";
    if (policyEntry.allowComments === false) return "Comments disabled";

    const kind = String(postKind || policyEntry.postType || "post").toLowerCase();
    if (kind !== "tweet") return "";

    const authorId = Number(authorUserId ?? policyEntry.authorUserId);
    const viewerId = Number(user?.id);
    if (Number.isFinite(authorId) && Number.isFinite(viewerId) && authorId === viewerId) {
      return "";
    }

    const permission = normalizeReplyPermission(policyEntry.replyPermission);
    if (permission === "nobody") return "Replies disabled for this tweet";

    if (permission === "friends") {
      if (Number.isFinite(authorId) && authorId === Number(targetUserId) && !isFriend) {
        return "Only friends can reply to this tweet";
      }
      return "";
    }

    if (permission === "mentioned_only") {
      const mentions = Array.isArray(policyEntry.mentions) ? policyEntry.mentions : [];
      const viewerUsername = normalizeHandle(user?.username || "").toLowerCase();
      const isMentioned = mentions.some((entry) => {
        const mentionedId = Number(entry?.userId);
        if (Number.isFinite(viewerId) && Number.isFinite(mentionedId) && mentionedId === viewerId) {
          return true;
        }
        const mentionedUsername = normalizeHandle(entry?.username || "").toLowerCase();
        return !!viewerUsername && mentionedUsername === viewerUsername;
      });
      if (!isMentioned) return "Only mentioned users can reply to this tweet";
    }

    return "";
  }, [isFriend, targetUserId, user?.id, user?.username]);

  const resolvePolicyUiState = useCallback((rawPostId, { postKind = "post", authorUserId = null } = {}) => {
    const postId = String(rawPostId || "");
    if (!postId) return { likeDisabled: false, commentDisabled: false, commentReason: "" };
    const policyEntry = contentPolicyByPostId[postId] || null;
    const likeDisabled = policyEntry?.allowLikes === false;
    const commentReason = resolveCommentRestriction(policyEntry, { postKind, authorUserId });
    return {
      likeDisabled,
      commentDisabled: !!commentReason,
      commentReason,
    };
  }, [contentPolicyByPostId, resolveCommentRestriction]);

  const canOpenActorProfile = useCallback((actor = {}) => {
    const actorId = Number(actor?.userId);
    if (!Number.isFinite(actorId)) return false;
    if (actorId === Number(targetUserId)) return true;
    const visibility = String(actor?.profileVisibility || "public").toLowerCase();
    return visibility !== "private";
  }, [targetUserId]);

  const openActorProfile = useCallback((actor = {}) => {
    if (!canOpenActorProfile(actor)) return;
    const actorUsername = normalizeHandle(actor?.username || "");
    if (actorUsername) {
      openProfileByUsername(actorUsername);
      return;
    }
    const actorId = Number(actor?.userId);
    if (!Number.isFinite(actorId)) return;
    openProfileForUser(actorId);
  }, [canOpenActorProfile, openProfileByUsername, openProfileForUser]);

  const canOpenCommentActorProfile = useCallback((actor = {}) => {
    const actorId = Number(actor?.userId);
    if (!Number.isFinite(actorId) || actorId <= 0) return false;
    if (actorId === Number(user?.id)) return true;
    return viewerFriendIdSet.has(actorId);
  }, [user?.id, viewerFriendIdSet]);

  const openCommentActorProfile = useCallback((actor = {}) => {
    if (!canOpenCommentActorProfile(actor)) return;
    const actorUsername = normalizeHandle(actor?.username || "");
    if (actorUsername) {
      openProfileByUsername(actorUsername);
      return;
    }
    const actorId = Number(actor?.userId);
    if (!Number.isFinite(actorId) || actorId <= 0) return;
    openProfileForUser(actorId);
  }, [canOpenCommentActorProfile, openProfileByUsername, openProfileForUser]);

  const openFriendPost = useCallback((friendId, postId, postType) => {
    const parsedFriendId = Number(friendId);
    const postKey = String(postId || "").trim();
    if (!Number.isFinite(parsedFriendId) || parsedFriendId <= 0 || !postKey) return;

    const entityType = String(postType || "").toLowerCase() === "tweet" ? "tweet" : "post";

    pushInboxFocusIntent({
      surface: "profile",
      profileUserId: parsedFriendId,
      mode: "content",
      navTarget: {
        route: "profile",
        userId: parsedFriendId,
        postId: postKey,
        postType: entityType,
        view: "content",
      },
      focusTarget: {
        surface: "profile",
        entityType,
        entityId: postKey,
        action: "highlight",
        view: "content",
      },
    });

    const profileSearch = entityType === "post" ? `?post=${encodeURIComponent(postKey)}` : "";
    openProfileForUser(parsedFriendId, profileSearch ? { search: profileSearch } : undefined);
  }, [openProfileForUser, pushInboxFocusIntent]);

  const loadFriendRequestState = useCallback(async () => {
    if (!user?.id || isSelf || isFriend) return;
    const receiverUsername = String(profile?.core?.username || "").trim();
    if (!receiverUsername) return;

    try {
      const senderId = Number(user.id);
      const [requestsRes, outgoingRes] = await Promise.all([
        axios.get("/rora/main/inbox", { params: { limit: 40, filter: "requests" } }),
        axios.get("/rora/main/previousFrndReq", { params: { reciverU: receiverUsername, senderId } }),
      ]);

      const normalizeStatus = (value) => String(value || "").toLowerCase();
      const incomingRequest = (requestsRes.data?.events || []).find((row) => (
        String(row?.event_type || "").toLowerCase() === "friend_request_received"
        && String(row?.status || "").toLowerCase() === "actionable"
        && Number(row?.actor_id) === Number(targetUserId)
      ));
      const pendingOutgoing = (outgoingRes.data?.previousReq || []).some((row) => (
        String(row?.type || "").toLowerCase() === "friend_request"
        && !["accepted", "rejected", "removed"].includes(normalizeStatus(row?.friend_status))
      ));

      if (incomingRequest) {
        setFriendRequestState("incoming");
        return;
      }
      if (pendingOutgoing) {
        setFriendRequestState("sent");
        return;
      }
      setFriendRequestState("idle");
    } catch {
      setFriendRequestState("idle");
    }
  }, [isFriend, isSelf, profile?.core?.username, targetUserId, user?.id]);

  const sendFriendRequest = useCallback(async () => {
    if (guardGuestProfileInteraction()) return;
    const receiverUsername = String(profile?.core?.username || "").trim();
    if (!receiverUsername || !user?.id || friendActionBusy) return;
    setFriendActionBusy(true);
    setFriendActionError("");
    try {
      const notification = {
        sender: user.id,
        senderU: user.username,
        senderPfp: user.pfp,
        reciver: receiverUsername,
        type: "friend_request",
      };
      await axios.post("/rora/main/notifications", { notification });
      setFriendRequestState("sent");
      toast.success("Friend request sent!");
      // "Add a friend" is one of the first steps; let it tick (and celebrate) now.
      announceFirstStepProgress();
    } catch (err) {
      const msg = err?.response?.data?.message || "Failed to send friend request.";
      setFriendActionError(msg);
    } finally {
      setFriendActionBusy(false);
    }
  }, [friendActionBusy, guardGuestProfileInteraction, profile?.core?.username, user?.id, user?.pfp, user?.username]);

  const unsendFriendRequest = useCallback(async () => {
    if (guardGuestProfileInteraction()) return;
    const receiverUsername = String(profile?.core?.username || "").trim();
    if (!receiverUsername || !user?.id || friendActionBusy) return;
    setFriendActionBusy(true);
    setFriendActionError("");
    try {
      await axios.post("/rora/main/friend-request/cancel", { receiverUsername });
      setFriendRequestState("idle");
      toast.success("Friend request cancelled.");
    } catch (err) {
      const msg = err?.response?.data?.message || "Failed to unsend friend request.";
      setFriendActionError(msg);
    } finally {
      setFriendActionBusy(false);
    }
  }, [friendActionBusy, guardGuestProfileInteraction, profile?.core?.username, user?.id]);

  const acceptIncomingFriendRequest = useCallback(async () => {
    if (guardGuestProfileInteraction()) return;
    if (!user?.id || !Number.isFinite(targetUserId) || friendActionBusy) return;
    setFriendActionBusy(true);
    setFriendActionError("");
    try {
      const pendingRes = await axios.get("/rora/main/inbox", { params: { limit: 40, filter: "requests" } });
      const pending = (pendingRes.data?.events || []).find((row) => (
        String(row?.event_type || "").toLowerCase() === "friend_request_received"
        && String(row?.status || "").toLowerCase() === "actionable"
        && Number(row?.actor_id) === Number(targetUserId)
      ));
      if (!pending?.id) {
        setFriendRequestState("idle");
        throw new Error("No pending friend request.");
      }

      await axios.post("/rora/main/inbox/action", {
        eventId: pending.id,
        action: "accept",
      });
      setFriendRequestState("friends");
      // Release 2.2.17 (owner item 23): friend request outcomes confirm in the Rora island.
      confirmRora("Friend request accepted");
      await loadViewerFriendIds();
      await reloadProfileSurface();
    } catch (err) {
      const fallbackMessage = err?.message === "No pending friend request."
        ? "No pending friend request was found."
        : "Failed to accept friend request.";
      setFriendActionError(err?.response?.data?.message || fallbackMessage);
    } finally {
      setFriendActionBusy(false);
    }
  }, [friendActionBusy, guardGuestProfileInteraction, loadViewerFriendIds, reloadProfileSurface, targetUserId, user?.id]);

  const rejectIncomingFriendRequest = useCallback(async () => {
    if (guardGuestProfileInteraction()) return;
    if (!user?.id || !Number.isFinite(targetUserId) || friendActionBusy) return;
    setFriendActionBusy(true);
    setFriendActionError("");
    try {
      const pendingRes = await axios.get("/rora/main/inbox", { params: { limit: 40, filter: "requests" } });
      const pending = (pendingRes.data?.events || []).find((row) => (
        String(row?.event_type || "").toLowerCase() === "friend_request_received"
        && String(row?.status || "").toLowerCase() === "actionable"
        && Number(row?.actor_id) === Number(targetUserId)
      ));
      if (!pending?.id) {
        setFriendRequestState("idle");
        throw new Error("No pending friend request.");
      }

      await axios.post("/rora/main/inbox/action", {
        eventId: pending.id,
        action: "reject",
      });
      setFriendRequestState("idle");
      confirmRora("Friend request declined");
      await reloadProfileSurface();
    } catch (err) {
      const fallbackMessage = err?.message === "No pending friend request."
        ? "No pending friend request was found."
        : "Failed to reject friend request.";
      setFriendActionError(err?.response?.data?.message || fallbackMessage);
    } finally {
      setFriendActionBusy(false);
    }
  }, [friendActionBusy, guardGuestProfileInteraction, reloadProfileSurface, targetUserId, user?.id]);

  const unfriendProfileUser = useCallback(async () => {
    if (guardGuestProfileInteraction()) return;
    if (friendActionBusy || !profile?.core?.username || !user?.id) return;
    const confirmed = window.confirm(`Unfriend ${profile.core.name || profile.core.username}?`);
    if (!confirmed) return;
    setFriendActionBusy(true);
    setFriendActionError("");
    try {
      await axios.post("/rora/main/remove", {
        friendUsername: profile.core.username,
        id: user.id,
      });
      setFriendMenuOpen(false);
      await loadViewerFriendIds();
      await reloadProfileSurface();
      const visibility = String(profile?.core?.profileVisibility || "public").toLowerCase();
      if (visibility === "private") {
        void openOwnProfile();
      }
    } catch (err) {
      setFriendActionError(err?.response?.data?.message || "Failed to unfriend.");
    } finally {
      setFriendActionBusy(false);
    }
  }, [friendActionBusy, guardGuestProfileInteraction, loadViewerFriendIds, openOwnProfile, profile?.core?.name, profile?.core?.profileVisibility, profile?.core?.username, reloadProfileSurface, user?.id]);

  // Both open the ONE platform modal rather than a profile-local dialog, so
  // the consequences a user reads here are the same words they read in a DM
  // header or in Settings.
  const profileDisplayName = String(profile?.core?.name || profile?.core?.username || "User");

  const blockProfileUser = useCallback(async () => {
    if (guardGuestProfileInteraction()) return;
    if (!Number.isFinite(targetUserId)) return;
    setFriendMenuOpen(false);
    const result = await openBlock({
      id: targetUserId,
      username: profile?.core?.username,
      name: profileDisplayName,
    });
    // A block severs the friendship server-side, so the profile the viewer is
    // standing on has changed underneath them.
    if (result?.action === "block" || result?.action === "cleared") {
      await loadViewerFriendIds();
      reloadProfileSurface();
    }
  }, [guardGuestProfileInteraction, loadViewerFriendIds, openBlock, profile?.core?.username, profileDisplayName, reloadProfileSurface, targetUserId]);

  const reportProfileUser = useCallback(async () => {
    if (guardGuestProfileInteraction()) return;
    if (!Number.isFinite(targetUserId)) return;
    setFriendMenuOpen(false);
    await openReport({
      subjectType: REPORT_SUBJECT_TYPES.USER,
      subjectId: targetUserId,
      userId: targetUserId,
      originArchitecture: "main",
      displayName: profile?.core?.username || profileDisplayName,
      username: profile?.core?.username,
    });
  }, [guardGuestProfileInteraction, openReport, profile?.core?.username, profileDisplayName, targetUserId]);

  const openDmWithProfileUser = useCallback(async () => {
    if (guardGuestProfileInteraction()) return;
    if (!isFriend || !Number.isFinite(targetUserId) || dmActionBusy) return;
    setDmActionBusy(true);
    try {
      let threadId = dmThreadState.threadId ? String(dmThreadState.threadId) : "";
      if (!threadId) {
        const res = await axios.post("/rora/main/messages/thread", {
          kind: "dm",
          targetUserId,
        });
        threadId = String(res.data?.thread?.id || "");
      }

      if (threadId) {
        setDmThreadState({ loading: false, hasThread: true, threadId });
        try {
          sessionStorage.setItem("main.messages.openThreadId", threadId);
        } catch {
          // ignore storage failures
        }
      }

      navigate("/main/messages");
    } catch {
      // If thread bootstrap fails, user stays on profile.
    } finally {
      setDmActionBusy(false);
    }
  }, [dmActionBusy, dmThreadState.threadId, guardGuestProfileInteraction, isFriend, navigate, targetUserId]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    if (isSelf) {
      setFriendRequestState("idle");
      return;
    }
    if (isFriend) {
      setFriendRequestState("friends");
      return;
    }
    loadFriendRequestState();
  }, [isFriend, isSelf, loadFriendRequestState, targetUserId]);

  useEffect(() => {
    if (!isFriend) {
      setFriendMenuOpen(false);
    }
  }, [isFriend, targetUserId]);

  useEffect(() => {
    let cancelled = false;
    if (isSelf || !isFriend || !Number.isFinite(targetUserId)) {
      setDmThreadState({ loading: false, hasThread: false, threadId: null });
      return undefined;
    }

    setDmThreadState((prev) => ({ ...prev, loading: true }));
    axios.get("/rora/main/messages/threads")
      .then((res) => {
        if (cancelled) return;
        const rows = Array.isArray(res.data?.threads) ? res.data.threads : [];
        const match = rows.find((row) => (
          String(row?.kind || "").toLowerCase() === "dm"
          && Number(row?.counterpart?.id) === Number(targetUserId)
        ));
        setDmThreadState({
          loading: false,
          hasThread: !!match,
          threadId: match?.id || null,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setDmThreadState({ loading: false, hasThread: false, threadId: null });
      });

    return () => {
      cancelled = true;
    };
  }, [isFriend, isSelf, targetUserId]);

  useEffect(() => {
    if (isSelf || isFriend || friendRequestState !== "sent") return undefined;
    const timer = setInterval(() => {
      loadFriendRequestState();
    }, 15000);
    return () => clearInterval(timer);
  }, [friendRequestState, isFriend, isSelf, loadFriendRequestState]);

  // ── Profile reset: fires when targetUserId changes ──
  useEffect(() => {
    // Sheets belong to the profile they opened on. Opening a friend from your
    // Friends sheet used to land on their profile with the sheet still open,
    // now titled "Mutual Friends", so it looked like it opened by itself.
    setPhoneFriendsOpen(false);
    setPhoneActionsOpen(false);
    setMode("content");
    setFriendsPanelMode("friends");
    setFriendsCollapsedBeforePosts(true);
    setFocusedPostId(null);
    setFocusedPostSource("content");
    setFriendsCollapsed(true);
    setPostMediaIndexByPostId({});
    focusedCarouselViewportRefs.current = {};
    setPostBaselineAspectByPostId({});
    setPostInteractionsById({});
    setLoadingPostInteractionsById({});
    setContentPolicyByPostId({});
    setPostLikeCountOverrideById({});
    setViewerLikedOverrideByPostId({});
    setLikesExpandedByPostId({});
    setLikesSearchByPostId({});
    setCommentsExpandedByPostId({});
    setRepliesExpandedByCommentKey({});
    setNewCommentOpenByPostId({});
    setNewCommentDraftByPostId({});
    setReplyDraftByCommentKey({});
    setReplyOpenByCommentKey({});
    setSubmittingCommentByPostId({});
    setSubmittingReplyByCommentKey({});
    setFriendRequestState("idle");
    setFriendActionBusy(false);
    setFriendActionError("");
    setFriendMenuOpen(false);
    setDeleteSelectionMode(false);
    setDeleteSelectedIds([]);
    setDeleteConfirmOpen(false);
    setDeletePendingTarget(null);
    setDeleteBusy(false);
    setDmThreadState({ loading: false, hasThread: false, threadId: null });
    setDmActionBusy(false);
    setHighlightedPostKey("");
    setHighlightedCommentKey("");
    if (deleteLongPressRef.current?.timer) {
      clearTimeout(deleteLongPressRef.current.timer);
    }
    deleteLongPressRef.current = {
      postKey: "",
      timer: null,
      fired: false,
      x: 0,
      y: 0,
    };
    fetchedPostInteractionsRef.current = new Set();
    handledInboxFocusTokensRef.current.clear();
    if (canLoadAggregatedProfile && Number.isFinite(targetUserId)) {
      void loadProfile({ append: false });
    }
  }, [canLoadAggregatedProfile, loadProfile, targetUserId]);

  // ── Deep-link intent: opens panel for posts, scrolls for tweets ──
  // Fires when inboxFocusIntent changes. When it becomes null (cleared),
  // the early return prevents undoing the panel state.
  useEffect(() => {
    if (!inboxFocusIntent) return;
    if (String(inboxFocusIntent?.surface || "").toLowerCase() !== "profile") return;
    if (Number(inboxFocusIntent?.profileUserId) !== Number(targetUserId)) return;

    const focusTarget = inboxFocusIntent?.focusTarget || {};
    const navTarget = inboxFocusIntent?.navTarget || {};
    const focusEntityType = String(focusTarget?.entityType || "").toLowerCase();
    const postKey = firstTextId(
      focusTarget?.entityId, navTarget?.postId, navTarget?.post_id,
      navTarget?.parentId, navTarget?.parent_id,
    );
    const isPostFocus = focusEntityType !== "tweet" && (
      focusEntityType === "post" || focusEntityType === "comment" || focusEntityType === ""
    );

    if (postKey && isPostFocus) {
      // Media post → open friends panel to showcase it
      setFriendsCollapsedBeforePosts(true);
      setFriendsCollapsed(false);
      setFriendsPanelMode("posts");
      setFocusedPostId(postKey);
      setFocusedPostSource("content");
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          streamWrapperRef.current?.scrollIntoView?.({ block: "start", behavior: "smooth" });
        });
      });
    }
    // Tweet path: panel stays at reset defaults (friends mode, collapsed) — no action needed
  }, [inboxFocusIntent, targetUserId]);

  const loadPostInteractions = useCallback(async (rawPostId, {
    force = false,
    likeCountHint = 0,
    forceLikeActorFetch = false,
  } = {}) => {
    if (isGuestProfileShareMode || !profileCountsModel.current()) return;
    const key = String(rawPostId || "");
    if (!key) return;
    if (!force && fetchedPostInteractionsRef.current.has(key)) return;
    if (force) fetchedPostInteractionsRef.current.delete(key);
    fetchedPostInteractionsRef.current.add(key);

    const read = profileCountsModel.beginActors(key);
    setLoadingPostInteractionsById((prev) => ({ ...prev, [key]: true }));
    try {
      const res = await axios.get(`/rora/main/content/${key}/interactions`);
      if (!profileCountsModel.canApplyActors(read)) return;
      const payload = Array.isArray(res.data?.interactions) ? res.data.interactions : (Array.isArray(res.data?.payload) ? res.data.payload : []);
      let normalized = normalizePostInteractions(payload, user?.id);

      if ((normalized.likes || []).length === 0 && (Number(likeCountHint || 0) > 0 || forceLikeActorFetch)) {
        try {
          const likesRes = await axios.get(`/rora/main/content/${key}/likes`);
          const likeActorsRaw = Array.isArray(likesRes.data?.likes) ? likesRes.data.likes : (Array.isArray(likesRes.data?.payload) ? likesRes.data.payload : []);
          if (likeActorsRaw.length > 0) {
            const dedupedLikeActors = [];
            const seen = new Set();
            for (const actor of likeActorsRaw) {
              const keyValue = actorKey(actor);
              if (!keyValue || seen.has(keyValue)) continue;
              seen.add(keyValue);
              dedupedLikeActors.push(actor);
            }
            const viewerId = Number(user?.id);
            const viewerHandle = normalizeHandle(user?.username || "").toLowerCase();
            const viewerLiked = dedupedLikeActors.some((actor) => {
              if (Number.isFinite(viewerId) && Number.isFinite(Number(actor?.userId)) && Number(actor.userId) === viewerId) return true;
              return normalizeHandle(actor?.username).toLowerCase() === viewerHandle;
            });
            normalized = {
              ...normalized,
              likes: dedupedLikeActors,
              viewerLiked: normalized.viewerLiked || viewerLiked,
            };
          }
        } catch {
          // Fallback to count-based summary when liker actors are not available.
        }
      }

      if (!profileCountsModel.canApplyActors(read)) return;
      setPostInteractionsById((prev) => ({
        ...prev,
        [key]: normalized,
      }));
      if (normalized.viewerLiked) {
        setPersistedLike(key, true);
      }
    } catch (error) {
      if (profileCountsModel.latestActors(read)) {
        fetchedPostInteractionsRef.current.delete(key);
        // Keep the existing denial clearing; transient read failure is not zero.
        if ([401, 403, 404].includes(error?.response?.status)) {
          setPostInteractionsById((prev) => ({ ...prev, [key]: normalizePostInteractions([], user?.id) }));
        }
      }
    } finally {
      if (profileCountsModel.latestActors(read)) setLoadingPostInteractionsById((prev) => ({ ...prev, [key]: false }));
    }
  }, [profileCountsModel, isGuestProfileShareMode, setPersistedLike, user?.id, user?.username]);

  // Scroll / highlight / pagination for deep-link focus.
  // Panel state is already set by the reset effect above — this effect only
  // handles scroll-into-view, highlight flash, comment expansion, and
  // clearing the intent after processing.
  useEffect(() => {
    if (!inboxFocusIntent) return;
    if (String(inboxFocusIntent?.surface || "").toLowerCase() !== "profile") return;
    if (Number(inboxFocusIntent?.profileUserId) !== Number(targetUserId)) return;

    const token = String(inboxFocusIntent?.token || "");
    if (token && handledInboxFocusTokensRef.current.has(token)) return;
    if (token) handledInboxFocusTokensRef.current.add(token);

    const navTarget = inboxFocusIntent?.navTarget || {};
    const focusTarget = inboxFocusIntent?.focusTarget || {};
    const focusEntityType = String(focusTarget?.entityType || "").toLowerCase();
    const isVerseFocus = focusEntityType === "verse_post" || focusEntityType === "verse";
    const versePostKey = isVerseFocus
      ? firstTextId(focusTarget?.entityId, navTarget?.verseId, navTarget?.verse_id)
      : "";
    const postKey = firstTextId(
      isVerseFocus ? null : focusTarget?.entityId, navTarget?.postId, navTarget?.post_id,
      navTarget?.parentId, navTarget?.parent_id,
    );
    const focusCommentId = firstTextId(
      focusTarget?.focusCommentId, navTarget?.commentId, navTarget?.comment_id,
    );
    const focusParentCommentId = firstTextId(focusTarget?.focusParentCommentId);
    const viewHint = String(focusTarget?.view || navTarget?.view || "").toLowerCase();
    const isTweetFocus = focusEntityType === "tweet";
    const isPostFocus = !isTweetFocus && (
      focusEntityType === "post" || focusEntityType === "comment" || focusEntityType === ""
    );

    // Load interactions for the target post
    if (postKey) loadPostInteractions(postKey);

    // Expand comments/replies if requested
    if (postKey && (focusCommentId || viewHint === "comments" || viewHint === "replies")) {
      setCommentsExpandedByPostId((prev) => ({ ...prev, [postKey]: true }));
      const replyParentId = focusParentCommentId || (viewHint === "replies" ? focusCommentId : "");
      if (replyParentId) {
        setRepliesExpandedByCommentKey((prev) => ({
          ...prev, [`${postKey}:${replyParentId}`]: true,
        }));
      }
    }

    // Highlight flash
    const nextHighlightedPost = isPostFocus ? (postKey || "") : "";
    const nextHighlightedComment = focusCommentId && postKey ? `${postKey}:${focusCommentId}` : "";
    if (nextHighlightedPost) setHighlightedPostKey(nextHighlightedPost);
    if (nextHighlightedComment) setHighlightedCommentKey(nextHighlightedComment);

    // Scroll to target (with pagination retry)
    const scrollTargetKey = versePostKey || postKey || "";
    let attempts = 0;
    let interval = null;
    let cancelled = false;

    const tryScrollToTarget = () => {
      if (isVerseFocus) {
        const node = document.querySelector(profileVerseSelector(versePostKey));
        if (!node) return false;
        node.classList.add("is-deep-link-focus");
        node.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
        return true;
      }
      const sel = postKeySelector(scrollTargetKey);
      const focusedShell = document.querySelector(".main-profile-stream-shell.is-focused-posts");
      if (isPostFocus && !nextHighlightedComment && (isPhone || isTabletProfileLayout) && !focusedShell) {
        return false;
      }
      let node = null;
      if (nextHighlightedComment) {
        node = sel && focusedShell ? focusedShell.querySelector(`${sel} [data-comment-id="${focusCommentId}"]`) : null;
        if (!node) node = sel ? document.querySelector(`${sel} [data-comment-id="${focusCommentId}"]`) : null;
        if (!node) node = document.querySelector(`[data-comment-id="${focusCommentId}"]`);
      }
      if (!node && sel && focusedShell) node = focusedShell.querySelector(sel);
      if (!node && sel) node = document.querySelector(sel);
      if (!node) return false;
      if (focusedShell && focusedShell.contains(node) && isPostFocus && !nextHighlightedComment) {
        focusedShell.scrollIntoView({ behavior: "smooth", block: "start", inline: "nearest" });
        window.requestAnimationFrame(() => {
          node.scrollIntoView({ behavior: "smooth", block: "start", inline: "nearest" });
        });
        return true;
      }
      node.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      return true;
    };

    const startScrollAttempts = () => {
      interval = window.setInterval(() => {
        attempts += 1;
        if (tryScrollToTarget() || attempts >= 16) {
          if (interval) window.clearInterval(interval);
          interval = null;
        }
      }, 110);
    };

    const ensureFocusTargetLoaded = async () => {
      if (!scrollTargetKey) return;
      let guard = 0;
      while (!cancelled && guard < 18) {
        const sel = isVerseFocus
          ? profileVerseSelector(versePostKey)
          : postKeySelector(scrollTargetKey);
        if (sel && document.querySelector(sel)) break;
        const cursor = profileRef.current?.content?.nextCursor;
        if (!cursor) break;
        await loadProfile({ append: true, appendMode: "content", contentBefore: cursor });
        guard += 1;
      }
    };

    (async () => {
      if ((isVerseFocus || isTweetFocus || isPostFocus) && scrollTargetKey) {
        await ensureFocusTargetLoaded();
      }
      if (cancelled) return;
      startScrollAttempts();
    })();

    const clearFlash = window.setTimeout(() => {
      if (nextHighlightedPost) setHighlightedPostKey((p) => (p === nextHighlightedPost ? "" : p));
      if (nextHighlightedComment) setHighlightedCommentKey((p) => (p === nextHighlightedComment ? "" : p));
      if (isVerseFocus) {
        document.querySelector(profileVerseSelector(versePostKey))?.classList.remove("is-deep-link-focus");
      }
    }, 2400);

    // Clear intent after processing
    const clearTimer = window.setTimeout(() => clearInboxFocusIntent(), 0);

    return () => {
      cancelled = true;
      if (interval) window.clearInterval(interval);
      if (isVerseFocus) {
        document.querySelector(profileVerseSelector(versePostKey))?.classList.remove("is-deep-link-focus");
      }
      window.clearTimeout(clearFlash);
      window.clearTimeout(clearTimer);
    };
  }, [
    clearInboxFocusIntent,
    inboxFocusIntent,
    isPhone,
    isTabletProfileLayout,
    loadProfile,
    loadPostInteractions,
    targetUserId,
  ]);

  // A Verse preview is a temporary detour from this stream. Restore both the
  // scroll container and the originating card's viewport offset when the user
  // exits preview, including cards reached through profile pagination.
  useEffect(() => {
    const intent = location.state?.profilePreviewReturn;
    const token = String(intent?.token || "").trim();
    const verseId = String(intent?.verseId || "").trim();
    if (!token || !verseId || loading || mode !== "content") return undefined;
    if (handledPreviewReturnTokensRef.current.has(token)) return undefined;

    let cancelled = false;
    const waitForPaint = () => new Promise((resolve) => window.setTimeout(resolve, 90));

    const restorePreviewOrigin = async () => {
      let node = document.querySelector(profileVerseSelector(verseId));
      let guard = 0;

      while (!cancelled && !node && guard < 18) {
        const cursor = profileRef.current?.content?.nextCursor;
        if (!cursor) break;
        await loadProfile({ append: true, appendMode: "content", contentBefore: cursor });
        await waitForPaint();
        node = document.querySelector(profileVerseSelector(verseId));
        guard += 1;
      }

      if (cancelled) return;
      const scrollContainer = node?.closest?.(".main-profile-stream-shell")
        || node?.closest?.(".main-profile-content-panel")
        || document.querySelector(".main-profile-stream-shell")
        || document.querySelector(".main-profile-content-panel");
      if (!scrollContainer) return;

      if (scrollContainer.matches?.(".main-profile-stream-shell")) {
        profileTabsRef.current?.scrollIntoView?.({ behavior: "auto", block: "start" });
        let activationGuard = 0;
        while (!cancelled && !scrollContainer.classList.contains("is-scroll-active") && activationGuard < 12) {
          await waitForPaint();
          activationGuard += 1;
        }
      }

      const savedScrollTop = intent?.scrollTop == null ? null : Number(intent.scrollTop);
      if (Number.isFinite(savedScrollTop)) {
        scrollContainer.scrollTop = Math.max(0, savedScrollTop);
      } else if (node) {
        node.scrollIntoView({ behavior: "auto", block: "center", inline: "nearest" });
      }

      await waitForPaint();
      if (cancelled) return;

      const savedCardOffset = intent?.cardOffset == null ? null : Number(intent.cardOffset);
      if (node && Number.isFinite(savedCardOffset)) {
        // Both offsets are layout pixels (the saved one is converted where it
        // is recorded), matching the scrollTop they correct.
        const currentOffset = toLayoutLength(node.getBoundingClientRect().top - scrollContainer.getBoundingClientRect().top);
        scrollContainer.scrollTop += currentOffset - savedCardOffset;
      }
      handledPreviewReturnTokensRef.current.add(token);
    };

    void restorePreviewOrigin();
    return () => {
      cancelled = true;
    };
  }, [loadProfile, loading, location.state?.profilePreviewReturn, mode]);

  const backgroundImage = normalizeImageSource(profile?.banner?.backgroundImage);
  // The banner paints as a CSS background on the shell, which a bundled
  // WebView cannot load from the API origin directly; resolve it through the
  // same protected-media path as every <img>. On the web this is the URL as-is.
  const bannerMedia = useProtectedMedia(backgroundImage);
  const connectionsBackground = normalizeImageSource(profile?.banner?.bannerPicture);
  const counts = profile?.publicCounts || {};
  const profileEditPreview = useMemo(() => ({
    pfp: profileEditPreviewUrls.pfp || profileEditDraft.pfpUrl || profile?.core?.profilePicture || "",
    banner: profileEditPreviewUrls.banner || profileEditDraft.bannerUrl || connectionsBackground || "",
    background: profileEditPreviewUrls.background || profileEditDraft.backgroundUrl || backgroundImage || "",
  }), [
    backgroundImage,
    connectionsBackground,
    profile?.core?.profilePicture,
    profileEditDraft.backgroundUrl,
    profileEditDraft.bannerUrl,
    profileEditDraft.pfpUrl,
    profileEditPreviewUrls.background,
    profileEditPreviewUrls.banner,
    profileEditPreviewUrls.pfp,
  ]);
  const profileEditHasChanges = useMemo(() => {
    if (profileEditFiles.pfp || profileEditFiles.banner || profileEditFiles.background) return true;
    const normalize = (value) => String(value || "").trim();
    return (
      normalize(profileEditDraft.pfpUrl) !== normalize(profileEditBaseline.pfpUrl)
      || normalize(profileEditDraft.bannerUrl) !== normalize(profileEditBaseline.bannerUrl)
      || normalize(profileEditDraft.backgroundUrl) !== normalize(profileEditBaseline.backgroundUrl)
    );
  }, [
    profileEditBaseline.backgroundUrl,
    profileEditBaseline.bannerUrl,
    profileEditBaseline.pfpUrl,
    profileEditDraft.backgroundUrl,
    profileEditDraft.bannerUrl,
    profileEditDraft.pfpUrl,
    profileEditFiles,
  ]);

  const cleanupEditSheetMouseDrag = useCallback(() => {
    if (!editSheetMouseCleanupRef.current) return;
    editSheetMouseCleanupRef.current();
    editSheetMouseCleanupRef.current = null;
  }, []);

  const finishProfileEditOverlayClose = useCallback(() => {
    profileSaveEpoch.current++;
    cleanupEditSheetMouseDrag();
    if (editSheetCloseTimerRef.current) {
      clearTimeout(editSheetCloseTimerRef.current);
      editSheetCloseTimerRef.current = null;
    }
    setProfileEditOpen(false);
    setProfileEditClosing(false);
    setProfileEditSaving(false);
    setProfileEditDragField("");
    setEditSheetDragY(0);
    editSheetDragRef.current = null;
    setProfileEditFiles({ pfp: null, banner: null, background: null });
    setProfileEditPreviewUrls((prev) => {
      for (const url of Object.values(prev || {})) {
        const value = String(url || "");
        if (!value.startsWith("blob:")) continue;
        try { URL.revokeObjectURL(value); } catch { /* no-op */ }
      }
      return { pfp: "", banner: "", background: "" };
    });
  }, [cleanupEditSheetMouseDrag]);

  const closeProfileEditOverlay = useCallback(({ immediate = false } = {}) => {
    cleanupEditSheetMouseDrag();
    if (editSheetCloseTimerRef.current) {
      clearTimeout(editSheetCloseTimerRef.current);
      editSheetCloseTimerRef.current = null;
    }

    setEditSheetDragY(0);
    editSheetDragRef.current = null;

    if (immediate || !isPhone) {
      finishProfileEditOverlayClose();
      return;
    }

    setProfileEditClosing(true);
    editSheetCloseTimerRef.current = setTimeout(() => {
      finishProfileEditOverlayClose();
    }, PROFILE_EDIT_CLOSE_MS);
  }, [cleanupEditSheetMouseDrag, finishProfileEditOverlayClose, isPhone]);

  useEffect(() => () => {
    cleanupEditSheetMouseDrag();
    if (editSheetCloseTimerRef.current) {
      clearTimeout(editSheetCloseTimerRef.current);
      editSheetCloseTimerRef.current = null;
    }
  }, [cleanupEditSheetMouseDrag]);

  // Drag-down-to-close for the phone edit sheet. Attached to the grab handle +
  // header only, so it never competes with scrolling the sheet body.
  const startEditSheetDrag = useCallback((clientY) => {
    if (profileEditSaving || profileEditClosing) return;
    const y = Number(clientY || 0);
    editSheetDragRef.current = { startY: y, lastY: y };
  }, [profileEditClosing, profileEditSaving]);

  const moveEditSheetDrag = useCallback((clientY) => {
    if (!editSheetDragRef.current || profileEditSaving || profileEditClosing) return;
    const y = Number(clientY || 0);
    editSheetDragRef.current.lastY = y;
    const delta = y - editSheetDragRef.current.startY;
    setEditSheetDragY(delta > 0 ? delta : delta * 0.16);
  }, [profileEditClosing, profileEditSaving]);

  const endEditSheetDrag = useCallback((clientY = null) => {
    if (!editSheetDragRef.current) return;
    const y = Number(clientY);
    if (Number.isFinite(y)) {
      editSheetDragRef.current.lastY = y;
    }
    const delta = editSheetDragRef.current.lastY - editSheetDragRef.current.startY;
    editSheetDragRef.current = null;
    setEditSheetDragY(0);
    if (delta > 96 && !profileEditSaving) closeProfileEditOverlay();
  }, [closeProfileEditOverlay, profileEditSaving]);

  const onEditSheetPointerStart = useCallback((event) => {
    if (!isPhone || profileEditSaving || profileEditClosing) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    startEditSheetDrag(event.clientY);
  }, [isPhone, profileEditClosing, profileEditSaving, startEditSheetDrag]);

  const onEditSheetPointerMove = useCallback((event) => {
    if (!editSheetDragRef.current) return;
    event.preventDefault();
    moveEditSheetDrag(event.clientY);
  }, [moveEditSheetDrag]);

  const onEditSheetPointerEnd = useCallback((event) => {
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
    endEditSheetDrag(event.clientY);
  }, [endEditSheetDrag]);

  const onEditSheetMouseStart = useCallback((event) => {
    if (!isPhone || profileEditSaving || profileEditClosing || event.button !== 0) return;
    event.preventDefault();
    cleanupEditSheetMouseDrag();
    startEditSheetDrag(event.clientY);

    let cleanup = () => {};
    const handleMove = (moveEvent) => {
      moveEvent.preventDefault();
      moveEditSheetDrag(moveEvent.clientY);
    };
    const handleUp = (upEvent) => {
      cleanup();
      endEditSheetDrag(upEvent.clientY);
    };

    cleanup = () => {
      document.removeEventListener("mousemove", handleMove);
      document.removeEventListener("mouseup", handleUp);
      editSheetMouseCleanupRef.current = null;
    };

    document.addEventListener("mousemove", handleMove);
    document.addEventListener("mouseup", handleUp, { once: true });
    editSheetMouseCleanupRef.current = cleanup;
  }, [
    cleanupEditSheetMouseDrag,
    endEditSheetDrag,
    isPhone,
    moveEditSheetDrag,
    profileEditClosing,
    profileEditSaving,
    startEditSheetDrag,
  ]);

  const openProfileEditOverlay = useCallback(() => {
    profileSaveEpoch.current++;
    setProfileSaveError('');
    const nextDraft = buildProfileVisualDraft(profile);
    setProfileEditDraft(nextDraft);
    setProfileEditBaseline(nextDraft);
    setProfileEditDragField("");
    setProfileEditClosing(false);
    setEditSheetDragY(0);
    cleanupEditSheetMouseDrag();
    editSheetDragRef.current = null;
    if (editSheetCloseTimerRef.current) {
      clearTimeout(editSheetCloseTimerRef.current);
      editSheetCloseTimerRef.current = null;
    }
    setProfileEditFiles({ pfp: null, banner: null, background: null });
    setProfileEditPreviewUrls((prev) => {
      for (const url of Object.values(prev || {})) {
        const value = String(url || "");
        if (!value.startsWith("blob:")) continue;
        try { URL.revokeObjectURL(value); } catch { /* no-op */ }
      }
      return { pfp: "", banner: "", background: "" };
    });
    setOwnerMenuOpen(false);
    setProfileEditOpen(true);
  }, [cleanupEditSheetMouseDrag, profile]);

  // "Edit my profile" from the first-steps list arrives as route state. Wait
  // for the person's own profile to be on screen, open the editor once, and
  // strip the token so a reload or a Back into this entry does not reopen it.
  const openProfileEditorToken = location.state?.openProfileEditor;
  useEffect(() => {
    if (!openProfileEditorToken || !isSelf || loading || !profile) return;
    openProfileEditOverlay();
    const { openProfileEditor: _consumed, ...rest } = location.state || {};
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: Object.keys(rest).length ? rest : null,
    });
    // Only a new token (on a loaded self profile) should open the editor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openProfileEditorToken, isSelf, loading, Boolean(profile)]);

  const heldProfile = useHeldText(user?.id, mainProfileHeldScope(user?.id), profileEditOpen && isSelf,
    () => reloadProfileSurface(), 'profile changes', { read: mainProfileHeldItems });
  useEffect(() => {
    const invalidate = () => { profileSaveEpoch.current++; };
    const retire = () => { invalidate(); setProfileSaveError(''); setProfileEditSaving(false); };
    const release = nativeSessionBoundary.onReset(retire);
    return () => { release(); invalidate(); };
  }, [user?.id]);
  // Release 2.2.17 (owner item 21): after a save, a new picture is first a pending slot that the media worker
  // publishes once its automatic check passes. Re-read on a short backoff while that check runs, load the published
  // pictures out of sight, then swap them in: the owner never refreshes by hand, and nothing blanks on the way.
  const [visualPreload, setVisualPreload] = useState(null);
  const profileNowRef = useRef(profile);
  useEffect(() => { profileNowRef.current = profile; }, [profile]);
  const mediaWatchRef = useRef(null);
  const stopProfileMediaWatch = useCallback(() => {
    const watch = mediaWatchRef.current;
    mediaWatchRef.current = null;
    if (watch) { clearTimeout(watch.timer); watch.release?.(); }
  }, []);
  // Keyed on the account, not on the profile on screen: a save re-resolves the route, and the owner may look at
  // another profile meanwhile. Only the owner's own profile ever takes the published pictures.
  useEffect(() => stopProfileMediaWatch, [stopProfileMediaWatch, user?.id]);
  const watchProfileMediaPublish = useCallback((pendingMedia) => {
    stopProfileMediaWatch();
    const ownerId = Number(user?.id);
    if (!isSelf || !Number.isFinite(ownerId) || ownerId <= 0 || !checkingProfileSlots(pendingMedia).length) return;
    const isOwn = (shown) => Number(shown?.core?.userId ?? shown?.core?.id) === ownerId;
    const generation = nativeSessionBoundary.capture();
    const watch = { startedAt: Date.now(), attempt: 0, timer: 0, release: null };
    mediaWatchRef.current = watch;
    const live = () => mediaWatchRef.current === watch && nativeSessionBoundary.current(generation);
    const schedule = () => {
      const delay = profileMediaRecheckDelay(watch.attempt++, Date.now() - watch.startedAt);
      if (delay === null) { if (mediaWatchRef.current === watch) mediaWatchRef.current = null; return; }
      watch.timer = setTimeout(async () => {
        if (!live()) return;
        let read = null;
        try {
          read = (await axios.get(`/rora/main/profile/${ownerId}`, { params: { contentLimit: 1, savedLimit: 1 } })).data || null;
        } catch { /* Offline or a hiccup: the next beat tries again. */ }
        if (!live()) return;
        if (read) {
          const urls = isOwn(profileNowRef.current) ? changedProfileVisuals(profileNowRef.current, read) : [];
          if (urls.length) {
            // Swap only once the new pictures have loaded (or after 10 s, whichever is first).
            await new Promise((resolve) => {
              const fallback = setTimeout(resolve, 10_000);
              watch.release = () => { clearTimeout(fallback); resolve(); };
              setVisualPreload({ urls, loaded: [], release: watch.release });
            });
            if (!live()) return;
          }
          const visualsBefore = isOwn(profileNowRef.current) ? ownVisuals(profileNowRef.current) : null;
          setProfile((previous) => (isOwn(previous) ? withPublishedProfileVisuals(previous, read) : previous));
          // A picture published after its check replaces the old one in every cache (list 03 A4).
          if (urls.length && visualsBefore) applyOwnIdentityChange(String(ownerId), visualsBefore, ownVisuals(read));
          if (urls.length && typeof refreshUser === "function") void refreshUser({ clearOnError: false });
          if (!checkingProfileSlots(read.pendingMedia).length) { mediaWatchRef.current = null; return; }
        }
        schedule();
      }, delay);
    };
    schedule();
  }, [isSelf, refreshUser, stopProfileMediaWatch, user?.id]);
  const markVisualLoaded = useCallback((url) => {
    setVisualPreload((current) => (!current || current.loaded.includes(url) ? current : { ...current, loaded: [...current.loaded, url] }));
  }, []);
  useEffect(() => {
    if (!visualPreload || visualPreload.loaded.length < visualPreload.urls.length) return undefined;
    visualPreload.release?.();
    // The visible pictures take the same loaded bytes; let them take over before the preloaders let go.
    const timer = setTimeout(() => setVisualPreload((current) => (current === visualPreload ? null : current)), 3000);
    return () => clearTimeout(timer);
  }, [visualPreload]);

  const saveProfileVisuals = useCallback(async () => {
    if (!isSelf || profileEditSaving || !user?.id || heldProfile.loading || heldProfile.error || heldProfile.items.length) return;

    setProfileEditSaving(true);
    setProfileSaveError('');
    // What every cache shows of us now, for the swap after the save (list 03 A4).
    const visualsBefore = ownVisuals(profile);
    const generation = nativeSessionBoundary.capture(), epoch = profileSaveEpoch.current;
    const current = () => nativeSessionBoundary.current(generation) && profileSaveEpoch.current === epoch
      && String(nativeSessionBoundary.account()) === String(user.id);
    try {
      const form = new FormData();
      form.append("user", JSON.stringify({
        id: Number(user.id),
        username: user.username || profile?.core?.username || "",
        name: user.name || profile?.core?.name || "",
      }));
      form.append("bio", normalizeBioText(profile?.core?.bio));
      form.append("pfpUrl", String(profileEditDraft.pfpUrl || "").trim());
      form.append("bannerUrl", String(profileEditDraft.bannerUrl || "").trim());
      form.append("backgroundUrl", String(profileEditDraft.backgroundUrl || "").trim());

      if (profileEditFiles.pfp) form.append("pfp", profileEditFiles.pfp);
      if (profileEditFiles.banner) form.append("banner", profileEditFiles.banner);
      if (profileEditFiles.background) form.append("background", profileEditFiles.background);

      const response = await axios.post("/rora/main/updateProfile", form, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });
      if (!current()) return;
      const held = mainProfileHeldReceipt(response, user.id, form, profileEditBaseline);
      if (held) { heldProfile.accept(held); return; }
      // Pictures still being checked: watch for them from here, whatever the editor does next.
      watchProfileMediaPublish(response?.data?.pendingMedia);

      if (typeof refreshUser === "function") {
        await refreshUser();
      }
      if (!current()) return;
      await reloadProfileSurface();
      if (!current()) return;
      // Our new pictures and name everywhere a cache still showed the old ones.
      const saved = resourceCache.data(user.id, PROFILE_KEY(Number(user.id)));
      if (saved) applyOwnIdentityChange(String(user.id), visualsBefore, ownVisuals(saved));
      toast.success("Profile visuals updated.");
      closeProfileEditOverlay();
      // "Make your profile yours" is one of the first steps.
      announceFirstStepProgress();
    } catch (err) {
      if (!current()) return;
      if (unusableFileError(err)) {
        setProfileSaveError(unusableFileMessage(err.response.data.code));
        // The API rejected the upload before changing the profile. Remove only
        // these local selections; retained profile URLs and text stay intact.
        for (const field of ['pfp', 'banner', 'background']) {
          if (profileEditFiles[field]) updateProfileEditFile(field, null);
        }
      } else {
        // 2.2.19h: one 5-second toast (ProfileSaveReview), not two: the server's own words when it answered.
        const said = err?.response?.data?.message;
        setProfileSaveError(said ? `${said} Your changes are kept.` : 'Couldn’t confirm the profile save. Your changes are kept.');
      }
    } finally {
      if (current()) setProfileEditSaving(false);
    }
  }, [
    closeProfileEditOverlay,
    heldProfile,
    profileEditBaseline,
    updateProfileEditFile,
    isSelf,
    profile?.core?.bio,
    profile?.core?.name,
    profile?.core?.username,
    profileEditDraft.backgroundUrl,
    profileEditDraft.bannerUrl,
    profileEditDraft.pfpUrl,
    profileEditFiles,
    profileEditSaving,
    refreshUser,
    reloadProfileSurface,
    user?.id,
    user?.name,
    user?.username,
    watchProfileMediaPublish,
  ]);
  const linkedPostId = new URLSearchParams(location.search).get('post') || '';
  const linkedPostKey = `${user?.id || ''}:${targetUserId}:${linkedPostId}:${location.state?.nativeLinkToken || ''}`;
  const [linkedPostRead, setLinkedPostRead] = useState(null);
  const resolvedProfileId = Number(profile?.core?.userId ?? profile?.core?.id);
  const linkedProfileReady = !loading && !error && resolvedProfileId === targetUserId
    && (!isRouteDrivenProfile || (routeProfileState.status === 'ready'
      && routeProfileState.username?.toLowerCase() === routeUsername.toLowerCase()));
  useEffect(() => {
    if (!linkedPostId || !linkedProfileReady) return undefined;
    const controller = new AbortController();
    setLinkedPostRead({ key: linkedPostKey, status: 'loading' });
    if (isGuestProfileShareMode || !user?.id) {
      setLinkedPostRead({ key: linkedPostKey, status: 'error', error: 'Sign in to open this post.' });
      return undefined;
    }
    void readLinkedMainPost({ get: axios.get, profileUserId: targetUserId, postId: linkedPostId, signal: controller.signal })
      .then(row => { if (!controller.signal.aborted) setLinkedPostRead({ key: linkedPostKey, status: 'ready', row }); })
      .catch(failure => { if (!controller.signal.aborted) setLinkedPostRead({ key: linkedPostKey, status: 'error', error: linkedMainPostError(failure) }); });
    return () => controller.abort();
  }, [linkedPostId, linkedPostKey, linkedProfileReady, isGuestProfileShareMode, user?.id, targetUserId]);
  const currentLinkedPost = linkedPostRead?.key === linkedPostKey && linkedProfileReady ? linkedPostRead : null;
  const linkedPostRows = useMemo(() => currentLinkedPost?.status === 'ready'
    ? normalizeContentTimelineItems([currentLinkedPost.row], profile?.core || {}) : [], [currentLinkedPost, profile?.core]);
  const contentItems = useMemo(() => profile?.content?.items || [], [profile?.content?.items]);
  const savedItems = useMemo(() => profile?.savedContent?.items || [], [profile?.savedContent?.items]);
  const contentTimelineItems = useMemo(
    () => normalizeContentTimelineItems(contentItems, profile?.core || {}),
    [contentItems, profile?.core]
  );
  const savedTimelineItems = useMemo(
    () => normalizeSavedTimelineItems(savedItems, profile?.core || {}),
    [savedItems, profile?.core]
  );
  const profileCountItems = useMemo(() => mode === 'saved' ? savedTimelineItems
    : [...linkedPostRows, ...(profile?.content?.contentModel === 'profile_verse_library_v1' ? [] : contentTimelineItems)],
    [mode, savedTimelineItems, contentTimelineItems, linkedPostRows, profile?.content?.contentModel]);
  const profileCountIdsByKey = useMemo(() => new Map(profileCountItems.map(item => [String(item.rawPostId || item.id), item.countPostId])), [profileCountItems]);
  const beginProfileCount = useCallback((key, field) => {
    const item = profileCountItems.find(row => String(row.rawPostId || row.id) === String(key));
    const id = mainPostCountId(key); // The existing mutation endpoint owns this Main post ID.
    const fallback = profilePostCounts[id]?.[field] ?? (field === 'likeCount' ? postLikeCountOverrideById[key] : undefined) ?? item?.[field];
    return profileCountsModel.begin(id, field, fallback);
  }, [profileCountItems, profileCountsModel, profilePostCounts, postLikeCountOverrideById]);
  useVisiblePostCounts({ rootRef: streamWrapperRef, accountId: user?.id, scopeKey: targetUserId,
    enabled: POST_COUNTS_RELEASE.enabled && !isGuestProfileShareMode && !loading && resolvedProfileId === targetUserId,
    capture: profileCountsModel.capture, apply: profileCountsModel.apply });
  const contentTimeline = useMemo(
    () => buildTimelineGroups(contentTimelineItems),
    [contentTimelineItems]
  );
  const savedTimeline = useMemo(
    () => buildTimelineGroups(savedTimelineItems),
    [savedTimelineItems]
  );
  const contentPosts = useMemo(
    () => linkedPostId ? linkedPostRows : (profile?.content?.contentModel === 'profile_verse_library_v1' ? [] : contentTimelineItems)
      .filter((item) => item.kind === "post")
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()),
    [linkedPostId, linkedPostRows, profile?.content?.contentModel, contentTimelineItems]
  );
  const savedPosts = useMemo(
    () => savedTimelineItems
      .filter((item) => item.kind === "post")
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()),
    [savedTimelineItems]
  );
  useEffect(() => {
    const params = new URLSearchParams(location.search || "");
    const focusPostId = String(params.get("post") || "").trim();
    if (!focusPostId) return;

    // A saved packet or Verse ID cannot satisfy a typed Main-post link.
    const targetPost = contentPosts.find((post) => String(post?.rawPostId || post?.id || "") === focusPostId);
    if (!targetPost) return;

    setFocusedPostId(targetPost.rawPostId || targetPost.id);
    setFocusedPostSource("content");
    // Phone + desktop/tablet both land on the inline posts-mode focus feed
    // (showInlinePostFocus drives the phone case off friendsPanelMode).
    setFriendsCollapsedBeforePosts(true);
    setFriendsCollapsed(false);
    setFriendsPanelMode("posts");
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        streamWrapperRef.current?.scrollIntoView?.({ block: "start", behavior: location.state?.nativeLinkToken ? "instant" : "smooth" });
      });
    });
  }, [contentPosts, isPhone, location.search, location.state?.nativeLinkToken]);
  useEffect(() => {
    const state = location.state;
    if (!state?.nativeLinkToken || loading || loadingMore) return;
    if (isRouteDrivenProfile && routeProfileState.username?.toLowerCase() !== routeUsername.toLowerCase()) return;
    if (['idle', 'resolving', 'redirecting'].includes(routeProfileState.status)) return;
    const type = state.nativeShareType;
    if (!['profile', 'post'].includes(type)) return;
    const detail = { token: state.nativeLinkToken, type, id: state.nativeShareId };
    if (error || ['error', 'not_found', 'unavailable'].includes(routeProfileState.status)) detail.error = type === 'post' ? 'This post could not be opened.' : 'This profile could not be opened.';
    else if (!profile || Number(profile?.core?.userId ?? profile?.core?.id) !== targetUserId) return;
    else if (type === 'post') {
      if (routeProfileState.status === 'private') detail.error = 'This post is no longer available in this profile.';
      else if (!currentLinkedPost || currentLinkedPost.status === 'loading') return;
      else if (currentLinkedPost.error) detail.error = currentLinkedPost.error;
      else if (String(currentLinkedPost.row?.id) !== String(state.nativeShareId)) detail.error = 'This post is no longer available in this profile.';
      else if (String(focusedPostId) !== String(state.nativeShareId) || friendsPanelMode !== 'posts') return;
    }
    const frame = requestAnimationFrame(() => {
      if (type === 'post' && !detail.error) {
        const card = [...document.querySelectorAll('.main-profile-focused-post-card')].find(node => node.dataset.postKey === state.nativeShareId && node.getBoundingClientRect().width > 0);
        if (!card) return;
        card.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
      window.dispatchEvent(new CustomEvent('rora:share-destination-ready', { detail }));
    });
    return () => cancelAnimationFrame(frame);
  }, [location.state, loading, loadingMore, error, profile, focusedPostId, friendsPanelMode, currentLinkedPost, isRouteDrivenProfile, routeProfileState, routeUsername, targetUserId]);
  const contentTweets = useMemo(
    () => contentTimelineItems
      .filter((item) => item.kind === "tweet")
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()),
    [contentTimelineItems]
  );
  const orderedFocusedPosts = useMemo(() => {
    const focusSourcePosts = focusedPostSource === "saved" ? savedPosts : contentPosts;
    if (!focusedPostId) return focusSourcePosts;
    const targetKey = String(focusedPostId);
    const selected = focusSourcePosts.find((post) => String(post.rawPostId) === targetKey || String(post.id) === targetKey);
    if (!selected) {
      logProfileDebug("warn", "[ProfileDeepLink] focusedPostId missing from focusSourcePosts", {
        focusedPostId: targetKey,
        focusedPostSource,
        sourcePostsCount: focusSourcePosts.length,
        samplePostKeys: focusSourcePosts.slice(0, 8).map((post) => String(post.rawPostId || post.id)),
      });
      return focusSourcePosts;
    }
    const remaining = focusSourcePosts.filter((post) => post !== selected);
    return [selected, ...remaining];
  }, [contentPosts, focusedPostId, focusedPostSource, savedPosts]);

  const clearDeleteLongPressTimer = useCallback(() => {
    const activeTimer = deleteLongPressRef.current?.timer || null;
    if (activeTimer) {
      clearTimeout(activeTimer);
    }
    if (deleteLongPressRef.current) {
      deleteLongPressRef.current.timer = null;
    }
  }, []);

  const resetDeleteLongPress = useCallback(() => {
    clearDeleteLongPressTimer();
    deleteLongPressRef.current = {
      postKey: "",
      timer: null,
      fired: false,
      x: 0,
      y: 0,
    };
  }, [clearDeleteLongPressTimer]);

  const closeDeletePendingTarget = useCallback(() => {
    if (deleteBusy) return;
    resetDeleteLongPress();
    setDeletePendingTarget(null);
  }, [deleteBusy, resetDeleteLongPress]);

  const exitDeleteSelectionMode = useCallback(() => {
    setDeleteConfirmOpen(false);
    setDeleteSelectedIds([]);
    setDeleteSelectionMode(false);
  }, []);

  const enterDeleteSelectionMode = useCallback(() => {
    if (isTabletProfileLayout || !isSelf) return;
    setOwnerMenuOpen(false);
    setMode("content");
    setFriendsPanelMode("friends");
    setFocusedPostId(null);
    setFocusedPostSource("content");
    setDeletePendingTarget(null);
    resetDeleteLongPress();
    setDeleteConfirmOpen(false);
    setDeleteSelectedIds([]);
    setDeleteSelectionMode(true);
  }, [isSelf, isTabletProfileLayout, resetDeleteLongPress]);

  const toggleDeleteSelectedId = useCallback((postId) => {
    const key = String(postId || "").trim();
    if (!key) return;
    setDeleteSelectedIds((prev) => {
      const hasKey = prev.some((entry) => String(entry) === key);
      if (hasKey) return prev.filter((entry) => String(entry) !== key);
      return [...prev, key];
    });
  }, []);

  const shouldSuppressDeleteTap = useCallback(() => Date.now() < suppressDeleteTapUntilRef.current, []);

  const beginTabletDeletePrompt = useCallback((target) => {
    const nextTarget = target && typeof target === "object" ? target : null;
    const postKey = String(nextTarget?.postKey || "").trim();
    if (!isTabletProfileLayout || !isSelf || mode !== "content" || !postKey) return;

    setOwnerMenuOpen(false);
    exitDeleteSelectionMode();
    setDeletePendingTarget({
      postKey,
      postKind: nextTarget?.postKind === "tweet" ? "tweet" : "post",
      surface: nextTarget?.surface || "stream",
    });
    suppressDeleteTapUntilRef.current = Date.now() + 700;
  }, [exitDeleteSelectionMode, isSelf, isTabletProfileLayout, mode]);

  const onDeleteLongPressTouchStart = useCallback((target) => (event) => {
    if (!isTabletProfileLayout || !isSelf || mode !== "content" || deleteBusy) return;
    if ((event.touches?.length || 0) !== 1) {
      resetDeleteLongPress();
      return;
    }
    if (isLongPressInteractiveTarget(event.target)) {
      resetDeleteLongPress();
      return;
    }

    const touch = event.touches?.[0];
    const postKey = String(target?.postKey || "").trim();
    if (!touch || !postKey) {
      resetDeleteLongPress();
      return;
    }

    resetDeleteLongPress();
    const timer = window.setTimeout(() => {
      deleteLongPressRef.current = {
        ...deleteLongPressRef.current,
        timer: null,
        fired: true,
      };
      beginTabletDeletePrompt(target);
    }, 420);

    deleteLongPressRef.current = {
      postKey,
      timer,
      fired: false,
      x: touch.clientX,
      y: touch.clientY,
    };
  }, [beginTabletDeletePrompt, deleteBusy, isSelf, isTabletProfileLayout, mode, resetDeleteLongPress]);

  const onDeleteLongPressTouchMove = useCallback((event) => {
    if (!isTabletProfileLayout || !isSelf || mode !== "content") return;
    const touch = event.touches?.[0];
    const active = deleteLongPressRef.current;
    if (!touch || !active?.postKey) return;

    if (
      Math.abs(touch.clientX - Number(active.x || 0)) > 14
      || Math.abs(touch.clientY - Number(active.y || 0)) > 14
    ) {
      resetDeleteLongPress();
    }
  }, [isSelf, isTabletProfileLayout, mode, resetDeleteLongPress]);

  const onDeleteLongPressTouchEnd = useCallback((event) => {
    const fired = !!deleteLongPressRef.current?.fired;
    resetDeleteLongPress();
    if (fired) {
      suppressDeleteTapUntilRef.current = Date.now() + 700;
      if (event?.cancelable) {
        event.preventDefault();
      }
    }
  }, [resetDeleteLongPress]);

  const onDeleteLongPressTouchCancel = useCallback(() => {
    resetDeleteLongPress();
  }, [resetDeleteLongPress]);

  const onDeleteLongPressContextMenu = useCallback((event) => {
    if (!isTabletProfileLayout || !isSelf || mode !== "content") return;
    event.preventDefault();
  }, [isSelf, isTabletProfileLayout, mode]);

  useEffect(() => {
    if (!inboxFocusIntent) return;
    if (String(inboxFocusIntent?.surface || "").toLowerCase() !== "profile") return;
    if (Number(inboxFocusIntent?.profileUserId) !== Number(targetUserId)) return;
    logProfileDebug("info", "[ProfileDeepLink] State snapshot", {
      targetUserId,
      friendsPanelMode,
      focusedPostId,
      focusedPostSource,
      contentPostsCount: contentPosts.length,
      savedPostsCount: savedPosts.length,
      orderedFocusedPostsCount: orderedFocusedPosts.length,
    });
  }, [contentPosts.length, focusedPostId, focusedPostSource, friendsPanelMode, inboxFocusIntent, orderedFocusedPosts.length, savedPosts.length, targetUserId]);

  useEffect(() => {
    setProfileShellBackground(bannerMedia.url || null);
  }, [bannerMedia.url, setProfileShellBackground]);

  useEffect(() => () => setProfileShellBackground(null), [setProfileShellBackground]);

  useEffect(() => {
    setOwnerMenuOpen(false);
    closeProfileEditOverlay({ immediate: true });
  }, [closeProfileEditOverlay, targetUserId]);

  useEffect(() => {
    if (!ownerMenuOpen) return undefined;

    const onPointerDown = (event) => {
      if (ownerMenuRef.current?.contains(event.target)) return;
      setOwnerMenuOpen(false);
    };

    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [ownerMenuOpen]);

  useEffect(() => {
    if (!profileEditOpen) return undefined;

    const onKeyDown = (event) => {
      if (event.key !== "Escape" || profileEditSaving) return;
      closeProfileEditOverlay();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeProfileEditOverlay, profileEditOpen, profileEditSaving]);

  useEffect(() => () => resetDeleteLongPress(), [resetDeleteLongPress]);

  useEffect(() => {
    if (isSelf && mode === "content") return;
    resetDeleteLongPress();
    setDeletePendingTarget(null);
    exitDeleteSelectionMode();
  }, [exitDeleteSelectionMode, isSelf, mode, resetDeleteLongPress]);

  useEffect(() => {
    if (!isTabletProfileLayout) {
      setDeletePendingTarget(null);
      resetDeleteLongPress();
      return;
    }
    if (deleteSelectionMode) {
      exitDeleteSelectionMode();
    }
  }, [deleteSelectionMode, exitDeleteSelectionMode, isTabletProfileLayout, resetDeleteLongPress]);

  useEffect(() => {
    if (!deletePendingTarget && !deleteConfirmOpen) return undefined;

    const onKeyDown = (event) => {
      if (event.key !== "Escape" || deleteBusy) return;
      if (deletePendingTarget) {
        closeDeletePendingTarget();
      }
      if (deleteConfirmOpen) {
        setDeleteConfirmOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeDeletePendingTarget, deleteBusy, deleteConfirmOpen, deletePendingTarget]);

  useEffect(() => {
    setExpandedReplies({});
  }, [mode, targetUserId]);

  const onLoadMore = useCallback(async () => {
    if (linkedPostId || loadingMore || profileLoadMorePendingRef.current) return;
    if (mode === "content") {
      const cursor = profile?.content?.nextCursor;
      if (!cursor) return;
      profileLoadMorePendingRef.current = true;
      try {
        await loadProfile({ append: true, appendMode: "content", contentBefore: cursor });
      } finally {
        profileLoadMorePendingRef.current = false;
      }
      return;
    }

    const cursor = profile?.savedContent?.nextCursor;
    if (!cursor) return;
    profileLoadMorePendingRef.current = true;
    try {
      await loadProfile({ append: true, appendMode: "saved", savedBefore: cursor });
    } finally {
      profileLoadMorePendingRef.current = false;
    }
  }, [linkedPostId, loadProfile, loadingMore, mode, profile?.content?.nextCursor, profile?.savedContent?.nextCursor]);

  useEffect(() => {
    const sentinel = profileLoadMoreSentinelRef.current;
    const stream = streamWrapperRef.current;
    const hasMore = mode === "content" ? profile?.content?.hasMore : profile?.savedContent?.hasMore;
    if (!sentinel || !stream || !hasMore || isDesktopDeleteSelectionMode) return undefined;

    const scrollRoot = profileStreamPinned
      ? stream
      : resolveProfileOuterScrollContainer(stream);
    if (!scrollRoot) return undefined;

    if (typeof window.IntersectionObserver === "function") {
      const observer = new window.IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void onLoadMore();
      }, {
        root: scrollRoot,
        rootMargin: "0px 0px 420px 0px",
        threshold: 0.01,
      });
      observer.observe(sentinel);
      return () => observer.disconnect();
    }

    const checkDistance = () => {
      const remaining = scrollRoot.scrollHeight - scrollRoot.scrollTop - scrollRoot.clientHeight;
      if (remaining <= 420) void onLoadMore();
    };
    scrollRoot.addEventListener("scroll", checkDistance, { passive: true });
    checkDistance();
    return () => scrollRoot.removeEventListener("scroll", checkDistance);
  }, [
    isDesktopDeleteSelectionMode,
    mode,
    onLoadMore,
    profile?.content?.hasMore,
    profile?.savedContent?.hasMore,
    profileStreamPinned,
  ]);

  const toggleReplies = useCallback((replyKey, postKey = null) => {
    if (guardGuestProfileInteraction()) return;
    setExpandedReplies((prev) => ({ ...prev, [replyKey]: !prev[replyKey] }));
    if (postKey) {
      loadPostInteractions(postKey);
      void fetchContentPolicy(postKey);
    }
  }, [fetchContentPolicy, guardGuestProfileInteraction, loadPostInteractions]);

  useEffect(() => {
    const timer = setInterval(() => setOverlayCycleTick((prev) => prev + 1), 5000);
    return () => clearInterval(timer);
  }, []);

  // A Verse library profile lists Verses, not posts. Its cards carry their
  // own stats and comment previews, and the ids normalised into "posts" here
  // are Verse ids, so asking the post interactions route about them read
  // other posts' (empty) interactions: 24 calls on every friend's profile
  // open (8B server trace, 2026-10-02).
  const profileIsVerseLibrary = profile?.content?.contentModel === "profile_verse_library_v1";

  useEffect(() => {
    if (profileIsVerseLibrary) return;
    for (const post of contentPosts) {
      loadPostInteractions(post.rawPostId || post.id, { likeCountHint: Number(post.likeCount || 0) });
    }
  }, [contentPosts, loadPostInteractions, profileIsVerseLibrary]);

  useEffect(() => {
    if (profileIsVerseLibrary) return;
    for (const tweet of contentTweets) {
      loadPostInteractions(tweet.rawPostId || tweet.id, { likeCountHint: Number(tweet.likeCount || 0) });
    }
  }, [contentTweets, loadPostInteractions, profileIsVerseLibrary]);

  useEffect(() => {
    if (mode !== "saved" || profileIsVerseLibrary) return;
    for (const item of savedTimelineItems) {
      if (item.kind !== "post" && item.kind !== "tweet") continue;
      loadPostInteractions(item.rawPostId || item.id, {
        likeCountHint: Number(item.likeCount || 0),
        forceLikeActorFetch: true,
      });
    }
  }, [loadPostInteractions, mode, profileIsVerseLibrary, savedTimelineItems]);

  useEffect(() => {
    if (friendsPanelMode !== "posts") return;
    for (const post of orderedFocusedPosts) {
      loadPostInteractions(post.rawPostId || post.id, {
        likeCountHint: Number(post.likeCount || 0),
        forceLikeActorFetch: post.source === "saved",
      });
    }
  }, [friendsPanelMode, orderedFocusedPosts, loadPostInteractions]);

  useEffect(() => {
    if (!isTabletProfileLayout && !isPhone) return;
    if (friendsPanelMode !== "posts") return;
    const newSource = mode === "saved" ? "saved" : "content";
    if (focusedPostSource === newSource) return;
    const posts = newSource === "saved" ? savedPosts : contentPosts;
    setFocusedPostSource(newSource);
    if (posts.length > 0) {
      const first = posts[0];
      setFocusedPostId(first.rawPostId || first.id);
      loadPostInteractions(first.rawPostId || first.id, {
        likeCountHint: Number(first.likeCount || 0),
        forceLikeActorFetch: newSource === "saved",
      });
    } else {
      setFocusedPostId(null);
    }
  }, [mode, friendsPanelMode, isTabletProfileLayout, isPhone, focusedPostSource, savedPosts, contentPosts, loadPostInteractions]);

  const selectProfileMode = useCallback((nextMode) => {
    const normalizedMode = nextMode === "saved" ? "saved" : "content";
    if (normalizedMode === "saved" && guardGuestProfileInteraction()) return;

    setMode(normalizedMode);

    if (!isTabletProfileLayout && !isPhone) return;
    if (friendsPanelMode !== "posts") return;

    const posts = normalizedMode === "saved" ? savedPosts : contentPosts;
    setFocusedPostSource(normalizedMode);
    if (posts.length > 0) {
      const first = posts[0];
      const firstKey = first.rawPostId || first.id;
      setFocusedPostId(firstKey);
      loadPostInteractions(firstKey, {
        likeCountHint: Number(first.likeCount || 0),
        forceLikeActorFetch: normalizedMode === "saved",
      });
    } else {
      setFocusedPostId(null);
    }
  }, [
    contentPosts,
    friendsPanelMode,
    guardGuestProfileInteraction,
    isPhone,
    isTabletProfileLayout,
    loadPostInteractions,
    savedPosts,
  ]);

  // Release 2.2.18 (owner item 5): Enter on a saved post leaves for its Verse with `profileStream: "saved"` in the
  // way back (profileLibrary/ProfileVerseLibrary.jsx, SavedLibraryItem); the Verse's Back returns here on Saved, once.
  // Only once this profile is the one loaded: its reset (targetUserId above) would put the Verses tab back.
  const savedReturn = location.state?.profileStream === "saved" ? location.state?.roraDeepLinkRestore?.createdAt || null : null;
  const handledSavedReturnRef = useRef(null);
  const savedReturnReady = !loading && Number(profile?.core?.userId ?? profile?.core?.id) === Number(targetUserId);
  useEffect(() => {
    if (!savedReturn || !savedReturnReady || handledSavedReturnRef.current === savedReturn) return;
    handledSavedReturnRef.current = savedReturn;
    selectProfileMode("saved");
  }, [savedReturn, savedReturnReady, selectProfileMode]);

  // Phone: a sideways swipe on the stream moves between the Verses and Saved
  // tabs, and the list leans with the finger before the next tab slides in
  // (owner, 8B: the switch was too instant). The app's left edge stays the
  // back gesture, and on someone else's profile a swipe right is back, never a
  // tab, so the two cannot both run.
  const [streamShell, setStreamShell] = useState(null);
  const attachStreamShell = useCallback((node) => {
    streamWrapperRef.current = node;
    setStreamShell(node);
  }, []);
  const profileModeSwipe = useRef(null);
  useEffect(() => {
    profileModeSwipe.current = {
      mode,
      select: selectProfileMode,
      blocked: (routeProfileState.status === "private" && !isSelf)
        || profileEditOpen || phoneActionsOpen || phoneFriendsOpen || phonePostViewerOpen,
      rightIsBack: !isSelf && mode !== "saved",
    };
  });
  useEffect(() => {
    if (!isPhone || !streamShell) return undefined;
    let pane = null;
    return trackSidewaysSwipe(streamShell, {
      canStart: (target, touch) => {
        const state = profileModeSwipe.current;
        if (!state || state.blocked || overlayOpen()) return false;
        if (isNativeTrial() && touch.clientX <= 32) return false;
        return target?.closest?.("[data-saved-tile]") || (!isProfileModeSwipeExcludedTarget(target) && !startsOnSideways(target, streamShell));
      },
      onDrag: (dx) => {
        const state = profileModeSwipe.current;
        pane = pane || streamShell.querySelector(".main-profile-stream-pane");
        if (!pane || (state.rightIsBack && dx > 0)) return;
        const atEnd = (state.mode === "content" && dx > 0) || (state.mode === "saved" && dx < 0);
        pane.style.transition = "none";
        pane.style.translate = `${Math.round(dx * (atEnd ? 0.12 : 0.4))}px 0`;
      },
      onRelease: (dx, speed) => {
        const state = profileModeSwipe.current;
        const leaned = pane;
        pane = null;
        const far = Math.abs(dx) > 70 || (Math.abs(dx) > 35 && speed > 0.45);
        const next = !far ? null
          : dx < 0 && state.mode === "content" ? "saved"
            : dx > 0 && state.mode === "saved" && !state.rightIsBack ? "content"
              : null;
        // The leaned pane leaves with its tab; the next one slides in (main.css).
        if (next) state.select(next);
        else if (leaned) settleTranslate(leaned, 0, () => clearTranslate(leaned));
      },
    });
  }, [isPhone, streamShell]);

  const cancelProfileStreamInertia = useCallback(() => {
    const inertia = profileStreamInertiaRef.current;
    if (inertia.frame) window.cancelAnimationFrame(inertia.frame);
    inertia.frame = 0;
  }, []);

  useEffect(() => cancelProfileStreamInertia, [cancelProfileStreamInertia]);

  // The single scroll authority for the profile stream. One gesture is split
  // across the two scrollers in the same frame, so the switcher pinning is not
  // a stop: leftover pixels carry straight into the stream, and on the way back
  // out of the stream straight into the profile.
  //
  // Every quantity here is either cached geometry or a `scrollTop`, and neither
  // dirties style, so a frame costs no recalc.
  const routeProfileStreamDelta = useCallback((deltaY, event) => {
    if (!Number.isFinite(deltaY) || Math.abs(deltaY) < 0.5) return false;
    const stream = streamWrapperRef.current;
    const outer = resolveProfileOuterScrollContainer(stream);
    if (!stream || !outer) return false;
    const geometry = readProfileStreamGeometry(outer);
    if (!geometry?.ready) return false;

    if (deltaY > 0) {
      // Downward: the profile consumes exactly the pixels needed to pin the
      // switcher, the stream takes the rest.
      const outerRoom = Math.min(
        Math.max(0, geometry.pinScrollTop - outer.scrollTop),
        Math.max(0, outer.scrollHeight - outer.clientHeight - outer.scrollTop),
      );
      const outerDelta = Math.min(deltaY, outerRoom);
      const streamMax = Math.max(0, stream.scrollHeight - stream.clientHeight);
      const streamDelta = Math.min(deltaY - outerDelta, Math.max(0, streamMax - stream.scrollTop));
      if (outerDelta <= 0 && streamDelta <= 0) return false;
      event?.preventDefault?.();
      if (outerDelta > 0) outer.scrollTop += outerDelta;
      if (streamDelta > 0) stream.scrollTop += streamDelta;
      return true;
    }

    // Upward: unwind the stream first, then give what is left back to the
    // profile so the header comes down in the same motion.
    const streamDelta = Math.max(deltaY, -stream.scrollTop);
    const outerDelta = Math.max(deltaY - streamDelta, -outer.scrollTop);
    if (streamDelta >= 0 && outerDelta >= 0) return false;
    event?.preventDefault?.();
    if (streamDelta < 0) stream.scrollTop += streamDelta;
    if (outerDelta < 0) outer.scrollTop += outerDelta;
    return true;
  }, [readProfileStreamGeometry]);

  const onProfileStreamWheel = useCallback((event) => {
    cancelProfileStreamInertia();
    if (event.target?.closest?.(".main-profile-comments-compact")) return;
    routeProfileStreamDelta(event.deltaY, event);
  }, [cancelProfileStreamInertia, routeProfileStreamDelta]);

  const onProfileStreamTouchStart = useCallback((event) => {
    cancelProfileStreamInertia();
    const touch = event.target?.closest?.(".main-profile-comments-compact") ? null : event.touches?.[0];
    profileStreamTouchRef.current = touch ? {
      x: touch.clientX,
      y: touch.clientY,
      time: window.performance.now(),
      velocityY: 0,
    } : null;
  }, [cancelProfileStreamInertia]);

  const onProfileStreamTouchMove = useCallback((event) => {
    const touch = event.touches?.[0];
    const previous = profileStreamTouchRef.current;
    if (!touch || !previous) return;
    const deltaX = previous.x - touch.clientX;
    const deltaY = previous.y - touch.clientY;
    const now = window.performance.now();
    const elapsed = Math.max(8, Math.min(48, now - (previous.time || now - 16)));
    const instantaneousVelocity = deltaY / elapsed;
    const continuedDirection = Math.sign(instantaneousVelocity) === Math.sign(previous.velocityY || instantaneousVelocity);
    const velocityY = continuedDirection
      ? (previous.velocityY || 0) * 0.58 + instantaneousVelocity * 0.42
      : instantaneousVelocity;
    profileStreamTouchRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: now,
      velocityY,
    };
    if (Math.abs(deltaY) <= Math.abs(deltaX)) return;
    routeProfileStreamDelta(deltaY, event);
  }, [routeProfileStreamDelta]);

  // Release momentum runs through the same router, so a flick that starts in
  // the stream keeps decelerating through the profile behind it (and back).
  const onProfileStreamTouchEnd = useCallback(() => {
    const touchState = profileStreamTouchRef.current;
    profileStreamTouchRef.current = null;
    if (!touchState || Math.abs(touchState.velocityY || 0) < 0.06) return;

    cancelProfileStreamInertia();
    let velocityY = Math.max(-2.4, Math.min(2.4, touchState.velocityY));
    let previousTime = window.performance.now();
    const startedAt = previousTime;
    const advance = (now) => {
      const elapsed = Math.max(1, Math.min(32, now - previousTime));
      previousTime = now;
      const moved = routeProfileStreamDelta(velocityY * elapsed, null);
      velocityY *= Math.pow(0.95, elapsed / 16.667);

      if (!moved || Math.abs(velocityY) < 0.01 || now - startedAt > 1600) {
        profileStreamInertiaRef.current.frame = 0;
        return;
      }
      profileStreamInertiaRef.current.frame = window.requestAnimationFrame(advance);
    };
    profileStreamInertiaRef.current.frame = window.requestAnimationFrame(advance);
  }, [cancelProfileStreamInertia, routeProfileStreamDelta]);

  const cancelProfileStreamTouch = useCallback(() => {
    profileStreamTouchRef.current = null;
    cancelProfileStreamInertia();
  }, [cancelProfileStreamInertia]);

  // React registers wheel/touchstart/touchmove on its root container as passive
  // listeners — in the capture phase too — so `preventDefault()` inside a
  // synthetic handler is a silent no-op and the browser scrolls a second time on
  // top of whatever the router moved. Binding natively is what makes these
  // events cancelable, and it is the difference between one scroll and two.
  useEffect(() => {
    const stream = streamWrapperRef.current;
    if (loading || !stream) return undefined;
    stream.addEventListener("wheel", onProfileStreamWheel, { passive: false });
    stream.addEventListener("touchstart", onProfileStreamTouchStart, { capture: true, passive: true });
    stream.addEventListener("touchmove", onProfileStreamTouchMove, { passive: false });
    stream.addEventListener("touchend", onProfileStreamTouchEnd, { passive: true });
    stream.addEventListener("touchcancel", cancelProfileStreamTouch, { passive: true });
    return () => {
      stream.removeEventListener("wheel", onProfileStreamWheel);
      stream.removeEventListener("touchstart", onProfileStreamTouchStart, true);
      stream.removeEventListener("touchmove", onProfileStreamTouchMove);
      stream.removeEventListener("touchend", onProfileStreamTouchEnd);
      stream.removeEventListener("touchcancel", cancelProfileStreamTouch);
    };
  }, [
    cancelProfileStreamTouch,
    loading,
    onProfileStreamTouchEnd,
    onProfileStreamTouchMove,
    onProfileStreamTouchStart,
    onProfileStreamWheel,
    profile?.core?.userId,
  ]);

  const scrollFriendsPanelTop = useCallback((behavior = "smooth") => {
    const panel = friendsPanelRef.current;
    if (!panel) return;
    panel.scrollTo({ top: 0, behavior });
  }, []);

  const openPostViewer = useCallback((postItem) => {
    if (guardGuestProfileInteraction()) return;
    if (!postItem || postItem.kind !== "post") return;
    const postKey = postItem.rawPostId || postItem.id;
    setFocusedPostId(postKey);
    setFocusedPostSource(postItem.source === "saved" ? "saved" : "content");
    void loadPostInteractions(postKey, {
      likeCountHint: Number(postItem.likeCount || 0),
      forceLikeActorFetch: postItem.source === "saved",
    });
    if (isPhone) {
      // Drive the inline focused-post feed (showInlinePostFocus) and snap the
      // stream into view from the top so the tapped post reads from the start.
      setFriendsPanelMode("posts");
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          streamWrapperRef.current?.scrollIntoView?.({ block: "start", behavior: "auto" });
        });
      });
      return;
    }
    setFriendsCollapsedBeforePosts(friendsCollapsed);
    setFriendsCollapsed(false);
    setFriendsPanelMode("posts");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => scrollFriendsPanelTop("smooth"));
    });
  }, [friendsCollapsed, guardGuestProfileInteraction, isPhone, loadPostInteractions, scrollFriendsPanelTop]);

  const closePhonePostViewer = useCallback(() => {
    // Close only the full-image overlay; stay in the focused-post feed at the
    // same scroll position (don't clear focusedPostId / posts mode).
    setPhonePostViewerOpen(false);
    setPhoneViewerPostKey(null);
  }, []);

  useEffect(() => nativeSessionBoundary.onReset(closePhonePostViewer), [closePhonePostViewer]);

  const openPhoneFullImage = useCallback((postKey) => {
    const key = String(postKey || "");
    if (!key) return;
    phoneViewerScopeRef.current = { targetUserId, account: nativeSessionBoundary.capture() };
    setPhoneViewerPostKey(key);
    setPhonePostViewerOpen(true);
  }, [targetUserId]);

  const backToFriendsList = useCallback(() => {
    setFriendsPanelMode("friends");
    setFocusedPostId(null);
    setFocusedPostSource("content");
    setFriendsCollapsed(friendsCollapsedBeforePosts);
  }, [friendsCollapsedBeforePosts]);

  const pruneDeletedProfileState = useCallback((postIds = []) => {
    const normalizedIds = [...new Set((postIds || []).map((id) => String(id || "").trim()).filter(Boolean))];
    if (!normalizedIds.length) return;

    const deletedIdSet = new Set(normalizedIds);
    const commentPrefixes = normalizedIds.map((id) => `${id}:`);
    const contentPrefixes = normalizedIds.map((id) => `content-${id}`);

    setProfile((prev) => {
      if (!prev) return prev;
      const previousContentItems = Array.isArray(prev.content?.items) ? prev.content.items : [];
      const nextContentItems = previousContentItems.filter((row) => !deletedIdSet.has(String(row?.id || "")));
      const previousSavedItems = Array.isArray(prev.savedContent?.items) ? prev.savedContent.items : [];
      const nextSavedItems = previousSavedItems.filter((row) => {
        const key = String(row?.contentId ?? row?.id ?? "").trim();
        return !deletedIdSet.has(key);
      });
      const removedCount = Math.max(0, previousContentItems.length - nextContentItems.length);
      const currentContentCount = Number(prev?.publicCounts?.contentCount || previousContentItems.length);

      return {
        ...prev,
        publicCounts: {
          ...(prev.publicCounts || {}),
          contentCount: Math.max(0, currentContentCount - removedCount),
        },
        content: prev.content ? {
          ...(prev.content || {}),
          items: nextContentItems,
        } : prev.content,
        savedContent: prev.savedContent ? {
          ...(prev.savedContent || {}),
          items: nextSavedItems,
        } : prev.savedContent,
      };
    });

    setPostInteractionsById((prev) => omitObjectKeys(prev, normalizedIds));
    setLoadingPostInteractionsById((prev) => omitObjectKeys(prev, normalizedIds));
    setContentPolicyByPostId((prev) => omitObjectKeys(prev, normalizedIds));
    setPostMediaIndexByPostId((prev) => omitObjectKeys(prev, normalizedIds));
    setPostBaselineAspectByPostId((prev) => omitObjectKeys(prev, normalizedIds));
    setPostLikeCountOverrideById((prev) => omitObjectKeys(prev, normalizedIds));
    setViewerLikedOverrideByPostId((prev) => omitObjectKeys(prev, normalizedIds));
    setLikesExpandedByPostId((prev) => omitObjectKeys(prev, normalizedIds));
    setLikesSearchByPostId((prev) => omitObjectKeys(prev, normalizedIds));
    setCommentsExpandedByPostId((prev) => omitObjectKeys(prev, normalizedIds));
    setNewCommentOpenByPostId((prev) => omitObjectKeys(prev, normalizedIds));
    setNewCommentDraftByPostId((prev) => omitObjectKeys(prev, normalizedIds));
    setSubmittingCommentByPostId((prev) => omitObjectKeys(prev, normalizedIds));
    setExpandedReplies((prev) => omitObjectKeys(prev, contentPrefixes));
    setRepliesExpandedByCommentKey((prev) => omitObjectKeysByPrefix(prev, commentPrefixes));
    setReplyDraftByCommentKey((prev) => omitObjectKeysByPrefix(prev, commentPrefixes));
    setReplyOpenByCommentKey((prev) => omitObjectKeysByPrefix(prev, commentPrefixes));
    setSubmittingReplyByCommentKey((prev) => omitObjectKeysByPrefix(prev, commentPrefixes));

    focusedCarouselViewportRefs.current = Object.fromEntries(
      Object.entries(focusedCarouselViewportRefs.current || {}).filter(([key]) => !deletedIdSet.has(String(key)))
    );
    fetchedPostInteractionsRef.current = new Set(
      [...(fetchedPostInteractionsRef.current || [])].filter((key) => !deletedIdSet.has(String(key)))
    );

    if (highlightedPostKey && deletedIdSet.has(String(highlightedPostKey))) {
      setHighlightedPostKey("");
    }
    if (highlightedCommentKey && normalizedIds.some((id) => String(highlightedCommentKey).startsWith(`${id}:`))) {
      setHighlightedCommentKey("");
    }

    const currentFocusedId = String(focusedPostId || "").trim();
    if (!currentFocusedId || !deletedIdSet.has(currentFocusedId)) return;

    const focusedIndex = orderedFocusedPosts.findIndex((post) => String(post?.rawPostId || post?.id || "") === currentFocusedId);
    const nextCandidate = focusedIndex >= 0
      ? orderedFocusedPosts.slice(focusedIndex + 1).find((post) => !deletedIdSet.has(String(post?.rawPostId || post?.id || "")))
      : null;
    const previousCandidate = focusedIndex >= 0
      ? [...orderedFocusedPosts.slice(0, focusedIndex)].reverse().find((post) => !deletedIdSet.has(String(post?.rawPostId || post?.id || "")))
      : null;
    const replacement = nextCandidate || previousCandidate || null;

    if (replacement) {
      setFocusedPostId(replacement.rawPostId || replacement.id);
      setFocusedPostSource(replacement.source === "saved" ? "saved" : "content");
      return;
    }

    setFocusedPostId(null);
    setFocusedPostSource("content");
    setPhonePostViewerOpen(false);
    if (friendsPanelMode === "posts") {
      backToFriendsList();
    }
  }, [
    backToFriendsList,
    friendsPanelMode,
    focusedPostId,
    highlightedCommentKey,
    highlightedPostKey,
    orderedFocusedPosts,
  ]);

  const deleteSingleProfileContent = useCallback(async (target) => {
    const postKey = String(target?.postKey || "").trim();
    if (!postKey || deleteBusy) return;

    setDeleteBusy(true);
    try {
      await axios.delete(`/rora/main/content/${postKey}`);
      pruneDeletedProfileState([postKey]);
      setDeletePendingTarget(null);
      toast.success(target?.postKind === "tweet" ? "Tweet deleted." : "Post deleted.");
      await reloadProfileSurface();
    } catch (error) {
      const message = error?.response?.data?.error
        || error?.response?.data?.message
        || "Failed to delete content.";
      toast.error(message);
    } finally {
      setDeleteBusy(false);
    }
  }, [deleteBusy, pruneDeletedProfileState, reloadProfileSurface]);

  const deleteSelectedProfileContent = useCallback(async () => {
    const ids = [...selectedDeleteIdSet]
      .map((id) => Number(id))
      .filter((id) => Number.isFinite(id) && id > 0);
    if (!ids.length || deleteBusy) return;

    setDeleteBusy(true);
    try {
      await axios.post("/rora/main/content/delete-batch", { postIds: ids });
      pruneDeletedProfileState(ids);
      setDeleteConfirmOpen(false);
      exitDeleteSelectionMode();
      toast.success(ids.length === 1 ? "Item deleted." : `${ids.length} items deleted.`);
      await reloadProfileSurface();
    } catch (error) {
      const message = error?.response?.data?.error
        || error?.response?.data?.message
        || "Failed to delete content.";
      toast.error(message);
    } finally {
      setDeleteBusy(false);
    }
  }, [deleteBusy, exitDeleteSelectionMode, pruneDeletedProfileState, reloadProfileSurface, selectedDeleteIdSet]);

  const closeShareModal = useCallback(() => {
    setShareModalState({ open: false, target: null });
  }, []);

  const openShareModal = useCallback((target) => {
    if (!target) return;
    setShareModalState({ open: true, target });
  }, []);

  const buildProfilePostShareTarget = useCallback((post) => {
    const postId = String(post?.rawPostId || post?.id || "").trim();
    if (!postId) return null;

    const authorUsername = String(post?.username || profile?.core?.username || "").replace(/^@/, "").trim();
    const authorDisplayName = String(post?.displayName || profile?.core?.name || authorUsername || "Rora user").trim();
    const text = String(post?.text || "").trim();
    const mediaUrls = Array.isArray(post?.mediaUrls) && post.mediaUrls.length > 0
      ? post.mediaUrls.filter(Boolean)
      : resolveMediaUrls(post?.media);
    const sharePreviewImage = mediaUrls[0] || post?.mediaUrl || "";
    const postKind = String(post?.kind || post?.postType || "").toLowerCase().includes("tweet") ? "tweet" : "post";

    return {
      type: "post",
      id: postId,
      slugSource: text || authorUsername || `post-${postId}`,
      title: authorUsername ? `@${authorUsername} on Rora` : "Rora post",
      subtitle: "Rora Main profile",
      description: text || "Shared from Rora Main.",
      thumbnailUrl: sharePreviewImage,
      preview: {
        kind: postKind,
        text,
        mediaUrls: mediaUrls.length > 0 ? mediaUrls : (post?.mediaUrl ? [post.mediaUrl] : []),
        actor: {
          username: authorUsername,
          displayName: authorDisplayName,
          profilePicture: normalizeAvatarSource(post?.profilePicture || profile?.core?.profilePicture || ""),
        },
        counts: {
          likeCount: Number(post?.likeCount || 0) || 0,
          commentCount: Number(post?.commentCount || 0) || 0,
          shareCount: Number(post?.shareCount || 0) || 0,
        },
        createdAt: post?.createdAt || null,
      },
      internalShare: {
        contentId: postId,
        contentType: "post",
        contentPreview: text.slice(0, 100) || null,
        navTarget: {
          surface: "profile",
          profileUserId: targetUserId,
          postId,
        },
      },
    };
  }, [profile?.core?.name, profile?.core?.profilePicture, profile?.core?.username, targetUserId]);

  const buildProfilePageShareTarget = useCallback(() => {
    const username = String(profile?.core?.username || "").trim();
    if (!username) return null;
    const nextProfileDisplayName = String(profile?.core?.name || username || "User");
    const nextProfileBio = normalizeBioText(profile?.core?.bio);
    const bannerUrl = normalizeImageSource(profile?.banner?.bannerPicture || "");
    const avatarUrl = normalizeImageSource(profile?.core?.profilePicture || "");
    return {
      type: "profile",
      canonicalUrl: profileShareUrl(username) || `https://rorasocial.com/s/profile/${encodeURIComponent(username)}`,
      internalShare: { contentType: "profile", contentId: String(profile?.core?.userId || profile?.core?.id || targetUserId) },
      id: String(profile?.core?.userId || profile?.core?.id || targetUserId || username).trim(),
      slugSource: username || nextProfileDisplayName || "profile",
      title: nextProfileDisplayName ? `${nextProfileDisplayName} on Rora` : `@${username} on Rora`,
      shareHeading: isSelf ? "Share your Rora profile" : "Share this Rora profile",
      displayName: nextProfileDisplayName,
      username,
      avatarUrl,
      backgroundUrl: bannerUrl,
      subtitle: username ? `@${username}` : "Rora profile",
      description: nextProfileBio || "Public Rora profile",
      thumbnailUrl: bannerUrl || avatarUrl,
    };
  }, [isSelf, profile?.banner?.bannerPicture, profile?.core?.bio, profile?.core?.id, profile?.core?.name, profile?.core?.profilePicture, profile?.core?.userId, profile?.core?.username, targetUserId]);

  const shareProfilePost = useCallback((post) => {
    if (guardGuestProfileInteraction()) return;
    const target = buildProfilePostShareTarget(post);
    if (!target) {
      toast.error("Unable to share this post.");
      return;
    }
    openShareModal(target);
  }, [buildProfilePostShareTarget, guardGuestProfileInteraction, openShareModal]);

  const shareProfilePage = useCallback(() => {
    if (guardGuestProfileInteraction()) return;
    const target = buildProfilePageShareTarget();
    if (!target) {
      toast.error("Unable to share this profile yet.");
      return;
    }
    openShareModal(target);
  }, [buildProfilePageShareTarget, guardGuestProfileInteraction, openShareModal]);

  const enterVerseFromProfilePost = useCallback((post) => {
    const verseKey = normalizeVerseKey(post?.sourceVerseKey || "");
    if (!verseKey) {
      toast.error("No verse linked for this saved post.");
      return;
    }
    // Instance-aware path for self-verses (shared template_keys like
    // 'aesthetic_club' collide across instances, so the legacy
    // /verse/<verseKey> form would re-route to the wrong row). If the
    // saved post carries a slug / verseId from its source verse, use
    // those; otherwise fall back to the legacy template-key URL for
    // predefined verses.
    const slugRaw = String(
      post?.sourceVerseSlug
      || post?.source_verse_slug
      || post?.verseSlug
      || post?.verse_slug
      || ""
    ).trim();
    const verseIdRaw = Number(
      post?.sourceVerseId
      ?? post?.source_verse_id
      ?? post?.verseId
      ?? post?.verse_id
    );
    const verseId = Number.isFinite(verseIdRaw) && verseIdRaw > 0 ? verseIdRaw : null;
    const isPredefined = post?.sourceVerseIsPredefined === true
      || post?.source_verse_is_predefined === true
      || post?.isPredefined === true;
    if (slugRaw && !isPredefined) {
      const surface = String(
        post?.sourceVerseDefaultSurface
        || post?.source_verse_default_surface
        || post?.defaultSurface
        || ""
      ).trim();
      const path = surface
        ? `/verse/${encodeURIComponent(slugRaw)}/${encodeURIComponent(surface)}`
        : `/verse/${encodeURIComponent(slugRaw)}`;
      navigate(path, verseId ? { state: { verseId } } : undefined);
      return;
    }
    navigate(`/verse/${verseKey}`);
  }, [navigate]);

  useEffect(() => {
    if (friendsPanelMode !== "posts" || !focusedPostId) return;
    scrollFriendsPanelTop("auto");
  }, [friendsPanelMode, focusedPostId, scrollFriendsPanelTop]);

  const setFocusedCarouselViewportRef = useCallback((postKey, node, surface = "inline") => {
    const key = String(postKey || "");
    if (!key) return;
    // Phone/tablet and desktop copies can coexist, with one hidden by CSS.
    const surfaces = focusedCarouselViewportRefs.current[key] || {};
    if (node) surfaces[surface] = node;
    else delete surfaces[surface];
    if (Object.keys(surfaces).length) focusedCarouselViewportRefs.current[key] = surfaces;
    else delete focusedCarouselViewportRefs.current[key];
  }, []);

  const scrollFocusedPostMediaTo = useCallback((postId, nextIndex, mediaLength, behavior = "smooth") => {
    if (!mediaLength || mediaLength <= 1) return;
    const key = String(postId || "");
    if (!key) return;

    const bounded = ((Number(nextIndex) % mediaLength) + mediaLength) % mediaLength;
    const viewport = Object.values(focusedCarouselViewportRefs.current[key] || {}).find(node => node.clientWidth > 0 && node.getClientRects().length > 0);
    if (viewport) {
      const width = viewport.clientWidth || viewport.getBoundingClientRect().width || 1;
      viewport.scrollTo({ left: bounded * width, behavior });
    }
    setPostMediaIndexByPostId((prev) => (
      prev[key] === bounded
        ? prev
        : { ...prev, [key]: bounded }
    ));
  }, []);

  const shiftFocusedPostMedia = useCallback((postId, delta, mediaLength) => {
    if (!mediaLength || mediaLength <= 1) return;
    const key = String(postId || "");
    if (!key) return;
    const current = Number(postMediaIndexByPostId[key] || 0);
    scrollFocusedPostMediaTo(key, current + delta, mediaLength);
  }, [postMediaIndexByPostId, scrollFocusedPostMediaTo]);

  const syncFocusedCarouselIndex = useCallback((postId, mediaLength, event) => {
    if (!mediaLength || mediaLength <= 1) return;
    const key = String(postId || "");
    if (!key) return;

    const viewport = event.currentTarget;
    const width = viewport.clientWidth || viewport.getBoundingClientRect().width || 1;
    const maxIndex = mediaLength - 1;
    const nextIndex = Math.max(0, Math.min(maxIndex, Math.round(viewport.scrollLeft / width)));
    setPostMediaIndexByPostId((prev) => (
      prev[key] === nextIndex
        ? prev
        : { ...prev, [key]: nextIndex }
    ));
  }, []);

  const captureCarouselBaseline = useCallback((postKey, event) => {
    const key = String(postKey || "");
    if (!key) return;
    const image = event?.currentTarget;
    if (!image) return;
    const naturalWidth = Number(image.naturalWidth || 0);
    const naturalHeight = Number(image.naturalHeight || 0);
    if (!naturalWidth || !naturalHeight) return;

    // Store the first media's natural aspect ratio (width / height) so carousel
    // height tracks panel width changes without freezing to an early pixel value.
    const minAspect = 0.2;
    const maxAspect = 1.9;
    const nextBaselineAspect = Math.min(maxAspect, Math.max(minAspect, naturalWidth / naturalHeight));

    setPostBaselineAspectByPostId((prev) => {
      if (prev[key] === nextBaselineAspect) return prev;
      return {
        ...prev,
        [key]: nextBaselineAspect,
      };
    });
  }, []);

  const togglePostLike = useCallback(async (postKey) => {
    if (guardGuestProfileInteraction()) return;
    const key = String(postKey || "");
    if (!key) return;

    const countAction = beginProfileCount(key, 'likeCount');
    if (!countAction) return;
    try {
      const policyEntry = await fetchContentPolicy(key);
      if (!profileCountsModel.current()) return;
      const likeDisabled = policyEntry?.allowLikes === false;
      if (likeDisabled) {
        toast.error("Likes disabled");
        return;
      }

      const res = await axios.post(`/rora/main/content/${key}/like`);
      if (!profileCountsModel.finish(countAction, res.data)) return;
      const payload = res.data?.payload || res.data || {};
      const likedValue = payload?.liked;
      const likeCountValue = payload?.like_count ?? payload?.likeCount;
      if (typeof likedValue === "boolean") {
        setViewerLikedOverrideByPostId((prev) => ({ ...prev, [key]: likedValue }));
        setPersistedLike(key, likedValue);
        if (likedValue) {
          setLikeBurstByPostKey((prev) => ({ ...prev, [key]: (prev[key] || 0) + 1 }));
        }
      }
      if (Number.isSafeInteger(likeCountValue) && likeCountValue >= 0 && !Object.hasOwn(res.data || {}, 'counts')) {
        setPostLikeCountOverrideById((prev) => ({ ...prev, [key]: likeCountValue }));
      }
      await loadPostInteractions(key, { force: true });
    } catch (error) {
      if (!profileCountsModel.current()) return;
      const message = error?.response?.data?.error
        || error?.response?.data?.message
        || "Failed to toggle like.";
      if (Number(error?.response?.status) === 403) {
        applyPolicyHintFromError(key, message);
      }
      toast.error(message);
    } finally { profileCountsModel.finish(countAction); }
  }, [beginProfileCount, profileCountsModel, applyPolicyHintFromError, fetchContentPolicy, guardGuestProfileInteraction, loadPostInteractions, setPersistedLike]);

  const triggerFocusedPostDoubleLike = useCallback((postKey, {
    liked = false,
    postKind = "post",
    authorUserId = null,
  } = {}) => {
    if (!isTabletProfileLayout || liked) return;
    if (focusedPostLikePendingRef.current) return;
    focusedPostLikePendingRef.current = true;
    const run = async () => {
      try {
        await togglePostLike(postKey, { postKind, authorUserId });
      } finally {
        focusedPostLikePendingRef.current = false;
      }
    };
    void run();
  }, [isTabletProfileLayout, togglePostLike]);

  const onFocusedPostMediaTouchStart = useCallback((postKey, deleteTarget = null) => (event) => {
    if (deleteTarget) {
      onDeleteLongPressTouchStart(deleteTarget)(event);
    }
    if (!isTabletProfileLayout) return;
    if ((event.touches?.length || 0) !== 1) {
      focusedPostTouchStartRef.current = null;
      focusedPostTouchMovedRef.current = false;
      return;
    }

    const touch = event.touches?.[0];
    if (!touch) return;

    focusedPostTouchStartRef.current = {
      postKey: String(postKey || ""),
      x: touch.clientX,
      y: touch.clientY,
    };
    focusedPostTouchMovedRef.current = false;
  }, [isTabletProfileLayout, onDeleteLongPressTouchStart]);

  const onFocusedPostMediaTouchMove = useCallback((event) => {
    onDeleteLongPressTouchMove(event);
    if (!isTabletProfileLayout) return;

    const touch = event.touches?.[0];
    const start = focusedPostTouchStartRef.current;
    if (!touch || !start) return;

    if (
      Math.abs(touch.clientX - start.x) > 16
      || Math.abs(touch.clientY - start.y) > 16
    ) {
      focusedPostTouchMovedRef.current = true;
    }
  }, [isTabletProfileLayout, onDeleteLongPressTouchMove]);

  const onFocusedPostMediaTouchCancel = useCallback(() => {
    onDeleteLongPressTouchCancel();
    focusedPostTouchStartRef.current = null;
    focusedPostTouchMovedRef.current = false;
  }, [onDeleteLongPressTouchCancel]);

  const onFocusedPostMediaTouchEnd = useCallback((postKey, {
    liked = false,
    postKind = "post",
    authorUserId = null,
  } = {}) => (event) => {
    const deleteLongPressFired = !!deleteLongPressRef.current?.fired;
    onDeleteLongPressTouchEnd(event);
    if (!isTabletProfileLayout || liked) return;

    const touch = event.changedTouches?.[0];
    const start = focusedPostTouchStartRef.current;
    const moved = focusedPostTouchMovedRef.current;
    const key = String(postKey || "");

    focusedPostTouchStartRef.current = null;
    focusedPostTouchMovedRef.current = false;

    if (deleteLongPressFired || !touch || !start || moved || String(start.postKey || "") !== key) return;

    const now = Date.now();
    const lastTap = focusedPostLastTapRef.current || { postKey: "", time: 0, x: 0, y: 0 };
    const elapsed = now - Number(lastTap.time || 0);
    const dx = Math.abs(Number(lastTap.x || 0) - touch.clientX);
    const dy = Math.abs(Number(lastTap.y || 0) - touch.clientY);
    const isSamePost = String(lastTap.postKey || "") === key;

    if (isSamePost && elapsed > 0 && elapsed < 280 && dx < 24 && dy < 24) {
      event.preventDefault();
      focusedPostLastTapRef.current = { postKey: "", time: 0, x: 0, y: 0 };
      focusedPostTouchLikedAtRef.current = Date.now();
      triggerFocusedPostDoubleLike(key, { liked, postKind, authorUserId });
      return;
    }

    focusedPostLastTapRef.current = {
      postKey: key,
      time: now,
      x: touch.clientX,
      y: touch.clientY,
    };
  }, [isTabletProfileLayout, onDeleteLongPressTouchEnd, triggerFocusedPostDoubleLike]);

  const onFocusedPostMediaDoubleClick = useCallback((postKey, {
    liked = false,
    postKind = "post",
    authorUserId = null,
  } = {}) => (event) => {
    if (!isTabletProfileLayout || liked) return;
    // Suppress synthetic dblclick that fires after a touch-based double-tap
    if (Date.now() - focusedPostTouchLikedAtRef.current < 600) return;
    event.preventDefault();
    focusedPostLastTapRef.current = { postKey: "", time: 0, x: 0, y: 0 };
    triggerFocusedPostDoubleLike(postKey, { liked, postKind, authorUserId });
  }, [isTabletProfileLayout, triggerFocusedPostDoubleLike]);

  const toggleLikesDropdown = useCallback((postKey) => {
    const key = String(postKey || "");
    if (!key) return;
    setLikesExpandedByPostId((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const toggleCommentsDropdown = useCallback((postKey) => {
    const key = String(postKey || "");
    if (!key) return;
    setCommentsExpandedByPostId((prev) => {
      const nextOpen = !prev[key];
      if (nextOpen) void fetchContentPolicy(key);
      return { ...prev, [key]: nextOpen };
    });
  }, [fetchContentPolicy]);

  const toggleRepliesDropdown = useCallback((commentKey) => {
    const key = String(commentKey || "");
    if (!key) return;
    setRepliesExpandedByCommentKey((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const openCommentComposer = useCallback(async (postKey, { postKind = "post", authorUserId = null } = {}) => {
    const key = String(postKey || "");
    if (!key) return;
    const policyEntry = await fetchContentPolicy(key);
    const restriction = resolveCommentRestriction(policyEntry, { postKind, authorUserId });
    if (restriction) {
      toast.error(restriction);
      return;
    }
    setCommentsExpandedByPostId((prev) => ({ ...prev, [key]: true }));
    setNewCommentOpenByPostId((prev) => ({ ...prev, [key]: true }));
  }, [fetchContentPolicy, resolveCommentRestriction]);

  const cancelCommentComposer = useCallback((postKey) => {
    const key = String(postKey || "");
    if (!key) return;
    setNewCommentOpenByPostId((prev) => ({ ...prev, [key]: false }));
    setNewCommentDraftByPostId((prev) => ({ ...prev, [key]: "" }));
  }, []);

  const openReplyComposer = useCallback((commentKey) => {
    const key = String(commentKey || "");
    if (!key) return;
    setReplyOpenByCommentKey((prev) => ({ ...prev, [key]: true }));
  }, []);

  const cancelReplyComposer = useCallback((commentKey) => {
    const key = String(commentKey || "");
    if (!key) return;
    setReplyOpenByCommentKey((prev) => ({ ...prev, [key]: false }));
    setReplyDraftByCommentKey((prev) => ({ ...prev, [key]: "" }));
  }, []);

  const submitCommentDraft = useCallback(async ({ postKey, parentCommentId = null, postKind = "post", authorUserId = null }) => {
    const postId = String(postKey || "");
    if (!postId) return;
    const draftMap = parentCommentId == null ? newCommentDraftByPostId : replyDraftByCommentKey;
    const targetKey = parentCommentId == null ? postId : `${postId}:${parentCommentId}`;
    const text = String(draftMap[targetKey] || "").trim();
    if (!text) return;

    const policyEntry = await fetchContentPolicy(postId);
    if (!profileCountsModel.current()) return;
    const restriction = resolveCommentRestriction(policyEntry, { postKind, authorUserId });
    if (restriction) {
      toast.error(restriction);
      return;
    }

    const countAction = beginProfileCount(postId, 'commentCount');
    if (!countAction) return;
    if (parentCommentId == null) {
      setSubmittingCommentByPostId((prev) => ({ ...prev, [postId]: true }));
    } else {
      setSubmittingReplyByCommentKey((prev) => ({ ...prev, [targetKey]: true }));
    }

    try {
      const response = await axios.post(`/rora/main/content/${postId}/interaction`, {
        text,
        parent_comment_id: parentCommentId,
      });
      if (!profileCountsModel.finish(countAction, response.data)) return;

      if (parentCommentId == null) {
        setNewCommentDraftByPostId((prev) => ({ ...prev, [postId]: "" }));
        setNewCommentOpenByPostId((prev) => ({ ...prev, [postId]: false }));
      } else {
        setReplyDraftByCommentKey((prev) => ({ ...prev, [targetKey]: "" }));
        setReplyOpenByCommentKey((prev) => ({ ...prev, [targetKey]: false }));
        setRepliesExpandedByCommentKey((prev) => ({ ...prev, [targetKey]: true }));
      }

      await loadPostInteractions(postId, { force: true });
    } catch (error) {
      if (!profileCountsModel.current()) return;
      const message = error?.response?.data?.error
        || error?.response?.data?.message
        || "Failed to submit comment.";
      if (Number(error?.response?.status) === 403) {
        applyPolicyHintFromError(postId, message);
      }
      toast.error(message);
    } finally {
      profileCountsModel.finish(countAction);
      if (profileCountsModel.current()) {
        if (parentCommentId == null) {
          setSubmittingCommentByPostId((prev) => ({ ...prev, [postId]: false }));
        } else {
          setSubmittingReplyByCommentKey((prev) => ({ ...prev, [targetKey]: false }));
        }
      }
    }
  }, [
    beginProfileCount,
    profileCountsModel,
    applyPolicyHintFromError,
    fetchContentPolicy,
    loadPostInteractions,
    newCommentDraftByPostId,
    replyDraftByCommentKey,
    resolveCommentRestriction,
  ]);

  const saveOwnedComment = useCallback(async ({ postKey, comment }) => {
    const postId = String(postKey || "");
    const commentId = String(comment?.id || "");
    const key = `${postId}:${commentId}`;
    const text = String(editingComment?.key === key ? editingComment.text : "").trim();
    if (!postId || !commentId || !text || mutatingCommentKey) return;
    const countAction = beginProfileCount(postId, 'commentCount');
    if (!countAction) return;
    setMutatingCommentKey(key);
    try {
      const response = await axios.patch(`/rora/main/content/${postId}/interactions/${commentId}`, { text });
      if (!profileCountsModel.finish(countAction, response.data)) return;
      setEditingComment(null);
      await loadPostInteractions(postId, { force: true });
    } catch (error) {
      if (!profileCountsModel.current()) return;
      toast.error(error?.response?.data?.error || "Could not edit this comment.");
    } finally {
      profileCountsModel.finish(countAction);
      if (profileCountsModel.current()) setMutatingCommentKey("");
    }
  }, [beginProfileCount, editingComment, loadPostInteractions, mutatingCommentKey, profileCountsModel]);

  const deleteOwnedComment = useCallback(async ({ postKey, comment }) => {
    const postId = String(postKey || "");
    const commentId = String(comment?.id || "");
    const key = `${postId}:${commentId}`;
    if (!postId || !commentId || mutatingCommentKey) return;
    const countAction = beginProfileCount(postId, 'commentCount');
    if (!countAction) return;
    setMutatingCommentKey(key);
    try {
      const response = await axios.delete(`/rora/main/content/${postId}/interactions/${commentId}`);
      if (!profileCountsModel.finish(countAction, response.data)) return;
      setConfirmDeleteCommentKey("");
      setEditingComment(null);
      await loadPostInteractions(postId, { force: true });
    } catch (error) {
      if (!profileCountsModel.current()) return;
      toast.error(error?.response?.data?.error || "Could not delete this comment.");
    } finally {
      profileCountsModel.finish(countAction);
      if (profileCountsModel.current()) setMutatingCommentKey("");
    }
  }, [beginProfileCount, loadPostInteractions, mutatingCommentKey, profileCountsModel]);

  const resolvePostOverlayCopy = useCallback((item) => {
    const postKey = String(item?.rawPostId || item?.id || "");
    const caption = String(item?.text || "").trim() || "Shared on Main.";
    const comments = (postInteractionsById[postKey]?.comments?.parents || [])
      .slice(0, 5)
      .map((row) => String(row?.text || "").trim())
      .filter(Boolean);
    const cycle = [caption, ...comments];
    if (cycle.length === 0) return "Shared on Main.";
    return cycle[overlayCycleTick % cycle.length];
  }, [overlayCycleTick, postInteractionsById]);

  // Ordinary Profile Verse cards keep their inline comments. A Main-post link
  // explicitly selects the existing full post renderer until it is dismissed.
  const isPostsMode = friendsPanelMode === 'posts' && /^[1-9][0-9]{0,18}$/.test(linkedPostId);
  // Phone taps a post → show the same inline, vertically-scrollable focused-post
  // feed that tablet uses (full posts: media, caption, likes, comments), rather
  // than a fullscreen image lightbox. Matches how main posts behave.
  const showInlinePostFocus = (isTabletProfileLayout || isPhone) && isPostsMode;
  const profileFriends = profile?.friends?.friends || [];
  const showFriendsPanel = isSelf || (!!user?.id && routeProfileState.status !== "private");
  const friendsPanelTitle = isSelf ? "Friends List" : "Mutual Friends";
  const friendsPanelCountLabel = isSelf ? "Friends" : (isPhone ? "Mutuals" : "Mutual friends");
  const friendsPanelEmptyLabel = isSelf ? "No friends yet." : "No mutual friends yet.";
  const isFriendsCollapsed = !isPostsMode && friendsCollapsed;
  const ownerPerspective = isSelf ? "your" : "the";
  const profileBio = normalizeBioText(profile?.core?.bio);
  const profileAvatar = normalizeAvatarSource(profile?.core?.profilePicture);
  const profileShareCornerButton = isGuestProfileShareMode ? null : (
    <button
      type="button"
      className="main-profile-corner-share"
      onClick={shareProfilePage}
    >
      <span>Share</span>
      <Send size={12} />
    </button>
  );
  const isLimitedPrivateProfile = routeProfileState.status === "private" && !isSelf;
  const friendsPanelClassName = [
    "main-profile-friends-panel",
    isPostsMode ? "is-posts-mode" : "is-friends-mode",
    isFriendsCollapsed ? "is-collapsed" : "",
    !showFriendsPanel ? "is-panel-hidden" : "",
  ].filter(Boolean).join(" ");

  // Diagnostic: log every render's panel decision
  logProfileDebug("debug", "[ProfilePanel] render", {
    friendsPanelMode,
    isPostsMode,
    showFriendsPanel,
    isFriendsCollapsed,
    friendsCollapsed,
    focusedPostId,
    isSelf,
    className: friendsPanelClassName,
  });

  const renderActorName = (actor = {}, { className = "" } = {}) => {
    const name = actorDisplayName(actor);
    const isClickable = canOpenActorProfile(actor);
    if (!isClickable) {
      return <span className={className}>{name}</span>;
    }
    return (
      <button
        type="button"
        className={`main-profile-actor-link${className ? ` ${className}` : ""}`}
        onClick={() => openActorProfile(actor)}
      >
        {name}
      </button>
    );
  };

  const renderCommentActorName = (actor = {}, { className = "" } = {}) => {
    const name = actorDisplayName(actor);
    const isClickable = canOpenCommentActorProfile(actor);
    if (!isClickable) {
      return <span className={className}>{name}</span>;
    }
    return (
      <button
        type="button"
        className={`main-profile-actor-link${className ? ` ${className}` : ""}`}
        onClick={() => openCommentActorProfile(actor)}
      >
        {name}
      </button>
    );
  };

  const renderCommentActorAvatar = (actor = {}) => {
    const name = actorDisplayName(actor);
    const avatar = actor?.profilePicture ? (
      <ProtectedImage src={actor.profilePicture} alt={name} />
    ) : (
      <div className="main-profile-thread-avatar-fallback">
        {String(name || "U").charAt(0).toUpperCase()}
      </div>
    );
    const isClickable = canOpenCommentActorProfile(actor);
    if (!isClickable) {
      return avatar;
    }
    return (
      <button
        type="button"
        className="main-profile-thread-avatar-button"
        onClick={() => openCommentActorProfile(actor)}
        aria-label={`Open ${name} profile`}
      >
        {avatar}
      </button>
    );
  };

  const renderFriendsList = (collapsed = false) => (
    <div className="main-profile-friends-list">
      {profileFriends.map((friend) => {
        const displayName = friend?.displayName || friend?.username || "Unknown";
        const username = friend?.username || "user";
        const statusCopy = friendPresenceCopy(friend?.presenceStatus, username);
        return (
          <button
            key={`friend-${friend.userId}`}
            type="button"
            className="main-profile-friend-row"
            onClick={() => {
              setPhoneFriendsOpen(false);
              // The row already knows the username: straight to the profile,
              // whose resolve makes every check (pullUser only mapped id to name).
              if (!friend?.username || !openProfileByUsername(friend.username)) void openProfileForUser(friend.userId);
            }}
          >
            <span className="main-profile-friend-avatar-wrap">
              {friend.profilePicture ? (
                <ProtectedImage src={friend.profilePicture} alt={username} />
              ) : (
                <span className="main-profile-friend-avatar-fallback">
                  {String(displayName).charAt(0).toUpperCase()}
                </span>
              )}
              <span className={`main-presence-dot ${statusClass(friend.presenceStatus)} main-profile-friend-presence`} />
            </span>
            <span className="main-profile-friend-copy" aria-hidden={collapsed}>
              <p>{displayName}</p>
              <span>{statusCopy}</span>
            </span>
          </button>
        );
      })}
      {profileFriends.length === 0 ? (
        <p className={`main-profile-no-friends${collapsed ? " is-collapsed" : ""}`}>{friendsPanelEmptyLabel}</p>
      ) : null}
    </div>
  );

  const renderFocusedPostsList = () => (
    <div className="main-profile-post-focus-list">
      {orderedFocusedPosts.length === 0 ? (
        <div className="main-empty-state">
          <p>No posts to preview yet.</p>
        </div>
      ) : (
        orderedFocusedPosts.map((post) => {
          const postKey = String(post.rawPostId || post.id);
          const hasInteractionData = Object.prototype.hasOwnProperty.call(postInteractionsById, postKey);
          const interactionData = postInteractionsById[postKey] || normalizePostInteractions([], user?.id);
          const isLoadingInteractions = !!loadingPostInteractionsById[postKey];
          const rawLikes = interactionData?.likes || [];
          const viewerOverride = viewerLikedOverrideByPostId[postKey];
          const persistedLiked = !!persistedLikedByPostId[postKey];
          const isSavedFocusedPost = post.source === "saved";
          const viewerActor = {
            userId: user?.id ?? null,
            username: user?.username || "you",
            displayName: user?.name || user?.username || "You",
            profilePicture: user?.pfp || "",
            profileVisibility: "public",
          };
          const viewerLiked = typeof viewerOverride === "boolean"
            ? viewerOverride
            : (rawLikes.length > 0 ? !!interactionData?.viewerLiked : (isSavedFocusedPost ? false : persistedLiked));
          let likes = [...rawLikes];
          if (viewerLiked && !likes.some((actor) => actorKey(actor) === actorKey(viewerActor))) {
            likes = [viewerActor, ...likes];
          }
          if (!viewerLiked) {
            likes = likes.filter((actor) => actorKey(actor) !== actorKey(viewerActor));
          }
          const likeFallbackCount = Number(
            profilePostCounts[post.countPostId]?.likeCount ??
            postLikeCountOverrideById[postKey] ??
            (hasInteractionData ? likes.length : null) ??
            post.likeCount ??
            likes.length
          ) || 0;
          const likeSummary = formatLikeSentence({
            likes,
            viewerUserId: user?.id,
            viewerUsername: user?.username,
            fallbackCount: likeFallbackCount,
            canonicalCount: profilePostCounts[post.countPostId]?.likeCount,
            ownerPerspective,
          });
          const likesHidden = likeSummary.hiddenActors || [];
          const likesExpandable = likesHidden.length > 0;
          const likesExpanded = !!likesExpandedByPostId[postKey];
          const likesSearch = String(likesSearchByPostId[postKey] || "").toLowerCase();
          const likesFiltered = likesHidden.filter((actor) => {
            const display = String(actor?.displayName || "").toLowerCase();
            return !likesSearch || display.includes(likesSearch);
          });
          const postActor = {
            userId: Number(post.userId || profile?.core?.userId || targetUserId),
            username: post.username,
            displayName: post.displayName,
            profileVisibility: post.profileVisibility || profile?.core?.profileVisibility || "public",
          };
          const postPolicyUi = resolvePolicyUiState(postKey, {
            postKind: "post",
            authorUserId: postActor.userId,
          });
          const postVideoMeta = normalizeVideoMeta(post.videoMeta);
          const postTrimStartSec = Number.isFinite(Number(postVideoMeta?.trimStartMs))
            ? Number(postVideoMeta.trimStartMs) / 1000
            : null;
          const postTrimEndSec = Number.isFinite(Number(postVideoMeta?.trimEndMs))
            ? Number(postVideoMeta.trimEndMs) / 1000
            : null;
          const postCoverSec = Number.isFinite(Number(postVideoMeta?.coverTimeMs))
            ? Number(postVideoMeta.coverTimeMs) / 1000
            : null;
          const mediaUrls = Array.isArray(post.mediaUrls) && post.mediaUrls.length > 0
            ? post.mediaUrls
            : (post.mediaUrl ? [post.mediaUrl] : []);
          const activeIndex = mediaUrls.length > 0
            ? Math.min(Number(postMediaIndexByPostId[postKey] || 0), mediaUrls.length - 1)
            : 0;
          const activeMediaUrl = mediaUrls[activeIndex] || "";
          const baselineAspect = mediaUrls.length > 1
            ? Number(postBaselineAspectByPostId[postKey] || 0.72)
            : null;
          const parentComments = interactionData?.comments?.parents || [];
          const commentsCount = profilePostCounts[post.countPostId]?.commentCount ?? Math.max(parentComments.length, Number(post.commentCount || 0));
          const commentsExpanded = !!commentsExpandedByPostId[postKey];
          const commentsPanelOpen = commentsExpanded || !!newCommentOpenByPostId[postKey];
          const isHighlightedPost = highlightedPostKey === postKey;
          const isDeleteTarget = String(deletePendingTarget?.postKey || "") === postKey;
          const canLongPressDelete = isTabletProfileLayout && isSelf && mode === "content" && !isSavedFocusedPost;

          return (
            <article
              key={`focused-post-${postKey}`}
              className={`main-profile-focused-post-card${isHighlightedPost ? " is-focus-hit" : ""}${isDeleteTarget ? " is-delete-target" : ""}${canLongPressDelete ? " can-long-press-delete" : ""}`}
              data-post-key={postKey}
              data-count-post-id={profileCountIdsByKey.get(postKey) || undefined}
            >
              <header className="main-profile-focused-post-head">
                <div className="main-profile-focused-post-user">
                  {post.profilePicture ? (
                    <ProtectedImage src={post.profilePicture} alt={actorDisplayName(postActor)} />
                  ) : (
                    <div className="main-profile-focused-avatar-fallback">
                      {String(actorDisplayName(postActor) || "U").charAt(0).toUpperCase()}
                    </div>
                  )}
                  <p>{renderActorName(postActor, { className: "main-profile-focused-author-name" })}</p>
                </div>
                {!isSavedFocusedPost ? (
                  <div className="main-profile-focused-post-actions">
                    <button
                      type="button"
                      className={`main-profile-focused-icon-btn is-like${viewerLiked ? " is-active" : ""}`}
                      onClick={() => {
                        void togglePostLike(postKey, { postKind: "post", authorUserId: postActor.userId });
                      }}
                      aria-label="Like post"
                      title={postPolicyUi.likeDisabled ? "Likes disabled" : "Like post"}
                      disabled={postPolicyUi.likeDisabled}
                    >
                      <Heart size={27} className={`main-profile-focused-heart${viewerLiked ? " is-liked" : ""}`} />
                    </button>
                    <button
                      type="button"
                      className="main-profile-focused-icon-btn is-comment"
                      onClick={() => {
                        void openCommentComposer(postKey, { postKind: "post", authorUserId: postActor.userId });
                      }}
                      aria-label="Comment on post"
                      title={postPolicyUi.commentDisabled ? postPolicyUi.commentReason : "Comment on post"}
                      disabled={postPolicyUi.commentDisabled}
                    >
                      <MessageCircle size={27} />
                    </button>
                    <button
                      type="button"
                      className="main-profile-focused-icon-btn is-share"
                      onClick={() => {
                        shareProfilePost(post);
                      }}
                      aria-label="Share post"
                      title="Share post"
                    >
                      <Send size={24} />
                    </button>
                  </div>
                ) : null}
              </header>

              <div className="main-profile-focused-post-media">
                {mediaUrls.length > 0 ? (
                  <div
                    ref={(node) => setFocusedCarouselViewportRef(postKey, node)}
                    className="main-profile-focused-post-media-viewport"
                    data-profile-carousel={mediaUrls.length > 1 ? "true" : undefined}
                    style={baselineAspect ? { aspectRatio: `${baselineAspect}`, minHeight: "300px", maxHeight: "1200px" } : undefined}
                    onScroll={mediaUrls.length > 1 ? (event) => syncFocusedCarouselIndex(postKey, mediaUrls.length, event) : undefined}
                    onDoubleClick={onFocusedPostMediaDoubleClick(postKey, { liked: viewerLiked, postKind: "post", authorUserId: postActor.userId })}
                    onTouchStart={onFocusedPostMediaTouchStart(postKey, canLongPressDelete ? {
                      postKey,
                      postKind: "post",
                      surface: "focused-post",
                    } : null)}
                    onTouchMove={onFocusedPostMediaTouchMove}
                    onTouchEnd={onFocusedPostMediaTouchEnd(postKey, { liked: viewerLiked, postKind: "post", authorUserId: postActor.userId })}
                    onTouchCancel={onFocusedPostMediaTouchCancel}
                    onContextMenu={canLongPressDelete ? onDeleteLongPressContextMenu : undefined}
                  >
                    {(mediaUrls.length > 1 ? mediaUrls : [activeMediaUrl]).map((url, index) => (
                      <div key={`focused-media-${postKey}-${index}`} className="main-profile-focused-media-slide">
                        {isVideoUrl(url) ? (
                          <ProtectedVideo
                            src={url}
                            controls
                            preload="metadata"
                            className="main-profile-focused-media-asset"
                            onLoadedMetadata={(event) => {
                              const media = event.currentTarget;
                              const seek = Number.isFinite(postCoverSec) ? postCoverSec : postTrimStartSec;
                              if (Number.isFinite(seek) && seek > 0) {
                                try { media.currentTime = seek; } catch { /* ignore */ }
                              }
                            }}
                            onPlay={(event) => {
                              const media = event.currentTarget;
                              if (Number.isFinite(postTrimStartSec) && media.currentTime < Math.max(0, postTrimStartSec - 0.05)) {
                                try { media.currentTime = postTrimStartSec; } catch { /* ignore */ }
                              }
                            }}
                            onTimeUpdate={(event) => {
                              const media = event.currentTarget;
                              if (Number.isFinite(postTrimEndSec) && media.currentTime >= postTrimEndSec) {
                                media.pause();
                                const fallback = Number.isFinite(postTrimStartSec) ? postTrimStartSec : 0;
                                try { media.currentTime = fallback; } catch { /* ignore */ }
                              }
                            }}
                          />
                        ) : (
                          <ProtectedImage
                            src={url}
                            alt={post.text || "Focused post"}
                            className={`main-profile-focused-media-asset${isPhone ? " is-zoomable" : ""}`}
                            onLoad={mediaUrls.length > 1 && index === 0 ? (event) => captureCarouselBaseline(postKey, event) : undefined}
                            role="button" tabIndex={0} aria-label="Open image"
                            onClick={event => { event.currentTarget.focus({ preventScroll: true }); openPhoneFullImage(postKey); }}
                            onKeyDown={event => { if (['Enter', ' '].includes(event.key)) { event.preventDefault(); event.stopPropagation(); openPhoneFullImage(postKey); } }}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="main-profile-media-fallback">Preview unavailable</div>
                )}

                {mediaUrls.length > 1 ? (
                  <>
                    <button
                      type="button"
                      className="main-profile-focused-media-nav is-left"
                      onClick={() => shiftFocusedPostMedia(postKey, -1, mediaUrls.length)}
                      aria-label="Previous media"
                      title="Previous media"
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <button
                      type="button"
                      className="main-profile-focused-media-nav is-right"
                      onClick={() => shiftFocusedPostMedia(postKey, 1, mediaUrls.length)}
                      aria-label="Next media"
                      title="Next media"
                    >
                      <ChevronRight size={14} />
                    </button>
                    <span className="main-profile-focused-media-count">
                      {activeIndex + 1}/{mediaUrls.length}
                    </span>
                  </>
                ) : null}
              </div>

              <div className="main-profile-focused-post-caption">
                <p>
                  <MentionRichText
                    text={post.text || "Shared on Main."}
                    mentionClassName="main-mention-inline-btn"
                    onMentionClick={openProfileByMention}
                  />
                </p>
                <span>{formatRelativeAge(post.createdAt)}</span>
              </div>

              {isSavedFocusedPost ? (
                <div className="main-media-tile-actions">
                  <button
                    type="button"
                    className={`main-media-tile-action${viewerLiked ? " is-on is-liked" : ""}`}
                    onClick={() => {
                      void togglePostLike(postKey, { postKind: "post", authorUserId: postActor.userId });
                    }}
                    aria-label={`${viewerLiked ? "Unlike" : "Like"} post, ${likeFallbackCount} like${likeFallbackCount === 1 ? "" : "s"}`}
                  >
                    <Heart size={14} fill={viewerLiked ? "currentColor" : "none"} />
                    {likeFallbackCount}
                  </button>
                  <button
                    type="button"
                    className="main-media-tile-action"
                    onClick={() => {
                      if (commentsCount > 0) {
                        toggleCommentsDropdown(postKey);
                        return;
                      }
                      void openCommentComposer(postKey, { postKind: "post", authorUserId: postActor.userId });
                    }}
                    aria-label={`${commentsCount} comment${commentsCount === 1 ? "" : "s"}`}
                  >
                    <MessageCircle size={14} />
                    {commentsCount}
                  </button>
                  <button
                    type="button"
                    className="main-media-tile-action is-on is-saved"
                    disabled
                  >
                    <Bookmark size={14} fill="currentColor" />
                    Saved
                  </button>
                  <button
                    type="button"
                    className="main-media-tile-action"
                    onClick={() => {
                      void shareProfilePost(post);
                    }}
                  >
                    <Share2 size={14} />
                    Share
                  </button>
                  <button
                    type="button"
                    className="main-media-tile-action"
                    onClick={() => enterVerseFromProfilePost(post)}
                    disabled={!normalizeVerseKey(post.sourceVerseKey)}
                  >
                    <ArrowUpRight size={14} />
                    Enter
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className={`main-profile-focused-post-likes${likesExpandable ? " is-clickable" : ""}`}
                    onClick={likesExpandable ? () => toggleLikesDropdown(postKey) : undefined}
                    disabled={!likesExpandable}
                  >
                    {likeSummary.text}
                  </button>

                  {likesExpandable && likesExpanded ? (
                    <div className="main-profile-focused-like-users">
                      <input
                        type="text"
                        value={likesSearchByPostId[postKey] || ""}
                        placeholder="Search display names"
                        onChange={(event) => setLikesSearchByPostId((prev) => ({ ...prev, [postKey]: event.target.value }))}
                      />
                      <div className="main-profile-focused-like-users-list">
                        {likesFiltered.length === 0 ? (
                          <p className="main-muted-copy">No matches.</p>
                        ) : (
                          likesFiltered.map((actor) => (
                            <p key={`like-user-${postKey}-${actorKey(actor)}`}>
                              {renderActorName(actor)}
                            </p>
                          ))
                        )}
                      </div>
                    </div>
                  ) : null}

                  {commentsCount === 0 ? (
                    <p className="main-profile-focused-post-comments-toggle is-empty">No comments yet.</p>
                  ) : (
                    <button
                      type="button"
                      className="main-profile-focused-post-comments-toggle"
                      onClick={() => toggleCommentsDropdown(postKey)}
                    >
                      {commentsCount} comments
                    </button>
                  )}
                </>
              )}

              <div className={`main-profile-focused-comments-panel main-profile-collapse${commentsPanelOpen ? " is-open" : ""}`}>
                <div className="main-profile-collapse-inner">
                  {isLoadingInteractions && !commentsPanelOpen ? (
                    <LoadingState compact className="main-muted-copy" />
                  ) : (
                    renderThreadList({
                      postKey,
                      interactionData,
                      postKind: "post",
                      ownerUserId: targetUserId,
                      ownerUsername: profile?.core?.username || "",
                      emptyLabel: "No comments yet.",
                      composerButtonLabel: "Add a comment",
                      expectedCount: commentsCount,
                      unavailableLabel: "Comments could not be loaded right now.",
                    })
                  )}
                </div>
              </div>
            </article>
          );
        })
      )}
    </div>
  );

  const renderPhonePostViewer = () => {
    if (!phonePostViewerOpen || phoneViewerScopeRef.current?.targetUserId !== targetUserId
      || !nativeSessionBoundary.current(phoneViewerScopeRef.current?.account)) return null;
    const viewerKey = String(phoneViewerPostKey || '');
    const post = orderedFocusedPosts.find(row => String(row.rawPostId || row.id || '') === viewerKey);
    // A removed selection never falls back to a different person's post.
    if (!post || post.unavailable || postMediaView(post).unavailable) return null;
    const urls = post.mediaUrls?.length ? post.mediaUrls : post.mediaUrl ? [post.mediaUrl] : [];
    if (!urls.length) return null;
    return <PostImageGallery key={`${targetUserId}:${viewerKey}`} post={post} verseId={post.imageVerseId ?? (post.imageVerseId === null ? null : 0)}
      items={urls.map(url => ({ url, kind: isVideoUrl(url) ? 'video' : 'image' }))}
      startIndex={Math.min(Number(postMediaIndexByPostId[viewerKey] || 0), urls.length - 1)} videoMeta={normalizeVideoMeta(post.videoMeta)}
      onIndexChange={index => scrollFocusedPostMediaTo(viewerKey, index, urls.length, 'auto')} onClose={closePhonePostViewer} />;
  };

  const renderThreadList = ({
    postKey,
    interactionData,
    postKind = "post",
    ownerUserId,
    ownerUsername,
    emptyLabel = "No comments yet.",
    composerButtonLabel = "Add a comment",
    expectedCount = 0,
    unavailableLabel = "Comments could not be loaded right now.",
  }) => {
    const parentComments = sortCommentsOwnerFirst(
      interactionData?.comments?.parents || [],
      ownerUserId,
      ownerUsername
    );
    const repliesByParent = interactionData?.comments?.repliesByParent || {};
    const isTopComposerOpen = !!newCommentOpenByPostId[postKey];
    const topDraft = newCommentDraftByPostId[postKey] || "";
    const isSubmittingTop = !!submittingCommentByPostId[postKey];
    const policyUi = resolvePolicyUiState(postKey, { postKind, authorUserId: ownerUserId });
    const commentRestriction = policyUi.commentReason || "";
    const canCompose = !commentRestriction;
    const viewerId = Number(user?.id);
    const viewerHandle = normalizeHandle(user?.username).toLowerCase();
    const isOwnComment = (comment) => {
      const actorId = Number(comment?.actor?.userId);
      if (Number.isFinite(viewerId) && Number.isFinite(actorId) && viewerId === actorId) return true;
      const actorHandle = normalizeHandle(comment?.actor?.username).toLowerCase();
      return Boolean(viewerHandle && actorHandle && viewerHandle === actorHandle);
    };
    const renderCommentManagement = (comment, commentKey) => {
      if (!isOwnComment(comment)) return null;
      const isEditing = editingComment?.key === commentKey;
      const isMutating = mutatingCommentKey === commentKey;
      if (isEditing) {
        return (
          <form className="main-profile-thread-comment-edit" onSubmit={(event) => { event.preventDefault(); void saveOwnedComment({ postKey, comment }); }}>
            <textarea autoFocus maxLength={2000} value={editingComment.text} disabled={isMutating} onChange={(event) => setEditingComment({ key: commentKey, text: event.target.value })} />
            <button type="submit" disabled={isMutating || !editingComment.text.trim()}>Save</button>
            <button type="button" disabled={isMutating} onClick={() => setEditingComment(null)}>Cancel</button>
          </form>
        );
      }
      return (
        <div className="main-profile-thread-comment-manage">
          <button type="button" disabled={isMutating} onClick={() => setEditingComment({ key: commentKey, text: comment.text || "" })}>Edit</button>
          {confirmDeleteCommentKey === commentKey ? (
            <>
              <button type="button" disabled={isMutating} onClick={() => setConfirmDeleteCommentKey("")}>Keep</button>
              <button type="button" className="is-danger" disabled={isMutating} onClick={() => void deleteOwnedComment({ postKey, comment })}>Delete</button>
            </>
          ) : (
            <button type="button" disabled={isMutating} onClick={() => setConfirmDeleteCommentKey(commentKey)}>Delete</button>
          )}
        </div>
      );
    };

    return (
      <div className="main-profile-thread-shell">
        {isTopComposerOpen ? (
          <div className="main-profile-inline-compose">
            <button
              type="button"
              className="main-profile-inline-compose-close"
              onClick={() => cancelCommentComposer(postKey)}
              aria-label="Cancel comment"
            >
              <X size={14} />
            </button>
            <textarea
              autoFocus
              value={topDraft}
              placeholder={composerButtonLabel}
              onChange={(event) => setNewCommentDraftByPostId((prev) => ({ ...prev, [postKey]: event.target.value }))}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  submitCommentDraft({
                    postKey,
                    parentCommentId: null,
                    postKind,
                    authorUserId: ownerUserId,
                  });
                }
              }}
              disabled={!canCompose}
            />
            {isSubmittingTop ? <p className="main-muted-copy">Posting...</p> : null}
          </div>
        ) : (
          <button
            type="button"
            className="main-profile-thread-compose-trigger"
            onClick={() => {
              void openCommentComposer(postKey, { postKind, authorUserId: ownerUserId });
            }}
            disabled={!canCompose}
            title={commentRestriction || composerButtonLabel}
          >
            {composerButtonLabel}
          </button>
        )}
        {commentRestriction ? <p className="main-profile-policy-note">{commentRestriction}</p> : null}

        {parentComments.length === 0 ? (
          <p className="main-muted-copy">{expectedCount > 0 ? unavailableLabel : emptyLabel}</p>
        ) : (
          parentComments.map((comment) => {
            const commentKey = `${postKey}:${comment.id}`;
            const repliesOpen = !!repliesExpandedByCommentKey[commentKey];
            const replyComposerOpen = !!replyOpenByCommentKey[commentKey];
            const replyDraft = replyDraftByCommentKey[commentKey] || "";
            const isSubmittingReply = !!submittingReplyByCommentKey[commentKey];
            const replies = sortCommentsOwnerFirst(repliesByParent[String(comment.id)] || [], ownerUserId, ownerUsername);
            const isOwner = isOwnerActor(comment?.actor, ownerUserId, ownerUsername);
            const isHighlightedComment = highlightedCommentKey === commentKey;

            return (
              <article
                key={`thread-comment-${commentKey}`}
                className={`main-profile-thread-comment-card${isHighlightedComment ? " is-focus-hit" : ""}`}
                data-comment-id={String(comment.id)}
                data-comment-key={commentKey}
              >
                <header className="main-profile-thread-comment-head">
                  {renderCommentActorAvatar(comment.actor)}
                  <div>
                    <p>
                      {renderCommentActorName(comment.actor, { className: "main-profile-actor-inline" })}
                      {isOwner ? <span className="main-profile-thread-owner-crown"><CrownI size={10} /></span> : null}
                    </p>
                    <span><CommentTime value={comment.createdAt} /></span>
                  </div>
                </header>
                <p className="main-profile-thread-comment-text">{comment.text}<EditedMark edited={comment.editedAt} /></p>
                {renderCommentManagement(comment, commentKey)}
                <button
                  type="button"
                  className="main-profile-thread-reply-btn"
                  onClick={() => openReplyComposer(commentKey)}
                  disabled={!canCompose}
                  title={commentRestriction || "Reply"}
                >
                  Reply
                </button>

                {replyComposerOpen ? (
                  <div className="main-profile-inline-compose is-reply">
                    <button
                      type="button"
                      className="main-profile-inline-compose-close"
                      onClick={() => cancelReplyComposer(commentKey)}
                      aria-label="Cancel reply"
                    >
                      <X size={14} />
                    </button>
                    <textarea
                      autoFocus
                      value={replyDraft}
                      placeholder="Write a reply"
                      onChange={(event) => setReplyDraftByCommentKey((prev) => ({ ...prev, [commentKey]: event.target.value }))}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && !event.shiftKey) {
                          event.preventDefault();
                          submitCommentDraft({
                            postKey,
                            parentCommentId: comment.id,
                            postKind,
                            authorUserId: ownerUserId,
                          });
                        }
                      }}
                      disabled={!canCompose}
                    />
                    {isSubmittingReply ? <p className="main-muted-copy">Posting reply...</p> : null}
                  </div>
                ) : null}

                {replies.length > 0 ? (
                  <button
                    type="button"
                    className="main-profile-thread-view-replies"
                    onClick={() => toggleRepliesDropdown(commentKey)}
                  >
                    {repliesOpen ? "Hide replies" : `View ${replies.length} ${replies.length === 1 ? "reply" : "replies"}`}
                  </button>
                ) : null}

                {replies.length > 0 ? (
                  <div className={`main-profile-thread-replies-wrap main-profile-collapse${repliesOpen ? " is-open" : ""}`}>
                    <div className="main-profile-collapse-inner">
                      <div className="main-profile-thread-replies-list">
                        {replies.map((reply) => {
                          const replyIsOwner = isOwnerActor(reply?.actor, ownerUserId, ownerUsername);
                          const replyKey = `${postKey}:${reply.id}`;
                          const isHighlightedReply = highlightedCommentKey === replyKey;
                          return (
                            <article
                              key={`thread-reply-${postKey}-${reply.id}`}
                              className={`main-profile-thread-comment-card is-reply${isHighlightedReply ? " is-focus-hit" : ""}`}
                              data-comment-id={String(reply.id)}
                              data-comment-key={replyKey}
                            >
                              <header className="main-profile-thread-comment-head">
                                {renderCommentActorAvatar(reply.actor)}
                                <div>
                                  <p>
                                    {renderCommentActorName(reply.actor, { className: "main-profile-actor-inline" })}
                                    {replyIsOwner ? <span className="main-profile-thread-owner-crown"><CrownI size={10} /></span> : null}
                                  </p>
                                  <span><CommentTime value={reply.createdAt} /></span>
                                </div>
                              </header>
                              <p className="main-profile-thread-comment-text">{reply.text}<EditedMark edited={reply.editedAt} /></p>
                              {renderCommentManagement(reply, replyKey)}
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <section className={`main-section main-profile-section${isPhone ? " is-phone-profile" : ""}`}>
        <div className="main-empty-state">
          <LoadingState />
        </div>
      </section>
    );
  }

  if (blockedByViewer && !profile) {
    return (
      <section className={`main-section main-profile-section${isPhone ? " is-phone-profile" : ""}`}>
        <div className="main-empty-state" data-role="profile-blocked-by-viewer">
          <p>{`You blocked @${blockedByViewer.username}.`}</p>
          <button
            type="button"
            onClick={async () => {
              const result = await openBlock(blockedByViewer);
              if (result?.action === "cleared") await reloadProfileSurface();
            }}
          >
            Unblock
          </button>
        </div>
      </section>
    );
  }

  if (error || !profile) {
    return (
      <section className={`main-section main-profile-section${isPhone ? " is-phone-profile" : ""}`}>
        <div className="main-empty-state is-error">
          <p>{error || "Profile unavailable."}</p>
          <button type="button" onClick={() => void reloadProfileSurface()}>Retry</button>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={pullRefreshRoot}
      className={`main-section main-profile-section${isPhone ? " is-phone-profile" : ""}`}
      data-phone-profile-view={isPhone ? (phonePostViewerOpen ? "post" : isSelf ? "self" : isLimitedPrivateProfile ? "limited" : isFriend ? "friend" : "outsider") : undefined}
    >
      <div className={`main-profile-pull-indicator${pullRefreshState === 'refreshing' ? ' is-refreshing' : ''}`} role="status" aria-label={pullRefreshState === 'refreshing' ? 'Refreshing profile' : undefined}><span /></div>
      {visualPreload ? (
        <div aria-hidden="true" style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, overflow: "hidden", opacity: 0, pointerEvents: "none" }}>
          {visualPreload.urls.map((url) => (
            <ProtectedImage key={url} src={url} alt="" onLoad={() => markVisualLoaded(url)} onError={() => markVisualLoaded(url)} />
          ))}
        </div>
      ) : null}
      <ErrorToast message={pullRefreshState === 'failed' ? 'Could not refresh this profile. Pull down to try again.' : ''} id="profile-refresh-error" />
      <div className="main-profile-grid">
        <div className="main-profile-content-panel">
          {isSelf ? (
            <div
              ref={ownerMenuRef}
              className={`main-profile-corner-actions main-profile-owner-corner${ownerMenuOpen ? " is-open" : ""}`}
            >
              <button
                type="button"
                className="main-profile-corner-edit"
                onClick={openProfileEditOverlay}
                disabled={!ownerMenuOpen}
              >
                Edit profile
              </button>
              {/* The Verse library a profile shows (every profile: the server
                  sends profile_verse_library_v1) has nothing to select, and its
                  delete toolbar is not rendered, so "Delete posts" would only
                  hide "Load more" with no way back. Offered for Main posts only. */}
              {!isTabletProfileLayout && !profileIsVerseLibrary ? (
                <button
                  type="button"
                  className="main-profile-corner-edit main-profile-corner-delete"
                  onClick={enterDeleteSelectionMode}
                  disabled={!ownerMenuOpen}
                >
                  Delete posts
                </button>
              ) : null}
              {profileShareCornerButton}
              <button
                type="button"
                className="main-profile-owner-menu-btn"
                aria-label={ownerMenuOpen ? "Close profile actions" : "Open profile actions"}
                title="Profile actions"
                onClick={() => setOwnerMenuOpen((prev) => !prev)}
              >
                <EllipsisVertical size={16} />
              </button>
            </div>
          ) : null}

          {!isSelf && isFriend ? (
            <div className={`main-profile-corner-actions${friendMenuOpen ? " is-open" : ""}`}>
              <button
                type="button"
                className="main-profile-corner-unfriend"
                onClick={unfriendProfileUser}
                disabled={!friendMenuOpen || friendActionBusy}
              >
                {friendActionBusy ? "Unfriending..." : "Unfriend"}
              </button>
              <button
                type="button"
                className="main-profile-corner-unfriend"
                onClick={blockProfileUser}
                disabled={!friendMenuOpen}
              >
                Block
              </button>
              <button
                type="button"
                className="main-profile-corner-unfriend is-danger"
                onClick={reportProfileUser}
                disabled={!friendMenuOpen}
              >
                Report
              </button>
              {profileShareCornerButton}
              <button
                type="button"
                className="main-profile-owner-menu-btn"
                aria-label={friendMenuOpen ? "Close profile actions" : "Open profile actions"}
                title="Profile actions"
                onClick={() => setFriendMenuOpen((prev) => !prev)}
              >
                <EllipsisVertical size={16} />
              </button>
            </div>
          ) : null}

          {!isSelf && !isFriend ? (
            <div className={`main-profile-corner-actions${friendMenuOpen ? " is-open" : ""}`}>
              <button
                type="button"
                className="main-profile-corner-unfriend"
                onClick={blockProfileUser}
                disabled={!friendMenuOpen}
              >
                Block
              </button>
              <button
                type="button"
                className="main-profile-corner-unfriend is-danger"
                onClick={reportProfileUser}
                disabled={!friendMenuOpen}
              >
                Report
              </button>
              {profileShareCornerButton}
              <button
                type="button"
                className="main-profile-owner-menu-btn"
                aria-label={friendMenuOpen ? "Close profile actions" : "Open profile actions"}
                title="Profile actions"
                onClick={() => setFriendMenuOpen((prev) => !prev)}
              >
                <EllipsisVertical size={16} />
              </button>
            </div>
          ) : null}

          {profileReturn?.section && !isSelf ? (
            <button type="button" className="main-back-btn" onClick={returnFromProfile}>
              <ChevronLeft size={13} />
              Feed 
            </button>
          ) : null}

          <header className="main-profile-header">
            <span className="main-profile-main-avatar-wrap">
              {profileAvatar ? (
                <ProtectedImage src={profileAvatar} alt={profile.core?.username || "profile"} className="main-profile-pfp" />
              ) : (
                <span className="main-profile-pfp-fallback" aria-label="Default avatar">
                  {String(profileDisplayName || "U").charAt(0).toUpperCase()}
                </span>
              )}
              {!isSelf ? (
                <span
                  className={`main-presence-dot ${statusClass(normalizePresenceStatus(profile?.presence?.status, profile?.presence?.lastActiveAt))} main-profile-main-pfp-presence`}
                />
              ) : null}
            </span>
            <div className="main-profile-heading">
              <div className="main-profile-heading-top">
                <h2 className="main-profile-display-name">
                  <span>{profileDisplayName}</span>
                  {!isSelf && isFriend ? (
                    <span className="main-profile-friend-check" aria-label="Friends" title="Friends">
                      <CheckCheck size={18} strokeWidth={1.55} aria-hidden="true" />
                    </span>
                  ) : null}
                </h2>
                {/* On a phone the request sits in the action row beside Share,
                    where Edit profile sits on your own profile (owner). */}
                {!isSelf && !isFriend && !isPhone ? (
                  friendRequestState === "sent" ? (
                    <div className="main-profile-friend-request-stack">
                      <button
                        type="button"
                        className="main-profile-friend-request-btn is-sent"
                        disabled
                      >
                        <Check size={14} />
                        <span>Friend request sent</span>
                      </button>
                      <button
                        type="button"
                        className="main-profile-friend-unsend-btn"
                        onClick={unsendFriendRequest}
                        disabled={friendActionBusy}
                      >
                        {friendActionBusy ? "Unsending..." : "Unsend"}
                      </button>
                    </div>
                  ) : friendRequestState === "incoming" ? (
                    <div className="main-profile-friend-request-stack is-incoming">
                      <button
                        type="button"
                        className="main-profile-friend-request-btn is-incoming"
                        onClick={acceptIncomingFriendRequest}
                        disabled={friendActionBusy}
                      >
                        <Check size={14} />
                        <span>{friendActionBusy ? "Accepting..." : "Accept friend request"}</span>
                      </button>
                      <button
                        type="button"
                        className="main-profile-friend-reject-btn"
                        onClick={rejectIncomingFriendRequest}
                        disabled={friendActionBusy}
                      >
                        {friendActionBusy ? "..." : "Reject"}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className={`main-profile-friend-request-btn is-${friendRequestState}`}
                      onClick={sendFriendRequest}
                      disabled={friendActionBusy}
                    >
                      <SendHorizontal size={14} />
                      <span>Send friend request</span>
                    </button>
                  )
                ) : null}

                {!isSelf && isFriend ? (
                  <>
                    <button
                      type="button"
                      className="main-profile-message-btn"
                      onClick={openDmWithProfileUser}
                      disabled={dmActionBusy}
                    >
                      <MessageCircle size={14} />
                      <span>
                        {dmActionBusy
                          ? "Opening chat..."
                          : dmThreadState.hasThread
                            ? `Message ${profileDisplayName}`
                            : `Talk To ${profileDisplayName}`}
                      </span>
                    </button>
                  </>
                ) : null}
              </div>
              <h3 className="main-profile-username">
                <UsernameWithBadge
                  username={profile.core?.username}
                  badgeState={profileHeaderBadgeState}
                  badgeSize={26}
                  badgeBodyScale={1.08}
                  badgeYOffsetEm={0.02}
                />
              </h3>
              {profileBio ? <p>{profileBio}</p> : null}
              <ErrorToast message={friendActionError} id="profile-friend-action-error" />
              {isPhone ? (
                <div
                  className="main-profile-mobile-actions"
                  data-relation={isSelf ? "self" : isFriend ? "friend" : "outsider"}
                >
                  {isSelf ? (
                    <>
                      <button
                        type="button"
                        className="main-profile-mobile-action is-primary"
                        onClick={openProfileEditOverlay}
                      >
                        <SquarePen size={15} />
                        <span>Edit profile</span>
                      </button>
                      <button type="button" className="main-profile-mobile-action" onClick={shareProfilePage}>
                        <Share2 size={15} />
                        <span>Share</span>
                      </button>
                    </>
                  ) : isFriend ? (
                    <>
                      <button
                        type="button"
                        className="main-profile-mobile-action is-primary"
                        onClick={openDmWithProfileUser}
                        disabled={dmActionBusy}
                      >
                        <MessageCircle size={15} />
                        <span>{dmActionBusy ? "Opening…" : "Message"}</span>
                      </button>
                      <button type="button" className="main-profile-mobile-action" onClick={shareProfilePage}>
                        <Share2 size={15} />
                        <span>Share</span>
                      </button>
                    </>
                  ) : (
                    <>
                      {friendRequestState === "sent" ? (
                        <button type="button" className="main-profile-mobile-action is-requested" disabled>
                          <Check size={15} />
                          <span>Requested</span>
                        </button>
                      ) : friendRequestState === "incoming" ? (
                        <button
                          type="button"
                          className="main-profile-mobile-action is-primary"
                          onClick={acceptIncomingFriendRequest}
                          disabled={friendActionBusy}
                        >
                          <Check size={15} />
                          <span>{friendActionBusy ? "Accepting…" : "Accept"}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="main-profile-mobile-action is-primary"
                          onClick={sendFriendRequest}
                          disabled={friendActionBusy}
                          aria-label="Send friend request"
                        >
                          <UserPlus size={15} />
                          <span>{friendActionBusy ? "Sending…" : "Add friend"}</span>
                        </button>
                      )}
                      <button type="button" className="main-profile-mobile-action" onClick={shareProfilePage}>
                        <Share2 size={15} />
                        <span>Share</span>
                      </button>
                    </>
                  )}
                  {/* Signed in, the sheet always has something: one's own
                      actions, or at least Block and Report on another member's
                      profile (an outsider's or a private one's included). */}
                  {user?.id ? (
                    <button
                      type="button"
                      className="main-profile-mobile-action is-more"
                      onClick={() => setPhoneActionsOpen(true)}
                      aria-label="More profile actions"
                    >
                      <EllipsisVertical size={16} />
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </header>

          <div className="main-profile-count-row" data-tutorial-anchor="profile-identity">
            {showFriendsPanel ? (
              <button
                type="button"
                className="main-profile-count-trigger"
                aria-label={`${friendsPanelCountLabel}: ${profile.friends?.totalCount ?? 0}. Open ${friendsPanelTitle.toLowerCase()}`}
                onClick={() => {
                  if (isPhone) setPhoneFriendsOpen(true);
                  else if (isTabletProfileLayout) setTabletFriendsOpen(true);
                  else setFriendsCollapsed(false);
                }}
              >
                <span>{friendsPanelCountLabel} <strong>{profile.friends?.totalCount ?? 0}</strong></span>
              </button>
            ) : (
              <div><span>{friendsPanelCountLabel} <strong>{profile.friends?.totalCount ?? 0}</strong></span></div>
            )}
            <div><span>Subaccounts <strong>{counts.subaccountCount ?? 0}</strong></span></div>
            <div><span>Verses <strong>{counts.joinedVerseCount ?? 0}</strong></span></div>
            <div><span>Verse posts <strong>{counts.contentCount ?? 0}</strong></span></div>
          </div>

          {!isLimitedPrivateProfile ? (
            <ProfileActivityBar
                profile={profile}
                viewerRelation={viewerRelation}
                metaMap={metaMap}
                onProfileRetry={() => void reloadProfileSurface()}
                connectionsBackground={connectionsBackground}
                onPostNavigate={openFriendPost}
                onProfileNavigate={(actorUserId, actorUsername) => {
                  const parsedActorId = Number(actorUserId);
                  if (Number.isFinite(parsedActorId) && parsedActorId > 0) {
                    void openProfileForUser(parsedActorId);
                    return;
                  }
                  if (actorUsername) openProfileByUsername(actorUsername);
                }}
                isPhone={isPhone}
              />
          ) : (
            <div className="main-empty-state">
              <p>This profile is private. Become friends to view Main content.</p>
            </div>
          )}

          {isDesktopDeleteSelectionMode && profile.content?.contentModel !== "profile_verse_library_v1" ? (
            <div className="main-profile-delete-toolbar">
              <div className="main-profile-delete-toolbar-copy">
                <p>Delete posts</p>
                <span>Select posts or tweets to remove from Main.</span>
              </div>
              <div className="main-profile-delete-toolbar-actions">
                <strong>{deleteSelectedIds.length} selected</strong>
                <button
                  type="button"
                  className="main-inline-btn is-danger"
                  onClick={() => setDeleteConfirmOpen(true)}
                  disabled={deleteBusy || deleteSelectedIds.length < 1}
                >
                  <Trash2 size={14} />
                  <span>Delete</span>
                </button>
                <button
                  type="button"
                  className="main-inline-btn"
                  onClick={exitDeleteSelectionMode}
                  disabled={deleteBusy}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          {!isLimitedPrivateProfile ? (
            <>
              <div
                ref={profileTabsRef}
                className={`main-profile-tabs${profileStreamPinned ? " is-scroll-active" : ""}`}
                data-tutorial-anchor={isSelf ? "profile-verses" : undefined}
              >
                {/* The active view was carried by the class alone; the pressed
                    state says it to VoiceOver and TalkBack. */}
                <button type="button" className={mode === "content" ? "is-active" : ""} onClick={() => selectProfileMode("content")} aria-pressed={mode === "content"}>
                  {profile.core?.username}’s verses
                </button>
                <button
                  type="button"
                  className={mode === "saved" ? "is-active" : ""}
                  onClick={() => selectProfileMode("saved")}
                  aria-pressed={mode === "saved"}
                >
                  Saved
                </button>
              </div>

              <div
                className={`main-profile-stream-shell${profileStreamPinned ? " is-scroll-active" : ""}${showInlinePostFocus ? " is-focused-posts" : ""}`}
                ref={attachStreamShell}
              >
                {linkedPostId && currentLinkedPost?.status !== 'ready' ? (
                  <div className="main-profile-empty" role={currentLinkedPost?.error ? 'alert' : 'status'}>{currentLinkedPost?.error || 'Opening post…'}</div>
                ) : showInlinePostFocus ? (
                  <>
                    <div className="main-profile-tablet-post-focus-head">
                      <h3>Posts</h3>
                      <button
                        type="button"
                        className="main-profile-friends-back-btn"
                        onClick={backToFriendsList}
                        aria-label="Go back"
                        title="Go back"
                      >
                        <ChevronLeft size={16} />
                      </button>
                    </div>
                    {renderFocusedPostsList()}
                  </>
                ) : (
                  <div className="main-profile-stream" data-mode={mode}>
                    <div key={mode} className="main-profile-stream-pane" data-enter-from={mode === "saved" ? "right" : "left"}>
                {profile.content?.contentModel === "profile_verse_library_v1" ? (
                  <ProfileVerseLibrary
                    mode={mode}
                    verses={profile.content?.items || []}
                    pinLimit={profile.content?.pinLimit}
                    savedItems={profile.savedContent?.items || []}
                    savedVisible={!!profile.savedContent}
                    owner={profile.core || {}}
                    viewer={user || {}}
                    metaMap={metaMap}
                    onRequireAuth={() => guardGuestProfileInteraction()}
                    onVerseHidden={(verseId) => {
                      setProfile((current) => {
                        if (!current?.content) return current;
                        const items = (current.content.items || []).filter((item) => Number(item.verseId) !== Number(verseId));
                        return {
                          ...current,
                          publicCounts: {
                            ...(current.publicCounts || {}),
                            contentCount: Math.max(0, Number(current.publicCounts?.contentCount || 0) - 1),
                          },
                          content: {
                            ...current.content,
                            items,
                            totalCount: Math.max(0, Number(current.content.totalCount || 0) - 1),
                          },
                        };
                      });
                    }}
                  />
                ) : mode === "content" ? (
                contentTimeline.length === 0 ? (
                  <div className="main-empty-state">
                    <p>No Main content yet.</p>
                  </div>
                ) : (
                  contentTimeline.map((group) => (
                    <div key={group.key} className="main-profile-date-group">
                      <p className="main-profile-date">{group.label}</p>
                      <div className="main-profile-timeline">
                        {group.rows.map((row) => {
                          if (row.kind === "post-row") {
                            return (
                              <div key={row.key} className={`main-profile-post-row${row.items.length === 2 ? " is-paired" : ""}`}>
                                {row.items.map((item) => {
                                  const verseMeta = item.sourceVerseKey ? getVerseMeta(item.sourceVerseKey, metaMap) : null;
                                  const postKey = String(item.rawPostId || item.id);
                                  const isSelectedForDelete = isDesktopDeleteSelectionMode && selectedDeleteIdSet.has(postKey);
                                  const isDeleteTarget = String(deletePendingTarget?.postKey || "") === postKey;
                                  const canLongPressDelete = isTabletProfileLayout && isSelf && mode === "content";
                                  return (
                                    <article
                                      key={item.id}
                                      data-count-post-id={item.countPostId || undefined}
                                      className={`main-profile-media-card${item.mediaUrl ? " has-media" : ""} is-clickable${isDesktopDeleteSelectionMode ? " is-delete-selectable" : ""}${isSelectedForDelete ? " is-selected" : ""}${isDeleteTarget ? " is-delete-target" : ""}${canLongPressDelete ? " can-long-press-delete" : ""}`}
                                      role="button"
                                      tabIndex={0}
                                      onClick={() => {
                                        if (shouldSuppressDeleteTap()) return;
                                        if (isDesktopDeleteSelectionMode) {
                                          toggleDeleteSelectedId(postKey);
                                          return;
                                        }
                                        openPostViewer(item);
                                      }}
                                      onKeyDown={(event) => {
                                        if (event.key === "Enter" || event.key === " ") {
                                          event.preventDefault();
                                          if (isDesktopDeleteSelectionMode) {
                                            toggleDeleteSelectedId(postKey);
                                            return;
                                          }
                                          openPostViewer(item);
                                        }
                                      }}
                                      onTouchStart={canLongPressDelete ? onDeleteLongPressTouchStart({
                                        postKey,
                                        postKind: "post",
                                        surface: "stream-post",
                                      }) : undefined}
                                      onTouchMove={canLongPressDelete ? onDeleteLongPressTouchMove : undefined}
                                      onTouchEnd={canLongPressDelete ? onDeleteLongPressTouchEnd : undefined}
                                      onTouchCancel={canLongPressDelete ? onDeleteLongPressTouchCancel : undefined}
                                      onContextMenu={canLongPressDelete ? onDeleteLongPressContextMenu : undefined}
                                    >
                                      {item.mediaUrl ? (
                                        <ProtectedImage src={item.mediaUrl} alt={item.text || "post preview"} onLoad={syncProfileMediaAspect} />
                                      ) : (
                                        <div className="main-profile-media-fallback">Preview unavailable</div>
                                      )}
                                      {verseMeta ? <span className="main-profile-source-pill">{verseMeta.displayName}</span> : null}
                                      {isDesktopDeleteSelectionMode ? (
                                        <span className={`main-profile-delete-check${isSelectedForDelete ? " is-selected" : ""}`}>
                                          <Check size={14} />
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          className="main-profile-media-share-btn"
                                          onClick={(event) => {
                                            event.stopPropagation();
                                            shareProfilePost(item);
                                          }}
                                        >
                                          Share
                                        </button>
                                      )}
                                      <div className="main-profile-media-overlay">
                                        <p>
                                          <MentionRichText
                                            text={resolvePostOverlayCopy(item)}
                                            mentionClassName="main-mention-inline-btn"
                                            onMentionClick={openProfileByMention}
                                          />
                                        </p>
                                        <div>
                                          <span>{profilePostCounts[item.countPostId]?.likeCount ?? item.likeCount} likes · {profilePostCounts[item.countPostId]?.commentCount ?? item.commentCount} comments</span>
                                          <small>{item.metaLine}</small>
                                        </div>
                                      </div>
                                    </article>
                                  );
                                })}
                              </div>
                            );
                          }

                          const item = row.item;
                          const verseMeta = item.sourceVerseKey ? getVerseMeta(item.sourceVerseKey, metaMap) : null;
                          const postKey = String(item.rawPostId || item.id);
                          const hasInteractionData = Object.prototype.hasOwnProperty.call(postInteractionsById, postKey);
                          const interactionData = postInteractionsById[postKey] || normalizePostInteractions([], user?.id);
                          const rawLikes = interactionData?.likes || [];
                          const viewerOverride = viewerLikedOverrideByPostId[postKey];
                          const persistedLiked = !!persistedLikedByPostId[postKey];
                          const viewerActor = {
                            userId: user?.id ?? null,
                            username: user?.username || "you",
                            displayName: user?.name || user?.username || "You",
                            profilePicture: user?.pfp || "",
                            profileVisibility: "public",
                          };
                          const viewerLiked = typeof viewerOverride === "boolean"
                            ? viewerOverride
                            : (rawLikes.length > 0 ? !!interactionData?.viewerLiked : persistedLiked);
                          let likes = [...rawLikes];
                          if (viewerLiked && !likes.some((actor) => actorKey(actor) === actorKey(viewerActor))) {
                            likes = [viewerActor, ...likes];
                          }
                          if (!viewerLiked) {
                            likes = likes.filter((actor) => actorKey(actor) !== actorKey(viewerActor));
                          }
                          const likeCount = Number(
                            profilePostCounts[item.countPostId]?.likeCount ??
                            postLikeCountOverrideById[postKey] ??
                            (hasInteractionData ? likes.length : null) ??
                            item.likeCount ??
                            likes.length
                          ) || 0;
                          const replyActors = extractUniqueReplyActors(interactionData?.comments);
                          const replyParents = interactionData?.comments?.parents || [];
                          const replyCount = profilePostCounts[item.countPostId]?.commentCount ?? Math.max(replyParents.length, Number(item.commentCount || 0));
                          const replySentence = formatTweetReplySentence({
                            actors: replyActors,
                            viewerUserId: user?.id,
                            viewerUsername: user?.username,
                            ownerPerspective,
                            fallbackCount: replyCount,
                            canonicalCount: profilePostCounts[item.countPostId]?.commentCount,
                          });
                          const repliesOpen = !!expandedReplies[item.replyKey];
                          const tweetActor = {
                            userId: Number(profile?.core?.userId || targetUserId),
                            username: item.username,
                            displayName: item.displayName,
                            profileVisibility: item.profileVisibility || profile?.core?.profileVisibility || "public",
                          };
                          const tweetPolicyUi = resolvePolicyUiState(postKey, {
                            postKind: "tweet",
                            authorUserId: tweetActor.userId,
                          });
                          const tweetMediaUrls = Array.isArray(item.mediaUrls) && item.mediaUrls.length > 0
                            ? item.mediaUrls
                            : (item.mediaUrl ? [item.mediaUrl] : []);
                          const isSelectedForDelete = isDesktopDeleteSelectionMode && selectedDeleteIdSet.has(postKey);
                          const isDeleteTarget = String(deletePendingTarget?.postKey || "") === postKey;
                          const canLongPressDelete = isTabletProfileLayout && isSelf && mode === "content";

                          return (
                            <article
                              key={row.key}
                              className={`main-profile-tweet-row${item.kind === "saved" ? " is-saved" : ""}${isDesktopDeleteSelectionMode ? " is-delete-selectable" : ""}${isSelectedForDelete ? " is-selected" : ""}${isDeleteTarget ? " is-delete-target" : ""}${canLongPressDelete ? " can-long-press-delete" : ""}`}
                              data-post-key={postKey}
                              data-count-post-id={profileCountIdsByKey.get(postKey) || undefined}
                              role={isDesktopDeleteSelectionMode ? "button" : undefined}
                              tabIndex={isDesktopDeleteSelectionMode ? 0 : undefined}
                              onClick={isDesktopDeleteSelectionMode ? () => toggleDeleteSelectedId(postKey) : undefined}
                              onKeyDown={isDesktopDeleteSelectionMode ? (event) => {
                                if (event.key === "Enter" || event.key === " ") {
                                  event.preventDefault();
                                  toggleDeleteSelectedId(postKey);
                                }
                              } : undefined}
                              onTouchStart={canLongPressDelete ? onDeleteLongPressTouchStart({
                                postKey,
                                postKind: "tweet",
                                surface: "stream-tweet",
                              }) : undefined}
                              onTouchMove={canLongPressDelete ? onDeleteLongPressTouchMove : undefined}
                              onTouchEnd={canLongPressDelete ? onDeleteLongPressTouchEnd : undefined}
                              onTouchCancel={canLongPressDelete ? onDeleteLongPressTouchCancel : undefined}
                              onContextMenu={canLongPressDelete ? onDeleteLongPressContextMenu : undefined}
                            >
                              {verseMeta ? <span className="main-profile-source-pill">{verseMeta.displayName}</span> : null}
                              {isDesktopDeleteSelectionMode ? (
                                <span className={`main-profile-delete-check${isSelectedForDelete ? " is-selected" : ""}`}>
                                  <Check size={14} />
                                </span>
                              ) : null}
                              <div className="main-profile-tweet-head">
                                <div className="main-profile-tweet-user">
                                  {item.profilePicture ? (
                                    <ProtectedImage src={item.profilePicture} alt={actorDisplayName(tweetActor)} />
                                  ) : (
                                    <div className="main-profile-tweet-avatar-fallback">{String(item.displayName || item.username || "U").charAt(0).toUpperCase()}</div>
                                  )}
                                  <div>
                                    <p>{renderActorName(tweetActor, { className: "main-profile-tweet-name" })}</p>
                                    <span className="main-profile-tweet-meta">{item.metaLine}</span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  className={`main-profile-tweet-like-btn${viewerLiked ? " is-liked" : ""}`}
                                  onClick={() => {
                                    void togglePostLike(postKey, { postKind: "tweet", authorUserId: tweetActor.userId });
                                  }}
                                  aria-label="Like tweet"
                                  title={tweetPolicyUi.likeDisabled ? "Likes disabled" : "Like tweet"}
                                  disabled={isDesktopDeleteSelectionMode || tweetPolicyUi.likeDisabled}
                                >
                                  <Heart size={16} className="main-profile-tweet-like-icon" />
                                </button>
                              </div>
                              <p className="main-profile-tweet-body">
                                <MentionRichText
                                  text={item.text || ""}
                                  mentionClassName="main-mention-inline-btn"
                                  onMentionClick={openProfileByMention}
                                />
                              </p>
                              {tweetMediaUrls.length > 0 ? (
                                <div className="main-profile-tweet-media-row">
                                  {tweetMediaUrls.map((url, index) => (
                                    <div
                                      key={`tweet-media-${postKey}-${index}`}
                                      className="main-profile-tweet-media-item"
                                    >
                                      {isVideoUrl(url) ? (
                                        <ProtectedVideo src={url} controls preload="metadata" />
                                      ) : (
                                        <ProtectedImage src={url} alt={item.text || "Tweet attachment"} loading="lazy" />
                                      )}
                                    </div>
                                  ))}
                                </div>
                              ) : null}
                              <div className="main-profile-tweet-foot">
                                {item.enableReplies ? (
                                  <button
                                    type="button"
                                    className={`main-profile-replies-toggle${replyCount > 0 ? " is-clickable" : ""}`}
                                    onClick={() => (replyCount > 0 ? toggleReplies(item.replyKey, postKey) : undefined)}
                                    disabled={isDesktopDeleteSelectionMode || replyCount === 0}
                                  >
                                    {replyCount > 0 ? replySentence : "No replies yet."}
                                  </button>
                                ) : (
                                  <span>Saved item</span>
                                )}
                                <div className="main-profile-tweet-foot-right">
                                  <span>{likeCount} likes</span>
                                  <button
                                    type="button"
                                    className="main-profile-replies-toggle is-clickable"
                                    onClick={() => {
                                      shareProfilePost(item);
                                    }}
                                  >
                                    Share
                                  </button>
                                </div>
                              </div>
                              {item.enableReplies ? (
                                <div className={`main-profile-replies-panel main-profile-collapse${repliesOpen ? " is-open" : ""}`}>
                                  <div className="main-profile-collapse-inner">
                                    {renderThreadList({
                                      postKey,
                                      interactionData,
                                      postKind: "tweet",
                                      ownerUserId: targetUserId,
                                      ownerUsername: profile?.core?.username || "",
                                      emptyLabel: "No replies yet.",
                                      composerButtonLabel: "Reply to tweet",
                                      expectedCount: replyCount,
                                      unavailableLabel: "Replies could not be loaded right now.",
                                    })}
                                  </div>
                                </div>
                              ) : null}
                              {likeBurstByPostKey[postKey] ? (
                                <span
                                  key={`profile-like-burst-${postKey}-${likeBurstByPostKey[postKey]}`}
                                  className="main-profile-tweet-like-burst"
                                  aria-hidden="true"
                                >
                                  <Heart size={56} fill="currentColor" />
                                </span>
                              ) : null}
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )
              ) : !profile.savedContent ? (
                <div className="main-empty-state">
                  <p>Saved content is private for this profile.</p>
                </div>
              ) : savedTimeline.length === 0 ? (
                <div className="main-empty-state">
                  <p>No saved content.</p>
                </div>
              ) : (
                savedTimeline.map((group) => (
                  <div key={group.key} className="main-profile-date-group">
                    <p className="main-profile-date">{group.label}</p>
                    <div className="main-profile-timeline">
                      {group.rows.map((row) => {
                        if (row.kind === "post-row") {
                          return (
                            <div key={row.key} className={`main-profile-post-row${row.items.length === 2 ? " is-paired" : ""}`}>
                              {row.items.map((item) => {
                                const verseMeta = item.sourceVerseKey ? getVerseMeta(item.sourceVerseKey, metaMap) : null;
                                const postKey = String(item.rawPostId || item.id);
                                const hasInteractionData = Object.prototype.hasOwnProperty.call(postInteractionsById, postKey);
                                const interactionData = postInteractionsById[postKey] || normalizePostInteractions([], user?.id);
                                const dynamicLikeCount = Number(
                                  profilePostCounts[item.countPostId]?.likeCount ??
                                  postLikeCountOverrideById[postKey] ??
                                  (hasInteractionData ? (interactionData?.likes || []).length : null) ??
                                  item.likeCount
                                ) || 0;
                                const dynamicCommentCount = profilePostCounts[item.countPostId]?.commentCount ?? Math.max(
                                  Number(item.commentCount || 0),
                                  Number(hasInteractionData ? (interactionData?.comments?.parents || []).length : 0)
                                );
                                return (
                                  <article
                                    key={item.id}
                                    data-count-post-id={item.countPostId || undefined}
                                    className={`main-profile-media-card is-saved${item.mediaUrl ? " has-media" : ""} is-clickable`}
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => openPostViewer(item)}
                                    onKeyDown={(event) => {
                                      if (event.key === "Enter" || event.key === " ") {
                                        event.preventDefault();
                                        openPostViewer(item);
                                      }
                                    }}
                                  >
                                    {item.mediaUrl ? (
                                      <ProtectedImage src={item.mediaUrl} alt={item.text || "saved preview"} onLoad={syncProfileMediaAspect} />
                                    ) : (
                                      <div className="main-profile-media-fallback">Saved preview</div>
                                    )}
                                    {verseMeta ? <span className="main-profile-source-pill">{verseMeta.displayName}</span> : null}
                                    <button
                                      type="button"
                                      className="main-profile-media-share-btn"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        shareProfilePost(item);
                                      }}
                                    >
                                      Share
                                    </button>
                                    <div className="main-profile-media-overlay">
                                      <p>
                                        <MentionRichText
                                          text={item.text || "Shared on Main."}
                                          mentionClassName="main-mention-inline-btn"
                                          onMentionClick={openProfileByMention}
                                        />
                                      </p>
                                      <div>
                                        <span>{dynamicLikeCount} likes · {dynamicCommentCount} comments</span>
                                        <small>{item.metaLine}</small>
                                      </div>
                                    </div>
                                  </article>
                                );
                              })}
                            </div>
                          );
                        }

                        const item = row.item;
                        const verseMeta = item.sourceVerseKey ? getVerseMeta(item.sourceVerseKey, metaMap) : null;
                        const postKey = String(item.rawPostId || item.id);
                        const hasInteractionData = Object.prototype.hasOwnProperty.call(postInteractionsById, postKey);
                        const interactionData = postInteractionsById[postKey] || normalizePostInteractions([], user?.id);
                        const rawLikes = interactionData?.likes || [];
                        const viewerOverride = viewerLikedOverrideByPostId[postKey];
                        const viewerActor = {
                          userId: user?.id ?? null,
                          username: user?.username || "you",
                          displayName: user?.name || user?.username || "You",
                          profilePicture: user?.pfp || "",
                          profileVisibility: "public",
                        };
                        const persistedLiked = !!persistedLikedByPostId[postKey];
                        const isSavedItem = item.source === "saved";
                        const viewerLiked = typeof viewerOverride === "boolean"
                          ? viewerOverride
                          : (rawLikes.length > 0 ? !!interactionData?.viewerLiked : (isSavedItem ? false : persistedLiked));
                        let likes = [...rawLikes];
                        if (viewerLiked && !likes.some((actor) => actorKey(actor) === actorKey(viewerActor))) {
                          likes = [viewerActor, ...likes];
                        }
                        if (!viewerLiked) {
                          likes = likes.filter((actor) => actorKey(actor) !== actorKey(viewerActor));
                        }
                        const likeCount = Number(
                          profilePostCounts[item.countPostId]?.likeCount ??
                          postLikeCountOverrideById[postKey] ??
                          (hasInteractionData ? likes.length : null) ??
                          item.likeCount ??
                          likes.length
                        ) || 0;
                        const replyActors = extractUniqueReplyActors(interactionData?.comments);
                        const replyParents = interactionData?.comments?.parents || [];
                        const replyCount = profilePostCounts[item.countPostId]?.commentCount ?? Math.max(replyParents.length, Number(item.commentCount || 0));
                        const replySentence = formatTweetReplySentence({
                          actors: replyActors,
                          viewerUserId: user?.id,
                          viewerUsername: user?.username,
                          ownerPerspective,
                          fallbackCount: replyCount,
                          canonicalCount: profilePostCounts[item.countPostId]?.commentCount,
                        });
                        const repliesOpen = !!expandedReplies[item.replyKey];
                        const tweetActor = {
                          userId: Number(item.userId || profile?.core?.userId || targetUserId),
                          username: item.username,
                          displayName: item.displayName,
                          profileVisibility: item.profileVisibility || "public",
                        };
                        const tweetPolicyUi = resolvePolicyUiState(postKey, {
                          postKind: "tweet",
                          authorUserId: tweetActor.userId,
                        });
                        const tweetMediaUrls = Array.isArray(item.mediaUrls) && item.mediaUrls.length > 0
                          ? item.mediaUrls
                          : (item.mediaUrl ? [item.mediaUrl] : []);

                        return (
                          <article
                            key={row.key}
                            className={`main-profile-tweet-row${item.kind === "saved" ? " is-saved" : ""}`}
                            data-post-key={postKey}
                            data-count-post-id={profileCountIdsByKey.get(postKey) || undefined}
                          >
                            {verseMeta ? <span className="main-profile-source-pill">{verseMeta.displayName}</span> : null}
                            <div className="main-profile-tweet-head">
                              <div className="main-profile-tweet-user">
                                {item.profilePicture ? (
                                  <ProtectedImage src={item.profilePicture} alt={actorDisplayName(tweetActor)} />
                                ) : (
                                  <div className="main-profile-tweet-avatar-fallback">{String(item.displayName || item.username || "U").charAt(0).toUpperCase()}</div>
                                )}
                                <div>
                                  <p>{renderActorName(tweetActor, { className: "main-profile-tweet-name" })}</p>
                                  <span className="main-profile-tweet-meta">{item.metaLine}</span>
                                </div>
                              </div>
                              <button
                                type="button"
                                className={`main-profile-tweet-like-btn${viewerLiked ? " is-liked" : ""}`}
                                onClick={() => {
                                  void togglePostLike(postKey, { postKind: "tweet", authorUserId: tweetActor.userId });
                                }}
                                aria-label="Like tweet"
                                title={tweetPolicyUi.likeDisabled ? "Likes disabled" : "Like tweet"}
                                disabled={tweetPolicyUi.likeDisabled}
                              >
                                <Heart size={16} className="main-profile-tweet-like-icon" />
                              </button>
                            </div>
                            <p className="main-profile-tweet-body">
                              <MentionRichText
                                text={item.text || ""}
                                mentionClassName="main-mention-inline-btn"
                                onMentionClick={openProfileByMention}
                              />
                            </p>
                            {tweetMediaUrls.length > 0 ? (
                              <div className="main-profile-tweet-media-row">
                                {tweetMediaUrls.map((url, index) => (
                                  <div
                                    key={`saved-tweet-media-${postKey}-${index}`}
                                    className="main-profile-tweet-media-item"
                                  >
                                    {isVideoUrl(url) ? (
                                      <ProtectedVideo src={url} controls preload="metadata" />
                                    ) : (
                                      <ProtectedImage src={url} alt={item.text || "Tweet attachment"} loading="lazy" />
                                    )}
                                  </div>
                                ))}
                              </div>
                            ) : null}
                            <div className="main-profile-tweet-foot">
                              {item.enableReplies ? (
                                <button
                                  type="button"
                                  className={`main-profile-replies-toggle${replyCount > 0 ? " is-clickable" : ""}`}
                                  onClick={() => (replyCount > 0 ? toggleReplies(item.replyKey, postKey) : undefined)}
                                  disabled={replyCount === 0}
                                >
                                  {replyCount > 0 ? replySentence : "No replies yet."}
                                </button>
                              ) : (
                                <span>Saved item</span>
                              )}
                              <div className="main-profile-tweet-foot-right">
                                <span>{likeCount} likes</span>
                                <button
                                  type="button"
                                  className="main-profile-replies-toggle is-clickable"
                                  onClick={() => {
                                    shareProfilePost(item);
                                  }}
                                >
                                  Share
                                </button>
                              </div>
                            </div>
                            {item.enableReplies ? (
                              <div className={`main-profile-replies-panel main-profile-collapse${repliesOpen ? " is-open" : ""}`}>
                                <div className="main-profile-collapse-inner">
                                  {renderThreadList({
                                    postKey,
                                    interactionData,
                                    postKind: "tweet",
                                    ownerUserId: targetUserId,
                                    ownerUsername: profile?.core?.username || "",
                                    emptyLabel: "No replies yet.",
                                    composerButtonLabel: "Reply to tweet",
                                    expectedCount: replyCount,
                                    unavailableLabel: "Replies could not be loaded right now.",
                                  })}
                                </div>
                              </div>
                            ) : null}
                            {likeBurstByPostKey[postKey] ? (
                              <span
                                key={`profile-saved-like-burst-${postKey}-${likeBurstByPostKey[postKey]}`}
                                className="main-profile-tweet-like-burst"
                                aria-hidden="true"
                              >
                                <Heart size={56} fill="currentColor" />
                              </span>
                            ) : null}
                          </article>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
                    </div>
                  </div>
                )}
              {!isDesktopDeleteSelectionMode && (mode === "content" ? profile.content?.hasMore : profile.savedContent?.hasMore) ? (
                <div ref={profileLoadMoreSentinelRef} className="main-profile-auto-load-sentinel" aria-hidden="true" />
              ) : null}
              </div>
            </>
          ) : null}
        </div>

        <aside className={friendsPanelClassName} ref={friendsPanelRef}>
          {!isPostsMode ? (
            <button
              type="button"
              className="main-profile-friends-collapse-handle"
              aria-label={isFriendsCollapsed ? "Expand friends list" : "Collapse friends list"}
              onClick={() => setFriendsCollapsed((prev) => !prev)}
            >
              {isFriendsCollapsed ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
            </button>
          ) : null}

          <div className="main-profile-friends-head">
            <h3 className="main-profile-friends-title" aria-hidden={isFriendsCollapsed}>
              {isPostsMode ? "Posts" : friendsPanelTitle}
            </h3>
            {!isPostsMode ? (
              <h3
                className="main-profile-friends-abbrev"
                aria-label={friendsPanelTitle}
                aria-hidden={!isFriendsCollapsed}
              >
                <span>{isSelf ? "F" : "M"}</span>
                <span>{isSelf ? "L" : "F"}</span>
              </h3>
            ) : null}
            {isPostsMode ? (
              <button
                type="button"
                className="main-profile-friends-back-btn"
                onClick={backToFriendsList}
                aria-label="Go back"
                title="Go back"
              >
                <ChevronLeft size={16} />
              </button>
            ) : null}
          </div>

          {isPostsMode ? (
            <div className="main-profile-post-focus-list">
              {orderedFocusedPosts.length === 0 ? (
                <div className="main-empty-state">
                  <p>No posts to preview yet.</p>
                </div>
              ) : (
                orderedFocusedPosts.map((post) => {
                  const postKey = String(post.rawPostId || post.id);
                  const hasInteractionData = Object.prototype.hasOwnProperty.call(postInteractionsById, postKey);
                  const interactionData = postInteractionsById[postKey] || normalizePostInteractions([], user?.id);
                  const isLoadingInteractions = !!loadingPostInteractionsById[postKey];
                  const rawLikes = interactionData?.likes || [];
                  const viewerOverride = viewerLikedOverrideByPostId[postKey];
                  const persistedLiked = !!persistedLikedByPostId[postKey];
                  const isSavedFocusedPost = post.source === "saved";
                  const viewerActor = {
                    userId: user?.id ?? null,
                    username: user?.username || "you",
                    displayName: user?.name || user?.username || "You",
                    profilePicture: user?.pfp || "",
                    profileVisibility: "public",
                  };
                  const viewerLiked = typeof viewerOverride === "boolean"
                    ? viewerOverride
                    : (rawLikes.length > 0 ? !!interactionData?.viewerLiked : (isSavedFocusedPost ? false : persistedLiked));
                  let likes = [...rawLikes];
                  if (viewerLiked && !likes.some((actor) => actorKey(actor) === actorKey(viewerActor))) {
                    likes = [viewerActor, ...likes];
                  }
                  if (!viewerLiked) {
                    likes = likes.filter((actor) => actorKey(actor) !== actorKey(viewerActor));
                  }
                  const likeFallbackCount = Number(
                    profilePostCounts[post.countPostId]?.likeCount ??
                    postLikeCountOverrideById[postKey] ??
                    (hasInteractionData ? likes.length : null) ??
                    post.likeCount ??
                    likes.length
                  ) || 0;
                  const likeSummary = formatLikeSentence({
                    likes,
                    viewerUserId: user?.id,
                    viewerUsername: user?.username,
                    fallbackCount: likeFallbackCount,
                    canonicalCount: profilePostCounts[post.countPostId]?.likeCount,
                    ownerPerspective,
                  });
                  const likesHidden = likeSummary.hiddenActors || [];
                  const likesExpandable = likesHidden.length > 0;
                  const likesExpanded = !!likesExpandedByPostId[postKey];
                  const likesSearch = String(likesSearchByPostId[postKey] || "").toLowerCase();
                  const likesFiltered = likesHidden.filter((actor) => {
                    const display = String(actor?.displayName || "").toLowerCase();
                    return !likesSearch || display.includes(likesSearch);
                  });
                  const postActor = {
                    userId: Number(post.userId || profile?.core?.userId || targetUserId),
                    username: post.username,
                    displayName: post.displayName,
                    profileVisibility: post.profileVisibility || profile?.core?.profileVisibility || "public",
                  };
                  const postPolicyUi = resolvePolicyUiState(postKey, {
                    postKind: "post",
                    authorUserId: postActor.userId,
                  });
                  const postVideoMeta = normalizeVideoMeta(post.videoMeta);
                  const postTrimStartSec = Number.isFinite(Number(postVideoMeta?.trimStartMs))
                    ? Number(postVideoMeta.trimStartMs) / 1000
                    : null;
                  const postTrimEndSec = Number.isFinite(Number(postVideoMeta?.trimEndMs))
                    ? Number(postVideoMeta.trimEndMs) / 1000
                    : null;
                  const postCoverSec = Number.isFinite(Number(postVideoMeta?.coverTimeMs))
                    ? Number(postVideoMeta.coverTimeMs) / 1000
                    : null;
                  const mediaUrls = Array.isArray(post.mediaUrls) && post.mediaUrls.length > 0
                    ? post.mediaUrls
                    : (post.mediaUrl ? [post.mediaUrl] : []);
                  const activeIndex = mediaUrls.length > 0
                    ? Math.min(Number(postMediaIndexByPostId[postKey] || 0), mediaUrls.length - 1)
                    : 0;
                  const activeMediaUrl = mediaUrls[activeIndex] || "";
                  const baselineAspect = mediaUrls.length > 1
                    ? Number(postBaselineAspectByPostId[postKey] || 0.72)
                    : null;
                  const parentComments = interactionData?.comments?.parents || [];
                  const commentsCount = profilePostCounts[post.countPostId]?.commentCount ?? Math.max(parentComments.length, Number(post.commentCount || 0));
                  const commentsExpanded = !!commentsExpandedByPostId[postKey];
                  const commentsPanelOpen = commentsExpanded || !!newCommentOpenByPostId[postKey];
                  const isHighlightedPost = highlightedPostKey === postKey;

                  return (
                    <article
                      key={`focused-post-${postKey}`}
                      className={`main-profile-focused-post-card${isHighlightedPost ? " is-focus-hit" : ""}`}
                      data-post-key={postKey}
                      data-count-post-id={profileCountIdsByKey.get(postKey) || undefined}
                    >
                      <header className="main-profile-focused-post-head">
                        <div className="main-profile-focused-post-user">
                          {post.profilePicture ? (
                            <ProtectedImage src={post.profilePicture} alt={actorDisplayName(postActor)} />
                          ) : (
                            <div className="main-profile-focused-avatar-fallback">
                              {String(actorDisplayName(postActor) || "U").charAt(0).toUpperCase()}
                            </div>
                          )}
                          <p>{renderActorName(postActor, { className: "main-profile-focused-author-name" })}</p>
                        </div>
                        {!isSavedFocusedPost ? (
                          <div className="main-profile-focused-post-actions">
                            <button
                              type="button"
                              className={`main-profile-focused-icon-btn is-like${viewerLiked ? " is-active" : ""}`}
                              onClick={() => {
                                void togglePostLike(postKey, { postKind: "post", authorUserId: postActor.userId });
                              }}
                              aria-label="Like post"
                              title={postPolicyUi.likeDisabled ? "Likes disabled" : "Like post"}
                              disabled={postPolicyUi.likeDisabled}
                            >
                              <Heart size={27} className={`main-profile-focused-heart${viewerLiked ? " is-liked" : ""}`} />
                            </button>
                            <button
                              type="button"
                              className="main-profile-focused-icon-btn is-comment"
                              onClick={() => {
                                void openCommentComposer(postKey, { postKind: "post", authorUserId: postActor.userId });
                              }}
                              aria-label="Comment on post"
                              title={postPolicyUi.commentDisabled ? postPolicyUi.commentReason : "Comment on post"}
                              disabled={postPolicyUi.commentDisabled}
                            >
                              <MessageCircle size={27} />
                            </button>
                            <button
                              type="button"
                              className="main-profile-focused-icon-btn is-share"
                              onClick={() => {
                                shareProfilePost(post);
                              }}
                              aria-label="Share post"
                              title="Share post"
                            >
                              <Send size={24} />
                            </button>
                          </div>
                        ) : null}
                      </header>

                      <div className="main-profile-focused-post-media">
                        {mediaUrls.length > 0 ? (
                          <div
                            ref={(node) => setFocusedCarouselViewportRef(postKey, node, "desktop")}
                            className="main-profile-focused-post-media-viewport"
                            data-profile-carousel={mediaUrls.length > 1 ? "true" : undefined}
                            style={baselineAspect ? { aspectRatio: `${baselineAspect}`, minHeight: "300px", maxHeight: "1200px" } : undefined}
                            onScroll={mediaUrls.length > 1 ? (event) => syncFocusedCarouselIndex(postKey, mediaUrls.length, event) : undefined}
                            onDoubleClick={onFocusedPostMediaDoubleClick(postKey, { liked: viewerLiked, postKind: "post", authorUserId: postActor.userId })}
                            onTouchStart={onFocusedPostMediaTouchStart(postKey)}
                            onTouchMove={onFocusedPostMediaTouchMove}
                            onTouchEnd={onFocusedPostMediaTouchEnd(postKey, { liked: viewerLiked, postKind: "post", authorUserId: postActor.userId })}
                            onTouchCancel={onFocusedPostMediaTouchCancel}
                          >
                            {(mediaUrls.length > 1 ? mediaUrls : [activeMediaUrl]).map((url, index) => (
                              <div key={`focused-media-${postKey}-${index}`} className="main-profile-focused-media-slide">
                                {isVideoUrl(url) ? (
                                  <ProtectedVideo
                                    src={url}
                                    controls
                                    preload="metadata"
                                    className="main-profile-focused-media-asset"
                                    onLoadedMetadata={(event) => {
                                      const media = event.currentTarget;
                                      const seek = Number.isFinite(postCoverSec) ? postCoverSec : postTrimStartSec;
                                      if (Number.isFinite(seek) && seek > 0) {
                                        try { media.currentTime = seek; } catch { /* ignore */ }
                                      }
                                    }}
                                    onPlay={(event) => {
                                      const media = event.currentTarget;
                                      if (Number.isFinite(postTrimStartSec) && media.currentTime < Math.max(0, postTrimStartSec - 0.05)) {
                                        try { media.currentTime = postTrimStartSec; } catch { /* ignore */ }
                                      }
                                    }}
                                    onTimeUpdate={(event) => {
                                      const media = event.currentTarget;
                                      if (Number.isFinite(postTrimEndSec) && media.currentTime >= postTrimEndSec) {
                                        media.pause();
                                        const fallback = Number.isFinite(postTrimStartSec) ? postTrimStartSec : 0;
                                        try { media.currentTime = fallback; } catch { /* ignore */ }
                                      }
                                    }}
                                  />
                                ) : (
                                  <ProtectedImage
                                    src={url}
                                    alt={post.text || "Focused post"}
                                    className="main-profile-focused-media-asset" role="button" tabIndex={0} aria-label="Open image"
                                    onClick={event => { event.currentTarget.focus({ preventScroll: true }); openPhoneFullImage(postKey); }}
                                    onKeyDown={event => { if (['Enter', ' '].includes(event.key)) { event.preventDefault(); event.stopPropagation(); openPhoneFullImage(postKey); } }}
                                    onLoad={mediaUrls.length > 1 && index === 0 ? (event) => captureCarouselBaseline(postKey, event) : undefined}
                                  />
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="main-profile-media-fallback">Preview unavailable</div>
                        )}

                        {mediaUrls.length > 1 ? (
                          <>
                            <button
                              type="button"
                              className="main-profile-focused-media-nav is-left"
                              onClick={() => shiftFocusedPostMedia(postKey, -1, mediaUrls.length)}
                              aria-label="Previous media"
                              title="Previous media"
                            >
                              <ChevronLeft size={14} />
                            </button>
                            <button
                              type="button"
                              className="main-profile-focused-media-nav is-right"
                              onClick={() => shiftFocusedPostMedia(postKey, 1, mediaUrls.length)}
                              aria-label="Next media"
                              title="Next media"
                            >
                              <ChevronRight size={14} />
                            </button>
                            <span className="main-profile-focused-media-count">
                              {activeIndex + 1}/{mediaUrls.length}
                            </span>
                          </>
                        ) : null}
                      </div>

                      <div className="main-profile-focused-post-caption">
                        <p>
                          <MentionRichText
                            text={post.text || "Shared on Main."}
                            mentionClassName="main-mention-inline-btn"
                            onMentionClick={openProfileByMention}
                          />
                        </p>
                        <span>{formatRelativeAge(post.createdAt)}</span>
                      </div>

                      {isSavedFocusedPost ? (
                        <div className="main-media-tile-actions">
                          <button
                            type="button"
                            className={`main-media-tile-action${viewerLiked ? " is-on is-liked" : ""}`}
                            onClick={() => {
                              void togglePostLike(postKey, { postKind: "post", authorUserId: postActor.userId });
                            }}
                            aria-label={`${viewerLiked ? "Unlike" : "Like"} post, ${likeFallbackCount} like${likeFallbackCount === 1 ? "" : "s"}`}
                          >
                            <Heart size={14} fill={viewerLiked ? "currentColor" : "none"} />
                            {likeFallbackCount}
                          </button>
                          <button
                            type="button"
                            className="main-media-tile-action"
                            onClick={() => {
                              if (commentsCount > 0) {
                                toggleCommentsDropdown(postKey);
                                return;
                              }
                              void openCommentComposer(postKey, { postKind: "post", authorUserId: postActor.userId });
                            }}
                            aria-label={`${commentsCount} comment${commentsCount === 1 ? "" : "s"}`}
                          >
                            <MessageCircle size={14} />
                            {commentsCount}
                          </button>
                          <button
                            type="button"
                            className="main-media-tile-action is-on is-saved"
                            disabled
                          >
                            <Bookmark size={14} fill="currentColor" />
                            Saved
                          </button>
                          <button
                            type="button"
                            className="main-media-tile-action"
                            onClick={() => {
                              void shareProfilePost(post);
                            }}
                          >
                            <Share2 size={14} />
                            Share
                          </button>
                          <button
                            type="button"
                            className="main-media-tile-action"
                            onClick={() => enterVerseFromProfilePost(post)}
                            disabled={!normalizeVerseKey(post.sourceVerseKey)}
                          >
                            <ArrowUpRight size={14} />
                            Enter
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            className={`main-profile-focused-post-likes${likesExpandable ? " is-clickable" : ""}`}
                            onClick={likesExpandable ? () => toggleLikesDropdown(postKey) : undefined}
                            disabled={!likesExpandable}
                          >
                            {likeSummary.text}
                          </button>

                          {likesExpandable && likesExpanded ? (
                            <div className="main-profile-focused-like-users">
                              <input
                                type="text"
                                value={likesSearchByPostId[postKey] || ""}
                                placeholder="Search display names"
                                onChange={(event) => setLikesSearchByPostId((prev) => ({ ...prev, [postKey]: event.target.value }))}
                              />
                              <div className="main-profile-focused-like-users-list">
                                {likesFiltered.length === 0 ? (
                                  <p className="main-muted-copy">No matches.</p>
                                ) : (
                                  likesFiltered.map((actor) => (
                                    <p key={`like-user-${postKey}-${actorKey(actor)}`}>
                                      {renderActorName(actor)}
                                    </p>
                                  ))
                                )}
                              </div>
                            </div>
                          ) : null}

                          {commentsCount === 0 ? (
                            <p className="main-profile-focused-post-comments-toggle is-empty">No comments yet.</p>
                          ) : (
                            <button
                              type="button"
                              className="main-profile-focused-post-comments-toggle"
                              onClick={() => toggleCommentsDropdown(postKey)}
                            >
                              {commentsCount} comments
                            </button>
                          )}
                        </>
                      )}

                      <div className={`main-profile-focused-comments-panel main-profile-collapse${commentsPanelOpen ? " is-open" : ""}`}>
                        <div className="main-profile-collapse-inner">
                          {isLoadingInteractions && !commentsPanelOpen ? (
                            <LoadingState compact className="main-muted-copy" />
                          ) : (
                            renderThreadList({
                              postKey,
                              interactionData,
                              postKind: "post",
                              ownerUserId: targetUserId,
                              ownerUsername: profile?.core?.username || "",
                              emptyLabel: "No comments yet.",
                              composerButtonLabel: "Add a comment",
                              expectedCount: commentsCount,
                              unavailableLabel: "Comments could not be loaded right now.",
                            })
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          ) : (
            renderFriendsList(isFriendsCollapsed)
          )}
        </aside>
      </div>

      {deletePendingTarget && isTabletProfileLayout ? (
        <div
          className="main-profile-delete-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Delete content"
        >
          <div className="main-profile-delete-card" onClick={(event) => event.stopPropagation()}>
            <div className="main-profile-delete-card-copy">
              <h3>Delete this {deletePendingTarget.postKind === "tweet" ? "tweet" : "post"}?</h3>
              <p>This removes it from Main immediately.</p>
            </div>
            <div className="main-profile-delete-card-actions">
              <button
                type="button"
                className="main-inline-btn is-danger"
                onClick={() => {
                  void deleteSingleProfileContent(deletePendingTarget);
                }}
                disabled={deleteBusy}
              >
                <Trash2 size={14} />
                <span>{deleteBusy ? "Deleting..." : "Delete"}</span>
              </button>
              <button
                type="button"
                className="main-inline-btn"
                onClick={closeDeletePendingTarget}
                disabled={deleteBusy}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {deleteConfirmOpen && isDesktopDeleteSelectionMode ? (
        <div
          className="main-profile-delete-confirm main-surface-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete"
        >
          <div className="main-profile-delete-confirm-card" onMouseDown={(event) => event.stopPropagation()}>
            <div className="main-profile-delete-confirm-copy">
              <h3>Are you sure you want to continue?</h3>
              <p>
                Delete {deleteSelectedIds.length} selected item{deleteSelectedIds.length === 1 ? "" : "s"} from Main.
              </p>
            </div>
            <div className="main-profile-delete-confirm-actions">
              <button
                type="button"
                className="main-inline-btn is-danger"
                onClick={() => {
                  void deleteSelectedProfileContent();
                }}
                disabled={deleteBusy || deleteSelectedIds.length < 1}
              >
                <Trash2 size={14} />
                <span>{deleteBusy ? "Deleting..." : "Delete"}</span>
              </button>
              <button
                type="button"
                className="main-inline-btn"
                onClick={() => setDeleteConfirmOpen(false)}
                disabled={deleteBusy}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isTabletProfileLayout && showFriendsPanel ? (
        <>
          <div className={`main-profile-tablet-fab-shell${tabletFriendsOpen ? " is-hidden" : ""}`}>
            <button
              type="button"
              className="main-profile-tablet-fab"
              onClick={() => setTabletFriendsOpen(true)}
              aria-label={`Open ${friendsPanelTitle.toLowerCase()}`}
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <aside
            ref={profileTabletDrawerRef}
            className={`main-profile-tablet-friends-drawer${tabletFriendsOpen ? " is-open" : ""}`}
          >
            <div className="main-profile-tablet-friends-head">
              <div className="main-profile-tablet-friends-head-copy">
                <h3>{friendsPanelTitle}</h3>
                <p>Tap a {isSelf ? "friend" : "mutual friend"} to open profile.</p>
              </div>
            </div>
            {renderFriendsList(false)}
            <button
              type="button"
              className="main-profile-tablet-friends-close"
              onClick={() => setTabletFriendsOpen(false)}
              aria-label={`Close ${friendsPanelTitle.toLowerCase()}`}
            >
              <ChevronLeft size={18} />
            </button>
          </aside>
        </>
      ) : null}

      {isTabletProfileLayout ? (
        <>
          <div
            ref={profileTabletActionsRef}
            className={`main-profile-tablet-actions-shell${tabletActionsOpen ? " is-open" : ""}`}
          >
            <div className={`main-profile-tablet-actions-panel${tabletActionsOpen ? " is-open" : ""}`} aria-hidden={!tabletActionsOpen}>
              <button
                type="button"
                className="main-profile-tablet-actions-close"
                onClick={() => setTabletActionsOpen(false)}
                aria-label="Close profile actions"
              >
                <ChevronRight size={16} />
              </button>
              <div className="main-profile-tablet-actions-pill" role="menu" aria-label="Profile tablet actions">
                <button
                  type="button"
                  className="main-circle-btn"
                  onClick={() => {
                    setVerseSettingsOpen((value) => !value);
                    setTabletActionsOpen(false);
                  }}
                  aria-label="Verse settings"
                  title="Verse settings"
                >
                  <Settings2 size={16} />
                </button>
                <button
                  type="button"
                  className="main-circle-btn"
                  onClick={() => {
                    navigate("/settings");
                    setTabletActionsOpen(false);
                  }}
                  aria-label="Main settings"
                  title="Main settings"
                >
                  <Settings size={16} />
                </button>
                <SupportQuickActionButtons onAfterAction={() => setTabletActionsOpen(false)} />
              </div>
            </div>
            <button
              type="button"
              className={`main-profile-tablet-actions-fab${tabletActionsOpen ? " is-hidden" : ""}`}
              onClick={() => setTabletActionsOpen(true)}
              aria-label="Open profile actions"
            >
              <ChevronLeft size={18} />
            </button>
          </div>
        </>
      ) : null}

      {renderPhonePostViewer()}

      <ShareSheetModal
        open={shareModalState.open}
        target={shareModalState.target}
        onClose={closeShareModal}
      />

      {guestAuthPromptOpen ? (
        <div
          className="main-surface-modal-overlay main-profile-guest-auth-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Log in to interact on Rora"
          onMouseDown={() => setGuestAuthPromptOpen(false)}
        >
          <div
            className="auth-card main-profile-guest-auth-modal"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="main-surface-modal-close main-profile-guest-auth-close"
              onClick={() => setGuestAuthPromptOpen(false)}
              aria-label="Close modal"
            >
              <X size={16} />
            </button>

            <div className="auth-entry-card main-profile-guest-auth-modal-body">
              <div className="auth-entry-header">
                <p className="auth-entry-kicker">Rora Main</p>
                <h1>Log in or Sign Up</h1>
                <p>Please log in or sign up to interact with the profile.</p>
              </div>

              <div className="main-profile-guest-auth-actions">
                <Link to={guestProfileLoginHref} className="auth-entry-submit">
                  Log in
                </Link>
                <Link to={guestProfileRegisterHref} className="auth-entry-secondary-btn">
                  Create account
                </Link>
              </div>

              {AUTH_PROVIDER_FLAGS.discord ? (
                <>
                  <div className="auth-entry-separator" role="separator" aria-label="Or continue with">
                    <span>or</span>
                  </div>
                  <div className="auth-entry-oauth-grid">
                    <button
                      type="button"
                      className="auth-entry-oauth-btn is-discord"
                      onClick={() => startGuestProfileOAuth("discord")}
                      disabled={guestAuthOauthBusy === "discord"}
                    >
                      {guestAuthOauthBusy === "discord" ? (
                        <>
                          <span className="auth-entry-inline-spinner" aria-hidden="true" />
                          Redirecting...
                        </>
                      ) : (
                        <>
                          <OAuthProviderIcon provider="discord" />
                          Continue with Discord
                        </>
                      )}
                    </button>
                  </div>
                </>
              ) : null}

              <p className="auth-entry-footer-copy main-profile-guest-auth-footer">
                You’ll return to this same profile after auth.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {isSelf && profileEditOpen ? (
        <PhoneOverlayPortal enabled={isPhone}>
        <div
          className={`main-profile-edit-overlay${isPhone ? " is-phone" : ""}${profileEditClosing ? " is-closing" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-label="Edit profile visuals"
          onMouseDown={(event) => {
            if (event.target !== event.currentTarget || profileEditSaving || profileEditClosing || profileEditHasChanges) return;
            closeProfileEditOverlay();
          }}
        >
          <div
            className={`main-profile-edit-modal${isPhone ? " is-phone is-swipeable" : ""}${profileEditClosing ? " is-closing" : ""}`}
            onMouseDown={(event) => event.stopPropagation()}
            onPointerMove={isPhone ? onEditSheetPointerMove : undefined}
            onPointerUp={isPhone ? onEditSheetPointerEnd : undefined}
            onPointerCancel={isPhone ? onEditSheetPointerEnd : undefined}
            style={isPhone && editSheetDragY && !profileEditClosing ? { transform: `translateY(${editSheetDragY}px)`, transition: "none" } : undefined}
          >
            {isPhone ? (
              <span
                className="main-profile-edit-grab"
                aria-hidden="true"
                onPointerDown={onEditSheetPointerStart}
                onPointerMove={onEditSheetPointerMove}
                onPointerUp={onEditSheetPointerEnd}
                onPointerCancel={onEditSheetPointerEnd}
                onMouseDown={onEditSheetMouseStart}
              />
            ) : null}
            <div
              className="main-profile-edit-head"
              onPointerDown={isPhone ? onEditSheetPointerStart : undefined}
              onPointerMove={isPhone ? onEditSheetPointerMove : undefined}
              onPointerUp={isPhone ? onEditSheetPointerEnd : undefined}
              onPointerCancel={isPhone ? onEditSheetPointerEnd : undefined}
              onMouseDown={isPhone ? onEditSheetMouseStart : undefined}
            >
              <div>
                <h3>Edit profile</h3>
                <p>Update your avatar, profile banner, and profile background.</p>
              </div>
              {!isPhone ? (
                <button
                  type="button"
                  className="main-profile-edit-close-btn"
                  onClick={closeProfileEditOverlay}
                  disabled={profileEditSaving}
                  aria-label="Close profile editor"
                >
                  <X size={16} />
                </button>
              ) : null}
            </div>

            <ProfileSaveReview key={String(user?.id)} accountId={user?.id} model={heldProfile} saveError={profileSaveError} />
            <div className="main-profile-edit-layout">
              <div
                className="main-profile-edit-preview-shell"
                style={profileEditPreview.background ? {
                  backgroundImage: `linear-gradient(180deg, rgba(2,4,7,.22), rgba(2,4,7,.58)), url(${profileEditPreview.background})`,
                } : undefined}
              >
                <div className="main-profile-edit-preview-card">
                  <div className="main-profile-edit-preview-top">
                    <span className="main-profile-edit-preview-avatar-wrap">
                      {profileEditPreview.pfp ? (
                        <ProtectedImage src={profileEditPreview.pfp} alt={profile.core?.username || "profile"} className="main-profile-edit-preview-avatar" />
                      ) : (
                        <span className="main-profile-edit-preview-avatar-fallback">
                          {String(profileDisplayName || "U").charAt(0).toUpperCase()}
                        </span>
                      )}
                    </span>

                    <div className="main-profile-edit-preview-copy">
                      <strong>{profileDisplayName}</strong>
                      <span>@{profile.core?.username}</span>
                      {profileBio ? <p>{profileBio}</p> : null}
                    </div>
                  </div>

                  <div
                    className="main-profile-edit-preview-banner"
                    style={profileEditPreview.banner ? { backgroundImage: `url(${profileEditPreview.banner})` } : undefined}
                  >
                    <div className="main-profile-edit-preview-pill">Verse activity</div>
                    <div className="main-profile-edit-preview-pill">Connector activity</div>
                    <div className="main-profile-edit-preview-pill">Friends activity</div>
                  </div>
                </div>
              </div>

              <div className="main-profile-edit-form">
                {isPhone ? (
                  <div className="main-profile-edit-mobile-pickers">
                    {[
                      { field: "pfp", label: "Avatar", hint: "Square image works best", PickerIcon: UserRound },
                      { field: "banner", label: "Display banner", hint: "Wide image, around 3:1", PickerIcon: ImageIcon },
                      { field: "background", label: "Page background", hint: "Fills your profile backdrop", PickerIcon: Wallpaper },
                    ].map(({ field, label, hint, PickerIcon }) => {
                      const previewSrc = profileEditPreview[field];
                      const staged = profileEditFiles[field];
                      return (
                        <div key={`edit-picker-${field}`} className="main-profile-edit-mobile-picker">
                          <button
                            type="button"
                            className="main-profile-edit-mobile-picker-tap"
                            onClick={() => openProfileEditFilePicker(field)}
                            aria-label={`Choose ${label} image`}
                          >
                            <span
                              className={`main-profile-edit-mobile-picker-thumb is-${field}`}
                              style={previewSrc ? { backgroundImage: `url(${previewSrc})` } : undefined}
                            >
                              {previewSrc ? null : createElement(PickerIcon, { size: 20, "aria-hidden": true })}
                            </span>
                            <span className="main-profile-edit-mobile-picker-copy">
                              <strong>{label}</strong>
                              <small>{staged ? staged.name : previewSrc ? "Tap to change" : hint}</small>
                            </span>
                            <span className="main-profile-edit-mobile-picker-cta" aria-hidden="true">
                              <ImagePlus size={18} />
                            </span>
                          </button>
                          {staged ? (
                            <button
                              type="button"
                              className="main-profile-edit-mobile-picker-undo"
                              onClick={() => updateProfileEditFile(field, null)}
                            >
                              <RotateCcw size={13} />
                              <span>Undo</span>
                            </button>
                          ) : null}
                          <NativeFileInput
                            type="file"
                            accept="image/*"
                            className="main-profile-edit-file-input"
                            ref={(node) => { profileEditFileInputRefs.current[field] = node; }}
                            onChange={(event) => updateProfileEditFile(field, event.target.files?.[0] || null)}
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <>
                    <div className="main-profile-edit-field">
                      <label htmlFor="profile-edit-pfp-url">Profile picture URL</label>
                      <input
                        id="profile-edit-pfp-url"
                        type="text"
                        value={profileEditDraft.pfpUrl}
                        onChange={(event) => updateProfileEditDraftField("pfpUrl", event.target.value)}
                        placeholder="https://..."
                      />
                      <div
                        className={`main-profile-edit-dropzone${profileEditDragField === "pfp" ? " is-dragging" : ""}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => openProfileEditFilePicker("pfp")}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            openProfileEditFilePicker("pfp");
                          }
                        }}
                        onDragEnter={(event) => onProfileEditDragEnter("pfp", event)}
                        onDragOver={onProfileEditDragOver}
                        onDragLeave={(event) => onProfileEditDragLeave("pfp", event)}
                        onDrop={(event) => onProfileEditDrop("pfp", event)}
                      >
                        <p>Drop image here or click to upload</p>
                        <small>{profileEditFiles.pfp?.name || "PNG, JPG, WEBP"}</small>
                      </div>
                      <NativeFileInput
                        type="file"
                        accept="image/*"
                        className="main-profile-edit-file-input"
                        ref={(node) => { profileEditFileInputRefs.current.pfp = node; }}
                        onChange={(event) => updateProfileEditFile("pfp", event.target.files?.[0] || null)}
                      />
                    </div>

                    <div className="main-profile-edit-field">
                      <label htmlFor="profile-edit-banner-url">Display bar banner URL</label>
                      <input
                        id="profile-edit-banner-url"
                        type="text"
                        value={profileEditDraft.bannerUrl}
                        onChange={(event) => updateProfileEditDraftField("bannerUrl", event.target.value)}
                        placeholder="https://..."
                      />
                      <div
                        className={`main-profile-edit-dropzone${profileEditDragField === "banner" ? " is-dragging" : ""}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => openProfileEditFilePicker("banner")}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            openProfileEditFilePicker("banner");
                          }
                        }}
                        onDragEnter={(event) => onProfileEditDragEnter("banner", event)}
                        onDragOver={onProfileEditDragOver}
                        onDragLeave={(event) => onProfileEditDragLeave("banner", event)}
                        onDrop={(event) => onProfileEditDrop("banner", event)}
                      >
                        <p>Drop image here or click to upload</p>
                        <small>{profileEditFiles.banner?.name || "PNG, JPG, WEBP"}</small>
                      </div>
                      <NativeFileInput
                        type="file"
                        accept="image/*"
                        className="main-profile-edit-file-input"
                        ref={(node) => { profileEditFileInputRefs.current.banner = node; }}
                        onChange={(event) => updateProfileEditFile("banner", event.target.files?.[0] || null)}
                      />
                    </div>

                    <div className="main-profile-edit-field">
                      <label htmlFor="profile-edit-background-url">Page background URL</label>
                      <input
                        id="profile-edit-background-url"
                        type="text"
                        value={profileEditDraft.backgroundUrl}
                        onChange={(event) => updateProfileEditDraftField("backgroundUrl", event.target.value)}
                        placeholder="https://..."
                      />
                      <div
                        className={`main-profile-edit-dropzone${profileEditDragField === "background" ? " is-dragging" : ""}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => openProfileEditFilePicker("background")}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            openProfileEditFilePicker("background");
                          }
                        }}
                        onDragEnter={(event) => onProfileEditDragEnter("background", event)}
                        onDragOver={onProfileEditDragOver}
                        onDragLeave={(event) => onProfileEditDragLeave("background", event)}
                        onDrop={(event) => onProfileEditDrop("background", event)}
                      >
                        <p>Drop image here or click to upload</p>
                        <small>{profileEditFiles.background?.name || "PNG, JPG, WEBP"}</small>
                      </div>
                      <NativeFileInput
                        type="file"
                        accept="image/*"
                        className="main-profile-edit-file-input"
                        ref={(node) => { profileEditFileInputRefs.current.background = node; }}
                        onChange={(event) => updateProfileEditFile("background", event.target.files?.[0] || null)}
                      />
                    </div>

                    <div className="main-profile-edit-actions">
                      <button type="button" onClick={closeProfileEditOverlay} disabled={profileEditSaving}>
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="is-primary"
                        onClick={() => void saveProfileVisuals()}
                        disabled={profileEditSaving || !profileEditHasChanges || heldProfile.loading || Boolean(heldProfile.error) || heldProfile.items.length > 0}
                      >
                        {profileEditSaving ? "Saving..." : "Save changes"}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            {isPhone ? (
              <div className="main-profile-edit-actions main-profile-edit-mobile-footer">
                <button type="button" onClick={closeProfileEditOverlay} disabled={profileEditSaving}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="is-primary"
                  onClick={() => void saveProfileVisuals()}
                  disabled={profileEditSaving || !profileEditHasChanges || heldProfile.loading || Boolean(heldProfile.error) || heldProfile.items.length > 0}
                >
                  {profileEditSaving ? "Saving..." : "Save changes"}
                </button>
              </div>
            ) : null}
          </div>
        </div>
        </PhoneOverlayPortal>
      ) : null}

      {isPhone ? (
        // Portal to the shell root: the section has `contain: layout paint`
        // (view-transition isolation), which makes it the containing block for
        // `position: fixed`, so an in-section sheet was trapped below the topbar
        // — its scrim couldn't cover the chrome, leaving the page interactive.
        // Mounting at the root (like the edit sheet) restores a true viewport
        // overlay: full scrim, scroll-locked behind, swipe-to-close.
        <PhoneOverlayPortal enabled={isPhone}>
          <MobileActionSheet
            open={phoneActionsOpen}
            title="Profile actions"
            swipeToClose
            hideClose
            onClose={() => setPhoneActionsOpen(false)}
            actions={[
              ...(showFriendsPanel
                ? [{
                    key: "friends",
                    label: `${friendsPanelCountLabel} · ${profile.friends?.totalCount ?? profileFriends.length}`,
                    onClick: () => setPhoneFriendsOpen(true),
                  }]
                : []),
              ...(isSelf
                ? [
                    { key: "settings", label: "Account settings", onClick: () => navigate("/settings") },
                    // Main posts only: the Verse library has nothing to select (see the corner menu).
                    ...(profileIsVerseLibrary ? [] : [{ key: "delete", label: "Delete posts", variant: "destructive", onClick: enterDeleteSelectionMode }]),
                  ]
                : []),
              ...(isFriend
                ? [{
                    key: "unfriend",
                    label: friendActionBusy ? "Unfriending…" : "Unfriend",
                    variant: "destructive",
                    disabled: friendActionBusy,
                    closeOnSelect: false,
                    onClick: unfriendProfileUser,
                  }]
                : []),
              // The action row shows "Requested" or "Accept"; the way back out
              // of either lives here.
              ...(!isSelf && !isFriend && friendRequestState === "sent"
                ? [{
                    key: "unsend",
                    label: friendActionBusy ? "Unsending…" : "Unsend friend request",
                    variant: "destructive",
                    disabled: friendActionBusy,
                    onClick: unsendFriendRequest,
                  }]
                : []),
              ...(!isSelf && !isFriend && friendRequestState === "incoming"
                ? [{
                    key: "reject",
                    label: friendActionBusy ? "Rejecting…" : "Reject friend request",
                    variant: "destructive",
                    disabled: friendActionBusy,
                    onClick: rejectIncomingFriendRequest,
                  }]
                : []),
              // The desktop corner menu's Block and Report: hidden on phones in
              // favour of this sheet (main.css), so they live here, on every
              // other member's profile, friend or not, private or not.
              ...(!isSelf && user?.id
                ? [
                    { key: "block", label: "Block", onClick: () => void blockProfileUser() },
                    { key: "report", label: "Report", variant: "destructive", onClick: () => void reportProfileUser() },
                  ]
                : []),
            ]}
          />
          <MobileBottomSheet
            open={phoneFriendsOpen}
            title={friendsPanelTitle}
            kicker={`${profile.friends?.totalCount ?? profileFriends.length} total`}
            swipeToClose
            onClose={() => setPhoneFriendsOpen(false)}
          >
            <div className="main-profile-mobile-friends-sheet">
              {renderFriendsList(false)}
            </div>
          </MobileBottomSheet>
        </PhoneOverlayPortal>
      ) : null}
    </section>
  );
}
