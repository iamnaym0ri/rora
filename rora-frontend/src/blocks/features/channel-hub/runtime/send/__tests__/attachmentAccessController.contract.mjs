#!/usr/bin/env node

// Phase 4A-R4B §9.4 — canonical attachment access controller.
// Proves deliberate open-and-forget plus inline preview isolation: signed URLs
// are handed off or consumed into revocable local blob URLs and NEVER retained
// in observable state.

import assert from "node:assert/strict";
import { createAttachmentAccessController } from "../attachmentAccessController.js";

let passed = 0;
const failures = [];
async function test(name, fn) {
  try { await fn(); passed += 1; } catch (error) { failures.push(`${name}: ${error?.stack || error}`); }
}

const ATT = "22222222-2222-4222-8222-222222222222";
const MSG = "11111111-1111-4111-8111-111111111111";
const SIGNED = "https://signed.example/object?token=zzz";

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

await test("construction requires a transport and an opener", () => {
  assert.throws(() => createAttachmentAccessController({ openUrl: () => {} }), TypeError);
  assert.throws(() => createAttachmentAccessController({ transport: { requestAccess() {} } }), TypeError);
});

await test("open drives loading → idle and hands the URL to the opener without retaining it", async () => {
  const opened = [];
  const gate = deferred();
  let passedVerse = null;
  const controller = createAttachmentAccessController({
    verseId: 5,
    transport: { async requestAccess(args) { passedVerse = args.verseId; await gate.promise; return { url: SIGNED, expiresAt: new Date().toISOString() }; } },
    openUrl: (url) => opened.push(url),
  });
  const p = controller.open(MSG, ATT);
  assert.equal(controller.stateFor(ATT), "loading");
  gate.resolve();
  await p;
  assert.equal(passedVerse, 5, "verse scope is bound into the request");
  assert.equal(controller.stateFor(ATT), "idle", "settles back to idle after handoff");
  assert.deepEqual(opened, [SIGNED], "URL handed to the browser exactly once");
  // The signed URL must not live anywhere in the controller's observable state.
  assert.equal(JSON.stringify(controller.getState()).includes("signed.example"), false);
});

await test("a second open while loading is ignored (one in-flight per attachment)", async () => {
  let calls = 0;
  const gate = deferred();
  const controller = createAttachmentAccessController({
    verseId: 5,
    transport: { async requestAccess() { calls += 1; await gate.promise; return { url: SIGNED }; } },
    openUrl: () => {},
  });
  const p1 = controller.open(MSG, ATT);
  controller.open(MSG, ATT); // ignored
  gate.resolve();
  await p1;
  assert.equal(calls, 1);
});

await test("a failed access sets a content-free error and never opens", async () => {
  const opened = [];
  const controller = createAttachmentAccessController({
    verseId: 5,
    transport: { async requestAccess() { const e = new Error("denied 403 secret-reason"); e.category = "unavailable"; throw e; } },
    openUrl: (url) => opened.push(url),
  });
  await controller.open(MSG, ATT);
  assert.equal(controller.stateFor(ATT), "error");
  assert.equal(opened.length, 0);
  assert.equal(JSON.stringify(controller.getState()).includes("secret-reason"), false);
  controller.clearError(ATT);
  assert.equal(controller.stateFor(ATT), "idle");
});

await test("subscribe emits initial state and updates; dispose halts", async () => {
  const seen = [];
  const gate = deferred();
  const controller = createAttachmentAccessController({
    verseId: 5,
    transport: { async requestAccess() { await gate.promise; return { url: SIGNED }; } },
    openUrl: () => {},
  });
  const unsub = controller.subscribe((s) => seen.push(s));
  assert.deepEqual(seen[0], {}, "initial snapshot");
  const p = controller.open(MSG, ATT);
  assert.equal(seen.at(-1)[ATT], "loading");
  gate.resolve();
  await p;
  unsub();
  controller.dispose();
  assert.equal(controller.isDisposed, true);
});

await test("image preview retains only a revocable local blob URL", async () => {
  const revoked = [];
  const loaded = [];
  const controller = createAttachmentAccessController({
    verseId: 5,
    transport: { async requestAccess() { return { url: SIGNED }; } },
    openUrl: () => {},
    async loadImageBlob(url) {
      loaded.push(url);
      return { type: "image/gif", size: 42 };
    },
    createObjectUrl: () => "blob:local-preview",
    revokeObjectUrl: (url) => revoked.push(url),
  });
  const seen = [];
  controller.subscribePreviews((state) => seen.push(state));
  await controller.loadPreview(MSG, ATT);
  assert.deepEqual(loaded, [SIGNED]);
  assert.deepEqual(controller.previewStateFor(ATT), {
    status: "ready",
    objectUrl: "blob:local-preview",
  });
  assert.equal(JSON.stringify(controller.getPreviewState()).includes("signed.example"), false);
  assert.equal(seen.some((state) => state[ATT]?.status === "loading"), true);
  controller.releasePreview(ATT);
  assert.deepEqual(revoked, ["blob:local-preview"]);
  assert.deepEqual(controller.getPreviewState(), {});
  controller.dispose();
  assert.deepEqual(revoked, ["blob:local-preview"], "dispose never double-revokes a released preview");
});

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}
