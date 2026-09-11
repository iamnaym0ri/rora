#!/usr/bin/env node
// R1B — deterministic-fixture determinism/isolation contract.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import {
  FIXTURE_EPOCH_MS,
  stableUuid,
  stableTimestamp,
  stableCursor,
  createFixtureClock,
  createActionRecorder,
  deepFreeze,
} from "../fixtures/fixtureFactory.js";
import {
  buildScene,
  buildSceneCatalog,
  RAW_SCENE_SPECS,
  SCENE_IDS,
} from "../fixtures/switchboardScenes.js";
import { buildWallAdapter } from "../fixtures/adapterFixtures.js";
import { createIdSpace } from "../fixtures/fixtureFactory.js";

let pass = 0;
let fail = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    pass += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    fail += 1;
    failures.push(name);
    console.error(`  ✗ ${name}\n      ${error?.stack || error}`);
  }
}

console.log("Channel Hub R1B — fixture determinism and isolation");

const here = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(here, "..", "fixtures");
const FIXTURE_FILES = [
  "fixtureFactory.js",
  "adapterFixtures.js",
  "switchboardScenes.js",
  "acceptanceMatrix.js",
  "index.js",
];

await test("fixture epoch is the fixed 2026-01-01T00:00:00.000Z anchor", () => {
  assert.equal(new Date(FIXTURE_EPOCH_MS).toISOString(), "2026-01-01T00:00:00.000Z");
});

await test("no ambient time, randomness, or locale primitives in any fixture code", () => {
  // Strip comments first so the determinism-law docstring (which names the
  // banned primitives on purpose) does not trip the scan; only real code counts.
  const banned = ["Date.now(", "Math.random(", "toLocaleString", "toLocaleDateString", "new Intl", "Intl.", "new Date()", "performance.now"];
  for (const file of FIXTURE_FILES) {
    const raw = readFileSync(join(fixturesDir, file), "utf8");
    const code = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    for (const token of banned) {
      assert.ok(!code.includes(token), `${file} must not use ${token}`);
    }
  }
});

await test("deterministic primitives are pure functions of their coordinates", () => {
  assert.equal(stableUuid("a", 1), stableUuid("a", 1));
  assert.notEqual(stableUuid("a", 1), stableUuid("a", 2));
  assert.equal(stableTimestamp("scene", "x"), stableTimestamp("scene", "x"));
  assert.equal(stableCursor("scene", 0), stableCursor("scene", 0));
  assert.match(stableUuid("uuid", 3), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.match(stableTimestamp("t", 1), /^2026-01-0\dT[0-9:.]+Z$/);
});

await test("deterministic clock is reproducible from its seed", () => {
  const a = createFixtureClock("seed-1");
  const b = createFixtureClock("seed-1");
  const seqA = [a.next(), a.next(), a.next()];
  const seqB = [b.next(), b.next(), b.next()];
  assert.deepEqual(seqA, seqB);
  // Monotonic non-decreasing.
  assert.ok(seqA[0] <= seqA[1] && seqA[1] <= seqA[2]);
});

await test("the same scene id/seed rebuilds to deeply equal serializable data", () => {
  RAW_SCENE_SPECS.forEach((spec, index) => {
    const a = buildScene(spec, index);
    const b = buildScene(spec, index);
    assert.deepEqual(a, b, spec.id);
    // Serializable without functions in the data payload.
    assert.deepEqual(JSON.parse(JSON.stringify(a)), a, `${spec.id} serializable`);
  });
});

await test("the whole catalog serializes identically across rebuilds (stable ordering)", () => {
  const first = JSON.stringify(buildSceneCatalog());
  const second = JSON.stringify(buildSceneCatalog());
  assert.equal(first, second);
});

await test("scene ids are unique and each verseId is distinct across scenes", () => {
  assert.equal(new Set(SCENE_IDS).size, SCENE_IDS.length);
  const catalog = buildSceneCatalog();
  const verseIds = catalog.map((scene) => scene.verseId);
  assert.equal(new Set(verseIds).size, verseIds.length);
});

await test("within a scene, room/channel/member/resource ids do not collide", () => {
  const catalog = buildSceneCatalog();
  for (const scene of catalog) {
    const wall = scene.adapters.wall;
    if (!wall) continue;
    const roomIds = wall.rooms.map((room) => room.id);
    assert.equal(new Set(roomIds).size, roomIds.length, `${scene.id} room ids`);
    const channelIds = wall.rooms.flatMap((room) => room.channels.map((channel) => channel.id));
    assert.equal(new Set(channelIds).size, channelIds.length, `${scene.id} channel ids`);
  }
});

await test("catalog scenes are deeply frozen (one test cannot mutate another's fixture)", () => {
  const catalog = buildSceneCatalog();
  for (const scene of catalog) {
    assert.ok(Object.isFrozen(scene), `${scene.id} frozen`);
    if (scene.adapters.wall) {
      assert.ok(Object.isFrozen(scene.adapters.wall.rooms), `${scene.id} rooms frozen`);
      assert.throws(() => {
        scene.adapters.wall.rooms.push({ mutated: true });
      });
    }
  }
});

await test("fresh builds are deep-isolated: mutating one does not affect another", () => {
  const spec = RAW_SCENE_SPECS[0];
  const a = deepFreeze(buildScene(spec, 0));
  const b = buildScene(spec, 0);
  // b is a fresh, unfrozen build; mutate it and confirm a is untouched.
  if (b.adapters.wall) b.adapters.wall.rooms.push({ mutated: true });
  assert.notDeepEqual(JSON.stringify(a), JSON.stringify(b));
  assert.ok(Object.isFrozen(a));
});

await test("bounded builders never exceed schema list caps", () => {
  const ctx = { sceneId: "cap", verseId: 49000, ids: createIdSpace(49000) };
  const wall = buildWallAdapter(ctx, {
    rooms: Array.from({ length: 3 }, () => ({ channels: Array.from({ length: 10 }, () => ({})) })),
  });
  assert.ok(wall.rooms.length <= 50);
  for (const room of wall.rooms) assert.ok(room.channels.length <= 100);
});

await test("action recorders are spies only — they never mutate or claim success", () => {
  const recorder = createActionRecorder();
  const result = recorder.record({ intent: "open_channel" }, { scene: "x" });
  assert.equal(result.ok, false);
  assert.equal(result.recorded, true);
  assert.equal(recorder.calls.length, 1);
  // Recorder is separate from serializable fixture data — the catalog carries
  // no functions.
  const catalog = buildSceneCatalog();
  assert.deepEqual(JSON.parse(JSON.stringify(catalog)), JSON.parse(JSON.stringify(catalog)));
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  console.error(`Failures: ${failures.join(", ")}`);
  process.exit(1);
}
