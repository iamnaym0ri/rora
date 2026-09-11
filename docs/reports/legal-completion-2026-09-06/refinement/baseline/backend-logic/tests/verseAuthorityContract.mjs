#!/usr/bin/env node
/**
 * Verse authority — the model, and the divergences it closed.
 *
 * COMMAND PANEL V2, Phase 1. Every closed divergence gets a test that fails
 * without the repair, and the equivalence table is asserted CASE BY CASE against
 * the real layers rather than described in prose.
 *
 * What this suite proves, in order:
 *   §1 the vocabulary is well-formed and disjoint from `verseCapabilityGate`;
 *   §2 role aliasing, and that every withdrawn spelling resolves to nothing;
 *   §3 built-in roles are BUNDLES, on the same path custom roles use;
 *   §4 canonical-ownership synthesis, and the five capabilities it must NOT
 *      grant because their backends want an active membership too;
 *   §5 the three-state tiering rule;
 *   §6 custom roles — shape, storage, edit/delete semantics, constraints;
 *   §7 the equivalence table: every layer, every role, one answer;
 *   §8 the divergences, each failing without the repair.
 *
 * Run: node tests/verseAuthorityContract.mjs
 */

import assert from "node:assert/strict";

import * as A from "../verseArch/authority/verseAuthority.js";
import * as perms from "../verseArch/resources/verseResourcePermissions.js";
import { normalizeChannelHubRole } from "../verseArch/services/channelHubChatAuthority.js";
import { canManagePrompts } from "../verseArch/promptEngine/promptEnginePolicy.js";
import { canManageCadence } from "../verseArch/openHoursCadence/cadencePolicy.js";
import { canManageHearth } from "../verseArch/hearthGA/hearthGAPolicy.js";
import { canSetMood } from "../verseArch/ambientRoomState/ambientRoomStatePolicy.js";
import { canModerateTrace } from "../verseArch/presenceTrace/presenceTracePolicy.js";
import { getCapability } from "../roraArch/contracts/verseCapabilityGate.js";
import { getVerseCommands } from "../../rora-frontend/src/commands/commandRegistry.js";

let passed = 0;
const failures = [];
function test(label, fn) {
  try { fn(); passed += 1; }
  catch (error) { failures.push(`✗ ${label}\n      ${error?.message || error}`); }
}

const CAP = A.VERSE_CAPABILITY;
const actor = (input) => A.resolveVerseActor(input);
const active = (role) => actor({ viewerUserId: 8, ownerUserId: 7, membershipRole: role, membershipStatus: "active" });
const OWNER          = actor({ viewerUserId: 7, ownerUserId: 7, membershipRole: "owner", membershipStatus: "active" });
const OWNER_DRIFTED  = actor({ viewerUserId: 7, ownerUserId: 7 });
const MOD            = active("mod");
const MEMBER         = active("member");
const OUTSIDER       = actor({ viewerUserId: 9, ownerUserId: 7 });

// ── §1 Vocabulary ───────────────────────────────────────────────────────────

test("[vocab] every capability key is dotted `verse.<domain>.<verb>` and self-describing", () => {
  for (const key of A.CAPABILITY_KEYS) {
    assert.match(key, /^verse\.[a-z]+\.[a-z_]+$/, key);
    const d = A.CAPABILITY_DESCRIPTORS[key];
    assert.equal(d.key, key, `${key} descriptor key mismatch`);
    assert.ok(d.label && typeof d.label === "string", `${key} has no label`);
    assert.ok(d.authority && typeof d.authority === "string", `${key} names no enforcing authority`);
    assert.equal(typeof d.ownerExclusive, "boolean", key);
    assert.equal(typeof d.requiresActiveMembership, "boolean", key);
    assert.equal(typeof d.requiresOwnerMembership, "boolean", key);
    if (d.requiresOwnerMembership) assert.equal(d.requiresActiveMembership, true, `${key} needs an owner row but not an active one`);
  }
});

test("[vocab] the permission keys and verseCapabilityGate's data-source keys are DISJOINT", () => {
  // The reconciliation finding, asserted rather than asserted-in-prose. The two
  // vocabularies share a spelling discipline and a root segment; they answer
  // different questions (does this verse TEMPLATE have this data path wired,
  // versus may this ACTOR perform this operation) and a key that meant both
  // would be a genuine bug. `getCapability` returns "unavailable" for anything
  // it does not know, which is how a collision is detected.
  const gateKeys = [
    "verse.feed.recent", "verse.messaging.summary", "verse.messaging.reply",
    "verse.activity.recent", "verse.boards.list", "verse.tracker.summary",
    "verse.thread.preview", "verse.watchlist.summary", "verse.art.recent",
    "verse.projects.list", "verse.discussions.recent", "verse.discovery.featured",
    "verse.spotlight.current",
  ];
  for (const key of gateKeys) {
    assert.ok(!A.isKnownCapability(key), `${key} is a data-source key and must not be a permission`);
  }
  for (const key of A.CAPABILITY_KEYS) {
    assert.equal(
      getCapability("aesthetics", key), "unavailable",
      `${key} is answered by the data-source gate — the two vocabularies have collided`,
    );
  }
});

test("[vocab] owner-exclusive and grantable partition the vocabulary", () => {
  assert.deepEqual(
    [...A.OWNER_EXCLUSIVE_CAPABILITIES, ...A.GRANTABLE_CAPABILITIES].sort(),
    [...A.CAPABILITY_KEYS].sort(),
  );
  assert.deepEqual(
    A.OWNER_EXCLUSIVE_CAPABILITIES.filter((k) => A.GRANTABLE_CAPABILITIES.includes(k)), [],
  );
});

test("[vocab] every owner-exclusive capability names a backend that gates on owner_user_id", () => {
  for (const key of A.OWNER_EXCLUSIVE_CAPABILITIES) {
    assert.match(
      A.CAPABILITY_DESCRIPTORS[key].authority,
      /owner_user_id|_requireVerseOwner|canonical owner/i,
      `${key} claims owner-exclusive but names no canonical-owner authority`,
    );
  }
});

// ── §2 Role aliases ─────────────────────────────────────────────────────────

test("[roles] the canonical vocabulary is exactly the set the platform can write", () => {
  assert.deepEqual(A.VERSE_ROLE_KEYS, ["owner", "mod", "member", "guest"]);
});

test("[roles] `moderator` is the one alias; every withdrawn spelling resolves to NOTHING", () => {
  assert.equal(A.resolveRoleAlias("moderator"), "mod");
  assert.equal(A.resolveRoleAlias("MODERATOR"), "mod");
  assert.equal(A.resolveRoleAlias("  Mod  "), "mod");
  for (const spelling of A.WITHDRAWN_ROLE_SPELLINGS) {
    assert.equal(A.resolveRoleAlias(spelling), null, `${spelling} still resolves`);
  }
});

test("[roles] an unrecognised string with an ACTIVE membership has STANDING but no GRADE", () => {
  // The distinction the certification matrix forced. An active `host` row is a
  // real membership, so the three backends that key on MEMBERSHIP still answer
  // yes; it carries no recognised grade, so everything role-derived answers no.
  //
  // Promoting it to `member` instead would re-open a divergence with the
  // DATABASE: `assert_channel_hub_attachment_write_authority` recognises
  // owner/mod/member and refuses everything else, so an active `host` cannot
  // write to chat no matter what any JavaScript layer decides.
  const host = active("host");
  assert.equal(host.role, "guest", "no grade");
  assert.equal(host.hasStanding, true, "but a real membership");
  assert.equal(host.isInsider, true);
  assert.deepEqual(
    A.resolveActorCapabilities(host),
    [CAP.MEMBERS_VIEW, CAP.MODERATION_REPORT, CAP.RESOURCES_VIEW].sort(),
  );
  assert.equal(A.can(host, CAP.RESOURCES_MANAGE), false, "no manager grade");
  assert.equal(A.can(host, CAP.CHAT_WRITE), false, "chat is grade-derived; the DB agrees");
  assert.equal(normalizeChannelHubRole({ membershipRole: "host", isOwner: false }), null);
  // And the backend that keys on membership agrees with the standing half.
  assert.equal(
    perms.normalizeContext({ userId: 8, ownerUserId: 7, membership: { role: "host", status: "active", user_id: 8 } }).isMember,
    true,
  );
});

test("[roles] standing requires an ACTIVE row — an inactive one is an outsider", () => {
  const left = actor({ viewerUserId: 8, ownerUserId: 7, membershipRole: "member", membershipStatus: "left" });
  assert.equal(left.hasStanding, false);
  assert.equal(left.isInsider, false);
  assert.deepEqual(A.resolveActorCapabilities(left), []);
});

test("[roles] an absent role no longer defaults to member — it fails closed", () => {
  const missing = actor({});
  assert.equal(missing.role, "guest");
  assert.equal(A.UNRESOLVED_ROLE, "guest");
  assert.equal(A.can(missing, CAP.MEMBERS_VIEW), false);
});

test("[roles] a membership row that merely CLAIMS owner is demoted once ownership is DISPROVEN", () => {
  const impostor = actor({ viewerUserId: 8, ownerUserId: 7, membershipRole: "owner", membershipStatus: "active" });
  assert.equal(impostor.role, "member");
  assert.equal(A.can(impostor, CAP.ROOMS_MANAGE), false);
});

test("[roles] ownership UNKNOWN is not ownership DISPROVEN", () => {
  // A caller that has not resolved both ids (a legacy provider, a fixture) must
  // not have an owner's panel removed on the strength of a fact it does not have.
  const unknown = actor({ role: "owner" });
  assert.equal(unknown.ownershipKnown, false);
  assert.equal(unknown.role, "owner");
  assert.equal(A.can(unknown, CAP.ROOMS_MANAGE), true);
  assert.equal(OWNER.ownershipKnown, true);
});

// ── §3 Roles as bundles ─────────────────────────────────────────────────────

test("[bundles] built-in roles are bundles — every canonical role has one", () => {
  for (const role of A.VERSE_ROLE_KEYS) {
    assert.ok(Array.isArray(A.BUILT_IN_ROLE_BUNDLES[role]), `${role} has no bundle`);
  }
  assert.deepEqual([...A.BUILT_IN_ROLE_BUNDLES.owner].sort(), [...A.CAPABILITY_KEYS].sort());
  assert.deepEqual(A.BUILT_IN_ROLE_BUNDLES.guest, []);
});

test("[bundles] built-in and custom roles resolve through the SAME path", () => {
  assert.deepEqual(A.bundleForRole(MOD), A.BUILT_IN_ROLE_BUNDLES.mod);
  const custom = actor({
    viewerUserId: 8, ownerUserId: 7, membershipRole: "librarian", membershipStatus: "active",
    customRoles: [{ id: "librarian", label: "Librarian", capabilities: [CAP.RESOURCES_VIEW, CAP.RESOURCES_MANAGE] }],
  });
  assert.deepEqual(A.bundleForRole(custom), [CAP.RESOURCES_MANAGE, CAP.RESOURCES_VIEW]);
});

test("[bundles] no non-owner bundle carries an owner-exclusive capability", () => {
  for (const role of ["mod", "member", "guest"]) {
    for (const key of A.BUILT_IN_ROLE_BUNDLES[role]) {
      assert.ok(!A.CAPABILITY_DESCRIPTORS[key].ownerExclusive, `${role} carries owner-exclusive ${key}`);
    }
  }
});

test("[bundles] member ⊂ mod ⊂ owner — the built-ins are strictly nested", () => {
  for (const key of A.BUILT_IN_ROLE_BUNDLES.member) {
    assert.ok(A.BUILT_IN_ROLE_BUNDLES.mod.includes(key), `mod is missing member's ${key}`);
  }
  for (const key of A.BUILT_IN_ROLE_BUNDLES.mod) {
    assert.ok(A.BUILT_IN_ROLE_BUNDLES.owner.includes(key), `owner is missing mod's ${key}`);
  }
});

// ── §4 Canonical ownership ──────────────────────────────────────────────────

test("[H17] an owner whose membership row is ABSENT keeps their panel", () => {
  assert.equal(OWNER_DRIFTED.role, "owner");
  assert.equal(OWNER_DRIFTED.isCanonicalOwner, true);
  assert.equal(OWNER_DRIFTED.membershipState, "absent");
  assert.equal(OWNER_DRIFTED.isInsider, true);
  for (const key of [CAP.ROOMS_MANAGE, CAP.ACCESS_MANAGE, CAP.SETTINGS_MANAGE, CAP.MEMBERS_BAN, CAP.MEMBERS_ASSIGN_ROLE, CAP.CONTENT_PUBLISH]) {
    assert.equal(A.can(OWNER_DRIFTED, key), true, `${key} was lost to drift`);
  }
});

test("[H17] an owner whose membership row is INACTIVE is the same case", () => {
  const inactive = actor({ viewerUserId: 7, ownerUserId: 7, membershipRole: "owner", membershipStatus: "left" });
  assert.equal(inactive.role, "owner");
  assert.equal(inactive.membershipActive, false);
  assert.equal(A.can(inactive, CAP.ROOMS_MANAGE), true);
  assert.equal(A.can(inactive, CAP.RESOURCES_MANAGE), false);
});

test("[H17] synthesis is NOT a bypass — the five active-membership capabilities stay denied", () => {
  // §3.2's warning, answered: report any case where synthesising ownership would
  // grant what a backend still refuses. These five are exactly those cases, and
  // each is denied with a reason rather than enabled and then 403'd.
  const gated = A.CAPABILITY_KEYS.filter((k) => A.CAPABILITY_DESCRIPTORS[k].requiresActiveMembership);
  assert.deepEqual(gated, [
    CAP.CHAT_WRITE, CAP.DESIGN_MANAGE, CAP.RECIPE_CONFIGURE, CAP.RESOURCES_MANAGE, CAP.RESOURCES_VIEW,
  ].sort());
  for (const key of gated) {
    const decision = A.authorize(OWNER_DRIFTED, key);
    assert.equal(decision.allowed, false, `${key} was granted to a drifted owner`);
    assert.equal(decision.reason, A.AUTHORITY_REASON.ACTIVE_MEMBERSHIP_REQUIRED, key);
    assert.ok(A.denialMessage(decision), `${key} denial has no user-facing message`);
  }
});

test("[H17] and the backends those five name still refuse a drifted owner — no new divergence", () => {
  // Asserted against the REAL evaluators, not against the declaration.
  assert.equal(perms.canManageResource({ membership: null, userId: 7 }), false);
  assert.equal(perms.canCreateResource({ membership: null, userId: 7 }), false);
  for (const fn of [canManagePrompts, canManageCadence, canManageHearth, canSetMood, canModerateTrace]) {
    assert.equal(fn(null), false, `${fn.name} accepted an absent membership`);
    assert.equal(fn({ role: "owner", status: "left" }), false, `${fn.name} accepted an inactive membership`);
  }
});

// ── §5 Tiering ──────────────────────────────────────────────────────────────

test("[H17] the strictest case: canonical owner + ACTIVE MEMBER row still cannot open the Studio", () => {
  // Design Studio requires an active membership whose role is `owner`, not
  // merely canonical ownership plus any active row. Synthesising ownership must
  // not quietly satisfy a condition the service would still refuse — which is
  // the inverse of H17 and the one case where synthesis would have widened.
  const ownerWithMemberRow = actor({
    viewerUserId: 7, ownerUserId: 7, membershipRole: "member", membershipStatus: "active",
  });
  assert.equal(ownerWithMemberRow.role, "owner");
  assert.equal(ownerWithMemberRow.membershipRole, "member");
  const decision = A.authorize(ownerWithMemberRow, CAP.DESIGN_MANAGE);
  assert.equal(decision.allowed, false);
  assert.equal(decision.reason, A.AUTHORITY_REASON.OWNER_MEMBERSHIP_REQUIRED);
  assert.ok(A.denialMessage(decision));
  // Everything else an owner may do is untouched by the stricter condition.
  assert.equal(A.can(ownerWithMemberRow, CAP.ROOMS_MANAGE), true);
  assert.equal(A.can(ownerWithMemberRow, CAP.RESOURCES_MANAGE), true);
  // And exactly one capability carries it.
  assert.deepEqual(
    A.CAPABILITY_KEYS.filter((k) => A.CAPABILITY_DESCRIPTORS[k].requiresOwnerMembership),
    [CAP.DESIGN_MANAGE],
  );
});

test("[tier] three states, and the boundary is INSIDER-ness", () => {
  assert.equal(A.capabilityState(OWNER, CAP.ROOMS_MANAGE), "emitted-enabled");
  assert.equal(A.capabilityState(MEMBER, CAP.ROOMS_MANAGE), "emitted-disabled");
  assert.equal(A.capabilityState(OUTSIDER, CAP.ROOMS_MANAGE), "not-emitted");
  assert.equal(A.capabilityState(OWNER_DRIFTED, CAP.RESOURCES_MANAGE), "emitted-disabled");
});

test("[tier] a disabled state always carries a reason a person can read", () => {
  for (const who of [MEMBER, MOD, OWNER_DRIFTED]) {
    for (const key of A.CAPABILITY_KEYS) {
      const decision = A.authorize(who, key);
      if (decision.allowed) continue;
      assert.ok(A.denialMessage(decision), `${who.role}/${key} denies with no message`);
    }
  }
});

test("[tier] an unknown capability is refused, not waved through", () => {
  const decision = A.authorize(OWNER, "verse.nonexistent.thing");
  assert.equal(decision.allowed, false);
  assert.equal(decision.reason, A.AUTHORITY_REASON.UNKNOWN_CAPABILITY);
});

// ── §6 Custom roles ─────────────────────────────────────────────────────────

test("[custom] a well-formed bundle is accepted and grants exactly what it names", () => {
  const { roles, rejected } = A.normalizeCustomRoles([
    { id: "librarian", label: "Librarian", capabilities: [CAP.RESOURCES_VIEW, CAP.RESOURCES_MANAGE] },
  ]);
  assert.deepEqual(rejected, []);
  assert.equal(roles.length, 1);
  assert.deepEqual(roles[0].capabilities, [CAP.RESOURCES_MANAGE, CAP.RESOURCES_VIEW]);
});

test("[custom] an owner-exclusive capability is refused AT DEFINITION, not at use", () => {
  // A bundle that claimed one would render an enabled row the backend refuses —
  // the exact defect this phase exists to close, rebuilt one layer up.
  for (const key of A.OWNER_EXCLUSIVE_CAPABILITIES) {
    const { roles, rejected } = A.normalizeCustomRoles([{ id: "deputy", label: "Deputy", capabilities: [key] }]);
    assert.deepEqual(roles, [], `${key} was accepted into a custom bundle`);
    assert.equal(rejected[0].reason, A.CUSTOM_ROLE_REJECTION.OWNER_EXCLUSIVE);
  }
});

test("[custom] every canonical role, alias and withdrawn spelling is a RESERVED id", () => {
  for (const id of A.RESERVED_ROLE_IDS) {
    const { roles, rejected } = A.normalizeCustomRoles([{ id, label: "x", capabilities: [CAP.MEMBERS_VIEW] }]);
    assert.deepEqual(roles, [], `${id} was accepted as a custom role id`);
    // `co-host` is refused one step earlier, by the id regex the DATABASE also
    // applies — two independent refusals of the same resurrection.
    assert.ok(
      [A.CUSTOM_ROLE_REJECTION.RESERVED_ID, A.CUSTOM_ROLE_REJECTION.INVALID_ID].includes(rejected[0].reason),
      `${id} rejected for the wrong reason: ${rejected[0].reason}`,
    );
  }
  for (const spelling of A.WITHDRAWN_ROLE_SPELLINGS) {
    assert.ok(A.RESERVED_ROLE_IDS.includes(spelling), `${spelling} could be resurrected as a custom role`);
  }
});

test("[custom] an id the DATABASE could not store cannot be defined", () => {
  // `ensure_self_verse_identity_v1` and `mutate_self_verse_membership_v1` both
  // validate the role against ^[a-z][a-z0-9_]{0,31}$. A custom role whose id
  // fails that regex could be defined and never held.
  for (const id of ["co-host", "1st", "", "x".repeat(33), "with space"]) {
    const { roles, rejected } = A.normalizeCustomRoles([{ id, label: "x", capabilities: [CAP.MEMBERS_VIEW] }]);
    assert.deepEqual(roles, [], `${JSON.stringify(id)} was accepted`);
    assert.equal(rejected[0].reason, A.CUSTOM_ROLE_REJECTION.INVALID_ID, JSON.stringify(id));
  }
  assert.match("librarian", A.CUSTOM_ROLE_ID_PATTERN);
  // Case is normalised the way the identity RPC normalises it — `lower(btrim(...))`
  // — so `Librarian` is the same role as `librarian` rather than a second one.
  assert.equal(A.normalizeCustomRoles([{ id: "Librarian", capabilities: [CAP.MEMBERS_VIEW] }]).roles[0].id, "librarian");
});

test("[custom] an empty, duplicated, or over-limit bundle is rejected with its own reason", () => {
  assert.equal(A.normalizeCustomRoles([{ id: "empty", capabilities: [] }]).rejected[0].reason, A.CUSTOM_ROLE_REJECTION.EMPTY_BUNDLE);
  assert.equal(A.normalizeCustomRoles([{ id: "unknown", capabilities: ["verse.made.up"] }]).rejected[0].reason, A.CUSTOM_ROLE_REJECTION.UNKNOWN_CAPABILITY);
  const dup = A.normalizeCustomRoles([
    { id: "a", capabilities: [CAP.MEMBERS_VIEW] },
    { id: "a", capabilities: [CAP.RESOURCES_VIEW] },
  ]);
  assert.equal(dup.roles.length, 1);
  assert.equal(dup.rejected[0].reason, A.CUSTOM_ROLE_REJECTION.DUPLICATE_ID);
  const many = Array.from({ length: A.CUSTOM_ROLE_LIMIT + 2 }, (_, i) => ({ id: `r${i}`, capabilities: [CAP.MEMBERS_VIEW] }));
  const over = A.normalizeCustomRoles(many);
  assert.equal(over.roles.length, A.CUSTOM_ROLE_LIMIT);
  assert.equal(over.rejected[0].reason, A.CUSTOM_ROLE_REJECTION.OVER_LIMIT);
});

test("[custom] a role that is DELETED or EDITED away resolves to guest, never to its old grants", () => {
  // Edit/delete semantics: a member holding a role the governance block no longer
  // defines is an actor with an unrecognised role, which fails closed. Nothing is
  // cached and nothing is grandfathered.
  const held = { viewerUserId: 8, ownerUserId: 7, membershipRole: "librarian", membershipStatus: "active" };
  const withRole = actor({ ...held, customRoles: [{ id: "librarian", capabilities: [CAP.RESOURCES_MANAGE] }] });
  assert.equal(A.can(withRole, CAP.RESOURCES_MANAGE), true);

  const deleted = actor({ ...held, customRoles: [] });
  assert.equal(deleted.role, "guest", "the grade is gone");
  assert.equal(A.can(deleted, CAP.RESOURCES_MANAGE), false, "and nothing it granted survives");
  // Their MEMBERSHIP is untouched by an owner editing a role definition, so the
  // capabilities an active membership confers on its own remain. Revoking those
  // would eject a member from the Verse as a side effect of an unrelated edit.
  assert.deepEqual(
    A.resolveActorCapabilities(deleted),
    [CAP.MEMBERS_VIEW, CAP.MODERATION_REPORT, CAP.RESOURCES_VIEW].sort(),
  );

  const narrowed = actor({ ...held, customRoles: [{ id: "librarian", capabilities: [CAP.RESOURCES_VIEW] }] });
  assert.equal(A.can(narrowed, CAP.RESOURCES_MANAGE), false);
  assert.equal(A.can(narrowed, CAP.RESOURCES_VIEW), true);
});

test("[custom] a custom role is inert without an ACTIVE membership", () => {
  const inactive = actor({
    viewerUserId: 8, ownerUserId: 7, membershipRole: "librarian", membershipStatus: "banned",
    customRoles: [{ id: "librarian", capabilities: [CAP.RESOURCES_MANAGE] }],
  });
  assert.equal(inactive.role, "guest");
});

test("[custom] the storage shape reads from an EXISTING jsonb column — no migration", () => {
  // `verses.governance` is already normalised by verseGovernance.js and already
  // patched through an owner-gated route, so custom roles need no new table,
  // column, RPC or endpoint. Resolution accepts the column shape directly.
  const governance = { ads: "never", roles: [{ id: "librarian", label: "Librarian", capabilities: [CAP.RESOURCES_VIEW] }] };
  assert.equal(A.normalizeCustomRoles(governance).roles.length, 1);
  assert.deepEqual(A.normalizeCustomRoles(null).roles, []);
  assert.deepEqual(A.normalizeCustomRoles({ }).roles, []);
  assert.deepEqual(A.normalizeCustomRoles("nonsense").roles, []);
});

// ── §7 The equivalence table ────────────────────────────────────────────────
// Every role input, every layer, one answer. Each row states what the layer
// grants; a layer that disagrees with the shared authority fails HERE.

const EQUIVALENCE = [
  // role input      canonical  resourceManager  chatRole   recipeConfigure  moderationReview
  // A membership row that SAYS `owner` for someone who is not the canonical
  // owner. Demoted, because `verses.owner_user_id` disproves the claim — the
  // same invariant `moderateChannelHubMember`'s owner-untouchable guard applies.
  // The real canonical owner is asserted separately below, above the table.
  //
  // `chatRole` is `null` rather than `"member"` here, and that is a RESIDUAL
  // divergence recorded rather than papered over: the database function
  // `assert_channel_hub_attachment_write_authority` grants nothing to a row that
  // claims `owner` without matching `verses.owner_user_id`, and closing the gap
  // would mean widening the JS past a floor only a migration can move. Incidence
  // is zero — no live membership row is a non-canonical `owner`.
  ["owner",          "member",  false,           null,      false,           false,  /* blind */ true],
  ["mod",            "mod",     true,            "mod",     true,            true],
  ["moderator",      "mod",     true,            "mod",     true,            true],
  ["member",         "member",  false,           "member",  false,           false],
  ["admin",          "guest",   false,           null,      false,           false],
  ["cohost",         "guest",   false,           null,      false,           false],
  ["co_host",        "guest",   false,           null,      false,           false],
  ["co-host",        "guest",   false,           null,      false,           false],
  ["host",           "guest",   false,           null,      false,           false],
  ["steward",        "guest",   false,           null,      false,           false],
  ["guest",          "guest",   false,           null,      false,           false],
  ["visitor",        "guest",   false,           null,      false,           false],
  ["curator_emeritus", "guest", false,           null,      false,           false],
  [null,             "guest",   false,           null,      false,           false],
];

// The seventh element is the answer a layer that CANNOT SEE `verses.owner_user_id`
// gives. It differs from the sixth on exactly one row — a membership that claims
// `owner` for someone who is not the canonical owner — and it is stated rather
// than smoothed over, because the five retired-recipe policies are handed an
// `instance.membership` and nothing else. Threading the verse's owner id through
// five creation-retired services would be a change to recipes Decision 6 has not
// yet been taken on, for a case with zero live incidence: `set_role` writes
// `member` and `mod` only, and no live membership row is a non-canonical `owner`.
for (const [input, canonical, resourceManager, chatRole, recipeConfigure, moderationReview, blind] of EQUIVALENCE) {
  const recipeConfigureBlind = blind === undefined ? recipeConfigure : blind;
  test(`[equivalence] ${JSON.stringify(input)} → every layer answers the same`, () => {
    const who = actor({ viewerUserId: 8, ownerUserId: 7, membershipRole: input, membershipStatus: input == null ? undefined : "active" });
    assert.equal(who.role, canonical, "shared authority");

    // Resource Core (server) and the panel's resource provider (client). Resource
    // Core is passed the membership alone — it has no canonical-owner fallback,
    // which is precisely why a row claiming `owner` is not a manager there either.
    // The evaluator is given the SAME ownership facts every other layer gets —
    // `verseResourceService.loadContext` now supplies `ownerUserId` from the verse
    // row it already loads. Comparing layers on different inputs would prove
    // nothing.
    assert.equal(
      perms.canManageResource({
        userId: 8, ownerUserId: 7,
        membership: input == null ? null : { role: input, status: "active", subaccount_id: 1, user_id: 8 },
      }),
      resourceManager, "verseResourcePermissions",
    );
    assert.equal(A.can(who, CAP.RESOURCES_MANAGE), resourceManager, "shared authority resources.manage");

    // Channel Hub chat authority — and, by construction, the database function
    // that mirrors it statement for statement.
    assert.equal(normalizeChannelHubRole({ membershipRole: input, isOwner: false }), chatRole, "channelHubChatAuthority");

    // The five retired-recipe policies, which were five copies of one array.
    const membership = input == null ? null : { role: input, status: "active" };
    for (const fn of [canManagePrompts, canManageCadence, canManageHearth, canSetMood, canModerateTrace]) {
      assert.equal(fn(membership), recipeConfigureBlind, fn.name);
    }
    assert.equal(A.can(who, CAP.RECIPE_CONFIGURE), recipeConfigure, "shared authority recipe.configure");

    assert.equal(A.can(who, CAP.MODERATION_REVIEW), moderationReview, "shared authority moderation.review");
  });
}

test("[equivalence] the CANONICAL owner is above the table — every layer promotes them", () => {
  assert.equal(OWNER.role, "owner");
  assert.equal(normalizeChannelHubRole({ membershipRole: "owner", isOwner: true }), "owner");
  assert.equal(perms.canManageResource({ membership: { role: "owner", status: "active", subaccount_id: 1 } }), true);
  assert.equal(canManagePrompts({ role: "owner", status: "active" }), true);
});

// ── §8 The divergences, each failing without its repair ─────────────────────

test("[divergence] the 35-row resource over-grant is closed at BOTH ends", () => {
  // The row the exit test names. Before: the panel emitted it ENABLED for
  // `co-host`, `host` and `steward`; `RESOURCE_MANAGER_ROLES` never contained
  // them; the server answered 403.
  // The panel is given the SAME ownership facts the server has —
  // `commandPanelBlock` supplies them from `verseRuntime.userId` and
  // `verse.owner_user_id`. Comparing the two sides on different inputs would
  // prove nothing about whether their RULES agree. `viewerUserId` is 7 only for
  // the real canonical owner.
  const build = (role, viewerUserId = 8) => getVerseCommands({
    manifest: { recipe: { key: "channel_hub" }, isSelfVerse: true, runtime: { blockMode: "self_verse", commandPanel: { enabled: true, capabilities: {} } } },
    rawPayload: { verse: {} }, verseId: 1, role,
    viewerUserId, ownerUserId: 7,
    membership: role == null ? null : { role, status: "active" },
  });
  const MANAGEMENT = ["resources:add", "resources:add-link", "resources:add-text", "resources:upload-public-file", "resources:import-pack"];
  for (const role of ["co-host", "host", "steward", "admin", "cohost", "co_host"]) {
    const rows = build(role);
    for (const id of MANAGEMENT) {
      const row = rows.find((c) => c.id === id);
      // Rendered DISABLED with a reason rather than removed: the row belongs to
      // an active membership, so the viewer is inside the Verse and the panel's
      // idiom is to show them what they cannot do. What must never recur is the
      // row rendering ENABLED and the server answering 403.
      assert.notEqual(row?.enabled, true, `${role} can still run ${id}`);
      if (row) assert.ok(row.disabledReason, `${role}/${id} is disabled with no reason`);
    }
    assert.equal(
      perms.canManageResource({ userId: 8, ownerUserId: 7, membership: { role, status: "active", subaccount_id: 1, user_id: 8 } }), false,
      `${role} is still a manager on the server`,
    );
  }
  for (const id of MANAGEMENT) {
    assert.equal(build("mod").find((c) => c.id === id)?.enabled, true, `mod lost ${id}`);
    assert.equal(build("owner", 7).find((c) => c.id === id)?.enabled, true, `owner lost ${id}`);
  }
});

test("[divergence] the panel's answer for a gated row IS the server's answer, for every role", () => {
  // The exit test, stated generally: for every role input, what the panel renders
  // for the resource-management rows and what the server would honour agree.
  // The panel is given the SAME ownership facts the server has —
  // `commandPanelBlock` supplies them from `verseRuntime.userId` and
  // `verse.owner_user_id`. Comparing the two sides on different inputs would
  // prove nothing about whether their RULES agree. `viewerUserId` is 7 only for
  // the real canonical owner.
  const build = (role, viewerUserId = 8) => getVerseCommands({
    manifest: { recipe: { key: "channel_hub" }, isSelfVerse: true, runtime: { blockMode: "self_verse", commandPanel: { enabled: true, capabilities: {} } } },
    rawPayload: { verse: {} }, verseId: 1, role,
    viewerUserId, ownerUserId: 7,
    membership: role == null ? null : { role, status: "active" },
  });
  for (const [input] of EQUIVALENCE) {
    const row = build(input).find((c) => c.id === "resources:add");
    const serverWouldAllow = perms.canManageResource(
      input == null
        ? { membership: null, userId: 8, ownerUserId: 7 }
        : { userId: 8, ownerUserId: 7, membership: { role: input, status: "active", subaccount_id: 1, user_id: 8 } },
    );
    const panelSaysRunnable = row?.enabled === true;
    assert.equal(
      panelSaysRunnable, serverWouldAllow,
      `role ${JSON.stringify(input)}: panel says ${panelSaysRunnable}, server says ${serverWouldAllow}`,
    );
  }
});

test("[divergence] a panel context WITHOUT the ownership facts is a legacy shape, and says so", () => {
  // Not every caller has been converted, and the model must degrade honestly
  // rather than silently. With no ids the actor records `ownershipKnown: false`
  // and an `owner` claim stands, which is exactly the pre-Phase-1 behaviour; the
  // backend is still terminal, so the worst outcome is the one that already
  // existed. `commandPanelBlock`, `verseNav`, the Members section, the Resources
  // section and the action sheets all supply the ids.
  const legacy = actor({ role: "owner" });
  assert.equal(legacy.ownershipKnown, false);
  const known = actor({ viewerUserId: 8, ownerUserId: 7, membershipRole: "owner", membershipStatus: "active" });
  assert.equal(known.ownershipKnown, true);
  assert.equal(known.role, "member");
});

test("[divergence] a `requiredRole: member` row no longer runs for someone with NO membership", () => {
  // Before this phase an absent or unrecognised role resolved to rank 1, which
  // is `member`, so a `requiredRole: member` row rendered ENABLED for a viewer
  // with no membership at all. Two rows were affected and both now fail closed.
  assert.equal(A.authorizeRequiredRole(OUTSIDER, "member").allowed, false);
  assert.equal(A.authorizeRequiredRole(actor({}), "member").allowed, false);
  assert.equal(A.authorizeRequiredRole(MEMBER, "member").allowed, true);
  // An ACTIVE membership with an unrecognised grade is still a member, and the
  // members-only row is a membership gate rather than a grade gate.
  const unknownGrade = actor({ membershipRole: "curator_emeritus", membershipStatus: "active" });
  assert.equal(A.authorizeRequiredRole(unknownGrade, "member").allowed, true);
  assert.equal(A.authorizeRequiredRole(unknownGrade, "mod").allowed, false);
});

test("[divergence] an UNRECOGNISED requiredRole fails closed rather than by arithmetic accident", () => {
  assert.equal(A.authorizeRequiredRole(MEMBER, "archivist").allowed, false);
  assert.equal(A.authorizeRequiredRole(MOD, "archivist").allowed, false);
  assert.equal(A.authorizeRequiredRole(OWNER, "archivist").allowed, true);
  assert.equal(A.authorizeRequiredRole(MEMBER, null).allowed, true, "an ungated row stays ungated");
});

for (const line of failures) process.stderr.write(`  ${line}\n`);
process.stdout.write(`Verse authority contract (Phase 1) — ${passed}/${passed + failures.length} passed\n`);
if (failures.length) process.exit(1);
