// parking2 §8 — Command Panel build smoke.
//
// Pure-Node script. Imports the registry directly (no React, no JSX),
// exercises the provider pipeline with a small set of synthetic
// contexts, and asserts the production-grade guarantees:
//
//   1. Channel Hub owner sees the real (non-OPEN_DEFERRED_FEATURE)
//      destinations for support / diagnostics / stats / restricted.
//   2. Member-role filter disables owner-only commands rather than
//      silently dropping them.
//   3. Future-recipe context with manifest commands produces archetype
//      commands AND the manifest entries, normalized as `source=manifest`.
//   4. Malformed manifest commands are dropped (not thrown).
//   5. `commandPanel.enabled === false` returns [] (no commands, no
//      panel).
//   6. Unsupported capability families are filtered out.
//
// Run via:  node rora-frontend/tests/smoke/commandPanel.smoke.mjs

import {
  getVerseCommands,
  isCommandPanelEnabled,
} from "../../src/commands/commandRegistry.js";
import {
  validateManifestCommand,
  sanitizeManifestCommand,
} from "../../src/commands/providers/manifestCommands.js";

let failures = 0;
function assert(label, condition, detail) {
  if (condition) {
    process.stdout.write(`  ok    ${label}\n`);
    return;
  }
  failures += 1;
  process.stdout.write(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}\n`);
}

function manifestChannelHub(overrides) {
  return {
    recipe:    { key: "channel_hub" },
    archetype: "chat_community",
    runtime: {
      commandPanel: {
        enabled:    true,
        recipeKey:  "channel_hub",
        archetype:  "chat_community",
        capabilities: {
          navigation: true, communication: true, owner: true,
          moderation: true, support: true, stats: true,
          design: true, setup: true, diagnostics: true,
        },
        ...(overrides?.commandPanel || {}),
      },
      supportState: { chat: "ok", presence: "ok" },
    },
    ...overrides?.manifest,
  };
}

function rawPayloadFixture(supportState) {
  return {
    verse: {
      supportState: supportState || { chat: "ok", presence: "ok" },
      members: [{ id: 1, role: "owner", display_name: "Owner" }],
    },
  };
}

function verseRoomsFixture() {
  return [
    {
      id: 10, name: "Welcome", slug: "welcome",
      channels: [
        { id: 100, slug: "announcements", name: "announcements", read_policy: "public", write_policy: "owner" },
      ],
    },
    {
      id: 11, name: "Community", slug: "community",
      channels: [
        { id: 110, slug: "general", name: "general", read_policy: "public", write_policy: "public" },
      ],
    },
  ];
}

function findCommand(commands, id) {
  return commands.find((c) => c.id === id) || null;
}

process.stdout.write("\n[1] Channel Hub owner — real destinations\n");
{
  const commands = getVerseCommands({
    manifest:    manifestChannelHub(),
    rawPayload:  rawPayloadFixture(),
    verseRooms:  verseRoomsFixture(),
    routeState:  { activeRoomId: 10, activeChannelId: 100 },
    recipeState: { setup_tasks: [], pins: [], access_requests: [] },
    role:        "owner",
  });

  const support = findCommand(commands, "support:status");
  assert("support:status uses OPEN_SUPPORT_STATUS_SHEET intent",
    support && support.intent === "OPEN_SUPPORT_STATUS_SHEET",
    support && `intent=${support.intent}`);
  const diag = findCommand(commands, "diagnostics:recipe");
  assert("diagnostics:recipe uses OPEN_RECIPE_DIAGNOSTICS_SHEET intent",
    diag && diag.intent === "OPEN_RECIPE_DIAGNOSTICS_SHEET",
    diag && `intent=${diag.intent}`);
  const overview = findCommand(commands, "stats:verse-overview");
  assert("stats:verse-overview uses OPEN_VERSE_STATS_SHEET intent",
    overview && overview.intent === "OPEN_VERSE_STATS_SHEET",
    overview && `intent=${overview.intent}`);
  const mod = findCommand(commands, "moderation:queue");
  assert("moderation:queue uses OPEN_MODERATION_QUEUE_SHEET intent",
    mod && mod.intent === "OPEN_MODERATION_QUEUE_SHEET",
    mod && `intent=${mod.intent}`);
  const restricted = findCommand(commands, "moderation:restricted-channels");
  assert("moderation:restricted-channels uses OPEN_RESTRICTED_CHANNELS_SHEET intent",
    restricted && restricted.intent === "OPEN_RESTRICTED_CHANNELS_SHEET",
    restricted && `intent=${restricted.intent}`);

  const ids = new Set(commands.map((c) => c.id));
  assert("no duplicate command ids after dedupe", ids.size === commands.length);
}

process.stdout.write("\n[2] Member — owner commands surface as disabled (not dropped)\n");
{
  const commands = getVerseCommands({
    manifest:    manifestChannelHub(),
    rawPayload:  rawPayloadFixture(),
    verseRooms:  verseRoomsFixture(),
    routeState:  { activeRoomId: 10, activeChannelId: 100 },
    recipeState: { setup_tasks: [], pins: [], access_requests: [] },
    role:        "member",
  });

  const invite = findCommand(commands, "comms:invite");
  assert("owner-only invite remains visible to member", !!invite);
  assert("owner-only invite is disabled for member", invite && invite.enabled === false);
  assert("disabled command carries a reason", invite && typeof invite.disabledReason === "string" && invite.disabledReason.length > 0);
}

process.stdout.write("\n[3] Future recipe — archetype + manifest commands compose\n");
{
  const manifest = manifestChannelHub({
    commandPanel: {
      recipeKey: "future_recipe",
      capabilities: { moderation: false, stats: false },
      commands: [
        {
          id: "future:open-thing",
          label: "Open the thing",
          intent: "OPEN_THING",
          group: "navigation",
          telemetryKey: "command.future.open_thing",
        },
        { id: "future:bad-cmd", label: "Missing intent" }, // must be dropped
        { id: "", label: "Missing id", intent: "X" },      // must be dropped
        {
          id: "future:unknown-group",
          label: "Unknown group falls back",
          intent: "OPEN_THING",
          group: "totally-unknown",
        },
      ],
    },
  });
  manifest.recipe.key = "future_recipe";

  const commands = getVerseCommands({
    manifest,
    rawPayload:  rawPayloadFixture(),
    verseRooms:  verseRoomsFixture(),
    routeState:  {},
    recipeState: { setup_tasks: [], pins: [], access_requests: [] },
    role:        "owner",
  });

  const future = findCommand(commands, "future:open-thing");
  assert("manifest command renders", !!future);
  assert("manifest command tagged as manifest source",
    future && future.source === "manifest", future && `source=${future.source}`);
  const badCmd = findCommand(commands, "future:bad-cmd");
  assert("missing-intent manifest command is dropped", !badCmd);
  const unknownGroup = findCommand(commands, "future:unknown-group");
  assert("unknown group is mapped to 'other'",
    unknownGroup && unknownGroup.group === "other",
    unknownGroup && `group=${unknownGroup.group}`);

  const archetypeCmd = findCommand(commands, "comms:view-members");
  assert("chat_community archetype commands still present for future_recipe",
    !!archetypeCmd);

  const supportCmd = findCommand(commands, "support:status");
  assert("channel_hub recipe provider does NOT run for future_recipe",
    !supportCmd);
}

process.stdout.write("\n[4] Manifest command shape — direct validator/sanitizer\n");
{
  assert("validate rejects null", validateManifestCommand(null).ok === false);
  assert("validate rejects missing-id",
    validateManifestCommand({ label: "x", intent: "Y" }).ok === false);
  assert("validate rejects missing-label",
    validateManifestCommand({ id: "x", intent: "Y" }).ok === false);
  assert("validate rejects missing-intent",
    validateManifestCommand({ id: "x", label: "x" }).ok === false);
  assert("validate accepts minimal shape",
    validateManifestCommand({ id: "a", label: "b", intent: "C" }).ok === true);

  const sanitized = sanitizeManifestCommand({
    id: "x", label: "y", intent: "Z",
    group: "navigation", payload: { a: 1, b: ["c"] },
    requiredRole: "owner",
  });
  assert("sanitize tags source=manifest", sanitized && sanitized.source === "manifest");
  assert("sanitize preserves payload", sanitized && sanitized.payload.a === 1);

  const bad = sanitizeManifestCommand({
    id: "x", label: "y", intent: "Z",
    payload: { fn: () => 1 },
  });
  assert("non-JSON payload coerced to {}",
    bad && typeof bad.payload === "object" && Object.keys(bad.payload).length === 0);
}

process.stdout.write("\n[5] commandPanel.enabled=false suppresses commands\n");
{
  const manifest = manifestChannelHub({
    commandPanel: { enabled: false },
  });
  assert("isCommandPanelEnabled returns false",
    isCommandPanelEnabled({ manifest }) === false);
  const commands = getVerseCommands({
    manifest,
    rawPayload:  rawPayloadFixture(),
    verseRooms:  verseRoomsFixture(),
    routeState:  {},
    recipeState: { setup_tasks: [] },
    role:        "owner",
  });
  assert("disabled panel produces []", commands.length === 0,
    `got ${commands.length} commands`);
}

process.stdout.write("\n[6] Capability filter — moderation=false drops moderation\n");
{
  const manifest = manifestChannelHub({
    commandPanel: { capabilities: { moderation: false } },
  });
  const commands = getVerseCommands({
    manifest,
    rawPayload:  rawPayloadFixture(),
    verseRooms:  verseRoomsFixture(),
    routeState:  { activeRoomId: 10, activeChannelId: 100 },
    recipeState: { setup_tasks: [] },
    role:        "owner",
  });
  const mods = commands.filter((c) => c.group === "moderation");
  assert("no moderation commands when capability is false",
    mods.length === 0, `got ${mods.length}`);
}

if (failures > 0) {
  process.stdout.write(`\n${failures} assertion(s) failed\n`);
  process.exit(1);
}
process.stdout.write("\nAll command-panel smoke assertions passed.\n");
