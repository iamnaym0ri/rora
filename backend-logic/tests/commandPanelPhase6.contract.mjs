// COMMAND PANEL V2 — Phase 6 contract: controls.
//
// THE RULE THIS SUITE EXISTS TO ENFORCE, from the phase brief:
//
//   > A control that records intent without enforcing it is worse than no
//   > control, because it reports success.
//
// Two controls have already shipped in this space as storage with no reader —
// `metadata.muted_until` (written, read by nothing) and `slow_mode_seconds`
// (serialized, writable by nothing) — and BOTH had passing tests certifying the
// value was stored. So the shape of a test here matters as much as its subject:
//
//   A TEST THAT ASSERTS A RESTRICTION WAS SAVED IS THE DEFECT.
//   THE TEST MUST ATTEMPT THE THING AND BE REFUSED.
//
// Everything below drives the REAL modules — the real shared authority on both
// sides of the HTTP boundary, the real `createChannelHubChatAuthority`, the real
// governance normaliser, the real resource permission evaluator, the real recipe
// policies — never a restatement of what they are supposed to do.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  BUILT_IN_ROLE_BUNDLES,
  CAPABILITY_KEYS,
  CUSTOM_ROLE_BASE_GRADE,
  CUSTOM_ROLE_METADATA_KEY,
  CUSTOM_ROLE_REJECTION,
  GRANTABLE_CAPABILITIES,
  OPERATIONAL_CAPABILITIES,
  OWNER_EXCLUSIVE_CAPABILITIES,
  PANEL_TIER,
  VERSE_CAPABILITY,
  VERSE_ROLE,
  can,
  launcherLabelForTier,
  normalizeCustomRoles,
  readCustomRoleId,
  resolveActorCapabilities,
  resolvePanelTier,
  resolveRoleAssignment,
  resolveVerseActor,
} from "../verseArch/authority/verseAuthority.js";
import {
  CHAT_AUTHORITY_CODES,
  createChannelHubChatAuthority,
} from "../verseArch/services/channelHubChatAuthority.js";
import { mergeVerseGovernance, normalizeVerseGovernance } from "../verseArch/verseGovernance.js";
import { canManageResource, normalizeContext } from "../verseArch/resources/verseResourcePermissions.js";
import { canManagePrompts } from "../verseArch/promptEngine/promptEnginePolicy.js";
import { canManageCadence } from "../verseArch/openHoursCadence/cadencePolicy.js";
import { canManageHearth } from "../verseArch/hearthGA/hearthGAPolicy.js";
import { canSetMood } from "../verseArch/ambientRoomState/ambientRoomStatePolicy.js";
import { canModerateTrace } from "../verseArch/presenceTrace/presenceTracePolicy.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../..");
const client = await import(pathToFileURL(resolve(REPO_ROOT, "rora-frontend/src/commands/verseAuthority.js")).href);
const confirmation = await import(pathToFileURL(resolve(REPO_ROOT, "rora-frontend/src/commands/commandConfirmation.js")).href);
const panelContract = await import(pathToFileURL(resolve(REPO_ROOT, "rora-frontend/src/commands/commandPanelContract.js")).href);

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
  } catch (error) {
    failures.push(`${name}\n    ${error.message}`);
  }
}

// ── The Verse under test ─────────────────────────────────────────────────────
// `librarian` is a realistic first custom role: it manages the library and does
// NOT carry `verse.chat.write`, which is the case the enforcement hook exists
// for. `greeter` carries chat and nothing else operational.
const ROLES = [
  { id: "librarian", label: "Librarian", capabilities: ["verse.resources.view", "verse.resources.manage"] },
  { id: "greeter", label: "Greeter", capabilities: ["verse.chat.write", "verse.members.view"] },
  { id: "curator", label: "Curator", capabilities: ["verse.recipe.configure", "verse.chat.write"] },
];

function membership({ role = CUSTOM_ROLE_BASE_GRADE, customRole = null, status = "active", extra = {} } = {}) {
  return {
    id: 7, verse_id: 1, user_id: 11, role, status, subaccount_id: 111,
    metadata: { ...(customRole ? { [CUSTOM_ROLE_METADATA_KEY]: customRole } : {}), ...extra },
  };
}

function actorFor(opts = {}) {
  return resolveVerseActor({
    viewerUserId: 11,
    ownerUserId: 10,
    membership: membership(opts),
    customRoles: ROLES,
  });
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. THE MODEL — a custom role's holder gets EXACTLY what its bundle names.
// ═════════════════════════════════════════════════════════════════════════════

await test("[model] a custom role holder's capabilities are exactly the bundle plus what standing alone confers", () => {
  const actor = actorFor({ customRole: "librarian" });
  assert.equal(actor.role, "librarian");
  assert.equal(actor.customRoleId, "librarian");
  assert.equal(actor.roleIsCustom, true);

  const standing = CAPABILITY_KEYS.filter((key) => actorFor({ customRole: "nonexistent_role" })
    && can(resolveVerseActor({ viewerUserId: 11, ownerUserId: 10, membership: membership({ role: "unrecognised_grade" }), customRoles: [] }), key));
  const held = new Set(resolveActorCapabilities(actor));
  const expected = new Set([...ROLES[0].capabilities, ...standing]);
  assert.deepEqual([...held].sort(), [...expected].sort(),
    `held=${[...held].sort().join(",")} expected=${[...expected].sort().join(",")}`);
});

await test("[model] the bundle's OMISSIONS are real: a librarian does not hold verse.chat.write", () => {
  assert.equal(can(actorFor({ customRole: "librarian" }), VERSE_CAPABILITY.CHAT_WRITE), false);
  assert.equal(can(actorFor({ customRole: "greeter" }), VERSE_CAPABILITY.CHAT_WRITE), true);
  // ... and the plain member they otherwise are DOES hold it, so the omission is
  // the role's doing and not an accident of the fixture.
  assert.equal(can(actorFor({}), VERSE_CAPABILITY.CHAT_WRITE), true);
});

await test("[model] the membership ROW keeps a grade the database recognises", () => {
  const actor = actorFor({ customRole: "librarian" });
  // `membershipRole` is what the row itself declares. It must stay inside the
  // database's `owner | mod | member` vocabulary, because
  // `assert_channel_hub_attachment_write_authority` RAISES on anything else.
  assert.equal(actor.membershipRole, CUSTOM_ROLE_BASE_GRADE);
  assert.ok(Object.prototype.hasOwnProperty.call(BUILT_IN_ROLE_BUNDLES, actor.membershipRole));
});

await test("[model] an id naming a role this Verse has not defined grants nothing and is not believed", () => {
  const actor = actorFor({ customRole: "ghost_role" });
  assert.equal(actor.customRoleId, null);
  assert.equal(actor.role, CUSTOM_ROLE_BASE_GRADE, "an undefined id must fall back to the row's own grade");
  assert.equal(actor.hasStanding, true, "their membership is untouched");
});

await test("[model] an inactive membership makes a custom role inert", () => {
  const actor = actorFor({ customRole: "librarian", status: "left" });
  assert.equal(actor.hasStanding, false);
  assert.equal(actor.customRoleId, null);
  assert.deepEqual(resolveActorCapabilities(actor), []);
});

await test("[model] a canonical owner is never demoted into a custom role", () => {
  const owner = resolveVerseActor({
    viewerUserId: 10, ownerUserId: 10,
    membership: { ...membership({ role: "owner", customRole: "librarian" }), user_id: 10 },
    customRoles: ROLES,
  });
  assert.equal(owner.role, VERSE_ROLE.OWNER);
  assert.equal(owner.customRoleId, null);
  assert.equal(resolveActorCapabilities(owner).length, CAPABILITY_KEYS.length);
});

await test("[model] readCustomRoleId is total and never throws", () => {
  for (const input of [null, undefined, {}, { metadata: null }, { metadata: "x" }, { metadata: { custom_role: 5 } },
    { metadata: { custom_role: "  LIBRARIAN " } }, { metadata: { custom_role: "" } }]) {
    const out = readCustomRoleId(input);
    assert.ok(out === null || typeof out === "string");
  }
  assert.equal(readCustomRoleId({ metadata: { custom_role: "  LIBRARIAN " } }), "librarian");
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. DEFINITION — an owner-exclusive capability is refused where the owner sees it.
// ═════════════════════════════════════════════════════════════════════════════

await test("[definition] a bundle claiming an owner-exclusive capability is rejected, with its reason", () => {
  assert.ok(OWNER_EXCLUSIVE_CAPABILITIES.length >= 7);
  for (const key of OWNER_EXCLUSIVE_CAPABILITIES) {
    const out = normalizeCustomRoles([{ id: "boss", label: "Boss", capabilities: [key] }]);
    assert.equal(out.roles.length, 0, `${key} was accepted into a custom role`);
    assert.equal(out.rejected[0].reason, CUSTOM_ROLE_REJECTION.OWNER_EXCLUSIVE);
  }
});

await test("[definition] every rejection reason the authoring surface can receive has copy", async () => {
  const source = await import(pathToFileURL(resolve(REPO_ROOT, "rora-frontend/src/blocks/features/commandPanelMembersSection.jsx")).href)
    .then(() => null).catch(() => null);
  // The component cannot be imported under plain node (JSX), so the copy table
  // is read from source. A reason with no copy renders its raw code at a user.
  // VERSE-B6S2 CP03-FREEZE-04: the members split moved the authoring surface
  // into task pages and a shared governance module, so the copy is read from
  // all three. The demand is unchanged: one sentence per reason. A role save
  // refused with `rejectedRoles[].reason` otherwise shows only the server's
  // generic sentence (finding CP04-ROLES-COPY-01, android).
  const text = [
    "rora-frontend/src/blocks/features/commandPanelMembersSection.jsx",
    "rora-frontend/src/commands/memberGovernance.js",
    "rora-frontend/src/commands/pages/CommandRolesPage.jsx",
  ].map((file) => resolve(REPO_ROOT, file)).filter((file) => existsSync(file))
    .map((file) => readFileSync(file, "utf8")).join("\n");
  void source;
  const uncopied = Object.values(CUSTOM_ROLE_REJECTION).filter((reason) => !text.includes(`${reason}:`));
  assert.deepEqual(uncopied, [], `no owner-facing copy for rejection ${uncopied.map((r) => `"${r}"`).join(", ")}`);
});

await test("[definition] the read floor drops a bundle it cannot believe, and never throws", () => {
  const stored = normalizeVerseGovernance({
    roles: [
      { id: "librarian", label: "Librarian", capabilities: ["verse.resources.manage"] },
      { id: "boss", capabilities: ["verse.members.ban"] },
      { id: "CO-HOST", capabilities: ["verse.chat.write"] },
      "not an object",
      { id: "empty", capabilities: [] },
    ],
  });
  assert.deepEqual(stored.roles.map((r) => r.id), ["librarian"]);
  for (const junk of [null, undefined, {}, { roles: null }, { roles: "x" }, { roles: [null] }]) {
    assert.ok(Array.isArray(normalizeVerseGovernance(junk).roles));
  }
});

await test("[definition] a role list is REPLACED by a patch and PRESERVED by an unrelated one", () => {
  const current = { roles: [{ id: "librarian", capabilities: ["verse.resources.view"] }] };
  assert.deepEqual(mergeVerseGovernance(current, { moderation: { roraAssist: "on" } }).roles.map((r) => r.id), ["librarian"]);
  assert.deepEqual(mergeVerseGovernance(current, { roles: [] }).roles, []);
});

await test("[definition] the grantable catalogue excludes exactly the owner-exclusive capabilities", () => {
  assert.deepEqual(
    [...GRANTABLE_CAPABILITIES].sort(),
    CAPABILITY_KEYS.filter((k) => !OWNER_EXCLUSIVE_CAPABILITIES.includes(k)).sort(),
  );
  for (const key of OWNER_EXCLUSIVE_CAPABILITIES) {
    assert.ok(!GRANTABLE_CAPABILITIES.includes(key));
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. ASSIGNMENT — what `set_role` may be handed.
// ═════════════════════════════════════════════════════════════════════════════

await test("[assignment] built-ins and defined custom roles are assignable; everything else is refused", () => {
  assert.equal(resolveRoleAssignment({ roleId: "member", customRoles: ROLES }).kind, "built_in");
  assert.equal(resolveRoleAssignment({ roleId: "mod", customRoles: ROLES }).kind, "built_in");
  assert.equal(resolveRoleAssignment({ roleId: "librarian", customRoles: ROLES }).kind, "custom");

  assert.equal(resolveRoleAssignment({ roleId: "owner", customRoles: ROLES }).ok, false, "ownership is not assignable");
  assert.equal(resolveRoleAssignment({ roleId: "guest", customRoles: ROLES }).ok, false);
  assert.equal(resolveRoleAssignment({ roleId: "admin", customRoles: ROLES }).reason, CUSTOM_ROLE_REJECTION.RESERVED_ID);
  assert.equal(resolveRoleAssignment({ roleId: "librarian", customRoles: [] }).reason, CUSTOM_ROLE_REJECTION.UNKNOWN_ROLE);
  assert.equal(resolveRoleAssignment({ roleId: "", customRoles: ROLES }).ok, false);
  assert.equal(resolveRoleAssignment({ roleId: "co-host", customRoles: ROLES }).ok, false);
});

await test("[assignment] a custom assignment NEVER produces a grade the database would refuse", () => {
  const DB_VOCABULARY = new Set(["owner", "mod", "moderator", "member"]);
  for (const role of ROLES) {
    const out = resolveRoleAssignment({ roleId: role.id, customRoles: ROLES });
    assert.ok(out.ok);
    assert.ok(DB_VOCABULARY.has(out.grade),
      `assignment of "${role.id}" would write grade "${out.grade}", which assert_channel_hub_attachment_write_authority refuses`);
    assert.equal(out.customRoleId, role.id);
  }
});

await test("[assignment] every assignable custom id satisfies the DATABASE's own role regex", () => {
  // `mutate_self_verse_membership_v1` and `ensure_self_verse_identity_v1` both
  // validate against this exact pattern. An id that cannot be stored cannot be
  // defined — which is why the pattern is shared rather than restated.
  const DB_ROLE_REGEX = /^[a-z][a-z0-9_]{0,31}$/;
  for (const role of normalizeCustomRoles(ROLES).roles) {
    assert.ok(DB_ROLE_REGEX.test(role.id), `"${role.id}" cannot be stored`);
  }
  assert.equal(normalizeCustomRoles([{ id: "co-host", capabilities: ["verse.chat.write"] }]).roles.length, 0);
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. ENFORCEMENT — the exit gate. Attempt the restricted write and be refused.
// ═════════════════════════════════════════════════════════════════════════════

const world = {
  verse: { verse_id: 1, owner_user_id: 10, template_key: "aesthetic_club", status: "active", is_predefined: false,
    governance: { roles: ROLES } },
  room: { id: 101, verse_id: 1, is_private: false, status: "active", name: "main" },
  channel: { id: 1001, room_id: 101, verse_id: 1, slug: "general", status: "active",
    read_policy: "members", write_policy: "members", posting_mode: "free" },
};

function chatAuthorityFor(membershipRow) {
  return createChannelHubChatAuthority({
    model: {
      async fetchVerseById() { return world.verse; },
      async getVerseChannelById() { return world.channel; },
      async getVerseChannelByRoomAndSlug() { return world.channel; },
      async getVerseRoomById() { return world.room; },
      async fetchActiveMembership() { return membershipRow?.status === "active" ? membershipRow : null; },
      async isRoomMember() { return true; },
      async fetchSubAccountById({ subAccId }) { return { id: Number(subAccId), user_id: membershipRow.user_id, verse_id: 1 }; },
      async getVerseChatMessageById() { return null; },
    },
  });
}

async function attemptChat(membershipRow, action) {
  const resolve_ = chatAuthorityFor(membershipRow);
  try {
    await resolve_({
      requestVerseId: 1,
      actorUserId: membershipRow.user_id,
      channelId: 1001,
      action,
      requireChannel: true,
      senderSubaccountId: membershipRow.subaccount_id,
    });
    return { allowed: true, code: null };
  } catch (error) {
    return { allowed: false, code: error.code, status: error.httpStatus, message: error.message };
  }
}

await test("[EXIT GATE] a custom role that omits verse.chat.write ATTEMPTS the write and is REFUSED", async () => {
  const row = membership({ customRole: "librarian" });
  const attempt = await attemptChat(row, "write");
  assert.equal(attempt.allowed, false, "the librarian's post was accepted — the bundle's omission is storage with no reader");
  assert.equal(attempt.code, CHAT_AUTHORITY_CODES.ROLE_CANNOT_POST);
  assert.equal(attempt.status, 403);
  // Visible to the subject, and specific: not "access denied".
  assert.match(attempt.message, /role/i);
});

await test("[EXIT GATE] the same member can still READ — a role restriction silences, it does not eject", async () => {
  const row = membership({ customRole: "librarian" });
  assert.equal((await attemptChat(row, "read")).allowed, true);
  assert.equal((await attemptChat(row, "presence")).allowed, true);
  assert.equal((await attemptChat(row, "read_marker")).allowed, true);
});

await test("[EXIT GATE] a custom role that DOES carry verse.chat.write may post", async () => {
  assert.equal((await attemptChat(membership({ customRole: "greeter" }), "write")).allowed, true);
});

await test("[no regression] every role the platform can actually write behaves exactly as before", async () => {
  for (const role of ["member", "mod", "moderator"]) {
    const attempt = await attemptChat(membership({ role }), "write");
    assert.equal(attempt.allowed, true, `${role} lost the ability to post`);
  }
  const owner = { ...membership({ role: "owner" }), user_id: 10, subaccount_id: 110 };
  assert.equal((await attemptChat(owner, "write")).allowed, true);
});

await test("[no regression] the mute still refuses a write, and an expired mute still permits one", async () => {
  const future = new Date(Date.now() + 60_000).toISOString();
  const past = new Date(Date.now() - 60_000).toISOString();
  const muted = await attemptChat(membership({ extra: { muted_until: future } }), "write");
  assert.equal(muted.allowed, false);
  assert.equal(muted.code, CHAT_AUTHORITY_CODES.MUTED);
  assert.equal((await attemptChat(membership({ extra: { muted_until: past } }), "write")).allowed, true);
  // Fail-open on unparseable metadata is deliberate (Phase 0 §F1) and survives.
  assert.equal((await attemptChat(membership({ extra: { muted_until: "not a date" } }), "write")).allowed, true);
});

await test("[EXIT GATE] the mute is checked BEFORE the role, so a muted custom-role holder is told about the mute", async () => {
  const future = new Date(Date.now() + 60_000).toISOString();
  const attempt = await attemptChat(membership({ customRole: "librarian", extra: { muted_until: future } }), "write");
  assert.equal(attempt.code, CHAT_AUTHORITY_CODES.MUTED,
    "a temporary restriction must be reported ahead of a standing one — it is the one that will lift");
});

await test("[EXIT GATE] a custom role carrying verse.resources.manage is honoured by the REAL evaluator", () => {
  const ctx = normalizeContext({
    membership: membership({ customRole: "librarian" }),
    userId: 11,
    ownerUserId: 10,
    customRoles: ROLES,
  });
  assert.equal(ctx.isMember, true);
  assert.equal(ctx.isManager, true, "the panel would enable resource management and this evaluator would 403");
  assert.equal(canManageResource({ membership: membership({ customRole: "librarian" }), userId: 11, ownerUserId: 10, customRoles: ROLES }), true);
});

await test("[EXIT GATE] a custom role WITHOUT resources.manage is refused by the same evaluator", () => {
  assert.equal(canManageResource({ membership: membership({ customRole: "greeter" }), userId: 11, ownerUserId: 10, customRoles: ROLES }), false);
});

await test("[EXIT GATE] a custom role carrying verse.recipe.configure is honoured by all five recipe policies", () => {
  const row = membership({ customRole: "curator" });
  for (const [name, policy] of Object.entries({ canManagePrompts, canManageCadence, canManageHearth, canSetMood, canModerateTrace })) {
    assert.equal(policy(row, ROLES), true, `${name} refused a role that carries verse.recipe.configure`);
    assert.equal(policy(membership({ customRole: "librarian" }), ROLES), false, `${name} accepted a role that does not carry it`);
    // Called without definitions — the pre-Phase-6 signature — the answer is
    // unchanged for a built-in role, which is what keeps every untouched caller
    // honest rather than accidentally widened.
    assert.equal(policy({ role: "mod", status: "active" }), true, `${name} changed for a built-in role`);
    assert.equal(policy({ role: "member", status: "active" }), false, `${name} changed for a built-in role`);
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// 5. DELETION — a deleted role's holder keeps their standing.
// ═════════════════════════════════════════════════════════════════════════════

await test("[deletion] a deleted role's holder keeps STANDING and loses only what the role granted", () => {
  const before = actorFor({ customRole: "librarian" });
  assert.equal(can(before, VERSE_CAPABILITY.RESOURCES_MANAGE), true);

  // The definition is gone; the membership row is untouched.
  const after = resolveVerseActor({
    viewerUserId: 11, ownerUserId: 10,
    membership: membership({ customRole: "librarian" }),
    customRoles: ROLES.filter((r) => r.id !== "librarian"),
  });
  assert.equal(can(after, VERSE_CAPABILITY.RESOURCES_MANAGE), false, "the grade did not collapse");
  assert.equal(after.hasStanding, true, "deleting a ROLE must not eject a MEMBER");
  assert.equal(after.isInsider, true);
  for (const key of [VERSE_CAPABILITY.MEMBERS_VIEW, VERSE_CAPABILITY.MODERATION_REPORT, VERSE_CAPABILITY.RESOURCES_VIEW]) {
    assert.equal(can(after, key), true, `${key} is granted by standing and must survive an unrelated edit`);
  }
});

await test("[deletion] an EDITED role narrows immediately — nothing is cached or grandfathered", () => {
  const narrowed = ROLES.map((r) => (r.id === "librarian" ? { ...r, capabilities: ["verse.resources.view"] } : r));
  const after = resolveVerseActor({
    viewerUserId: 11, ownerUserId: 10, membership: membership({ customRole: "librarian" }), customRoles: narrowed,
  });
  assert.equal(can(after, VERSE_CAPABILITY.RESOURCES_MANAGE), false);
  assert.equal(can(after, VERSE_CAPABILITY.RESOURCES_VIEW), true);
});

await test("[deletion] deleting a role is registered as destructive, with copy that names the consequence", () => {
  const prompt = confirmation.destructiveActionPrompt(confirmation.DESTRUCTIVE_ACTION.ROLE_DELETE, { name: "Librarian", holderCount: 2 });
  assert.ok(prompt, "an unregistered destructive action is refused rather than waved through");
  assert.match(prompt, /2 members/);
  assert.match(prompt, /keeps their membership/i, "the copy must say what SURVIVES, not only what is lost");
  // holderCount is three-state: unknown must not render as zero.
  assert.match(confirmation.destructiveActionPrompt(confirmation.DESTRUCTIVE_ACTION.ROLE_DELETE, { name: "X", holderCount: null }), /Anyone holding it/);
});

// AWAITED BY THE HARDENING PASS §5. `confirmDestructive` is asynchronous now,
// because the widget behind it became a panel-native dialog and no in-page
// widget can block the main thread the way `window.confirm` did. The RULE this
// assertion exists for is unchanged and still enforced here — an unregistered
// destructive action is REFUSED — only the awaiting is new. Without the
// `await`, `assert.equal` compares a Promise to `false` and fails a correct
// implementation, which is exactly what it did on the first run after the change.
await test("[deletion] every destructive action in the catalogue still has copy", async () => {
  for (const action of [
    ...Object.values(confirmation.DESTRUCTIVE_ACTION),
    ...Object.values(confirmation.VERSE_LIFECYCLE_ACTION),
  ]) {
    assert.ok(confirmation.destructiveActionPrompt(action, { name: "X", displayName: "X" }), `${action} has no copy`);
  }
  assert.equal(confirmation.destructiveActionPrompt("service.obliterate", {}), null);
  assert.equal(await confirmation.confirmDestructive("service.obliterate", {}), false, "an unknown action must be refused");
});

// ═════════════════════════════════════════════════════════════════════════════
// 6. TIERS — the launcher and the panel.
// ═════════════════════════════════════════════════════════════════════════════

await test("[tier] operational capabilities are DERIVED as 'more than a member holds'", () => {
  assert.deepEqual(
    [...OPERATIONAL_CAPABILITIES].sort(),
    CAPABILITY_KEYS.filter((k) => !BUILT_IN_ROLE_BUNDLES.member.includes(k)).sort(),
  );
  for (const key of BUILT_IN_ROLE_BUNDLES.member) {
    assert.ok(!OPERATIONAL_CAPABILITIES.includes(key), `${key} is participation, not operation`);
  }
});

await test("[tier] owner and mod are operators; a plain member is not; an outsider is a visitor", () => {
  const owner = resolveVerseActor({ viewerUserId: 10, ownerUserId: 10, membership: membership({ role: "owner" }) });
  assert.equal(resolvePanelTier(owner), PANEL_TIER.OPERATOR);
  assert.equal(resolvePanelTier(actorFor({ role: "mod" })), PANEL_TIER.OPERATOR);
  assert.equal(resolvePanelTier(actorFor({})), PANEL_TIER.MEMBER);
  assert.equal(resolvePanelTier(resolveVerseActor({ viewerUserId: 99, ownerUserId: 10 })), PANEL_TIER.VISITOR);
  assert.equal(resolvePanelTier(null), PANEL_TIER.VISITOR);
});

await test("[tier] a custom role's tier follows its bundle, not its name", () => {
  assert.equal(resolvePanelTier(actorFor({ customRole: "librarian" })), PANEL_TIER.OPERATOR, "it manages resources");
  assert.equal(resolvePanelTier(actorFor({ customRole: "greeter" })), PANEL_TIER.MEMBER, "it holds nothing a member does not");
});

await test("[tier] the launcher is never removed for any tier", async () => {
  const text = readFileSync(
    resolve(REPO_ROOT, "rora-frontend/src/blocks/features/selfVerseCommandLauncher.jsx"), "utf8");
  // The panel header holds the ONLY `EXIT_VERSE` control and a self-verse seals
  // browser Back, so a tier that returns null here is a member with no way out.
  // A recipe may opt out of its operator console, but the launcher cannot
  // disappear with it: member/visitor Verse facts and Exit are platform chrome.
  const earlyReturns = text.match(/if \([^)]*\) return null;/g) || [];
  assert.deepEqual(earlyReturns, [],
    `the launcher gained a conditional return: ${earlyReturns.join(" | ")}`);
  assert.ok(!text.includes("verseManifest"), "the launcher must not inherit recipe panel opt-out");
  for (const tier of Object.values(PANEL_TIER)) {
    assert.ok(launcherLabelForTier(tier), `${tier} has no launcher label`);
  }
  assert.notEqual(launcherLabelForTier(PANEL_TIER.OPERATOR), launcherLabelForTier(PANEL_TIER.MEMBER));
});

await test("[tier] member and visitor shells expose only audience sections", () => {
  const member = panelContract.resolveAudienceCommandPanelSections({
    tier: PANEL_TIER.MEMBER,
    canActor: (capability) => capability === VERSE_CAPABILITY.RESOURCES_VIEW,
  });
  assert.deepEqual(member.map((section) => section.key), ["overview", "resources"]);
  // VERSE-B6S2 CP-05 (owner O4, LG-ALL-AUD-05; android 727e5d6c): the member's
  // resources section is the Verse's SHARED shelf, and members don't contribute
  // to it here (a member's create is refused, I-PG P7), so "Your resources" was
  // untrue. Either label passes; nothing else in the shell may change.
  const memberLabels = member.map((section) => section.label);
  assert.ok(JSON.stringify(memberLabels) === JSON.stringify(["You & this Verse", "Resources"])
    || JSON.stringify(memberLabels) === JSON.stringify(["You & this Verse", "Your resources"]), JSON.stringify(memberLabels));
  assert.ok(member.every((section) => section.groups.length === 0));

  const visitor = panelContract.resolveAudienceCommandPanelSections({
    tier: PANEL_TIER.VISITOR,
    canActor: () => true,
  });
  assert.deepEqual(visitor.map((section) => section.key), ["overview"]);
  assert.equal(visitor[0].label, "About this Verse");
  assert.deepEqual(panelContract.resolveAudienceCommandPanelSections({ tier: PANEL_TIER.OPERATOR }), []);
});

await test("[tier] recipe opt-out cannot suppress the audience shell or Exit", () => {
  const panel = readFileSync(
    resolve(REPO_ROOT, "rora-frontend/src/blocks/features/commandPanelBlock.jsx"), "utf8");
  const audience = readFileSync(
    resolve(REPO_ROOT, "rora-frontend/src/blocks/features/commandPanelAudienceSections.jsx"), "utf8");
  assert.ok(panel.includes("if (!panelEnabled && panelTier === PANEL_TIER.OPERATOR)"));
  // VERSE-B6S2 CP-04 (S2-17): the section controls also open for a member who
  // may report, so the declared member report entry (showcase:report-wall)
  // renders; each control still needs its own emitted command. Only that one
  // widening is accepted; the operator-tier opt-out above is unchanged.
  assert.ok(panel.includes("const showSectionControls = panelTier === PANEL_TIER.OPERATOR")
    || panel.includes("const showSectionControls = (panelTier === PANEL_TIER.OPERATOR || can(actor, VERSE_CAPABILITY.MODERATION_REPORT))"));
  assert.ok(panel.includes('data-role="command-panel-exit-verse"'));
  assert.ok(panel.includes("resolveAudienceCommandPanelSections"));
  // PLATFORM-SWEEP release 2.2 FAST-REFRESH-PHASE6-PATH (android #1603): the Leave
  // POST and its confirmation may live in the hook-only module the audience file
  // imports (Fast Refresh, #1561). Either shape passes; the new one must keep the
  // same POST, the same confirmation and the canonical-owner exclusion in the hook,
  // AND the audience file must import that hook and call it.
  const leaveHookPath = resolve(REPO_ROOT, "rora-frontend/src/commands/pages/useVerseLeave.js");
  const leaveHook = existsSync(leaveHookPath) ? readFileSync(leaveHookPath, "utf8") : "";
  const leaveCalls = (src) => src.includes('axios.post("/rora/main/verses/leave"')
    && src.includes("await confirmDestructive(VERSE_LIFECYCLE_ACTION.VERSE_LEAVE");
  const leaveInHook = (hook, aud) => leaveCalls(hook)
    && hook.includes("export default function useVerseLeave(")
    && hook.includes("!actor?.hasStanding || actor?.isCanonicalOwner")
    && aud.includes('import useVerseLeave from "../../commands/pages/useVerseLeave.js";')
    && /=\s*useVerseLeave\(\{/.test(aud);
  assert.ok(leaveCalls(audience) || leaveInHook(leaveHook, audience),
    "Leave is neither in the audience file nor in an imported, called useVerseLeave hook");
  if (!leaveCalls(audience)) {
    // A true absence still fails: the hook without its POST, without the owner
    // exclusion, or not imported or not called by the audience file.
    assert.equal(leaveInHook(leaveHook.replace('axios.post("/rora/main/verses/leave"', ""), audience), false);
    assert.equal(leaveInHook(leaveHook.replace("!actor?.hasStanding || actor?.isCanonicalOwner", ""), audience), false);
    assert.equal(leaveInHook(leaveHook, audience.replace('import useVerseLeave from "../../commands/pages/useVerseLeave.js";', "")), false);
    assert.equal(leaveInHook(leaveHook, audience.replace(/=\s*useVerseLeave\(\{/g, "= noop({")), false);
  }
  // VERSE-B6S2 CP05-PHASE6-01 (android #909, O6): Archive moved out of the audience
  // file into the Danger zone page the audience panel mounts. Either shape passes;
  // the new one is read for its OWNER GATE, not just its path: the page returns
  // null for anyone but the canonical owner BEFORE it renders, its archived-list
  // read is enabled only for that owner, and Archive is confirmed, then posted.
  const lifecyclePath = resolve(REPO_ROOT, "rora-frontend/src/commands/pages/CommandVerseLifecyclePage.jsx");
  const lifecycle = existsSync(lifecyclePath) ? readFileSync(lifecyclePath, "utf8") : "";
  const ownerGatedLifecycle = (src) => {
    const gate = src.indexOf("if (!actor?.isCanonicalOwner) return null;");
    const render = src.indexOf("return <div");
    return gate !== -1 && render !== -1 && gate < render
      && /useCommandRead\([\s\S]{0,400}?actor\?\.isCanonicalOwner === true && open/.test(src)
      && src.includes("await confirmDestructive(VERSE_LIFECYCLE_ACTION.VERSE_ARCHIVE")
      && src.includes("axios.post(`/verses/${encodeURIComponent(String(id))}/archive`)");
  };
  const archiveInAudience = audience.includes('axios.post(`/verses/${encodeURIComponent(String(verseId))}/archive`)')
    && audience.includes("await confirmDestructive(VERSE_LIFECYCLE_ACTION.VERSE_ARCHIVE");
  const archiveInOwnerPage = audience.includes("<CommandVerseLifecyclePage") && ownerGatedLifecycle(lifecycle);
  assert.ok(archiveInAudience || archiveInOwnerPage, "Archive is neither in the audience file nor in an owner-gated lifecycle page");
  if (lifecycle) {
    // A true absence still fails: no gate, or a gate after the render, or a read open to everyone.
    const GUARD = "if (!actor?.isCanonicalOwner) return null;";
    const withoutGuard = lifecycle.replace(GUARD, "");
    assert.equal(ownerGatedLifecycle(withoutGuard), false);
    // CP05-PHASE6-02 (iMac #916): the guard really moved AFTER the render (the
    // earlier mutation only removed it again). Proven before it is used.
    const guardAfterRender = `${withoutGuard}\n${GUARD}\n`;
    assert.ok(guardAfterRender.indexOf(GUARD) > guardAfterRender.indexOf("return <div") && guardAfterRender.indexOf("return <div") !== -1,
      "the after-render mutation must keep the guard, after the render");
    assert.equal(guardAfterRender.split(GUARD).length - 1, 1);
    assert.equal(ownerGatedLifecycle(guardAfterRender), false);
    assert.equal(ownerGatedLifecycle(lifecycle.replace("actor?.isCanonicalOwner === true && open", "open")), false);
  }
});

await test("[tier] a member-tier panel is not empty", () => {
  // Measured from the frozen inventory rather than asserted: the freeze records
  // what the REAL providers emit for each role input.
  const inventory = JSON.parse(readFileSync(
    resolve(HERE, "commandPanelFreeze/frozen/command-inventory.json"), "utf8"));
  const byRecipe = new Map();
  for (const cmd of inventory.commands) {
    if ((cmd.roleStates || {}).member !== "emitted-enabled") continue;
    if (!byRecipe.has(cmd.recipeKey)) byRecipe.set(cmd.recipeKey, new Set());
    byRecipe.get(cmd.recipeKey).add(cmd.id);
  }
  assert.equal(byRecipe.size, 7, "every recipe must give a member something");
  for (const [recipe, ids] of byRecipe) {
    assert.ok(ids.size >= 5, `${recipe} offers a member only ${ids.size} enabled rows`);
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// 7. PARITY — the client answers identically, including for custom roles.
// ═════════════════════════════════════════════════════════════════════════════

await test("[parity] client and server agree on every capability for every custom-role actor", () => {
  const cases = [];
  for (const customRole of [null, "librarian", "greeter", "curator", "ghost_role"]) {
    for (const status of ["active", "left"]) {
      for (const role of ["member", "mod", "owner", "unrecognised"]) {
        for (const viewerUserId of [10, 11]) {
          cases.push({ customRole, status, role, viewerUserId });
        }
      }
    }
  }
  let comparisons = 0;
  for (const c of cases) {
    const input = {
      viewerUserId: c.viewerUserId,
      ownerUserId: 10,
      membership: membership({ role: c.role, customRole: c.customRole, status: c.status }),
      customRoles: ROLES,
    };
    const serverActor = resolveVerseActor(input);
    const clientActor = client.resolveVerseActor(input);
    assert.deepEqual(
      JSON.parse(JSON.stringify(clientActor)),
      JSON.parse(JSON.stringify(serverActor)),
      `actor diverged for ${JSON.stringify(c)}`,
    );
    for (const key of CAPABILITY_KEYS) {
      assert.equal(client.can(clientActor, key), can(serverActor, key), `${key} diverged for ${JSON.stringify(c)}`);
      comparisons += 1;
    }
    assert.equal(client.resolvePanelTier(clientActor), resolvePanelTier(serverActor));
  }
  assert.ok(comparisons >= 800, `only ${comparisons} comparisons`);
});

// ═════════════════════════════════════════════════════════════════════════════
// 8. NO STORED RESTRICTION WITHOUT A READER — Phase 0's clause, re-proven.
// ═════════════════════════════════════════════════════════════════════════════

await test("[phase 0 clause] every membership-metadata key this phase WRITES has a reader", async () => {
  const service = readFileSync(resolve(REPO_ROOT, "backend-logic/verseArch/verseService.js"), "utf8");
  const authority = readFileSync(resolve(REPO_ROOT, "backend-logic/verseArch/authority/verseAuthority.js"), "utf8");
  const chat = readFileSync(resolve(REPO_ROOT, "backend-logic/verseArch/services/channelHubChatAuthority.js"), "utf8");

  // `custom_role` is WRITTEN by set_role...
  assert.ok(service.includes("nextMetadata[CUSTOM_ROLE_METADATA_KEY] = nextCustomRole"));
  // ...and READ by the authority, which every gate consults.
  assert.ok(authority.includes("metadata[CUSTOM_ROLE_METADATA_KEY]"));
  // ...and its consequence is enforced at the one Channel Hub write boundary.
  assert.ok(chat.includes("VERSE_CAPABILITY.CHAT_WRITE"));
});

await test("[phase 0 clause] slow mode is not published, writable, or offered as a control", async () => {
  const service = readFileSync(resolve(REPO_ROOT, "backend-logic/verseArch/verseService.js"), "utf8");
  const catalog = readFileSync(resolve(REPO_ROOT, "backend-logic/verseArch/templateCompiler/diversityCatalog.cjs"), "utf8");
  const serializerStart = service.indexOf("function _serializeChannel");
  const serializerEnd = service.indexOf("function _serializeRoom");
  const serializer = service.slice(serializerStart, serializerEnd);
  assert.ok(!/^\s*slow_mode_seconds:/m.test(serializer),
    "slow mode is being published again — Phase 0 removed it precisely because nothing reads it");
  // And Phase 6 did not quietly give it one.
  assert.ok(!/slow_?[Mm]ode/.test(service.slice(service.indexOf("export async function patchVerseChannelHandler"),
    service.indexOf("export async function markVerseChannelReadHandler"))),
    "a slow-mode write path appeared without an enforcement reader");
  assert.equal((catalog.match(/value:\s*["']slow["']/g) || []).length, 0,
    "the panel must not offer a slow posting mode that the channel authority cannot enforce");
});

// ═════════════════════════════════════════════════════════════════════════════
// 9. ISOLATION — the panel still names no recipe and no service.
// ═════════════════════════════════════════════════════════════════════════════

await test("[isolation] the service lifecycle transport and its surface name no service", async () => {
  const files = [
    "rora-frontend/src/commands/serviceBindings.js",
    "rora-frontend/src/blocks/features/commandPanelServices.jsx",
  ];
  const registry = await import("../verseArch/serviceOutlet/serviceRegistry.js");
  const keys = (typeof registry.serviceRegistry?.list === "function"
    ? registry.serviceRegistry.list()
    : []).map((d) => d.serviceKey);
  for (const file of files) {
    const text = readFileSync(resolve(REPO_ROOT, file), "utf8");
    for (const key of keys) {
      assert.ok(!text.includes(key), `${file} names the service "${key}"`);
    }
  }
});

// ─── Report ──────────────────────────────────────────────────────────────────
if (failures.length) {
  console.error(`\nCommand Panel Phase 6 contract — ${passed} passed, ${failures.length} FAILED\n`);
  for (const failure of failures) console.error(`  ✗ ${failure}\n`);
  process.exit(1);
}
console.log(`Command Panel Phase 6 contract — ${passed}/${passed} passed`);
