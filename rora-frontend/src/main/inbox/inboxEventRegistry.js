// SELF-VERSE MVP REPAIR — Phase 4: canonical verse-route normalization for
// inbox events. Self-verse inbox events (verse invites, verse re-entry) must
// route by slug + verseId, NEVER by the shared base template key
// `aesthetic_club`. The live inbox consumer (MainShell.navigateInboxTarget) is
// already slug-safe — it routes verse invites through `/verse/:slug/...` and
// never builds `/verse/:templateKey`. This helper exposes the same canonical
// route safety for any consumer that re-enters a verse from an inbox payload.
import {
  normalizeVerseInstanceRef,
  buildVerseInstanceRoute,
} from "../utils/verseInstanceRef.js";

/**
 * MIRROR of backend-logic/roraArch/contracts/inboxEventVocabulary.js.
 *
 * Every key, bucket, `actionable` flag and `actions` pair must match the
 * backend list exactly — `backend-logic/tests/inboxEventVocabulary.contract.mjs`
 * parses this file and fails on any drift. The two cannot be one module: they
 * are separate builds.
 *
 * `actions` matters more than it looks. The inbox row used to render a
 * hardcoded Accept/Reject pair for EVERY actionable event, so declining a
 * Verse invite posted `reject`, which the server does not accept for that
 * type, and the request came back 400. Buttons are now built from this list.
 */
const EVENT_REGISTRY = {
  // ── Social graph ────────────────────────────────────────────────────
  friend_request_received: {
    label: "Friend request",
    icon: "UserRoundPlus",
    bucket: "requests",
    actionable: true,
    actions: ["accept", "reject"],
    actionLabels: { accept: "Accept", reject: "Reject" },
  },
  friend_request_accepted: { label: "Friend request", icon: "UserRoundCheck", bucket: "social" },
  friend_request_rejected: { label: "Friend request", icon: "UserRoundX", bucket: "social" },
  friend_removed:          { label: "Friends", icon: "UserRoundX", bucket: "social" },

  // ── Legacy Rora Main post/tweet surface (retired, still renderable) ──
  post_liked:     { label: "Like", icon: "Heart", bucket: "content", retired: true },
  tweet_liked:    { label: "Like", icon: "Heart", bucket: "content", retired: true },
  post_commented: { label: "Comment", icon: "MessageCircle", bucket: "content", retired: true },
  tweet_replied:  { label: "Reply", icon: "MessageCircle", bucket: "content", retired: true },

  // ── Cross-surface ───────────────────────────────────────────────────
  mention:           { label: "Mention", icon: "AtSign", bucket: "mentions" },
  content_shared:    { label: "Share", icon: "Send", bucket: "social" },
  platform_notice:   { label: "Rora", icon: "Megaphone", bucket: "platform" },
  moderation_notice: { label: "Moderation", icon: "ShieldAlert", bucket: "platform" },

  // ── Self-Verse: a Verse published to a profile ("Verse post") ────────
  verse_post_liked:     { label: "Like", icon: "Heart", bucket: "content" },
  verse_post_commented: { label: "Comment", icon: "MessageCircle", bucket: "content" },
  verse_post_reply:     { label: "Reply", icon: "MessageCircle", bucket: "content" },

  // ── Self-Verse: membership ──────────────────────────────────────────
  verse_invite_received: {
    label: "Verse invite",
    icon: "LibraryBig",
    bucket: "requests",
    actionable: true,
    actions: ["accept", "decline"],
    actionLabels: { accept: "Accept", decline: "Decline" },
  },
  verse_invite_accepted: { label: "Verse invite", icon: "LibraryBig", bucket: "social" },
  verse_member_joined:   { label: "New member", icon: "UsersRound", bucket: "social" },
  verse_join_requested: {
    label: "Join request",
    icon: "DoorOpen",
    bucket: "requests",
    actionable: true,
    actions: ["approve", "decline"],
    actionLabels: { approve: "Accept", decline: "Decline" },
  },
  verse_join_accepted: { label: "Join request", icon: "DoorOpen", bucket: "social" },
  verse_join_declined: { label: "Join request", icon: "DoorClosed", bucket: "social", retired: true },

  // The Verse's own lifecycle. A member used to get no signal at all when a
  // Verse they were in was put away or removed.
  verse_archived: { label: "Verse archived", icon: "Archive", bucket: "social" },
  verse_restored: { label: "Verse restored", icon: "ArchiveRestore", bucket: "social" },
  verse_removed:  { label: "Verse removed", icon: "Trash2", bucket: "platform" },
  verse_ownership_transfer_requested: {
    label: "Verse ownership",
    icon: "ArrowRightLeft",
    bucket: "requests",
    actionable: true,
    actions: ["accept", "reject"],
    actionLabels: { accept: "Accept", reject: "Reject" },
  },

  // ── Rora Main group threads ────────────────────────────────────────
  direct_message_received: { label: "Message", icon: "MessageCircle", bucket: "social" },
  group_ownership_transferred: { label: "Group ownership", icon: "UsersRound", bucket: "social" },
};

const FALLBACK_EVENT_META = {
  label: "Activity",
  icon: "Bell",
  actionable: false,
  actions: [],
};

export const INBOX_FILTER_TABS = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "requests", label: "Requests" },
  { key: "content", label: "Content" },
  { key: "mentions", label: "Mentions" },
  { key: "social", label: "Social" },
];

export const INBOX_EVENT_TYPES = EVENT_REGISTRY;

/**
 * The action buttons an event renders, as `[{ action, label, danger }]`.
 * Empty for a non-actionable event. The LAST action of a pair is the negative
 * one, so it takes the danger styling without a per-type flag.
 */
export function getInboxEventActions(eventType) {
  const meta = getInboxEventMeta(eventType);
  const actions = Array.isArray(meta.actions) ? meta.actions : [];
  return actions.map((action, index) => ({
    action,
    label: meta.actionLabels?.[action] || action.charAt(0).toUpperCase() + action.slice(1),
    danger: actions.length > 1 && index === actions.length - 1,
  }));
}

/** Past-tense confirmation for an optimistic UI update, per action. */
export function getInboxActionResolvedText(eventType, action, actorHandle = "this user") {
  const type = String(eventType || "").trim().toLowerCase();
  const who = actorHandle || "this user";
  if (type === "friend_request_received") {
    return action === "accept"
      ? `You accepted ${who}'s friend request.`
      : `You rejected ${who}'s friend request.`;
  }
  if (type === "verse_invite_received") {
    return action === "accept" ? "You accepted this Verse invite." : "You declined this Verse invite.";
  }
  if (type === "verse_join_requested") {
    return action === "approve"
      ? `You accepted ${who}'s join request.`
      : `You declined ${who}'s join request.`;
  }
  if (type === "verse_ownership_transfer_requested") {
    return action === "accept"
      ? "You accepted this Verse ownership handover."
      : "You rejected this Verse ownership handover.";
  }
  return action === "accept" || action === "approve" ? "Accepted." : "Declined.";
}

export function getInboxEventMeta(eventType) {
  const key = String(eventType || "").trim().toLowerCase();
  return EVENT_REGISTRY[key] || FALLBACK_EVENT_META;
}

export function isUnreadLikeStatus(status) {
  const key = String(status || "").trim().toLowerCase();
  return key === "unread" || key === "actionable";
}

export function isActionableStatus(status) {
  return String(status || "").trim().toLowerCase() === "actionable";
}

export function getInboxActorName(event = {}) {
  return (
    event.actor_display_name ||
    event.actor_username ||
    "Someone"
  );
}

export function getInboxActorInitial(event = {}) {
  const source = getInboxActorName(event);
  return String(source || "U").trim().charAt(0).toUpperCase() || "U";
}

export function getInboxPrimaryMessage(event = {}) {
  const resolved = String(event.resolved_message || "").trim();
  const base = String(event.message || "").trim();
  const status = String(event.status || "").trim().toLowerCase();

  if ((status === "resolved" || status === "read") && resolved) {
    return resolved;
  }
  return base || resolved || "Activity update";
}

export function getInboxSecondaryMessage(event = {}) {
  const resolved = String(event.resolved_message || "").trim();
  const base = String(event.message || "").trim();
  const status = String(event.status || "").trim().toLowerCase();

  if (status === "resolved" && resolved && base && resolved !== base) {
    return base;
  }
  return "";
}

export function normalizeNavTarget(rawTarget) {
  if (!rawTarget) return null;
  if (typeof rawTarget === "object") return rawTarget;
  if (typeof rawTarget === "string") {
    const trimmed = rawTarget.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function normalizeInboxActionPayload(rawPayload) {
  if (!rawPayload) return null;
  if (typeof rawPayload === "object") return rawPayload;
  if (typeof rawPayload === "string") {
    const trimmed = rawPayload.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function normalizeFocusTarget(rawTarget) {
  if (!rawTarget) return null;
  if (typeof rawTarget === "object") return rawTarget;
  if (typeof rawTarget === "string") {
    const trimmed = rawTarget.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function normalizeInboxBucket(value) {
  const key = String(value || "").trim().toLowerCase();
  if (!key) return "social";
  return key;
}

export function getInboxBucketLabel(value) {
  const bucket = normalizeInboxBucket(value);
  switch (bucket) {
    case "requests":
      return "Requests";
    case "content":
      return "Content";
    case "mentions":
      return "Mentions";
    case "social":
      return "Social";
    case "platform":
      return "Platform";
    default:
      return "Social";
  }
}

export function getInboxBodyPreview(event = {}) {
  const preview = String(event?.body_preview || "").trim();
  if (preview) return preview;
  if (String(event?.event_type || "").toLowerCase() === "post_commented") {
    const body = String(event?.message || "").trim();
    const marker = body.lastIndexOf(":");
    if (marker >= 0) {
      return body.slice(marker + 1).replace(/^"/, "").replace(/"$/, "").trim();
    }
  }
  return "";
}

export function hasNavigationTarget(event = {}) {
  if (normalizeNavTarget(event.nav_target)) return true;
  return Boolean(event.target_type || event.target_id || event.parent_id || event.actor_id);
}

/**
 * Build a SAFE verse re-entry route from an inbox event's verse-bearing payload
 * (nav_target / action_payload / focus_target), using the Phase 1 canonical
 * instance normalizer.
 *
 * Returns `{ pathname, state, safe }` when the event carries enough instance
 * identity (slug for a self-verse, or a predefined key) to route safely; returns
 * `null` for non-verse events or when a self-verse would collapse to its base
 * template key (`/verse/aesthetic_club` is never emitted).
 *
 * @param {object} event - an inbox_events row
 * @returns {{ pathname: string, state: object|null, safe: boolean }|null}
 */
export function normalizeInboxVerseRoute(event = {}) {
  const navTarget = normalizeNavTarget(event?.nav_target) || {};
  const actionPayload = normalizeInboxActionPayload(event?.action_payload) || {};
  const focusTarget = normalizeFocusTarget(event?.focus_target) || {};

  const isVerseEvent =
    String(event?.target_type || "").trim().toLowerCase() === "verse" ||
    String(navTarget?.route || "").trim().toLowerCase().startsWith("verse") ||
    String(focusTarget?.entityType || "").trim().toLowerCase() === "verse" ||
    actionPayload?.verseSlug != null ||
    actionPayload?.verseId != null;
  if (!isVerseEvent) return null;

  const ref = normalizeVerseInstanceRef(
    {
      verseId: navTarget?.verseId ?? actionPayload?.verseId ?? focusTarget?.entityId,
      slug: actionPayload?.verseSlug ?? navTarget?.slug ?? navTarget?.verseSlug,
      templateKey: actionPayload?.verseTemplateKey ?? navTarget?.templateKey,
      recipeKey: actionPayload?.recipeKey ?? navTarget?.recipeKey,
      defaultSurface: actionPayload?.defaultSurface ?? navTarget?.defaultSurface,
      isPredefined: actionPayload?.isPredefined ?? navTarget?.isPredefined,
    },
    { source: "inbox_payload" },
  );

  const route = buildVerseInstanceRoute(ref);
  if (!route.safe || !route.pathname) return null;
  return { pathname: route.pathname, state: route.state || null, safe: true };
}
