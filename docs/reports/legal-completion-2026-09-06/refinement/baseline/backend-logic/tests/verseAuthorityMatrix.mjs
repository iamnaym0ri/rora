#!/usr/bin/env node
/**
 * Verse authority — the certification matrix, swept.
 *
 * COMMAND PANEL V2, Phase 1. The brief: "The certification matrix exists for
 * exactly this phase. `generateMatrix({ full })` produces 3,024 cases with 14
 * role inputs already an axis. Use it — a role table asserted case by case is
 * worth more than a table asserted in prose."
 *
 * So this sweeps every mountable case and, for each, requires that what the
 * PANEL renders for a gated row is what the SERVER would honour for that actor.
 * The parity suite proves the two declarations are the same text and the same
 * answer; this proves the CONSUMERS of that answer agree too — a provider could
 * hold the right declaration and still gate a row on something else.
 *
 * Run: node tests/verseAuthorityMatrix.mjs        (fast: 216 cases)
 *      node tests/verseAuthorityMatrix.mjs --full (3,024 cases)
 */

import assert from "node:assert/strict";

import { generateMatrix } from "./commandPanelFreeze/contexts.mjs";
import { getVerseCommands } from "../../rora-frontend/src/commands/commandRegistry.js";
import * as A from "../verseArch/authority/verseAuthority.js";
import * as perms from "../verseArch/resources/verseResourcePermissions.js";
import { canManagePrompts } from "../verseArch/promptEngine/promptEnginePolicy.js";

const full = process.argv.includes("--full");
const matrix = generateMatrix({ full });

let passed = 0;
const failures = [];
function test(label, fn) {
  try { fn(); passed += 1; }
  catch (error) { failures.push(`✗ ${label}\n      ${error?.message || error}`); }
}

// The rows whose backend authority is known EXACTLY, so "the state the backend
// will actually honour" is a fact rather than an inference.
const GATED_ROWS = [
  { id: "resources:add",                 capability: A.VERSE_CAPABILITY.RESOURCES_MANAGE },
  { id: "resources:add-link",            capability: A.VERSE_CAPABILITY.RESOURCES_MANAGE },
  { id: "resources:add-text",            capability: A.VERSE_CAPABILITY.RESOURCES_MANAGE },
  { id: "resources:upload-public-file",  capability: A.VERSE_CAPABILITY.RESOURCES_MANAGE },
  { id: "resources:import-pack",         capability: A.VERSE_CAPABILITY.RESOURCES_MANAGE },
  { id: "resources:open-library",        capability: A.VERSE_CAPABILITY.RESOURCES_VIEW },
];

// `guest`, `visitor` and `anonymous` are ROLE INPUTS, not storable membership
// roles — no code path writes them and the live census contains only `owner` and
// `member`. They are a caller's way of saying "this viewer has no membership", so
// both sides are given that fact rather than a membership row spelled `guest`,
// which the product cannot produce. Handing one side a row and the other side
// nothing would measure the fixture, not the rules.
const NON_MEMBERSHIP_INPUTS = new Set(["guest", "visitor", "anonymous"]);
const membershipFor = (roleValue) =>
  (roleValue == null || NON_MEMBERSHIP_INPUTS.has(String(roleValue).toLowerCase()))
    ? null
    : { role: roleValue, status: "active", subaccount_id: 1, user_id: 8 };

function serverAnswerFor(roleValue, capability) {
  // Asked of the REAL server evaluators, not of the declaration, so a backend
  // that stopped reading the shared authority fails here.
  const membership = membershipFor(roleValue);
  switch (capability) {
    case A.VERSE_CAPABILITY.RESOURCES_MANAGE:
      return perms.canManageResource({ userId: 8, ownerUserId: 7, membership });
    case A.VERSE_CAPABILITY.RESOURCES_VIEW:
      return perms.normalizeContext({ userId: 8, ownerUserId: 7, membership }).isMember;
    case A.VERSE_CAPABILITY.RECIPE_CONFIGURE:
      return canManagePrompts(membership);
    default:
      throw new Error(`no server evaluator wired for ${capability}`);
  }
}

let swept = 0;
let compared = 0;
const disagreements = [];

for (const kase of matrix.cases) {
  if (kase.expectation === "not-mountable") continue;
  swept += 1;

  // A non-owner viewer, so `verses.owner_user_id` is a fact the panel can use.
  const rendered = getVerseCommands({
    ...kase.context,
    viewerUserId: 8,
    ownerUserId: 7,
    membership: membershipFor(kase.role.value),
  });

  if (kase.expectation === "panel-off") {
    if (rendered.length !== 0) disagreements.push(`${kase.id}: panel disabled but rendered ${rendered.length} rows`);
    continue;
  }

  for (const gated of GATED_ROWS) {
    const row = rendered.find((c) => c.id === gated.id);
    const panelSaysRunnable = row?.enabled === true;
    const serverWouldAllow = serverAnswerFor(kase.role.value, gated.capability);
    compared += 1;
    if (panelSaysRunnable !== serverWouldAllow) {
      disagreements.push(
        `${kase.id} / ${gated.id}: panel=${panelSaysRunnable} server=${serverWouldAllow}`,
      );
    }
  }
}

test(`the panel and the server agree on every gated row, across ${swept} mountable cases`, () => {
  assert.deepEqual(disagreements.slice(0, 12), [], `${disagreements.length} disagreement(s); first 12 shown`);
});

test("the matrix reconciles — declared, generated, mountable", () => {
  assert.equal(matrix.declaredProduct, matrix.generated);
  assert.equal(matrix.generated, matrix.mountable + matrix.excluded);
});

test("the role axis still carries every withdrawn spelling", () => {
  if (!full) return;
  const swept = new Set(matrix.cases.map((c) => c.role.key));
  for (const spelling of A.WITHDRAWN_ROLE_SPELLINGS) {
    assert.ok(swept.has(spelling), `${spelling} left the matrix; the over-grant would stop being measured`);
  }
});

test("no withdrawn spelling is RUNNABLE on a management row, anywhere in the matrix", () => {
  // The over-grant closes to DISABLED, not to absent, and that is the correct
  // outcome rather than a weaker one: an active membership row spelled `host` is
  // still a membership, so the viewer is inside the Verse and the panel's own
  // idiom is to show them what they cannot do and why. What must never happen
  // again is the row rendering ENABLED and the server answering 403.
  const withdrawn = new Set(A.WITHDRAWN_ROLE_SPELLINGS);
  const MANAGEMENT = GATED_ROWS.filter((g) => g.capability === A.VERSE_CAPABILITY.RESOURCES_MANAGE);
  let checked = 0;
  for (const kase of matrix.cases) {
    if (kase.expectation !== "command-parity" || !withdrawn.has(kase.role.key)) continue;
    const rendered = getVerseCommands({ ...kase.context, viewerUserId: 8, ownerUserId: 7, membership: membershipFor(kase.role.value) });
    for (const gated of MANAGEMENT) {
      const row = rendered.find((c) => c.id === gated.id);
      if (!row) continue;
      checked += 1;
      assert.equal(row.enabled, false, `${kase.id} renders ${gated.id} runnable`);
      assert.ok(row.disabledReason, `${kase.id}/${gated.id} is disabled with no reason`);
    }
  }
  assert.ok(checked > 0, "no withdrawn-spelling management row was examined — the check proved nothing");
});

test("a viewer with NO membership sees no gated row at all", () => {
  for (const kase of matrix.cases) {
    if (kase.expectation !== "command-parity" || kase.role.key !== "missing") continue;
    const rendered = getVerseCommands({ ...kase.context, role: null, viewerUserId: 9, ownerUserId: 7, membership: null });
    for (const gated of GATED_ROWS) {
      assert.equal(rendered.find((c) => c.id === gated.id), undefined, `${kase.id} emits ${gated.id} to an outsider`);
    }
  }
});

test("RESIDUAL, recorded: a row literally spelled `guest` reads as a member on the server and as an outsider in the panel", () => {
  // The client is NARROWER than the server here, which is the safe direction, and
  // the state is unreachable — `set_role` writes `member` and `mod` only, creation
  // writes `owner`, and no live membership row carries `guest`. Closing it would
  // mean either widening the panel or narrowing `normalizeContext.isMember`, and
  // neither is worth doing for a value the platform cannot store. Asserted so a
  // later phase finds the fact rather than rediscovering it.
  const row = { role: "guest", status: "active", subaccount_id: 1, user_id: 8 };
  assert.equal(perms.normalizeContext({ userId: 8, ownerUserId: 7, membership: row }).isMember, true);
  assert.equal(A.resolveVerseActor({ viewerUserId: 8, ownerUserId: 7, membership: row }).isInsider, false);
});

for (const line of failures) process.stderr.write(`  ${line}\n`);
process.stdout.write(
  `Verse authority matrix (${matrix.mode}) — ${passed}/${passed + failures.length} checks, `
  + `${compared} panel/server comparisons over ${swept} mountable cases\n`,
);
if (failures.length) process.exit(1);
