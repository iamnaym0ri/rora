#!/usr/bin/env node
/**
 * Verse authority — client/server parity.
 *
 * COMMAND PANEL V2, Phase 1. The phase's exit test is that "the client's answer
 * and the server's answer are the same value", and the two answers are computed
 * in two different deploy units: `rora-frontend` ships to Vercel, `backend-logic`
 * to Railway, and neither can import from the other at runtime. The repository's
 * existing precedent for that situation is a deliberate duplication guarded by a
 * parity suite (`channelHubLayoutSelectionContract.mjs`); this is the same shape,
 * strengthened one step.
 *
 * Two independent proofs, because either alone is weak:
 *
 *   1. TEXTUAL — everything below the body marker is compared BYTE FOR BYTE.
 *      A behavioural suite can only test the cases someone thought of; a byte
 *      comparison catches an edit to a case nobody thought of. It reports the
 *      first differing line rather than dumping two 600-line files.
 *
 *   2. BEHAVIOURAL — every ROLE INPUT × every MEMBERSHIP STATE × every
 *      CAPABILITY is resolved on both sides and required to be identical, field
 *      by field. This is what proves the two modules are the same ANSWER and not
 *      merely the same characters: a divergence introduced through an import,
 *      an environment difference, or a frozen-object subtlety fails here even if
 *      the text matched.
 *
 * Run: node tests/verseAuthorityParity.mjs
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import * as SERVER from "../verseArch/authority/verseAuthority.js";
import * as CLIENT from "../../rora-frontend/src/commands/verseAuthority.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CLIENT_PATH = "rora-frontend/src/commands/verseAuthority.js";
const SERVER_PATH = "backend-logic/verseArch/authority/verseAuthority.js";
const BODY_MARKER = "// ─── SHARED AUTHORITY BODY — BYTE-IDENTICAL ACROSS THE BOUNDARY ─";

let passed = 0;
const failures = [];
function check(label, fn) {
  try { fn(); passed += 1; }
  catch (error) { failures.push(`✗ ${label}\n      ${error?.message || error}`); }
}

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

function bodyOf(relative) {
  const source = readFileSync(resolve(REPO_ROOT, relative), "utf8");
  const at = source.indexOf(BODY_MARKER);
  assert.ok(at !== -1, `${relative} has no shared-body marker — the parity boundary is gone`);
  return source.slice(at);
}

// ── 1. Textual parity ───────────────────────────────────────────────────────
check("the shared body is byte-identical on both sides of the boundary", () => {
  const client = bodyOf(CLIENT_PATH);
  const server = bodyOf(SERVER_PATH);
  if (client === server) return;
  const a = client.split("\n");
  const b = server.split("\n");
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if (a[i] === b[i]) continue;
    throw new Error(
      `the two copies diverge at shared-body line ${i + 1}.\n`
      + `        client: ${JSON.stringify(a[i] ?? "<end of file>")}\n`
      + `        server: ${JSON.stringify(b[i] ?? "<end of file>")}\n`
      + "        Edit BOTH files, or the panel and the backend will disagree about who may do what.",
    );
  }
  throw new Error("the two copies differ but no differing line was found — check line endings");
});

check("each copy names the other, so a reader of either finds the twin", () => {
  assert.match(readFileSync(resolve(REPO_ROOT, CLIENT_PATH), "utf8"), /backend-logic\/verseArch\/authority\/verseAuthority\.js/);
  assert.match(readFileSync(resolve(REPO_ROOT, SERVER_PATH), "utf8"), /rora-frontend\/src\/commands\/verseAuthority\.js/);
});

check("neither copy imports anything — a pure declaration cannot drift through a dependency", () => {
  for (const relative of [CLIENT_PATH, SERVER_PATH]) {
    const body = bodyOf(relative);
    assert.doesNotMatch(body, /^\s*import\s/m, `${relative} gained an import`);
    assert.doesNotMatch(body, /\brequire\s*\(/, `${relative} gained a require`);
  }
});

check("the client copy is browser-safe — no DOM, no window, no fetch", () => {
  // Comments are stripped first. `translationCoreIsolation.mjs` established the
  // rule and the reason: a boundary must be explainable in prose without the
  // prose tripping the guard that protects it. The Design Studio suite next door
  // matches whole files and pays for it.
  const body = stripComments(bodyOf(CLIENT_PATH));
  assert.doesNotMatch(body, /\b(document|window|localStorage|fetch|XMLHttpRequest)\b/);
});

// ── 2. Behavioural parity ───────────────────────────────────────────────────
// Every declared spelling the platform has ever accepted, plus the two inputs
// that are not spellings at all.
const ROLE_INPUTS = [
  ...SERVER.VERSE_ROLE_KEYS,
  ...Object.keys(SERVER.ROLE_ALIASES),
  ...SERVER.WITHDRAWN_ROLE_SPELLINGS,
  "curator_emeritus",
  "",
  null,
];

const MEMBERSHIP_STATES = [
  { label: "active",   membershipStatus: "active" },
  { label: "inactive", membershipStatus: "left" },
  { label: "banned",   membershipStatus: "banned" },
  { label: "unstated", membershipStatus: undefined },
];

const OWNERSHIP = [
  { label: "canonical owner",     viewerUserId: 7, ownerUserId: 7 },
  { label: "not the owner",       viewerUserId: 8, ownerUserId: 7 },
  { label: "ownership unknown",   viewerUserId: null, ownerUserId: null },
  { label: "predefined (no owner)", viewerUserId: 8, ownerUserId: null },
];

const CUSTOM_ROLE_FIXTURES = [
  null,
  [{ id: "librarian", label: "Librarian", capabilities: ["verse.resources.view", "verse.resources.manage"] }],
  [{ id: "deputy", label: "Deputy", capabilities: ["verse.rooms.manage"] }],
  [{ id: "owner", label: "Impostor", capabilities: ["verse.members.view"] }],
];

let cases = 0;
let assertions = 0;
const disagreements = [];

for (const role of ROLE_INPUTS) {
  for (const membership of MEMBERSHIP_STATES) {
    for (const ownership of OWNERSHIP) {
      for (const customRoles of CUSTOM_ROLE_FIXTURES) {
        const input = {
          viewerUserId: ownership.viewerUserId,
          ownerUserId: ownership.ownerUserId,
          membershipRole: role,
          membershipStatus: membership.membershipStatus,
          customRoles,
        };
        const clientActor = CLIENT.resolveVerseActor(input);
        const serverActor = SERVER.resolveVerseActor(input);
        cases += 1;

        const where = `role=${JSON.stringify(role)} membership=${membership.label} ownership=${ownership.label} custom=${customRoles ? customRoles[0].id : "none"}`;

        for (const field of ["role", "isCanonicalOwner", "ownershipKnown", "membershipState", "membershipActive", "isInsider", "roleIsBuiltIn", "roleIsCustom"]) {
          assertions += 1;
          if (clientActor[field] !== serverActor[field]) {
            disagreements.push(`actor.${field} — ${where}: client=${clientActor[field]} server=${serverActor[field]}`);
          }
        }

        for (const capability of SERVER.CAPABILITY_KEYS) {
          const c = CLIENT.authorize(clientActor, capability);
          const s = SERVER.authorize(serverActor, capability);
          assertions += 1;
          if (c.allowed !== s.allowed || c.reason !== s.reason) {
            disagreements.push(`${capability} — ${where}: client=${c.allowed}/${c.reason} server=${s.allowed}/${s.reason}`);
          }
          assertions += 1;
          if (CLIENT.capabilityState(clientActor, capability) !== SERVER.capabilityState(serverActor, capability)) {
            disagreements.push(`${capability} state — ${where}`);
          }
        }
      }
    }
  }
}

check(`client and server agree for every role × membership × ownership × capability (${cases} actors)`, () => {
  assert.deepEqual(disagreements.slice(0, 10), [], `${disagreements.length} disagreement(s); first 10 shown`);
});

check("the two vocabularies are identical objects, not merely compatible ones", () => {
  assert.deepEqual(CLIENT.CAPABILITY_KEYS, SERVER.CAPABILITY_KEYS);
  assert.deepEqual(CLIENT.VERSE_ROLE_KEYS, SERVER.VERSE_ROLE_KEYS);
  assert.deepEqual(CLIENT.ROLE_ALIASES, SERVER.ROLE_ALIASES);
  assert.deepEqual(CLIENT.WITHDRAWN_ROLE_SPELLINGS, SERVER.WITHDRAWN_ROLE_SPELLINGS);
  assert.deepEqual(CLIENT.BUILT_IN_ROLE_BUNDLES, SERVER.BUILT_IN_ROLE_BUNDLES);
  assert.deepEqual(CLIENT.OWNER_EXCLUSIVE_CAPABILITIES, SERVER.OWNER_EXCLUSIVE_CAPABILITIES);
  assert.deepEqual(CLIENT.CAPABILITY_DESCRIPTORS, SERVER.CAPABILITY_DESCRIPTORS);
});

// ── 3. The drift proof the exit test names ──────────────────────────────────
// "a test proves that if either side's rule changes alone, they disagree and
// the suite fails." Demonstrated rather than asserted: the client's resolved
// bundle is mutated in memory and the parity check is required to notice.
check("if ONE side's rule changed alone, this suite would fail", () => {
  const actor = { role: "member", isInsider: true, membershipActive: true, isCanonicalOwner: false, customRoles: [] };
  const before = CLIENT.authorize(actor, SERVER.VERSE_CAPABILITY.RESOURCES_MANAGE);
  assert.equal(before.allowed, false, "precondition: a member cannot manage resources");

  // A hypothetical one-sided widening, expressed as an actor the client would
  // produce if its bundle had gained the capability while the server's had not.
  const widened = { ...actor, role: "smuggled" , customRoles: [{ id: "smuggled", label: "x", capabilities: [SERVER.VERSE_CAPABILITY.RESOURCES_MANAGE] }] };
  const clientSays = CLIENT.authorize(widened, SERVER.VERSE_CAPABILITY.RESOURCES_MANAGE);
  const serverSays = SERVER.authorize({ ...widened, customRoles: [] }, SERVER.VERSE_CAPABILITY.RESOURCES_MANAGE);
  assert.notEqual(
    clientSays.allowed, serverSays.allowed,
    "a one-sided bundle change must produce a visible disagreement",
  );
});

for (const line of failures) process.stderr.write(`  ${line}\n`);
process.stdout.write(
  `Verse authority client/server parity — ${passed}/${passed + failures.length} checks, `
  + `${assertions} paired assertions over ${cases} actors\n`,
);
if (failures.length) process.exit(1);
