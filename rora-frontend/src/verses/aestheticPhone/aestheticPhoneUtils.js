import { boardItemCount } from "../boardCounts.js";
import {
  getPacketAuthorUsername,
  getPacketMetricCounts,
  getPacketPostText,
  getPacketSubaccountId,
} from "../../main/contracts/contentPacket.js";
import { isTrackerActivity, trackerActivityCopy, trackerActivityIntent } from "../aestheticTrackerDisplay.js";

export const API_BASE = import.meta.env.VITE_BACKEND_URL || import.meta.env.VITE_API_BASE_URL || "";

export function asText(value) {
  return String(value || "").trim();
}

export function safeUrl(value, baseUrl = API_BASE) {
  if (typeof value !== "string") return "";
  const raw = value.trim();
  if (!raw) return "";
  if (/^(https?:)?\/\//i.test(raw) || raw.startsWith("data:") || raw.startsWith("blob:")) {
    return raw;
  }
  if (!baseUrl) return raw;
  const path = raw.startsWith("/") ? raw : `/${raw}`;
  return `${String(baseUrl).replace(/\/+$/, "")}${path}`;
}

export function formatCount(value) {
  const n = Number(value || 0);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(".0", "")}K`;
  return String(Math.max(0, n));
}

export function clampPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (n <= 1) return Math.max(0, Math.min(100, Math.round(n * 100)));
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function prettyLabel(value, fallback = "forming") {
  const raw = asText(value);
  if (!raw) return fallback;
  return raw
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b[a-z]/g, (char) => char.toUpperCase());
}

export function getAtPath(obj, path) {
  if (!obj || !path) return undefined;
  return String(path).split(".").reduce((cur, key) => (
    cur && typeof cur === "object" ? cur[key] : undefined
  ), obj);
}

export function setAtPath(obj, path, value) {
  const root = obj && typeof obj === "object" && !Array.isArray(obj) ? obj : {};
  const parts = String(path || "").split(".").filter(Boolean);
  let cur = root;
  parts.forEach((key, index) => {
    if (index === parts.length - 1) {
      cur[key] = value;
      return;
    }
    if (!cur[key] || typeof cur[key] !== "object" || Array.isArray(cur[key])) cur[key] = {};
    cur = cur[key];
  });
  return root;
}

export function deepClone(value) {
  return JSON.parse(JSON.stringify(value ?? {}));
}

export function buildPatchFromDirtyPaths(draft, dirtyPaths) {
  const patch = {};
  dirtyPaths.forEach((path) => setAtPath(patch, path, getAtPath(draft, path)));
  return patch;
}

function pickField(obj, keys = []) {
  if (!obj || typeof obj !== "object") return "";
  for (const key of keys) {
    const value = obj?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (typeof entry === "string" && entry.trim()) return entry.trim();
        if (entry && typeof entry === "object") {
          const nested = pickField(entry, ["publicUrl", "url", "src", "path", "mediaUrl", "media_url", "image", "image_url"]);
          if (nested) return nested;
        }
      }
    }
    if (value && typeof value === "object") {
      const nested = pickField(value, ["publicUrl", "url", "src", "path", "mediaUrl", "media_url", "image", "image_url"]);
      if (nested) return nested;
    }
  }
  return "";
}

export function pickProfileAvatar(profile = {}, fallback = {}) {
  return pickField(profile, [
    "pfp",
    "profile_picture",
    "profilePicture",
    "profilePic",
    "avatar",
    "avatar_url",
    "avatarUrl",
    "pfp_url",
    "photo",
  ]) || pickField(fallback, [
    "pfp",
    "profile_picture",
    "profilePicture",
    "profilePic",
    "avatar",
    "avatar_url",
    "avatarUrl",
    "pfp_url",
    "photo",
  ]);
}

export function pickProfileBanner(profile = {}, fallback = {}) {
  return pickField(profile, [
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
  ]) || pickField(fallback, [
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
  ]);
}

export function buildProfileIdentity({ payload = null, userSubAccount = null, verseSettings = null } = {}) {
  const user = payload?.user || userSubAccount || {};
  const profile = user?.profiledata || user?.profileData || user?.profile || {};
  const settingsProfile =
    verseSettings?.profile && typeof verseSettings.profile === "object"
      ? verseSettings.profile
      : {};
  const acc = user?.acc_settings || {};
  const username = asText(
    profile.username ||
    settingsProfile.username ||
    user?.username ||
    userSubAccount?.username ||
    "user"
  ).replace(/^@+/, "");
  const displayName = asText(
    profile.displayName ||
    profile.name ||
    settingsProfile.displayName ||
    user?.displayName ||
    username ||
    "User"
  );
  // The persona row first (2.2.17 item 11): a new picture is installed there
  // when its checks release it, while the settings copy can still hold the
  // previous one. Settings only fill in when the row has none.
  const avatar = safeUrl(pickProfileAvatar(profile, user) || settingsProfile.pfp);
  const banner = safeUrl(pickProfileBanner(profile, user) || settingsProfile.banner);
  const followersCount =
    Number(acc.followers_count ?? acc.followersCount) ||
    (Array.isArray(acc.followers) ? acc.followers.length : 0);
  const followingCount =
    Number(acc.following_count ?? acc.followingCount) ||
    (Array.isArray(acc.following) ? acc.following.length : 0);
  return {
    subAccId: user?.id || userSubAccount?.id || payload?.user?.id || null,
    username,
    displayName,
    bio: asText(profile.bio || settingsProfile.bio || ""),
    avatar,
    banner,
    followersCount,
    followingCount,
    vibe: prettyLabel(profile.vibe || profile.aesthetic || settingsProfile.vibe || "core forming"),
  };
}

export function extractMediaList(row) {
  const media = row?.media || row?.media_items || row?.attachments || null;
  if (Array.isArray(media)) {
    return media
      .map((entry) => ({
        url: safeUrl(entry?.url || entry?.src || entry?.publicUrl || entry?.image || entry?.mediaUrl || ""),
        type: asText(entry?.type || entry?.mediaType || entry?.mime || entry?.mimeType).toLowerCase(),
      }))
      .filter((entry) => entry.url);
  }
  if (typeof media === "string") {
    try {
      const parsed = JSON.parse(media);
      if (Array.isArray(parsed)) return extractMediaList({ media: parsed });
      if (parsed && typeof parsed === "object") return extractMediaList(parsed);
    } catch {
      return [{ url: safeUrl(media), type: "" }];
    }
  }
  if (media && typeof media === "object") {
    return [{
      url: safeUrl(media.url || media.src || media.publicUrl || media.image || media.mediaUrl || ""),
      type: asText(media.type || media.mediaType || media.mime || media.mimeType).toLowerCase(),
    }].filter((entry) => entry.url);
  }
  const direct = row?.coverUrl || row?.cover_url || row?.imageUrl || row?.image_url || row?.thumbUrl || row?.thumb_url || row?.media_url || row?.image || "";
  return direct ? [{ url: safeUrl(direct), type: asText(row?.mediaType || row?.media_type || row?.type).toLowerCase() }] : [];
}

export function firstMediaUrl(row) {
  return extractMediaList(row)[0]?.url || "";
}

export function getPostId(row) {
  const candidate =
    row?.postId ||
    row?.post_id ||
    row?.contentId ||
    row?.content_id ||
    row?.object_id ||
    row?.post?.id ||
    row?.id ||
    "";
  return asText(candidate);
}

export function normalizePost(row) {
  const id = getPostId(row);
  const counts = getPacketMetricCounts(row);
  const authorProfile = row?.author?.profiledata || row?.author || {};
  const username = getPacketAuthorUsername(row) || asText(authorProfile.username || row?.username).replace(/^@+/, "");
  const media = extractMediaList(row);
  return {
    id,
    text: getPacketPostText(row) || asText(row?.caption || row?.text || row?.title || ""),
    mediaUrl: media[0]?.url || "",
    mediaType: media[0]?.type || "",
    authorSubAccId: getPacketSubaccountId(row) || row?.subAccId || row?.subaccountId || row?.author?.id || null,
    authorName: asText(authorProfile.name || authorProfile.displayName || username || "User"),
    authorUsername: username || "user",
    likeCount: Number(counts?.likes ?? row?.likeCount ?? row?.like_count) || 0,
    commentCount: Number(counts?.comments ?? row?.commentCount ?? row?.comment_count) || 0,
    moderation: row?.moderation || row?._moderation,
    raw: row,
  };
}

export function getBoardItemPostId(item) {
  return asText(
    item?.postId ||
    item?.post_id ||
    item?.rora_post_id ||
    item?.contentId ||
    item?.content_id ||
    item?.post?.id ||
    item?.id ||
    ""
  );
}

export function getBoardItemMedia(item) {
  return firstMediaUrl(item?.post || item) || safeUrl(item?.coverUrl || item?.thumb || item?.mediaUrl || item?.media || "");
}

export function normalizeBoard(board) {
  const items = Array.isArray(board?.items) ? board.items : [];
  const explicitCover = safeUrl(
    board?.displayImageUrl ||
      board?.display_image_url ||
      board?.displayPictureUrl ||
      board?.display_picture_url ||
      board?.displayPicture ||
      board?.display_picture ||
      board?.coverImageUrl ||
      board?.cover_image_url ||
      board?.coverUrl ||
      board?.cover_url ||
      board?.cover ||
      ""
  );
  const itemCovers = items.map(getBoardItemMedia).filter(Boolean).slice(0, 4);
  const covers = explicitCover ? [explicitCover] : itemCovers;
  return {
    id: asText(board?.id),
    title: asText(board?.name || board?.title || "Board"),
    description: asText(board?.description || ""),
    isPrivate: board?.isPrivate === true || board?.is_private === true,
    itemCount: boardItemCount(board),
    countsUnavailable: board?.countsUnavailable === true,
    explicitCover,
    itemCovers,
    covers,
    items,
    raw: board,
  };
}

export function normalizeActivityTarget(item) {
  const payload = item?.payload || {};
  const intent = payload?.intent || {};
  const postId =
    payload?.postId ||
    payload?.post_id ||
    payload?.targetPostId ||
    payload?.target_post_id ||
    payload?.objectPostId ||
    item?.object_id ||
    intent?.payload?.postId ||
    "";
  const actor = Array.isArray(payload?.actors) ? payload.actors[0] : payload?.actor || payload?.user || {};
  const subAccId =
    payload?.subAccId ||
    payload?.sub_acc_id ||
    payload?.subaccountId ||
    payload?.requesterSubAccId ||
    actor?.id ||
    actor?.subAccId ||
    actor?.sub_acc_id ||
    intent?.payload?.subAccId ||
    "";
  const boardId = payload?.boardId || payload?.board_id || intent?.payload?.boardId || "";
  return {
    postId: asText(postId),
    subAccId: asText(subAccId),
    boardId: asText(boardId),
  };
}

export function activityCopy(item) {
  if (isTrackerActivity(item)) {
    const { title, body } = trackerActivityCopy(item);
    return { title, body };
  }
  const payload = item?.payload || {};
  const actor = Array.isArray(payload?.actors) ? payload.actors[0] : payload?.actor || payload?.user || {};
  const actorName = asText(actor?.displayName || actor?.name || actor?.username || payload?.actorName || payload?.actorUsername || "Someone");
  const type = asText(item?.activity_type || item?.type).toLowerCase();
  if (type.includes("comment")) return { title: `${actorName} commented on your post`, body: asText(payload?.commentPreview || payload?.preview || "Tap to read") };
  if (type.includes("save") || type.includes("board")) return { title: `${actorName} saved your post`, body: asText(payload?.boardName || payload?.boardTitle || "Curated to a board") };
  if (type.includes("follow_request")) return { title: `${actorName} requested to follow you`, body: "Review the request" };
  if (type.includes("follow")) return { title: `${actorName} followed you`, body: asText(actor?.username ? `@${actor.username}` : "Open profile") };
  if (type.includes("mention")) return { title: `${actorName} mentioned you`, body: asText(payload?.preview || "Tap to open") };
  // Release 2.2.18 (owner item 17): a Verse DM's row read "liked your post" (the fallback below).
  if (type === "dm_message" || type.startsWith("dm_")) return { title: `${actorName} sent you a message`, body: asText(payload?.messagePreview || payload?.preview || "Tap to read") };
  return { title: `${actorName} liked your post`, body: asText(actor?.username ? `@${actor.username}` : "Tap to see the post") };
}

/**
 * Release 2.2.18 (owner item 17): opens what an activity item is about, the same way from the Activity list and from
 * the notice island. A tracker update opens the member's own tracker (never an intent carried in the item); a DM opens
 * its chat; a post opens the post; a board opens the board; a person opens their profile.
 */
export function openActivityTarget(item, { emitIntent, verseType, verseId = null, onOpenBoardsDetail, from = "AestheticPhoneActivity" } = {}) {
  if (!item || typeof emitIntent !== "function") return false;
  if (isTrackerActivity(item)) {
    emitIntent(trackerActivityIntent({ verseType, verseId }));
    return true;
  }
  const type = asText(item?.activity_type || item?.type).toLowerCase();
  const payload = item?.payload || {};
  if (type === "dm_message" || type.startsWith("dm_")) {
    const threadId = asText(payload?.threadId || payload?.intent?.payload?.threadId || item?.object_id);
    if (threadId) {
      emitIntent({ type: "OPEN_DM_THREAD", from, payload: { threadId, label: asText(payload?.intent?.payload?.label) || "Message", verseType, verseId } });
      return true;
    }
  }
  const target = normalizeActivityTarget(item);
  if (target.postId && !type.includes("follow")) {
    emitIntent({ type: "OPEN_POST_FOCUS", from, payload: { postId: target.postId, verseType }, meta: { source: "phone_activity" } });
    return true;
  }
  if (target.boardId && typeof onOpenBoardsDetail === "function") {
    onOpenBoardsDetail(target.boardId, { readOnly: true });
    return true;
  }
  if (target.subAccId) {
    emitIntent({ type: "OPEN_USER_OVERLAY", from, payload: { subAccId: target.subAccId, verseType } });
    return true;
  }
  const intent = payload?.intent;
  if (intent?.type) {
    emitIntent(intent);
    return true;
  }
  return false;
}
