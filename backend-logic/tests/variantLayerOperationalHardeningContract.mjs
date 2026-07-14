// =====================================================================
// Variant Layer — Phase 3 — Operational hardening glue contract (offline)
// =====================================================================
// Covers the closure-session glue: the Realtime broadcast wrapper's best-effort
// contract + bounded payload, and the background-worker start idempotency /
// flag-gating. The poller/cursor/drift/emit CORES are proven separately
// (variantLayerPhase3OperationsContract + configDriftJob). No DB, no network.
// Run: node backend-logic/tests/variantLayerOperationalHardeningContract.mjs

import assert from "node:assert/strict";
import { emitInvalidation, buildInvalidationPayload } from "../verseArch/configCore/verseEventInvalidation.js";
import { broadcastVerseConfigInvalidation } from "../verseArch/configCore/invalidationBroadcast.js";
import { startVariantLayerWorkers, stopVariantLayerWorkers } from "../verseArch/configCore/backgroundWorkers.js";

let passed = 0, failed = 0;
async function ok(name, fn) {
  try { await fn(); passed += 1; console.log(`  ✓ ${name}`); }
  catch (err) { failed += 1; console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}

console.log("Realtime broadcast — bounded payload + best-effort");

await ok("invalidation payload carries only allowed fields (no config/private data)", () => {
  const p = buildInvalidationPayload({ eventType: "config.applied", subjectType: "verse_config", configRevision: 3, verseId: 42, effectiveHash: "a".repeat(64) });
  assert.deepEqual(Object.keys(p).sort(), ["configRevision", "eventType", "freshnessToken", "subjectType", "v"]);
  assert.equal(p.configRevision, 3);
  assert.equal(typeof p.freshnessToken, "string");
  // no forbidden keys ever
  for (const k of ["config", "builderConfig", "owner", "ownerUserId", "slug", "name", "patch"]) {
    assert.ok(!(k in p), `payload must not contain ${k}`);
  }
});

await ok("emitInvalidation is best-effort — a throwing transport never propagates", async () => {
  const r = await emitInvalidation(async () => { throw new Error("transport down"); }, { verseId: 1, configRevision: 1, effectiveHash: "b".repeat(64) });
  assert.equal(r.emitted, false);
  assert.match(String(r.error), /transport down/);
});

await ok("emitInvalidation passes ONLY the bounded payload to the transport", async () => {
  let captured = null;
  await emitInvalidation(async (_channel, payload) => { captured = payload; }, { verseId: 7, configRevision: 2, effectiveHash: "c".repeat(64) });
  assert.ok(captured && captured.v === 1 && captured.configRevision === 2);
  assert.ok(!("config" in captured) && !("afterConfig" in captured));
});

await ok("broadcastVerseConfigInvalidation never throws even with the transport unavailable", async () => {
  // Force the REST transport to fail fast by blanking the env for this call.
  const savedUrl = process.env.SUPABASE_URL;
  process.env.SUPABASE_URL = "";
  try {
    const r = await broadcastVerseConfigInvalidation({ verseId: 9, configRevision: 1, effectiveHash: "d".repeat(64) });
    assert.equal(r.emitted, false); // best-effort, resolved (never threw)
  } finally {
    if (savedUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = savedUrl;
  }
});

console.log("Background workers — idempotent start + gating");

await ok("startVariantLayerWorkers is idempotent (second start is a no-op)", () => {
  const a = startVariantLayerWorkers({ pollerIntervalMs: 10_000_000, driftIntervalMs: 10_000_000 });
  const b = startVariantLayerWorkers({ pollerIntervalMs: 10_000_000, driftIntervalMs: 10_000_000 });
  stopVariantLayerWorkers();
  assert.equal(a.started, true);
  assert.equal(b.started, false);
  assert.equal(b.reason, "already_started");
});

console.log(`\nOperational hardening contract: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
