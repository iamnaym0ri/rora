#!/usr/bin/env node
// Command Panel V2 — Phase 0a. THE FREEZE SUITE.
// ---------------------------------------------------------------------------
//   node tests/commandPanelFreeze.contract.mjs
//
// Regenerates the command inventory and the intent surface from the live
// providers and registries, and compares them to the frozen files. Any drift
// fails, named to the exact command and property.
//
// Phase 0 replaces the panel's execution seam. Today a command that stops
// working looks identical to a command that works, because neither reports
// anything — so "we ran it and it seemed fine" is not evidence Phase 0 can use.
// This suite is the evidence: Phase 0 passes when it fails here in exactly the
// ways Phase 0 intended, and in no others.
//
// Regenerating the frozen files to make this pass is not a fix. It is the
// deletion of the only baseline that exists.
//
// Pure. No network, no DB, no browser.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { buildAll } from "./commandPanelFreeze/regenerate.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const FROZEN = resolve(HERE, "commandPanelFreeze/frozen");

let passed = 0;
const failures = [];
function assert(label, ok) {
  if (ok) { passed += 1; return; }
  failures.push(label);
}

function loadFrozen(name) {
  try {
    return JSON.parse(readFileSync(resolve(FROZEN, name), "utf8"));
  } catch (err) {
    failures.push(`[freeze] cannot read frozen/${name} — ${err.message}. Run tests/commandPanelFreeze/regenerate.mjs only if this is a first-time seed.`);
    return null;
  }
}

const live = buildAll();

// ── Value formatting for messages ───────────────────────────────────────────
// A failure that says "inventory mismatch" costs an hour. A failure that says
// which command and which property changed, from what to what, costs a minute.
function show(value) {
  if (value === null || value === undefined) return String(value);
  if (Array.isArray(value)) return `[${value.map(show).join(", ")}]`;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

// For a list-valued property, print the DELTA rather than both lists. The
// cross-reference sets run to 118 entries; dumping two of them to say one item
// moved is the "inventory mismatch" failure this suite exists to avoid, just
// with more characters.
function listDelta(a, b) {
  const A = new Set(a.map((x) => JSON.stringify(x)));
  const B = new Set(b.map((x) => JSON.stringify(x)));
  const removed = [...A].filter((x) => !B.has(x));
  const added   = [...B].filter((x) => !A.has(x));
  const parts = [];
  if (removed.length) parts.push(`removed ${removed.map((x) => JSON.parse(x)).map(show).join(", ")}`);
  if (added.length)   parts.push(`added ${added.map((x) => JSON.parse(x)).map(show).join(", ")}`);
  if (!parts.length)  parts.push(`reordered (${a.length} entries, same members)`);
  return parts.join("; ");
}

function diffObject(label, frozenObj, liveObj, keys) {
  for (const key of keys) {
    const a = frozenObj[key];
    const b = liveObj[key];
    if (JSON.stringify(a) === JSON.stringify(b)) { passed += 1; continue; }
    if (Array.isArray(a) && Array.isArray(b)) {
      failures.push(`${label} — \`${key}\` ${listDelta(a, b)}`);
      continue;
    }
    failures.push(`${label} — \`${key}\` changed from ${show(a)} to ${show(b)}`);
  }
}

// ── 1. Command inventory ────────────────────────────────────────────────────
const frozenInv = loadFrozen("command-inventory.json");
const liveInv = live["command-inventory.json"];

// Properties §6 requires the suite to fail on. `roleStates` covers the
// emitted-enabled / emitted-disabled / not-emitted tri-state per role fixture.
const FROZEN_COMMAND_PROPERTIES = [
  "provider", "source", "group", "section", "label", "description", "keywords",
  "requiredRole", "requiredCapability", "danger", "requiresConfirmation",
  "intent", "payloadShape", "embeddedSection", "priority", "telemetryKey", "badge",
  "roleStates", "designAuthorityStates", "capabilityGate", "intentResolves", "destinationShapes",
  "destinationSheets", "handlerBodyHash", "destinationComponents", "destinationHttp",
  "observableResultToCaller", "outcomeVisibleAtDestination", "confirmationToday",
  "panelDanger", "panelRequiresConfirmation", "panelConfirmAction", "panelExecutable",
  "terminalAuthority", "knownDefects", "dynamic", "archetypeKey", "retired",
  "ownerMembershipStates", "annotated",
  // SHEET ELIMINATION. Compared from the moment it exists, so the very first
  // migration shows up as a diff. Added to this list in the same commit that
  // added it to the generator — the omission this phase found five times over
  // was always a generator running ahead of its comparison list.
  "panelControlSurface", "panelControlSection",
];

if (frozenInv) {
  const key = (c) => `${c.recipeKey} / ${c.id}`;
  const frozenByKey = new Map(frozenInv.commands.map((c) => [key(c), c]));
  const liveByKey   = new Map(liveInv.commands.map((c) => [key(c), c]));

  for (const k of frozenByKey.keys()) {
    if (!liveByKey.has(k)) failures.push(`[inventory] command REMOVED: ${k} — it no longer renders for any role fixture`);
  }
  for (const k of liveByKey.keys()) {
    if (!frozenByKey.has(k)) failures.push(`[inventory] command ADDED: ${k} — not present in the frozen baseline`);
  }
  for (const [k, frozenCmd] of frozenByKey) {
    const liveCmd = liveByKey.get(k);
    if (!liveCmd) continue;
    diffObject(`[inventory] ${k}`, frozenCmd, liveCmd, FROZEN_COMMAND_PROPERTIES);
  }

  assert(`[inventory] command count is ${frozenInv.commandCount}`, liveInv.commandCount === frozenInv.commandCount);
  // SHEET ELIMINATION §H1, same defect at the top level. `globalExecutionDefects`
  // is the inventory's own defect ledger and `annotationProvenance` records where
  // the annotations came from; both were generated and neither was compared. A
  // defect ledger nothing enforces stays empty whether or not it should be.
  diffObject("[inventory] panel", frozenInv, liveInv, [
    "sections", "roleInputs", "recipes", "globalExecutionDefects", "annotationProvenance",
  ]);
}

// ── 2. Dynamic row templates ────────────────────────────────────────────────
const frozenDyn = loadFrozen("dynamic-templates.json");
if (frozenDyn) {
  const liveDyn = live["dynamic-templates.json"];
  const key = (t) => `${t.recipeKey} / ${t.family}`;
  const frozenByKey = new Map(frozenDyn.templates.map((t) => [key(t), t]));
  const liveByKey = new Map(liveDyn.templates.map((t) => [key(t), t]));
  for (const k of frozenByKey.keys()) if (!liveByKey.has(k)) failures.push(`[dynamic] row family REMOVED: ${k}`);
  for (const k of liveByKey.keys()) if (!frozenByKey.has(k)) failures.push(`[dynamic] row family ADDED: ${k}`);
  for (const [k, f] of frozenByKey) {
    const l = liveByKey.get(k);
    if (!l) continue;
    diffObject(`[dynamic] ${k}`, f, l, ["provider", "group", "section", "intent", "payloadShape", "varies", "appearsWhen", "labelPattern"]);
  }
}

// ── 3. Intent surface ───────────────────────────────────────────────────────
const frozenSurface = loadFrozen("intent-surface.json");
if (frozenSurface) {
  const liveSurface = live["intent-surface.json"];

  const frozenIntents = new Set(frozenSurface.arms.flatMap((a) => a.intents));
  const liveIntents = new Set(liveSurface.arms.flatMap((a) => a.intents));
  for (const i of frozenIntents) if (!liveIntents.has(i)) failures.push(`[intents] intent case REMOVED: ${i}`);
  for (const i of liveIntents) if (!frozenIntents.has(i)) failures.push(`[intents] intent case ADDED: ${i}`);

  const armKey = (a) => a.intents.join("|");
  const frozenArms = new Map(frozenSurface.arms.map((a) => [armKey(a), a]));
  const liveArms = new Map(liveSurface.arms.map((a) => [armKey(a), a]));
  for (const [k, f] of frozenArms) {
    const l = liveArms.get(k);
    if (!l) {
      failures.push(`[intents] handler arm RESHAPED: \`${k}\` no longer exists as one arm — its fall-through grouping changed`);
      continue;
    }
    // SHEET ELIMINATION §H1. `returnsTypedResult` was GENERATED here and never
    // COMPARED — the fifth time this suite has failed to measure something it
    // produces. It is not a constant nobody would notice changing: 34 arms
    // return a typed result and 101 do not, and 19 of the 34 are the
    // sheet-opening arms the elimination phase rewrites. Typed results are the
    // first item on the must-not-regress list, so an arm could stop returning
    // one while this suite still printed a full pass.
    //
    // `line` and `bodyChars` stay out deliberately: both are positional, and
    // `bodyHash` already certifies the content they would proxy for.
    diffObject(`[intents] ${k}`, f, l, ["destinationShapes", "sheets", "bodyHash", "hasOwnerGate", "callsAxios", "surfacesOutcome", "returnsTypedResult"]);
  }

  const frozenSheets = new Map(frozenSurface.sheets.map((s) => [s.key, s]));
  const liveSheets = new Map(liveSurface.sheets.map((s) => [s.key, s]));
  for (const k of frozenSheets.keys()) if (!liveSheets.has(k)) failures.push(`[sheets] sheet REMOVED from the registry: ${k}`);
  for (const k of liveSheets.keys()) if (!frozenSheets.has(k)) failures.push(`[sheets] sheet ADDED to the registry: ${k}`);
  for (const [k, f] of frozenSheets) {
    const l = liveSheets.get(k);
    if (!l) continue;
    diffObject(`[sheets] ${k}`, f, l, ["title", "component", "openedByAnyIntent"]);
  }

  diffObject("[intents] cross-reference", frozenSurface.crossReference, liveSurface.crossReference,
    ["intentsWithNoCommand", "commandIntentsWithNoCase", "commandsWhoseIntentHasNoCase", "unreachableSheets"]);

  diffObject("[intents] emitted-without-case", frozenSurface, liveSurface, ["emittedIntentsWithoutCase"]);
  assert(`[intents] emitted intent count is ${frozenSurface.emittedIntentCount}`,
    liveSurface.emittedIntentCount === frozenSurface.emittedIntentCount);
  assert(`[intents] case count is ${frozenSurface.caseCount}`, liveSurface.caseCount === frozenSurface.caseCount);
  assert(`[intents] handler arm count is ${frozenSurface.armCount}`, liveSurface.armCount === frozenSurface.armCount);
  assert(`[intents] unknown-intent handling is "${frozenSurface.defaultHandling}"`, liveSurface.defaultHandling === frozenSurface.defaultHandling);
}

// ── 4. Certification matrix ─────────────────────────────────────────────────
const frozenMatrix = loadFrozen("matrix-summary.json");
if (frozenMatrix) {
  const liveMatrix = live["matrix-summary.json"];
  diffObject("[matrix] full", frozenMatrix.full, liveMatrix.full, ["declaredProduct", "generated", "mountable", "excluded"]);
  diffObject("[matrix] fast", frozenMatrix.fast, liveMatrix.fast, ["declaredProduct", "generated", "mountable", "excluded"]);
  diffObject("[matrix] axes", frozenMatrix.axes, liveMatrix.axes,
    ["recipeLayoutPairs", "roleInputs", "lifecycle", "designAuthority", "panelEnabled"]);
  assert("[matrix] full product reconciles with generated case count",
    liveMatrix.full.declaredProduct === liveMatrix.full.generated);
}

// ── 5. Every destination the generator analyses ────────────────────────────
// Earlier versions generated embedded destination analyses but only compared
// the subset reached by a frozen command row. Rail-only sections could change
// while the freeze stayed green. This artifact compares every generated key,
// and derives the property list from each object so a newly generated field
// cannot silently escape the comparison list.
const frozenDestinations = loadFrozen("destination-behaviour.json");
if (frozenDestinations) {
  const liveDestinations = live["destination-behaviour.json"];
  for (const lane of ["sheets", "embedded"]) {
    const frozenEntries = frozenDestinations[lane] || {};
    const liveEntries = liveDestinations[lane] || {};
    const frozenKeys = Object.keys(frozenEntries).sort();
    const liveKeys = Object.keys(liveEntries).sort();
    if (JSON.stringify(frozenKeys) === JSON.stringify(liveKeys)) passed += 1;
    else failures.push(`[destinations] ${lane} keys ${listDelta(frozenKeys, liveKeys)}`);
    for (const key of frozenKeys) {
      if (!liveEntries[key]) continue;
      const properties = Array.from(new Set([
        ...Object.keys(frozenEntries[key]),
        ...Object.keys(liveEntries[key]),
      ])).sort();
      diffObject(`[destinations] ${lane}.${key}`, frozenEntries[key], liveEntries[key], properties);
    }
  }
}

// ── Summary ─────────────────────────────────────────────────────────────────
const total = passed + failures.length;
if (failures.length) {
  console.log(failures.map((f) => `✗ ${f}`).join("\n"));
  console.log("");
  console.log("The frozen baseline and the live panel disagree. If this change was");
  console.log("intended, say so in the phase report and regenerate deliberately:");
  console.log("  node tests/commandPanelFreeze/regenerate.mjs");
}
console.log(`Command Panel freeze (Phase 0a) — ${passed}/${total} passed`);
if (failures.length) process.exit(1);
