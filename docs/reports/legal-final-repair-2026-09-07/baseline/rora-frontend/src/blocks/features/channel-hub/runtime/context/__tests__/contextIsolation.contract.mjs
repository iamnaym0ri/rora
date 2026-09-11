#!/usr/bin/env node

// Phase 4A-R5A seam isolation, FLIPPED for the sanctioned R5B mount. R5A proved
// the context systems were dormant (unmounted, absent from the bundle). R5B is
// the approved mount: the runtime now instantiates exactly one controller and
// the context endpoint edge enters the bundle — but the controller/hook stay
// clean and every fixture/harness marker remains out of production.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, "../../../../../../..");
const read = (relative) => fs.readFileSync(path.join(frontend, relative), "utf8");
const contextRoot = "src/blocks/features/channel-hub/runtime/context";

const runtimeBarrel = read("src/blocks/features/channel-hub/runtime/index.js");
const runtime = read("src/blocks/features/channel-hub/runtime/SwitchboardRuntime.jsx");
const contextController = read(`${contextRoot}/contextController.js`);
const contextHook = read(`${contextRoot}/useContextSystems.js`);
const contextIndex = read(`${contextRoot}/index.js`);
const fixture = read("src/blocks/features/channel-hub/contracts/fixtures/contextScenes.js");

// The runtime barrel still does not re-export the context seam; the mount lives
// inside SwitchboardRuntime, imported from the sanctioned ./context/index.js.
assert.doesNotMatch(runtimeBarrel, /useChannelHubContextSystems|fetchChannelHubContext/);

// R5B mount: exactly one controller, from the sanctioned entrypoint, wired into
// the shell — and the R3B dormancy props are gone.
assert.match(runtime, /useChannelHubContextSystems/);
assert.match(runtime, /from "\.\/context\/index\.js"/);
assert.equal((runtime.match(/useChannelHubContextSystems\(/g) || []).length, 1);
assert.match(runtime, /context=\{contextForShell\}/);
assert.doesNotMatch(runtime, /people=\{null\}/);
assert.doesNotMatch(runtime, /material=\{null\}/);
assert.doesNotMatch(runtime, /reference=\{null\}/);

assert.match(contextIndex, /R5B entry point/);
assert.equal((contextHook.match(/createChannelHubContextController\(/g) || []).length, 1);
assert.doesNotMatch(contextController, /localStorage|sessionStorage|indexedDB|currentUserRole/);
assert.doesNotMatch(contextHook, /fixtures|contextScenes/);
assert.match(fixture, /test-only production-shaped data/i);

const distAssets = path.join(frontend, "dist/assets");
assert.ok(fs.existsSync(distAssets), "production dist must exist; run npm run build first");
const bundle = fs.readdirSync(distAssets)
  .filter((entry) => entry.endsWith(".js"))
  .map((entry) => fs.readFileSync(path.join(distAssets, entry), "utf8"))
  .join("\n");

// Expected R5B bundle transition: the context endpoint edge is now present.
assert.ok(bundle.includes("/channel-hub/context/"), "R5B production bundle mounts the context endpoint edge");

// Fixture catalogs / harness / deterministic scene markers stay OUT of production.
for (const marker of [
  "opaque-people-41-2",
  "CHANNEL_HUB_CONTEXT_SCENES",
  "contextScenes",
  "ContextHarnessApp",
  "FIXTURE_ONLY",
]) {
  assert.equal(bundle.includes(marker), false, `R5B production bundle must exclude ${marker}`);
}

process.stdout.write("Channel Hub R5B context mount isolation contract passed (mounted seam; fixture/bundle isolation preserved).\n");
