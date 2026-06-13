#!/usr/bin/env node
/**
 * Main instance-native contract (Phase 3).
 *
 * Executable contract proving that Main and adjacent navigation/settings/feed
 * surfaces treat each self-verse as its own instance instead of collapsing
 * every self-verse onto the shared `aesthetic_club` template key.
 *
 * Pure / no database connectivity: every case runs against synthetic verse,
 * subaccount, settings, and nav-target literals. It imports only the Phase 1
 * canonical instance reference layer and the Phase 3 pure feed/settings planner
 * (`feedInstancePlan.js`), so it runs under plain node without a live Supabase
 * connection.
 *
 * Run: node scripts/audits/mainInstanceNativeContract.mjs
 */

import {
  planJoinedVerseFeedQuery,
  resolveInstanceSettingFlags,
  selfVerseScopeKey,
  isSelfVerseSubaccount,
} from "../../backend-logic/roraArch/services/feedInstancePlan.js";

import {
  buildVerseInstanceRefFromVerseRow,
  buildVerseRouteTarget,
} from "../../backend-logic/verseArch/shared/verseInstanceRef.js";

import {
  normalizeVerseInstanceRef,
  buildVerseInstanceRoute,
  hasSafeSelfVerseRoute,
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
  ok(label, typeof pathname === "string" && !pathname.includes("aesthetic_club"));
}

// ─── Fixtures (mirror the live Channel Hub instances) ────────────────────────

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

const predefinedAesthetics = {
  verse_id: 1,
  slug: "aesthetics",
  template_key: "aesthetics",
  is_predefined: true,
};

const sub221 = { id: 221, user_id: 28, verse_id: 151, versetype: "aesthetic_club" };
const sub222 = { id: 222, user_id: 28, verse_id: 152, versetype: "aesthetic_club" };
const subAesthetics = { id: 5, user_id: 28, verse_id: 1, versetype: "aesthetics" };

const verseRowsById = new Map([
  [151, verse151],
  [152, verse152],
  [1, predefinedAesthetics],
]);

// ─── Case 1 — Two self-verses with the same templateKey ──────────────────────
{
  const a = buildVerseInstanceRefFromVerseRow(verse151);
  const b = buildVerseInstanceRefFromVerseRow(verse152);
  const routeA = buildVerseRouteTarget(a);
  const routeB = buildVerseRouteTarget(b);

  eq("1: verse A templateKey is aesthetic_club", a.templateKey, "aesthetic_club");
  eq("1: verse B templateKey is aesthetic_club", b.templateKey, "aesthetic_club");
  ok("1: distinct verseIds", a.verseId !== b.verseId);
  ok("1: distinct slugs", a.slug !== b.slug);
  eq("1: verse A route", routeA.pathname, "/verse/chatc/messages");
  eq("1: verse B route", routeB.pathname, "/verse/myv/messages");
  ok("1: distinct route targets", routeA.pathname !== routeB.pathname);
  noCollapse("1: verse A route never aesthetic_club", routeA.pathname);
  noCollapse("1: verse B route never aesthetic_club", routeB.pathname);
}

// ─── Case 2 — Self-verse pin/favorite/default by ID ──────────────────────────
{
  const settings = {
    defaultVerse: "aesthetic_club",        // legacy mirror also present — must be ignored for self
    defaultVerseId: 151,
    pinnedKeys: ["aesthetic_club"],         // legacy mirror — must NOT bleed onto siblings
    pinnedIds: [151],
    favouriteKeys: ["aesthetic_club"],
    favouriteIds: [151],
  };

  const flags151 = resolveInstanceSettingFlags(
    { verseId: 151, versetype: "aesthetic_club", isPredefined: false },
    settings,
  );
  const flags152 = resolveInstanceSettingFlags(
    { verseId: 152, versetype: "aesthetic_club", isPredefined: false },
    settings,
  );

  ok("2: verse 151 is default", flags151.isDefault === true);
  ok("2: verse 151 is favourite", flags151.isFavourite === true);
  ok("2: verse 151 is pinned", flags151.isPinned === true);
  ok("2: verse 152 is NOT default (no aesthetic_club bleed)", flags152.isDefault === false);
  ok("2: verse 152 is NOT favourite (no aesthetic_club bleed)", flags152.isFavourite === false);
  ok("2: verse 152 is NOT pinned (no aesthetic_club bleed)", flags152.isPinned === false);
}

// ─── Case 3 — Predefined legacy key fallback ─────────────────────────────────
{
  const settings = {
    defaultVerse: "aesthetics",
    defaultVerseId: null,
    pinnedKeys: ["aesthetics"],
    pinnedIds: [],
    favouriteKeys: ["aesthetics"],
    favouriteIds: [],
  };
  const flags = resolveInstanceSettingFlags(
    { verseId: 1, versetype: "aesthetics", isPredefined: true },
    settings,
  );
  ok("3: predefined default by key", flags.isDefault === true);
  ok("3: predefined pinned by key", flags.isPinned === true);
  ok("3: predefined favourite by key", flags.isFavourite === true);
}

// ─── Case 4 — Backend feed query planning ────────────────────────────────────
{
  const plan = planJoinedVerseFeedQuery([sub221, sub222, subAesthetics], verseRowsById);
  // The feed scopes self-verse posts by the verse INSTANCE id (every member
  // posts into the shared instance), NOT by the viewer's own seat id (221/222)
  // which would surface only the viewer's own posts.
  eq("4: self-verse post filter scopes by verse ids [151, 152]",
    [...plan.selfVerseIds].sort((x, y) => x - y), [151, 152]);
  eq("4: predefined keys scope by versetype", plan.predefinedVerseKeys, ["aesthetics"]);
  ok("4: plan does NOT scope self-verses by aesthetic_club key",
    !plan.predefinedVerseKeys.includes("aesthetic_club"));
  ok("4: viewer seat ids tracked for diagnostics, not post scoping",
    [...plan.selfVerseSubaccountIds].sort((x, y) => x - y).join(",") === "221,222");
  ok("4: both self subaccounts mapped to refs",
    plan.selfVerseSubaccountById.has("221") && plan.selfVerseSubaccountById.has("222"));
  // self-verse classification is by instance, predefined by template
  ok("4: sub221 classified self-verse", isSelfVerseSubaccount(sub221, verse151) === true);
  ok("4: predefined sub classified predefined", isSelfVerseSubaccount(subAesthetics, predefinedAesthetics) === false);
}

// ─── Case 5 — Route opening (Main self-verse row) ────────────────────────────
{
  const ref = normalizeVerseInstanceRef({
    verseId: 151,
    slug: "chatc",
    verseType: "aesthetic_club",
    templateKey: "aesthetic_club",
    isPredefined: false,
    defaultSurface: "messages",
  }, { source: "joined_list" });
  const route = ref.route;
  eq("5: route pathname is /verse/chatc/messages", route.pathname, "/verse/chatc/messages");
  eq("5: route preserves state.verseId", route.state, { verseId: 151 });
  ok("5: route safe", route.safe === true);
  noCollapse("5: route never aesthetic_club", route.pathname);
  ok("5: hasSafeSelfVerseRoute", hasSafeSelfVerseRoute(ref));
}

// ─── Case 6 — Privacy/follow map keys ────────────────────────────────────────
{
  const keyA = selfVerseScopeKey(sub221, verse151);
  const keyB = selfVerseScopeKey(sub222, verse152);
  const keyPredef = selfVerseScopeKey(subAesthetics, predefinedAesthetics);
  eq("6: verse 151 scope key", keyA, "v:151");
  eq("6: verse 152 scope key", keyB, "v:152");
  ok("6: self-verse scope keys differ (no aesthetic_club overwrite)", keyA !== keyB);
  ok("6: neither self scope key is aesthetic_club", keyA !== "aesthetic_club" && keyB !== "aesthetic_club");
  eq("6: predefined scope key is its versetype", keyPredef, "aesthetics");
}

// ─── Case 7 — Saved/share/inbox nav target ───────────────────────────────────
{
  const navTargetPayload = {
    navTarget: { params: { verseId: 151 } },
    verseSlug: "chatc",
    templateKey: "aesthetic_club",
    defaultSurface: "messages",
  };
  const ref = normalizeVerseInstanceRef(navTargetPayload);
  const route = buildVerseInstanceRoute(ref);
  eq("7: nav target verseId", ref.verseId, 151);
  eq("7: nav target slug", ref.slug, "chatc");
  eq("7: nav target route pathname", route.pathname, "/verse/chatc/messages");
  eq("7: nav target preserves state.verseId", route.state, { verseId: 151 });
  ok("7: nav target route safe", route.safe === true);
  noCollapse("7: nav target route never aesthetic_club", route.pathname);
}

// ─── Summary ─────────────────────────────────────────────────────────────────

process.stdout.write("\nMain Instance-Native Contract (Phase 3)\n");
process.stdout.write(`  passed: ${passed}\n`);
process.stdout.write(`  failed: ${failed}\n`);
if (failures.length) {
  process.stdout.write("\nFailures:\n");
  for (const f of failures) process.stdout.write(`  ${f}\n`);
}
process.stdout.write(failed === 0 ? "\nCONTRACT_RESULT=PASS\n" : "\nCONTRACT_RESULT=FAIL\n");
process.exit(failed === 0 ? 0 : 1);
