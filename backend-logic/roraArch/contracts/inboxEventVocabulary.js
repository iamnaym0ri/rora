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
  "verseInvites",
  "mentions",
  "versePostEngagement",
  "verseMembership",
  "verseJoinRequests",
  "directMessages",
  "contentShared",
];

/**
 * How the four pre-2026-08-26 categories map onto the eight above.
 *
 * The old set was written for a post/tweet surface and had drifted into
 * mislabelling: "Friend Requests" also silenced Verse INVITES, "Direct
 * Messages" also silenced shares, and a single "Verse Activity" switch covered
 * eight events — so a Verse owner could not separate "someone liked my post"
 * from "someone is asking to join". A user who had turned an old category off
 * meant it, so the migration carries that choice onto every category the old
 * one used to cover. Consumed by `migrateSettings` (v2 → v3).
 */
export const LEGACY_NOTIFICATION_CATEGORY_MAP = Object.freeze({
  friendRequests: ["friendRequests", "verseInvites"],
  mentions: ["mentions"],
  verseActivity: ["versePostEngagement", "verseMembership", "verseJoinRequests"],
  directMessages: ["directMessages", "contentShared"],
});

/**
 * The per-Verse counterpart of a category, for the "Mute this Verse" surface
 * declared in `verseSettingsDeclaration.js`. A category with no counterpart is
 * account-level only — a Verse invite has no per-Verse preference to read,
 * because the recipient is not a member yet.
 */
export const VERSE_SCOPED_CATEGORY_KEYS = Object.freeze({
  versePostEngagement: "postEngagement",
  verseMembership: "membership",
  verseJoinRequests: "joinRequests",
  directMessages: "directMessages",
});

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
    setting: "contentShared",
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
    setting: "versePostEngagement",
    label: "Like",
    icon: "Heart",
  },
  verse_post_commented: {
    bucket: "content",
    setting: "versePostEngagement",
    label: "Comment",
    icon: "MessageCircle",
  },
  verse_post_reply: {
    bucket: "content",
    setting: "versePostEngagement",
    label: "Reply",
    icon: "MessageCircle",
  },

  // ── Self-Verse: membership ──────────────────────────────────────────
  verse_invite_received: {
    bucket: "requests",
    setting: "verseInvites",
    actionable: true,
    actions: ["accept", "decline"],
    actionLabels: { accept: "Accept", decline: "Decline" },
    label: "Verse invite",
    icon: "LibraryBig",
  },
  verse_invite_accepted: {
    bucket: "social",
    setting: "verseInvites",
    label: "Verse invite",
    icon: "LibraryBig",
  },
  verse_member_joined: {
    bucket: "social",
    setting: "verseMembership",
    label: "New member",
    icon: "UsersRound",
  },
  // MAIN-B5 C5-3.04 (owner answers B1, B2): Accept makes the requester a
  // member at once and tells them with `verse_join_accepted`; Decline is
  // silent. There is still no `verse_join_approved`, and approval no longer
  // mints an invitation.
  verse_join_requested: {
    bucket: "requests",
    setting: "verseJoinRequests",
    actionable: true,
    actions: ["approve", "decline"],
    actionLabels: { approve: "Accept", decline: "Decline" },
    label: "Join request",
    icon: "DoorOpen",
  },
  verse_join_accepted: {
    bucket: "social",
    setting: "verseMembership",
    label: "Join request",
    icon: "DoorOpen",
  },
  // Retired by owner answer B2 (a decline is silent). Rows written before
  // round 3 stay renderable.
  verse_join_declined: {
    bucket: "social",
    setting: "verseJoinRequests",
    label: "Join request",
    icon: "DoorClosed",
    retired: true,
  },

  // ── Self-Verse: the Verse's own lifecycle ───────────────────────────
  // A member had no way to learn that a Verse they were in had been put away
  // or removed — the lifecycle service emitted nothing at all, so a Verse
  // could vanish from under people with no notice.
  verse_archived: {
    bucket: "social",
    setting: "verseMembership",
    label: "Verse archived",
    icon: "Archive",
  },
  verse_restored: {
    bucket: "social",
    setting: "verseMembership",
    label: "Verse restored",
    icon: "ArchiveRestore",
  },
  // Deliberately UNGATED. Archive and restore are routine and mutable; removal
  // is not something a person can usefully opt out of being told about, because
  // afterwards there is no Verse left to go and look at.
  verse_removed: {
    bucket: "platform",
    setting: null,
    label: "Verse removed",
    icon: "Trash2",
  },
  verse_ownership_transfer_requested: {
    bucket: "requests",
    setting: null,
    actionable: true,
    actions: ["accept", "reject"],
    actionLabels: { accept: "Accept", reject: "Reject" },
    label: "Verse ownership",
    icon: "ArrowRightLeft",
  },

  // ── Rora Main group threads ─────────────────────────────────────────
  // Also UNGATED, for the same reason as verse_removed: ownership of a group
  // can land on you while you are not looking — the previous owner walked and
  // succession fell to you — and you now hold responsibilities (invites,
  // roles, the group's own survival) you never asked for. There is no useful
  // preference for "don't tell me I am now in charge of something".
  direct_message_received: {
    bucket: "social", setting: "directMessages", label: "Message", icon: "MessageCircle",
  },

  group_ownership_transferred: {
    bucket: "social",
    setting: null,
    label: "Group ownership",
    icon: "UsersRound",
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
