// =====================================================================
// Variant Layer — Phase 3 CP-B — D-023 structured-authority §10 contract
// =====================================================================
//
// The explicit §10 (Gate E) artifact for the remaining D-023 properties, at the
// layer where each is cleanly and honestly testable:
//
//   1. surface immutable under instant AND transactional mutations;
//   2. compatibility-baseline replacement is migration-only;
//   3. stable retry idempotency (the client UUID is threaded, unchanged, to the
//      single writer — so a retry hits the same DB idempotency slot);
//   4. CAS conflict fails closed with zero writes;
//   5. relational-twin consistency (twins derived ONLY for slug/privacy and
//      threaded to the same atomic writer);
//   6. no swallowed partial governance success (a writer/twin failure PROPAGATES
//      — the service never reports success after only one side commits).
//
// Parts (1),(2),(5-pure) are proven PURE against the server-owned registry.
// Parts (3),(4),(5-threading),(6) drive the REAL configCoreService with an
// injected model (same harness shape as the Gate J contract). The DB-transaction
// halves are additionally proven vs REAL Postgres: idempotency + CAS in
// variantLayerConfigCorePgProof (D15–D21, C/VL001) and the atomic slug-twin
// rollback (VL020) in variantLayerW1RelationalTwinPgProof (D1/D2). This file
// makes the six §10 properties explicit and self-checking.
//
//   node backend-logic/tests/variantLayerD023StructuredAuthorityContract.mjs

process.env.SUPABASE_URL ||= "http://localhost:9/offline-test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "offline-test-key";
delete process.env.VARIANT_PHASE3_MAINTENANCE_ENABLED;

import assert from "node:assert/strict";
import {
  validateOwnerBuilderPatch, OWNER_COMMAND_MAP, ALLOWED_OWNER_PATCH_KEYS,
  FORBIDDEN_OWNER_PATCH_KEYS, summarizeMutationCommandRegistry,
} from "../verseArch/configCore/mutationCommandRegistry.js";
import { makeConfigCoreService } from "../verseArch/configCore/configCoreService.js";
import { translateLegacyToCanonical } from "../verseArch/configCore/legacyTranslator.js";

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

// ── Injectable service harness (mirrors the Gate J contract) ────────────
const VID = 772001, OWNER = 77, UUID = "22222222-3333-4444-8555-666666666666";
const baseBc = {
  archetype: "editorial_journal", recipe: "reader", variant: null, mode: null,
  name: "Journal", slug: "journal", tone: "expressive", privacy: "public",
  hero: { type: "palette", value: "#111" }, designProfile: { accent: "sepia" }, behaviorOverrides: {},
};
const ri = { archetype_key: "editorial_journal", recipe_key: "reader", variant_key: null, mode_key: null, recipe_version: "1" };
const canonicalConfig = translateLegacyToCanonical({ builderConfig: baseBc, recipeInstance: ri }).config;

function makeService({ ownership, configFull, rpc } = {}) {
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
    compileProjection: ({ verseId }) => ({ id: verseId, previewMode: false, manifest: { recipe: { key: "reader" } }, routes: { feed: {} } }),
  });
  return { svc, rpcCalls };
}
const op = (key, value) => ({ key, value });

console.log("D-023 §10 structured-authority contract\n");

// ── (1) surface immutable under instant AND transactional ───────────────
console.log("(1) compatibility envelope is immutable to owner mutations");
for (const k of ["builderSurface", "builder_config", "afterConfig", "config", "compiledPayload", "compiled_payload", "configHash", "effectiveHash", "payloadVersion", "identity", "schemaVersion", "overrides"]) {
  await ok(`(1) direct envelope/authority key '${k}' is forbidden`, () => {
    const r = validateOwnerBuilderPatch({ [k]: {} });
    assert.equal(r.ok, false);
    assert.equal(r.code, "forbidden_owner_patch_key");
  });
}
await ok("(1) a valid INSTANT patch (designProfile) is accepted as instant, never migration", () => {
  const r = validateOwnerBuilderPatch({ designProfile: { accent: "gold" } });
  assert.equal(r.ok, true); assert.equal(r.mutationClass, "instant");
});
await ok("(1) a valid TRANSACTIONAL patch (features) is accepted as transactional, never migration", () => {
  const r = validateOwnerBuilderPatch({ features: { room: true } });
  assert.equal(r.ok, true); assert.equal(r.mutationClass, "transactional");
});
await ok("(1) an unknown key is rejected (cannot smuggle an unrecognized surface key)", () => {
  const r = validateOwnerBuilderPatch({ someUnknownRoot: 1 });
  assert.equal(r.ok, false); assert.equal(r.code, "unknown_owner_patch_key");
});

// ── (2) compatibility-baseline replacement is migration-only ────────────
console.log("(2) baseline replacement is migration-only");
await ok("(2) NO owner command is migration-class (owner routes carry only instant/transactional)", () => {
  const classes = [...OWNER_COMMAND_MAP.values()].map((c) => c.mutationClass);
  assert.ok(classes.length > 0);
  assert.ok(classes.every((c) => c === "instant" || c === "transactional"), `owner command classes: ${[...new Set(classes)].join(",")}`);
});
await ok("(2) every envelope/document/identity root is on the forbidden list (only a migration wrapper writes the baseline)", () => {
  for (const k of ["builderSurface", "builder_config", "afterConfig", "config", "identity", "schemaVersion", "recipe", "archetype"]) {
    assert.ok(FORBIDDEN_OWNER_PATCH_KEYS.includes(k), `${k} forbidden`);
  }
});

// ── (3) stable retry idempotency (client UUID threaded to the one writer) ─
console.log("(3) stable retry idempotency");
await ok("(3) the client idempotency UUID is threaded UNCHANGED to the single writer (retry hits the same DB slot)", async () => {
  const { svc, rpcCalls } = makeService();
  await svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 3, operations: [op("designProfile", { accent: "gold" })], idempotencyKey: UUID });
  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0].idempotencyKey, UUID, "same UUID reaches the writer");
});
await ok("(3) a retry with the same UUID + same ops threads the identical key again (deterministic)", async () => {
  const { svc, rpcCalls } = makeService();
  const args = { verseId: VID, actorUserId: OWNER, expectedRevision: 3, operations: [op("designProfile", { accent: "gold" })], idempotencyKey: UUID };
  await svc.applyStructuredOwnerMutation({ ...args });
  await svc.applyStructuredOwnerMutation({ ...args });
  assert.equal(rpcCalls[0].idempotencyKey, UUID);
  assert.equal(rpcCalls[1].idempotencyKey, UUID);
  // the pure validator is deterministic (a stable fingerprint input across retries)
  const a = validateOwnerBuilderPatch({ designProfile: { accent: "gold" } });
  const b = validateOwnerBuilderPatch({ designProfile: { accent: "gold" } });
  assert.deepEqual(a, b);
});

// ── (4) CAS conflict fails closed with zero writes ──────────────────────
console.log("(4) CAS conflict");
await expectCode("(4) stale expectedRevision -> stale_revision, no write", async () => {
  const { svc, rpcCalls } = makeService(); // current revision is 3
  try {
    await svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 2, operations: [op("designProfile", { accent: "gold" })], idempotencyKey: UUID });
  } finally { assert.equal(rpcCalls.length, 0, "no writer call on CAS mismatch"); }
}, "stale_revision");

// ── (5) relational-twin consistency ─────────────────────────────────────
console.log("(5) relational-twin consistency");
await ok("(5-pure) twins derived ONLY for slug/privacy; slug->slug, privacy->visibility", () => {
  assert.deepEqual(validateOwnerBuilderPatch({ slug: "x" }).relationalTwins, ["slug"]);
  assert.deepEqual(validateOwnerBuilderPatch({ privacy: "public" }).relationalTwins, ["privacy"]);
  assert.deepEqual(validateOwnerBuilderPatch({ designProfile: {} }).relationalTwins, []);
  const cmds = Object.fromEntries(summarizeMutationCommandRegistry().commands.map((c) => [c.key, c.relationalTwin]));
  assert.equal(cmds.slug, "slug");
  assert.equal(cmds.privacy, "visibility");
});
await ok("(5-service) a slug op threads relationalSlug to the SAME atomic writer; a design op threads NO twin", async () => {
  const s1 = makeService();
  await s1.svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 3, operations: [op("slug", "journal-2")], idempotencyKey: UUID });
  assert.equal(s1.rpcCalls.length, 1, "one atomic write");
  assert.equal(s1.rpcCalls[0].relationalSlug, "journal-2", "slug twin threaded to the writer");
  const s2 = makeService();
  await s2.svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 3, operations: [op("designProfile", { accent: "gold" })], idempotencyKey: UUID });
  assert.ok(s2.rpcCalls[0].relationalSlug == null && s2.rpcCalls[0].relationalVisibility == null, "no twin for a design-only op");
});

// ── (6) no swallowed partial governance success ─────────────────────────
console.log("(6) no swallowed partial governance success");
await expectCode("(6) a writer/twin failure (slug_taken/VL020) PROPAGATES — the service does not return success", async () => {
  const { svc } = makeService({ rpc: () => { const e = new Error("slug already taken"); e.code = "slug_taken"; throw e; } });
  await svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 3, operations: [op("slug", "taken-slug")], idempotencyKey: UUID });
}, "slug_taken");
await ok("(6) a generic writer failure is not swallowed into a false success", async () => {
  const { svc } = makeService({ rpc: () => { throw new Error("db exploded"); } });
  let threw = false;
  try { await svc.applyStructuredOwnerMutation({ verseId: VID, actorUserId: OWNER, expectedRevision: 3, operations: [op("designProfile", { accent: "gold" })], idempotencyKey: UUID }); }
  catch { threw = true; }
  assert.equal(threw, true, "writer failure propagates (no false success)");
});

console.log(`\nD-023 §10 STRUCTURED-AUTHORITY CONTRACT: ${pass} passed, ${fail} failed`);
if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
if (fail > 0) process.exit(1);
void ALLOWED_OWNER_PATCH_KEYS;
