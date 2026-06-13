#!/usr/bin/env node
/**
 * Look Into / capability instance-native contract (Phase 5).
 *
 * Executable contract proving that Look Into summary / thread-preview /
 * thread-send / capability paths carry and resolve canonical self-verse instance
 * identity (verseId / slug / subaccountId / membershipId) instead of collapsing
 * onto the shared base template key `aesthetic_club` (or `versetype`).
 *
 * Pure / no database connectivity: every case runs against synthetic verse,
 * membership, subaccount, and payload literals. It imports only the Phase 5 Look
 * Into instance context helper, the Phase 1 backend canonical instance reference
 * layer (transitively), and the frontend canonical normalizer — so it runs under
 * plain node without a live Supabase connection.
 *
 * Run: node scripts/audits/lookIntoInstanceNativeContract.mjs
 */

import {
  buildLookIntoInstanceContext,
  validateLookIntoInstanceContext,
  resolveSelfVerseSubaccountSelection,
  buildLookIntoEnterUrl,
  resolveLookIntoCapabilities,
  looksLikeSelfVerseLookInto,
} from "../../backend-logic/roraArch/services/lookIntoInstanceContext.js";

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

// User 28 holds two self-verse subaccounts that both carry versetype
// `aesthetic_club` — the exact collapse hazard Phase 5 repairs.
const sub221 = { id: 221, user_id: 28, verse_id: 151, versetype: "aesthetic_club" };
const sub222 = { id: 222, user_id: 28, verse_id: 152, versetype: "aesthetic_club" };
const subAesthetics = { id: 50, user_id: 28, verse_id: 1, versetype: "aesthetics" };

// ─── Case 1 — Predefined Look Into compatibility ─────────────────────────────
{
  const ctx = buildLookIntoInstanceContext({
    verse: predefinedAesthetics,
    subaccount: { id: 50, verse_id: 1, versetype: "aesthetics", user_id: 28 },
    participant: { userId: 28, subaccountId: 50 },
    legacy: { verseType: "aesthetics", isPredefined: true },
  });
  const c = ctx.lookIntoContext;
  const validation = validateLookIntoInstanceContext(ctx);
  ok("1: predefined isPredefined=true", c.isPredefined === true);
  eq("1: predefined legacy verseType", c.legacy.verseType, "aesthetics");
  eq("1: predefined route", c.route.pathname, "/verse/aesthetics");
  ok("1: predefined route safe", c.route.safe === true);
  ok("1: predefined validation ok (no self-verse assertion)", validation.ok === true);
  ok("1: predefined detected as non-self by hint", looksLikeSelfVerseLookInto({ verseKey: "aesthetics" }) === false);

  // Predefined subaccount resolution by versetype is still valid.
  const sel = resolveSelfVerseSubaccountSelection({
    requestedVerseId: null,
    verseKey: "aesthetics",
    isPredefined: true,
    candidates: [subAesthetics],
  });
  ok("1: predefined subaccount resolves by versetype", sel.ok === true && sel.subaccount.id === 50);
  eq("1: predefined enter url", buildLookIntoEnterUrl(ctx.instanceRef, { threadId: "t-pre" }), "/verse/aesthetics?surface=messaging&threadId=t-pre");
}

// ─── Case 2 — Self-verse subaccount resolution by verseId ────────────────────
{
  const sel = resolveSelfVerseSubaccountSelection({
    requestedVerseId: 151,
    verseKey: "aesthetic_club",
    isPredefined: false,
    candidates: [sub221, sub222],
  });
  ok("2: resolution ok", sel.ok === true);
  eq("2: resolves subaccount 221 (verse 151)", sel.subaccount?.id, 221);
  ok("2: does NOT resolve subaccount 222", sel.subaccount?.id !== 222);
  eq("2: reason is verse_id (not aesthetic_club key)", sel.reason, "verse_id");
}

// ─── Case 3 — Self-verse ambiguous legacy lookup ─────────────────────────────
{
  const sel = resolveSelfVerseSubaccountSelection({
    requestedVerseId: null,
    verseKey: "aesthetic_club",
    isPredefined: false,
    candidates: [sub221, sub222],
  });
  ok("3: ambiguous lookup fails closed", sel.ok === false);
  eq("3: reason is ambiguous", sel.reason, "ambiguous");
  ok("3: no first-row selection", sel.subaccount == null);
  ok("3: error code AMBIGUOUS_SELF_VERSE", hasError(sel.errors, "AMBIGUOUS_SELF_VERSE"));
}

// ─── Case 4 — Thread preview self-verse context ──────────────────────────────
{
  const ctx = buildLookIntoInstanceContext({
    verse: verse151,
    subaccount: sub221,
    participant: { userId: 28, subaccountId: 221 },
    thread: { id: "thread-uuid-151" },
    legacy: { verseType: "aesthetic_club" },
  });
  const c = ctx.lookIntoContext;
  const validation = validateLookIntoInstanceContext(ctx);
  ok("4: preview validation ok", validation.ok === true);
  eq("4: lookIntoContext.verseId = 151", c.verseId, 151);
  eq("4: route /verse/chatc/messages", c.route.pathname, "/verse/chatc/messages");
  eq("4: state.verseId = 151", c.route.state, { verseId: 151 });
  eq("4: navTarget.path /verse/chatc/messages", c.navTarget?.path, "/verse/chatc/messages");
  noCollapse("4: route never aesthetic_club", c.route.pathname);
  noCollapse("4: navTarget never aesthetic_club", c.navTarget?.path);
  eq("4: enter url is slug-based", buildLookIntoEnterUrl(ctx.instanceRef, { threadId: "thread-uuid-151" }), "/verse/chatc/messages?surface=messaging&threadId=thread-uuid-151");
}

// ─── Case 5 — Thread send self-verse context ─────────────────────────────────
{
  const ctx = buildLookIntoInstanceContext({
    verse: verse152,
    subaccount: sub222,
    participant: { userId: 28, subaccountId: 222 },
    target: { userId: 71, subaccountId: 980 },
    thread: { id: "thread-uuid-152" },
    legacy: { verseType: "aesthetic_club" },
  });
  const c = ctx.lookIntoContext;
  const validation = validateLookIntoInstanceContext(ctx);
  ok("5: send validation ok", validation.ok === true);
  eq("5: sender resolved by verseId/subaccountId", { verseId: c.verseId, subaccountId: c.participant?.subaccountId }, { verseId: 152, subaccountId: 222 });
  eq("5: recipient subaccountId resolved", c.target?.subaccountId, 980);
  noCollapse("5: route never aesthetic_club", c.route.pathname);

  // Missing verseId fails closed (no aesthetic_club-only identity).
  const sel = resolveSelfVerseSubaccountSelection({
    requestedVerseId: null,
    verseKey: "aesthetic_club",
    isPredefined: false,
    candidates: [sub222],
  });
  ok("5: send missing verseId fails closed", sel.ok === false);
  ok("5: missing verseId error", hasError(sel.errors, "MISSING_VERSE_ID"));
}

// ─── Case 6 — Capability gate by instance ────────────────────────────────────
{
  // Owner/member of verse 151 (isMember true) vs unrelated/non-member of 152.
  const ref151 = buildLookIntoInstanceContext({ verse: verse151, subaccount: sub221, participant: { userId: 28, subaccountId: 221 } }).instanceRef;
  const ref152 = buildLookIntoInstanceContext({ verse: verse152, participant: { userId: 28 } }).instanceRef;

  const cap151 = resolveLookIntoCapabilities({ ref: ref151, isMember: true, baseCapabilities: { canReply: true, canPreview: true, canSendMedia: true } });
  const cap152 = resolveLookIntoCapabilities({ ref: ref152, isMember: false, baseCapabilities: { canReply: true, canPreview: true, canSendMedia: true } });

  eq("6: capability scope key differs by verseId", { a: cap151.scopeKey, b: cap152.scopeKey }, { a: "v:151", b: "v:152" });
  ok("6: member of 151 can reply", cap151.canReply === true);
  ok("6: non-member of 152 denied (no bleed)", cap152.canReply === false && cap152.canPreview === false && cap152.canEnterVerse === false);
  ok("6: capability result differs by verseId", cap151.canReply !== cap152.canReply);
}

// ─── Case 7 — Two self-verse Look Into separation ────────────────────────────
{
  const a = buildLookIntoInstanceContext({ verse: verse151, subaccount: sub221, participant: { userId: 28, subaccountId: 221 } }).lookIntoContext;
  const b = buildLookIntoInstanceContext({ verse: verse152, subaccount: sub222, participant: { userId: 28, subaccountId: 222 } }).lookIntoContext;

  ok("7: both templateKey aesthetic_club", a.templateKey === "aesthetic_club" && b.templateKey === "aesthetic_club");
  ok("7: distinct verseIds", a.verseId !== b.verseId);
  ok("7: distinct slugs", a.slug !== b.slug && a.slug === "chatc" && b.slug === "myv");
  ok("7: distinct routes", a.route.pathname !== b.route.pathname);
  ok("7: distinct navTargets", a.navTarget?.path !== b.navTarget?.path);
  ok("7: distinct participant subaccounts", a.participant?.subaccountId !== b.participant?.subaccountId);
  noCollapse("7a: route never aesthetic_club", a.route.pathname);
  noCollapse("7b: route never aesthetic_club", b.route.pathname);
}

// ─── Case 8 — Missing self-verse verseId ─────────────────────────────────────
{
  const ctx = buildLookIntoInstanceContext({
    verse: { template_key: "aesthetic_club", is_predefined: false },
    legacy: { verseType: "aesthetic_club" },
  });
  const c = ctx.lookIntoContext;
  const validation = validateLookIntoInstanceContext(ctx);
  ok("8: missing verseId fails validation", validation.ok === false);
  ok("8: error code MISSING_VERSE_ID", hasError(validation.errors, "MISSING_VERSE_ID"));
  // No /verse/aesthetic_club fallback: with no slug either, the enter URL is null
  // rather than a template-keyed collapse.
  ok("8: enter url is null (no aesthetic_club fallback)", buildLookIntoEnterUrl(ctx.instanceRef, { threadId: "t" }) === null);
  noCollapse("8: route never aesthetic_club", c.route.pathname);
}

// ─── Case 9 — Mismatched membership/subaccount ───────────────────────────────
{
  const ctx = buildLookIntoInstanceContext({
    verse: verse151,
    membership: { id: 900, user_id: 28, verse_id: 151, subaccount_id: 222, role: "member", status: "active" },
    subaccount: { id: 222, user_id: 28, verse_id: 152 },
    participant: { userId: 28, subaccountId: 222 },
  });
  const c = ctx.lookIntoContext;
  const validation = validateLookIntoInstanceContext(ctx);
  ok("9: mismatch detected in warnings", c.warnings.some((w) => w.code === "MEMBERSHIP_SUBACCOUNT_VERSE_MISMATCH"));
  ok("9: context rejected (validation not ok)", validation.ok === false);
  ok("9: mismatch surfaced as error", hasError(validation.errors, "MEMBERSHIP_SUBACCOUNT_VERSE_MISMATCH"));
}

// ─── Case 10 — Frontend Look Into normalization ──────────────────────────────
{
  // Canonical self-verse Look Into payload → safe route, state.verseId preserved.
  const payload = {
    verseId: 152,
    slug: "myv",
    templateKey: "aesthetic_club",
    legacyVerseKey: "aesthetic_club",
    isPredefined: false,
    defaultSurface: "messages",
    recipeKey: "channel_hub",
  };
  const ref = normalizeVerseInstanceRef(payload, { source: "inbox_payload" });
  const route = buildVerseInstanceRoute(ref);
  ok("10: frontend route safe", route.safe === true);
  eq("10: frontend route /verse/myv/messages", route.pathname, "/verse/myv/messages");
  eq("10: frontend state.verseId preserved", route.state, { verseId: 152 });
  noCollapse("10: frontend route never aesthetic_club", route.pathname);

  // A collapse-only payload (versetype, no verseId/slug) must NOT route to
  // /verse/aesthetic_club.
  const collapse = normalizeVerseInstanceRef({ verseType: "aesthetic_club", isPredefined: false }, { source: "joined_list" });
  const collapseRoute = buildVerseInstanceRoute(collapse);
  ok("10: collapse payload route unsafe", collapseRoute.safe === false);
  noCollapse("10: collapse route never aesthetic_club", collapseRoute.pathname);
}

// ─── Summary ─────────────────────────────────────────────────────────────────

console.log("Look Into Instance-Native Contract (Phase 5)");
console.log(`  passed: ${passed}`);
console.log(`  failed: ${failed}`);
if (failures.length > 0) {
  console.log("\nFailures:");
  for (const f of failures) console.log(`  ${f}`);
}
console.log(`\nCONTRACT_RESULT=${failed === 0 ? "PASS" : "FAIL"}`);
process.exit(failed === 0 ? 0 : 1);
