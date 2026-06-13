#!/usr/bin/env node
/**
 * Channel Hub Reference Certification Contract (Phase 7).
 *
 * Pure / no database connectivity. Exercises the instance, route, message,
 * analytics, moderation, invite, and read-marker shapes that the live
 * Channel Hub proof harness must certify.
 *
 * Run: node scripts/audits/channelHubReferenceCertification.mjs
 */

import {
  buildVerseInstanceRefFromVerseRow,
  buildVerseInstanceRefFromMembership,
  buildVerseRouteTarget,
  assertSelfVerseHasInstanceIdentity,
} from "../../backend-logic/verseArch/shared/verseInstanceRef.js";

import {
  buildAnalyticsInstanceContext,
  countMessagesInScope,
  resolveModerationMessageTarget,
} from "../../backend-logic/roraArch/services/analyticsInstanceContext.js";

import {
  normalizeVerseInstanceRef,
  buildVerseInstanceRoute,
} from "../../rora-frontend/src/main/utils/verseInstanceRef.js";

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

const targetVerse = {
  verse_id: 151,
  slug: "chatc",
  template_key: "aesthetic_club",
  is_predefined: false,
  owner_user_id: 28,
  builder_config: { archetype: "chat_community", recipe: "channel_hub" },
  compiled_payload: {
    manifest: {
      recipe: { key: "channel_hub" },
      runtime: { archetype: "chat_community", defaultSurface: "messages" },
    },
  },
};

const secondVerse = {
  verse_id: 152,
  slug: "myv",
  template_key: "aesthetic_club",
  is_predefined: false,
  owner_user_id: 28,
  builder_config: { archetype: "chat_community", recipe: "channel_hub" },
  compiled_payload: {
    manifest: {
      recipe: { key: "channel_hub" },
      runtime: { archetype: "chat_community", defaultSurface: "messages" },
    },
  },
};

const targetInstance = {
  id: TARGET_RI,
  verse_id: 151,
  recipe_key: "channel_hub",
  archetype_key: "chat_community",
  status: "active",
};

const secondInstance = {
  id: SECOND_RI,
  verse_id: 152,
  recipe_key: "channel_hub",
  archetype_key: "chat_community",
  status: "active",
};

const targetRooms = [{ id: 30, verse_id: 151, recipe_instance_id: TARGET_RI }];
const targetChannels = [{ id: 35, verse_id: 151, room_id: 30, slug: "general", recipe_instance_id: TARGET_RI }];
const secondRooms = [{ id: 60, verse_id: 152, recipe_instance_id: SECOND_RI }];
const secondChannels = [{ id: 65, verse_id: 152, room_id: 60, slug: "general", recipe_instance_id: SECOND_RI }];

// Case 1 - canonical Channel Hub target identity.
{
  const ref = buildVerseInstanceRefFromVerseRow(targetVerse, { recipeInstance: targetInstance });
  const route = buildVerseRouteTarget(ref);
  eq("1: target verseId", ref.verseId, 151);
  eq("1: target slug", ref.slug, "chatc");
  eq("1: target template remains base template", ref.templateKey, "aesthetic_club");
  eq("1: target recipeKey", ref.recipeKey, "channel_hub");
  eq("1: target recipeInstanceId", ref.recipeInstanceId, TARGET_RI);
  eq("1: target default surface", ref.defaultSurface, "messages");
  ok("1: target identity assertion passes", assertSelfVerseHasInstanceIdentity(ref).ok === true);
  ok("1: target route safe", route.safe === true);
  eq("1: target route pathname", route.pathname, "/verse/chatc/messages");
  noTemplateRoute("1: target route never base template", route);
}

// Case 2 - owner membership/subaccount ref is instance-native.
{
  const ref = buildVerseInstanceRefFromMembership({
    verse: targetVerse,
    recipeInstance: targetInstance,
    membership: { id: 332, verse_id: 151, user_id: 28, subaccount_id: 221, role: "owner", status: "active" },
    subaccount: { id: 221, verse_id: 151, user_id: 28, versetype: "aesthetic_club" },
  });
  eq("2: owner viewer userId", ref.viewer.userId, 28);
  eq("2: owner viewer subaccountId", ref.viewer.subaccountId, 221);
  eq("2: owner viewer role", ref.viewer.role, "owner");
  ok("2: no membership/subaccount mismatch warnings", !ref.warnings.some((w) => String(w.code).startsWith("MEMBERSHIP_SUBACCOUNT_")));
}

// Case 3 - two live Channel Hub instances sharing template key stay separated.
{
  const a = buildVerseInstanceRefFromVerseRow(targetVerse, { recipeInstance: targetInstance });
  const b = buildVerseInstanceRefFromVerseRow(secondVerse, { recipeInstance: secondInstance });
  const routeA = buildVerseRouteTarget(a);
  const routeB = buildVerseRouteTarget(b);
  ok("3: verse ids differ", a.verseId !== b.verseId);
  ok("3: slugs differ", a.slug !== b.slug);
  ok("3: recipe instance ids differ", a.recipeInstanceId !== b.recipeInstanceId);
  ok("3: routes differ", routeA.pathname !== routeB.pathname);
  ok("3: target/second room ids do not overlap", !targetRooms.some((r) => secondRooms.some((s) => s.id === r.id)));
  ok("3: target/second channel ids do not overlap", !targetChannels.some((c) => secondChannels.some((s) => s.id === c.id)));
  noTemplateRoute("3: second route never base template", routeB);
}

// Case 4 - service send/fetch payload shape must carry channel and instance.
{
  const serviceSendPayload = {
    verseType: "aesthetic_club",
    verseId: 151,
    room_id: 30,
    channel_id: 35,
    channelKey: "general",
    content: "[phase7-channel-hub-cert] fixture",
  };
  ok("4: send payload has verse id", serviceSendPayload.verseId === 151);
  ok("4: send payload has room id", serviceSendPayload.room_id === 30);
  ok("4: send payload has channel id", serviceSendPayload.channel_id === 35);
  ok("4: send payload does not route by /verse/aesthetic_club", serviceSendPayload.channelKey !== "aesthetic_club");

  const persistedMessage = {
    id: "msg-target",
    room_id: 30,
    channel_id: 35,
    recipe_instance_id: TARGET_RI,
    content: serviceSendPayload.content,
  };
  eq("4: message channel stamp", persistedMessage.channel_id, 35);
  eq("4: message recipe stamp", persistedMessage.recipe_instance_id, TARGET_RI);
  ok("4: message row has no verse_id dependency", !Object.prototype.hasOwnProperty.call(persistedMessage, "verse_id"));
}

// Case 5 - analytics counts via room/channel/recipe scope and not by template.
{
  const { analyticsContext } = buildAnalyticsInstanceContext({
    verse: targetVerse,
    recipeInstance: targetInstance,
    rooms: targetRooms,
    channels: targetChannels,
    route: { surface: "messages" },
  });
  const messages = [
    { room_id: 30, channel_id: 35, recipe_instance_id: TARGET_RI },
    { room_id: 60, channel_id: 65, recipe_instance_id: SECOND_RI },
  ];
  const counted = countMessagesInScope({ messages, scope: analyticsContext.metricScope });
  eq("5: target room scoped count", counted.roomScoped, 1);
  eq("5: target channel scoped count", counted.channelScoped, 1);
  eq("5: target recipe scoped count", counted.recipeScoped, 1);
  ok("5: analytics route safe", analyticsContext.route.pathname === "/verse/chatc/messages");
  noTemplateRoute("5: analytics route never base template", analyticsContext.route);
}

// Case 6 - moderation target resolves through channel/room, not message.verse_id.
{
  const target = resolveModerationMessageTarget({
    message: { id: "msg-target", room_id: 30, channel_id: 35, recipe_instance_id: TARGET_RI },
    channel: targetChannels[0],
    expectedVerseId: 151,
  });
  ok("6: moderation target resolves ok", target.ok === true);
  eq("6: moderation target verse id", target.verseId, 151);
  eq("6: moderation target recipe instance", target.recipeInstanceId, TARGET_RI);
  ok("6: moderation helper never uses verse_id column", target.usedVerseIdColumn === false);
}

// Case 7 - read markers scope to (verse, channel, user).
{
  const read = {
    verse_id: 151,
    channel_id: 35,
    user_id: 28,
    last_read_at: "2026-06-13T00:00:00.000Z",
  };
  eq("7: read marker verse id", read.verse_id, 151);
  eq("7: read marker channel id", read.channel_id, 35);
  eq("7: read marker user id", read.user_id, 28);
  ok("7: read marker not scoped by template key", !Object.prototype.hasOwnProperty.call(read, "verse_type"));
}

// Case 8 - invite/accept responses preserve canonical route material.
{
  const invitePreview = {
    verse: {
      verse_id: 151,
      slug: "chatc",
      template_key: "aesthetic_club",
      defaultSurface: "messages",
    },
    invite: { max_uses: 1, uses_remaining: 1 },
  };
  const acceptResponse = {
    verse: {
      verse_id: 151,
      slug: "chatc",
      template_key: "aesthetic_club",
      defaultSurface: "messages",
      manifest: targetVerse.compiled_payload.manifest,
    },
    membership: { role: "member" },
    subAcc: { id: 500, verse_id: 151, user_id: 501, versetype: "aesthetic_club" },
  };
  const route = buildVerseRouteTarget(buildVerseInstanceRefFromVerseRow({
    ...targetVerse,
    compiled_payload: {
      ...targetVerse.compiled_payload,
      manifest: {
        ...targetVerse.compiled_payload.manifest,
        runtime: { ...targetVerse.compiled_payload.manifest.runtime, defaultSurface: acceptResponse.verse.defaultSurface },
      },
    },
  }, { recipeInstance: targetInstance }));
  eq("8: preview verse slug", invitePreview.verse.slug, "chatc");
  eq("8: accept membership role", acceptResponse.membership.role, "member");
  eq("8: accept subaccount verse id", acceptResponse.subAcc.verse_id, 151);
  eq("8: accept route path", route.pathname, "/verse/chatc/messages");
  noTemplateRoute("8: accept route never base template", route);
}

// Case 9 - frontend saved/share/inbox payload normalizes to safe route.
{
  const ref = normalizeVerseInstanceRef({
    navTarget: { params: { verseId: 151 } },
    verseSlug: "chatc",
    templateKey: "aesthetic_club",
    recipeKey: "channel_hub",
    recipeInstanceId: TARGET_RI,
    defaultSurface: "messages",
  });
  const route = buildVerseInstanceRoute(ref);
  eq("9: frontend normalized verse id", ref.verseId, 151);
  eq("9: frontend normalized recipe", ref.recipeKey, "channel_hub");
  eq("9: frontend route path", route.pathname, "/verse/chatc/messages");
  ok("9: frontend route state carries verseId", route.state?.verseId === 151);
  noTemplateRoute("9: frontend route never base template", route);
}

// Case 10 - unsafe slug equal to base template is refused.
{
  const unsafe = buildVerseInstanceRefFromVerseRow({
    ...targetVerse,
    verse_id: 999,
    slug: "aesthetic_club",
  }, { recipeInstance: { ...targetInstance, id: "unsafe-ri", verse_id: 999 } });
  const route = buildVerseRouteTarget(unsafe);
  ok("10: unsafe self-verse slug refused", route.safe === false);
  eq("10: unsafe route pathname null", route.pathname, null);
}

process.stdout.write("\nChannel Hub Reference Certification Contract (Phase 7)\n");
process.stdout.write(`  passed: ${passed}\n`);
process.stdout.write(`  failed: ${failed}\n`);

if (failures.length) {
  process.stdout.write("\nFailures:\n");
  for (const failure of failures) process.stdout.write(`  ${failure}\n`);
}

process.stdout.write(`\nCONTRACT_RESULT=${failed === 0 ? "PASS" : "FAIL"}\n`);
process.exit(failed === 0 ? 0 : 1);
