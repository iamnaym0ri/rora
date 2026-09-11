#!/usr/bin/env node

import assert from "node:assert/strict";
import { getVerseCommands } from "../commandRegistry.js";
import {
  CHANNEL_HUB_DESIGN_STUDIO_BINDING,
  SHOWCASE_DESIGN_STUDIO_BINDING,
  createDesignStudioRuntimeLaunch,
  designStudioBindingForRecipe,
} from "../../main/utils/channelHubDesignAuthority.js";
import {
  SHOWCASE_ARCHETYPE_KEY,
  SHOWCASE_CAPABILITY_VERSION,
  SHOWCASE_CONTRACT_HASH,
  SHOWCASE_CONTRACT_SCHEMA_VERSION,
  SHOWCASE_RECIPE_KEY,
  SHOWCASE_RECIPE_VERSION,
} from "../../designStudio/core/recipes/showcase/showcaseShapeContract.mjs";

const manifest = {
  recipe: { key: "channel_hub" },
  runtime: {
    blockMode: "self_verse",
    commandPanel: { enabled: true, capabilities: { design: true } },
  },
};
const descriptor = {
  status: "available",
  owner: "design_studio",
  intent: { type: "OPEN_DESIGN_STUDIO", verseId: 91 },
  binding: { ...CHANNEL_HUB_DESIGN_STUDIO_BINDING },
};

function commands(role, recipeState) {
  return getVerseCommands({
    manifest,
    rawPayload: { verse: {} },
    routeState: {},
    recipeState,
    verseRooms: [],
    verseId: 91,
    role,
  });
}

process.stdout.write("Design Studio DS-R4 — Command descriptor gate\n");

const noDescriptor = commands("owner", {});
assert.equal(noDescriptor.some((command) => command.id === "design:studio"), false);
process.stdout.write("  ✓ owner client role alone creates no Studio command\n");

const malformed = commands("owner", {
  design_studio: { ...descriptor, status: "unavailable" },
});
assert.equal(malformed.some((command) => command.id === "design:studio"), false);
process.stdout.write("  ✓ malformed/unavailable descriptor creates no Studio command\n");

const owner = commands("owner", { design_studio: descriptor });
const command = owner.find((entry) => entry.id === "design:studio");
assert.equal(command?.enabled, true);
assert.equal(command?.intent, "OPEN_DESIGN_STUDIO");
assert.deepEqual(command?.payload?.descriptor, descriptor);
process.stdout.write("  ✓ exact server descriptor creates one owner command\n");

const member = commands("member", { design_studio: descriptor });
assert.equal(member.some((entry) => entry.id === "design:studio"), false);
process.stdout.write("  ✓ member role receives no command even with an injected descriptor\n");

assert.equal(owner.filter((entry) => entry.id === "design:studio").length, 1);
process.stdout.write("  ✓ provider emits no duplicate Studio command\n");

const showcaseManifest = {
  recipe: { key: "showcase_wall" },
  runtime: {
    blockMode: "self_verse",
    commandPanel: { enabled: true, capabilities: { design: true } },
  },
};
const showcaseDescriptor = {
  ...descriptor,
  binding: { ...SHOWCASE_DESIGN_STUDIO_BINDING },
};
const showcaseOwner = getVerseCommands({
  manifest: showcaseManifest,
  rawPayload: { verse: {} },
  routeState: {},
  recipeState: { design_studio: showcaseDescriptor },
  verseRooms: [],
  verseId: 91,
  role: "owner",
});
const showcaseCommand = showcaseOwner.find((entry) => entry.id === "design:studio");
assert.deepEqual(SHOWCASE_DESIGN_STUDIO_BINDING, {
  archetypeKey: SHOWCASE_ARCHETYPE_KEY,
  recipeKey: SHOWCASE_RECIPE_KEY,
  recipeVersion: SHOWCASE_RECIPE_VERSION,
  contractSchemaVersion: SHOWCASE_CONTRACT_SCHEMA_VERSION,
  presentationCapabilityVersion: SHOWCASE_CAPABILITY_VERSION,
  contractHash: SHOWCASE_CONTRACT_HASH,
});
assert.equal(designStudioBindingForRecipe("showcase_wall"), SHOWCASE_DESIGN_STUDIO_BINDING);
assert.equal(showcaseOwner.filter((entry) => entry.group === "design").length, 1);
assert.deepEqual(showcaseCommand?.payload?.descriptor, showcaseDescriptor);
process.stdout.write("  ✓ exact Showcase binding creates one Design section command\n");

assert.ok(createDesignStudioRuntimeLaunch({
  descriptor: showcaseDescriptor,
  commandDescriptor: showcaseCommand?.payload?.descriptor,
  verseId: 91,
}));
process.stdout.write("  ✓ exact Showcase command passes the runtime launch guard\n");

const wrongShowcaseHash = {
  ...showcaseDescriptor,
  binding: { ...showcaseDescriptor.binding, contractHash: "sha256:wrong" },
};
const rejectedShowcase = getVerseCommands({
  manifest: showcaseManifest,
  rawPayload: { verse: {} },
  routeState: {},
  recipeState: { design_studio: wrongShowcaseHash },
  verseRooms: [],
  verseId: 91,
  role: "owner",
});
assert.equal(rejectedShowcase.some((entry) => entry.id === "design:studio"), false);
process.stdout.write("  ✓ non-exact Showcase binding still fails closed\n");

process.stdout.write("\n8 passed, 0 failed\n");
