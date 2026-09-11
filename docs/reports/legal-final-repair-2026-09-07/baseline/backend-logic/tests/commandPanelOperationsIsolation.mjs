#!/usr/bin/env node
// Command Panel V2 — Phase 2 isolation proof.
//
// Modelled on translationCoreIsolation.mjs: comments are stripped before the
// crude grep so boundary rationale can name the thing being kept out. Code in
// the panel surface and compiler contract may not name a recipe.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const PANEL_DIR = resolve(ROOT, "rora-frontend/src/blocks/features");
const CONTRACT_FILES = [
  resolve(ROOT, "rora-frontend/src/commands/commandPanelContract.js"),
  resolve(ROOT, "backend-logic/verseArch/templateCompiler/commandPanelContract.cjs"),
];

const RECIPE_TOKENS = Object.freeze([
  "channel_hub", "channelHub", "ChannelHub",
  "reader", "Reader",
  "showcase_wall", "showcase", "Showcase",
  "hearth", "Hearth",
  "open_hours", "openHours", "OpenHours",
  "discovery_loop", "discoveryLoop", "DiscoveryLoop",
  "collection_atlas", "collectionAtlas", "CollectionAtlas",
]);

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .split("\n")
    .map((line) => {
      const index = line.indexOf("//");
      return index === -1 ? line : line.slice(0, index);
    })
    .join("\n");
}

// SHEET ELIMINATION. The control-surface renderer is named `commandPanel*.jsx`
// so this glob picks it up by construction rather than by someone remembering
// to add it — the reason twenty recipe-specific sheet components were able to
// live one directory away from a grep that would have refused them.
const panelFiles = readdirSync(PANEL_DIR)
  .filter((name) => /^commandPanel.*\.jsx$/.test(name))
  .map((name) => resolve(PANEL_DIR, name));
// The sheet host is now in scope too. NOTE WHAT THIS DOES AND DOES NOT PROVE:
// `actionSheetBlock.jsx` passes the token grep today and always has, because
// its recipe-specificity was never spelled as a recipe IDENTIFIER — it is
// domain knowledge (a channel has a slug, a kind, a write policy and a posting
// mode). Including it prevents a regression; it does not measure the phase.
// The registry census below is the instrument that can.
const SHEET_HOST = resolve(PANEL_DIR, "actionSheetBlock.jsx");
const files = [...panelFiles, SHEET_HOST, ...CONTRACT_FILES];
const offenders = [];

for (const file of files) {
  const code = stripComments(readFileSync(file, "utf8"));
  for (const token of RECIPE_TOKENS) {
    if (new RegExp(`\\b${token}\\b`).test(code)) {
      offenders.push(`${relative(ROOT, file)} :: ${token}`);
    }
  }
}

assert.deepEqual(offenders, [], `panel/compiler contract names recipes:\n  ${offenders.join("\n  ")}`);

const resources = stripComments(readFileSync(resolve(PANEL_DIR, "commandPanelResourcesSection.jsx"), "utf8"));
assert.match(resources, /unattachedScopes\.map\(/, "resource attach affordances must be descriptor-driven");
assert.match(resources, /attachDeclaredScope\(/, "resource attachment must use the generic declared-scope adapter");

const controlSurface = stripComments(readFileSync(resolve(PANEL_DIR, "commandPanelControlSurface.jsx"), "utf8"));
assert.match(controlSurface, /readSurfaceSourceKeys\(surface\)/, "a surface must derive its source dependencies from its declaration");
assert.match(controlSurface, /sources\.filter\(/, "a surface must not fetch unrelated request-backed sources");

const members = stripComments(readFileSync(resolve(PANEL_DIR, "commandPanelMembersSection.jsx"), "utf8"));
assert.match(members, /data-role="command-panel-member-preview"/, "the Phase 4 member account must render inside the panel");
assert.match(members, /data-account-neutrality="recipe-neutral"/, "the in-panel account must stay recipe-neutral");
assert.doesNotMatch(members, /OPEN_CHANNEL_HUB_ACCOUNT/, "the neutral account must not fall back to a recipe overlay");

const compiler = stripComments(readFileSync(
  resolve(ROOT, "backend-logic/verseArch/templateCompiler/compiler.cjs"),
  "utf8",
));
assert.match(
  compiler,
  /require\('\.\/commandPanelContract\.cjs'\)/,
  "the compiler must consume the isolated operations contract",
);
assert.match(
  compiler,
  /capabilities:\s*buildCommandPanelCapabilities\(recipeKey,\s*recipe\)/,
  "the compiler must derive capabilities from the recipe declaration",
);
assert.doesNotMatch(
  compiler,
  /defaultPanelCapabilities/,
  "the deleted recipe-default branch must not return to the compiler",
);

// ── SHEET ELIMINATION — the registry census ────────────────────────────────
//
// THE PROGRESS METER AND THE FINISH LINE. The exit test's first clause is
// "`actionSheetBlock.jsx` contains no recipe-specific component", and no token
// grep can see that: the components name domain nouns, not recipes. What CAN
// be measured is the registry itself.
//
// Every registered sheet is listed here with its disposition. Removing one
// requires deleting its line, which makes each deletion a deliberate, reviewed
// act rather than a diff nobody reads — and ADDING one fails, which closes the
// door this phase exists to close. When `migrate` and `flip` are both empty,
// the first clause of the exit test is met.
const SHEET_DISPOSITIONS = Object.freeze({
  // The panel itself. Never leaves.
  commandPanel: "panel",

  // ── RETAINED, and the count is why ────────────────────────────────────────
  //
  // These ten no longer render for the Command Panel: every panel row that
  // reached them is a declared control surface now, and the panel does not
  // hand off. The COMPONENT survives because the Verse runtime opens it from
  // its own UI, and the number beside each one is how many non-panel files
  // emit its intent — measured, not assumed. Deleting them would break that
  // many live entry points, which is the 7.2 §H6 rule applied.
  //
  // Converting those call sites is a product decision (a 520px modal on the
  // channel list would become the full Command Panel), not a migration, and it
  // is reported rather than taken.
  reportTarget: "runtime",        // 9 non-panel emitters, incl. chatBlock per-message Report
  invite: "runtime",              // 5, incl. the drawer, member rail and strip
  pinnedPanel: "runtime",         // 4, incl. the Switchboard runtime
  requestAccess: "runtime",       // 3, incl. the restricted composer
  createChannel: "runtime",       // 2, channel list + empty state
  createChatroom: "runtime",      // 1, chatroom rail (+1 for OPEN_ROOM_CREATE_SHEET)
  editChatroom: "runtime",        // 1, channel list
  editChannel: "runtime",         // 1, channel list
  accessRequests: "runtime",      // 1, verse strip
  // No command reaches it and no declaration can: a control surface binds to a
  // commandId, and this one is opened only by the suggested-channels block.
  // Structurally the same case as deferredFeature.
  acceptSuggested: "runtime",     // 1, suggested channels

  // ── Argued exceptions ─────────────────────────────────────────────────────
  designCustomize: "retire",      // Design Studio is the successor authority
  deferredFeature: "exception",   // not panel-reachable; a Verse-surface tab

  // ── Deleted this phase. Kept listed so a reappearance is loud. ────────────
  memberList: "delete",           // superseded by the Members section
  memberModeration: "delete",     // dead everywhere, and superseded
  supportStatus: "delete",        // support is not_applicable in all seven recipes
  verseStats: "delete",           // section flip: Analytics is embedded
  recipeDiagnostics: "delete",    // section flip: Diagnostics is embedded
  auditHistory: "delete",         // migrated to a declared read-list
  moderationQueue: "delete",      // migrated to a declared queue
  restrictedChannels: "delete",   // server endpoint built; migrated to a declared read-list
});

const hostSource = readFileSync(SHEET_HOST, "utf8");
const registryBlock = hostSource.slice(hostSource.indexOf("const SHEET_REGISTRY = {"));
const registered = Array.from(
  registryBlock.slice(0, registryBlock.indexOf("\n};")).matchAll(/^\s{2}([A-Za-z][A-Za-z0-9]*):\s*\{/gm),
  (match) => match[1],
);

assert.ok(registered.length > 0, "the sheet registry could not be parsed — the census cannot measure what it cannot read");

const undeclared = registered.filter((key) => !(key in SHEET_DISPOSITIONS));
assert.deepEqual(undeclared, [],
  `a sheet was ADDED to the registry with no disposition: ${undeclared.join(", ")}.\n`
  + "  Every sheet is being eliminated. A new one needs an argument, not a registry line.");

const removed = Object.keys(SHEET_DISPOSITIONS).filter((key) => !registered.includes(key));
// A sheet listed as deleted that is STILL registered means a deletion was
// announced and not performed — the "registered but unreachable" state Phase 0a
// found, arrived at from the other direction.
const undeleted = registered.filter((key) => SHEET_DISPOSITIONS[key] === "delete");
assert.deepEqual(undeleted, [],
  `these sheets are recorded as deleted but are still registered: ${undeleted.join(", ")}`);

const outstanding = registered.filter((key) => {
  const disposition = SHEET_DISPOSITIONS[key];
  return disposition === "migrate" || disposition === "flip";
});
const runtimeOnly = registered.filter((key) => SHEET_DISPOSITIONS[key] === "runtime");

console.log(`Command Panel operations isolation — ${files.length} files clean; resources are contract-driven and member accounts are recipe-neutral`);
console.log(
  `Sheet elimination census — ${registered.length} registered, ${removed.length} removed, `
  + `${outstanding.length} still to move (${outstanding.join(", ") || "none"}), `
  + `${runtimeOnly.length} retained for the Verse runtime`,
);
