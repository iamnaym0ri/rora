#!/usr/bin/env node

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CHANNEL_HUB_CANONICAL_PRESENTATION,
  CHANNEL_HUB_PRESENTATION,
  isActiveChannelHubRecipeInstance,
  projectRecipeStatePresentation,
  resolveChannelHubPresentation,
  summarizeRecipeInstanceForPublic,
} from "../verseArch/channelHub/presentationSelection.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const backend = path.resolve(here, "..");
const repo = path.resolve(backend, "..");

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

function channelHubInstance(runtimeFlags = {}) {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    verse_id: 41,
    archetype_key: "chat_community",
    recipe_key: "channel_hub",
    status: "active",
    runtime_flags: runtimeFlags,
    design_profile: {},
    drift_state: {},
  };
}

await test("repository contract owns the exact canonical public key", () => {
  assert.equal(CHANNEL_HUB_CANONICAL_PRESENTATION, "channel_hub_switchboard_v2");
  assert.equal(
    CHANNEL_HUB_PRESENTATION.SWITCHBOARD_V2,
    CHANNEL_HUB_CANONICAL_PRESENTATION,
  );
  assert.deepEqual(Object.keys(CHANNEL_HUB_PRESENTATION), ["SWITCHBOARD_V2"]);
});

await test("every active Channel Hub resolves canonically regardless of historical metadata", () => {
  const historicalRuntimeFlags = [
    {},
    { presentation: {} },
    { presentation: { channel_hub: "switchboard_v2" } },
    { presentation: { channel_hub: "channel_hub_legacy" } },
    { presentation: { channel_hub: "unknown" } },
    { presentation: { channel_hub: { malformed: true } } },
    { presentation: "malformed" },
    [],
  ];
  for (const runtimeFlags of historicalRuntimeFlags) {
    const instance = channelHubInstance(runtimeFlags);
    assert.equal(
      resolveChannelHubPresentation({ instance }),
      CHANNEL_HUB_CANONICAL_PRESENTATION,
    );
    assert.deepEqual(
      projectRecipeStatePresentation(instance),
      { presentationKey: CHANNEL_HUB_CANONICAL_PRESENTATION },
    );
  }
});

await test("environment and obsolete resolver arguments cannot select another renderer", () => {
  const previous = process.env.CHANNEL_HUB_SWITCHBOARD_ENABLED;
  try {
    for (const value of [undefined, "false", "0", "garbage", "true"]) {
      if (value === undefined) delete process.env.CHANNEL_HUB_SWITCHBOARD_ENABLED;
      else process.env.CHANNEL_HUB_SWITCHBOARD_ENABLED = value;
      assert.equal(
        resolveChannelHubPresentation({
          instance: channelHubInstance(),
          switchboardEnabled: false,
          presentationKey: "channel_hub_legacy",
        }),
        CHANNEL_HUB_CANONICAL_PRESENTATION,
      );
    }
  } finally {
    if (previous === undefined) delete process.env.CHANNEL_HUB_SWITCHBOARD_ENABLED;
    else process.env.CHANNEL_HUB_SWITCHBOARD_ENABLED = previous;
  }
});

await test("inactive, other-recipe, absent, and predefined lanes remain outside the rule", () => {
  const outside = [
    null,
    { ...channelHubInstance(), status: "archived" },
    { ...channelHubInstance(), recipe_key: "reader" },
    { ...channelHubInstance(), recipe_key: "predefined" },
  ];
  for (const instance of outside) {
    assert.equal(isActiveChannelHubRecipeInstance(instance), false);
    assert.equal(resolveChannelHubPresentation({ instance }), null);
    assert.deepEqual(projectRecipeStatePresentation(instance), { presentationKey: null });
  }
});

await test("the public recipe-instance summary never exposes runtime flags", () => {
  const summary = summarizeRecipeInstanceForPublic(channelHubInstance({
    presentation: { channel_hub: "channel_hub_legacy" },
    private: "do-not-project",
  }));
  assert.equal(summary.recipe_key, "channel_hub");
  assert.equal(Object.hasOwn(summary, "runtime_flags"), false);
  assert.equal(JSON.stringify(summary).includes("do-not-project"), false);
});

await test("runtime source contains no rollout reader, health field, or presentation writer", () => {
  const selector = fs.readFileSync(
    path.join(backend, "verseArch/channelHub/presentationSelection.js"),
    "utf8",
  );
  const recipeService = fs.readFileSync(
    path.join(backend, "verseArch/services/recipeInstanceService.js"),
    "utf8",
  );
  const server = fs.readFileSync(path.join(backend, "server.js"), "utf8");
  const verseService = fs.readFileSync(
    path.join(backend, "verseArch/verseService.js"),
    "utf8",
  );
  const production = [selector, recipeService, server, verseService].join("\n");

  for (const removed of [
    "channelHubSwitchboardEnabled",
    "channelHubPresentationFlagsSnapshot",
    "makeRecipeInstancePresentationWriter",
    "setChannelHubPresentationForVerse",
    "clearChannelHubPresentationForVerse",
    "nextChannelHubPresentationRuntimeFlags",
    "channelHubPresentation:",
  ]) {
    assert.equal(production.includes(removed), false, `${removed} must be retired`);
  }
  assert.equal(selector.includes("process.env"), false);
  assert.equal(selector.includes("runtime_flags"), false);
  assert.ok(
    verseService.includes(
      "out.presentationKey      = projectRecipeStatePresentation(instance).presentationKey",
    ),
  );
});

await test("Creator/instance creation writes identity with inert generic runtime flags only", () => {
  const recipeService = fs.readFileSync(
    path.join(backend, "verseArch/services/recipeInstanceService.js"),
    "utf8",
  );
  const verseService = fs.readFileSync(
    path.join(backend, "verseArch/verseService.js"),
    "utf8",
  );
  assert.ok(recipeService.includes("runtimeFlags = {}"));
  assert.ok(recipeService.includes("recipe_key:               identity.recipeKey"));
  assert.equal(recipeService.includes("switchboard_v2"), false);
  assert.equal(verseService.includes("switchboard_v2"), false);
  assert.equal(verseService.includes("CHANNEL_HUB_SWITCHBOARD_ENABLED"), false);
});

await test("the production application graph cannot import the repository archive", () => {
  const productionRoots = [
    path.join(repo, "backend-logic"),
    path.join(repo, "rora-frontend/src"),
  ];
  for (const root of productionRoots) {
    const pending = [root];
    while (pending.length) {
      const current = pending.pop();
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name === "dist") continue;
        const target = path.join(current, entry.name);
        if (entry.isDirectory()) pending.push(target);
        else if (/\.(?:cjs|js|jsx|mjs)$/.test(entry.name)) {
          const source = fs.readFileSync(target, "utf8");
          assert.equal(
            /from\s+["'][^"']*archives\/channel-hub-legacy/i.test(source),
            false,
            target,
          );
        }
      }
    }
  }
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) process.exit(1);
