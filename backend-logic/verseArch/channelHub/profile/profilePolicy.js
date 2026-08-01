// Channel Hub member profile — recipe policy resolution.
//
// PURE. Collapses the five legacy account-card STYLES into one semantic
// richness (blueprint §20 "Account-style collapse") and derives the server-owned
// `viewer.editableFields[]` whitelist. The renderer never branches on a style
// name; it only ever asks whether a field path is in the list it was handed.

import { EDITABLE_FIELD_PATHS, PROFILE_RELATIONSHIP } from "./profileContract.js";

export const PROFILE_RICHNESS = Object.freeze({
  FULL: "full",
  COMPACT: "compact",
  ANONYMOUS: "anonymous",
});

// The compiler-emitted `manifest.runtime.channelHubAccount.style` vocabulary.
const STYLE_TO_RICHNESS = Object.freeze({
  creator_card: PROFILE_RICHNESS.FULL,
  private_club_card: PROFILE_RICHNESS.FULL,
  discord_compact: PROFILE_RICHNESS.COMPACT,
  workspace_compact: PROFILE_RICHNESS.COMPACT,
  anonymous_compact: PROFILE_RICHNESS.ANONYMOUS,
});

export function resolveProfileRichness(policy) {
  const style = policy && typeof policy.style === "string" ? policy.style : null;
  return STYLE_TO_RICHNESS[style] || PROFILE_RICHNESS.COMPACT;
}

// What each richness may CARRY. Independent of who is looking — visibility is
// applied separately by the projection.
export function richnessCapabilities(richness) {
  switch (richness) {
    case PROFILE_RICHNESS.FULL:
      return { banner: true, avatar: true, bio: true, music: true, canvas: true, identifier: true };
    case PROFILE_RICHNESS.ANONYMOUS:
      return { banner: false, avatar: false, bio: false, music: false, canvas: false, identifier: false };
    case PROFILE_RICHNESS.COMPACT:
    default:
      return { banner: false, avatar: true, bio: true, music: false, canvas: false, identifier: true };
  }
}

// Legacy policy field name → this surface's dotted field path.
const POLICY_FIELD_TO_PATH = Object.freeze({
  displayName: "identity.displayName",
  pfp: "identity.avatar",
  banner: "identity.banner",
  bio: "content.bio",
});

/**
 * Derive the server-issued editable field whitelist.
 *
 * Rules that are NOT negotiable here:
 *   * only `self` ever gets a non-empty list — an owner or moderator viewing
 *     another member always gets `[]`;
 *   * a removed/restricted target gets `[]` even for self;
 *   * the identifier is never present (RECON-5: `metadata.identifier` is in the
 *     patch schema's forbidden set, so account policy never sanctions it);
 *   * `content.music` and `appearance.profileBackgroundPaint` are recipe-owned
 *     capabilities gated on richness, not on the legacy policy list (they did
 *     not exist when that list was authored).
 */
export function resolveEditableFields({ relationship, policy, richness, membershipState }) {
  if (relationship !== PROFILE_RELATIONSHIP.SELF) return [];
  if (membershipState !== "active") return [];

  const caps = richnessCapabilities(richness);
  const policyEditable = new Set(Array.isArray(policy?.editableFields) ? policy.editableFields : []);
  const policyOptional = new Set(Array.isArray(policy?.optionalFields) ? policy.optionalFields : []);
  const out = new Set();

  for (const [legacy, path] of Object.entries(POLICY_FIELD_TO_PATH)) {
    if (!policyEditable.has(legacy)) continue;
    // `banner` and `bio` are optional fields: the legacy contract requires them
    // to be BOTH declared optional and declared editable before a write lands
    // (normalizeChannelHubAccountProfile enforces the same pair).
    if ((legacy === "banner" || legacy === "bio") && !policyOptional.has(legacy)) continue;
    if (legacy === "banner" && !caps.banner) continue;
    if (legacy === "pfp" && !caps.avatar) continue;
    if (legacy === "bio" && !caps.bio) continue;
    out.add(path);
  }

  if (caps.music) out.add("content.music");
  if (caps.canvas) out.add("appearance.profileBackgroundPaint");

  // Defensive: the emitted list is always a subset of the fixed whitelist.
  return EDITABLE_FIELD_PATHS.filter((path) => out.has(path));
}
