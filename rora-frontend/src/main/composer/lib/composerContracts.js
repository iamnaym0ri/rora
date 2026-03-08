export const COMPOSER_STEPS = [
  { key: "choose", label: "Choose" },
  { key: "pick", label: "Pick" },
  { key: "edit", label: "Edit" },
  { key: "details", label: "Details" },
  { key: "settings", label: "Settings" },
  { key: "review", label: "Review" },
];

export const CONTENT_TYPES = {
  TWEET: "tweet",
  POST: "post",
  VIDEO: "video",
};

export const LIMITS = {
  tweetMaxChars: 280,
  tweetMaxImages: 4,
  postMaxImages: 10,
  postMinImages: 1,
  maxHashtags: 16,
};

export const BACKEND_FEATURE_SUPPORT = {
  visibility: true,
  replyPermissions: true,
  allowLikesComments: true,
  trimSupport: true,
  coverMetadata: true,
};

const MENTION_REGEX = /@([a-zA-Z0-9_]{1,30})\b/g;

export function normalizeComposerType(value) {
  const next = String(value || "").trim().toLowerCase();
  if (next === CONTENT_TYPES.TWEET) return CONTENT_TYPES.TWEET;
  if (next === CONTENT_TYPES.VIDEO) return CONTENT_TYPES.VIDEO;
  return CONTENT_TYPES.POST;
}

export function postTypeForBackend(contentType) {
  return normalizeComposerType(contentType) === CONTENT_TYPES.TWEET ? "tweet" : "post";
}

export function toHashtagArray(input) {
  if (Array.isArray(input)) {
    return Array.from(new Set(input
      .map((tag) => normalizeHashtag(tag))
      .filter(Boolean)));
  }

  return String(input || "")
    .split(/\s+/)
    .map((token) => normalizeHashtag(token))
    .filter(Boolean);
}

export function normalizeHashtag(value) {
  const raw = String(value || "").trim().replace(/^#+/, "");
  if (!raw) return "";
  const sanitized = raw.replace(/[^a-zA-Z0-9_]/g, "");
  if (!sanitized) return "";
  return `#${sanitized.toLowerCase()}`;
}

export function toHashtagString(tags = []) {
  return toHashtagArray(tags).join(" ");
}

export function isTweetType(type) {
  return normalizeComposerType(type) === CONTENT_TYPES.TWEET;
}

export function isVideoType(type) {
  return normalizeComposerType(type) === CONTENT_TYPES.VIDEO;
}

export function extractMentionUsernames(text = "") {
  const source = String(text || "");
  if (!source) return [];
  const out = [];
  const seen = new Set();
  for (const match of source.matchAll(MENTION_REGEX)) {
    const user = String(match[1] || "").toLowerCase();
    if (!user || seen.has(user)) continue;
    seen.add(user);
    out.push(user);
  }
  return out;
}
