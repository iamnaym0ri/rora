#!/usr/bin/env node
/**
 * Telemetry / Support truth contract (Phase 6).
 *
 * Executable contract proving that analytics / support / moderation / activity
 * aggregate truth is instance-native: Channel Hub message metrics count through
 * room/channel/recipe-instance storage shape (never the nonexistent
 * `verse_chat_messages.verse_id`), moderation message targets resolve to a verse
 * through room/channel, owner/support overview reports true counts or explicit
 * unavailable states, profile-activity aggregates separate self-verses by
 * verseId where context exists (and mark context-less rows legacy/ambiguous),
 * predefined behavior stays compatible, and two self-verses sharing
 * `aesthetic_club` never collapse into one scope / never route to
 * `/verse/aesthetic_club`.
 *
 * Pure / no database connectivity: every case runs against synthetic verse,
 * room, channel, message, and activity-event literals. It imports only the
 * Phase 6 analytics instance context helper (which imports the Phase 1 backend
 * canonical reference layer) and the frontend canonical normalizer — so it runs
 * under plain node without a live Supabase connection.
 *
 * Run: node scripts/audits/telemetrySupportTruthContract.mjs
 */

import {
  buildAnalyticsInstanceContext,
  validateAnalyticsInstanceContext,
  deriveMetricScope,
  countMessagesInScope,
  resolveModerationMessageTarget,
  groupProfileActivityEvents,
  resolveActivityAggregateGroup,
  selfVerseMetricScopeKey,
  classifySupportService,
  TELEMETRY_METRIC_CLASSES,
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
  failures.push(`✗ ${label}`);
}

function eq(label, actual, expected) {
  const match = JSON.stringify(actual) === JSON.stringify(expected);
  if (match) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}\n    expected: ${JSON.stringify(expected)}\n    actual:   ${JSON.stringify(actual)}`);
}

function noCollapse(label, pathname) {
  ok(label, pathname == null || (typeof pathname === "string" && !pathname.includes("aesthetic_club")));
}

function hasError(errors, code) {
  return Array.isArray(errors) && errors.some((e) => e && e.code === code);
}

// ─── Fixtures (mirror the live Channel Hub instances 151/152) ────────────────

const RI_A = "704f42b4-dc85-49bc-a82c-fe83fdde2e07"; // verse 151 recipe instance
const RI_B = "9371f7bb-e6cc-4663-b08e-89560f88c83d"; // verse 152 recipe instance

const verse151 = {
  verse_id: 151,
  slug: "chatc",
  name: "Chat C",
  template_key: "aesthetic_club",
  is_predefined: false,
  builder_config: { archetype: "chat_community", recipe: "channel_hub" },
  compiled_payload: {
    manifest: {
      recipe: { key: "channel_hub" },
      runtime: { archetype: "chat_community", defaultSurface: "messages" },
    },
  },
};
const recipe151 = { id: RI_A, recipe_key: "channel_hub", verse_id: 151, status: "active" };

const verse152 = {
  verse_id: 152,
  slug: "myv",
  name: "My Verse",
  template_key: "aesthetic_club",
  is_predefined: false,
  builder_config: { archetype: "chat_community", recipe: "channel_hub" },
  compiled_payload: {
    manifest: {
      recipe: { key: "channel_hub" },
      runtime: { archetype: "chat_community", defaultSurface: "messages" },
    },
  },
};
const recipe152 = { id: RI_B, recipe_key: "channel_hub", verse_id: 152, status: "active" };

const predefinedAesthetics = {
  verse_id: 1,
  slug: "aesthetics",
  template_key: "aesthetics",
  is_predefined: true,
};

// Self-verse rooms/channels carry verse_id + recipe_instance_id; messages carry
// room_id/channel_id/recipe_instance_id but NO verse_id.
const rooms151 = [{ id: 30, verse_id: 151, recipe_instance_id: RI_A }];
const channels151 = [{ id: 35, verse_id: 151, room_id: 30, recipe_instance_id: RI_A }];
const rooms152 = [{ id: 60, verse_id: 152, recipe_instance_id: RI_B }];
const channels152 = [{ id: 65, verse_id: 152, room_id: 60, recipe_instance_id: RI_B }];

// ─── Case 1 — Channel Hub message count through room join ────────────────────
{
  const { analyticsContext } = buildAnalyticsInstanceContext({
    verse: verse151, recipeInstance: recipe151, rooms: rooms151, channels: channels151,
    route: { surface: "messages" },
  });
  const scope = analyticsContext.metricScope;
  eq("1: scope roomIds via verse_chat_rooms.verse_id", scope.roomIds, [30]);
  eq("1: scope channelIds via verse_chat_channels.verse_id", scope.channelIds, [35]);
  const messages = [{ room_id: 30, channel_id: 35, recipe_instance_id: RI_A }];
  const counted = countMessagesInScope({ messages, scope });
  eq("1: room-scoped message count = 1", counted.roomScoped, 1);
  eq("1: channel-scoped message count = 1", counted.channelScoped, 1);
  ok("1: never consults verse_chat_messages.verse_id", counted.usedVerseIdColumn === false);
}

// ─── Case 2 — Recipe-instance count via channel/room stamp (no bleed) ────────
{
  const scopeA = deriveMetricScope({ verseId: 151, recipeInstanceId: RI_A, rooms: rooms151, channels: channels151 });
  const scopeB = deriveMetricScope({ verseId: 152, recipeInstanceId: RI_B, rooms: rooms152, channels: channels152 });
  // A mixed message stream from both instances.
  const messages = [
    { room_id: 30, channel_id: 35, recipe_instance_id: RI_A },
    { room_id: 30, channel_id: 35, recipe_instance_id: RI_A },
    { room_id: 60, channel_id: 65, recipe_instance_id: RI_B },
  ];
  const a = countMessagesInScope({ messages, scope: scopeA });
  const b = countMessagesInScope({ messages, scope: scopeB });
  eq("2: verse 151 recipe-stamped count = 2", a.recipeScoped, 2);
  eq("2: verse 152 recipe-stamped count = 1", b.recipeScoped, 1);
  eq("2: verse 151 room-scoped excludes verse 152 rooms", a.roomScoped, 2);
  eq("2: verse 152 room-scoped excludes verse 151 rooms", b.roomScoped, 1);
  ok("2: distinct recipe instance scope keys", scopeA.recipeInstanceId !== scopeB.recipeInstanceId);
}

// ─── Case 3 — Messages without verse_id still resolve via joins ──────────────
{
  const scope = deriveMetricScope({ verseId: 151, recipeInstanceId: RI_A, rooms: rooms151, channels: channels151 });
  // Message rows that have NO verse_id field at all (the real storage shape).
  const messages = [
    { room_id: 30, channel_id: 35 },
    { room_id: 30, channel_id: null },
  ];
  const counted = countMessagesInScope({ messages, scope });
  eq("3: counts both room-scoped messages without verse_id", counted.roomScoped, 2);
  eq("3: channel-scoped counts only channel-stamped row", counted.channelScoped, 1);
  ok("3: no error / no verse_id dependency", counted.usedVerseIdColumn === false);
}

// ─── Case 4 — Moderation message target resolves via room → verse ────────────
{
  // message → room (no channel) → verse 151. Never via message.verse_id.
  const target = resolveModerationMessageTarget({
    message: { id: "msg-uuid-1", room_id: 30, channel_id: null },
    room: { id: 30, verse_id: 151 },
    expectedVerseId: 151,
  });
  ok("4: target resolves ok", target.ok === true);
  eq("4: target verseId via room", target.verseId, 151);
  eq("4: target kind message", target.targetKind, "message");
  eq("4: resolution reason", target.reason, "resolved_via_room");
  ok("4: never consults verse_chat_messages.verse_id", target.usedVerseIdColumn === false);

  // And the resolved verse's analytics route is safe.
  const { analyticsContext } = buildAnalyticsInstanceContext({ verse: verse151, recipeInstance: recipe151, route: { surface: "messages" } });
  eq("4: resolved verse route safe", analyticsContext.route.pathname, "/verse/chatc/messages");
  noCollapse("4: resolved verse route never aesthetic_club", analyticsContext.route.pathname);

  // Channel-bound message resolves via channel and yields the recipe instance.
  const viaChannel = resolveModerationMessageTarget({
    message: { id: "msg-uuid-2", room_id: 30, channel_id: 35 },
    channel: { id: 35, verse_id: 151, room_id: 30, recipe_instance_id: RI_A },
    expectedVerseId: 151,
  });
  ok("4: channel-bound target ok", viaChannel.ok === true);
  eq("4: channel-bound target verseId", viaChannel.verseId, 151);
  eq("4: channel-bound recipeInstanceId", viaChannel.recipeInstanceId, RI_A);
  eq("4: channel-bound reason", viaChannel.reason, "resolved_via_channel");

  // A message with no room/channel binding fails closed (no invented verse).
  const unbound = resolveModerationMessageTarget({ message: { id: "msg-uuid-3", room_id: null, channel_id: null } });
  ok("4: unbound target fails closed", unbound.ok === false);
  ok("4: unbound target error code", hasError(unbound.errors, "MESSAGE_VERSE_BINDING_UNAVAILABLE"));

  // A message that resolves to the WRONG verse is rejected.
  const wrongVerse = resolveModerationMessageTarget({
    message: { id: "msg-uuid-4", room_id: 60 },
    room: { id: 60, verse_id: 152 },
    expectedVerseId: 151,
  });
  ok("4: cross-verse message rejected", wrongVerse.ok === false);
  ok("4: cross-verse error code", hasError(wrongVerse.errors, "MESSAGE_NOT_IN_VERSE"));
}

// ─── Case 5 — Profile activity aggregate self-verse grouping ─────────────────
{
  const now = Date.now();
  const recent = new Date(now - 60 * 1000).toISOString();
  const events = [
    { verse_key: "aesthetic_club", event_type: "enter_verse", created_at: recent,
      context: { verseInstance: { verseId: 151, slug: "chatc", templateKey: "aesthetic_club", recipeKey: "channel_hub",
        navTarget: { path: "/verse/chatc/messages", state: { verseId: 151 } } } } },
    { verse_key: "aesthetic_club", event_type: "enter_verse", created_at: recent,
      context: { verseInstance: { verseId: 152, slug: "myv", templateKey: "aesthetic_club", recipeKey: "channel_hub",
        navTarget: { path: "/verse/myv/messages", state: { verseId: 152 } } } } },
  ];
  const { activeNow, countsByVerse, countsByInstance } = groupProfileActivityEvents(events, { now });
  const keys = Object.keys(countsByVerse).sort();
  eq("5: two instance groups, not one aesthetic_club", keys, ["v:151", "v:152"]);
  ok("5: no merged aesthetic_club bucket", !Object.prototype.hasOwnProperty.call(countsByVerse, "aesthetic_club"));
  eq("5: v:151 count", countsByVerse["v:151"], 1);
  eq("5: v:152 count", countsByVerse["v:152"], 1);
  eq("5: countsByInstance has two rows", countsByInstance.length, 2);
  ok("5: countsByInstance carries slug", countsByInstance.every((r) => r.slug === "chatc" || r.slug === "myv"));
  ok("5: activeNow distinct instances", activeNow.length === 2 && activeNow[0].instanceKey !== activeNow[1].instanceKey);
  ok("5: activeNow carries displayName", activeNow.every((r) => r.displayName === "chatc" || r.displayName === "myv"));
}

// ─── Case 6 — Old activity row without context → legacy/ambiguous fallback ───
{
  const now = Date.now();
  const events = [
    { verse_key: "aesthetic_club", event_type: "enter_verse", created_at: new Date(now - 5000).toISOString() },
    { verse_key: "aesthetic_club", event_type: "dwell_ping", created_at: new Date(now - 6000).toISOString(), context: {} },
  ];
  const { descriptor } = resolveActivityAggregateGroup(events[0]);
  eq("6: legacy bucket key", descriptor.instanceKey, "legacy:aesthetic_club");
  ok("6: marked legacy", descriptor.legacy === true);
  ok("6: marked ambiguous", descriptor.ambiguous === true);
  ok("6: no invented verseId", descriptor.verseId === null);
  const { countsByVerse } = groupProfileActivityEvents(events, { now });
  eq("6: both context-less rows collapse to the single legacy bucket", countsByVerse["legacy:aesthetic_club"], 2);
  ok("6: no false v:* identity", !Object.keys(countsByVerse).some((k) => /^v:\d+$/.test(k)));
}

// ─── Case 7 — Predefined analytics / aggregate compatibility ─────────────────
{
  // Predefined analytics context keeps the legacy /verse/<key> route.
  const { analyticsContext } = buildAnalyticsInstanceContext({
    verse: predefinedAesthetics,
    legacy: { verseType: "aesthetics", isPredefined: true },
  });
  const validation = validateAnalyticsInstanceContext({ analyticsContext });
  ok("7: predefined isPredefined=true", analyticsContext.isPredefined === true);
  eq("7: predefined route", analyticsContext.route.pathname, "/verse/aesthetics");
  ok("7: predefined route safe", analyticsContext.route.safe === true);
  ok("7: predefined validation ok", validation.ok === true);
  eq("7: predefined scopeKey is its key", analyticsContext.metricScope.scopeKey, "aesthetics");

  // Predefined activity aggregate keeps the (unique) verse_key grouping.
  const now = Date.now();
  const events = [
    { verse_key: "aesthetics", event_type: "enter_verse", created_at: new Date(now - 1000).toISOString() },
    { verse_key: "anime", event_type: "visit", created_at: new Date(now - 2000).toISOString() },
  ];
  const { countsByVerse } = groupProfileActivityEvents(events, { now });
  eq("7: predefined aesthetics group", countsByVerse["aesthetics"], 1);
  eq("7: predefined anime group", countsByVerse["anime"], 1);
}

// ─── Case 8 — Owner/control support truth (3 rooms, 7 channels, 0 messages) ──
{
  const rooms = [30, 31, 32].map((id) => ({ id, verse_id: 151, recipe_instance_id: RI_A }));
  const channels = [35, 36, 37, 38, 39, 40, 41].map((id) => ({ id, verse_id: 151, room_id: 30, recipe_instance_id: RI_A }));
  const scope = deriveMetricScope({ verseId: 151, recipeInstanceId: RI_A, rooms, channels });
  eq("8: room count truthful (3)", scope.roomIds.length, 3);
  eq("8: channel count truthful (7)", scope.channelIds.length, 7);
  // No messages exist yet → an honest 0 (not a faked success, not unavailable).
  const counted = countMessagesInScope({ messages: [], scope });
  eq("8: message count honest 0", counted.roomScoped, 0);
  ok("8: 0 messages is a real count, not verse_id read_failed", counted.usedVerseIdColumn === false);
  // Support services are shared platform services, not instance-owned metrics.
  eq("8: active support service classified platform_support_service",
    classifySupportService({ implementationStatus: "active" }), TELEMETRY_METRIC_CLASSES.PLATFORM_SUPPORT_SERVICE);
  eq("8: partial support service classified platform_support_service",
    classifySupportService({ implementationStatus: "partial" }), TELEMETRY_METRIC_CLASSES.PLATFORM_SUPPORT_SERVICE);
  eq("8: future support service classified deferred",
    classifySupportService({ implementationStatus: "future" }), TELEMETRY_METRIC_CLASSES.DEFERRED);
  eq("8: unavailable support service classified unavailable",
    classifySupportService({ implementationStatus: "unavailable" }), TELEMETRY_METRIC_CLASSES.UNAVAILABLE);
}

// ─── Case 9 — Analytics context route safety (self-verse 151/chatc) ──────────
{
  const { analyticsContext } = buildAnalyticsInstanceContext({
    verse: verse151, recipeInstance: recipe151, rooms: rooms151, channels: channels151,
    route: { surface: "messages" },
  });
  const validation = validateAnalyticsInstanceContext({ analyticsContext });
  eq("9: backend route /verse/chatc/messages", analyticsContext.route.pathname, "/verse/chatc/messages");
  eq("9: backend route state.verseId", analyticsContext.route.state, { verseId: 151 });
  ok("9: backend route safe", analyticsContext.route.safe === true);
  ok("9: backend validation ok", validation.ok === true);
  eq("9: scopeKey v:151", analyticsContext.metricScope.scopeKey, "v:151");
  noCollapse("9: backend route never aesthetic_club", analyticsContext.route.pathname);
  noCollapse("9: navTarget never aesthetic_club", analyticsContext.navTarget?.path);

  // Frontend canonical route agrees.
  const ref = normalizeVerseInstanceRef({
    verseId: 151, slug: "chatc", templateKey: "aesthetic_club", defaultSurface: "messages", isPredefined: false,
  }, { source: "owner_control_payload" });
  const route = buildVerseInstanceRoute(ref);
  eq("9: frontend route /verse/chatc/messages", route.pathname, "/verse/chatc/messages");
  eq("9: frontend route state.verseId", route.state, { verseId: 151 });
  ok("9: frontend route safe", route.safe === true);
  noCollapse("9: frontend route never aesthetic_club", route.pathname);

  // A self-verse with no verseId fails closed (never collapses to a fake route).
  const { analyticsContext: noId } = buildAnalyticsInstanceContext({
    verse: { slug: null, template_key: "aesthetic_club", is_predefined: false },
    legacy: { verseType: "aesthetic_club" },
  });
  const noIdValidation = validateAnalyticsInstanceContext({ analyticsContext: noId });
  ok("9: missing verseId fails validation", noIdValidation.ok === false);
  ok("9: missing verseId error", hasError(noIdValidation.errors, "MISSING_VERSE_ID"));
  noCollapse("9: missing-id route never aesthetic_club", noId.route.pathname);
  ok("9: missing-id navTarget null", noId.navTarget === null);
}

// ─── Case 10 — Two self-verse analytics separation ───────────────────────────
{
  const a = buildAnalyticsInstanceContext({ verse: verse151, recipeInstance: recipe151, rooms: rooms151, channels: channels151, route: { surface: "messages" } }).analyticsContext;
  const b = buildAnalyticsInstanceContext({ verse: verse152, recipeInstance: recipe152, rooms: rooms152, channels: channels152, route: { surface: "messages" } }).analyticsContext;

  ok("10: both share templateKey aesthetic_club", a.templateKey === "aesthetic_club" && b.templateKey === "aesthetic_club");
  ok("10: distinct scope keys", a.metricScope.scopeKey === "v:151" && b.metricScope.scopeKey === "v:152");
  ok("10: distinct nav targets", a.navTarget.path !== b.navTarget.path);
  eq("10: a nav target", a.navTarget.path, "/verse/chatc/messages");
  eq("10: b nav target", b.navTarget.path, "/verse/myv/messages");
  ok("10: distinct recipe instance ids", a.recipeInstanceId !== b.recipeInstanceId);
  ok("10: distinct metric room scopes", JSON.stringify(a.metricScope.roomIds) !== JSON.stringify(b.metricScope.roomIds));
  ok("10: scopeKey helper agrees for a", selfVerseMetricScopeKey({ verseId: 151, isPredefined: false }) === "v:151");
  ok("10: scopeKey helper agrees for b", selfVerseMetricScopeKey({ verseId: 152, isPredefined: false }) === "v:152");
  noCollapse("10: a route never aesthetic_club", a.route.pathname);
  noCollapse("10: b route never aesthetic_club", b.route.pathname);
}

// ─── Summary ─────────────────────────────────────────────────────────────────

process.stdout.write("\nTelemetry / Support Truth Contract (Phase 6)\n");
process.stdout.write(`  passed: ${passed}\n`);
process.stdout.write(`  failed: ${failed}\n`);
if (failures.length) {
  process.stdout.write("\nFailures:\n");
  for (const f of failures) process.stdout.write(`  ${f}\n`);
}
process.stdout.write(failed === 0 ? "\nCONTRACT_RESULT=PASS\n" : "\nCONTRACT_RESULT=FAIL\n");
process.exit(failed === 0 ? 0 : 1);
