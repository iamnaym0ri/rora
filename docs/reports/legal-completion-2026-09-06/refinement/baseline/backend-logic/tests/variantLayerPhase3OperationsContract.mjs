// =====================================================================
// Variant Layer — Phase 3 — Operational modules contract
// =====================================================================
// Rollout flags + Realtime invalidation (offline), durable poller + cursor RPC
// (real PostgreSQL), and drift job (offline).
// Run: node backend-logic/tests/variantLayerPhase3OperationsContract.mjs

// D-030 update (brief §19): Gate K removed the public invalidation fallback salt —
// buildInvalidationPayload / freshnessToken / emitInvalidation now FAIL CLOSED
// without a securely configured (>=16-char) SESSION_SECRET. This older ops-contract
// predates D-030 and encoded the pre-D-030 "buildable without a secret" behavior;
// configure a secure secret so the bounded/no-leak/best-effort assertions exercise
// the CURRENT (secure) payload path. The no-secret fail-closed path is proven in
// variantLayerClientInvalidationContract.mjs (Gate K server contract).
process.env.SESSION_SECRET ||= "test-session-secret-0123456789abcdef";

import assert from "node:assert/strict";
import { startConfigCorePg } from "./support/configCoreEphemeralPg.mjs";
import { getRolloutFlags, rolloutFlagsSnapshot } from "../verseArch/configCore/rolloutFlags.js";
import { buildInvalidationPayload, freshnessToken, invalidationChannel, emitInvalidation } from "../verseArch/configCore/verseEventInvalidation.js";
import { pollBatch, drainConsumer, KNOWN_CONSUMERS } from "../verseArch/configCore/verseEventPoller.js";
import { evaluateVerseDrift, runDriftScan, DRIFT_STATUS } from "../verseArch/configCore/configDriftJob.js";
import { legacySourceHash } from "../verseArch/configCore/legacyTranslator.js";

let passed = 0, failed = 0;
async function ok(name, fn) {
  try { await fn(); passed += 1; console.log(`  ✓ ${name}`); }
  catch (err) { failed += 1; console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}
async function expectSqlState(fn, state) {
  try { await fn(); } catch (err) { assert.equal(err.code, state); return; }
  throw new Error(`expected SQLSTATE ${state}`);
}

// ── Rollout flags ────────────────────────────────────────────────────
console.log("Rollout flags");
await ok("all flags default OFF (dormant repo-of-record)", () => {
  const f = getRolloutFlags();
  for (const [k, v] of Object.entries(f)) assert.equal(v, false, `${k} should default OFF`);
});
await ok("snapshot asserts builder_config frozen-by-db invariant", () => {
  const s = rolloutFlagsSnapshot();
  assert.equal(s.canonicalBuilderConfigFrozenByDb, true);
  assert.equal(s.legacyRuntimeLaneAvailable, true);
});

// ── Realtime invalidation ────────────────────────────────────────────
console.log("Realtime invalidation");
await ok("bounded payload carries only allowed fields", () => {
  const p = buildInvalidationPayload({ eventType: "config.applied", subjectType: "verse_config", configRevision: 4, verseId: 900001, effectiveHash: "a".repeat(64) });
  assert.deepEqual(Object.keys(p).sort(), ["configRevision", "eventType", "freshnessToken", "subjectType", "v"]);
  assert.equal(p.configRevision, 4);
  assert.match(p.freshnessToken, /^[0-9a-f]{16}$/);
});
await ok("freshness token is deterministic + changes with revision", () => {
  const a = freshnessToken({ verseId: 1, configRevision: 2, effectiveHash: "x" }, "secret");
  const b = freshnessToken({ verseId: 1, configRevision: 2, effectiveHash: "x" }, "secret");
  const c = freshnessToken({ verseId: 1, configRevision: 3, effectiveHash: "x" }, "secret");
  assert.equal(a, b);
  assert.notEqual(a, c);
});
await ok("channel name is non-enumerable (requires server salt)", () => {
  const withSalt = invalidationChannel(900001, "salt-A");
  const other = invalidationChannel(900001, "salt-B");
  assert.notEqual(withSalt, other); // cannot derive without the salt
  assert.match(withSalt, /^vl-cfg-inv-[0-9a-f]{24}$/);
});
await ok("payload never contains private config (no leak)", () => {
  const p = buildInvalidationPayload({ eventType: "config.applied", configRevision: 1, verseId: 5, effectiveHash: "h" });
  const s = JSON.stringify(p);
  for (const banned of ["config", "builder", "owner", "member", "participation", "patch", "slug", "name"]) {
    // allowed key names may include substrings; assert no full private object present
    assert.ok(!s.includes(`"${banned}"`), `payload must not contain key ${banned}`);
  }
});
await ok("emit is best-effort (broadcast failure never throws)", async () => {
  const r = await emitInvalidation(async () => { throw new Error("realtime down"); }, { eventType: "config.applied", configRevision: 1, verseId: 5 });
  assert.equal(r.emitted, false);
  const r2 = await emitInvalidation(async () => {}, { eventType: "config.applied", configRevision: 1, verseId: 5 });
  assert.equal(r2.emitted, true);
});

// ── Drift job (offline) ──────────────────────────────────────────────
console.log("Drift job");
await ok("unchanged legacy source -> OK (no alert)", () => {
  const bc = { archetype: "editorial_journal", recipe: "reader", name: "x" };
  const d = evaluateVerseDrift({ baselineProvenance: { legacySourceHash: legacySourceHash(bc), translatorVersion: "translator_v1.0.0" }, currentBuilderConfig: bc });
  assert.equal(d.status, DRIFT_STATUS.OK);
  assert.equal(d.alert, false);
});
await ok("raw legacy change -> ALERT", () => {
  const base = { archetype: "editorial_journal", recipe: "reader", name: "x" };
  const changed = { ...base, name: "TAMPERED" };
  const d = evaluateVerseDrift({ baselineProvenance: { legacySourceHash: legacySourceHash(base) }, currentBuilderConfig: changed });
  assert.equal(d.status, DRIFT_STATUS.RAW_LEGACY_CHANGED);
  assert.equal(d.alert, true);
});
await ok("new canonical without baseline -> classified NO_BASELINE (not alerted)", () => {
  const d = evaluateVerseDrift({ baselineProvenance: null, currentBuilderConfig: {} });
  assert.equal(d.status, DRIFT_STATUS.NO_BASELINE);
  assert.equal(d.alert, false);
});
await ok("drift scan is idempotent (same result twice)", async () => {
  const bc = { archetype: "media_social", recipe: "discovery_loop", name: "loop" };
  const model = {
    async listCanonicalVerses() { return [{ verse_id: 1 }, { verse_id: 2 }]; },
    async readRevisionOneProvenance(id) { return id === 1 ? { legacySourceHash: legacySourceHash(bc), translatorVersion: "translator_v1.0.0" } : null; },
    async readBuilderConfig() { return bc; },
  };
  const a = await runDriftScan({ model });
  const b = await runDriftScan({ model });
  assert.deepEqual(a.classified, b.classified);
  assert.equal(a.alerts.length, 0);
  assert.equal(a.classified.ok, 1);
  assert.equal(a.classified.no_baseline, 1);
});

// ── Durable poller + cursor RPC (real PostgreSQL) ────────────────────
console.log("Durable poller + cursor RPC (real PG)");
const H = await startConfigCorePg({ applyPhase3: true });
const svc = await H.newClient();
try {
  await H.seedVerse({ verseId: 900701, ownerUserId: 42 });
  // Insert 5 events directly (admin) for the seeded verse.
  for (let i = 1; i <= 5; i += 1) {
    await H.admin.query(
      `INSERT INTO verse_events(event_version, verse_id, event_type, privacy_class, config_revision, payload)
       VALUES (1, 900701, 'config.applied', 'internal', $1, '{}'::jsonb)`, [i]
    );
  }
  // Model backed by service_role reads + the cursor RPC.
  const model = {
    async readCursor(name) {
      const r = await H.asRole(svc, "service_role", () => svc.query(`SELECT last_event_id FROM event_consumer_cursors WHERE consumer_name=$1`, [name]));
      return r.rows[0] ? Number(r.rows[0].last_event_id) : 0;
    },
    async readEventsAfter(after, limit) {
      const r = await H.asRole(svc, "service_role", () => svc.query(`SELECT id, verse_id, event_type FROM verse_events WHERE id > $1 ORDER BY id ASC LIMIT $2`, [after, limit]));
      return r.rows;
    },
    async advanceCursor(name, expected, next) {
      const r = await H.asRole(svc, "service_role", () => svc.query(`SELECT * FROM advance_event_consumer_cursor($1,$2,$3)`, [name, expected, next]));
      return Number(r.rows[0].last_event_id);
    },
  };

  await ok("ordered batch processing advances cursor monotonically", async () => {
    const seen = [];
    const r = await drainConsumer({ model, consumerName: KNOWN_CONSUMERS.INVALIDATION, handler: async (ev) => seen.push(Number(ev.id)), batchSize: 2 });
    assert.deepEqual(seen, [1, 2, 3, 4, 5]); // in order, no gaps
    assert.equal(r.cursor, 5);
    assert.equal(r.halted, false);
  });

  await ok("re-drain after full consume processes nothing (cursor durable)", async () => {
    let count = 0;
    const r = await drainConsumer({ model, consumerName: KNOWN_CONSUMERS.INVALIDATION, handler: async () => { count += 1; }, batchSize: 10 });
    assert.equal(count, 0);
    assert.equal(r.totalProcessed, 0);
  });

  await ok("handler failure HALTS (poison) — cursor does not advance past it", async () => {
    // fresh consumer on the same events
    let processed = 0;
    const r = await pollBatch({
      model, consumerName: KNOWN_CONSUMERS.DRIFT, batchSize: 10, maxAttempts: 2,
      handler: async (ev) => { if (Number(ev.id) === 3) throw new Error("boom"); processed += 1; },
    });
    assert.equal(r.halted, true);
    assert.equal(r.poisonEventId, 3);
    assert.equal(r.cursor, 2); // advanced through 2, halted at 3 (no skip)
    // cursor persisted at 2
    assert.equal(await model.readCursor(KNOWN_CONSUMERS.DRIFT), 2);
  });

  await ok("cursor RPC rejects regression + CAS mismatch (VL019)", async () => {
    await expectSqlState(() => H.asRole(svc, "service_role", () => svc.query(`SELECT advance_event_consumer_cursor($1,$2,$3)`, [KNOWN_CONSUMERS.INVALIDATION, 5, 3])), "VL019"); // regress
    await expectSqlState(() => H.asRole(svc, "service_role", () => svc.query(`SELECT advance_event_consumer_cursor($1,$2,$3)`, [KNOWN_CONSUMERS.INVALIDATION, 2, 6])), "VL019"); // stale CAS
  });

  await ok("separate logical consumers keep independent cursors (§22.2)", async () => {
    assert.equal(await model.readCursor(KNOWN_CONSUMERS.INVALIDATION), 5);
    assert.equal(await model.readCursor(KNOWN_CONSUMERS.DRIFT), 2);
    // a brand-new future consumer starts from 0 (no lost history)
    assert.equal(await model.readCursor(KNOWN_CONSUMERS.MEMBER_NOTICE), 0);
  });

  console.log(`\nPhase 3 operations contract: ${passed} passed, ${failed} failed`);
} finally {
  await svc.end();
  await H.stop();
}
if (failed > 0) process.exit(1);
