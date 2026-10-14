#!/usr/bin/env node
// Channel Hub Profile Overlay — controller contract.
//
// PURE. The transport is injected, so this exercises the real state machine
// with zero network and zero DOM.
//
// Proves the request ledger and the cross-target discipline:
//   - one projection request per explicit open;
//   - a fresh same-target re-open costs ZERO requests;
//   - entering edit mode costs ZERO requests;
//   - a target change aborts in flight work and clears the previous projection
//     BEFORE anything can render;
//   - a late response for a previous member is discarded and can never paint
//     over the current one;
//   - a permanent denial CLEARS protected content rather than hiding it;
//   - a transient failure keeps known content but marks it stale;
//   - there is no polling and no storage write.

import assert from "node:assert/strict";

import { createProfileController, PROFILE_STATE } from "../profileController.js";
import { PROFILE_FAILURE } from "../profileTransport.js";
import { EDITABLE_FIELD } from "../profileContract.js";

const EDITABLE_FIELD_BIO = EDITABLE_FIELD.BIO;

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

function payload({ verseId = 41, subaccountId = 7001, displayName = "Rhea" } = {}) {
  return {
    kind: "channel_hub.member_profile",
    version: 1,
    verseId,
    subaccountId,
    identity: { displayName, avatarAvailability: "absent", bannerAvailability: "absent" },
    content: {},
    membership: { membershipState: "active" },
    appearance: { appearanceSource: "recipe_default" },
    viewer: { relationship: "member", editableFields: [], availableActions: [] },
    freshness: { generatedAt: "2026-07-30T00:00:00.000Z", profileRevision: 1 },
  };
}

/** A transport whose every response is resolved by the test, by hand. */
function deferredTransport() {
  const calls = [];
  return {
    calls,
    transport: {
      readProfile({ verseId, subaccountId, signal }) {
        let resolve;
        const promise = new Promise((r) => { resolve = r; });
        const entry = { verseId, subaccountId, signal, resolve, aborted: false };
        signal?.addEventListener?.("abort", () => { entry.aborted = true; });
        calls.push(entry);
        return promise;
      },
    },
  };
}

function immediateTransport(responder) {
  const calls = [];
  return {
    calls,
    transport: {
      async readProfile(args) {
        calls.push(args);
        return responder(args, calls.length);
      },
    },
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

console.log("\nprofileController — request ledger");

await test("an explicit open issues exactly one projection request", async () => {
  const { calls, transport } = immediateTransport(() => ({ ok: true, payload: payload() }));
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  assert.equal(calls.length, 1);
  assert.equal(controller.getSnapshot().state, PROFILE_STATE.READY_VIEW);
});

await test("a fresh same-target re-open costs zero additional requests", async () => {
  const { calls, transport } = immediateTransport(() => ({ ok: true, payload: payload() }));
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  assert.equal(calls.length, 1, "the reuse window must absorb repeat opens");
});

await test("entering edit mode costs zero additional requests", async () => {
  const { calls, transport } = immediateTransport(() => ({ ok: true, payload: payload() }));
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  controller.open({ verseId: 41, subaccountId: 7001, edit: true });
  await tick();
  assert.equal(calls.length, 1);
  assert.equal(controller.getSnapshot().editRequested, true);
});

await test("a stale reuse window refetches on the next explicit open", async () => {
  let clock = 0;
  const { calls, transport } = immediateTransport(() => ({ ok: true, payload: payload() }));
  const controller = createProfileController({ transport, now: () => clock });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  clock += 60_000;
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  assert.equal(calls.length, 2);
});

await test("refresh always refetches — used by reconnect and after a save", async () => {
  const { calls, transport } = immediateTransport(() => ({ ok: true, payload: payload() }));
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  controller.refresh();
  await tick();
  assert.equal(calls.length, 2);
});

await test("the controller never polls", async () => {
  const { calls, transport } = immediateTransport(() => ({ ok: true, payload: payload() }));
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(calls.length, 1, "no background refetch may occur");
});

console.log("\nprofileController — cross-target discipline");

await test("changing target aborts the in-flight request", async () => {
  const { calls, transport } = deferredTransport();
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  controller.open({ verseId: 41, subaccountId: 7002 });
  await tick();
  assert.equal(calls[0].aborted, true, "the first request must be aborted");
});

await test("changing target clears the previous projection before anything renders", async () => {
  const { calls, transport } = deferredTransport();
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  calls[0].resolve({ ok: true, payload: payload({ subaccountId: 7001, displayName: "Rhea" }) });
  await tick();
  assert.equal(controller.getSnapshot().view.identity.displayName, "Rhea");

  controller.open({ verseId: 41, subaccountId: 7002 });
  // Synchronously after retarget the previous member is already gone.
  assert.equal(controller.getSnapshot().view, null, "no previous content may survive a retarget");
});

await test("a late response for a previous member is discarded", async () => {
  const { calls, transport } = deferredTransport();
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  controller.open({ verseId: 41, subaccountId: 7002 });
  await tick();

  // The SECOND member answers first...
  calls[1].resolve({ ok: true, payload: payload({ subaccountId: 7002, displayName: "Idris" }) });
  await tick();
  assert.equal(controller.getSnapshot().view.identity.displayName, "Idris");

  // ...then the first member's response finally arrives. It must be dropped.
  calls[0].resolve({ ok: true, payload: payload({ subaccountId: 7001, displayName: "Rhea" }) });
  await tick();
  assert.equal(
    controller.getSnapshot().view.identity.displayName,
    "Idris",
    "a previous member's content may never appear under a new name",
  );
});

await test("a response about a DIFFERENT member than requested is refused", async () => {
  const { calls, transport } = deferredTransport();
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  calls[0].resolve({ ok: true, payload: payload({ subaccountId: 9999, displayName: "Someone else" }) });
  await tick();
  const snapshot = controller.getSnapshot();
  assert.equal(snapshot.view, null);
  assert.equal(snapshot.state, PROFILE_STATE.PERMANENT_UNAVAILABLE);
});

await test("close aborts in flight work and clears everything", async () => {
  const { calls, transport } = deferredTransport();
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  controller.close();
  assert.equal(calls[0].aborted, true);
  const snapshot = controller.getSnapshot();
  assert.equal(snapshot.state, PROFILE_STATE.CLOSED);
  assert.equal(snapshot.view, null);
  assert.equal(snapshot.target, null);
});

console.log("\nprofileController — failure behaviour");

await test("a permanent denial CLEARS protected content rather than hiding it", async () => {
  let step = 0;
  const { transport } = immediateTransport(() => {
    step += 1;
    return step === 1
      ? { ok: true, payload: payload() }
      : { ok: false, failure: PROFILE_FAILURE.DENIED, status: 403 };
  });
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  assert.ok(controller.getSnapshot().view);

  controller.refresh();
  await tick();
  const snapshot = controller.getSnapshot();
  assert.equal(snapshot.state, PROFILE_STATE.PERMANENT_UNAVAILABLE);
  assert.equal(snapshot.view, null, "denied content must be cleared from state, not merely hidden");
  assert.equal(snapshot.notice.tone, "assertive");
  assert.ok(snapshot.notice.word.length > 0, "every state carries a word");
});

await test("a transient failure keeps known content and marks it stale", async () => {
  let step = 0;
  const { transport } = immediateTransport(() => {
    step += 1;
    return step === 1
      ? { ok: true, payload: payload() }
      : { ok: false, failure: PROFILE_FAILURE.OFFLINE, status: null };
  });
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  controller.refresh();
  await tick();
  const snapshot = controller.getSnapshot();
  assert.equal(snapshot.state, PROFILE_STATE.READY_VIEW);
  assert.ok(snapshot.view, "known same-target content may stay visible");
  assert.equal(snapshot.stale, true, "…but it must be explicitly marked stale");
  assert.equal(snapshot.notice.word, "CONNECTION");
  assert.match(snapshot.notice.text, /Can’t reach Rora/);
});

await test("a transient failure with NO known content is honest, not blank", async () => {
  const { transport } = immediateTransport(() => ({ ok: false, failure: PROFILE_FAILURE.UNAVAILABLE, status: 503 }));
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  const snapshot = controller.getSnapshot();
  assert.equal(snapshot.state, PROFILE_STATE.PERMANENT_UNAVAILABLE);
  assert.ok(snapshot.notice.text.length > 0);
});

await test("a malformed payload never renders", async () => {
  const { transport } = immediateTransport(() => ({ ok: true, payload: { kind: "not.a.profile" } }));
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  assert.equal(controller.getSnapshot().view, null);
});

await test("a removed target lands in permanent_unavailable", async () => {
  const { transport } = immediateTransport(() => {
    const body = payload();
    body.membership.membershipState = "removed";
    return { ok: true, payload: body };
  });
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  assert.equal(controller.getSnapshot().state, PROFILE_STATE.PERMANENT_UNAVAILABLE);
});

await test("an aborted response leaves the machine untouched", async () => {
  const { transport } = immediateTransport(() => ({ ok: false, failure: PROFILE_FAILURE.ABORTED, status: null }));
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  assert.equal(controller.getSnapshot().state, PROFILE_STATE.LOADING);
});

console.log("\nprofileController — useSyncExternalStore compatibility");

// `useSyncExternalStore` compares snapshots by REFERENCE. A getSnapshot that
// builds a fresh object every call never converges: React re-reads, sees a new
// object, re-renders, forever — "Maximum update depth exceeded", and the whole
// Verse surface fails to mount, not just this overlay.
//
// This is exactly the bug a props-driven browser harness cannot catch, because
// the harness never calls getSnapshot at all.
await test("getSnapshot returns a STABLE reference between state changes", async () => {
  const { transport } = immediateTransport(() => ({ ok: true, payload: payload() }));
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();

  const first = controller.getSnapshot();
  for (let i = 0; i < 50; i += 1) {
    assert.equal(controller.getSnapshot(), first,
      "repeated reads with no state change must return the identical object");
  }
});

await test("getSnapshot returns a NEW reference after each real state change", async () => {
  // This fixture must be SELF and editable — the file's default payload is a
  // read-only member, for whom `enterEdit` correctly changes nothing.
  const editable = () => {
    const body = payload();
    body.viewer = { relationship: "self", editableFields: [EDITABLE_FIELD_BIO], availableActions: [] };
    body.content = { bio: "Original." };
    return body;
  };
  const { transport } = immediateTransport(() => ({ ok: true, payload: editable() }));
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();

  const beforeEdit = controller.getSnapshot();
  assert.equal(beforeEdit.view.viewer.canEdit, true, "fixture must be editable");
  controller.enterEdit();
  const afterEdit = controller.getSnapshot();
  assert.notEqual(afterEdit, beforeEdit, "entering edit must produce a new snapshot");

  controller.setField(EDITABLE_FIELD_BIO, "changed");
  const afterField = controller.getSnapshot();
  assert.notEqual(afterField, afterEdit, "a field change must produce a new snapshot");
  assert.equal(controller.getSnapshot(), afterField, "…and then stabilise again");
});

await test("every public mutator settles on a stable snapshot", async () => {
  const { transport } = immediateTransport(() => ({ ok: true, payload: payload() }));
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();

  const mutators = [
    () => controller.enterEdit(),
    () => controller.setField(EDITABLE_FIELD_BIO, "a"),
    () => controller.resetField(EDITABLE_FIELD_BIO),
    () => controller.setField(EDITABLE_FIELD_BIO, "b"),
    () => controller.resetAll(),
    () => controller.beginResourceSelection(),
    () => controller.endResourceSelection(),
    () => controller.keepEditing(),
    () => controller.markAuthorityLost(),
    () => controller.leaveEdit(),
  ];
  for (const mutate of mutators) {
    mutate();
    const settled = controller.getSnapshot();
    assert.equal(controller.getSnapshot(), settled, "a mutator must leave the snapshot stable");
    assert.equal(controller.getSnapshot(), settled);
  }
});

await test("a subscriber receives the same object getSnapshot reports", async () => {
  const { transport } = immediateTransport(() => ({ ok: true, payload: payload() }));
  const controller = createProfileController({ transport });
  const seen = [];
  controller.subscribe((snapshot) => seen.push(snapshot));
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  controller.enterEdit();
  assert.equal(seen[seen.length - 1], controller.getSnapshot(),
    "the emitted snapshot and the read snapshot must be one object");
});

console.log("\nprofileController — no storage");

await test("the controller writes nothing to local or session storage", async () => {
  const writes = [];
  const fakeStorage = { setItem: (k) => writes.push(k), getItem: () => null, removeItem: () => {} };
  globalThis.localStorage = fakeStorage;
  globalThis.sessionStorage = fakeStorage;
  const { transport } = immediateTransport(() => ({ ok: true, payload: payload() }));
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  controller.refresh();
  await tick();
  controller.close();
  assert.deepEqual(writes, []);
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  console.error(`\nFailures:\n  - ${failures.join("\n  - ")}`);
  process.exit(1);
}
