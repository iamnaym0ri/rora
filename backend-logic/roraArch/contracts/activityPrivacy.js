export const ACTIVITY_AUDIENCE = Object.freeze({
  PUBLIC: "public",
  FRIENDS: "friends",
  SPECIFIC: "specific",
  SELF: "self",
  HIDDEN: "hidden",
});

export const ACTIVITY_PRIVACY_DEFAULTS = Object.freeze({
  verse: Object.freeze({ visibility: ACTIVITY_AUDIENCE.FRIENDS, allowedUserIds: Object.freeze([]) }),
  friends: Object.freeze({ visibility: ACTIVITY_AUDIENCE.SELF, allowedUserIds: Object.freeze([]) }),
});

const MAX_ALLOWED_USERS = 50;

export function normalizeActivityAudience(value, fallback = ACTIVITY_AUDIENCE.SELF) {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "everyone") return ACTIVITY_AUDIENCE.PUBLIC;
  if (normalized === "only_me" || normalized === "private") return ACTIVITY_AUDIENCE.SELF;
  if (Object.values(ACTIVITY_AUDIENCE).includes(normalized)) return normalized;
  return fallback;
}

export function normalizeActivityAllowedUserIds(value) {
  const output = [];
  const seen = new Set();
  for (const entry of Array.isArray(value) ? value : []) {
    const userId = Number(entry);
    if (!Number.isInteger(userId) || userId <= 0 || seen.has(userId)) continue;
    seen.add(userId);
    output.push(userId);
    if (output.length >= MAX_ALLOWED_USERS) break;
  }
  return output;
}

function hasOwn(object, key) {
  return !!object && Object.prototype.hasOwnProperty.call(object, key);
}

function resolveRule({
  mainPrivacy,
  legacyPrivacy,
  settingsVisibilityKey,
  settingsAllowlistKey,
  legacyVisibilityKey,
  legacyAllowlistKey,
  fallback,
}) {
  const visibilitySource = hasOwn(mainPrivacy, settingsVisibilityKey)
    ? mainPrivacy[settingsVisibilityKey]
    : legacyPrivacy?.[legacyVisibilityKey];
  const allowlistSource = hasOwn(mainPrivacy, settingsAllowlistKey)
    ? mainPrivacy[settingsAllowlistKey]
    : legacyPrivacy?.[legacyAllowlistKey];

  return {
    visibility: normalizeActivityAudience(visibilitySource, fallback.visibility),
    allowedUserIds: normalizeActivityAllowedUserIds(allowlistSource),
  };
}

export function resolveProfileActivityPrivacy({ mainSettings = {}, legacyPrivacy = {} } = {}) {
  const mainPrivacy = mainSettings?.privacy && typeof mainSettings.privacy === "object"
    ? mainSettings.privacy
    : {};

  return {
    verse: resolveRule({
      mainPrivacy,
      legacyPrivacy,
      settingsVisibilityKey: "verseActivityVisibility",
      settingsAllowlistKey: "verseActivityAllowedUserIds",
      legacyVisibilityKey: "verse_activity_visibility",
      legacyAllowlistKey: "verse_activity_allowed_user_ids",
      fallback: ACTIVITY_PRIVACY_DEFAULTS.verse,
    }),
    friends: resolveRule({
      mainPrivacy,
      legacyPrivacy,
      settingsVisibilityKey: "friendsActivityVisibility",
      settingsAllowlistKey: "friendsActivityAllowedUserIds",
      legacyVisibilityKey: "friends_activity_visibility",
      legacyAllowlistKey: "friends_activity_allowed_user_ids",
      fallback: ACTIVITY_PRIVACY_DEFAULTS.friends,
    }),
  };
}

export function canViewActivityRule({
  ownerUserId,
  viewerUserId = null,
  viewerRelation = "outsider",
  rule,
} = {}) {
  const ownerId = Number(ownerUserId);
  const viewerId = Number(viewerUserId);
  const isSelf = Number.isInteger(ownerId) && ownerId > 0 && ownerId === viewerId;
  if (isSelf) return true;

  const visibility = normalizeActivityAudience(rule?.visibility, ACTIVITY_AUDIENCE.SELF);
  if (visibility === ACTIVITY_AUDIENCE.PUBLIC) return true;
  if (visibility === ACTIVITY_AUDIENCE.FRIENDS) return viewerRelation === "friend";
  if (visibility === ACTIVITY_AUDIENCE.SPECIFIC) {
    return Number.isInteger(viewerId)
      && viewerId > 0
      && normalizeActivityAllowedUserIds(rule?.allowedUserIds).includes(viewerId);
  }
  return false;
}

export function toProfilePrivacyFields(activityPrivacy = ACTIVITY_PRIVACY_DEFAULTS) {
  return {
    verse_activity_visibility: activityPrivacy?.verse?.visibility || ACTIVITY_PRIVACY_DEFAULTS.verse.visibility,
    verse_activity_allowed_user_ids: normalizeActivityAllowedUserIds(activityPrivacy?.verse?.allowedUserIds),
    friends_activity_visibility: activityPrivacy?.friends?.visibility || ACTIVITY_PRIVACY_DEFAULTS.friends.visibility,
    friends_activity_allowed_user_ids: normalizeActivityAllowedUserIds(activityPrivacy?.friends?.allowedUserIds),
  };
}

