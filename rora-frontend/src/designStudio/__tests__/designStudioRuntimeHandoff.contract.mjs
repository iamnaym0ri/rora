#!/usr/bin/env node

import assert from "node:assert/strict";

import { getVerseCommands } from "../../commands/commandRegistry.js";
import { createDesignStudioClient } from "../designStudioClientCore.js";
import {
  CHANNEL_HUB_DESIGN_STUDIO_BINDING,
  createDesignStudioRuntimeLaunch,
  isExactDesignStudioDescriptor,
  resolveDesignStudioRuntimeVerseId,
} from "../../main/utils/channelHubDesignAuthority.js";
import {
  CHANNEL_HUB_ARCHETYPE_KEY,
  CHANNEL_HUB_CAPABILITY_VERSION,
  CHANNEL_HUB_CONTRACT_HASH,
  CHANNEL_HUB_CONTRACT_SCHEMA_VERSION,
  CHANNEL_HUB_RECIPE_KEY,
  CHANNEL_HUB_RECIPE_VERSION,
  makeChannelHubContractSnapshot,
} from "../core/recipes/channelHub/channelHubShapeContract.mjs";
import { parseSealedShapeContractSnapshot } from "../core/logic/shapeContractSchema.mjs";
import { createProductionRegistryCatalogProjection } from "../core/registryCatalog.mjs";
import { createProductionRuntimeAuthorities } from "../runtime/productionRuntimeAuthorities.mjs";

const VERSE_ID = 151;
const ROUTE_SLUG = "chatc";
const descriptor = Object.freeze({
  status: "available",
  owner: "design_studio",
  intent: { type: "OPEN_DESIGN_STUDIO", verseId: VERSE_ID },
  binding: { ...CHANNEL_HUB_DESIGN_STUDIO_BINDING },
});
const manifest = {
  recipe: { key: "channel_hub" },
  runtime: {
    blockMode: "self_verse",
    commandPanel: { enabled: true, capabilities: { design: true } },
  },
};

function commands(currentDescriptor = descriptor) {
  return getVerseCommands({
    manifest,
    rawPayload: { verse: { routes: { messages: { id: ROUTE_SLUG } } } },
    routeState: {},
    recipeState: { design_studio: currentDescriptor },
    verseRooms: [],
    verseId: VERSE_ID,
    role: "owner",
  });
}

process.stdout.write("Design Studio live seam — Command → overlay → runtime\n");

assert.deepEqual(CHANNEL_HUB_DESIGN_STUDIO_BINDING, {
  archetypeKey: CHANNEL_HUB_ARCHETYPE_KEY,
  recipeKey: CHANNEL_HUB_RECIPE_KEY,
  recipeVersion: CHANNEL_HUB_RECIPE_VERSION,
  contractSchemaVersion: CHANNEL_HUB_CONTRACT_SCHEMA_VERSION,
  presentationCapabilityVersion: CHANNEL_HUB_CAPABILITY_VERSION,
  contractHash: CHANNEL_HUB_CONTRACT_HASH,
}, "the shell predicate must stay byte-for-byte aligned with the frozen contract authority");

const command = commands().find((entry) => entry.id === "design:studio");
assert.ok(command, "the exact server descriptor must create the Studio command");
assert.equal(command.payload.descriptor, descriptor, "the command must preserve the descriptor object");

const launch = createDesignStudioRuntimeLaunch({
  descriptor,
  commandDescriptor: command.payload.descriptor,
  verseId: VERSE_ID,
});
assert.ok(launch, "the accepted intent must produce an overlay launch");
assert.equal(launch.canonicalVerseId, VERSE_ID);

const runtimeVerseId = resolveDesignStudioRuntimeVerseId({
  currentVerseId: VERSE_ID,
  launchVerseId: launch.canonicalVerseId,
});
assert.equal(runtimeVerseId, VERSE_ID, "the route slug must not become the runtime authority coordinate");
assert.equal(isExactDesignStudioDescriptor(launch.descriptor, runtimeVerseId), true);

const requests = [];
const client = createDesignStudioClient({
  async get(path) {
    requests.push(path);
    return { data: { status: "available" } };
  },
});
await client.bootstrap(runtimeVerseId);
assert.deepEqual(requests, ["/verses/151/design-studio/bootstrap"]);
process.stdout.write("  ✓ slug-valued route launches one numeric Bootstrap request\n");

const wrongVerse = { ...descriptor, intent: { ...descriptor.intent, verseId: 152 } };
assert.equal(commands(wrongVerse).some((entry) => entry.id === "design:studio"), false);
assert.equal(createDesignStudioRuntimeLaunch({
  descriptor,
  commandDescriptor: wrongVerse,
  verseId: VERSE_ID,
}), null);
process.stdout.write("  ✓ wrong descriptor Verse ID fails closed before Bootstrap\n");

const stringVerse = { ...descriptor, intent: { ...descriptor.intent, verseId: "151" } };
assert.equal(commands(stringVerse).some((entry) => entry.id === "design:studio"), false);
assert.equal(resolveDesignStudioRuntimeVerseId({ currentVerseId: "151", launchVerseId: VERSE_ID }), null);

const missingHash = { ...descriptor, binding: { ...descriptor.binding, contractHash: undefined } };
const wrongHash = { ...descriptor, binding: { ...descriptor.binding, contractHash: `sha256:${"0".repeat(64)}` } };
const extraBindingCoordinate = { ...descriptor, binding: { ...descriptor.binding, futureGuess: "unsafe" } };
for (const invalid of [missingHash, wrongHash, extraBindingCoordinate]) {
  assert.equal(commands(invalid).some((entry) => entry.id === "design:studio"), false);
  assert.equal(createDesignStudioRuntimeLaunch({
    descriptor: invalid,
    commandDescriptor: invalid,
    verseId: VERSE_ID,
  }), null);
}
process.stdout.write("  ✓ missing or non-canonical binding hash fails closed\n");

assert.equal(resolveDesignStudioRuntimeVerseId({
  currentVerseId: 152,
  launchVerseId: VERSE_ID,
}), null);
assert.equal(isExactDesignStudioDescriptor(descriptor, 152), false);
process.stdout.write("  ✓ a new Verse generation cannot reuse the previous launch coordinate\n");

const serializedContract = JSON.parse(JSON.stringify(makeChannelHubContractSnapshot()));
const runtimeAuthorities = createProductionRuntimeAuthorities(
  createProductionRegistryCatalogProjection(),
);
assert.equal(
  parseSealedShapeContractSnapshot(serializedContract, runtimeAuthorities).identity.contractHash,
  CHANNEL_HUB_CONTRACT_HASH,
);
assert.ok(runtimeAuthorities.safeProfileVocabulary["freshness.profileRevision"]);
assert.equal(runtimeAuthorities.safeProfileVocabulary["viewer.availableActions"], undefined);
process.stdout.write("  ✓ runtime revalidation accepts the complete registered profile vocabulary only\n");

process.stdout.write("\n5 passed, 0 failed\n");
