#!/usr/bin/env node
// Translation Layer V2 — A3. Read-path enforcement, pinned at source level.
//
// "A status column nobody filters on is not an archive." The A0 recon found
// exactly one Verse read primitive behind all three recipe runtime authorities,
// the shared `_userCanReadVerse` gate, moderation, invite preview and the public
// Showcase wall — `verseModel.fetchVerseById`. Enforcement lives there.
//
// These assertions are structural on purpose. The model functions import the
// service-role Supabase client at module load, so a genuine unit test would
// need either a live database or a module-loader hook; neither proves anything
// the live A5 certification does not prove better. What this suite DOES prove is
// that the filter cannot be removed, moved or hand-typed out of sync without a
// test failing — including the two places that must deliberately NOT filter.
//
// No network, no database.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

import {
  TERMINAL_VERSE_STATUSES,
  TERMINAL_STATUS_IN_LIST,
  HIDDEN_BIRTH_STATUSES,
} from "../verseArch/lifecycle/verseLifecycleStatus.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

let passed = 0;
let failed = 0;
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    try {
      await fn();
      passed += 1;
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${name}\n  ${error.message}`);
    }
  });
}

// Extract one exported function's body by brace matching from its declaration.
// The parameter list is skipped by paren matching first, because several of
// these functions destructure an options OBJECT in their signature and a naive
// "first brace after the name" would return the parameter shape instead.
function functionBody(source, declaration) {
  const start = source.indexOf(declaration);
  assert.notEqual(start, -1, `could not find ${declaration}`);
  let parens = 0;
  let j = source.indexOf("(", start);
  for (; j < source.length; j += 1) {
    if (source[j] === "(") parens += 1;
    else if (source[j] === ")") {
      parens -= 1;
      if (parens === 0) break;
    }
  }
  let depth = 0;
  let i = source.indexOf("{", j);
  const bodyStart = i;
  for (; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(bodyStart, i + 1);
    }
  }
  throw new Error(`unterminated body for ${declaration}`);
}

const verseModel = read("verseArch/verseModel.js");

// ------------------------------------------------- the enforcement point ---

test("fetchVerseById excludes terminal Verses by default", () => {
  assert.match(
    verseModel,
    // 2.2.19z triage: other options may follow (2210d8129 added `columns`); the default stays exclusion.
    /export async function fetchVerseById\(verseId, \{ includeTerminal = false(?:, [a-zA-Z]+ = [^,}]+)* \} = \{\}\)/,
    "the default must be exclusion, not inclusion",
  );
  const body = functionBody(verseModel, "export async function fetchVerseById(");
  assert.match(body, /if \(!includeTerminal\) req = req\.not\("status", "in", TERMINAL_STATUS_IN_LIST\)/);
});

test("fetchVerseById offers an explicit opt-in for the lifecycle authority", () => {
  const body = functionBody(verseModel, "export async function fetchVerseById(");
  assert.match(body, /includeTerminal/, "restore has to be able to load an archived Verse");
  const lifecycle = read("verseArch/lifecycle/verseLifecycleService.js");
  assert.match(lifecycle, /fetchVerseById\(numericVerseId, \{ includeTerminal: true \}\)/);
});

test("the opt-in is used ONLY by the lifecycle authority", () => {
  const offenders = [];
  const files = [
    "verseArch/verseService.js",
    "verseArch/moderationRoutes.js",
    "verseArch/recipes/readerRuntimeService.js",
    "verseArch/recipes/showcaseRuntimeService.js",
    "verseArch/services/channelHubChatAuthority.js",
    "verseArch/controlPlane/controlOverviewService.js",
    "verseArch/shared/verseContentSubstrate.js",
    "roraArch/services/lookIntoService.js",
    "roraArch/services/inboxService.js",
  ];
  for (const file of files) {
    if (/includeTerminal/.test(read(file))) offenders.push(file);
  }
  assert.deepEqual(offenders, [], `these files opt out of the archive gate: ${offenders.join(", ")}`);
});

test("slug ROUTING excludes terminal Verses", () => {
  const body = functionBody(verseModel, "export async function resolveVerseIdByName(");
  assert.match(body, /\.not\("status", "in", TERMINAL_STATUS_IN_LIST\)/);
});

test("slug UNIQUENESS deliberately does NOT exclude them — a terminal slug stays reserved", () => {
  const body = functionBody(verseModel, "export async function fetchVerseBySlug(");
  assert.equal(/TERMINAL_STATUS_IN_LIST/.test(body), false,
    "filtering here would let a generation plan a slug that then fails at insert");
  const idx = verseModel.indexOf("export async function fetchVerseBySlug(");
  const preamble = verseModel.slice(Math.max(0, idx - 600), idx);
  assert.match(preamble, /uniqueness/i, "the exception must be documented where it is made");
});

test("discovery excludes the terminal set AND the ID-first birth statuses", () => {
  const body = functionBody(verseModel, "export async function fetchDiscoverUserVerses(");
  assert.match(body, /TERMINAL_STATUS_IN_LIST/, "the exclusion list must be derived, not hand-typed");
  for (const birth of HIDDEN_BIRTH_STATUSES) {
    assert.match(body, new RegExp(`"${birth}"`), `discovery must still exclude ${birth}`);
  }
});

test("the owner's archived list is owner-scoped at the query and status-bounded", () => {
  const body = functionBody(verseModel, "export async function fetchOwnedVersesByStatus(");
  assert.match(body, /\.eq\("owner_user_id", Number\(ownerUserId\)\)/,
    "ownership must be a query predicate, never a post-filter");
  assert.match(body, /\.in\("status", list\)/);
  assert.match(body, /if \(list\.length === 0\) return \[\]/,
    "an empty status list must return nothing, not everything");
});

// --------------------------------------------- creation must still work ----

test("the birth statuses are NOT filtered — ID-first creation reads back its own provisioning row", () => {
  for (const birth of HIDDEN_BIRTH_STATUSES) {
    assert.equal(TERMINAL_VERSE_STATUSES.includes(birth), false, birth);
    assert.equal(TERMINAL_STATUS_IN_LIST.includes(`"${birth}"`), false,
      `${birth} in the model-layer filter would break createVerseInstance`);
  }
  const service = read("verseArch/verseService.js");
  assert.match(service, /newVerse = await verseModel\.fetchVerseById\(rpcVerseId\)/,
    "this is the read that would break; if it moves, re-verify the filter");
});

// ------------------------------------------------ feed / listing surfaces --

test("the joined-verse feed drops seats whose Verse is terminal, not just the verse row", () => {
  const src = read("roraArch/services/contentDeliveryService.js");
  assert.match(src, /TERMINAL_STATUS_IN_LIST/);
  assert.match(src, /const servableSubaccounts = subaccounts\.filter/);
  assert.match(src, /planJoinedVerseFeedQuery\(servableSubaccounts, verseRowsById\)/,
    "filtering only the verse read still queries the archived Verse's posts");
});

test("Look Into drops seats whose Verse is terminal", () => {
  // 2.2.19z triage: discovery moved to lookIntoDiscovery.js (63daa339f); the service fans out over its result.
  const discovery = read("roraArch/services/lookIntoDiscovery.js");
  assert.match(discovery, /\.not\('status', 'in', TERMINAL_STATUS_IN_LIST\)/);
  assert.match(discovery, /const servableSubaccounts = subaccounts\.filter/);
  const src = read("roraArch/services/lookIntoService.js");
  assert.match(src, /const \{[^}]*\bservableSubaccounts\b[^}]*\} = await discoverLookInto\(/);
  // Per-seat work fans out over the SERVABLE seats only (bounded concurrency).
  assert.match(src, /mapInOrderWithConcurrency\(\s*servableSubaccounts,/);
  assert.doesNotMatch(src, /mapInOrderWithConcurrency\(\s*subaccounts,/);
});

// ------------------------------------- paths that were ALREADY status-aware --
// A0 found these already correct. Pinning them stops a future edit from quietly
// removing a gate this workstream is relying on rather than duplicating.

test("the Verse entry handler still requires an active Verse", () => {
  const src = read("verseArch/verseService.js");
  assert.match(src, /if \(String\(verseRow\.status \|\| ""\)\.trim\(\)\.toLowerCase\(\) !== "active"\) \{/);
});

test("the Verse preview handler admits only active or lifecycle-dormant Verses", async () => {
  // 2.2.19z triage: the rule moved into the access contract (versePreviewAccess) and the catalog card
  // (verseCatalogPreview); the handler reads through the default-excluding fetchVerseById.
  const src = read("verseArch/verseService.js");
  const body = functionBody(src, "export async function getVersePreview(");
  assert.match(body, /await verseModel\.fetchVerseById\(resolved\.verse_id\);/, "the preview reads with the default exclusion");
  assert.match(body, /await versePreviewAccess\(/);
  assert.match(body, /if \(access === 'denied'\)/);
  const { versePreviewAccess } = await import("../verseArch/contracts/versePreviewAccess.js");
  const member = async () => true, stranger = async () => false;
  for (const status of [...TERMINAL_VERSE_STATUSES, ...HIDDEN_BIRTH_STATUSES]) {
    for (const visibility of ["public", "unlisted", "invite_only", "private"]) {
      assert.equal(await versePreviewAccess({ verse: { verse_id: 1, owner_user_id: 2, status, visibility }, userId: 2, membership: member }), "denied",
        `${status}/${visibility} must not preview, even for its owner`);
    }
  }
  assert.equal(await versePreviewAccess({ verse: null, userId: 2, membership: member }), "denied", "a terminal Verse reads as null: denied");
  for (const visibility of ["public", "invite_only", "private"]) {
    const dormant = { verse_id: 1, owner_user_id: 2, status: "dormant", visibility };
    assert.equal(await versePreviewAccess({ verse: dormant, userId: 3, membership: stranger }), "denied", `a dormant ${visibility} Verse is members-only`);
    assert.equal(await versePreviewAccess({ verse: dormant, userId: 3, membership: member }), "full");
  }
  const { catalogVersePreview } = await import("../roraArch/services/verseCatalogPreview.js");
  const never = async () => { throw new Error("a non-active Verse must not be read"); };
  for (const status of ["dormant", ...TERMINAL_VERSE_STATUSES]) {
    assert.equal(await catalogVersePreview({ verse_id: 1, status }, 3, { cards: never, standing: never }), null, `${status}: no catalog card`);
  }
});

test("Channel Hub chat authority still requires an active Verse row", () => {
  const src = read("verseArch/services/channelHubChatAuthority.js");
  assert.match(src, /export function isActiveChannelHubRow\(row\) \{\s*return String\(row\?\.status \|\| ""\)\.trim\(\)\.toLowerCase\(\) === "active";/);
  assert.match(src, /if \(!verse \|\| !isActiveChannelHubRow\(verse\)\) targetUnavailable\(\);/);
});

// --------------------------------- no recipe runtime authority was touched --

test("A3 was achieved WITHOUT editing a recipe runtime authority", () => {
  for (const file of [
    "verseArch/recipes/readerRuntimeService.js",
    "verseArch/recipes/showcaseRuntimeService.js",
  ]) {
    const src = read(file);
    assert.equal(/TERMINAL_STATUS_IN_LIST|verseLifecycleStatus/.test(src), false,
      `${file} must stay unmodified — enforcement belongs at the shared primitive`);
    assert.match(src, /verseModel\.fetchVerseById\(numericVerseId\)|verseModel\.fetchVerseById\(located\.verse_id\)/,
      `${file} must still read through the enforcing primitive`);
  }
});

// ---------------------------------------------------------------- run ------

for (const run of queue) await run();
console.log(`\nverseLifecycleReadPaths: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
