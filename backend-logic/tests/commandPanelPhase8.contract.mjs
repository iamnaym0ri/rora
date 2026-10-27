// Command Panel V2 — Phase 8 terminal contract.
//
// Drives the real command providers, parser, handler registry, result contract,
// and certification-role fixtures. The parser is intentionally tested as a
// resolver of row + handler references, never as a string-to-intent compiler.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  DESIGN_AUTHORITY_STATES,
  RECIPE_LAYOUT_PAIRS,
  RETIRED_RECIPE_KEYS,
  ROLE_INPUTS,
  buildContext,
} from "./commandPanelFreeze/contexts.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../..");
const FRONTEND = (path) => resolve(REPO_ROOT, "rora-frontend/src", path);

const registry = await import(FRONTEND("commands/commandRegistry.js"));
const handlers = await import(FRONTEND("commands/commandHandlerRegistry.js"));
const results = await import(FRONTEND("commands/commandResult.js"));
const terminal = await import(FRONTEND("commands/commandTerminal.js"));

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
  } catch (error) {
    failures.push(`${name}\n    ${error.stack || error.message}`);
  }
}

function row(overrides = {}) {
  return {
    id: "resources:add",
    label: "Add resource",
    description: "Open the resource library and add something.",
    keywords: ["resource", "library"],
    group: "resources",
    intent: "OPEN_COMMAND_PANEL",
    payload: { initialSection: "resources" },
    enabled: true,
    ...overrides,
  };
}

const memberRow = row({
  id: "members:open-directory",
  label: "Open member directory",
  group: "communication",
  intent: "OPEN_COMMAND_PANEL",
  payload: { initialSection: "members" },
});
const members = [
  { id: 11, username: "wren", display_name: "Wren Vale", role: "member", status: "active" },
  { id: 12, username: "wrenfield", display_name: "Wren Field", role: "member", status: "active" },
  { id: 13, username: "mora", display_name: "Mora Lane", role: "mod", status: "active" },
];
const channelRows = [
  row({
    id: "nav:channel:21",
    label: "Go to channel: #general",
    group: "navigation",
    intent: "SELECT_CHANNEL",
    payload: { channelId: 21, channelSlug: "general", channel: { id: 21, name: "General", slug: "general" } },
  }),
  row({
    id: "nav:channel:22",
    label: "Go to channel: #garden",
    group: "navigation",
    intent: "SELECT_CHANNEL",
    payload: { channelId: 22, channelSlug: "garden", channel: { id: 22, name: "Garden", slug: "garden" } },
  }),
];

await test("[parser/source] terminal source contains no literal handler intent and no intent property construction", () => {
  const source = readFileSync(FRONTEND("commands/commandTerminal.js"), "utf8");
  assert.equal(/['"](?:OPEN|RESET|FOCUS|SELECT|ENTER|READER|SHOWCASE|COLLECTION|DISCOVERY)_[A-Z0-9_]+['"]/.test(source), false);
  assert.equal(/\bintent\s*:/.test(source), false);
  assert.match(source, /handlerFor\(command\.intent\)/);
});

await test("[parser] an exact command resolves to the registry's exact handler object", () => {
  const command = row();
  const out = terminal.resolveTerminalInput({ input: "resources:add", commands: [command] });
  assert.equal(out.ok, true);
  assert.strictEqual(out.command, command);
  assert.strictEqual(out.handler, handlers.handlerFor(command.intent));
});

await test("[parser] a forged manifest row cannot produce a handler reference", () => {
  for (const intent of ["FORGED_MANIFEST_INTENT", "ARCHIVE_CHANNEL"]) {
    const out = terminal.resolveTerminalInput({
      input: "manifest:forged",
      commands: [row({ id: "manifest:forged", label: "Forged", intent })],
    });
    assert.equal(out.ok, false, intent);
    assert.equal(out.result.state, results.COMMAND_RESULT_STATE.FAILED, intent);
    assert.equal(out.result.reason, results.COMMAND_REASON.NOT_PANEL_EXECUTABLE, intent);
  }
});

await test("[parser] ambiguity is a typed refusal, never first-match selection", () => {
  const out = terminal.resolveTerminalInput({
    input: "res",
    commands: [row(), row({ id: "resources:search", label: "Search resources" })],
  });
  assert.equal(out.ok, false);
  assert.equal(out.result.state, results.COMMAND_RESULT_STATE.FAILED);
  assert.equal(out.result.reason, results.COMMAND_REASON.AMBIGUOUS_COMMAND);
});

await test("[parser] unknown command, missing argument, unresolved argument, ambiguity, and denial stay distinct", () => {
  const unknown = terminal.resolveTerminalInput({ input: "does-not-exist", commands: [memberRow] });
  const missing = terminal.resolveTerminalInput({ input: "@", commands: [memberRow], members });
  const unresolved = terminal.resolveTerminalInput({ input: "@nobody", commands: [memberRow], members });
  const ambiguous = terminal.resolveTerminalInput({ input: "@wr", commands: [memberRow], members });
  const denied = terminal.resolveTerminalInput({
    input: "members:open-directory",
    commands: [{ ...memberRow, enabled: false, disabledReason: "Members require standing." }],
  });
  assert.deepEqual(
    [unknown, missing, unresolved, ambiguous, denied].map((entry) => entry.result.reason),
    [
      results.COMMAND_REASON.UNKNOWN_COMMAND,
      results.COMMAND_REASON.ARGUMENT_REQUIRED,
      results.COMMAND_REASON.ARGUMENT_NOT_FOUND,
      results.COMMAND_REASON.ARGUMENT_AMBIGUOUS,
      results.COMMAND_REASON.PERMISSION_DENIED,
    ],
  );
  for (const entry of [unknown, missing, unresolved, ambiguous, denied]) {
    assert.ok(entry.result.message, entry.result.reason);
  }
});

await test("[sigil:@] a unique member augments the existing directory row and preserves its handler", () => {
  const out = terminal.resolveTerminalInput({
    input: "@mora",
    commands: [memberRow],
    members,
    membersStatus: "ready",
  });
  assert.equal(out.ok, true);
  assert.equal(out.command.id, memberRow.id);
  assert.equal(out.command.intent, memberRow.intent);
  assert.equal(out.command.payload.initialMemberId, 13);
  assert.equal(out.command.payload.initialMemberQuery, "mora");
  assert.strictEqual(out.handler, handlers.handlerFor(memberRow.intent));
});

await test("[sigil:@] no emitted member row means the namespace stays unreachable", () => {
  const out = terminal.resolveTerminalInput({ input: "@mora", commands: [], members });
  assert.equal(out.ok, false);
  assert.equal(out.result.state, results.COMMAND_RESULT_STATE.UNAVAILABLE);
  assert.equal(out.result.reason, results.COMMAND_REASON.ARGUMENT_NOT_SUPPORTED);
});

await test("[sigil:#] channels resolve only through hydrated dynamic command rows", () => {
  const out = terminal.resolveTerminalInput({ input: "#general", commands: channelRows });
  assert.equal(out.ok, true);
  assert.strictEqual(out.command, channelRows[0]);
  assert.strictEqual(out.handler, handlers.handlerFor(channelRows[0].intent));
  const absent = terminal.resolveTerminalInput({ input: "#private", commands: channelRows });
  assert.equal(absent.ok, false);
  assert.equal(absent.result.reason, results.COMMAND_REASON.ARGUMENT_NOT_FOUND);
});

await test("[suggestions] slash command input returns the exact supplied row objects, including disabled rows", () => {
  const rows = [row(), { ...memberRow, enabled: false, disabledReason: "No access." }, ...channelRows];
  const suggestions = terminal.terminalSuggestions({ input: "/", commands: rows, members });
  assert.equal(suggestions.length, rows.length);
  suggestions.forEach((suggestion, index) => assert.strictEqual(suggestion, rows[index]));
  assert.ok(suggestions.some((suggestion) => suggestion.enabled === false));
});

await test("[completion] Tab text preserves command, member, and channel namespaces", () => {
  const command = row();
  const memberSuggestion = terminal.terminalSuggestions({
    input: "@mo",
    commands: [memberRow],
    members,
  })[0];
  const channelSuggestion = terminal.terminalSuggestions({
    input: "#gar",
    commands: channelRows,
  })[0];

  assert.equal(terminal.terminalCompletionText({ input: "add res", suggestion: command }), "Add resource");
  assert.equal(terminal.terminalCompletionText({ input: "/add res", suggestion: command }), "/Add resource");
  assert.equal(terminal.terminalCompletionText({ input: "@mo", suggestion: memberSuggestion }), "@mora");
  assert.equal(terminal.terminalCompletionText({ input: "#gar", suggestion: channelSuggestion }), "#garden");
});

await test("[sigil:@] a disabled directory row exposes only its own denial and never leaks the roster", () => {
  const disabled = { ...memberRow, enabled: false, disabledReason: "Members require standing." };
  const suggestions = terminal.terminalSuggestions({ input: "@wr", commands: [disabled], members });
  assert.equal(suggestions.length, 1);
  assert.strictEqual(suggestions[0].terminalCommand, disabled);
  assert.equal(suggestions[0].enabled, false);
  assert.equal(suggestions[0].label, "@members");
  assert.equal(suggestions[0].description, disabled.disabledReason);
});

// Exact promise check over the same fourteen role inputs frozen in Phase 0a.
// The terminal receives the real provider output and must return it unchanged;
// this is intentionally identity-sensitive so cloning, re-gating, or dropping
// a disabled row fails even if ids happen to remain equal.
const canonicalPairs = RECIPE_LAYOUT_PAIRS.filter((pair) => pair.canonical);
const recipePairs = [
  ...canonicalPairs,
  ...RETIRED_RECIPE_KEYS.map((recipeKey) => ({ recipeKey, layoutId: null })),
];
for (const pair of recipePairs) {
  for (const role of ROLE_INPUTS) {
    for (const designAuthority of DESIGN_AUTHORITY_STATES) {
      await test(`[suggestions/parity] ${pair.recipeKey} / ${role.key} / ${designAuthority}`, () => {
        const context = buildContext({
          recipeKey: pair.recipeKey,
          layoutId: pair.layoutId,
          role,
          lifecycle: "active",
          designAuthority,
          panelEnabled: true,
        });
        const rows = registry.getVerseCommands(context);
        const suggestions = terminal.terminalSuggestions({ input: "/", commands: rows });
        assert.equal(suggestions.length, rows.length);
        suggestions.forEach((suggestion, index) => assert.strictEqual(suggestion, rows[index]));
      });
    }
  }
}

await test("[results] every typed state receives complete prose", () => {
  const samples = [
    results.completed(),
    results.accepted(),
    results.cancelled(),
    results.failed(results.COMMAND_REASON.UNKNOWN_COMMAND, null),
    results.unavailable(results.COMMAND_REASON.DEPENDENCY_DOWN, null),
    results.partiallyApplied({ applied: ["one"], notApplied: ["two"], message: null }),
  ];
  for (const sample of samples) {
    const completed = terminal.completeTerminalResult(sample, {
      command: row(),
      input: "resources:add",
      handler: handlers.handlerFor("OPEN_COMMAND_PANEL"),
    });
    assert.equal(typeof completed.message, "string", sample.state);
    assert.ok(completed.message.trim(), sample.state);
  }
});

await test("[settlement] refusals, cancellation, embedded work, and direct API stay; successful handoffs leave", () => {
  const embedded = handlers.handlerFor("OPEN_COMMAND_PANEL");
  const direct = handlers.handlerFor("RESET_DESIGN_TO_DEFAULT");
  const sheet = handlers.handlerFor("OPEN_INVITE_SHEET");
  const runtime = handlers.handlerFor("SHOWCASE_RUNTIME_ACTION");
  assert.equal(terminal.shouldKeepCommandPanelOpen(results.accepted(), embedded), true);
  assert.equal(terminal.shouldKeepCommandPanelOpen(results.completed(), direct), true);
  assert.equal(terminal.shouldKeepCommandPanelOpen(results.cancelled(), direct), true);
  assert.equal(terminal.shouldKeepCommandPanelOpen(results.failed(results.COMMAND_REASON.BACKEND_REJECTED, "No."), sheet), true);
  assert.equal(terminal.shouldKeepCommandPanelOpen(results.unavailable(results.COMMAND_REASON.RUNTIME_NOT_MOUNTED, "No."), runtime), true);
  assert.equal(terminal.shouldKeepCommandPanelOpen(results.accepted(), sheet), false);
  assert.equal(terminal.shouldKeepCommandPanelOpen(results.accepted(), runtime), false);
});

await test("[confirmation] production execution still resolves confirmation before emitting", () => {
  const source = readFileSync(FRONTEND("blocks/features/commandPanelBlock.jsx"), "utf8");
  const confirmationIndex = source.indexOf("const confirmation = resolveConfirmation(command)");
  const emitIndex = source.indexOf("raw = await emitIntent({", confirmationIndex);
  assert.ok(confirmationIndex > 0);
  assert.ok(emitIndex > confirmationIndex);
  assert.match(source, /return settle\(cancelled\(\{ message: null \}\), \{ keepOpen: true \}\)/);
});

await test("[rendering] the body receipt is persistent, accessible, and explicitly clearable", async () => {
  const source = readFileSync(FRONTEND("commands/commandTerminalResult.jsx"), "utf8");
  assert.match(source, /data-role="command-panel-terminal-result"/);
  assert.match(source, /data-role="command-panel-terminal-clear"/);
  assert.match(source, /role=\{attention \? "alert" : "status"\}/);
  // VERSE-B6S2 CP03 (android 86a9781b): a partial receipt says what was saved
  // and what wasn't in its MESSAGE; the raw applied/notApplied keys ("primary",
  // "roles_saved") are no longer printed (the owner: no meaningless metadata).
  // Equivalent guarantee: the receipt renders the message, every client
  // partiallyApplied(...) call carries one, and the server-answer path builds it
  // from BOTH lists. Either the old rendering or this one satisfies the test.
  const rendersLists = /result\.applied/.test(source) && /result\.notApplied/.test(source);
  if (!rendersLists) {
    assert.match(source, /\{result\.message\}/);
    const { execFileSync } = await import("node:child_process");
    const files = execFileSync("grep", ["-rlE", "partiallyApplied\\(", resolve(REPO_ROOT, "rora-frontend/src")], { encoding: "utf8" })
      .split("\n").filter((f) => f && !f.endsWith("/commandResult.js"));
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const call of text.matchAll(/partiallyApplied\(\{([\s\S]*?)\}\)/g)) {
        assert.match(call[1], /\bmessage\b/, `${file.split("/src/")[1]}: a partial result without a message`);
      }
    }
    const outcome = readFileSync(FRONTEND("commands/commandOutcome.js"), "utf8");
    assert.match(outcome, /outcome\.applied/);
    assert.match(outcome, /outcome\.notApplied/);
  }
});

await test("[isolation] terminal code names no recipe or service", () => {
  const sources = [
    readFileSync(FRONTEND("commands/commandTerminal.js"), "utf8"),
    readFileSync(FRONTEND("commands/commandTerminalResult.jsx"), "utf8"),
  ].join("\n").replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  for (const forbidden of [
    "channel_hub", "showcase_wall", "open_hours", "discovery_loop", "collection_atlas",
    "serviceKey", "service_key",
  ]) {
    assert.equal(sources.includes(forbidden), false, forbidden);
  }
});

if (failures.length) {
  console.error(failures.join("\n\n"));
  console.error(`Command Panel Phase 8 contract — ${passed}/${passed + failures.length} passed`);
  process.exitCode = 1;
} else {
  console.log(`Command Panel Phase 8 contract — ${passed}/${passed} passed`);
}
