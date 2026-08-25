/**
 * The one authority for the Rora Main inbox event vocabulary.
 *
 * Every fact about an event type lives here exactly once: which inbox bucket
 * it files under, which notification setting gates it, whether it renders
 * action buttons, and what those buttons post back. The model, the service,
 * the DB CHECK (`2026-08-25_inbox_self_verse_realignment.sql`) and the
 * frontend registry all derive from this list, and
 * `tests/inboxEventVocabulary.contract.mjs` fails if any of them drift.
 *
 * Before this file the same facts were spelled three times — an EVENT_BUCKET_MAP
 * in the model, an EVENT_TO_SETTING map in the service, and a hand-written
 * EVENT_REGISTRY in the frontend — and all three had already fallen out of
 * sync with each other and with the live CHECK constraint.
 */

// Buckets are the inbox's filter tabs. The DB constrains this list too.
export const INBOX_BUCKETS = ["requests", "social", "content", "mentions", "platform"];

// Notification setting keys under `settings.notifications` (mainSettingsSchema).
export const NOTIFICATION_CATEGORIES = [
  "friendRequests",
  "mentions",
  "verseActivity",
  "directMessages",
];

/**
 * `status: "actionable"` events show buttons. `actions` is the exact pair the
 * frontend posts to /inbox/action — a verse invite answers accept/DECLINE, not
 * accept/reject, and the old hardcoded "Reject" button made every invite
 * decline fail with a 400.
 */
export const INBOX_EVENT_TYPES = {
  // ── Social graph ────────────────────────────────────────────────────
  friend_request_received: {
    bucket: "requests",
    setting: "friendRequests",
    actionable: true,
    actions: ["accept", "reject"],
    actionLabels: { accept: "Accept", reject: "Reject" },
    label: "Friend request",
    icon: "UserRoundPlus",
  },
  friend_request_accepted: {
    bucket: "social",
    setting: "friendRequests",
    label: "Friend request",
    icon: "UserRoundCheck",
  },
  friend_request_rejected: {
    bucket: "social",
    setting: "friendRequests",
    label: "Friend request",
    icon: "UserRoundX",
  },
  friend_removed: {
    bucket: "social",
    setting: "friendRequests",
    label: "Friends",
    icon: "UserRoundX",
  },

  // ── Legacy Rora Main post/tweet surface ─────────────────────────────
  // RETIRED: the Main composer is no longer mounted and `scope='shell'`
  // authoring stopped. These stay in the vocabulary so the rows already in
  // people's inboxes keep rendering; nothing emits them any more.
  post_liked:     { bucket: "content", setting: "mentions", label: "Like",    icon: "Heart",         retired: true },
  tweet_liked:    { bucket: "content", setting: "mentions", label: "Like",    icon: "Heart",         retired: true },
  post_commented: { bucket: "content", setting: "mentions", label: "Comment", icon: "MessageCircle", retired: true },
  tweet_replied:  { bucket: "content", setting: "mentions", label: "Reply",   icon: "MessageCircle", retired: true },

  // ── Cross-surface ───────────────────────────────────────────────────
  mention: {
    bucket: "mentions",
    setting: "mentions",
    label: "Mention",
    icon: "AtSign",
  },
  content_shared: {
    bucket: "social",
    setting: "directMessages",
    label: "Share",
    icon: "Send",
  },
  platform_notice: {
    bucket: "platform",
    setting: null, // platform notices are never suppressed by a preference
    label: "Rora",
    icon: "Megaphone",
  },
  moderation_notice: {
    bucket: "platform",
    setting: null,
    label: "Moderation",
    icon: "ShieldAlert",
  },

  // ── Self-Verse: a Verse published to your profile ("Verse post") ─────
  verse_post_liked: {
    bucket: "content",
    setting: "verseActivity",
    label: "Like",
    icon: "Heart",
  },
  verse_post_commented: {
    bucket: "content",
    setting: "verseActivity",
    label: "Comment",
    icon: "MessageCircle",
  },
  verse_post_reply: {
    bucket: "content",
    setting: "verseActivity",
    label: "Reply",
    icon: "MessageCircle",
  },

  // ── Self-Verse: membership ──────────────────────────────────────────
  verse_invite_received: {
    bucket: "requests",
    setting: "friendRequests",
    actionable: true,
    actions: ["accept", "decline"],
    actionLabels: { accept: "Accept", decline: "Decline" },
    label: "Verse invite",
    icon: "LibraryBig",
  },
  verse_invite_accepted: {
    bucket: "social",
    setting: "verseActivity",
    label: "Verse invite",
    icon: "LibraryBig",
  },
  verse_member_joined: {
    bucket: "social",
    setting: "verseActivity",
    label: "New member",
    icon: "UsersRound",
  },
  // There is deliberately no `verse_join_approved`: approving a request mints
  // a single-use invite and delivers it as a `verse_invite_received`
  // INVITATION, so the requester still chooses, lands on the Verse preview,
  // and joins through the one `/verses/join/:token` authority. A separate
  // "approved" notice would be a second card announcing the same thing.
  verse_join_requested: {
    bucket: "requests",
    setting: "verseActivity",
    actionable: true,
    actions: ["approve", "decline"],
    actionLabels: { approve: "Approve", decline: "Decline" },
    label: "Join request",
    icon: "DoorOpen",
  },
  verse_join_declined: {
    bucket: "social",
    setting: "verseActivity",
    label: "Join request",
    icon: "DoorClosed",
  },
};

export const INBOX_EVENT_TYPE_LIST = Object.keys(INBOX_EVENT_TYPES);

/** Types no longer emitted but still renderable from history. */
export const RETIRED_EVENT_TYPES = INBOX_EVENT_TYPE_LIST
  .filter((type) => INBOX_EVENT_TYPES[type].retired === true);

export function isKnownEventType(eventType) {
  return Object.hasOwn(INBOX_EVENT_TYPES, String(eventType || "").trim().toLowerCase());
}

export function getEventDefinition(eventType) {
  return INBOX_EVENT_TYPES[String(eventType || "").trim().toLowerCase()] || null;
}

/**
 * Bucket for an event type. Unknown types fall to "social" rather than
 * throwing, so an event added ahead of a deploy still files somewhere the
 * user can see it.
 */
export function bucketForEvent(eventType) {
  return getEventDefinition(eventType)?.bucket || "social";
}

/**
 * The notification setting key that gates an event, or null when the event is
 * ungated. `undefined` would be ambiguous with "not configured", so an unknown
 * event type returns null (deliver) — losing a notification is worse than
 * delivering one the user could have muted.
 */
export function settingForEvent(eventType) {
  const definition = getEventDefinition(eventType);
  if (!definition) return null;
  return definition.setting ?? null;
}

export function actionsForEvent(eventType) {
  return getEventDefinition(eventType)?.actions || [];
}

export function isActionableEvent(eventType) {
  return getEventDefinition(eventType)?.actionable === true;
}
