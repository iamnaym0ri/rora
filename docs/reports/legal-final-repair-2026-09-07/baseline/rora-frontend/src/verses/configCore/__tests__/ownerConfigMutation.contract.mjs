// =====================================================================
// Variant Layer — Client owner config-mutation controller contract (Gate J §15)
// =====================================================================
//
// PURE proof (no React, no axios, no network) of the CLIENT half of the owner
// design-sender cutover (carried item #1), exercising
// createOwnerConfigMutationController with injected fakes:
//
//   - a stable idempotency UUID is generated once and threaded to the write;
//   - a caller-supplied UUID is REUSED (not regenerated) — retry-on-retry safety;
//   - the current config revision is sent as expectedRevision;
//   - a `stale_revision` conflict refetches the revision and retries ONCE with the
//     SAME idempotency UUID (never a second UUID);
//   - a non-stale error surfaces (carrying the idempotency UUID) without retry;
//   - an unavailable revision fails closed (revision_unavailable), no write;
//   - only the structured `operations` list is ever sent (no builder_config).
//
//   node rora-frontend/src/verses/configCore/__tests__/ownerConfigMutation.contract.mjs

import assert from "node:assert/strict";
import { createOwnerConfigMutationController } from "../ownerConfigMutationController.js";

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

// A fake postMutation that records every call and returns a scripted result (or
// throws a scripted typed error) per attempt.
function makePost(script) {
  const calls = [];
  const fn = async (verseId, body) => {
    calls.push({ verseId, body });
    const r = typeof script === "function" ? script(calls.length, body) : script;
    if (r && r.__throw) throw r.__throw;
    return r;
  };
  fn.calls = calls;
  return fn;
}
function staleError() { const e = new Error("stale"); e.code = "stale_revision"; e.status = 409; return e; }

const DESIGN_OP = [{ key: "designProfile", value: { accent: "gold" } }];
const RESET_OP = [{ key: "designProfile", value: {} }];

console.log("Owner config-mutation controller");

await ok("1 generates a UUID once + threads it + sends expectedRevision from fetchRevision", async () => {
  let generated = 0;
  const post = makePost({ revision: 6, replayed: false });
  const c = createOwnerConfigMutationController({
    fetchRevision: async () => 5,
    postMutation: post,
    generateId: () => { generated += 1; return "gen-uuid-1"; },
  });
  const r = await c.applyOperations({ verseId: 42, operations: DESIGN_OP });
  assert.equal(generated, 1, "UUID generated exactly once");
  assert.equal(post.calls.length, 1);
  assert.equal(post.calls[0].body.expectedRevision, 5, "sends the fetched revision");
  assert.equal(post.calls[0].body.idempotencyKey, "gen-uuid-1", "UUID threaded to the write");
  assert.deepEqual(post.calls[0].body.operations, DESIGN_OP, "only the structured operations are sent");
  assert.equal(r.idempotencyKey, "gen-uuid-1");
  assert.equal(r.revision, 6);
});

await ok("2 a caller-supplied UUID is REUSED, never regenerated (retry-on-retry)", async () => {
  let generated = 0;
  const post = makePost({ revision: 6 });
  const c = createOwnerConfigMutationController({
    fetchRevision: async () => 5, postMutation: post,
    generateId: () => { generated += 1; return "fresh"; },
  });
  const r = await c.applyOperations({ verseId: 42, operations: RESET_OP, idempotencyKey: "held-by-caller" });
  assert.equal(generated, 0, "did not generate — reused caller UUID");
  assert.equal(post.calls[0].body.idempotencyKey, "held-by-caller");
  assert.equal(r.idempotencyKey, "held-by-caller");
});

await ok("3 stale_revision -> refetch + retry ONCE with the SAME UUID and the new revision", async () => {
  const revs = [5, 8]; // first read 5, refetch 8
  const post = makePost((n) => (n === 1 ? { __throw: staleError() } : { revision: 9, replayed: false }));
  const c = createOwnerConfigMutationController({
    fetchRevision: async () => revs.shift(),
    postMutation: post,
    generateId: () => "stable-uuid",
  });
  const r = await c.applyOperations({ verseId: 42, operations: DESIGN_OP });
  assert.equal(post.calls.length, 2, "retried exactly once");
  assert.equal(post.calls[0].body.expectedRevision, 5);
  assert.equal(post.calls[1].body.expectedRevision, 8, "retry uses the refreshed revision");
  assert.equal(post.calls[0].body.idempotencyKey, "stable-uuid");
  assert.equal(post.calls[1].body.idempotencyKey, "stable-uuid", "SAME UUID on retry — never a second one");
  assert.equal(r.retriedOnStale, true);
  assert.equal(r.revision, 9);
});

await ok("4 stale_revision but the refetched revision is UNCHANGED -> no infinite retry, surfaces stale", async () => {
  const post = makePost({ __throw: staleError() });
  const c = createOwnerConfigMutationController({
    fetchRevision: async () => 5, // same both times
    postMutation: post, generateId: () => "u",
  });
  let threw = null;
  try { await c.applyOperations({ verseId: 42, operations: DESIGN_OP }); } catch (e) { threw = e; }
  assert.ok(threw && threw.code === "stale_revision");
  assert.equal(post.calls.length, 1, "did NOT retry when the revision did not move");
  assert.equal(threw.idempotencyKey, "u", "surfaced error carries the UUID for a manual retry");
});

await ok("5 a non-stale server error surfaces immediately (no retry) carrying the UUID", async () => {
  const err = new Error("forbidden"); err.code = "forbidden_owner_patch_key"; err.status = 400;
  const post = makePost({ __throw: err });
  const c = createOwnerConfigMutationController({
    fetchRevision: async () => 5, postMutation: post, generateId: () => "u2",
  });
  let threw = null;
  try { await c.applyOperations({ verseId: 42, operations: DESIGN_OP }); } catch (e) { threw = e; }
  assert.ok(threw && threw.code === "forbidden_owner_patch_key");
  assert.equal(post.calls.length, 1, "non-stale errors are not retried");
  assert.equal(threw.idempotencyKey, "u2");
});

await expectCode("6 revision unavailable (null) -> fail closed, NO write", async () => {
  const post = makePost({ revision: 6 });
  const c = createOwnerConfigMutationController({
    fetchRevision: async () => null, postMutation: post, generateId: () => "u3",
  });
  await c.applyOperations({ verseId: 42, operations: DESIGN_OP });
  assert.equal(post.calls.length, 0);
}, "revision_unavailable");

await expectCode("7 empty operations -> invalid_operations, no revision read, no write", async () => {
  let revRead = 0;
  const post = makePost({ revision: 6 });
  const c = createOwnerConfigMutationController({
    fetchRevision: async () => { revRead += 1; return 5; }, postMutation: post, generateId: () => "u4",
  });
  await c.applyOperations({ verseId: 42, operations: [] });
  assert.equal(revRead, 0);
  assert.equal(post.calls.length, 0);
}, "invalid_operations");

await expectCode("8 missing verseId -> invalid_verse", async () => {
  const c = createOwnerConfigMutationController({
    fetchRevision: async () => 5, postMutation: makePost({}), generateId: () => "u5",
  });
  await c.applyOperations({ operations: DESIGN_OP });
}, "invalid_verse");

await ok("9 the body NEVER contains builder_config / afterConfig / a compiled payload", async () => {
  const post = makePost({ revision: 6 });
  const c = createOwnerConfigMutationController({
    fetchRevision: async () => 5, postMutation: post, generateId: () => "u6",
  });
  await c.applyOperations({ verseId: 42, operations: DESIGN_OP });
  const keys = Object.keys(post.calls[0].body).sort();
  assert.deepEqual(keys, ["expectedRevision", "idempotencyKey", "operations"], "only the safe structured envelope");
});

console.log(`\nOWNER CONFIG-MUTATION CONTROLLER CONTRACT: ${pass} passed, ${fail} failed`);
if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
if (fail > 0) process.exit(1);
