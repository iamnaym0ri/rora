// Channel Hub member profile — the semantic contract.
//
// PURE. No database, no network, no React, no Supabase. Every vocabulary the
// projection and the patch may speak lives here exactly once so the server
// serializer, the patch schema, the action descriptors, and the frontend safe
// adapter can never drift apart.
//
// Naming note (blueprint §0 "naming honesty"): the blueprint names semantics.
// Where the repository already owns a name, the repository wins and the
// divergence is recorded:
//
//   blueprint          repository truth
//   ────────────────   ───────────────────────────────────────────────────
//   paint `type`       `mode`      (shared/designStudio/logic/valueSchema.mjs)
//   presence `unknown` `offline`   (verse_chat_presence has no "unknown" row;
//                                   offline/absent both render no affordance)
//   profile media      Resource Core `resourceId` + sanctioned `renditionKey`

export const CHANNEL_HUB_PROFILE_KIND = "channel_hub.member_profile";
export const CHANNEL_HUB_PROFILE_VERSION = 1;

// ── Viewer relationship ────────────────────────────────────────────────────
// Server-issued. A visible role chip grants nothing; only this value plus the
// two descriptor lists carry authority.
export const PROFILE_RELATIONSHIP = Object.freeze({
  SELF: "self",
  OWNER: "owner",
  MODERATOR: "moderator",
  MEMBER: "member",
  RESTRICTED: "restricted",
  UNAVAILABLE: "unavailable",
});
export const PROFILE_RELATIONSHIPS = Object.freeze(Object.values(PROFILE_RELATIONSHIP));

// ── Media availability ─────────────────────────────────────────────────────
// `absent` is a valid, complete state — not an error, and never a placeholder.
// `unavailable` means "withheld or unresolvable", stated once, without a reason.
export const MEDIA_AVAILABILITY = Object.freeze({
  AVAILABLE: "available",
  ABSENT: "absent",
  UNAVAILABLE: "unavailable",
});
export const MEDIA_AVAILABILITIES = Object.freeze(Object.values(MEDIA_AVAILABILITY));

// ── Membership + presence ──────────────────────────────────────────────────
export const MEMBERSHIP_STATES = Object.freeze(["active", "restricted", "removed"]);
export const DISPLAY_ROLES = Object.freeze(["owner", "moderator", "member"]);

// RECON-11: the authoritative vocabulary in this repository is exactly
// `active | offline`. `offline`, a missing row, and ANY unrecognised value all
// collapse to "render no presence affordance". No idle/away/busy/custom state
// is introduced anywhere in this surface.
export const PRESENCE_STATES = Object.freeze(["active", "offline"]);

// ── Appearance ─────────────────────────────────────────────────────────────
export const APPEARANCE_SOURCES = Object.freeze([
  "recipe_default",
  "verse_resolved",
  "member_override",
]);

// ── Action descriptors ─────────────────────────────────────────────────────
export const ACTION_SEVERITIES = Object.freeze([
  "primary",
  "neutral",
  "elevated",
  "destructive",
]);

// Closed set. An id outside this set is dropped by both the server builder and
// the frontend safe adapter, so no ghost button can ever render.
export const PROFILE_ACTION_IDS = Object.freeze([
  "profile.edit",
  "member.message",
  "member.mute",
  "member.unmute",
  "member.kick",
  "member.ban",
  "member.unban",
  "member.set_role",
]);

export const MAX_ACTION_DESCRIPTORS = 8;

// ── Editable field paths ───────────────────────────────────────────────────
// The complete whitelist. `viewer.editableFields[]` is always a SUBSET of this
// list; anything outside it is rejected by the patch schema with a structured
// reason. Presentation only ever asks "is this path in the list?" — it never
// asks what a permission is, because capability never reaches it in any other
// form.
export const EDITABLE_FIELD_PATHS = Object.freeze([
  "identity.displayName",
  "identity.avatar",
  "identity.banner",
  "content.bio",
  "content.music",
  "appearance.profileBackgroundPaint",
]);

// ── Bounds (blueprint §7.2 / §9) ───────────────────────────────────────────
export const PROFILE_BOUNDS = Object.freeze({
  displayName: { min: 1, max: 80 },
  bio: { max: 400 },
  musicNote: { max: 160 },
  musicArtists: { count: 5, each: 48 },
  musicGenres: { count: 5, each: 24 },
  paintStops: { min: 2, max: 5 },
  actions: { max: MAX_ACTION_DESCRIPTORS },
  // Whole-projection guard so a pathological document can never be forwarded.
  projectionBytes: 16 * 1024,
});

// ── Contrast gate ──────────────────────────────────────────────────────────
// The analytic `paintContrastLowerBound` is the SOLE deciding authority. These
// are the semantic foregrounds it must clear across the whole interpolated
// field, composited with the profile scrim. Values are the live Switchboard
// text tiers and focus ring (switchboard.tokens.css) — the canvas is the
// member's, the chrome is always the recipe's.
export const PAINT_CONTRAST_FOREGROUNDS = Object.freeze([
  { key: "body", color: "#EAEDF3", minRatio: 4.5 },
  { key: "dim", color: "#A3ABBA", minRatio: 4.5 },
  { key: "focus", color: "#F07A4B", minRatio: 3 },
]);

// The member canvas sits under a fixed legibility scrim. Contrast is judged on
// the COMPOSITED result, never on the raw paint, so a light member paint cannot
// be waved through by the scrim being ignored.
export const PROFILE_CANVAS_SCRIM = Object.freeze({ color: "#0C0C0D", alpha: 0.72 });

// The paint value schema this surface binds to. Shape matches
// `parseValueSchema({kind:"paint", ...})` in the shared authority exactly; it is
// passed straight into `parsePaintValue` so there is no second parser and no
// second colour grammar.
export const PROFILE_PAINT_VALUE_SCHEMA = Object.freeze({
  kind: "paint",
  modes: Object.freeze(["linear_gradient", "radial_gradient", "solid"]),
  formats: Object.freeze(["hex6"]),
});

// Recipe-owned keys inside the existing `profiledata` JSONB document. Nothing
// here lives in Config Core, and nothing here needs DDL.
export const PROFILE_DOCUMENT_KEYS = Object.freeze({
  MUSIC: "chMusic",
  CANVAS: "chCanvas",
  CONTROL: "chProfile", // { revision, writeReceipts[] (bounded by DB authority) }
});

// ── Payload field ledger ───────────────────────────────────────────────────
// The complete viewer-safe wire surface of `buildMemberProfileProjection`, by
// shipped path. This is the ONE place the field surface is enumerated, and the
// DS-R5 Shape Contract's `profileSurface` field lists are proven equal to the
// `declaredRequired` / `declaredOptional` sets below.
//
// The split matters:
//   · `envelope`  — transport identity. Not presentation, never contract data.
//   · `declaredRequired` — emitted on EVERY branch, including the tombstone and
//     the restricted viewer, so a bound renderer may rely on it.
//   · `declaredOptional` — genuinely omittable. Absence is a complete state.
//   · `serverDerived` — relationship, editable-field descriptors and action
//     descriptors. These carry AUTHORITY and stay server-computed: they are
//     refused by the safe profile vocabulary and can never enter a Shape
//     Contract.
export const PROFILE_PAYLOAD_FIELDS = Object.freeze({
  envelope: Object.freeze(["kind", "version", "verseId", "subaccountId"]),
  declaredRequired: Object.freeze([
    "appearance.appearanceSource",
    "freshness.generatedAt",
    "freshness.profileRevision",
    "identity.avatarAvailability",
    "identity.bannerAvailability",
    "identity.displayName",
    "membership.membershipState",
  ]),
  declaredOptional: Object.freeze([
    "appearance.profileBackgroundPaint",
    "content.bio",
    "content.bioAvailability",
    "content.music",
    "content.musicAvailability",
    "identity.avatarDescriptor",
    "identity.bannerDescriptor",
    "identity.publicIdentifier",
    "membership.displayRole",
    "membership.joinedAt",
    "membership.presence",
  ]),
  serverDerived: Object.freeze([
    "viewer.availableActions",
    "viewer.editableFields",
    "viewer.relationship",
  ]),
});

export function isKnownRelationship(value) {
  return PROFILE_RELATIONSHIPS.includes(value);
}

export function isKnownActionId(value) {
  return PROFILE_ACTION_IDS.includes(value);
}

export function isKnownEditableField(value) {
  return EDITABLE_FIELD_PATHS.includes(value);
}

// Any presence value that is not exactly "active" renders nothing. Unknown
// values fail closed rather than being passed through to the DOM.
export function normalizePresence(value) {
  return value === "active" ? "active" : null;
}
