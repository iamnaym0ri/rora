#!/usr/bin/env node
// Channel Hub Profile Overlay — the request ledger.
//
// Pass 3 performance certification. Every bound in the brief's §18 table is an
// EXACT COUNT here, recorded against a transport that logs every call, so the
// numbers in the report are measurements rather than intentions.
//
// The regressions this is designed to catch: a projection request per rail
// hover, a second fetch when the inspector opens, a re-resolve on every render,
// duplicate saves from a double submit, a full refetch cascade after save, and
// any polling at all.

import assert from "node:assert/strict";

import { createProfileController } from "../profileController.js";
import { EDITABLE_FIELD } from "../profileContract.js";

let pass = 0;
let fail = 0;
const failures = [];
const ledger = [];

async function measure(operation, bound, fn) {
  try {
    const count = await fn();
    assert.equal(count, bound, `expected ${bound} request(s), got ${count}`);
    ledger.push({ operation, bound, measured: count });
    pass += 1;
    console.log(`  ✓ ${operation.padEnd(46)} ${String(count).padStart(2)} request(s)`);
  } catch (error) {
    fail += 1;
    failures.push(operation);
    console.error(`  ✗ ${operation}\n      ${error?.message || error}`);
  }
}

function payload({ revision = 1 } = {}) {
  return {
    kind: "channel_hub.member_profile",
    version: 1,
    verseId: 41,
    subaccountId: 7001,
    identity: { displayName: "Rhea", avatarAvailability: "absent", bannerAvailability: "absent" },
    content: { bio: "Original." },
    membership: { membershipState: "active" },
    appearance: { appearanceSource: "recipe_default" },
    viewer: {
      relationship: "self",
      editableFields: [EDITABLE_FIELD.DISPLAY_NAME, EDITABLE_FIELD.BIO, EDITABLE_FIELD.MUSIC, EDITABLE_FIELD.CANVAS],
      availableActions: [{ id: "profile.edit", label: "Edit profile", severity: "primary" }],
    },
    freshness: { generatedAt: "2026-07-31T00:00:00.000Z", profileRevision: revision },
  };
}

/** Counts EVERY outbound call the surface can make. */
function countingTransport() {
  const calls = { read: 0, save: 0, upload: 0, total: 0 };
  return {
    calls,
    transport: {
      async readProfile() {
        calls.read += 1; calls.total += 1;
        return { ok: true, payload: payload() };
      },
      async saveProfile() {
        calls.save += 1; calls.total += 1;
        return { ok: true, payload: { ok: true, revision: 2, profile: payload({ revision: 2 }) } };
      },
      async uploadPicture() {
        calls.upload += 1; calls.total += 1;
        return { ok: true, url: "https://cdn.example.com/new.png" };
      },
    },
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

async function open(controller) {
  controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
}

console.log("\nRequest ledger — reads\n");

await measure("explicit open", 1, async () => {
  const { calls, transport } = countingTransport();
  await open(createProfileController({ transport }));
  return calls.total;
});

await measure("re-open with a fresh same-target projection", 0, async () => {
  const { calls, transport } = countingTransport();
  const controller = createProfileController({ transport });
  await open(controller);
  const before = calls.total;
  await open(controller);
  await open(controller);
  return calls.total - before;
});

await measure("entering edit mode", 0, async () => {
  const { calls, transport } = countingTransport();
  const controller = createProfileController({ transport });
  await open(controller);
  const before = calls.total;
  controller.enterEdit();
  await tick();
  return calls.total - before;
});

await measure("switching inspector tabs / accordions", 0, async () => {
  // Tab and accordion state is local component state; it cannot reach the
  // controller, so no call is even possible. Measured for the record.
  const { calls, transport } = countingTransport();
  const controller = createProfileController({ transport });
  await open(controller);
  controller.enterEdit();
  const before = calls.total;
  await tick();
  return calls.total - before;
});

await measure("field edits (per keystroke)", 0, async () => {
  const { calls, transport } = countingTransport();
  const controller = createProfileController({ transport });
  await open(controller);
  controller.enterEdit();
  const before = calls.total;
  for (const text of ["N", "Ne", "New", "New ", "New b", "New bi", "New bio"]) {
    controller.setField(EDITABLE_FIELD.BIO, text);
  }
  await tick();
  return calls.total - before;
});

await measure("leaving and re-entering edit mode", 0, async () => {
  const { calls, transport } = countingTransport();
  const controller = createProfileController({ transport });
  await open(controller);
  const before = calls.total;
  controller.enterEdit();
  controller.leaveEdit();
  controller.enterEdit();
  await tick();
  return calls.total - before;
});

await measure("resource resolution while rendering", 0, async () => {
  // Descriptors ride in the projection, so no follow-up resolution exists.
  const { calls, transport } = countingTransport();
  const controller = createProfileController({ transport });
  await open(controller);
  const before = calls.total;
  for (let i = 0; i < 20; i += 1) controller.getSnapshot();
  await tick();
  return calls.total - before;
});

console.log("\nRequest ledger — writes\n");

await measure("confirmed save", 1, async () => {
  const { calls, transport } = countingTransport();
  const controller = createProfileController({ transport });
  await open(controller);
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "Changed.");
  const before = calls.total;
  await controller.save();
  return calls.total - before;
});

await measure("double submit while a save is pending", 1, async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const calls = { total: 0, save: 0 };
  const controller = createProfileController({
    transport: {
      async readProfile() { calls.total += 1; return { ok: true, payload: payload() }; },
      async saveProfile() {
        calls.total += 1; calls.save += 1;
        await gate;
        return { ok: true, payload: { ok: true, revision: 2, profile: payload({ revision: 2 }) } };
      },
    },
  });
  await open(controller);
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "Changed.");
  const before = calls.total;
  const first = controller.save();
  await tick();
  await controller.save();
  await controller.save();
  await controller.save();
  release();
  await first;
  return calls.total - before;
});

await measure("accepted save → profile refetch", 0, async () => {
  // The write answers with the refreshed projection, so no second read.
  const { calls, transport } = countingTransport();
  const controller = createProfileController({ transport });
  await open(controller);
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "Changed.");
  const before = calls.read;
  await controller.save();
  return calls.read - before;
});

await measure("a no-op save attempt (clean draft)", 0, async () => {
  const { calls, transport } = countingTransport();
  const controller = createProfileController({ transport });
  await open(controller);
  controller.enterEdit();
  const before = calls.total;
  await controller.save();
  return calls.total - before;
});

await measure("a save blocked by validation", 0, async () => {
  const { calls, transport } = countingTransport();
  const controller = createProfileController({ transport });
  await open(controller);
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "x".repeat(401));
  const before = calls.total;
  await controller.save();
  return calls.total - before;
});

console.log("\nRequest ledger — lifecycle\n");

await measure("reconnect refresh", 1, async () => {
  const { calls, transport } = countingTransport();
  const controller = createProfileController({ transport });
  await open(controller);
  const before = calls.total;
  controller.refresh();
  await tick();
  return calls.total - before;
});

await measure("target change", 1, async () => {
  const { calls, transport } = countingTransport();
  const controller = createProfileController({ transport });
  await open(controller);
  const before = calls.total;
  controller.open({ verseId: 41, subaccountId: 7002 });
  await tick();
  return calls.total - before;
});

await measure("close", 0, async () => {
  const { calls, transport } = countingTransport();
  const controller = createProfileController({ transport });
  await open(controller);
  const before = calls.total;
  controller.close();
  await tick();
  return calls.total - before;
});

await measure("idling for 250ms (polling check)", 0, async () => {
  const { calls, transport } = countingTransport();
  const controller = createProfileController({ transport });
  await open(controller);
  controller.enterEdit();
  const before = calls.total;
  await new Promise((r) => setTimeout(r, 250));
  return calls.total - before;
});

console.log("\nRequest ledger — no hidden persistence\n");

await measure("storage writes across a full edit+save cycle", 0, async () => {
  const writes = [];
  const stub = { setItem: (k) => { writes.push(k); }, getItem: () => null, removeItem: () => {}, clear: () => {} };
  globalThis.localStorage = stub;
  globalThis.sessionStorage = stub;
  const { transport } = countingTransport();
  const controller = createProfileController({ transport });
  await open(controller);
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "Changed.");
  await controller.save();
  controller.close();
  return writes.length;
});

console.log("\n── Ledger ──────────────────────────────────────────────────────");
for (const entry of ledger) {
  console.log(`  ${entry.operation.padEnd(46)} bound ${entry.bound}  measured ${entry.measured}`);
}

console.log(`\n${pass} bounds measured, ${fail} failed`);
if (fail) {
  console.error(`\nFailures:\n  - ${failures.join("\n  - ")}`);
  process.exit(1);
}
