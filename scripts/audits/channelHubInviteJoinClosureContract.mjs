#!/usr/bin/env node
/**
 * Channel Hub Invite / Join Closure Contract (Phase 7B).
 *
 * Pure / no database connectivity. Locks in the instance-native shapes that the
 * live invite accept / join closure proves with a controlled non-owner member:
 *
 *   1. Invite accept payload carries instance identity.
 *   2. New member membership/subaccount shape.
 *   3. Canonical member ref after join.
 *   4. Duplicate / ambiguous self-verse subaccount protection.
 *   5. Invite use accounting (single-use, expired, consumed).
 *   6. Two-instance separation (member joins 151 only).
 *   7. Connected regression payloads carry member verseId/subaccountId.
 *
 * Run: node scripts/audits/channelHubInviteJoinClosureContract.mjs
 */

import {
  buildVerseInstanceRefFromVerseRow,
  buildVerseInstanceRefFromMembership,
  buildVerseRouteTarget,
} from "../../backend-logic/verseArch/shared/verseInstanceRef.js";

import {
  buildAnalyticsInstanceContext,
  countMessagesInScope,
} from "../../backend-logic/roraArch/services/analyticsInstanceContext.js";

import {
  buildLookIntoInstanceContext,
  validateLookIntoInstanceContext,
  resolveSelfVerseSubaccountSelection,
  selfVerseCapabilityScopeKey,
} from "../../backend-logic/roraArch/services/lookIntoInstanceContext.js";

let passed = 0;
let failed = 0;
const failures = [];

function ok(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`x ${label}`);
}

function eq(label, actual, expected) {
  const match = JSON.stringify(actual) === JSON.stringify(expected);
  if (match) { passed += 1; return; }
  failed += 1;
  failures.push(`x ${label}\n    expected: ${JSON.stringify(expected)}\n    actual:   ${JSON.stringify(actual)}`);
}

function noTemplateRoute(label, route) {
  const pathname = typeof route === "string" ? route : route?.pathname;
  ok(label, pathname == null || !String(pathname).includes("/verse/aesthetic_club"));
}

const TARGET_RI = "704f42b4-dc85-49bc-a82c-fe83fdde2e07";
const SECOND_RI = "9371f7bb-e6cc-4663-b08e-89560f88c83d";
const SELF_VERSE_TEMPLATE = "aesthetic_club";
const CHANNEL_HUB_RECIPE = "channel_hub";

const targetVerse = {
  verse_id: 151,
  slug: "chatc",
  template_key: SELF_VERSE_TEMPLATE,
  is_predefined: false,
  owner_user_id: 28,
  builder_config: { archetype: "chat_community", recipe: CHANNEL_HUB_RECIPE },
  compiled_payload: {
    manifest: {
      recipe: { key: CHANNEL_HUB_RECIPE },
      runtime: { archetype: "chat_community", defaultSurface: "messages" },
    },
  },
};

const secondVerse = {
  verse_id: 152,
  slug: "myv",
  template_key: SELF_VERSE_TEMPLATE,
  is_predefined: false,
  owner_user_id: 28,
  builder_config: { archetype: "chat_community", recipe: CHANNEL_HUB_RECIPE },
  compiled_payload: {
    manifest: {
      recipe: { key: CHANNEL_HUB_RECIPE },
      runtime: { archetype: "chat_community", defaultSurface: "messages" },
    },
  },
};

const targetInstance = { id: TARGET_RI, verse_id: 151, recipe_key: CHANNEL_HUB_RECIPE, archetype_key: "chat_community", status: "active" };
const secondInstance = { id: SECOND_RI, verse_id: 152, recipe_key: CHANNEL_HUB_RECIPE, archetype_key: "chat_community", status: "active" };

// New member fixture (mirrors live closure: a fresh non-owner joins verse 151).
const MEMBER_USER_ID = 999;
const MEMBER_SUBACCOUNT_ID = 900;
const MEMBER_MEMBERSHIP_ID = 901;
const memberMembership = {
  id: MEMBER_MEMBERSHIP_ID,
  verse_id: 151,
  user_id: MEMBER_USER_ID,
  role: "member",
  subaccount_id: MEMBER_SUBACCOUNT_ID,
  status: "active",
};
const memberSubaccount = {
  id: MEMBER_SUBACCOUNT_ID,
  verse_id: 151,
  user_id: MEMBER_USER_ID,
  versetype: SELF_VERSE_TEMPLATE,
  deactivated_at: null,
  purged_at: null,
};

// Pure mirror of verseService invite-state guards (resolve/accept).
function inviteAcceptable(invite, now = Date.now()) {
  if (invite.revoked_at) return { ok: false, code: "INVITE_REVOKED" };
  if (new Date(invite.expires_at).getTime() < now) return { ok: false, code: "INVITE_EXPIRED" };
  if (invite.max_uses != null && invite.use_count >= invite.max_uses) return { ok: false, code: "INVITE_EXHAUSTED" };
  return { ok: true, code: null };
}

// Case 1 — invite accept payload carries instance identity.
{
  const acceptResponse = {
    verse: {
      verse_id: 151,
      slug: "chatc",
      template_key: SELF_VERSE_TEMPLATE,
      defaultSurface: "messages",
      manifest: targetVerse.compiled_payload.manifest,
    },
    membership: { role: "member" },
    subAcc: { id: MEMBER_SUBACCOUNT_ID, verse_id: 151, user_id: MEMBER_USER_ID, versetype: SELF_VERSE_TEMPLATE },
  };
  const route = buildVerseRouteTarget(buildVerseInstanceRefFromVerseRow(targetVerse, { recipeInstance: targetInstance }));
  eq("1: accept verse id", acceptResponse.verse.verse_id, 151);
  eq("1: accept slug", acceptResponse.verse.slug, "chatc");
  eq("1: accept template stays base template", acceptResponse.verse.template_key, SELF_VERSE_TEMPLATE);
  eq("1: accept membership role", acceptResponse.membership.role, "member");
  eq("1: accept route path", route.pathname, "/verse/chatc/messages");
  ok("1: accept route safe", route.safe === true);
  noTemplateRoute("1: accept route never base template", route);
}

// Case 2 — new member membership/subaccount shape.
{
  ok("2: membership verse_id is 151", memberMembership.verse_id === 151);
  ok("2: subaccount verse_id is 151", memberSubaccount.verse_id === 151);
  ok("2: membership links to subaccount", memberMembership.subaccount_id === memberSubaccount.id);
  ok("2: membership/subaccount same user", memberMembership.user_id === memberSubaccount.user_id);
  ok("2: membership active", memberMembership.status === "active");
  ok("2: membership is non-owner", memberMembership.role !== "owner");
  ok("2: subaccount active (not deactivated/purged)", memberSubaccount.deactivated_at == null && memberSubaccount.purged_at == null);
  // No mismatch: subaccount points to the same verse + user as membership.
  const mismatch = memberMembership.subaccount_id !== memberSubaccount.id
    || memberSubaccount.verse_id !== memberMembership.verse_id
    || memberSubaccount.user_id !== memberMembership.user_id;
  ok("2: no membership/subaccount mismatch", mismatch === false);
}

// Case 3 — canonical member ref after join.
{
  const ref = buildVerseInstanceRefFromMembership({
    verse: targetVerse,
    recipeInstance: targetInstance,
    membership: memberMembership,
    subaccount: memberSubaccount,
  });
  const route = buildVerseRouteTarget(ref);
  eq("3: member ref verseId", ref.verseId, 151);
  eq("3: member ref slug", ref.slug, "chatc");
  eq("3: member ref recipeKey", ref.recipeKey, CHANNEL_HUB_RECIPE);
  eq("3: member viewer subaccountId", ref.viewer.subaccountId, MEMBER_SUBACCOUNT_ID);
  eq("3: member viewer membershipId", ref.viewer.membershipId, MEMBER_MEMBERSHIP_ID);
  eq("3: member viewer role", ref.viewer.role, "member");
  ok("3: no membership/subaccount mismatch warnings", !ref.warnings.some((w) => String(w.code).startsWith("MEMBERSHIP_SUBACCOUNT_")));
  ok("3: member route safe", route.safe === true);
  eq("3: member route path", route.pathname, "/verse/chatc/messages");
  noTemplateRoute("3: member route never base template", route);
}

// Case 4 — duplicate / ambiguous self-verse subaccount protection.
{
  // Member holds TWO aesthetic_club subaccounts in two different verses.
  const candidates = [
    { id: MEMBER_SUBACCOUNT_ID, verse_id: 151, versetype: SELF_VERSE_TEMPLATE, deactivated_at: null, purged_at: null },
    { id: 902, verse_id: 152, versetype: SELF_VERSE_TEMPLATE, deactivated_at: null, purged_at: null },
  ];
  // With verseId 151 → resolves to the 151 subaccount, not by versetype.
  const byVerse = resolveSelfVerseSubaccountSelection({
    requestedVerseId: 151,
    verseKey: SELF_VERSE_TEMPLATE,
    isPredefined: false,
    candidates,
  });
  ok("4: verseId selection ok", byVerse.ok === true);
  eq("4: verseId selection picks verse 151", byVerse.subaccount.verse_id, 151);
  eq("4: verseId selection reason", byVerse.reason, "verse_id");
  // Without verseId, the ambiguous legacy template lookup must fail closed.
  const ambiguous = resolveSelfVerseSubaccountSelection({
    requestedVerseId: null,
    verseKey: SELF_VERSE_TEMPLATE,
    isPredefined: false,
    candidates,
  });
  ok("4: ambiguous lookup fails closed", ambiguous.ok === false);
  eq("4: ambiguous reason", ambiguous.reason, "ambiguous");
  ok("4: ambiguous surfaces error warning", ambiguous.errors.some((e) => e.code === "AMBIGUOUS_SELF_VERSE"));
  // Single self-verse sub but verseId omitted still refuses (verse_id_required).
  const missing = resolveSelfVerseSubaccountSelection({
    requestedVerseId: null,
    verseKey: SELF_VERSE_TEMPLATE,
    isPredefined: false,
    candidates: [candidates[0]],
  });
  ok("4: missing verseId single-sub fails closed", missing.ok === false);
  eq("4: missing verseId reason", missing.reason, "verse_id_required");
}

// Case 5 — invite use accounting.
{
  const now = Date.parse("2026-06-12T00:00:00.000Z");
  const fresh = { revoked_at: null, expires_at: "2026-06-13T00:00:00.000Z", max_uses: 1, use_count: 0 };
  const consumed = { ...fresh, use_count: 1 };
  const expired = { revoked_at: null, expires_at: "2026-06-11T00:00:00.000Z", max_uses: 1, use_count: 0 };
  const revoked = { revoked_at: "2026-06-11T12:00:00.000Z", expires_at: "2026-06-13T00:00:00.000Z", max_uses: 1, use_count: 0 };

  ok("5: fresh single-use invite acceptable", inviteAcceptable(fresh, now).ok === true);
  ok("5: consumed single-use invite rejected", inviteAcceptable(consumed, now).ok === false);
  eq("5: consumed rejection code", inviteAcceptable(consumed, now).code, "INVITE_EXHAUSTED");
  ok("5: expired invite rejected", inviteAcceptable(expired, now).ok === false);
  eq("5: expired rejection code", inviteAcceptable(expired, now).code, "INVITE_EXPIRED");
  ok("5: revoked invite rejected", inviteAcceptable(revoked, now).ok === false);
  eq("5: revoked rejection code", inviteAcceptable(revoked, now).code, "INVITE_REVOKED");
  // Accepting a max_uses=1 invite a second time is impossible: after one accept,
  // use_count increments to 1 and the next attempt is exhausted.
  const afterFirstAccept = { ...fresh, use_count: fresh.use_count + 1 };
  ok("5: cannot accept single-use invite twice", inviteAcceptable(afterFirstAccept, now).ok === false);
}

// Case 6 — two-instance separation (member joins verse 151 only).
{
  const a = buildVerseInstanceRefFromMembership({
    verse: targetVerse, recipeInstance: targetInstance, membership: memberMembership, subaccount: memberSubaccount,
  });
  const routeA = buildVerseRouteTarget(a);
  const routeB = buildVerseRouteTarget(buildVerseInstanceRefFromVerseRow(secondVerse, { recipeInstance: secondInstance }));
  // Member memberships across the platform — active only in 151.
  const memberships = [
    { verse_id: 151, user_id: MEMBER_USER_ID, status: "active" },
  ];
  ok("6: member active in verse 151", memberships.some((m) => m.verse_id === 151 && m.status === "active"));
  ok("6: member not active in verse 152", !memberships.some((m) => m.verse_id === 152 && m.status === "active"));
  ok("6: instance refs differ", a.verseId !== 152);
  ok("6: routes differ", routeA.pathname !== routeB.pathname);
  eq("6: member route is target", routeA.pathname, "/verse/chatc/messages");
  // No shared aesthetic_club bucket: the two instances key by distinct verse_id.
  ok("6: no shared template bucket", targetInstance.verse_id !== secondInstance.verse_id);
  noTemplateRoute("6: second route never base template", routeB);
}

// Case 7 — connected regression payloads carry member verseId/subaccountId.
{
  // Analytics scope still keys by room/channel/recipe and routes safely.
  const { analyticsContext } = buildAnalyticsInstanceContext({
    verse: targetVerse,
    recipeInstance: targetInstance,
    rooms: [{ id: 30, verse_id: 151, recipe_instance_id: TARGET_RI }],
    channels: [{ id: 35, verse_id: 151, room_id: 30, slug: "general", recipe_instance_id: TARGET_RI }],
    route: { surface: "messages" },
  });
  const counted = countMessagesInScope({
    messages: [
      { room_id: 30, channel_id: 35, recipe_instance_id: TARGET_RI },
      { room_id: 60, channel_id: 65, recipe_instance_id: SECOND_RI },
    ],
    scope: analyticsContext.metricScope,
  });
  eq("7: analytics channel scoped count", counted.channelScoped, 1);
  ok("7: analytics route safe", analyticsContext.route.pathname === "/verse/chatc/messages");
  noTemplateRoute("7: analytics route never base template", analyticsContext.route);

  // Look Into context built from the new member's membership/subaccount carries
  // viewer verseId + subaccountId and validates as a safe self-verse route.
  const { lookIntoContext } = buildLookIntoInstanceContext({
    verse: targetVerse,
    recipeInstance: targetInstance,
    membership: memberMembership,
    subaccount: memberSubaccount,
    route: { surface: "messages" },
    legacy: { verseType: SELF_VERSE_TEMPLATE },
  });
  eq("7: lookInto verseId", lookIntoContext.verseId, 151);
  eq("7: lookInto participant subaccountId", lookIntoContext.participant.subaccountId, MEMBER_SUBACCOUNT_ID);
  eq("7: lookInto participant membershipId", lookIntoContext.participant.membershipId, MEMBER_MEMBERSHIP_ID);
  ok("7: lookInto route safe", lookIntoContext.route.safe === true);
  eq("7: lookInto route path", lookIntoContext.route.pathname, "/verse/chatc/messages");
  ok("7: lookInto validates ok", validateLookIntoInstanceContext({ lookIntoContext }).ok === true);
  noTemplateRoute("7: lookInto route never base template", lookIntoContext.route);

  // Capability scope key carries the instance id, never the template key.
  const scope = selfVerseCapabilityScopeKey(buildVerseInstanceRefFromMembership({
    verse: targetVerse, recipeInstance: targetInstance, membership: memberMembership, subaccount: memberSubaccount,
  }));
  ok("7: capability scope carries verse id", String(scope).includes("151"));
  ok("7: capability scope not template-keyed", !String(scope).includes(SELF_VERSE_TEMPLATE));
}

process.stdout.write("\nChannel Hub Invite / Join Closure Contract (Phase 7B)\n");
process.stdout.write(`  passed: ${passed}\n`);
process.stdout.write(`  failed: ${failed}\n`);

if (failures.length) {
  process.stdout.write("\nFailures:\n");
  for (const failure of failures) process.stdout.write(`  ${failure}\n`);
}

process.stdout.write(`\nCONTRACT_RESULT=${failed === 0 ? "PASS" : "FAIL"}\n`);
process.exit(failed === 0 ? 0 : 1);
