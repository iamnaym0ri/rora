#!/usr/bin/env node
/**
 * Self-Verse canonical instance reference contract.
 *
 * Phase 1 executable contract. Exercises the backend canonical builders
 * (`backend-logic/verseArch/shared/verseInstanceRef.js`) and the frontend
 * normalizer (`rora-frontend/src/main/utils/verseInstanceRef.js`) against the
 * 10 representative cases from the Phase 1 brief.
 *
 * Pure / no database connectivity: every case is run against synthetic verse,
 * membership, subaccount, recipe-instance, and frontend-payload literals.
 *
 * Run: node scripts/audits/selfVerseInstanceRefContract.mjs
 */

import {
  buildVerseInstanceRefFromVerseRow,
  buildVerseInstanceRefFromMembership,
  buildVerseInstanceRefFromSubaccount,
  buildVerseRouteTarget,
  assertSelfVerseHasInstanceIdentity,
  normalizeRecipeIdentity,
  normalizeTemplateIdentity,
  normalizeDefaultSurface,
  isSelfVerseRef,
  isPredefinedVerseRef,
  SELF_VERSE_TEMPLATE_KEY,
} from "../../backend-logic/verseArch/shared/verseInstanceRef.js";

import {
  normalizeVerseInstanceRef,
  buildVerseInstanceRoute,
  hasSafeSelfVerseRoute,
  assertSafeSelfVerseRoute,
  isSelfVerseRef as feIsSelfVerseRef,
  isPredefinedVerseRef as feIsPredefinedVerseRef,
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

function hasWarning(ref, code) {
  return (ref?.warnings || []).some((w) => w.code === code);
}

function hasWarningSeverity(ref, code, severity) {
  return (ref?.warnings || []).some((w) => w.code === code && w.severity === severity);
}

// ─── Fixtures ───────────────────────────────────────────────────────────────

const predefinedRow = {
  verse_id: 1,
  slug: "aesthetics",
  template_key: "aesthetics",
  is_predefined: true,
};

const baseSelfVerseRow = {
  verse_id: 137,
  slug: "joshua-verse",
  template_key: "aesthetic_club",
  is_predefined: false,
  builder_config: { archetype: "hybrid_club" },
};

const channelHubRow = {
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

const channelHubInstance = {
  id: "704f42b4-dc85-49bc-a82c-fe83fdde2e07",
  verse_id: 151,
  recipe_key: "channel_hub",
  archetype_key: "chat_community",
  status: "active",
};

// ─── BACKEND ────────────────────────────────────────────────────────────────

// Case 1 — Predefined verse row.
{
  const ref = buildVerseInstanceRefFromVerseRow(predefinedRow);
  ok("1 backend: predefined isPredefined=true", ref.isPredefined === true);
  eq("1 backend: predefined templateKey", ref.templateKey, "aesthetics");
  eq("1 backend: predefined legacyVerseKey", ref.legacyVerseKey, "aesthetics");
  ok("1 backend: predefined guard isPredefinedVerseRef", isPredefinedVerseRef(ref));
  ok("1 backend: predefined not self-verse", !isSelfVerseRef(ref));
  // self-verse assertion is not required for predefined refs
  ok("1 backend: predefined identity assert passes", assertSelfVerseHasInstanceIdentity(ref).ok === true);
}

// Case 2 — Base self-verse without recipe.
{
  const ref = buildVerseInstanceRefFromVerseRow(baseSelfVerseRow);
  ok("2 backend: base self isPredefined=false", ref.isPredefined === false);
  eq("2 backend: base self verseId", ref.verseId, 137);
  eq("2 backend: base self slug", ref.slug, "joshua-verse");
  eq("2 backend: base self templateKey", ref.templateKey, "aesthetic_club");
  eq("2 backend: base self recipeKey null", ref.recipeKey, null);
  eq("2 backend: base self archetype", ref.archetype, "hybrid_club");
  const route = buildVerseRouteTarget(ref);
  ok("2 backend: base self route not /verse/aesthetic_club", route.pathname !== "/verse/aesthetic_club");
  ok("2 backend: base self route uses slug", route.pathname === "/verse/joshua-verse");
  ok("2 backend: base self templateKey-not-identity note present",
    hasWarning(ref, "SELF_VERSE_TEMPLATE_KEY_NOT_IDENTITY"));
}

// Case 3 — Channel Hub self-verse (recipe instance present).
{
  const ref = buildVerseInstanceRefFromVerseRow(channelHubRow, { recipeInstance: channelHubInstance });
  eq("3 backend: channel hub recipeKey", ref.recipeKey, "channel_hub");
  eq("3 backend: channel hub recipeInstanceId", ref.recipeInstanceId, channelHubInstance.id);
  const recipe = normalizeRecipeIdentity({ verse: channelHubRow, recipeInstance: channelHubInstance });
  eq("3 backend: channel hub recipe source prefers instance", recipe.source, "recipe_instance");
  eq("3 backend: channel hub defaultSurface", ref.defaultSurface, "messages");
  const route = buildVerseRouteTarget(ref);
  ok("3 backend: channel hub route uses slug", route.pathname === "/verse/chatc/messages");
  eq("3 backend: channel hub route preserves state.verseId", route.state, { verseId: 151 });
  ok("3 backend: channel hub route not aesthetic_club", !String(route.pathname).includes("aesthetic_club"));
}

// Case 4 — Membership/subaccount matching.
{
  const membership = { id: 221, verse_id: 151, user_id: 28, subaccount_id: 221, role: "owner", status: "active" };
  const subaccount = { id: 221, verse_id: 151, user_id: 28, versetype: "aesthetic_club" };
  const ref = buildVerseInstanceRefFromMembership({
    membership, subaccount, verse: channelHubRow, recipeInstance: channelHubInstance,
  });
  eq("4 backend: matching viewer.subaccountId", ref.viewer?.subaccountId, 221);
  eq("4 backend: matching viewer.role", ref.viewer?.role, "owner");
  ok("4 backend: matching no verse mismatch warning", !hasWarning(ref, "MEMBERSHIP_SUBACCOUNT_VERSE_MISMATCH"));
  ok("4 backend: matching no user mismatch warning", !hasWarning(ref, "MEMBERSHIP_SUBACCOUNT_USER_MISMATCH"));
}

// Case 5 — Membership/subaccount mismatch (the Phase 0 bug shape).
{
  const membership = { id: 303, verse_id: 138, user_id: 28, subaccount_id: 192, role: "owner", status: "active" };
  const subaccount = { id: 192, verse_id: 137, user_id: 28, versetype: "aesthetic_club" };
  const ref = buildVerseInstanceRefFromMembership({ membership, subaccount, verse: baseSelfVerseRow });
  ok("5 backend: mismatch is flagged (not silent)", hasWarningSeverity(ref, "MEMBERSHIP_SUBACCOUNT_VERSE_MISMATCH", "error"));

  let threw = false;
  try {
    buildVerseInstanceRefFromMembership({ membership, subaccount, verse: baseSelfVerseRow }, { strict: true });
  } catch (err) {
    threw = err?.code === "MEMBERSHIP_SUBACCOUNT_MISMATCH";
  }
  ok("5 backend: strict mode throws on mismatch", threw);
}

// Case 6 — Self-verse route safety.
{
  const ref = buildVerseInstanceRefFromVerseRow(baseSelfVerseRow);
  const route = buildVerseRouteTarget(ref);
  ok("6 backend: self-verse route never /verse/aesthetic_club", route.pathname !== "/verse/aesthetic_club");
  ok("6 backend: self-verse route safe", route.safe === true);

  // a self-verse whose slug somehow equals the template key must be refused
  const collapsing = buildVerseInstanceRefFromVerseRow({
    verse_id: 999, slug: SELF_VERSE_TEMPLATE_KEY, template_key: "aesthetic_club", is_predefined: false,
  });
  const collapsingRoute = buildVerseRouteTarget(collapsing);
  ok("6 backend: collapsing slug refused", collapsingRoute.safe === false && collapsingRoute.pathname === null);
  ok("6 backend: collapsing slug warns UNSAFE", collapsingRoute.warnings.some((w) => w.code === "UNSAFE_SELF_VERSE_ROUTE"));
}

// Case 7 — Missing slug self-verse.
{
  const ref = buildVerseInstanceRefFromVerseRow({
    verse_id: 140, slug: null, template_key: "aesthetic_club", is_predefined: false,
  });
  ok("7 backend: missing slug warns", hasWarning(ref, "MISSING_SLUG"));
  const assertion = assertSelfVerseHasInstanceIdentity(ref);
  ok("7 backend: missing slug fails identity assert by default", assertion.ok === false);
  const withFallback = assertSelfVerseHasInstanceIdentity(ref, { allowSlugFallback: true });
  ok("7 backend: missing slug passes when fallback explicitly allowed", withFallback.ok === true);
  const route = buildVerseRouteTarget(ref);
  ok("7 backend: missing slug route unsafe", route.safe === false && route.pathname === null);
}

// Case 9 — Recipe precedence (instance wins, conflict recorded).
{
  const conflictRow = {
    verse_id: 152,
    slug: "myv",
    template_key: "aesthetic_club",
    is_predefined: false,
    builder_config: { archetype: "chat_community", recipe: "discovery_loop" },
    compiled_payload: { manifest: { recipe: { key: "discovery_loop" } } },
  };
  const instance = { id: "rin-152", verse_id: 152, recipe_key: "channel_hub", archetype_key: "chat_community" };
  const recipe = normalizeRecipeIdentity({ verse: conflictRow, recipeInstance: instance });
  eq("9 backend: recipe precedence — instance wins", recipe.recipeKey, "channel_hub");
  eq("9 backend: recipe precedence — source is instance", recipe.source, "recipe_instance");
  ok("9 backend: recipe precedence — conflict recorded", recipe.warnings.some((w) => w.code === "RECIPE_SOURCE_CONFLICT"));
}

// Case 10 — Predefined compatibility (legacy route valid).
{
  const ref = buildVerseInstanceRefFromVerseRow(predefinedRow);
  const route = buildVerseRouteTarget(ref);
  eq("10 backend: predefined legacy route valid", route.pathname, "/verse/aesthetics");
  ok("10 backend: predefined route safe", route.safe === true);
}

// Extra backend coverage: subaccount-path builder and pure normalizers.
{
  const subaccount = { id: 221, verse_id: 151, user_id: 28, versetype: "aesthetic_club" };
  const ref = buildVerseInstanceRefFromSubaccount({ subaccount, verse: channelHubRow, recipeInstance: channelHubInstance });
  eq("X backend: subaccount path viewer.subaccountId", ref.viewer?.subaccountId, 221);
  eq("X backend: subaccount path source", ref.source, "subaccount_row");

  const template = normalizeTemplateIdentity(baseSelfVerseRow);
  ok("X backend: template/legacy fields are distinct properties",
    Object.prototype.hasOwnProperty.call(template, "templateKey")
    && Object.prototype.hasOwnProperty.call(template, "legacyVerseKey"));

  const surface = normalizeDefaultSurface({ verse: baseSelfVerseRow });
  eq("X backend: no-surface row returns null (not invented)", surface.defaultSurface, null);
  ok("X backend: no-surface row warns", surface.warnings.some((w) => w.code === "UNKNOWN_DEFAULT_SURFACE"));
}

// ─── FRONTEND ───────────────────────────────────────────────────────────────

// Case 8 — Frontend nav target (saved/share/inbox-like payload).
{
  const savedPayload = {
    navTarget: { params: { verseId: 151 } },
    verseSlug: "chatc",
    templateKey: "aesthetic_club",
    defaultSurface: "messages",
  };
  const ref = normalizeVerseInstanceRef(savedPayload);
  eq("8 frontend: nav target verseId", ref.verseId, 151);
  eq("8 frontend: nav target slug", ref.slug, "chatc");
  eq("8 frontend: nav target route pathname", ref.route.pathname, "/verse/chatc/messages");
  eq("8 frontend: nav target route state preserves verseId", ref.route.state, { verseId: 151 });
  ok("8 frontend: nav target route safe", ref.route.safe === true);
  ok("8 frontend: nav target route not aesthetic_club", !String(ref.route.pathname).includes("aesthetic_club"));
  ok("8 frontend: nav target hasSafeSelfVerseRoute", hasSafeSelfVerseRoute(ref));
  eq("8 frontend: nav target source inferred", ref.source, "saved_content");
}

// Frontend: joined-list row shape.
{
  const joinedRow = {
    verseKey: "aesthetic_club",
    verseType: "aesthetic_club",
    verseId: 137,
    slug: "joshua-verse",
    isPredefined: false,
    subaccountId: 192,
  };
  const ref = normalizeVerseInstanceRef(joinedRow, { source: "joined_list" });
  ok("F joined: is self-verse", feIsSelfVerseRef(ref));
  eq("F joined: templateKey", ref.templateKey, "aesthetic_club");
  eq("F joined: legacyVerseKey", ref.legacyVerseKey, "aesthetic_club");
  eq("F joined: route pathname uses slug", ref.route.pathname, "/verse/joshua-verse");
  ok("F joined: route not aesthetic_club", ref.route.pathname !== "/verse/aesthetic_club");
  eq("F joined: viewer.subaccountId", ref.viewer?.subaccountId, 192);
}

// Frontend Case 7 — missing slug self-verse is unsafe.
{
  const ref = normalizeVerseInstanceRef({ verseId: 140, templateKey: "aesthetic_club", verseType: "aesthetic_club" });
  ok("7 frontend: missing slug unsafe route", ref.route.safe === false && ref.route.pathname === null);
  ok("7 frontend: missing slug hasSafeSelfVerseRoute=false", hasSafeSelfVerseRoute(ref) === false);
  ok("7 frontend: missing slug warns MISSING_SLUG", ref.warnings.some((w) => w.code === "MISSING_SLUG"));
  let threw = false;
  try { assertSafeSelfVerseRoute(ref, { throwOnFail: true }); } catch (e) { threw = e?.code === "UNSAFE_SELF_VERSE_ROUTE"; }
  ok("7 frontend: assertSafeSelfVerseRoute throws", threw);
}

// Frontend Case 10 — predefined compatibility.
{
  const ref = normalizeVerseInstanceRef({ isPredefined: true, templateKey: "aesthetics", slug: "aesthetics" });
  ok("10 frontend: predefined guard", feIsPredefinedVerseRef(ref));
  eq("10 frontend: predefined legacy route", ref.route.pathname, "/verse/aesthetics");
  ok("10 frontend: predefined route safe", ref.route.safe === true);
}

// Frontend Case 6 — share payload that lacks a slug must never collapse.
{
  const ref = normalizeVerseInstanceRef({ verseSlug: "", verseType: "aesthetic_club", verseId: 158, defaultSurface: "messages" });
  const route = buildVerseInstanceRoute(ref);
  ok("6 frontend: slugless self-verse never routes to aesthetic_club", route.pathname !== "/verse/aesthetic_club");
  ok("6 frontend: slugless self-verse unsafe", route.safe === false);
}

// ─── Summary ────────────────────────────────────────────────────────────────

process.stdout.write("\nSelf-Verse Instance Reference Contract\n");
process.stdout.write(`  passed: ${passed}\n`);
process.stdout.write(`  failed: ${failed}\n`);
if (failures.length) {
  process.stdout.write("\nFailures:\n");
  for (const f of failures) process.stdout.write(`  ${f}\n`);
}
process.stdout.write(failed === 0 ? "\nCONTRACT_RESULT=PASS\n" : "\nCONTRACT_RESULT=FAIL\n");
process.exit(failed === 0 ? 0 : 1);
