#!/usr/bin/env node
/**
 * Event instance-native contract (Phase 4).
 *
 * Executable contract proving that event / activity / inbox production carries
 * canonical self-verse instance identity instead of rejecting or collapsing
 * self-verses onto the shared base template key `aesthetic_club`.
 *
 * Pure / no database connectivity: every case runs against synthetic verse,
 * membership, subaccount, and inbox-payload literals. It imports only the
 * Phase 4 event instance context helper, the Phase 1 backend canonical instance
 * reference layer, and the frontend canonical normalizer + inbox registry — so
 * it runs under plain node without a live Supabase connection.
 *
 * Run: node scripts/audits/eventInstanceNativeContract.mjs
 */

import {
  buildEventInstanceContext,
  validateEventInstanceContext,
  looksLikeSelfVerseEvent,
} from "../../backend-logic/roraArch/services/eventInstanceContext.js";

import {
  normalizeVerseInstanceRef,
  buildVerseInstanceRoute,
} from "../../rora-frontend/src/main/utils/verseInstanceRef.js";

import {
  normalizeInboxVerseRoute,
} from "../../rora-frontend/src/main/inbox/inboxEventRegistry.js";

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

// ─── Case 1 — Predefined event remains compatible ────────────────────────────
{
  const ctx = buildEventInstanceContext({
    verse: predefinedAesthetics,
    legacy: { verseType: "aesthetics", isPredefined: true },
  });
  const c = ctx.eventVerseContext;
  const validation = validateEventInstanceContext(ctx);
  ok("1: predefined isPredefined=true", c.isPredefined === true);
  eq("1: predefined legacy verseType", c.legacy.verseType, "aesthetics");
  eq("1: predefined route", c.route.pathname, "/verse/aesthetics");
  ok("1: predefined route safe", c.route.safe === true);
  ok("1: predefined validation ok", validation.ok === true);
  ok("1: predefined detected as non-self by hint", looksLikeSelfVerseEvent({ verseKey: "aesthetics" }) === false);
}

// ─── Case 2 — Self-verse event validation by instance ────────────────────────
{
  const ctx = buildEventInstanceContext({ verse: verse151, legacy: { verseType: "aesthetic_club" } });
  const c = ctx.eventVerseContext;
  const validation = validateEventInstanceContext(ctx);
  ok("2: self-verse validation accepted", validation.ok === true);
  eq("2: verseId present", c.verseId, 151);
  eq("2: slug present", c.slug, "chatc");
  eq("2: templateKey is aesthetic_club", c.templateKey, "aesthetic_club");
  eq("2: recipeKey channel_hub", c.recipeKey, "channel_hub");
  eq("2: route is /verse/chatc/messages", c.route.pathname, "/verse/chatc/messages");
  noCollapse("2: route never aesthetic_club", c.route.pathname);
  ok("2: detected as self-verse by hint", looksLikeSelfVerseEvent({ verseKey: "aesthetic_club" }) === true);
}

// ─── Case 3 — Self-verse event missing verseId ───────────────────────────────
{
  const ctx = buildEventInstanceContext({
    verse: { template_key: "aesthetic_club", slug: "chatc", is_predefined: false },
    legacy: { verseType: "aesthetic_club" },
  });
  const validation = validateEventInstanceContext(ctx);
  ok("3: missing verseId fails validation (no silent success)", validation.ok === false);
  ok("3: error code MISSING_VERSE_ID", hasError(validation.errors, "MISSING_VERSE_ID"));
}

// ─── Case 4 — Self-verse event missing slug ──────────────────────────────────
{
  const ctx = buildEventInstanceContext({
    verse: { verse_id: 151, template_key: "aesthetic_club", is_predefined: false },
    legacy: { verseType: "aesthetic_club" },
  });
  const c = ctx.eventVerseContext;
  const validation = validateEventInstanceContext(ctx);
  ok("4: missing slug fails validation", validation.ok === false);
  ok("4: error code MISSING_SLUG", hasError(validation.errors, "MISSING_SLUG"));
  ok("4: no safe route", c.route.safe === false);
  eq("4: navTarget is null (no aesthetic_club fallback)", c.navTarget, null);
  noCollapse("4: route pathname never aesthetic_club", c.route.pathname);
}

// ─── Case 5 — Self-verse inbox nav target ────────────────────────────────────
{
  const ctx = buildEventInstanceContext({ verse: verse151 });
  const nav = ctx.eventVerseContext.navTarget;
  ok("5: navTarget exists", !!nav);
  eq("5: navTarget verseId", nav.verseId, 151);
  eq("5: navTarget slug", nav.slug, "chatc");
  eq("5: navTarget path", nav.path, "/verse/chatc/messages");
  eq("5: navTarget state.verseId", nav.state, { verseId: 151 });
  noCollapse("5: navTarget path never aesthetic_club", nav.path);
}

// ─── Case 6 — Two self-verse activity separation ─────────────────────────────
{
  const a = buildEventInstanceContext({ verse: verse151 }).eventVerseContext;
  const b = buildEventInstanceContext({ verse: verse152 }).eventVerseContext;
  ok("6: same templateKey", a.templateKey === "aesthetic_club" && b.templateKey === "aesthetic_club");
  ok("6: distinct verseIds", a.verseId !== b.verseId);
  ok("6: distinct slugs", a.slug !== b.slug);
  ok("6: distinct routes", a.route.pathname !== b.route.pathname);
  ok("6: distinct nav targets", a.navTarget.path !== b.navTarget.path);
  ok("6: distinct nav state", JSON.stringify(a.navTarget.state) !== JSON.stringify(b.navTarget.state));
  eq("6: verse A route", a.route.pathname, "/verse/chatc/messages");
  eq("6: verse B route", b.route.pathname, "/verse/myv/messages");
  noCollapse("6: verse A never aesthetic_club", a.route.pathname);
  noCollapse("6: verse B never aesthetic_club", b.route.pathname);
}

// ─── Case 7 — Compatibility fields ───────────────────────────────────────────
{
  const c = buildEventInstanceContext({ verse: verse151, legacy: { verseType: "aesthetic_club" } }).eventVerseContext;
  eq("7: legacy verseType present", c.legacy.verseType, "aesthetic_club");
  eq("7: legacy versetype present", c.legacy.versetype, "aesthetic_club");
  eq("7: canonical verseId still present", c.verseId, 151);
  eq("7: canonical slug still present", c.slug, "chatc");
  ok("7: route NOT built from compatibility aesthetic_club value", !c.route.pathname.includes("aesthetic_club"));
  eq("7: route built from slug", c.route.pathname, "/verse/chatc/messages");
}

// ─── Case 8 — Membership/subaccount event context (matching) ─────────────────
{
  const membership = { id: 332, user_id: 28, verse_id: 151, subaccount_id: 221, role: "owner", status: "active" };
  const subaccount = { id: 221, user_id: 28, verse_id: 151, versetype: "aesthetic_club" };
  const ctx = buildEventInstanceContext({ verse: verse151, membership, subaccount });
  const c = ctx.eventVerseContext;
  const validation = validateEventInstanceContext(ctx);
  ok("8: validation ok (matching membership/subaccount)", validation.ok === true);
  ok("8: viewer present", !!c.viewer);
  eq("8: viewer subaccountId", c.viewer.subaccountId, 221);
  eq("8: actor subaccountId", c.actor.subaccountId, 221);
  ok("8: no mismatch warnings", !c.warnings.some((w) => String(w.code).includes("MISMATCH")));
}

// ─── Case 9 — Mismatched membership/subaccount event context ─────────────────
{
  const membership = { id: 332, user_id: 28, verse_id: 151, subaccount_id: 221, role: "owner", status: "active" };
  const subaccount = { id: 221, user_id: 28, verse_id: 152, versetype: "aesthetic_club" };
  const ctx = buildEventInstanceContext({ verse: verse151, membership, subaccount });
  const validation = validateEventInstanceContext(ctx);
  ok("9: mismatch fails validation (no silent accept)", validation.ok === false);
  ok("9: mismatch warning surfaced", hasError(validation.errors, "MEMBERSHIP_SUBACCOUNT_VERSE_MISMATCH"));
}

// ─── Case 10 — Frontend inbox normalization ──────────────────────────────────
{
  // 10a — frontend normalizer over an inbox-style payload carrying canonical nav.
  const ref = normalizeVerseInstanceRef({
    verseId: 151,
    slug: "chatc",
    templateKey: "aesthetic_club",
    defaultSurface: "messages",
    isPredefined: false,
  }, { source: "inbox_payload" });
  const route = buildVerseInstanceRoute(ref);
  eq("10a: frontend route /verse/chatc/messages", route.pathname, "/verse/chatc/messages");
  eq("10a: frontend route state.verseId", route.state, { verseId: 151 });
  ok("10a: frontend route safe", route.safe === true);
  noCollapse("10a: frontend route never aesthetic_club", route.pathname);

  // 10b — inbox registry helper over a verse_invite_received event row.
  const inboxEvent = {
    event_type: "verse_invite_received",
    target_type: "verse",
    nav_target: { route: "verse_invite", token: "tok123", verseId: 151 },
    action_payload: {
      token: "tok123",
      verseId: 151,
      verseSlug: "chatc",
      verseName: "Chat C",
      verseTemplateKey: "aesthetic_club",
      defaultSurface: "messages",
    },
  };
  const inboxRoute = normalizeInboxVerseRoute(inboxEvent);
  ok("10b: inbox verse route resolved", !!inboxRoute);
  eq("10b: inbox route pathname", inboxRoute.pathname, "/verse/chatc/messages");
  eq("10b: inbox route preserves state.verseId", inboxRoute.state, { verseId: 151 });
  noCollapse("10b: inbox route never aesthetic_club", inboxRoute.pathname);

  // 10c — a non-verse inbox event returns null (no spurious verse route).
  const friendEvent = { event_type: "friend_request_received", target_type: "user", nav_target: { route: "profile", userId: 5 } };
  ok("10c: non-verse inbox event yields no verse route", normalizeInboxVerseRoute(friendEvent) === null);
}

// ─── Summary ─────────────────────────────────────────────────────────────────

process.stdout.write("\nEvent Instance-Native Contract (Phase 4)\n");
process.stdout.write(`  passed: ${passed}\n`);
process.stdout.write(`  failed: ${failed}\n`);
if (failures.length) {
  process.stdout.write("\nFailures:\n");
  for (const f of failures) process.stdout.write(`  ${f}\n`);
}
process.stdout.write(failed === 0 ? "\nCONTRACT_RESULT=PASS\n" : "\nCONTRACT_RESULT=FAIL\n");
process.exit(failed === 0 ? 0 : 1);
