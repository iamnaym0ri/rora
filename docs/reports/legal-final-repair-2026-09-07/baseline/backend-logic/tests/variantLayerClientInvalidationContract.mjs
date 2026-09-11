// =====================================================================
// Variant Layer — Phase 3 CP-B — Gate K end-to-end client invalidation
// SERVER-side OFFLINE contract (§16 / D-030)
// =====================================================================
//
// PURE-logic proof (NO database, NO network) of the SERVER half of Gate K:
//
//  A. verseEventInvalidation — the secret + bounded payload contract: NO public
//     fallback salt (fail closed without a securely configured secret); the
//     channel is HMAC-derived and never contains the numeric verse id; the
//     payload is bounded + content-free; emitInvalidation is best-effort (never
//     throws into the commit path, does not emit without a secret).
//
//  B. configCoreService.getInvalidationCapability — the OWNER-ONLY capability:
//     disabled when realtime is off; FAILS CLOSED (invalidation_unavailable) when
//     enabled without a secret; returns { channel, configRevision, protocolVersion }
//     for a canonical owner; non-owner / predefined / anonymous denied; the
//     response never carries config / numeric id / owner / secret.
//
//  C. configCoreController.invalidationCapability — actor from server context;
//     reads are NOT paused by maintenance; typed fail-closed maps to 503.
//
//  D. Route registration source-gate — the GET capability route is owner-only.
//
//   node backend-logic/tests/variantLayerClientInvalidationContract.mjs

process.env.SUPABASE_URL ||= "http://localhost:9/offline-test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "offline-test-key";

import assert from "node:assert/strict";
import fs from "node:fs";
import {
  hasConfiguredInvalidationSecret,
  getInvalidationSecret,
  invalidationChannel,
  freshnessToken,
  buildInvalidationPayload,
  emitInvalidation,
  InvalidationSecretError,
  INVALIDATION_PROTOCOL_VERSION,
} from "../verseArch/configCore/verseEventInvalidation.js";
import { makeConfigCoreService } from "../verseArch/configCore/configCoreService.js";
import * as ctrl from "../verseArch/configCore/configCoreController.js";

let pass = 0, fail = 0;
const failures = [];
async function ok(name, fn) {
  try { await fn(); pass += 1; console.log(`  ✓ ${name}`); }
  catch (err) { fail += 1; failures.push(name); console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}
async function expectCode(name, fn, code) {
  try { await fn(); fail += 1; failures.push(name); console.error(`  ✗ ${name} (expected ${code}, got success)`); }
  catch (e) {
    if (e && e.code === code) { pass += 1; console.log(`  ✓ ${name} (${code})`); }
    else { fail += 1; failures.push(name); console.error(`  ✗ ${name}: got ${e && e.code} want ${code}`); }
  }
}

const SECRET = "a-securely-configured-session-secret-32chars";
const VID = 660440;
const OWNER = 88;

// Save/restore env we mutate.
const ENV0 = { SESSION_SECRET: process.env.SESSION_SECRET, RT: process.env.VARIANT_REALTIME_INVALIDATION_ENABLED };
function setEnv({ secret, realtime }) {
  if (secret === null) delete process.env.SESSION_SECRET; else process.env.SESSION_SECRET = secret;
  if (realtime === null) delete process.env.VARIANT_REALTIME_INVALIDATION_ENABLED; else process.env.VARIANT_REALTIME_INVALIDATION_ENABLED = realtime;
}

console.log("A. verseEventInvalidation — secret + bounded payload (D-030)");

await ok("A1 NO secret -> not configured; getInvalidationSecret + channel FAIL CLOSED (no public fallback)", () => {
  setEnv({ secret: null, realtime: "1" });
  assert.equal(hasConfiguredInvalidationSecret(), false);
  assert.throws(() => getInvalidationSecret(), (e) => e instanceof InvalidationSecretError);
  assert.throws(() => invalidationChannel(VID), (e) => e instanceof InvalidationSecretError);
  assert.throws(() => freshnessToken({ verseId: VID, configRevision: 2 }), (e) => e instanceof InvalidationSecretError);
});

await ok("A2 SHORT secret -> treated as not configured (fail closed)", () => {
  setEnv({ secret: "short", realtime: "1" });
  assert.equal(hasConfiguredInvalidationSecret(), false);
  assert.throws(() => getInvalidationSecret(), (e) => e instanceof InvalidationSecretError);
});

await ok("A3 the OLD public fallback salt is explicitly rejected (never trusted)", () => {
  setEnv({ secret: "vl-fallback-salt", realtime: "1" });
  assert.equal(hasConfiguredInvalidationSecret(), false);
  assert.throws(() => invalidationChannel(VID), (e) => e instanceof InvalidationSecretError);
});

await ok("A4 valid secret -> channel derived; the numeric verse id NEVER appears in the token; per-verse distinct + deterministic", () => {
  setEnv({ secret: SECRET, realtime: "1" });
  assert.equal(hasConfiguredInvalidationSecret(), true);
  const ch = invalidationChannel(VID);
  assert.ok(typeof ch === "string" && ch.startsWith("vl-cfg-inv-"));
  assert.ok(!ch.includes(String(VID)), "channel token must not contain the numeric verse id");
  assert.equal(ch, invalidationChannel(VID), "deterministic for a verse");
  assert.notEqual(ch, invalidationChannel(VID + 1), "distinct per verse");
  // A different secret yields a different (non-enumerable) token.
  assert.notEqual(ch, invalidationChannel(VID, "a-different-but-valid-secret-32chars!!"));
});

await ok("A5 buildInvalidationPayload is bounded + content-free (protocol version + revision + freshness only)", () => {
  setEnv({ secret: SECRET, realtime: "1" });
  const p = buildInvalidationPayload({ eventType: "config.applied", subjectType: "verse_config", configRevision: 7, verseId: VID, effectiveHash: "eh" });
  assert.deepEqual(Object.keys(p).sort(), ["configRevision", "eventType", "freshnessToken", "subjectType", "v"]);
  assert.equal(p.v, INVALIDATION_PROTOCOL_VERSION);
  assert.equal(p.configRevision, 7);
  assert.equal(typeof p.freshnessToken, "string");
  // The key allowlist above already proves boundedness; this belt-and-suspenders
  // check confirms no config CONTENT leaks (configRevision is an allowed key, so
  // the bare substring "config" is expected and not tested here).
  const blob = JSON.stringify(p);
  for (const bad of ["afterConfig", "builderConfig", "ownerUserId", "\"slug\"", "\"name\"", "\"patch\"", String(VID)]) {
    assert.ok(!blob.includes(bad), `payload must not leak '${bad}'`);
  }
});

await ok("A7 emitInvalidation WITHOUT a secret -> best-effort no-op ({emitted:false}); broadcast NEVER called; never throws", async () => {
  setEnv({ secret: null, realtime: "1" });
  let called = 0;
  const r = await emitInvalidation(async () => { called += 1; }, { eventType: "config.applied", configRevision: 3, verseId: VID });
  assert.equal(r.emitted, false, "no emit without a secret");
  assert.equal(called, 0, "broadcast not attempted without a secret");
});

await ok("A8 emitInvalidation WITH a secret -> emits the bounded payload to the derived channel", async () => {
  setEnv({ secret: SECRET, realtime: "1" });
  let seen = null;
  const r = await emitInvalidation(async (channel, payload) => { seen = { channel, payload }; }, { eventType: "config.applied", configRevision: 4, verseId: VID, effectiveHash: "eh" });
  assert.equal(r.emitted, true);
  assert.equal(seen.channel, invalidationChannel(VID));
  assert.equal(seen.payload.configRevision, 4);
  assert.equal(seen.payload.v, INVALIDATION_PROTOCOL_VERSION);
});

await ok("A9 emitInvalidation swallows a broadcast failure (never breaks the commit path)", async () => {
  setEnv({ secret: SECRET, realtime: "1" });
  const r = await emitInvalidation(async () => { throw new Error("transport down"); }, { eventType: "config.applied", configRevision: 5, verseId: VID });
  assert.equal(r.emitted, false);
  assert.ok(String(r.error).includes("transport down"));
});

console.log("\nB. getInvalidationCapability (owner-only capability)");

function svcWith({ ownership, configFull } = {}) {
  const own = ownership || { exists: true, isPredefined: false, ownerUserId: OWNER, status: "active" };
  const cfg = configFull === undefined
    ? { verse_id: VID, config_authority: "canonical", config: { archetype: "x" }, config_revision: 9 }
    : configFull;
  return makeConfigCoreService({
    model: { async readVerseOwnership() { return own; }, async readVerseConfigFull() { return cfg; } },
    rateLimit: async () => ({ allowed: true }),
  });
}

await ok("B1 realtime OFF -> { enabled:false, reason:'disabled' } (no channel, even with a secret)", async () => {
  setEnv({ secret: SECRET, realtime: null });
  const cap = await svcWith().getInvalidationCapability({ verseId: VID, actorUserId: OWNER });
  assert.equal(cap.enabled, false);
  assert.equal(cap.reason, "disabled");
  assert.equal(cap.channel, undefined);
  assert.equal(cap.protocolVersion, INVALIDATION_PROTOCOL_VERSION);
});

await expectCode("B2 realtime ON + NO secret -> invalidation_unavailable (fail closed, 503)", async () => {
  setEnv({ secret: null, realtime: "1" });
  await svcWith().getInvalidationCapability({ verseId: VID, actorUserId: OWNER });
}, "invalidation_unavailable");

await ok("B3 realtime ON + secret + canonical owner -> { enabled, channel, configRevision }; no id/config/owner/secret leak", async () => {
  setEnv({ secret: SECRET, realtime: "1" });
  const cap = await svcWith().getInvalidationCapability({ verseId: VID, actorUserId: OWNER });
  assert.equal(cap.enabled, true);
  assert.equal(cap.channel, invalidationChannel(VID));
  assert.equal(cap.configRevision, 9);
  assert.equal(cap.protocolVersion, INVALIDATION_PROTOCOL_VERSION);
  const blob = JSON.stringify(cap);
  assert.ok(!blob.includes(String(VID)), "no numeric verse id in the capability");
  assert.ok(!blob.includes(SECRET), "no secret in the capability");
  assert.ok(!("config" in cap) && !("ownerUserId" in cap), "no config/owner in the capability");
});

await ok("B4 realtime ON + secret + NON-canonical -> { enabled:false, reason:'not_canonical' }", async () => {
  setEnv({ secret: SECRET, realtime: "1" });
  const cap = await svcWith({ configFull: { verse_id: VID, config_authority: "legacy", config_revision: 1 } }).getInvalidationCapability({ verseId: VID, actorUserId: OWNER });
  assert.equal(cap.enabled, false);
  assert.equal(cap.reason, "not_canonical");
  assert.equal(cap.channel, undefined);
});

await expectCode("B5 non-owner -> forbidden (capability never revealed)", async () => {
  setEnv({ secret: SECRET, realtime: "1" });
  await svcWith({ ownership: { exists: true, isPredefined: false, ownerUserId: 999 } }).getInvalidationCapability({ verseId: VID, actorUserId: OWNER });
}, "forbidden");

await expectCode("B6 predefined -> predefined_not_allowed", async () => {
  setEnv({ secret: SECRET, realtime: "1" });
  await svcWith({ ownership: { exists: true, isPredefined: true, ownerUserId: null } }).getInvalidationCapability({ verseId: VID, actorUserId: OWNER });
}, "predefined_not_allowed");

await expectCode("B7 anonymous (no actor) -> forbidden", async () => {
  setEnv({ secret: SECRET, realtime: "1" });
  await svcWith().getInvalidationCapability({ verseId: VID, actorUserId: null });
}, "forbidden");

console.log("\nC. Controller invalidationCapability (actor-from-context; read not paused by maintenance)");

function fakeRes() {
  return { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
}
function fakeReq({ id = VID, userId = OWNER, body = {} } = {}) {
  return { params: { id: String(id) }, user: userId == null ? undefined : { id: userId }, body };
}

await ok("C1 owner GET -> 200 capability; actor taken from req.user.id (never body)", async () => {
  let seen = null;
  ctrl.__setConfigCoreServiceForTests({ async getInvalidationCapability(input) { seen = input; return { enabled: true, channel: "vl-cfg-inv-abc", configRevision: 9, protocolVersion: 1 }; } });
  const res = fakeRes();
  await ctrl.invalidationCapability(fakeReq({ userId: OWNER, body: { actorUserId: 999 } }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.channel, "vl-cfg-inv-abc");
  assert.equal(seen.actorUserId, OWNER);
  ctrl.__setConfigCoreServiceForTests(null);
});

await ok("C2 capability read is NOT paused by maintenance (reads stay available)", async () => {
  process.env.VARIANT_PHASE3_MAINTENANCE_ENABLED = "1";
  try {
    ctrl.__setConfigCoreServiceForTests({ async getInvalidationCapability() { return { enabled: true, channel: "vl-cfg-inv-abc", configRevision: 9, protocolVersion: 1 }; } });
    const res = fakeRes();
    await ctrl.invalidationCapability(fakeReq(), res);
    assert.equal(res.statusCode, 200, "read not blocked by maintenance");
  } finally { delete process.env.VARIANT_PHASE3_MAINTENANCE_ENABLED; ctrl.__setConfigCoreServiceForTests(null); }
});

await ok("C3 service fail-closed (invalidation_unavailable) maps to 503", async () => {
  const { ConfigCoreError } = await import("../verseArch/configCore/configCoreErrors.js");
  ctrl.__setConfigCoreServiceForTests({ async getInvalidationCapability() { throw new ConfigCoreError("invalidation_unavailable"); } });
  const res = fakeRes();
  await ctrl.invalidationCapability(fakeReq(), res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, "invalidation_unavailable");
  ctrl.__setConfigCoreServiceForTests(null);
});

console.log("\nD. Route registration source-gate");

const routesSrc = fs.readFileSync(new URL("../verseArch/configCore/configCoreRoutes.js", import.meta.url), "utf8");

await ok("D1 GET invalidation-capability route is declared owner-only + capability-guarded", () => {
  assert.ok(routesSrc.includes("invalidation-capability"), "capability route path present");
  assert.ok(/declareRoute\(\{ method: "GET", path: INVALIDATION_CAPABILITY_PATH, capability: CONFIG_CORE_CAPABILITY, ownerOnly: true \}\)/.test(routesSrc), "declared GET owner-only");
  assert.ok(routesSrc.includes("ctrl.invalidationCapability"), "wired to the controller handler");
});

// Restore env.
setEnv({ secret: ENV0.SESSION_SECRET ?? null, realtime: ENV0.RT ?? null });

console.log(`\nGATE K CLIENT-INVALIDATION (SERVER) CONTRACT: ${pass} passed, ${fail} failed`);
if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
if (fail > 0) process.exit(1);
