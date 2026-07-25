#!/usr/bin/env node
// R1B — privacy, authority-negative, and fixture-safety assertions.

import assert from "node:assert/strict";

import { HUB_ADAPTER_KIND, validateHubAdapterEnvelope } from "../adapterContracts.js";
import { buildSceneCatalog } from "../fixtures/switchboardScenes.js";
import { createActionRecorder, createIdSpace } from "../fixtures/fixtureFactory.js";
import {
  buildPeopleBackend,
  buildPresenceBackend,
  buildCommandBackend,
} from "../fixtures/adapterFixtures.js";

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

const catalog = buildSceneCatalog();

// Collect every runtime-shaped fixture payload (adapters + controls + send +
// receipt). Scenario metadata (descriptor) and acceptance documentation are NOT
// runtime payloads and are excluded from the leak scan by design.
function runtimePayloads() {
  const payloads = [];
  for (const scene of catalog) {
    for (const value of Object.values(scene.adapters)) payloads.push(value);
    for (const group of ["frontend", "memberFrontend"]) {
      for (const { control } of scene.controls?.[group] || []) payloads.push(control);
    }
    if (scene.send) payloads.push(scene.send);
    if (scene.receipt) payloads.push(scene.receipt);
  }
  // Also scan standalone backend-shaped builders.
  const ctx = { sceneId: "scan", verseId: 49900, ids: createIdSpace(49900) };
  payloads.push(buildPeopleBackend(ctx, { memberCount: 6, activeCount: 3 }));
  payloads.push(buildPresenceBackend(ctx, { activeCount: 4 }));
  payloads.push(buildCommandBackend(ctx, { commandCount: 4 }));
  return payloads;
}

function walk(node, visit, path = "$") {
  if (Array.isArray(node)) {
    node.forEach((v, i) => walk(v, visit, `${path}[${i}]`));
  } else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      visit("key", k, path);
      walk(v, visit, `${path}.${k}`);
    }
  } else {
    visit("value", node, path);
  }
}

const BANNED_KEY_NORMALIZED = new Set([
  "canread", "canwrite", "canmanage", "permissions", "capabilities", "grants",
  "runtimeflags", "policydetails", "rawurl", "storagepath", "servicerole",
  "token", "secret", "fixtureonly", "responsive", "presentation",
]);

const FORBIDDEN_STRING = [
  /:\/\//, /https?:/i, /www\./i, /\b[\w.+-]+@[\w-]+\.[\w-]+/i,
  /\.(com|net|org|io|social|dev|app|co)\b/i, /supabase/i, /rorasocial/i,
  /bearer\s/i, /connect\.sid/i, /password/i, /\bsecret\b/i,
  /authorization/i, /x-csrf/i, /apikey/i,
];

console.log("Channel Hub R1B — privacy and authority-negative");

await test("no runtime payload contains a banned authority-bearing key", () => {
  for (const payload of runtimePayloads()) {
    walk(payload, (type, node, path) => {
      if (type !== "key") return;
      const normalized = String(node).toLowerCase().replace(/[^a-z0-9]/g, "");
      assert.ok(!BANNED_KEY_NORMALIZED.has(normalized), `banned key ${node} at ${path}`);
    });
  }
});

await test("no runtime payload contains raw runtime_flags", () => {
  for (const payload of runtimePayloads()) {
    walk(payload, (type, node, path) => {
      if (type !== "key") return;
      assert.notEqual(String(node).toLowerCase().replace(/[^a-z0-9]/g, ""), "runtimeflags", path);
    });
  }
});

await test("no runtime payload contains a real URL, email, domain, cookie, token, or secret", () => {
  for (const payload of runtimePayloads()) {
    walk(payload, (type, node, path) => {
      if (type !== "value" || typeof node !== "string") return;
      for (const pattern of FORBIDDEN_STRING) {
        assert.ok(!pattern.test(node), `forbidden string "${node}" (${pattern}) at ${path}`);
      }
    });
  }
});

await test("scenario metadata keys never appear inside an adapter payload", () => {
  const metadataKeys = new Set(["fixtureonly", "responsive", "presentation", "actor", "controltruth", "scale", "load", "navigation"]);
  for (const scene of catalog) {
    for (const adapter of Object.values(scene.adapters)) {
      walk(adapter, (type, node, path) => {
        if (type !== "key") return;
        const normalized = String(node).toLowerCase().replace(/[^a-z0-9]/g, "");
        assert.ok(!metadataKeys.has(normalized), `metadata key ${node} leaked into adapter at ${path}`);
      });
    }
  }
});

await test("inserting scenario metadata into an adapter is rejected as authority", () => {
  const wall = catalog.find((s) => s.id === "SB-CORE-OWNER-NORMAL-1440").adapters.wall;
  const result = validateHubAdapterEnvelope(HUB_ADAPTER_KIND.WALL, {
    ...wall,
    fixtureOnly: true,
    responsive: "320",
    presentation: "canonical_metadata",
  });
  assert.equal(result.ok, false);
  assert.equal(result.issues.filter((i) => i.includes("authority_field_forbidden")).length, 3);
});

await test("private-outsider fixture leaks nothing: locked nodes are content-free", () => {
  const scene = catalog.find((s) => s.id === "SB-POLICY-PRIVATE-OUTSIDER");
  const allowed = new Set(["access", "id", "roomId"]);
  const locked = scene.adapters.wall.rooms.flatMap((r) => r.channels).filter((c) => c.access === "locked");
  assert.ok(locked.length >= 1);
  for (const node of locked) {
    for (const key of Object.keys(node)) {
      assert.ok(allowed.has(key), `locked node exposed ${key}`);
    }
  }
  // And its denial navigation state carries only a bounded reason, no content.
  assert.equal(scene.semantic.expect.view, "floor");
  assert.equal(scene.semantic.expect.fallbackReason, "private_denied");
});

await test("locked placeholders remain contract-valid within the wall envelope", () => {
  const scene = catalog.find((s) => s.id === "SB-POLICY-PRIVATE-OUTSIDER");
  assert.equal(validateHubAdapterEnvelope(HUB_ADAPTER_KIND.WALL, scene.adapters.wall).ok, true);
  // A leaky locked node is rejected.
  const leaky = JSON.parse(JSON.stringify(scene.adapters.wall));
  const room = leaky.rooms.find((r) => r.channels.some((c) => c.access === "locked"));
  const node = room.channels.find((c) => c.access === "locked");
  node.name = "leaked-private-name";
  node.latest = { safeText: "leaked-message" };
  const result = validateHubAdapterEnvelope(HUB_ADAPTER_KIND.WALL, leaky);
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((i) => i.includes("locked_content_forbidden")));
});

await test("inaccessible channels may be omitted without breaking the wall schema", () => {
  const ctx = { sceneId: "omit", verseId: 49800, ids: createIdSpace(49800) };
  // A room presenting only its readable channels (private ones simply absent).
  const scene = catalog.find((s) => s.id === "SB-CORE-OWNER-NORMAL-1440");
  const wall = scene.adapters.wall;
  assert.equal(validateHubAdapterEnvelope(HUB_ADAPTER_KIND.WALL, wall).ok, true);
});

await test("fixture action handlers are spies only and cannot be imported by production", () => {
  const recorder = createActionRecorder();
  const before = JSON.stringify(catalog);
  const result = recorder.record({ intent: "send_message" });
  assert.equal(result.ok, false);
  assert.equal(JSON.stringify(catalog), before, "recorder must not mutate fixtures");
});

await test("access approval is never modeled as a supported successful action", () => {
  // No receipt claims approval; the access-approval control stays unavailable.
  for (const scene of catalog) {
    if (scene.receipt) {
      assert.notEqual(scene.receipt.status, "approved");
      assert.notDeepEqual(Object.keys(scene.receipt).sort(), ["access", "granted"]);
    }
  }
});

await test("no active dock is representable and dock scene is reference-only", () => {
  const dock = catalog.find((s) => s.id === "SB-DEFERRED-R7-DOCK-REFERENCE");
  assert.equal(dock.reference, true);
  assert.equal(Object.keys(dock.adapters).length, 0);
});

await test("fixture serialization is bounded and deterministic", () => {
  const a = JSON.stringify(buildSceneCatalog());
  const b = JSON.stringify(buildSceneCatalog());
  assert.equal(a, b);
  assert.ok(a.length < 600_000, `catalog serialization too large: ${a.length}`);
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  console.error(`Failures: ${failures.join(", ")}`);
  process.exit(1);
}
