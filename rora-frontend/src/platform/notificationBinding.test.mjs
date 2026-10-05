import test from "node:test";
import assert from "node:assert/strict";
import { createBindingCheck } from "./notificationBinding.js";
import { createSessionBoundary } from "./sessionBoundary.js";

// Contract r5 §7: notificationBindingStatus() -> active | expired | revoked | none | unknown.
function harness(native) {
  const boundary = createSessionBoundary();
  boundary.reset("A", { reason: "session_start" });
  boundary.reset(null, { reason: "session_ended" });
  const cleared = [];
  const check = createBindingCheck({ bindingStatus: native, boundary, clear: async () => { cleared.push(1); } });
  return { boundary, cleared, check };
}

test("r5: only a revoked binding is cleared; active, expired, none and unknown keep everything", async () => {
  for (const status of ["active", "expired", "none", "unknown"]) {
    const h = harness(async () => ({ status }));
    assert.equal(await h.check(), status);
    assert.equal(h.cleared.length, 0, status);
  }
  const revoked = harness(async () => ({ status: "revoked" }));
  assert.equal(await revoked.check(), "revoked");
  assert.equal(revoked.cleared.length, 1, "the JS half (the conversation secret) goes too");
});

test("r5: an answer that is not in the table, or a native failure, changes nothing", async () => {
  for (const native of [async () => ({ status: "gone" }), async () => ({}), async () => null,
    async () => { throw Object.assign(new Error("timeout"), { code: "TIMEOUT" }); },
    async () => { throw new Error("no code"); }]) {
    const h = harness(native);
    assert.equal(await h.check(), "unknown");
    assert.equal(h.cleared.length, 0);
  }
});

test("r5: a shell without the method cannot tell expiry from revocation, so it clears (the r4 rule)", async () => {
  const h = harness(async () => { throw Object.assign(new Error('"RoraDevice.notificationBindingStatus()" is not implemented on android'), { code: "UNIMPLEMENTED" }); });
  assert.equal(await h.check(), "unsupported");
  assert.equal(h.cleared.length, 1);
});

test("r5: an answer that lands after a sign-in is stale and clears nothing", async () => {
  let release;
  const h = harness(() => new Promise((resolve) => { release = resolve; }));
  const pending = h.check();
  h.boundary.reset("A", { reason: "session_start" });
  release({ status: "revoked" });
  assert.equal(await pending, "stale");
  assert.equal(h.cleared.length, 0, "the sign-in's own registration decides");
});
