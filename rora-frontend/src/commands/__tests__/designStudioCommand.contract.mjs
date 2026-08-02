#!/usr/bin/env node

import assert from "node:assert/strict";
import { getVerseCommands } from "../commandRegistry.js";
import { CHANNEL_HUB_DESIGN_STUDIO_BINDING } from "../../main/utils/channelHubDesignAuthority.js";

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

process.stdout.write("\n5 passed, 0 failed\n");
