// Channel Hub Profile Overlay — the frontend safe adapter.
//
// PURE. No React, no DOM, no network. `toProfileView` is a WHITELIST: it builds
// the view model key by key from named inputs and drops everything it does not
// recognise. A server that starts sending a new field — deliberately or by
// accident — cannot leak it into the DOM, because nothing here spreads the
// payload.
//
// Fail-closed is the rule everywhere: an unknown relationship, action id,
// presence value, availability state, paint mode, or severity is not "passed
// through for the renderer to deal with". It is dropped.
//
// The vocabularies below intentionally duplicate the server's. That duplication
// is the point — the client must not trust a value simply because the server
// sent it — and `__tests__/profileContractParity.contract.mjs` proves the two
// lists stay identical.

export const PROFILE_KIND = "channel_hub.member_profile";
export const PROFILE_VERSION = 1;

export const RELATIONSHIP = Object.freeze({
  SELF: "self",
  OWNER: "owner",
  MODERATOR: "moderator",
  MEMBER: "member",
  RESTRICTED: "restricted",
  UNAVAILABLE: "unavailable",
});
const RELATIONSHIPS = Object.freeze(Object.values(RELATIONSHIP));

export const AVAILABILITY = Object.freeze({
  AVAILABLE: "available",
  ABSENT: "absent",
  UNAVAILABLE: "unavailable",
});
const AVAILABILITIES = Object.freeze(Object.values(AVAILABILITY));

const MEMBERSHIP_STATES = Object.freeze(["active", "restricted", "removed"]);
const DISPLAY_ROLES = Object.freeze(["owner", "moderator", "member"]);
const APPEARANCE_SOURCES = Object.freeze(["recipe_default", "verse_resolved", "member_override"]);
const ACTION_SEVERITIES = Object.freeze(["primary", "neutral", "elevated", "destructive"]);
const PAINT_MODES = Object.freeze(["solid", "linear_gradient", "radial_gradient"]);
const PAINT_SHAPES = Object.freeze(["circle", "ellipse"]);

export const ACTION_ID = Object.freeze({
  PROFILE_EDIT: "profile.edit",
  MEMBER_MESSAGE: "member.message",
  MEMBER_MUTE: "member.mute",
  MEMBER_UNMUTE: "member.unmute",
  MEMBER_KICK: "member.kick",
  MEMBER_BAN: "member.ban",
  MEMBER_UNBAN: "member.unban",
  MEMBER_SET_ROLE: "member.set_role",
});
const ACTION_IDS = Object.freeze(Object.values(ACTION_ID));

export const EDITABLE_FIELD = Object.freeze({
  DISPLAY_NAME: "identity.displayName",
  AVATAR: "identity.avatar",
  BANNER: "identity.banner",
  BIO: "content.bio",
  MUSIC: "content.music",
  CANVAS: "appearance.profileBackgroundPaint",
});
const EDITABLE_FIELDS = Object.freeze(Object.values(EDITABLE_FIELD));

export const BOUNDS = Object.freeze({
  displayName: { min: 1, max: 80 },
  bio: { max: 400 },
  musicNote: { max: 160 },
  musicArtists: { count: 5, each: 48 },
  musicGenres: { count: 5, each: 24 },
  paintStops: { min: 2, max: 5 },
  actions: { max: 8 },
});

const HEX6 = /^#[0-9A-Fa-f]{6}$/;

function isObj(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function str(value, max) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

function oneOf(value, allowed) {
  return allowed.includes(value) ? value : null;
}

function unitInterval(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;
}

// ── Media descriptor ───────────────────────────────────────────────────────
// The descriptor is rebuilt field by field. A payload that smuggles a
// `storagePath`, `bucket`, `token`, or any other key simply loses it here.
function toMediaDescriptor(input) {
  if (!isObj(input)) return null;
  const src = str(input.src, 2048);
  const resourceId = str(input.resourceId, 64);
  const renditionKey = str(input.renditionKey, 64);
  // Historical URL projections carry a one-way mediaRef/rendition pair. New
  // Resource Core projections carry resourceId/renditionKey.
  const mediaRef = str(input.mediaRef, 64);
  const rendition = str(input.rendition, 64);
  if (!src || (!(resourceId && renditionKey) && !(mediaRef && rendition))) return null;
  // Only http(s) and same-origin references are ever rendered.
  if (!/^https?:\/\//i.test(src) && !(src.startsWith("/") && !src.startsWith("//"))) return null;

  const x = unitInterval(input.focalPoint?.x);
  const y = unitInterval(input.focalPoint?.y);
  return {
    ...(resourceId && renditionKey ? { resourceId, renditionKey } : { mediaRef, rendition }),
    src,
    ...(x !== null && y !== null ? { focalPoint: { x, y } } : {}),
  };
}

// ── Structured paint ───────────────────────────────────────────────────────
// A second, independent gate. The server already validated through the shared
// authority; the client re-checks the shape so a compromised or mismatched
// response can never put an arbitrary value into a style attribute.
export function toSafePaint(input) {
  if (!isObj(input)) return null;
  const mode = oneOf(input.mode, PAINT_MODES);
  if (!mode) return null;

  if (mode === "solid") {
    return HEX6.test(input.color) ? { mode, color: input.color.toUpperCase() } : null;
  }

  const stops = [];
  if (!Array.isArray(input.stops)) return null;
  if (input.stops.length < BOUNDS.paintStops.min || input.stops.length > BOUNDS.paintStops.max) return null;
  let previous = -1;
  for (const stop of input.stops) {
    if (!isObj(stop)) return null;
    const position = unitInterval(stop.position);
    if (position === null || position <= previous) return null;
    previous = position;
    if (!HEX6.test(stop.color)) return null;
    stops.push({ position, color: stop.color.toUpperCase() });
  }

  if (mode === "linear_gradient") {
    const angle = input.angle;
    // Integer 0–360 only. No modulo, no wrap, no repair — a bad angle drops
    // the whole paint and the surface falls back to its inherited treatment.
    if (!Number.isInteger(angle) || angle < 0 || angle > 360) return null;
    return { mode, angle: angle === 360 ? 0 : angle, stops };
  }

  const shape = oneOf(input.shape, PAINT_SHAPES);
  const x = unitInterval(input.focalPoint?.x);
  const y = unitInterval(input.focalPoint?.y);
  if (!shape || x === null || y === null) return null;
  return { mode, shape, focalPoint: { x, y }, stops };
}

// ── Music ──────────────────────────────────────────────────────────────────
function toSafeMusic(input) {
  if (!isObj(input)) return null;
  const note = str(input.note, BOUNDS.musicNote.max);
  const list = (value, { count, each }) => (Array.isArray(value)
    ? value.map((entry) => str(entry, each)).filter(Boolean).slice(0, count)
    : []);
  const favoriteArtists = list(input.favoriteArtists, BOUNDS.musicArtists);
  const favoriteGenres = list(input.favoriteGenres, BOUNDS.musicGenres);
  if (!note && favoriteArtists.length === 0 && favoriteGenres.length === 0) return null;
  return {
    ...(note ? { note } : {}),
    ...(favoriteArtists.length ? { favoriteArtists } : {}),
    ...(favoriteGenres.length ? { favoriteGenres } : {}),
  };
}

// ── Actions ────────────────────────────────────────────────────────────────
// An unknown id is dropped, so no ghost button can render. The label is
// server-supplied and never invented here; a descriptor without one is dropped
// rather than given a made-up name.
function toSafeActions(input) {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of input) {
    if (!isObj(entry)) continue;
    const id = oneOf(entry.id, ACTION_IDS);
    if (!id || seen.has(id)) continue;
    const label = str(entry.label, 64);
    const severity = oneOf(entry.severity, ACTION_SEVERITIES);
    if (!label || !severity) continue;
    seen.add(id);
    out.push({ id, label, severity, confirm: entry.confirm === true });
    if (out.length >= BOUNDS.actions.max) break;
  }
  return out;
}

function toSafeEditableFields(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const path of EDITABLE_FIELDS) {
    if (input.includes(path)) out.push(path);
  }
  return out;
}

/**
 * Adapt a raw projection response into the view model the renderer consumes.
 *
 * @returns {object|null} null when the envelope is not a recognised profile.
 */
export function toProfileView(payload) {
  if (!isObj(payload)) return null;
  if (payload.kind !== PROFILE_KIND) return null;
  if (payload.version !== PROFILE_VERSION) return null;

  const relationship = oneOf(payload.viewer?.relationship, RELATIONSHIPS);
  if (!relationship) return null;

  const verseId = Number(payload.verseId);
  const subaccountId = Number(payload.subaccountId);
  if (!Number.isSafeInteger(verseId) || verseId <= 0) return null;

  const identityIn = isObj(payload.identity) ? payload.identity : {};
  const contentIn = isObj(payload.content) ? payload.content : {};
  const membershipIn = isObj(payload.membership) ? payload.membership : {};
  const appearanceIn = isObj(payload.appearance) ? payload.appearance : {};
  const freshnessIn = isObj(payload.freshness) ? payload.freshness : {};

  const avatarAvailability = oneOf(identityIn.avatarAvailability, AVAILABILITIES) || AVAILABILITY.ABSENT;
  const bannerAvailability = oneOf(identityIn.bannerAvailability, AVAILABILITIES) || AVAILABILITY.ABSENT;
  const avatarDescriptor = avatarAvailability === AVAILABILITY.AVAILABLE
    ? toMediaDescriptor(identityIn.avatarDescriptor)
    : null;
  const bannerDescriptor = bannerAvailability === AVAILABILITY.AVAILABLE
    ? toMediaDescriptor(identityIn.bannerDescriptor)
    : null;

  const editableFields = toSafeEditableFields(payload.viewer?.editableFields);
  const paint = toSafePaint(appearanceIn.profileBackgroundPaint);
  const revision = Number(freshnessIn.profileRevision);

  return {
    verseId,
    subaccountId: Number.isSafeInteger(subaccountId) && subaccountId > 0 ? subaccountId : null,

    identity: {
      displayName: str(identityIn.displayName, BOUNDS.displayName.max) || "Member",
      publicIdentifier: str(identityIn.publicIdentifier, 120),
      // A descriptor that failed the client gate degrades to `absent`, never to
      // a broken image and never to a raw value.
      avatarAvailability: avatarDescriptor ? avatarAvailability : (
        avatarAvailability === AVAILABILITY.UNAVAILABLE ? AVAILABILITY.UNAVAILABLE : AVAILABILITY.ABSENT
      ),
      avatarDescriptor,
      bannerAvailability: bannerDescriptor ? bannerAvailability : (
        bannerAvailability === AVAILABILITY.UNAVAILABLE ? AVAILABILITY.UNAVAILABLE : AVAILABILITY.ABSENT
      ),
      bannerDescriptor,
    },

    content: {
      bio: str(contentIn.bio, BOUNDS.bio.max),
      bioAvailability: oneOf(contentIn.bioAvailability, AVAILABILITIES),
      music: toSafeMusic(contentIn.music),
      musicAvailability: oneOf(contentIn.musicAvailability, AVAILABILITIES),
    },

    membership: {
      displayRole: oneOf(membershipIn.displayRole, DISPLAY_ROLES),
      joinedAt: str(membershipIn.joinedAt, 40),
      membershipState: oneOf(membershipIn.membershipState, MEMBERSHIP_STATES) || "active",
      // Anything that is not exactly "active" renders no presence affordance.
      presence: membershipIn.presence === "active" ? "active" : null,
    },

    appearance: {
      profileBackgroundPaint: paint,
      appearanceSource: paint
        ? (oneOf(appearanceIn.appearanceSource, APPEARANCE_SOURCES) || "member_override")
        : "recipe_default",
    },

    viewer: {
      relationship,
      editableFields,
      canEdit: relationship === RELATIONSHIP.SELF && editableFields.length > 0,
      availableActions: toSafeActions(payload.viewer?.availableActions),
    },

    freshness: {
      generatedAt: str(freshnessIn.generatedAt, 40),
      profileRevision: Number.isSafeInteger(revision) && revision >= 0 ? revision : 0,
    },
  };
}

/** A profile that is a tombstone: nothing to read, nothing to edit. */
export function isTombstone(view) {
  return !!view
    && (view.membership.membershipState === "removed"
      || view.viewer.relationship === RELATIONSHIP.UNAVAILABLE);
}

/** Turn a safe paint into the one CSS value the canvas layer may receive. */
export function paintToCss(paint) {
  if (!paint) return null;
  if (paint.mode === "solid") return paint.color;
  const stops = paint.stops.map((stop) => `${stop.color} ${(stop.position * 100).toFixed(2)}%`).join(", ");
  if (paint.mode === "linear_gradient") return `linear-gradient(${paint.angle}deg, ${stops})`;
  const { x, y } = paint.focalPoint;
  return `radial-gradient(${paint.shape} at ${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%, ${stops})`;
}

export const __contract = Object.freeze({
  RELATIONSHIPS,
  AVAILABILITIES,
  MEMBERSHIP_STATES,
  DISPLAY_ROLES,
  APPEARANCE_SOURCES,
  ACTION_SEVERITIES,
  ACTION_IDS,
  EDITABLE_FIELDS,
  PAINT_MODES,
  PAINT_SHAPES,
});
