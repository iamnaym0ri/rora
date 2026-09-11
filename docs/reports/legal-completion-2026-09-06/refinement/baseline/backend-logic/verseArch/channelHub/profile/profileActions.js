// Channel Hub member profile — server-issued action descriptors.
//
// PURE. RECON-3's narrow extension: the existing member authority
// (`moderateChannelHubMember`) knows how to ENFORCE a permission but had no way
// to EXPRESS the granted set. This module mirrors that function's matrix
// exactly, once, so the client can render buttons without ever computing a
// permission.
//
// The mirror is deliberate and load-bearing: `moderateChannelHubMember` remains
// the sole enforcement point and re-checks everything on dispatch. If the two
// ever disagree, the dispatcher wins and the button simply fails — a descriptor
// is a hint, never a grant.

import {
  ACTION_SEVERITIES,
  MAX_ACTION_DESCRIPTORS,
  PROFILE_ACTION_IDS,
  PROFILE_RELATIONSHIP,
} from "./profileContract.js";

// id → the moderation action the dispatcher will run. `profile.edit` is a local
// UI action with no server dispatch.
export const ACTION_DISPATCH = Object.freeze({
  "member.mute": "mute",
  "member.unmute": "unmute",
  "member.kick": "kick",
  "member.ban": "ban",
  "member.unban": "unban",
  "member.set_role": "set_role",
});

export const OWNER_ONLY_ACTIONS = Object.freeze(new Set([
  "member.ban",
  "member.unban",
  "member.set_role",
]));

const CATALOG = Object.freeze({
  "profile.edit": { label: "Edit profile", severity: "primary" },
  "member.mute": { label: "Mute member", severity: "elevated", confirm: true },
  "member.unmute": { label: "Lift mute", severity: "neutral" },
  "member.kick": { label: "Remove from Verse", severity: "destructive", confirm: true },
  "member.ban": { label: "Ban member", severity: "destructive", confirm: true },
  "member.unban": { label: "Lift ban", severity: "elevated", confirm: true },
  "member.set_role": { label: "Change role", severity: "elevated", confirm: true },
});

function descriptor(id) {
  const entry = CATALOG[id];
  if (!entry || !PROFILE_ACTION_IDS.includes(id)) return null;
  if (!ACTION_SEVERITIES.includes(entry.severity)) return null;
  return {
    id,
    label: entry.label,
    severity: entry.severity,
    ...(entry.confirm ? { confirm: true } : {}),
  };
}

/**
 * Build the exact granted action set for one acting viewer against one target.
 *
 * Mirrors `moderateChannelHubMember`'s guards:
 *   * actor must be owner or moderator to see any member action;
 *   * `ban` / `unban` / `set_role` are owner-only;
 *   * nobody may act on themselves;
 *   * the Verse owner is untouchable by anyone;
 *   * a target with no membership row gets no member actions at all.
 */
export function buildProfileActionDescriptors({
  relationship,
  editableFields = [],
  targetIsVerseOwner = false,
  targetMembershipState = "active",
  targetMuteState = "unknown",
  targetIsBanned = false,
}) {
  const out = [];

  if (relationship === PROFILE_RELATIONSHIP.SELF) {
    // The only self action is entering the profile's own edit mode, and it
    // exists only when the server actually granted at least one field.
    if (editableFields.length > 0) out.push(descriptor("profile.edit"));
    return out.filter(Boolean).slice(0, MAX_ACTION_DESCRIPTORS);
  }

  const actorIsOwner = relationship === PROFILE_RELATIONSHIP.OWNER;
  const actorIsModerator = actorIsOwner || relationship === PROFILE_RELATIONSHIP.MODERATOR;
  if (!actorIsModerator) return [];

  // The Verse owner is untouchable — `moderateChannelHubMember` rejects every
  // action against them, so no descriptor may claim otherwise.
  if (targetIsVerseOwner) return [];

  // No membership row ⇒ the dispatcher returns 404 for every action.
  if (targetMembershipState === "removed") return [];

  // Mute/unmute is emitted only from an explicit canonical state. Missing
  // evidence must never be interpreted as "unmuted" and broaden the action
  // set. The dispatcher remains the final authority in every case.
  if (targetMuteState === "muted") out.push(descriptor("member.unmute"));
  if (targetMuteState === "unmuted") out.push(descriptor("member.mute"));

  out.push(descriptor("member.kick"));

  if (actorIsOwner) {
    if (targetIsBanned) out.push(descriptor("member.unban"));
    else out.push(descriptor("member.ban"));
  }

  // `member.set_role` is deliberately NOT emitted here. The moderation
  // authority supports it, but the profile is explicitly not a role or
  // permission editor (blueprint §1) — role changes stay in the Command
  // Panel's Members section, which already owns that surface. Keeping the id in
  // the closed vocabulary without ever emitting it means a future decision to
  // surface it needs one line here and no contract change.

  return out.filter(Boolean).slice(0, MAX_ACTION_DESCRIPTORS);
}
