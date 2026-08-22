// Channel Hub Switchboard — pure presentation view model (Phase 4A-R3A).
//
// ISOLATED + PURE. No React, no live service, no network, no Date.now, no
// Math.random. Every function derives its output only from its arguments. This
// module imports ONLY the locked R1A frontend *contracts* (production-safe);
// it never imports an R1B fixture module, a backend module, or a live client.
//
// Authority law: nothing here decides whether an actor is allowed to do
// something. Control availability is read from a server-supplied control-truth
// descriptor; role/actor/fixture labels are never consulted. Components emit
// typed intents; they never grant.

import { HUB_ACTION_INTENT, HUB_CONTROL_TRUTH } from "../contracts/adapterContracts.js";

// ---------------------------------------------------------------------------
// Control truth — normalized to the frontend vocabulary. Accepts both the
// frontend truth set and the backend truth set (`unavailable` == frontend
// `honestly_unavailable`), because stage/people/material/reference controls in
// the adapter envelopes carry the backend vocabulary. See ADAPTER_SHAPE_MAP.
// ---------------------------------------------------------------------------

export const CONTROL_TRUTH = HUB_CONTROL_TRUTH;

const BACKEND_TO_FRONTEND_TRUTH = Object.freeze({
  real: "real",
  permission_hidden: "permission_hidden",
  unavailable: "honestly_unavailable",
  honestly_unavailable: "honestly_unavailable",
  deferred: "deferred",
  retry: "retry",
  error: "error",
});

// A control is a live, clickable success ONLY when the server marks a real
// effect (real / retry). Everything else is hidden, absent, or visibly inert.
export function controlIsActive(truth) {
  const t = BACKEND_TO_FRONTEND_TRUTH[truth];
  return t === "real" || t === "retry";
}

export function controlIsHidden(truth) {
  return BACKEND_TO_FRONTEND_TRUTH[truth] === "permission_hidden";
}

// Normalize a raw control descriptor (frontend OR backend shape) into one
// presentation-neutral shape. Returns null for a missing descriptor.
export function normalizeControl(control) {
  if (!control || typeof control !== "object") return null;
  const truth = BACKEND_TO_FRONTEND_TRUTH[control.truth] || null;
  if (!truth) return null;
  const active = truth === "real" || truth === "retry";
  return {
    truth,
    id: typeof control.id === "string" ? control.id : null,
    label: typeof control.label === "string" ? control.label : null,
    action: active && control.action ? control.action : null,
    reason: typeof control.reason === "string" ? control.reason : null,
    isActive: active,
    isHidden: truth === "permission_hidden",
    // deferred/reference-only controls never render as a live control
    isReferenceOnly: truth === "deferred",
  };
}

// ---------------------------------------------------------------------------
// Typed intents (match validateHubActionIntent in the R1A contract). These are
// the ONLY payloads a component emits. verseId + exact room/channel where the
// intent is channel-scoped; never a role, permission, or raw model.
// ---------------------------------------------------------------------------

const CHANNEL_SCOPED_INTENTS = new Set([
  HUB_ACTION_INTENT.OPEN_CHANNEL,
  HUB_ACTION_INTENT.DOCK_CHANNEL,
  HUB_ACTION_INTENT.SEND_MESSAGE,
  HUB_ACTION_INTENT.MARK_READ,
  HUB_ACTION_INTENT.OPEN_REFERENCE,
  HUB_ACTION_INTENT.REPORT_TARGET,
]);

export function makeIntent(intent, { verseId, roomId, channelId, subaccountId, resourceId } = {}) {
  const target = { verseId };
  if (CHANNEL_SCOPED_INTENTS.has(intent)) {
    target.roomId = roomId;
    target.channelId = channelId;
  }
  if (intent === HUB_ACTION_INTENT.OPEN_PROFILE && subaccountId != null) target.subaccountId = subaccountId;
  if (intent === HUB_ACTION_INTENT.OPEN_RESOURCE && resourceId != null) target.resourceId = resourceId;
  return { intent, target };
}

export const INTENT = HUB_ACTION_INTENT;

// ---------------------------------------------------------------------------
// Safe display derivation from adapter envelopes. All bounded + defensive: a
// missing optional field renders deliberately, never with fabricated data.
// ---------------------------------------------------------------------------

export function channelIsReadable(channel) {
  return !!channel && channel.access === "readable";
}

export function channelIsLocked(channel) {
  return !!channel && channel.access === "locked";
}

// A "latest" line with no author is the content-free removed/restricted
// tombstone (R2 emits `{ messageId, createdAt }` only). Presentation must show
// an honest restricted marker and never invent content or an author.
export function latestIsTombstone(latest) {
  return !!latest && !latest.author;
}

export function messageIsTombstone(message) {
  return !!message && !message.author;
}

export function presenceActiveCount(presence) {
  const n = presence && typeof presence.activeCount === "number" ? presence.activeCount : 0;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// Compact count for embers/badges: 240 → "240", 1240 → "1.2k", capped display.
export function formatCount(value) {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
  if (n < 1000) return String(n);
  if (n < 10000) return `${(Math.floor(n / 100) / 10).toFixed(1).replace(/\.0$/, "")}k`;
  if (n < 1000000) return `${Math.floor(n / 1000)}k`;
  return "999k+";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function pad2(n) {
  return n < 10 ? `0${n}` : String(n);
}

// Pure time formatter. When `nowMs` is supplied a compact relative label is
// produced ("now", "5m", "3h", "2d"); otherwise a deterministic absolute label
// ("Jan 3 · 14:20 UTC") so screenshots stay stable without a wall clock.
export function formatActivityTime(iso, nowMs = null) {
  if (typeof iso !== "string" || !iso) return "";
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "";
  if (typeof nowMs === "number" && Number.isFinite(nowMs)) {
    const delta = Math.max(0, nowMs - then);
    const mins = Math.floor(delta / 60000);
    if (mins < 1) return "now";
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d`;
    const weeks = Math.floor(days / 7);
    return `${weeks}w`;
  }
  const d = new Date(then);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()} · ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} UTC`;
}

// ---------------------------------------------------------------------------
// Network / freshness state (drives SwitchboardStatus). R3A exposes exact
// presentational variants; it does NOT perform HTTP handling, polling, or
// retry. R3B maps live transport onto these props.
// ---------------------------------------------------------------------------

export const NETWORK_STATE = Object.freeze({
  INITIAL: "initial",
  LOADING: "loading",
  EMPTY: "empty",
  READY: "ready",
  STALE: "stale",
  OFFLINE: "offline",
  RECOVERABLE_ERROR: "recoverable_error",
  TYPED_DENIAL: "typed_denial",
});

// Honest presentational descriptors for the R2 typed error truth (§12.1). A
// 503 must NEVER suggest a per-card fallback — the wall is one aggregate read.
export const HTTP_ERROR_PRESENTATION = Object.freeze({
  400: { tone: "reset", title: "This view couldn't be read", body: "The link or filter looks invalid. Reset to the floor to continue." },
  401: { tone: "auth", title: "Sign-in needed", body: "Your session needs to be re-established to load this Verse." },
  403: { tone: "denied", title: "Not available to you", body: "You don't have access to this channel in this Verse." },
  404: { tone: "denied", title: "Not found", body: "This target isn't available anymore." },
  409: { tone: "recipe", title: "Different presentation", body: "This Verse is running another Channel Hub presentation." },
  429: { tone: "retry", title: "Slow down a moment", body: "The wall is refreshing too often. It will retry shortly." },
  503: { tone: "unavailable", title: "The wall is temporarily unavailable", body: "The community summary couldn't be assembled right now. Retry in a moment." },
});

export function httpErrorPresentation(status) {
  return HTTP_ERROR_PRESENTATION[status] || HTTP_ERROR_PRESENTATION[503];
}

// ---------------------------------------------------------------------------
// Non-color status pairing (a11y contract). Every status carries a text/shape
// token, never color alone.
// ---------------------------------------------------------------------------

export function unreadAccessibleSuffix(unreadCount) {
  const n = formatCount(unreadCount);
  return unreadCount > 0 ? `, ${n} unread` : "";
}

export function presenceAccessibleSuffix(presence) {
  const n = presenceActiveCount(presence);
  return n > 0 ? `, ${n} here now` : "";
}

export function postingStateLabel(postingState) {
  if (postingState === "read_only") return "Read-only";
  if (postingState === "disabled") return "Posting disabled";
  return null;
}

// PHASE 7.2 §5.3 — THE RESTRICTION, FROM THE MEMBER'S SIDE.
//
// 7.1 fixed the composer so a restricted member sees `read_only` BEFORE they
// type. It deliberately stopped there, because the wire contract could not
// carry a reason. It can now, and this is what the member reads.
//
// "You can't post here" and "You're muted until 4pm" are different messages.
// The first sounds permanent and unactionable; a member who reads it concludes
// they have been quietly removed, or that the product is broken. The second
// expires, and says so.
//
// Prose lives HERE, chosen by token, and is never assembled from server text —
// 5d's rule, and the reason the server sends a token rather than a sentence.
const POSTING_RESTRICTION_LABEL = {
  channel_policy: "Read-only for your role",
  muted: "You're muted",
  role_cannot_post: "Your role can't post here",
};

/**
 * A short label naming WHICH restriction applies, with the expiry when there is
 * one.
 *
 * Falls back to the plain posting-state label for a `read_only` channel with no
 * restriction token — an older payload, or a client reading a server that has
 * not deployed this yet. It degrades to exactly what it said before rather than
 * to nothing.
 */
export function postingRestrictionLabel(channel) {
  if (channel?.postingState === "enabled") return null;
  const base = POSTING_RESTRICTION_LABEL[channel?.postingRestriction];
  if (!base) return postingStateLabel(channel?.postingState);
  const until = channel?.postingRestrictedUntil;
  if (!until) return base;
  const at = new Date(until);
  // An unparseable expiry degrades to the bare restriction. A mute whose expiry
  // cannot be read is still a mute; inventing "Invalid Date" in the one message
  // a restricted member reads would be worse than saying less.
  if (!Number.isFinite(at.getTime())) return base;
  return `${base} until ${at.toLocaleString(undefined, {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  })}`;
}

// Bounded, safe short label for a channel kind (display only, not authority).
export function channelKindLabel(kind) {
  switch (kind) {
    case "announcement": return "Announce";
    case "media": return "Media";
    case "contribution": return "Contribute";
    case "notes": return "Notes";
    case "talk": return "Talk";
    default: return typeof kind === "string" && kind ? kind : "Channel";
  }
}

// The accessible name of a channel node, identical in every layout. A node's
// visible density changes between a card, a row and a chip; what it ANNOUNCES
// must not, so every navigator composes its name here.
export function channelNodeAccessibleName(channel) {
  // PHASE 7.2 §5.3 — the ANNOUNCED name carries the reason as well as the
  // state. A screen-reader user hearing only "Read-only" is the exact member
  // this repair is for.
  const postingLabel = postingRestrictionLabel(channel);
  return [
    channel?.name,
    channelKindLabel(channel?.kind),
    unreadAccessibleSuffix(channel?.unreadCount || 0),
    presenceAccessibleSuffix(channel?.presence),
    postingLabel ? `, ${postingLabel}` : "",
  ].join("");
}

// Membership vs presence are ALWAYS distinct (VR-05). This returns the display
// label for a per-member presence state, non-color paired.
export function memberPresenceLabel(presenceState) {
  switch (presenceState) {
    case "active": return "Here now";
    case "recent": return "Recently active";
    case "offline": return "Away";
    default: return "Unknown";
  }
}
