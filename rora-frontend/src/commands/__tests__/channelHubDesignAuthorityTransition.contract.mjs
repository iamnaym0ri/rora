#!/usr/bin/env node

import assert from "node:assert/strict";

import { getVerseCommands } from "../commandRegistry.js";
import {
  CHANNEL_HUB_DESIGN_STUDIO_BINDING,
  isLegacyChannelHubDesignIntentRetired,
  isLegacyChannelHubDesignRetired,
} from "../../main/utils/channelHubDesignAuthority.js";

const VERSE_ID = 151;
const descriptor = {
  status: "available",
  owner: "design_studio",
  intent: { type: "OPEN_DESIGN_STUDIO", verseId: VERSE_ID },
  binding: { ...CHANNEL_HUB_DESIGN_STUDIO_BINDING },
};
const manifest = {
  recipe: { key: "channel_hub" },
  runtime: {
    blockMode: "self_verse",
    archetype: "chat_community",
    commandPanel: { enabled: true, capabilities: { design: true } },
  },
};

function commands(role, designStudio = null) {
  return getVerseCommands({
    manifest,
    rawPayload: { verse: {} },
    routeState: {},
    recipeState: designStudio ? { design_studio: designStudio } : {},
    verseRooms: [],
    verseId: VERSE_ID,
    role,
  });
}

const designIds = (items) => items.filter((entry) => entry.group === "design").map((entry) => entry.id);

process.stdout.write("Channel Hub — exact Design Studio authority transition\n");

assert.deepEqual(designIds(commands("owner", descriptor)), ["design:studio"]);
assert.equal(isLegacyChannelHubDesignRetired({
  recipeKey: "channel_hub",
  descriptor,
  verseId: VERSE_ID,
}), true);
process.stdout.write("  ✓ eligible owner receives one Studio authority and no legacy commands\n");

assert.deepEqual(designIds(commands("member", descriptor)), []);
process.stdout.write("  ✓ eligible member receives no privileged design authority\n");

assert.deepEqual(designIds(commands("owner")), ["design:customize", "design:reset"]);
assert.equal(isLegacyChannelHubDesignRetired({
  recipeKey: "channel_hub",
  descriptor: null,
  verseId: VERSE_ID,
}), false);
process.stdout.write("  ✓ unbound owner retains the reviewed legacy fallback\n");

const suspended = { ...descriptor, status: "unavailable" };
assert.deepEqual(designIds(commands("owner", suspended)), ["design:customize", "design:reset"]);
process.stdout.write("  ✓ unavailable/suspended descriptor fails closed and retains fallback\n");

assert.equal(isLegacyChannelHubDesignRetired({
  recipeKey: "hearth",
  descriptor,
  verseId: VERSE_ID,
}), false);
process.stdout.write("  ✓ unrelated recipes remain unchanged\n");

for (const intentType of ["OPEN_DESIGN_CUSTOMIZE_SHEET", "RESET_DESIGN_TO_DEFAULT"]) {
  assert.equal(isLegacyChannelHubDesignIntentRetired({
    intentType,
    recipeKey: "channel_hub",
    descriptor,
    verseId: VERSE_ID,
  }), true, `${intentType} must be rejected after exact Studio eligibility`);
}
assert.equal(isLegacyChannelHubDesignIntentRetired({
  intentType: "OPEN_VERSE_SETTINGS",
  recipeKey: "channel_hub",
  descriptor,
  verseId: VERSE_ID,
}), false);
assert.equal(isLegacyChannelHubDesignIntentRetired({
  intentType: "RESET_DESIGN_TO_DEFAULT",
  recipeKey: "channel_hub",
  descriptor: suspended,
  verseId: VERSE_ID,
}), false);
process.stdout.write("  ✓ stale legacy mount/write intents are rejected without capturing unrelated intents\n");

process.stdout.write("\n6 passed, 0 failed\n");
