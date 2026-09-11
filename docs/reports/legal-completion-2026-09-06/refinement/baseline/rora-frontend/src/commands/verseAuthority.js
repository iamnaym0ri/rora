// COMMAND PANEL V2 — Phase 1. Verse authority: the CLIENT copy.
//
// One answer to "may this actor do this", returned identically by every layer.
// Before this phase there were twelve accepted-role vocabularies across the
// stack and the client enabled resource management for three roles the server's
// manager list did not contain.
//
// The SERVER copy is `backend-logic/verseArch/authority/verseAuthority.js`.
// Everything below the body marker is byte-identical in both files and
// `backend-logic/tests/verseAuthorityParity.mjs` fails if it is not.
//
// This file has no React import and no DOM reference on purpose: the parity
// suite loads it under plain `node`.

// ─── SHARED AUTHORITY BODY — BYTE-IDENTICAL ACROSS THE BOUNDARY ──────────────
// Everything below this marker exists twice, once on each side of the HTTP
// boundary, and the two copies are compared BYTE FOR BYTE by
// `backend-logic/tests/verseAuthorityParity.mjs`. Editing one copy without the
// other fails that suite with a line-level diff. Do not reformat one side.
//
// The duplication is deliberate and follows the repository's existing
// client/server parity precedent (`channelHubLayoutCatalog.js` ↔
// `channelHub/layoutSelection.js`): the client must not treat an answer as
// valid merely because the server sent it, and the backend deploy unit does not
// contain `rora-frontend/`. What makes the duplication safe is that the two
// copies cannot silently diverge.
//
// This module is DATA AND PURE FUNCTIONS ONLY. No React, no DOM, no `fetch`,
// no database, no imports of any kind — so both sides can load it and a plain
// `node` test can execute it.

// ─── 1. The capability vocabulary ───────────────────────────────────────────
// A capability is a platform-defined unit of permission: what a role grants and
// what an action requires. Keys are dotted `verse.<domain>.<verb>` — the same
// spelling discipline `roraArch/contracts/verseCapabilityGate.js` uses for its
// data-source keys, so the two namespaces can be cross-referenced. They answer
// different questions and MUST NOT collide; `verseAuthorityContract.mjs`
// asserts the two key sets are disjoint.

export const VERSE_CAPABILITY = Object.freeze({
  MEMBERS_VIEW:        "verse.members.view",
  MEMBERS_MODERATE:    "verse.members.moderate",
  MEMBERS_BAN:         "verse.members.ban",
  MEMBERS_ASSIGN_ROLE: "verse.members.assign_role",
  MODERATION_REPORT:   "verse.moderation.report",
  MODERATION_REVIEW:   "verse.moderation.review",
  MODERATION_RESOLVE:  "verse.moderation.resolve",
  RESOURCES_VIEW:      "verse.resources.view",
  RESOURCES_MANAGE:    "verse.resources.manage",
  ANALYTICS_VIEW:      "verse.analytics.view",
  DIAGNOSTICS_VIEW:    "verse.diagnostics.view",
  ROOMS_MANAGE:        "verse.rooms.manage",
  ACCESS_MANAGE:       "verse.access.manage",
  SETTINGS_MANAGE:     "verse.settings.manage",
  DESIGN_MANAGE:       "verse.design.manage",
  RECIPE_CONFIGURE:    "verse.recipe.configure",
  CONTENT_PUBLISH:     "verse.content.publish",
  CHAT_WRITE:          "verse.chat.write",
  SERVICES_VIEW:       "verse.services.view",
  SERVICES_MANAGE:     "verse.services.manage",
});

// Per capability:
//   ownerExclusive           — a backend enforces canonical `verses.owner_user_id`
//                              directly, so NO role short of the canonical owner
//                              can ever hold it. A custom role that claims one is
//                              rejected at definition time, because granting it
//                              would produce an enabled row the backend refuses.
//   requiresActiveMembership — canonical ownership ALONE is not sufficient: the
//                              backend additionally requires an ACTIVE membership
//                              row. Synthesising ownership without one produces a
//                              row that renders enabled and then 403s, which is
//                              the divergence this phase exists to remove.
//   requiresOwnerMembership  — stricter still: the backend requires the active
//                              membership row to SAY `owner`. Exactly one
//                              capability does, and the requirement is real and
//                              deliberate, so synthesising ownership must not
//                              erase it.
//   grantedByStanding        — conferred by an ACTIVE MEMBERSHIP itself, whatever
//                              the row's role says. Three backends key on
//                              membership rather than on grade
//                              (`normalizeContext.isMember`, the members route,
//                              `createReport`), and collapsing standing into
//                              grade would take a read away from an active member
//                              whose role string the platform simply does not
//                              recognise. Found by sweeping the certification
//                              matrix, not by reading the code.
//   authority                — the enforcing code, named so a later phase can
//                              re-verify the claim instead of trusting this file.
export const CAPABILITY_DESCRIPTORS = Object.freeze({
  "verse.members.view": Object.freeze({
    key: "verse.members.view",
    label: "See the member roster",
    ownerExclusive: false,
    requiresActiveMembership: false,
    requiresOwnerMembership: false,
    grantedByStanding: true,
    authority: "verseService member serialization — canonical owner or active membership",
  }),
  "verse.members.moderate": Object.freeze({
    key: "verse.members.moderate",
    label: "Mute, unmute and remove members",
    ownerExclusive: false,
    requiresActiveMembership: false,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "verseService.moderateChannelHubMember — canonical owner or active mod (mute/unmute/kick)",
  }),
  "verse.members.ban": Object.freeze({
    key: "verse.members.ban",
    label: "Ban and unban members",
    ownerExclusive: true,
    requiresActiveMembership: false,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "verseService.moderateChannelHubMember — CHANNEL_HUB_MOD_OWNER_ONLY_ACTIONS, gated on canonical owner_user_id",
  }),
  "verse.members.assign_role": Object.freeze({
    key: "verse.members.assign_role",
    label: "Change a member's role",
    ownerExclusive: true,
    requiresActiveMembership: false,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "verseService.moderateChannelHubMember — set_role is gated on canonical owner_user_id and writes member|mod only",
  }),
  "verse.moderation.report": Object.freeze({
    key: "verse.moderation.report",
    label: "Report content",
    ownerExclusive: false,
    requiresActiveMembership: false,
    requiresOwnerMembership: false,
    grantedByStanding: true,
    authority: "verseModerationService.createReport — canonical owner or active membership",
  }),
  "verse.moderation.review": Object.freeze({
    key: "verse.moderation.review",
    label: "Read the moderation queue",
    ownerExclusive: false,
    requiresActiveMembership: false,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "moderationRoutes.resolveAccess + isOwnerOrMod — canonical owner or active mod/moderator",
  }),
  "verse.moderation.resolve": Object.freeze({
    key: "verse.moderation.resolve",
    label: "Resolve moderation reports",
    ownerExclusive: false,
    requiresActiveMembership: false,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "verseModerationService.patchReport — canonical owner or active mod; escalated terminal resolution stays owner-only inside the service",
  }),
  "verse.resources.view": Object.freeze({
    key: "verse.resources.view",
    label: "Read Verse resources",
    ownerExclusive: false,
    requiresActiveMembership: true,
    requiresOwnerMembership: false,
    grantedByStanding: true,
    authority: "verseResourcePermissions.normalizeContext — isMember requires an ACTIVE membership row; ownership is not a fallback",
  }),
  "verse.resources.manage": Object.freeze({
    key: "verse.resources.manage",
    label: "Create, edit and remove Verse resources",
    ownerExclusive: false,
    requiresActiveMembership: true,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "verseResourcePermissions.RESOURCE_MANAGER_ROLES — requires status active AND a manager role; verseResourceService.loadContext reads no owner fallback",
  }),
  "verse.analytics.view": Object.freeze({
    key: "verse.analytics.view",
    label: "Read Verse analytics",
    ownerExclusive: false,
    requiresActiveMembership: false,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "moderationRoutes /analytics/* — canonical owner or active mod/moderator",
  }),
  "verse.diagnostics.view": Object.freeze({
    key: "verse.diagnostics.view",
    label: "Read audit history and diagnostics",
    ownerExclusive: false,
    requiresActiveMembership: false,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "auditService over verse_audit_events — canonical owner or active mod",
  }),
  "verse.rooms.manage": Object.freeze({
    key: "verse.rooms.manage",
    label: "Create and edit rooms and channels",
    ownerExclusive: true,
    requiresActiveMembership: false,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "verseService room/channel handlers via _requireVerseOwner — canonical verses.owner_user_id",
  }),
  // 2026-08-27. WAS `ownerExclusive: true`, and the flag was an honest
  // description of the backend at the time: the three invite handlers each
  // carried their own `owner_user_id !== userId` test. They now resolve this
  // capability through `resolveInviteAuthority`, so the flag would have become
  // a lie in the other direction — a capability the backend grants to a mod,
  // described here as structurally reserved to the owner, and therefore
  // refused to every custom role at definition time.
  //
  // It is NOT `requiresActiveMembership`. Canonical ownership alone is
  // sufficient, exactly as before: an owner whose membership row has drifted
  // must not lose the ability to invite people into their own Verse. A mod's
  // grant comes through the role bundle, and `resolveVerseActor` already
  // resolves an inactive row to `guest`, so an inactive mod holds nothing.
  "verse.access.manage": Object.freeze({
    key: "verse.access.manage",
    label: "Manage invites and access requests",
    ownerExclusive: false,
    requiresActiveMembership: false,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "verseService.resolveInviteAuthority — canonical owner OR an active membership holding verse.access.manage; shared by create, list and revoke",
  }),
  "verse.settings.manage": Object.freeze({
    key: "verse.settings.manage",
    label: "Change Verse settings and configuration",
    ownerExclusive: true,
    requiresActiveMembership: false,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "Config Core mutation registry and the guarded legacy config route — canonical owner",
  }),
  "verse.design.manage": Object.freeze({
    key: "verse.design.manage",
    label: "Change the Verse's design",
    ownerExclusive: true,
    requiresActiveMembership: true,
    requiresOwnerMembership: true,
    grantedByStanding: false,
    authority: "the Design Studio service's resolveEligibility — canonical owner AND an ACTIVE membership whose role is owner",
  }),
  "verse.recipe.configure": Object.freeze({
    key: "verse.recipe.configure",
    label: "Configure recipe controls",
    ownerExclusive: false,
    requiresActiveMembership: true,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "promptEnginePolicy / cadencePolicy / hearthGAPolicy / ambientRoomStatePolicy / presenceTracePolicy — all read instance.membership",
  }),
  "verse.content.publish": Object.freeze({
    key: "verse.content.publish",
    label: "Publish and edit Verse works",
    ownerExclusive: true,
    requiresActiveMembership: false,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "mutate_reader_work_v1 / mutate_showcase_work_v1 — both select the verse row by canonical owner_user_id = actor",
  }),
  "verse.chat.write": Object.freeze({
    key: "verse.chat.write",
    label: "Post in Verse chat",
    ownerExclusive: false,
    requiresActiveMembership: true,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "resolveChannelHubChatAuthority + assert_channel_hub_attachment_write_authority — both require an ACTIVE membership row whose subaccount matches the sender, and the mute is read here",
  }),
  // Phase 5a. Attaching a platform service grants it a standing per-class read
  // over this Verse's data, which is the same class of consequence as changing
  // the Verse's settings or its design contract — both already owner-exclusive.
  // Seeing what is attached is an operator read and sits with analytics and
  // diagnostics. Neither is granted by standing: a plain member does not
  // enumerate the services reading their Verse from this surface, and widening
  // that would be a deliberate transparency decision rather than a default.
  "verse.services.view": Object.freeze({
    key: "verse.services.view",
    label: "See attached services",
    ownerExclusive: false,
    requiresActiveMembership: false,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "serviceOutletRoutes GET /verses/:id/services — canonical owner or active mod, same shape as the analytics and diagnostics reads",
  }),
  "verse.services.manage": Object.freeze({
    key: "verse.services.manage",
    label: "Attach and detach services",
    ownerExclusive: true,
    requiresActiveMembership: false,
    requiresOwnerMembership: false,
    grantedByStanding: false,
    authority: "serviceOutletRoutes binding writes + apply_verse_service_binding_lifecycle — the route gates on canonical owner_user_id and the database function is service-role only",
  }),
});

export const CAPABILITY_KEYS = Object.freeze(Object.keys(CAPABILITY_DESCRIPTORS).sort());

export const OWNER_EXCLUSIVE_CAPABILITIES = Object.freeze(
  CAPABILITY_KEYS.filter((key) => CAPABILITY_DESCRIPTORS[key].ownerExclusive),
);

// The capabilities a custom role (§F) may be built from: everything that is not
// structurally reserved to the canonical owner.
export const GRANTABLE_CAPABILITIES = Object.freeze(
  CAPABILITY_KEYS.filter((key) => !CAPABILITY_DESCRIPTORS[key].ownerExclusive),
);

export function isKnownCapability(key) {
  return typeof key === "string"
    && Object.prototype.hasOwnProperty.call(CAPABILITY_DESCRIPTORS, key);
}

// ─── 2. The role vocabulary ─────────────────────────────────────────────────
// Four canonical roles. This is not a shortening of the eleven-key rank model —
// it is the set the platform can actually WRITE and the set the database's own
// authority function recognises:
//
//   * `moderateChannelHubMember`'s set_role accepts `member` and `mod` only;
//   * verse creation writes `owner`; join and identity repair write `member`;
//   * `ensure_self_verse_identity_v1` and `mutate_self_verse_membership_v1`
//     validate the role against `^[a-z][a-z0-9_]{0,31}$`, which rejects
//     `co-host` outright;
//   * `assert_channel_hub_attachment_write_authority` collapses every stored
//     role to owner / mod / member and refuses anything else.
//
// `guest` is not a stored value. It is the name for "no usable membership" and
// is what an absent, inactive or unrecognised role resolves to.
export const VERSE_ROLE = Object.freeze({
  OWNER:  "owner",
  MOD:    "mod",
  MEMBER: "member",
  GUEST:  "guest",
});

export const VERSE_ROLE_KEYS = Object.freeze(["owner", "mod", "member", "guest"]);

// The only accepted input spellings. `moderator` is a genuine spelling variant
// of `mod` — every server layer and the database function accept both.
export const ROLE_ALIASES = Object.freeze({
  owner:     VERSE_ROLE.OWNER,
  mod:       VERSE_ROLE.MOD,
  moderator: VERSE_ROLE.MOD,
  member:    VERSE_ROLE.MEMBER,
  guest:     VERSE_ROLE.GUEST,
  visitor:   VERSE_ROLE.GUEST,
  anonymous: VERSE_ROLE.GUEST,
});

// Spellings that were accepted somewhere in the stack before this phase and are
// deliberately NOT aliases now. Kept as data so the freeze, the parity suite and
// a later phase can assert they resolve to nothing rather than silently
// disappearing from the record.
//
//   admin            — ranked owner-equivalent by the panel, accepted as a
//                      moderator by Resource Core and member moderation, and
//                      refused by the moderation routes, the analytics routes,
//                      every _requireVerseOwner path, Design Studio and the chat
//                      authority (which returns no role at all, so an `admin`
//                      could not read a channel). Unwritable and unused.
//   cohost / co_host — accepted by Resource Core and the five retired-recipe
//                      policies; refused everywhere else. Unwritable and unused.
//   co-host          — accepted by the CLIENT only; rejected by the role regex
//                      in the database, so it can never be stored.
//   host / steward   — accepted by the CLIENT only; no server layer contains
//                      either.
//
// None of these appears on any live membership row.
export const WITHDRAWN_ROLE_SPELLINGS = Object.freeze([
  "admin",
  "co-host",
  "co_host",
  "cohost",
  "host",
  "steward",
]);

// An unrecognised or absent role fails closed. It does NOT become `member`.
export const UNRESOLVED_ROLE = VERSE_ROLE.GUEST;

export function resolveRoleAlias(raw) {
  const key = String(raw == null ? "" : raw).trim().toLowerCase();
  if (!key) return null;
  return Object.prototype.hasOwnProperty.call(ROLE_ALIASES, key) ? ROLE_ALIASES[key] : null;
}

// ─── 3. Built-in roles as bundles ───────────────────────────────────────────
// Built-in roles are bundles too, not a parallel enum beside custom roles.
// `resolveActorCapabilities` reads built-in and custom bundles through the same
// path, so there is exactly one way a capability is granted.
const C = VERSE_CAPABILITY;

export const BUILT_IN_ROLE_BUNDLES = Object.freeze({
  owner: Object.freeze([...CAPABILITY_KEYS]),
  mod: Object.freeze([
    C.MEMBERS_VIEW,
    C.MEMBERS_MODERATE,
    // A mod can already remove someone from the Verse; being unable to bring
    // anyone in made the role purely subtractive. Note what this does NOT
    // grant: `members.ban` and `members.assign_role` stay owner-exclusive, so
    // a mod can widen the membership and cannot change who runs the place.
    C.ACCESS_MANAGE,
    C.MODERATION_REPORT,
    C.MODERATION_REVIEW,
    C.MODERATION_RESOLVE,
    C.RESOURCES_VIEW,
    C.RESOURCES_MANAGE,
    C.ANALYTICS_VIEW,
    C.DIAGNOSTICS_VIEW,
    C.RECIPE_CONFIGURE,
    C.CHAT_WRITE,
    C.SERVICES_VIEW,
  ].sort()),
  member: Object.freeze([
    C.MEMBERS_VIEW,
    C.MODERATION_REPORT,
    C.RESOURCES_VIEW,
    C.CHAT_WRITE,
  ].sort()),
  guest: Object.freeze([]),
});

// ─── 4. Custom roles ────────────────────────────────────────────────────────
// An owner-defined named bundle of GRANTABLE capabilities. The model, the
// storage shape and the resolution live here; the authoring UI and the write
// path are Phase 6.
//
// STORAGE — `verses.governance.roles[]`, an EXISTING jsonb column already
// normalised by `verseArch/verseGovernance.js` and already patched through an
// owner-gated route. No migration, no new table.
//
//   governance.roles = [
//     { id: "librarian", label: "Librarian", capabilities: ["verse.resources.view", "verse.resources.manage"] },
//   ]
//
// A member holds one by `verse_memberships.role = "<id>"`. The id must satisfy
// the database's own role regex, so a custom role that cannot be stored cannot
// be defined either.
export const CUSTOM_ROLE_ID_PATTERN = /^[a-z][a-z0-9_]{0,31}$/;
export const CUSTOM_ROLE_LIMIT = 8;
export const CUSTOM_ROLE_LABEL_MAX = 40;

export const CUSTOM_ROLE_REJECTION = Object.freeze({
  INVALID_ID:          "invalid_id",
  RESERVED_ID:         "reserved_id",
  UNKNOWN_CAPABILITY:  "unknown_capability",
  OWNER_EXCLUSIVE:     "owner_exclusive_capability",
  EMPTY_BUNDLE:        "empty_bundle",
  DUPLICATE_ID:        "duplicate_id",
  OVER_LIMIT:          "over_limit",
  // Assignment-time only: the id is well-formed and not reserved, but this
  // Verse has no such role defined. Never produced by `normalizeCustomRoles`.
  UNKNOWN_ROLE:        "unknown_role",
});

// Reserved: every canonical role, every alias, and every withdrawn spelling —
// so a custom role can never be defined that shadows or resurrects one.
export const RESERVED_ROLE_IDS = Object.freeze(
  Array.from(new Set([
    ...VERSE_ROLE_KEYS,
    ...Object.keys(ROLE_ALIASES),
    ...WITHDRAWN_ROLE_SPELLINGS,
  ])).sort(),
);

// Pure, total, and never throws: returns the accepted roles and, separately,
// every rejection with its reason, so a caller can report rather than guess.
export function normalizeCustomRoles(input) {
  const source = Array.isArray(input)
    ? input
    : (input && typeof input === "object" && Array.isArray(input.roles) ? input.roles : []);
  const roles = [];
  const rejected = [];
  const seen = new Set();

  for (const raw of source) {
    const id = String(raw?.id == null ? "" : raw.id).trim().toLowerCase();
    if (!CUSTOM_ROLE_ID_PATTERN.test(id)) {
      rejected.push({ id: id || null, reason: CUSTOM_ROLE_REJECTION.INVALID_ID });
      continue;
    }
    if (RESERVED_ROLE_IDS.includes(id)) {
      rejected.push({ id, reason: CUSTOM_ROLE_REJECTION.RESERVED_ID });
      continue;
    }
    if (seen.has(id)) {
      rejected.push({ id, reason: CUSTOM_ROLE_REJECTION.DUPLICATE_ID });
      continue;
    }
    if (roles.length >= CUSTOM_ROLE_LIMIT) {
      rejected.push({ id, reason: CUSTOM_ROLE_REJECTION.OVER_LIMIT });
      continue;
    }

    const requested = Array.isArray(raw?.capabilities) ? raw.capabilities : [];
    const capabilities = [];
    let bad = null;
    for (const entry of requested) {
      const key = String(entry == null ? "" : entry).trim();
      if (!isKnownCapability(key)) { bad = CUSTOM_ROLE_REJECTION.UNKNOWN_CAPABILITY; break; }
      if (CAPABILITY_DESCRIPTORS[key].ownerExclusive) { bad = CUSTOM_ROLE_REJECTION.OWNER_EXCLUSIVE; break; }
      if (!capabilities.includes(key)) capabilities.push(key);
    }
    if (bad) { rejected.push({ id, reason: bad }); continue; }
    if (capabilities.length === 0) {
      rejected.push({ id, reason: CUSTOM_ROLE_REJECTION.EMPTY_BUNDLE });
      continue;
    }

    const label = String(raw?.label == null ? "" : raw.label).trim().slice(0, CUSTOM_ROLE_LABEL_MAX) || id;
    seen.add(id);
    roles.push(Object.freeze({ id, label, capabilities: Object.freeze(capabilities.sort()) }));
  }

  return Object.freeze({ roles: Object.freeze(roles), rejected: Object.freeze(rejected) });
}

// WHERE A HOLDER'S CUSTOM ROLE IS RECORDED, and why it is NOT
// `verse_memberships.role`.
//
// The Phase 6 brief expected `set_role` to write a custom role id straight into
// `verse_memberships.role`. Repository truth refuses that, for exactly the
// reason Phase 1 recorded when it withdrew `admin`, `cohost` and `co_host`:
// `assert_channel_hub_attachment_write_authority` — a DATABASE function, and
// therefore the floor no migration-free phase can move — collapses every stored
// role to `owner | mod | member` and RAISES on anything else. Its JavaScript
// twin `normalizeChannelHubRole` returns `null` for an unrecognised value, and
// the chat authority denies on a null role BEFORE it reaches the read/write
// policy. So a custom role id in that column would not merely fail to grant —
// it would silently remove the holder's ability to READ Channel Hub chat, to
// send attachments, and would demote them to `RESTRICTED` in the profile
// projection. None of those losses is expressible as a capability, so no
// bundle could describe, warn about, or repair them.
//
// The membership row therefore keeps a BUILT-IN grade the floor recognises, and
// the custom role rides in `verse_memberships.metadata` — the same jsonb column
// and the same mechanism Phase 0's mute already uses (`metadata.muted_until`),
// on a row every authority in the stack already loads. No migration, no new
// table, and the floor keeps seeing a word it knows.
export const CUSTOM_ROLE_METADATA_KEY = "custom_role";

// The built-in grade a custom-role holder's membership row carries. `member` is
// the only floor-safe choice: `mod` additionally unlocks channels whose
// `write_policy` is `mod` AT THE DATABASE, which no capability names and which
// a bundle therefore cannot withdraw.
export const CUSTOM_ROLE_BASE_GRADE = VERSE_ROLE.MEMBER;

export function readCustomRoleId(membership) {
  const metadata = membership && typeof membership === "object" ? membership.metadata : null;
  if (!metadata || typeof metadata !== "object") return null;
  const raw = metadata[CUSTOM_ROLE_METADATA_KEY];
  const id = String(raw == null ? "" : raw).trim().toLowerCase();
  return id ? id : null;
}

// Is `roleId` something an owner may assign in this Verse right now? Total, and
// it answers with the same reason codes `normalizeCustomRoles` uses, so the
// assignment surface reports rather than guesses.
export function resolveRoleAssignment({ roleId, customRoles = null } = {}) {
  const id = String(roleId == null ? "" : roleId).trim().toLowerCase();
  if (!id) return Object.freeze({ ok: false, reason: CUSTOM_ROLE_REJECTION.INVALID_ID, kind: null, roleId: null });
  if (id === VERSE_ROLE.MEMBER || id === VERSE_ROLE.MOD) {
    return Object.freeze({ ok: true, reason: null, kind: "built_in", roleId: id, grade: id, customRoleId: null });
  }
  // `owner` and `guest` are real canonical roles and still not assignable:
  // ownership is `verses.owner_user_id`, and `guest` is the name for having no
  // membership rather than a state an owner can put someone into.
  if (RESERVED_ROLE_IDS.includes(id)) {
    return Object.freeze({ ok: false, reason: CUSTOM_ROLE_REJECTION.RESERVED_ID, kind: null, roleId: id });
  }
  const defined = normalizeCustomRoles(customRoles).roles.find((role) => role.id === id) || null;
  if (!defined) {
    return Object.freeze({ ok: false, reason: CUSTOM_ROLE_REJECTION.UNKNOWN_ROLE, kind: null, roleId: id });
  }
  return Object.freeze({
    ok: true,
    reason: null,
    kind: "custom",
    roleId: id,
    grade: CUSTOM_ROLE_BASE_GRADE,
    customRoleId: id,
    capabilities: defined.capabilities,
  });
}

// ─── 5. The actor ───────────────────────────────────────────────────────────
// One resolution, called by the client provider chain, the embedded sections,
// the action sheets and every backend authority. It answers three questions
// that the pre-Phase-1 stack conflated into one string:
//
//   1. Is this viewer the canonical owner of the Verse?      (verses.owner_user_id)
//   2. Do they hold an ACTIVE membership row?                (verse_memberships.status)
//   3. What role does that membership name?                  (verse_memberships.role)
//
// Canonical ownership is synthesised into panel authority — an owner whose
// membership row drifts does not lose their own panel — but it is NOT allowed to
// become "the owner bypasses everything". `requiresActiveMembership` capabilities
// stay denied with a reason, because their backends would still refuse.

export const MEMBERSHIP_STATE = Object.freeze({
  ACTIVE:   "active",
  INACTIVE: "inactive",
  ABSENT:   "absent",
});

export const AUTHORITY_REASON = Object.freeze({
  GRANTED:                    "granted",
  UNKNOWN_CAPABILITY:         "unknown_capability",
  ROLE_LACKS_CAPABILITY:      "role_lacks_capability",
  OWNER_ONLY:                 "owner_only",
  NOT_A_MEMBER:               "not_a_member",
  ACTIVE_MEMBERSHIP_REQUIRED: "active_membership_required",
  OWNER_MEMBERSHIP_REQUIRED:  "owner_membership_required",
});

export const CAPABILITY_STATE = Object.freeze({
  ENABLED:  "emitted-enabled",
  DISABLED: "emitted-disabled",
  ABSENT:   "not-emitted",
});

function idsMatch(a, b) {
  if (a == null || b == null) return false;
  const left = Number(a);
  const right = Number(b);
  if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
  return left === right;
}

export function resolveVerseActor(input = {}) {
  const membership = input.membership && typeof input.membership === "object" ? input.membership : null;

  const rawStatus = String(
    (input.membershipStatus != null ? input.membershipStatus : membership?.status) ?? "",
  ).trim().toLowerCase();
  const rawRole = (input.membershipRole != null ? input.membershipRole : membership?.role) ?? input.role ?? null;

  const hasMembershipRow = membership != null
    || input.membershipRole != null
    || input.membershipStatus != null
    || input.role != null;

  // A caller that knows the status passes it (every backend authority reads the
  // row). A caller that does not is the Verse shell, whose `subAccnt.membership`
  // only ever exists when it is ACTIVE — `verseModel.fetchSubAccountUser` filters
  // on `status = "active"` and returns null otherwise — so "row present, status
  // unstated" genuinely means active there.
  let membershipState;
  if (!hasMembershipRow) membershipState = MEMBERSHIP_STATE.ABSENT;
  else if (rawStatus === "" || rawStatus === MEMBERSHIP_STATE.ACTIVE) membershipState = MEMBERSHIP_STATE.ACTIVE;
  else membershipState = MEMBERSHIP_STATE.INACTIVE;

  // Canonical ownership can be PROVEN, DISPROVEN, or UNKNOWN, and the three are
  // not the same. It is unknown whenever either id is missing — a predefined
  // Verse has no owner at all, and a shell that has not resolved the viewer's
  // subaccount has no viewer id. Treating unknown as "disproven" would demote a
  // real owner the moment their subaccount read was slow.
  const ownershipKnown = input.viewerUserId != null && input.ownerUserId != null;
  const isCanonicalOwner = ownershipKnown && idsMatch(input.viewerUserId, input.ownerUserId);
  const membershipActive = membershipState === MEMBERSHIP_STATE.ACTIVE;

  const custom = normalizeCustomRoles(input.customRoles);
  const declaredRole = resolveRoleAlias(rawRole);

  // STANDING is "does this viewer hold an active membership in this Verse",
  // which is a different fact from GRADE ("what does their role grant") and is
  // the fact three backends actually key on. `guest`/`visitor`/`anonymous` are
  // not stored values — they are a caller's way of SAYING "not a member" — so a
  // row spelled that way declares the absence of standing rather than possessing it.
  const hasStanding = membershipActive && declaredRole !== VERSE_ROLE.GUEST;

  // A custom role is carried on the membership row's METADATA (see
  // `CUSTOM_ROLE_METADATA_KEY`), so the row's own `role` column keeps a grade
  // the database's chat authority recognises. A caller that has the row passes
  // it; a caller that has already read the id passes `customRoleId`.
  //
  // The pre-Phase-6 coordinate — a custom id written straight into the role
  // column — still RESOLVES, so nothing Phase 1 proved changes behaviour. No
  // write path produces it, and Phase 6's does not, precisely because the
  // database floor refuses such a value for chat.
  const requestedCustomRoleId = input.customRoleId !== undefined
    ? (String(input.customRoleId == null ? "" : input.customRoleId).trim().toLowerCase() || null)
    : readCustomRoleId(membership);
  const inColumnCustomId = declaredRole == null && hasStanding
    ? (String(rawRole == null ? "" : rawRole).trim().toLowerCase() || null)
    : null;
  const customRoleLookupId = requestedCustomRoleId || inColumnCustomId;
  // A canonical owner is never demoted into a custom role. `role` already
  // resolves to `owner` below, but `customRoleId` and `roleIsCustom` would
  // otherwise still report the id, and a consumer that reads those — an
  // authoring surface listing who holds what — would show the owner as a
  // role-holder they cannot be. Ownership is `verses.owner_user_id`; nothing
  // written on a membership row can add to it or take from it.
  const customRole = hasStanding && customRoleLookupId && !isCanonicalOwner
    ? custom.roles.find((r) => r.id === customRoleLookupId) || null
    : null;

  // Canonical ownership wins over whatever the membership row says. A drifted
  // row cannot demote the owner. A row that merely CLAIMS `owner` cannot promote
  // a non-owner ONCE THAT IS DISPROVEN — the same invariant
  // `moderateChannelHubMember` already enforces with its owner-untouchable
  // guard, which reads `verses.owner_user_id` and never the role text.
  const ownershipDisproven = ownershipKnown && !isCanonicalOwner;
  let role;
  if (isCanonicalOwner) role = VERSE_ROLE.OWNER;
  else if (customRole) role = customRole.id;
  else if (declaredRole === VERSE_ROLE.OWNER) role = ownershipDisproven ? VERSE_ROLE.MEMBER : VERSE_ROLE.OWNER;
  else if (declaredRole && hasStanding) role = declaredRole;
  else role = UNRESOLVED_ROLE;

  const roleIsBuiltIn = Object.prototype.hasOwnProperty.call(BUILT_IN_ROLE_BUNDLES, role);

  return Object.freeze({
    role,
    // The role the MEMBERSHIP ROW itself declares, resolved but never promoted.
    // Distinct from `role`, which accounts for canonical ownership: a capability
    // whose backend inspects the row (not just the owner id) must read this.
    membershipRole: hasStanding ? (declaredRole || (customRole ? customRole.id : null)) : null,
    // The custom role the holder actually carries, or null. Distinct from
    // `role`: a canonical owner is never demoted into one, and an id naming a
    // role this Verse has not defined resolves to null rather than to a grade
    // nobody can audit.
    customRoleId: customRole ? customRole.id : null,
    roleIsBuiltIn,
    roleIsCustom: customRole != null,
    isCanonicalOwner,
    ownershipKnown,
    membershipState,
    membershipActive,
    hasStanding,
    // "Is this actor inside the Verse at all." A canonical owner always is, even
    // with a drifted row — that is what keeps them from being treated as an
    // outsider by the tiering rule in §7.
    isInsider: isCanonicalOwner || hasStanding,
    declaredRoleInput: rawRole == null ? null : String(rawRole).trim().toLowerCase() || null,
    customRoles: custom.roles,
    rejectedCustomRoles: custom.rejected,
  });
}

export function bundleForRole(actor) {
  if (!actor) return [];
  if (Object.prototype.hasOwnProperty.call(BUILT_IN_ROLE_BUNDLES, actor.role)) {
    return BUILT_IN_ROLE_BUNDLES[actor.role];
  }
  const custom = (actor.customRoles || []).find((r) => r.id === actor.role);
  return custom ? custom.capabilities : [];
}

// ─── 6. The one lookup ──────────────────────────────────────────────────────

export function authorize(actor, capability) {
  const key = String(capability == null ? "" : capability).trim();
  const role = actor?.role || UNRESOLVED_ROLE;

  if (!isKnownCapability(key)) {
    return Object.freeze({ allowed: false, reason: AUTHORITY_REASON.UNKNOWN_CAPABILITY, capability: key, role });
  }
  const descriptor = CAPABILITY_DESCRIPTORS[key];

  // Owner-exclusive is answered against the RESOLVED role, not against
  // `isCanonicalOwner` directly. `resolveVerseActor` has already demoted a
  // membership row that merely claims `owner` once ownership is DISPROVEN; where
  // ownership is UNKNOWN — a caller that has not supplied both ids — the claim
  // stands, because denying it would remove an owner's own panel, which is the
  // drift defect this phase exists to repair arriving from the other side. The
  // backend stays terminal for every durable write, so an unprovable claim can
  // at worst render a row the server refuses, exactly as it did before.
  // `verseAuthorityContract.mjs` asserts every production call site supplies
  // both ids, so `ownershipKnown` is false only in a legacy or fixture path.
  if (descriptor.ownerExclusive && role !== VERSE_ROLE.OWNER) {
    return Object.freeze({ allowed: false, reason: AUTHORITY_REASON.OWNER_ONLY, capability: key, role });
  }
  // Two grant paths, because the backends have two: a capability is held either
  // because the actor's ROLE BUNDLE carries it, or because an ACTIVE MEMBERSHIP
  // alone confers it. An active member whose role string the platform does not
  // recognise keeps the second and loses the first, which is exactly what
  // `normalizeContext` (isMember, not role) and the chat authority (role, not
  // membership) each already did on their own side.
  const heldByRole = bundleForRole(actor).includes(key);
  const heldByStanding = descriptor.grantedByStanding === true && actor?.hasStanding === true;
  if (!heldByRole && !heldByStanding) {
    const reason = actor?.isInsider === true
      ? AUTHORITY_REASON.ROLE_LACKS_CAPABILITY
      : AUTHORITY_REASON.NOT_A_MEMBER;
    return Object.freeze({ allowed: false, reason, capability: key, role });
  }
  if (descriptor.requiresActiveMembership && actor?.membershipActive !== true) {
    return Object.freeze({
      allowed: false,
      reason: AUTHORITY_REASON.ACTIVE_MEMBERSHIP_REQUIRED,
      capability: key,
      role,
    });
  }
  // The strictest condition in the model, and it exists because a real backend
  // has it: Design Studio requires an ACTIVE OWNER MEMBERSHIP, not merely
  // canonical ownership plus any active row. Synthesising ownership must not
  // quietly satisfy a requirement the service would still refuse.
  if (descriptor.requiresOwnerMembership && actor?.membershipRole !== VERSE_ROLE.OWNER) {
    return Object.freeze({
      allowed: false,
      reason: AUTHORITY_REASON.OWNER_MEMBERSHIP_REQUIRED,
      capability: key,
      role,
    });
  }
  return Object.freeze({ allowed: true, reason: AUTHORITY_REASON.GRANTED, capability: key, role });
}

export function can(actor, capability) {
  return authorize(actor, capability).allowed === true;
}

export function resolveActorCapabilities(actor) {
  return Object.freeze(CAPABILITY_KEYS.filter((key) => can(actor, key)));
}

// ─── 7. Tiered panel access ─────────────────────────────────────────────────
// Three states, and they are three different things (Phase 0a §C1). The rule is
// per class, not uniform, and its boundary is INSIDER-ness:
//
//   emitted-enabled  — granted.
//   emitted-disabled — the actor is inside the Verse and the row educates them:
//                      either their role does not carry the capability, or a
//                      situational precondition (an inactive membership row) is
//                      unmet. This is the panel's own established idiom — "a
//                      member can see what would be possible" — and it is the
//                      state that carries a reason.
//   not-emitted      — the actor is not inside the Verse at all. A visitor is
//                      not being educated by a dimmed "Ban member"; showing it
//                      publishes the Verse's operational surface to an outsider.
//                      This is also what the resource provider already did for
//                      visitors before this phase; the rule generalises it.
export function capabilityState(actor, capability) {
  const decision = authorize(actor, capability);
  if (decision.allowed) return CAPABILITY_STATE.ENABLED;
  if (actor?.isInsider !== true) return CAPABILITY_STATE.ABSENT;
  return CAPABILITY_STATE.DISABLED;
}

// ─── 7a. Panel tiers ────────────────────────────────────────────────────────
// Phase 6. The owner's framing is three audiences — "a normal user won't even
// see any command panel button; a custom role could have access to a lesser
// version; the owner has the full unrestricted one" — and the panel needs a
// name for each. It is NOT a fourth authority: a tier is derived from the
// capabilities the actor already holds, so it can never disagree with them.
//
// An OPERATIONAL capability is derived rather than listed: it is any capability
// the built-in `member` bundle does not carry. That makes "operator" mean
// exactly "holds more than a member does", and it cannot drift out of step with
// the bundles, because there is no second list to edit.
export const OPERATIONAL_CAPABILITIES = Object.freeze(
  CAPABILITY_KEYS.filter((key) => !BUILT_IN_ROLE_BUNDLES.member.includes(key)),
);

export const PANEL_TIER = Object.freeze({
  OPERATOR: "operator",
  MEMBER:   "member",
  VISITOR:  "visitor",
});

export function resolvePanelTier(actor) {
  if (actor?.isInsider !== true) return PANEL_TIER.VISITOR;
  for (const key of OPERATIONAL_CAPABILITIES) {
    if (can(actor, key)) return PANEL_TIER.OPERATOR;
  }
  return PANEL_TIER.MEMBER;
}

// What the LAUNCHER says, per tier.
//
// THE LAUNCHER IS NOT HIDDEN FOR ANY TIER, and that is a repository fact rather
// than a preference. A self-verse SEALS the browser Back button
// (`verseNav.jsx`'s history guard) and the Command Panel's header holds the only
// `EXIT_VERSE` control, which is chrome rather than a command row. Removing the
// launcher from a member would leave them inside a Verse with no way out; it
// would also not close the surface, because ⌘/Ctrl+K opens the same panel from
// `Verse.jsx`. So the tier changes what the control is CALLED and what opening
// it leads to, and never whether a person can leave.
export const PANEL_LAUNCHER_LABEL = Object.freeze({
  [PANEL_TIER.OPERATOR]: "Command",
  [PANEL_TIER.MEMBER]:   "Verse menu",
  [PANEL_TIER.VISITOR]:  "Verse menu",
});

export function launcherLabelForTier(tier) {
  return PANEL_LAUNCHER_LABEL[tier] || PANEL_LAUNCHER_LABEL[PANEL_TIER.VISITOR];
}

export function denialMessage(decision) {
  switch (decision?.reason) {
    case AUTHORITY_REASON.OWNER_ONLY:                 return "Owner only.";
    case AUTHORITY_REASON.ACTIVE_MEMBERSHIP_REQUIRED: return "Your membership in this Verse isn't active, so this can't run.";
    case AUTHORITY_REASON.OWNER_MEMBERSHIP_REQUIRED:  return "This needs an owner membership on the roster, not just Verse ownership.";
    case AUTHORITY_REASON.NOT_A_MEMBER:               return "Join this Verse to use this.";
    case AUTHORITY_REASON.UNKNOWN_CAPABILITY:         return "That control isn't available here.";
    case AUTHORITY_REASON.ROLE_LACKS_CAPABILITY:      return "Your role doesn't include this.";
    default:                                          return null;
  }
}

// ─── 8. Legacy bridge ───────────────────────────────────────────────────────
// `commandNormalize.filterByRole` gates rows on a `requiredRole` STRING that
// every provider already authors. Until Phase 4 rewrites the providers to
// declare capabilities directly, the string is mapped here — in the one place
// that owns role meaning — rather than by a rank comparison in the normalizer.
export const REQUIRED_ROLE_CAPABILITY = Object.freeze({
  owner:  VERSE_CAPABILITY.SETTINGS_MANAGE,
  mod:    VERSE_CAPABILITY.MODERATION_REVIEW,
  member: VERSE_CAPABILITY.MEMBERS_VIEW,
});

// Answers a legacy `requiredRole` gate through the capability model. An
// unrecognised requiredRole fails CLOSED — before this phase it defaulted to
// rank 3, which happened to be owner-only, and the fallback is preserved
// explicitly instead of by arithmetic accident.
export function authorizeRequiredRole(actor, requiredRole) {
  const key = String(requiredRole == null ? "" : requiredRole).trim().toLowerCase();
  if (!key) return Object.freeze({ allowed: true, reason: AUTHORITY_REASON.GRANTED, capability: null, role: actor?.role || UNRESOLVED_ROLE });
  const capability = Object.prototype.hasOwnProperty.call(REQUIRED_ROLE_CAPABILITY, key)
    ? REQUIRED_ROLE_CAPABILITY[key]
    : VERSE_CAPABILITY.SETTINGS_MANAGE;
  return authorize(actor, capability);
}
