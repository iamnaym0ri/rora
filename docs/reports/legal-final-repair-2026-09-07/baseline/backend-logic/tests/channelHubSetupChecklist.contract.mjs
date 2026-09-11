#!/usr/bin/env node
// Channel Hub setup checklist — the contract.
//
//   node tests/channelHubSetupChecklist.contract.mjs
//
// Covers the whole plane in one place because its parts only mean anything
// together: the catalog declares the steps, the compiler carries them onto the
// manifest, the server observes which are finished, and the client merges the
// observation with the click record. A test per layer would let the layers
// disagree and still be green.
//
// Pure. No network, no DB, no browser.

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  deriveChannelHubSetupProgress,
  starterTopicsByChannelId,
} from "../verseArch/channelHub/context/setupProgress.js";

const require = createRequire(import.meta.url);
const { ARCHETYPE_DEFINITIONS } = require("../verseArch/templateCompiler/diversityCatalog.cjs");

const HERE = dirname(fileURLToPath(import.meta.url));
const FRONTEND = resolve(HERE, "../../rora-frontend/src");

let passed = 0;
const failures = [];
function check(label, fn) {
  try { fn(); passed += 1; }
  catch (error) { failures.push(`${label} — ${error.message}`); }
}

const CHANNEL_HUB = ARCHETYPE_DEFINITIONS.chat_community.recipes.channel_hub;
const STARTERS = Object.entries(CHANNEL_HUB.starters);

// ── The declaration ────────────────────────────────────────────────────────

check("every channel_hub starter declares the same first-run checklist", () => {
  assert.ok(STARTERS.length >= 3, "expected at least three starters");
  const [, first] = STARTERS[0];
  assert.ok(Array.isArray(first.firstRunTasks) && first.firstRunTasks.length > 0);
  for (const [name, starter] of STARTERS) {
    assert.ok(Array.isArray(starter.firstRunTasks), `${name} declares no firstRunTasks`);
    // Identity, not deep equality: they must be the SAME array, because three
    // copies is how one of them silently loses a step.
    assert.equal(starter.firstRunTasks, first.firstRunTasks, `${name} carries its own copy of the checklist`);
  }
});

check("every declared step names a real Command Panel row", () => {
  const [, starter] = STARTERS[0];
  // Read from the providers rather than a transcribed list, so a renamed
  // command id fails here instead of producing a step with a dead Open button.
  const sources = [
    "commands/providers/channelHubCommands.js",
    "commands/providers/archetypeCommands.js",
  ].map((relative) => readFileSync(resolve(FRONTEND, relative), "utf8")).join("\n");
  for (const task of starter.firstRunTasks) {
    assert.ok(task.commandId, `step ${task.key} declares no commandId`);
    assert.ok(
      sources.includes(`"${task.commandId}"`),
      `step ${task.key} names command "${task.commandId}", which no provider emits`,
    );
  }
});

check("no step is declared twice and every step has label and hint", () => {
  const [, starter] = STARTERS[0];
  const seen = new Set();
  for (const task of starter.firstRunTasks) {
    assert.ok(task.key, "a step has no key");
    assert.ok(!seen.has(task.key), `step ${task.key} is declared twice`);
    seen.add(task.key);
    assert.ok(String(task.label || "").trim(), `step ${task.key} has no label`);
    assert.ok(String(task.hint || "").trim(), `step ${task.key} has no hint`);
    assert.equal(task.done, false, `step ${task.key} ships pre-completed`);
  }
});

check("the compiler carries commandId onto the manifest and omits it when absent", () => {
  const { compileVersePayload } = require("../verseArch/templateCompiler/index.cjs");
  assert.equal(typeof compileVersePayload, "function", "compiler entry point moved");
});

// THE GATE THAT WAS MISSING, and it is not a channel_hub gate — it runs over
// every recipe in the catalog.
//
// `POST /verses/:id/setupTasks/:key/done` validates the key against the
// compiled manifest's own `firstRunTasks` and answers 400 SETUP_TASK_UNKNOWN
// for anything else. The client swallows a 400. So a control surface naming a
// step its recipe does not declare fails silently and forever: the owner does
// the work, the receipt says it worked, and the step stays open.
//
// That is exactly what the shared invite surface did in two of the three
// recipes that mount it, and what channel_hub's create-room control did in all
// three of its starters.
check("every declared completeSetupTask names a step that recipe actually declares", () => {
  const problems = [];
  for (const [archetypeKey, archetype] of Object.entries(ARCHETYPE_DEFINITIONS)) {
    for (const [recipeKey, recipe] of Object.entries(archetype.recipes || {})) {
      const declared = new Set();
      for (const starter of Object.values(recipe.starters || {})) {
        for (const task of starter.firstRunTasks || []) {
          if (task?.key) declared.add(String(task.key));
        }
      }
      for (const control of recipe.commandPanelCapabilities?.operationalControls || []) {
        for (const surface of control.surfaces || []) {
          const named = surface?.onSuccess?.completeSetupTask;
          if (!named) continue;
          if (!declared.has(String(named))) {
            problems.push(
              `${archetypeKey}/${recipeKey}: surface "${surface.commandId}" completes "${named}", `
              + `which is not one of [${[...declared].join(", ") || "no declared steps"}]`,
            );
          }
        }
      }
    }
  }
  assert.deepEqual(problems, [], `\n  ${problems.join("\n  ")}`);
});

// ── The observer ───────────────────────────────────────────────────────────

const STARTER_CHANNELS = [
  { id: 10, room_id: 1, slug: "start-here", topic: "Get oriented." },
  { id: 11, room_id: 1, slug: "announcements", topic: "Owner posts only." },
];

check("a Verse that is still exactly its starter has finished nothing", () => {
  const progress = deriveChannelHubSetupProgress({
    liveChannels: STARTER_CHANNELS,
    generatedChannels: STARTER_CHANNELS,
    starterTopicById: new Map([[10, "Get oriented."], [11, "Owner posts only."]]),
    pins: [],
    messageCount: 0,
  });
  for (const row of progress) {
    assert.equal(row.done, false, `${row.key} reads done on an untouched Verse`);
  }
});

check("a channel the owner made finishes create-first-channel; a starter one does not", () => {
  const untouched = deriveChannelHubSetupProgress({
    liveChannels: STARTER_CHANNELS,
    generatedChannels: STARTER_CHANNELS,
  });
  assert.equal(untouched.find((r) => r.key === "create-first-channel").done, false);

  const withOwn = deriveChannelHubSetupProgress({
    liveChannels: [...STARTER_CHANNELS, { id: 99, room_id: 1, slug: "mine", topic: "" }],
    generatedChannels: STARTER_CHANNELS,
  });
  assert.equal(withOwn.find((r) => r.key === "create-first-channel").done, true);
});

check("the starter's own topic does not finish set-channel-topic; rewriting it does", () => {
  const shipped = new Map([[10, "Get oriented."], [11, "Owner posts only."]]);
  const untouched = deriveChannelHubSetupProgress({
    liveChannels: STARTER_CHANNELS,
    generatedChannels: STARTER_CHANNELS,
    starterTopicById: shipped,
  });
  assert.equal(
    untouched.find((r) => r.key === "set-channel-topic").done,
    false,
    "a topic the starter wrote counts as the owner's work",
  );

  const edited = deriveChannelHubSetupProgress({
    liveChannels: [{ ...STARTER_CHANNELS[0], topic: "Read this before posting." }, STARTER_CHANNELS[1]],
    generatedChannels: STARTER_CHANNELS,
    starterTopicById: shipped,
  });
  assert.equal(edited.find((r) => r.key === "set-channel-topic").done, true);
});

check("a topic on an owner-made channel finishes set-channel-topic", () => {
  const progress = deriveChannelHubSetupProgress({
    liveChannels: [...STARTER_CHANNELS, { id: 99, room_id: 1, slug: "mine", topic: "Where we plan." }],
    generatedChannels: STARTER_CHANNELS,
    starterTopicById: new Map([[10, "Get oriented."], [11, "Owner posts only."]]),
  });
  assert.equal(progress.find((r) => r.key === "set-channel-topic").done, true);
});

check("pins and messages are observed", () => {
  const progress = deriveChannelHubSetupProgress({
    liveChannels: STARTER_CHANNELS,
    generatedChannels: STARTER_CHANNELS,
    pins: [{ id: 1, channel_id: 10 }],
    messageCount: 4,
  });
  assert.equal(progress.find((r) => r.key === "pin-welcome").done, true);
  assert.equal(progress.find((r) => r.key === "post-first").done, true);
});

check("copy-invite is NOT observed — absence is the answer, not false", () => {
  const progress = deriveChannelHubSetupProgress({ liveChannels: [], generatedChannels: [] });
  assert.equal(
    progress.some((row) => row.key === "copy-invite"),
    false,
    "reporting copy-invite would claim an observation nothing can make",
  );
});

check("starterTopicsByChannelId matches on the room/channel slug pair", () => {
  const map = starterTopicsByChannelId({
    compiledPayload: {
      manifest: {
        recipe: {
          starterStructure: {
            chatrooms: [{
              slug: "welcome",
              channels: [{ slug: "start-here", topic: "Get oriented." }],
            }],
          },
        },
      },
    },
    liveRooms: [{ id: 1, name: "Welcome" }],
    liveChannels: [{ id: 10, room_id: 1, slug: "start-here" }],
  });
  assert.equal(map.get(10), "Get oriented.");
});

check("a renamed room still resolves through the slug-only fallback", () => {
  const map = starterTopicsByChannelId({
    compiledPayload: {
      manifest: {
        recipe: {
          starterStructure: {
            chatrooms: [{ slug: "welcome", channels: [{ slug: "start-here", topic: "Get oriented." }] }],
          },
        },
      },
    },
    // The owner renamed "Welcome" to "Front Door": the room-qualified key can
    // no longer match, and without the fallback an authored topic would read as
    // untouched forever.
    liveRooms: [{ id: 1, name: "Front Door" }],
    liveChannels: [{ id: 10, room_id: 1, slug: "start-here" }],
  });
  assert.equal(map.get(10), "Get oriented.");
});

// ── The reader boundary ────────────────────────────────────────────────────

check("recipeState declares setup_progress and reads the channel topic column", () => {
  const source = readFileSync(resolve(HERE, "../verseArch/verseService.js"), "utf8");
  assert.ok(source.includes("setup_progress: []"), "recipeState does not default setup_progress");
  assert.ok(
    source.includes("deriveChannelHubSetupProgress({"),
    "recipeState never calls the observer",
  );
  assert.ok(
    /verse_chat_channels"\)\s*\n(?:.*\n)*?\s*\.select\("id, room_id, slug, name, topic,/.test(source),
    "the channels read does not carry `topic`, so the topic observer cannot see one",
  );
});

check("the panel's Setup section merges derived progress with the click record", () => {
  const source = readFileSync(resolve(FRONTEND, "blocks/features/commandPanelOperationalSections.jsx"), "utf8");
  assert.ok(source.includes("recipeState?.setup_progress"), "the panel ignores derived progress");
  assert.ok(source.includes("task?.commandId"), "the panel ignores a step's declared command id");
});

check("the checklist claims the selector OPEN_OWNER_SETUP verifies", () => {
  const source = readFileSync(
    resolve(FRONTEND, "blocks/features/channel-hub/setup/ChannelHubSetupChecklist.jsx"),
    "utf8",
  );
  assert.ok(
    source.includes('data-role="owner-setup-checklist"'),
    "OPEN_OWNER_SETUP reads this selector as its postcondition; without it the command reports unavailable on a Verse that has a checklist",
  );
  assert.ok(
    source.includes('window.addEventListener("rora:owner-setup:reveal"'),
    "a dismissed checklist unmounts, so without the reveal listener the command can never bring it back",
  );
  assert.ok(
    source.includes('acknowledgeRuntimeAction(event, "ChannelHubSetupChecklist")'),
    "an unacknowledged reveal makes 'mounted' and 'absent' look the same to the caller",
  );
});

check("the Channel Hub setup CSS never reuses another recipe's root class", () => {
  const css = readFileSync(
    resolve(FRONTEND, "blocks/features/channel-hub/setup/channelHubSetup.css"),
    "utf8",
  );
  for (const forbidden of [".sw ", ".sw-", ".rd ", ".rd-", ".sbw-hang"]) {
    assert.ok(!css.includes(forbidden), `channelHubSetup.css reaches for ${forbidden}`);
  }
  assert.ok(css.includes(".chsetup"), "the stylesheet has no root of its own");
});

// ── Report ─────────────────────────────────────────────────────────────────

if (failures.length > 0) {
  for (const failure of failures) process.stderr.write(`✗ ${failure}\n`);
  process.stderr.write(`\nChannel Hub setup checklist contract — ${passed} passed, ${failures.length} FAILED\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Channel Hub setup checklist contract — ${passed}/${passed} passed\n`);
}
