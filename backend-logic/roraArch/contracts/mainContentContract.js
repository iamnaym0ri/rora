/**
 * Main Content Contract
 *
 * Canonical types and helpers for Main-native content (posts and tweets).
 * All consumers — profile, feed, composer — must rely on these shapes.
 *
 * This contract does NOT cover verse-origin content (use contentPacket.js for that).
 */

import { serializeUtcPostTimestamp } from "../../shared/postTimestamp.js";

// ─── Content Types ──────────────────────────────────────────────

export const MAIN_CONTENT_TYPES = {
  POST: "post",    // media-first, can include caption/text blocks
  TWEET: "tweet",  // text-first, can include media
};

// ─── Media Policy ──────────────────────────────────────────────

export const MEDIA_POLICY = {
  maxFiles: 10,
  maxFileSizeImage: 10 * 1024 * 1024,   // 10 MB
  maxFileSizeVideo: 75 * 1024 * 1024,    // 75 MB
  maxTotalSize: 100 * 1024 * 1024,       // 100 MB
  allowedImageMimes: new Set(["image/jpeg", "image/png", "image/webp"]),
  allowedVideoMimes: new Set(["video/mp4", "video/webm", "video/quicktime"]),
};

export function getAllowedMimes() {
  return new Set([...MEDIA_POLICY.allowedImageMimes, ...MEDIA_POLICY.allowedVideoMimes]);
}

// ─── Content Policy Defaults ───────────────────────────────────

export const CONTENT_POLICY_DEFAULTS = {
  allowLikes: true,
  allowComments: true,
  replyPermission: "everyone", // everyone | friends | mentioned_only | nobody
};

export function resolveContentPolicy(metadata) {
  const stored = metadata?.contentPolicy;
  if (!stored || typeof stored !== "object") return { ...CONTENT_POLICY_DEFAULTS };
  return {
    allowLikes: stored.allowLikes !== false,
    allowComments: stored.allowComments !== false,
    replyPermission: ["everyone", "friends", "mentioned_only", "nobody"].includes(stored.replyPermission)
      ? stored.replyPermission
      : CONTENT_POLICY_DEFAULTS.replyPermission,
  };
}

// ─── Mention Parsing ───────────────────────────────────────────

const MENTION_REGEX = /@([a-zA-Z0-9_]{1,30})\b/g;

export function extractMentionUsernames(text) {
  if (!text || typeof text !== "string") return [];
  const seen = new Set();
  const result = [];
  for (const match of text.matchAll(MENTION_REGEX)) {
    const lower = match[1].toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      result.push(lower);
    }
  }
  return result;
}

// ─── Video Metadata Helpers ────────────────────────────────────

export function resolveVideoMeta(metadata) {
  const video = metadata?.blocks?.video;
  if (!video || typeof video !== "object") return null;
  return {
    trimStartMs: video.trimStartMs ?? video.trim?.start ?? null,
    trimEndMs: video.trimEndMs ?? video.trim?.end ?? null,
    coverTimeMs: video.coverTimeMs ?? video.coverTime ?? null,
  };
}

// ─── Cursor Helpers ─────────────────────────────────────────────

/**
 * Build a composite cursor from a content row.
 * Format: "createdAt|id" — deterministic, no duplicates.
 */
export function buildCursor(row) {
  if (!row) return null;
  const ts = row.created_at || row.createdAt || "";
  const id = row.id ?? "";
  return `${ts}|${id}`;
}

/**
 * Parse a composite cursor into { createdAt, id }.
 */
export function parseCursor(cursor) {
  if (!cursor || typeof cursor !== "string") return null;
  const sep = cursor.lastIndexOf("|");
  if (sep < 0) return null;
  return {
    createdAt: cursor.slice(0, sep),
    id: cursor.slice(sep + 1),
  };
}

// ─── Response Shapes ────────────────────────────────────────────

/**
 * @typedef {Object} MainContentRow
 * @property {number}       id
 * @property {"post"|"tweet"} postType
 * @property {Object}       author          - { userId, username, displayName, pfp, profileVisibility }
 * @property {string|null}  textContent     - tweet body or post text body
 * @property {string|null}  caption         - media post caption
 * @property {Array}        media           - [{ url, kind }]
 * @property {Object}       counters        - { likeCount, commentCount, shareCount, viewCount, saveCount }
 * @property {boolean}      likedByMe
 * @property {Object}       contentPolicy   - { allowLikes, allowComments, replyPermission }
 * @property {Array}        mentions        - [{ userId, username }]
 * @property {Object|null}  videoMeta       - { trimStartMs, trimEndMs, coverTimeMs } or null
 * @property {string}       createdAt       - ISO timestamp
 * @property {string}       cursor          - composite "createdAt|id"
 */

/**
 * Shape a raw DB row + resolved author into a MainContentRow.
 */
export function toMainContentRow(row, author, likedByMe = false) {
  // Browser-facing media, so it is projected onto the Rora media origin here —
  // the one place every Main post passes through on its way out (list, single
  // and feed all shape rows with this function).
  //
  // Projected from the URL rather than from `metadata.storageObjects`: the key
  // array and the URL array have no index correspondence, so pairing them would
  // be a guess. The URL is unambiguous and the resolver refuses anything it
  // cannot prove is Rora Storage, which leaves provider media untouched.
  const media = projectMediaDeep(normalizeMedia(row.media));
  const caption = extractCaption(row.media, row.text_content, row.post_type);
  const metadata = row.metadata || {};

  return {
    id: row.id,
    postType: row.post_type || "post",
    author: {
      userId: author?.userId ?? row.user_id,
      username: author?.username ?? "user",
      displayName: author?.displayName ?? author?.username ?? "user",
      pfp: author?.pfp ?? "",
      profileVisibility: author?.profileVisibility ?? "public",
    },
    textContent: row.post_type === "tweet" ? (row.text_content || null) : (row.text_content || null),
    caption,
    media,
    counters: {
      likeCount: row.like_count || 0,
      commentCount: row.comment_count || 0,
      shareCount: row.share_count || 0,
      viewCount: row.view_count || 0,
      saveCount: row.save_count || 0,
    },
    likedByMe,
    contentPolicy: resolveContentPolicy(metadata),
    mentions: Array.isArray(row.mentions) ? row.mentions : [],
    videoMeta: resolveVideoMeta(metadata),
    // The author's own mark, carried out so a Main reader can show it. It is
    // reported separately from `sensitive`, which the read path sets and which
    // also reflects an enforced classification the author did not choose —
    // keeping them apart is what stops an author's edit reading as a moderator
    // decision, or the reverse.
    contentWarning: metadata?.contentWarning === true,
    createdAt: serializeUtcPostTimestamp(row.created_at),
    cursor: buildCursor(row),
  };
}

/**
 * @typedef {Object} InteractionRow
 * @property {number}       id
 * @property {"comment"}    interactionType
 * @property {string}       text
 * @property {string}       createdAt
 * @property {number|null}  parentCommentId
 * @property {Object}       user            - { userId, username, displayName, pfp, profileVisibility }
 */

export function toInteractionRow(row, userInfo) {
  return {
    id: row.id,
    interactionType: "comment",
    text: row.text || "",
    createdAt: row.created_at || null,
    created_at: row.created_at || null,
    editedAt: row.edited_at || null,
    edited_at: row.edited_at || null,
    parentCommentId: row.parent_comment_id || null,
    parent_comment_id: row.parent_comment_id || null,
    user: {
      userId: userInfo?.userId ?? row.user_id,
      username: userInfo?.username ?? "user",
      displayName: userInfo?.displayName ?? userInfo?.username ?? "user",
      pfp: userInfo?.pfp ?? "",
      profileVisibility: userInfo?.profileVisibility ?? "public",
    },
  };
}

/**
 * @typedef {Object} LikeActorRow
 * @property {number}       userId
 * @property {string}       username
 * @property {string}       displayName
 * @property {string}       profilePicture
 * @property {string}       profileVisibility
 * @property {string|null}  likedAt
 */

// (getLikeActorsForPost in sharedModels already returns this shape — reuse it)

// ─── Packet Adapter ─────────────────────────────────────────────

import { buildContentPacket, PACKET_TYPES, RENDER_VARIANTS } from "./contentPacket.js";
import { projectMediaDeep } from "../../mediaArch/mediaProjection.js";

/**
 * Convert a MainContentRow into a content packet for mixed-feed rendering.
 * Used when Main-native content appears alongside verse-origin packets.
 */
export function mainContentRowToPacket(row) {
  return buildContentPacket({
    verseKey: "main",
    verseName: "Main",
    contentId: row.id,
    contentType: `main_${row.postType}`,
    authorUsername: row.author?.username,
    authorPfp: row.author?.pfp,
    authorUserId: row.author?.userId,
    packetType: PACKET_TYPES.POST,
    renderVariant: RENDER_VARIANTS.STANDARD,
    text: row.textContent || row.caption || null,
    media: (row.media || []).map((m) => ({
      url: typeof m === "string" ? m : m?.url,
      type: "image",
    })),
    stats: {
      likes: row.counters?.likeCount || 0,
      comments: row.counters?.commentCount || 0,
      views: row.counters?.viewCount || 0,
    },
    actions: [
      { key: "like", label: "Like", active: row.likedByMe, endpoint: `/rora/main/content/${row.id}/like` },
      { key: "comment", label: "Comment", endpoint: `/rora/main/content/${row.id}/interaction` },
    ],
    createdAt: row.createdAt,
    cursor: row.cursor,
    isSaved: false,
  });
}

// ─── Internal Helpers ───────────────────────────────────────────

function inferMediaKind(url) {
  const lower = String(url || "").toLowerCase();
  if (/\.(mp4|mov|webm|avi|mkv)/.test(lower)) return "video";
  if (/\.(mp3|wav|ogg|aac|m4a)/.test(lower)) return "audio";
  return "image";
}

function normalizeMedia(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((item) => {
      if (typeof item === "string") return { url: item, kind: inferMediaKind(item) };
      const url = item?.url || item?.publicUrl || "";
      return { url, kind: item?.kind || item?.type || inferMediaKind(url) };
    });
  }
  if (typeof raw === "object" && raw.visualMedia) {
    return (Array.isArray(raw.visualMedia) ? raw.visualMedia : []).map((url) => {
      const resolved = typeof url === "string" ? url : url?.url || "";
      return { url: resolved, kind: inferMediaKind(resolved) };
    });
  }
  if (typeof raw === "string") {
    try {
      return normalizeMedia(JSON.parse(raw));
    } catch {
      return [{ url: raw, kind: inferMediaKind(raw) }];
    }
  }
  return [];
}

function extractCaption(media, textContent, postType) {
  if (postType === "tweet") return null;
  if (typeof media === "object" && media !== null && !Array.isArray(media) && media.caption) {
    return media.caption;
  }
  return null;
}
