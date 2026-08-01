// Channel Hub member profile — the viewer-safe projection.
//
// PURE. Given already-fetched rows, produce the ONE envelope the renderer sees.
// The function is allowlist-shaped: it constructs the output key by key from
// named inputs. There is no spread of a database row anywhere in this file, so
// a new column appearing upstream can never appear on the wire.
//
// NEVER in the output: email · auth/user ids · provider or session identity ·
// tokens · internal ids that are not sanctioned public identifiers · storage
// buckets, object keys or paths · moderation reasons · policy internals · any
// field the viewer may not see · Config Core data.

import {
  APPEARANCE_SOURCES,
  CHANNEL_HUB_PROFILE_KIND,
  CHANNEL_HUB_PROFILE_VERSION,
  DISPLAY_ROLES,
  MEDIA_AVAILABILITY,
  MEMBERSHIP_STATES,
  PROFILE_BOUNDS,
  PROFILE_DOCUMENT_KEYS,
  PROFILE_RELATIONSHIP,
  normalizePresence,
} from "./profileContract.js";
import { normalizeBio, normalizeDisplayName, projectStoredMusic } from "./profileContent.js";
import { PROFILE_MEDIA_RENDITIONS, toProfileMediaDescriptor } from "./profileMedia.js";
import { parseProfileCanvasPaint } from "./profilePaint.js";
import { buildProfileActionDescriptors } from "./profileActions.js";
import { resolveEditableFields, resolveProfileRichness, richnessCapabilities } from "./profilePolicy.js";

function isObj(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readProfileDocument(subaccount) {
  const raw = subaccount?.profiledata;
  if (isObj(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return isObj(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

/** `owner | moderator | member` — a LABEL. It grants nothing. */
function resolveDisplayRole({ verse, subaccount, membership }) {
  if (Number(verse?.owner_user_id) > 0 && Number(verse.owner_user_id) === Number(subaccount?.user_id)) {
    return "owner";
  }
  const role = String(membership?.role || "").trim().toLowerCase();
  if (["mod", "moderator", "admin"].includes(role)) return "moderator";
  if (role === "owner") return "owner";
  if (!membership) return null;
  return "member";
}

function resolveMembershipState(membership) {
  if (!membership) return "removed";
  const status = String(membership.status || "").trim().toLowerCase();
  if (status === "active") return "active";
  if (status === "banned" || status === "removed" || status === "left") return "removed";
  return "restricted";
}

/**
 * The acting viewer's relationship to this target. Server-computed from
 * membership and Verse ownership — never from anything the client sent.
 */
export function resolveViewerRelationship({ verse, viewerUserId, viewerAccess, targetSubaccount, targetMembership }) {
  if (Number(targetSubaccount?.user_id) === Number(viewerUserId)) {
    return PROFILE_RELATIONSHIP.SELF;
  }
  if (!targetMembership) return PROFILE_RELATIONSHIP.UNAVAILABLE;
  if (viewerAccess?.isOwner === true || Number(verse?.owner_user_id) === Number(viewerUserId)) {
    return PROFILE_RELATIONSHIP.OWNER;
  }
  const role = String(viewerAccess?.role || "").trim().toLowerCase();
  if (["mod", "moderator", "admin"].includes(role)) return PROFILE_RELATIONSHIP.MODERATOR;
  if (role === "member" || role === "owner") return PROFILE_RELATIONSHIP.MEMBER;
  return PROFILE_RELATIONSHIP.RESTRICTED;
}

// Per-field moderation snapshot, reduced to a boolean "withheld for this
// viewer". The REASON is never read here and never leaves the server.
function buildWithheld({ subaccount, relationship }) {
  const seen = new Set();
  for (const source of [subaccount?.moderation_state, subaccount?.moderation, subaccount?.profiledata?.moderation]) {
    if (!isObj(source)) continue;
    for (const [field, entry] of Object.entries(source)) {
      const status = String(entry?.status || entry?.decision || "").toLowerCase();
      if (status === "under_review" || status === "blocked" || status === "flagged") seen.add(field);
    }
  }
  // Self always sees own content (RECON-6, so a member can correct it);
  // owner/moderator see it so they can act on it through the member tools.
  const privileged = relationship === PROFILE_RELATIONSHIP.SELF
    || relationship === PROFILE_RELATIONSHIP.OWNER
    || relationship === PROFILE_RELATIONSHIP.MODERATOR;
  return {
    any: seen.size > 0 && !privileged,
    has: (field) => seen.has(field) && !privileged,
  };
}

/**
 * Build the complete viewer-safe envelope.
 *
 * @returns {{kind, version, verseId, subaccountId, identity, content, membership, appearance, viewer, freshness}}
 */
export function buildMemberProfileProjection({
  verse,
  verseId,
  subaccount,
  targetMembership,
  policy,
  viewerUserId,
  viewerAccess,
  presenceState = null,
  generatedAt = new Date().toISOString(),
  resolvedMedia = null,
}) {
  const document = readProfileDocument(subaccount);
  const relationship = resolveViewerRelationship({
    verse,
    viewerUserId,
    viewerAccess,
    targetSubaccount: subaccount,
    targetMembership,
  });
  const membershipState = resolveMembershipState(targetMembership);
  const richness = resolveProfileRichness(policy);
  const caps = richnessCapabilities(richness);
  const withheld = buildWithheld({ subaccount, relationship });
  const isSelf = relationship === PROFILE_RELATIONSHIP.SELF;
  const publicFields = new Set(Array.isArray(policy?.publicFields) ? policy.publicFields : []);
  const visible = (legacyField) => isSelf || publicFields.has(legacyField);

  // ── Tombstone ───────────────────────────────────────────────────────────
  // A removed or unavailable target NEVER loads content. This is a cleared
  // state, not a hidden one — nothing protected is present to be inspected.
  const isTombstone = membershipState === "removed" || relationship === PROFILE_RELATIONSHIP.UNAVAILABLE;
  if (isTombstone) {
    return {
      kind: CHANNEL_HUB_PROFILE_KIND,
      version: CHANNEL_HUB_PROFILE_VERSION,
      verseId: Number(verseId),
      subaccountId: Number(subaccount?.id) || null,
      identity: {
        displayName: "Former member",
        avatarAvailability: MEDIA_AVAILABILITY.ABSENT,
        bannerAvailability: MEDIA_AVAILABILITY.ABSENT,
      },
      content: {},
      membership: { membershipState: "removed" },
      appearance: { appearanceSource: "recipe_default" },
      viewer: {
        relationship: relationship === PROFILE_RELATIONSHIP.SELF
          ? PROFILE_RELATIONSHIP.SELF
          : PROFILE_RELATIONSHIP.UNAVAILABLE,
        editableFields: [],
        availableActions: [],
      },
      freshness: { generatedAt, profileRevision: 0 },
    };
  }

  // ── Restricted viewer ───────────────────────────────────────────────────
  // Policy-filtered: identity only, no content, no actions.
  const isRestricted = relationship === PROFILE_RELATIONSHIP.RESTRICTED;

  // ── identity ────────────────────────────────────────────────────────────
  const rawName = typeof document.displayName === "string" && document.displayName.trim()
    ? document.displayName
    : (typeof document.name === "string" ? document.name : "");
  const nameResult = normalizeDisplayName(rawName);
  const displayName = withheld.has("displayName")
    ? "Withheld"
    : (nameResult.ok ? nameResult.value : "Member");

  const identity = { displayName };

  // Identifier: server-owned, per identifier mode, never editable. Omitted
  // entirely in opaque mode and for anonymous richness — nothing is rendered in
  // its place.
  if (caps.identifier && policy?.metadata?.identifierMode !== "opaque") {
    const identifier = document?.metadata?.identifier;
    if (typeof identifier === "string" && identifier.trim()) {
      identity.publicIdentifier = identifier.trim().slice(0, 120);
    }
  }

  const avatar = caps.avatar && visible("pfp") && !isRestricted
    ? (withheld.has("pfp") ? toProfileMediaDescriptor(null, {
      rendition: PROFILE_MEDIA_RENDITIONS.AVATAR,
      withheld: true,
    }) : (resolvedMedia?.avatar || toProfileMediaDescriptor(document.pfp, {
      rendition: PROFILE_MEDIA_RENDITIONS.AVATAR,
      focalPoint: document?.pfpFocalPoint ?? null,
    })))
    : { availability: MEDIA_AVAILABILITY.ABSENT, descriptor: null };
  identity.avatarAvailability = avatar.availability;
  if (avatar.descriptor) identity.avatarDescriptor = avatar.descriptor;

  const banner = caps.banner && visible("banner") && !isRestricted
    ? (withheld.has("banner") ? toProfileMediaDescriptor(null, {
      rendition: PROFILE_MEDIA_RENDITIONS.BANNER,
      withheld: true,
    }) : (resolvedMedia?.banner || toProfileMediaDescriptor(document.banner, {
      rendition: PROFILE_MEDIA_RENDITIONS.BANNER,
      focalPoint: document?.bannerFocalPoint ?? null,
    })))
    : { availability: MEDIA_AVAILABILITY.ABSENT, descriptor: null };
  identity.bannerAvailability = banner.availability;
  if (banner.descriptor) identity.bannerDescriptor = banner.descriptor;

  // ── content ─────────────────────────────────────────────────────────────
  // Absent is absent: a key that is not present produces no section at all.
  // Withheld is different and says so once, without a reason.
  const content = {};
  if (!isRestricted && caps.bio && visible("bio")) {
    if (withheld.has("bio")) {
      content.bioAvailability = MEDIA_AVAILABILITY.UNAVAILABLE;
    } else {
      const bio = normalizeBio(typeof document.bio === "string" ? document.bio : null);
      if (bio.ok && bio.value) content.bio = bio.value;
    }
  }
  if (!isRestricted && caps.music) {
    if (withheld.has(PROFILE_DOCUMENT_KEYS.MUSIC) || withheld.has("music")) {
      content.musicAvailability = MEDIA_AVAILABILITY.UNAVAILABLE;
    } else {
      const music = projectStoredMusic(document[PROFILE_DOCUMENT_KEYS.MUSIC]);
      if (music) content.music = music;
    }
  }

  // ── membership ──────────────────────────────────────────────────────────
  const membership = { membershipState };
  const displayRole = resolveDisplayRole({ verse, subaccount, membership: targetMembership });
  if (displayRole && DISPLAY_ROLES.includes(displayRole)) membership.displayRole = displayRole;
  if (!isRestricted && targetMembership?.joined_at) {
    const joined = new Date(targetMembership.joined_at);
    if (!Number.isNaN(joined.getTime())) membership.joinedAt = joined.toISOString();
  }
  // Presence is live context, never durable profile content. Anything other
  // than an authoritative "active" renders no affordance at all.
  const presence = normalizePresence(presenceState);
  if (presence) membership.presence = presence;

  // ── appearance ──────────────────────────────────────────────────────────
  // recipe default → resolved Verse treatment → member override. Only the
  // member override lives here; the first two are the renderer's own inherited
  // treatment and need no payload.
  const appearance = { appearanceSource: "recipe_default" };
  if (caps.canvas && !isRestricted) {
    const stored = document[PROFILE_DOCUMENT_KEYS.CANVAS];
    if (stored !== undefined && stored !== null) {
      // A stored value still goes through the authority. A document that was
      // hand-edited into an invalid paint projects as inherited, never as a
      // half-applied paint.
      const parsed = parseProfileCanvasPaint(stored);
      if (parsed.ok) {
        appearance.profileBackgroundPaint = parsed.value;
        appearance.appearanceSource = "member_override";
      }
    }
  }

  // ── viewer ──────────────────────────────────────────────────────────────
  const editableFields = resolveEditableFields({ relationship, policy, richness, membershipState });
  const targetMeta = isObj(targetMembership?.metadata) ? targetMembership.metadata : {};
  const mutedUntil = Date.parse(targetMeta.muted_until || "");
  const availableActions = isRestricted ? [] : buildProfileActionDescriptors({
    relationship,
    editableFields,
    targetIsVerseOwner: Number(verse?.owner_user_id) > 0
      && Number(verse.owner_user_id) === Number(subaccount?.user_id),
    targetMembershipState: membershipState,
    targetIsMuted: Number.isFinite(mutedUntil) && mutedUntil > Date.now(),
    targetIsBanned: String(targetMembership?.status || "").toLowerCase() === "banned",
  });

  const revision = Number(document?.[PROFILE_DOCUMENT_KEYS.CONTROL]?.revision);

  return {
    kind: CHANNEL_HUB_PROFILE_KIND,
    version: CHANNEL_HUB_PROFILE_VERSION,
    verseId: Number(verseId),
    subaccountId: Number(subaccount.id),
    identity,
    content,
    membership,
    appearance,
    viewer: {
      relationship,
      editableFields,
      availableActions,
    },
    freshness: {
      generatedAt,
      profileRevision: Number.isSafeInteger(revision) && revision >= 0 ? revision : 0,
    },
  };
}

/**
 * Last line of defence before the wire. The projection is already built by
 * allowlist, so this asserts the invariant rather than repairing it: an
 * over-capacity envelope is a bug, and it fails closed instead of shipping.
 */
export function assertProjectionWithinBounds(projection) {
  const size = Buffer.byteLength(JSON.stringify(projection), "utf8");
  if (size > PROFILE_BOUNDS.projectionBytes) {
    return { ok: false, reason: "projection_too_large", size };
  }
  if (!MEMBERSHIP_STATES.includes(projection?.membership?.membershipState)) {
    return { ok: false, reason: "invalid_membership_state" };
  }
  if (!APPEARANCE_SOURCES.includes(projection?.appearance?.appearanceSource)) {
    return { ok: false, reason: "invalid_appearance_source" };
  }
  return { ok: true, size };
}
