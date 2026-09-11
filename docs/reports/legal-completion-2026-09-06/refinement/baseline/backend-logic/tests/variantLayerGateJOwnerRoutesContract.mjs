// =====================================================================
// Variant Layer — Phase 3 CP-B — Gate J safe Config Core owner routes
// OFFLINE contract (§15)
// =====================================================================
//
// PURE-logic proof (NO database, NO network) that the Config Core owner routes
// are the SAFE structured surface the brief §15 requires. Four parts:
//
//  A. configCoreService.applyStructuredOwnerMutation — the server-side derivation:
//     accepts only a structured `operations` list; the server derives the full
//     canonical config / class / impact / effective / hashes / projection /
//     payload version; dry-run writes NOTHING; unknown/forbidden ops are refused;
//     non-canonical / stale / non-owner / predefined fail closed; the projection
//     and revision commit through ONE atomic write.
//
//  B. configCoreController mutate/rollback envelope — a trusted full afterConfig /
//     builderSurface / builder_config / compiled payload / hash / resolver output
//     / mutation class / impact is REFUSED (full_document_injection); a stable
//     client idempotency UUID is required to apply; the actor is taken from the
//     server context, never the body; dry-run needs no key; maintenance pauses.
//
//  C. requireCapability route guard — anonymous denied (401), non-owner denied
//     (403), predefined denied (403), owner permitted (next + stashed auth).
//
//  D. Route registration + envelope source-gates — every route is declared
//     owner-only; the controller forbids the full-document envelope fields.
//
//   node backend-logic/tests/variantLayerGateJOwnerRoutesContract.mjs

process.env.SUPABASE_URL ||= "http://localhost:9/offline-test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "offline-test-key";
// Deterministic flag baseline (maintenance OFF, realtime OFF) for the controller.
delete process.env.VARIANT_PHASE3_MAINTENANCE_ENABLED;
delete process.env.VARIANT_REALTIME_INVALIDATION_ENABLED;

import assert from "node:assert/strict";
import fs from "node:fs";
import { makeConfigCoreService } from "../verseArch/configCore/configCoreService.js";
import { translateLegacyToCanonical } from "../verseArch/configCore/legacyTranslator.js";
import * as ctrl from "../verseArch/configCore/configCoreController.js";
import { requireCapability, CONFIG_CORE_CAPABILITY } from "../verseArch/configCore/routeCapabilityRegistry.js";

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

const VID = 771001;
const OWNER = 55;
const UUID = "11111111-2222-4333-8444-555555555555"; // valid v4-shaped UUID

// A valid builder surface + its canonical config (the current authoritative row).
const baseBc = {
  archetype: "editorial_journal", recipe: "reader", variant: null, mode: null,
  name: "Journal", slug: "journal", tone: "expressive", privacy: "public",
  hero: { type: "palette", value: "#111" }, designProfile: { accent: "sepia" }, behaviorOverrides: {},
};
const ri = { archetype_key: "editorial_journal", recipe_key: "reader", variant_key: null, mode_key: null, recipe_version: "1" };
const canonicalConfig = translateLegacyToCanonical({ builderConfig: baseBc, recipeInstance: ri }).config;

// A recording compileProjection that returns a valid D-026-shaped projection.
function recordingCompiler(rec) {
  return ({ templateKey, compilerInput, verseId }) => {
    rec.calls.push({ templateKey, verseId, name: compilerInput?.name });
    return { id: verseId, previewMode: false, manifest: { recipe: { key: "reader" } }, routes: { feed: {} } };
  };
}

// Fake model + service. rpcApplyMutation RECORDS its args (or throws if the test
// wants to prove zero writes).
function makeService({ ownership, configFull, rpc, compileRec } = {}) {
  const own = ownership || { exists: true, isPredefined: false, ownerUserId: OWNER, status: "active" };
  const cfg = configFull === undefined
    ? { verse_id: VID, config_authority: "canonical", config: canonicalConfig, config_revision: 3, compiled_config_revision: 3 }
    : configFull;
  const rpcCalls = [];
  const model = {
    async readVerseOwnership() { return own; },
    async readVerseConfigFull() { return cfg; },
    async readVerseBuilderState() {
      return { builderConfig: baseBc, recipeInstance: ri, manifest: null, storedCompiledPayload: null, templateKey: "aesthetic_club", payloadVersion: 4, pinnedLegacy: false };
    },
    async rpcApplyMutation(args) {
      rpcCalls.push(args);
      if (typeof rpc === "function") return rpc(args);
      return { revision: args.expectedRevision + 1, replayed: false };
    },
  };
  const svc = makeConfigCoreService({
    model,
    rateLimit: async () => ({ allowed: true }),
    compileProjection: recordingCompiler(compileRec || { calls: [] }),
  });
  return { svc, rpcCalls, model };
}

const op = (key, value) => ({ key, value });

console.log("A. applyStructuredOwnerMutation (server-side derivation)");

await ok("A1 owner apply: server-derives config/class/projection and commits via ONE atomic mutation", async () => {
  const compileRec = { calls: [] };
  const { svc, rpcCalls } = makeService({ compileRec });
  const r = await svc.applyStructuredOwnerMutation({
    verseId: VID, actorUserId: OWNER, expectedRevision: 3,
    operations: [op("designProfile", { accent: "gold" })], idempotencyKey: UUID, dryRun: false,
  });
  assert.equal(r.dryRun, false);
  assert.equal(r.revision, 4);
  assert.deepEqual(r.appliedOperations, ["designProfile"]);
  assert.equal(rpcCalls.length, 1, "exactly ONE atomic write");
  const call = rpcCalls[0];
  // The single atomic write carries the SERVER-DERIVED afterConfig + compiled
  // projection + payload version together (projection + revision are one unit).
  assert.ok(call.afterConfig && typeof call.afterConfig === "object", "server-derived afterConfig");
  assert.ok(call.compiledPayload && call.compiledPayload.id === VID && call.compiledPayload.previewMode === false, "validated real-ID projection");
  assert.equal(call.payloadVersion, 5, "server-derived payload version (4 -> 5)");
  assert.ok(call.mutationClass, "server-derived mutation class");
  assert.ok(typeof call.afterConfigHash === "string" && call.afterConfigHash.length > 0, "server-derived config hash");
  assert.ok(typeof call.effectiveHash === "string" && call.effectiveHash.length > 0, "server-derived effective hash");
  assert.equal(compileRec.calls.length, 1, "projection compiled once");
  assert.equal(compileRec.calls[0].verseId, VID, "compiled with the REAL numeric verse id");
});

await ok("A2 DRY-RUN derives everything and performs ZERO writes", async () => {
  const compileRec = { calls: [] };
  const { svc, rpcCalls } = makeService({ compileRec });
  const r = await svc.applyStructuredOwnerMutation({
    verseId: VID, actorUserId: OWNER, expectedRevision: 3,
    operations: [op("designProfile", { accent: "gold" })], idempotencyKey: null, dryRun: true,
  });
  assert.equal(r.dryRun, true);
  assert.equal(r.revision, 3, "current revision unchanged");
  assert.equal(r.nextRevision, 4);
  assert.equal(r.projectionValid, true, "projection was derived + validated");
  assert.ok(r.mutationClass && r.effectiveHash && r.configHash, "class + hashes derived");
  assert.equal(rpcCalls.length, 0, "DRY-RUN: no rpcApplyMutation call (zero writes)");
  assert.equal(compileRec.calls.length, 1, "still compiled the projection to validate it");
});

await expectCode("A3 unknown operation key -> unknown_owner_patch_key (no write)", async () => {
  const { svc, rpcCalls } = makeService();
  try {
    await svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 3, operations: [op("totallyUnknownKey", 1)], idempotencyKey: UUID });
  } finally { assert.equal(rpcCalls.length, 0); }
}, "unknown_owner_patch_key");

await expectCode("A4 forbidden op key (afterConfig injected as an op) -> forbidden_owner_patch_key (no write)", async () => {
  const { svc, rpcCalls } = makeService();
  try {
    await svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 3, operations: [op("afterConfig", { hacked: true })], idempotencyKey: UUID });
  } finally { assert.equal(rpcCalls.length, 0); }
}, "forbidden_owner_patch_key");

await expectCode("A4b forbidden op key (builder_config) -> forbidden_owner_patch_key", async () => {
  const { svc } = makeService();
  await svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 3, operations: [op("builder_config", {})], idempotencyKey: UUID });
}, "forbidden_owner_patch_key");

await expectCode("A5 empty operations -> invalid_operations (no write)", async () => {
  const { svc } = makeService();
  await svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 3, operations: [], idempotencyKey: UUID });
}, "invalid_operations");

await expectCode("A5b non-array operations -> invalid_operations", async () => {
  const { svc } = makeService();
  await svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 3, operations: { designProfile: {} }, idempotencyKey: UUID });
}, "invalid_operations");

await expectCode("A6 duplicate op key -> invalid_operations", async () => {
  const { svc } = makeService();
  await svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 3, operations: [op("designProfile", { a: 1 }), op("designProfile", { a: 2 })], idempotencyKey: UUID });
}, "invalid_operations");

await expectCode("A7 non-canonical authority -> authority_violation (no write)", async () => {
  const { svc, rpcCalls } = makeService({ configFull: { verse_id: VID, config_authority: "legacy", config: null, config_revision: 3 } });
  try {
    await svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 3, operations: [op("designProfile", { accent: "gold" })], idempotencyKey: UUID });
  } finally { assert.equal(rpcCalls.length, 0); }
}, "authority_violation");

await expectCode("A8 stale expectedRevision (CAS mismatch) -> stale_revision (no write)", async () => {
  const { svc, rpcCalls } = makeService(); // current revision is 3
  try {
    await svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 2, operations: [op("designProfile", { accent: "gold" })], idempotencyKey: UUID });
  } finally { assert.equal(rpcCalls.length, 0); }
}, "stale_revision");

await expectCode("A9 non-owner -> forbidden (no write)", async () => {
  const { svc, rpcCalls } = makeService({ ownership: { exists: true, isPredefined: false, ownerUserId: 999, status: "active" } });
  try {
    await svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 3, operations: [op("designProfile", { accent: "gold" })], idempotencyKey: UUID });
  } finally { assert.equal(rpcCalls.length, 0); }
}, "forbidden");

await expectCode("A10 predefined verse -> predefined_not_allowed (no write)", async () => {
  const { svc, rpcCalls } = makeService({ ownership: { exists: true, isPredefined: true, ownerUserId: null } });
  try {
    await svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 3, operations: [op("designProfile", { accent: "gold" })], idempotencyKey: UUID });
  } finally { assert.equal(rpcCalls.length, 0); }
}, "predefined_not_allowed");

console.log("\nB. Controller envelope (mutate / rollback)");

function fakeRes() {
  return {
    statusCode: 200, body: null, ended: false,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; this.ended = true; return this; },
  };
}
function fakeReq({ id = VID, userId = OWNER, body = {} } = {}) {
  return { params: { id: String(id) }, user: userId == null ? undefined : { id: userId }, body };
}

// A fake service that RECORDS calls; returns a canned result.
function fakeService(result = { dryRun: false, revision: 4, replayed: false, effectiveHash: "eh" }) {
  const calls = { mutation: [], rollback: [] };
  return {
    calls,
    applyStructuredOwnerMutation: async (input) => { calls.mutation.push(input); if (result instanceof Error) throw result; return result; },
    applyRollback: async (input) => { calls.rollback.push(input); if (result instanceof Error) throw result; return { revision: 5, replayed: false, effectiveHash: "eh2" }; },
  };
}

await ok("B1 mutate: full afterConfig at the envelope -> full_document_injection (service NOT called)", async () => {
  const fs2 = fakeService(); ctrl.__setConfigCoreServiceForTests(fs2);
  const res = fakeRes();
  await ctrl.mutate(fakeReq({ body: { expectedRevision: 3, idempotencyKey: UUID, operations: [op("designProfile", {})], afterConfig: { hacked: true } } }), res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, "full_document_injection");
  assert.equal(fs2.calls.mutation.length, 0, "service never called on injection");
});

await ok("B2 mutate: every trusted authority/document field is refused at the envelope", async () => {
  for (const field of ["builderSurface", "builder_config", "compiledPayload", "compiled_payload", "configHash", "effectiveHash", "mutationClass", "sideEffectClass", "impact", "touchedPaths", "payloadVersion", "rollbackOf", "resolverOutput", "events"]) {
    const fs2 = fakeService(); ctrl.__setConfigCoreServiceForTests(fs2);
    const res = fakeRes();
    await ctrl.mutate(fakeReq({ body: { expectedRevision: 3, idempotencyKey: UUID, operations: [op("designProfile", {})], [field]: {} } }), res);
    assert.equal(res.body.code, "full_document_injection", `field ${field} must be refused`);
    assert.equal(fs2.calls.mutation.length, 0);
  }
});

await ok("B3 mutate apply without a UUID idempotency key -> invalid_idempotency_key (service NOT called)", async () => {
  const fs2 = fakeService(); ctrl.__setConfigCoreServiceForTests(fs2);
  const res = fakeRes();
  await ctrl.mutate(fakeReq({ body: { expectedRevision: 3, operations: [op("designProfile", {})] } }), res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, "invalid_idempotency_key");
  assert.equal(fs2.calls.mutation.length, 0);
});

await ok("B4 mutate apply with a non-UUID idempotency key -> invalid_idempotency_key", async () => {
  const fs2 = fakeService(); ctrl.__setConfigCoreServiceForTests(fs2);
  const res = fakeRes();
  await ctrl.mutate(fakeReq({ body: { expectedRevision: 3, operations: [op("designProfile", {})], idempotencyKey: "not-a-uuid" } }), res);
  assert.equal(res.body.code, "invalid_idempotency_key");
  assert.equal(fs2.calls.mutation.length, 0);
});

await ok("B5 mutate owner apply: service called with actor from SERVER context (never the body)", async () => {
  const fs2 = fakeService(); ctrl.__setConfigCoreServiceForTests(fs2);
  const res = fakeRes();
  await ctrl.mutate(fakeReq({ userId: OWNER, body: { expectedRevision: 3, operations: [op("designProfile", { accent: "gold" })], idempotencyKey: UUID, actorUserId: 999999 } }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(fs2.calls.mutation.length, 1);
  assert.equal(fs2.calls.mutation[0].actorUserId, OWNER, "actor is req.user.id, NOT body.actorUserId");
  assert.equal(fs2.calls.mutation[0].idempotencyKey, UUID);
  assert.equal(fs2.calls.mutation[0].dryRun, false);
});

await ok("B6 mutate dry-run: NO idempotency key needed; service called with dryRun:true", async () => {
  const fs2 = fakeService({ dryRun: true, revision: 3, nextRevision: 4, projectionValid: true }); ctrl.__setConfigCoreServiceForTests(fs2);
  const res = fakeRes();
  await ctrl.mutate(fakeReq({ body: { expectedRevision: 3, operations: [op("designProfile", {})], dryRun: true } }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(fs2.calls.mutation.length, 1);
  assert.equal(fs2.calls.mutation[0].dryRun, true);
  assert.equal(res.body.dryRun, true);
});

await ok("B7 maintenance ON pauses the route -> 503 phase3_maintenance (service NOT called)", async () => {
  process.env.VARIANT_PHASE3_MAINTENANCE_ENABLED = "1";
  try {
    const fs2 = fakeService(); ctrl.__setConfigCoreServiceForTests(fs2);
    const res = fakeRes();
    await ctrl.mutate(fakeReq({ body: { expectedRevision: 3, operations: [op("designProfile", {})], idempotencyKey: UUID } }), res);
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.code, "phase3_maintenance");
    assert.equal(fs2.calls.mutation.length, 0);
  } finally { delete process.env.VARIANT_PHASE3_MAINTENANCE_ENABLED; }
});

await ok("B8 rollback: injection refused; requires UUID; calls applyRollback (D-024) with server-owned events", async () => {
  // injection
  let fs2 = fakeService(); ctrl.__setConfigCoreServiceForTests(fs2);
  let res = fakeRes();
  await ctrl.rollback(fakeReq({ body: { expectedRevision: 3, targetRevision: 1, idempotencyKey: UUID, effectiveHash: "x" } }), res);
  assert.equal(res.body.code, "full_document_injection");
  assert.equal(fs2.calls.rollback.length, 0);
  // missing UUID
  fs2 = fakeService(); ctrl.__setConfigCoreServiceForTests(fs2);
  res = fakeRes();
  await ctrl.rollback(fakeReq({ body: { expectedRevision: 3, targetRevision: 1 } }), res);
  assert.equal(res.body.code, "invalid_idempotency_key");
  assert.equal(fs2.calls.rollback.length, 0);
  // success
  fs2 = fakeService(); ctrl.__setConfigCoreServiceForTests(fs2);
  res = fakeRes();
  await ctrl.rollback(fakeReq({ userId: OWNER, body: { expectedRevision: 3, targetRevision: 1, idempotencyKey: UUID, actorUserId: 42 } }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(fs2.calls.rollback.length, 1);
  assert.equal(fs2.calls.rollback[0].actorUserId, OWNER, "actor from server context");
  assert.equal(fs2.calls.rollback[0].targetRevision, 1);
  assert.ok(Array.isArray(fs2.calls.rollback[0].events), "server-owned events supplied");
});

ctrl.__setConfigCoreServiceForTests(null); // restore the production singleton

console.log("\nC. requireCapability route guard (owner-only)");

function guardModel(own) { return { async readVerseOwnership() { return own; } }; }
async function runGuard(mw, req) {
  const res = fakeRes();
  let nexted = false;
  await mw(req, res, () => { nexted = true; });
  return { res, nexted };
}

await ok("C1 anonymous (no req.user) -> 401", async () => {
  const mw = requireCapability(CONFIG_CORE_CAPABILITY, { model: guardModel({ exists: true, isPredefined: false, ownerUserId: OWNER }) });
  const { res, nexted } = await runGuard(mw, { params: { id: String(VID) }, user: undefined });
  assert.equal(res.statusCode, 401);
  assert.equal(nexted, false);
});

await ok("C2 non-owner -> 403 forbidden", async () => {
  const mw = requireCapability(CONFIG_CORE_CAPABILITY, { model: guardModel({ exists: true, isPredefined: false, ownerUserId: 999 }) });
  const { res, nexted } = await runGuard(mw, { params: { id: String(VID) }, user: { id: OWNER } });
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, "forbidden");
  assert.equal(nexted, false);
});

await ok("C3 predefined -> 403 predefined_not_allowed", async () => {
  const mw = requireCapability(CONFIG_CORE_CAPABILITY, { model: guardModel({ exists: true, isPredefined: true, ownerUserId: null }) });
  const { res, nexted } = await runGuard(mw, { params: { id: String(VID) }, user: { id: OWNER } });
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, "predefined_not_allowed");
  assert.equal(nexted, false);
});

await ok("C4 owner -> next() + stashed trusted auth", async () => {
  const mw = requireCapability(CONFIG_CORE_CAPABILITY, { model: guardModel({ exists: true, isPredefined: false, ownerUserId: OWNER }) });
  const req = { params: { id: String(VID) }, user: { id: OWNER } };
  const { nexted } = await runGuard(mw, req);
  assert.equal(nexted, true);
  assert.ok(req.configCoreAuth && Number(req.configCoreAuth.actorUserId) === OWNER, "trusted auth stashed");
});

console.log("\nD. Route registration + envelope source-gates");

const routesSrc = fs.readFileSync(new URL("../verseArch/configCore/configCoreRoutes.js", import.meta.url), "utf8");
const ctrlSrc = fs.readFileSync(new URL("../verseArch/configCore/configCoreController.js", import.meta.url), "utf8");

await ok("D1 both owner routes are declared owner-only + capability-guarded", () => {
  assert.ok(routesSrc.includes("ownerOnly: true"), "declareRoute ownerOnly");
  assert.ok((routesSrc.match(/ownerOnly: true/g) || []).length >= 2, "mutate + rollback both owner-only");
  assert.ok(routesSrc.includes("requireCapability(CONFIG_CORE_CAPABILITY)"), "capability-guarded");
});

await ok("D2 the controller forbids the full-document envelope fields for BOTH routes", () => {
  for (const f of ["afterConfig", "builderSurface", "builder_config", "compiledPayload", "mutationClass", "impact", "effectiveHash", "payloadVersion"]) {
    assert.ok(ctrlSrc.includes(`"${f}"`), `forbidden field ${f} listed`);
  }
  assert.ok(ctrlSrc.includes("rejectFullDocumentInjection"), "envelope injection guard present");
  assert.ok(ctrlSrc.includes("full_document_injection"), "typed injection code");
  assert.ok(ctrlSrc.includes("UUID_RE"), "idempotency UUID validation");
  assert.ok(ctrlSrc.includes("emitInvalidationAfterCommit"), "invalidation emitted after commit");
});

console.log("\nE. Frontend design-sender payload contract (carried item #1)");
// Locks the EXACT structured payloads the deployed Command Panel senders emit
// (verseNav RESET_DESIGN_TO_DEFAULT + DesignCustomizeSheet.onSubmit) so the
// frontend cutover from the legacy /admin/config edge stays compatible with the
// Gate J route: a single `designProfile` operation, server-derived everything,
// one atomic write, the client idempotency UUID threaded to the writer.

await ok("E1 RESET_DESIGN_TO_DEFAULT payload {designProfile:{}} -> accepted, one atomic write, UUID threaded", async () => {
  const { svc, rpcCalls } = makeService({ compileRec: { calls: [] } });
  const r = await svc.applyStructuredOwnerMutation({
    verseId: VID, actorUserId: OWNER, expectedRevision: 3,
    operations: [op("designProfile", {})], idempotencyKey: UUID, dryRun: false,
  });
  assert.equal(r.dryRun, false);
  assert.deepEqual(r.appliedOperations, ["designProfile"]);
  assert.equal(rpcCalls.length, 1, "exactly ONE atomic write");
  assert.equal(rpcCalls[0].idempotencyKey, UUID, "client idempotency UUID threaded to the writer");
});

await ok("E2 DesignCustomizeSheet payload {designProfile:{preset,...tokens}} -> accepted, projection compiled from CANONICAL", async () => {
  const compileRec = { calls: [] };
  const { svc, rpcCalls } = makeService({ compileRec });
  const r = await svc.applyStructuredOwnerMutation({
    verseId: VID, actorUserId: OWNER, expectedRevision: 3,
    operations: [op("designProfile", { preset: "midnight_lounge", palette: "noir", accent: "#5aa9ff" })],
    idempotencyKey: UUID, dryRun: false,
  });
  assert.deepEqual(r.appliedOperations, ["designProfile"]);
  assert.equal(rpcCalls.length, 1);
  assert.ok(compileRec.calls.length >= 1 && compileRec.calls[0].verseId === VID, "projection compiled with the REAL numeric verse id");
});

await ok("E3 dry-run of the same design payload writes NOTHING (frontend preview safety)", async () => {
  const { svc, rpcCalls } = makeService({ compileRec: { calls: [] } });
  const r = await svc.applyStructuredOwnerMutation({
    verseId: VID, actorUserId: OWNER, expectedRevision: 3,
    operations: [op("designProfile", { accent: "gold" })], idempotencyKey: null, dryRun: true,
  });
  assert.equal(r.dryRun, true);
  assert.equal(rpcCalls.length, 0, "dry-run performs zero writes");
});

console.log(`\nGATE J OWNER-ROUTES CONTRACT: ${pass} passed, ${fail} failed`);
if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
if (fail > 0) process.exit(1);
