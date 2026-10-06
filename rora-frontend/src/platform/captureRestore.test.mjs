import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createCaptureRestore,
  createPendingCapture,
  PENDING_CAPTURE_KEY,
  PENDING_CAPTURE_TTL_MS,
  restoredCaptureDecision,
} from "./captureRestore.js";
import { createSessionBoundary } from "./sessionBoundary.js";
import { parseInternalDestination } from "./urlPolicy.js";

/**
 * Take photo when Android ends Rora while the camera is in front (8B, Galaxy
 * A16, Android 16, C5, 6 Oct 2026): the process died at both camera opens
 * (am_proc_died, oom adj 700), Android started it again with the photo, the
 * page booted at /profile/<self>, and the only appRestoredResult listener
 * (NativePlatformBridge's, on its first mount) deleted the photo.
 *
 * Results use Capacitor's own shapes: PluginResult.getWrappedResult()
 * ({ pluginId, methodName, success, data | error }) around CameraPlugin
 * returnFileURI ({ format, exif, path, webPath, saved }), both 8.x.
 *
 * Run: node --test src/platform/captureRestore.test.mjs
 */

const T0 = Date.UTC(2026, 9, 6, 17, 26, 28);
const SCOPE = "message:main:7";
const PATH = "/main/messages?threadId=7";
const STATE = { messageThreadReturn: { token: "t1", mode: "main", threadId: 7, instanceKey: "", phoneThreadOpen: true, scrollFromBottom: 0, scrollAnchor: { messageId: "161", offset: -15 } } };
const PICTURES = "/storage/emulated/0/Android/data/com.rorasocial.app/files/Pictures";
const photoData = {
  format: "jpeg",
  exif: {},
  path: `file://${PICTURES}/JPEG_20261006_122628_4155276917253641063.jpg`,
  webPath: `https://localhost/_capacitor_file_${PICTURES}/JPEG_20261006_122628_4155276917253641063.jpg`,
  saved: false,
};
const restored = { pluginId: "Camera", methodName: "getPhoto", success: true, data: photoData };
const cancelled = { pluginId: "Camera", methodName: "getPhoto", success: false, error: { message: "User cancelled photos app" } };

function memoryStorage(initial = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => { items.set(key, String(value)); },
    removeItem: (key) => { items.delete(key); },
  };
}

const settled = () => new Promise((resolve) => setImmediate(resolve));

/** One launch after Android ended the app: a record left by the capture, the session about to start. */
function launch({ record = { account: 41, scope: SCOPE, path: PATH, state: STATE }, recordAt = T0, at = T0 + 13_000, signedIn = "41" } = {}) {
  let time = recordAt;
  const storage = memoryStorage();
  const pending = createPendingCapture({ storage, now: () => time });
  if (record) assert.equal(pending.write(record), true);
  time = at;
  const boundary = createSessionBoundary();
  const calls = { open: [], read: [], cleanup: 0, delivered: [] };
  const queue = [];
  const restore = createCaptureRestore({
    pending,
    boundary,
    now: () => time,
    defer: (run) => queue.push(run),
    cleanup: async () => { calls.cleanup += 1; },
    readPhoto: async (photo, generation) => {
      calls.read.push({ photo, generation, cleanupBefore: calls.cleanup, restoring: restore.restoring() });
      return { state: "selected", files: [{ name: "photo-1.jpg", type: "image/jpeg" }], permission: "granted" };
    },
  });
  const open = async (path, state) => { calls.open.push({ path, state }); return true; };
  const startSession = () => { if (signedIn) boundary.reset(signedIn, { reason: "session_start" }); };
  const flush = () => { for (const run of queue.splice(0)) run(); };
  return { storage, pending, boundary, restore, calls, open, startSession, flush, advance: (ms) => { time += ms; } };
}

test("the record is kept before the camera opens and read back while fresh, naming a place and nothing else", () => {
  let time = T0;
  const storage = memoryStorage();
  const pending = createPendingCapture({ storage, now: () => time });
  assert.equal(pending.write({ account: 41, scope: SCOPE, path: PATH, state: STATE }), true);
  const raw = storage.getItem(PENDING_CAPTURE_KEY);
  assert.deepEqual(JSON.parse(raw), { v: 1, account: "41", scope: SCOPE, path: PATH, state: STATE, at: T0 });
  // No file bytes, file paths or message text: the photo never enters storage.
  assert.doesNotMatch(raw, /JPEG_|_capacitor_file_|file:|base64/);
  time = T0 + 13_000;
  assert.deepEqual(pending.read(), { v: 1, account: "41", scope: SCOPE, path: PATH, state: STATE, at: T0 });
  assert.equal(PENDING_CAPTURE_KEY, "rora.capture.pending.v1", "localStorage: sessionStorage does not outlive the WebView");
});

test("a record expires after ten minutes and is removed on reading", () => {
  let time = T0;
  const storage = memoryStorage();
  const pending = createPendingCapture({ storage, now: () => time });
  pending.write({ account: 41, scope: SCOPE, path: PATH, state: STATE });
  assert.equal(PENDING_CAPTURE_TTL_MS, 600_000);
  time = T0 + PENDING_CAPTURE_TTL_MS - 1;
  assert.ok(pending.read(), "still fresh a moment before ten minutes");
  time = T0 + PENDING_CAPTURE_TTL_MS;
  assert.equal(pending.read(), null);
  assert.equal(storage.getItem(PENDING_CAPTURE_KEY), null, "the expired record is gone, not just ignored");
  // A clock set back since: the record's time is in the future, so it is not trusted either.
  time = T0;
  pending.write({ account: 41, scope: SCOPE, path: PATH, state: STATE });
  time = T0 - 1;
  assert.equal(pending.read(), null);
  assert.equal(storage.getItem(PENDING_CAPTURE_KEY), null);
});

test("a record that cannot be kept leaves no older record to claim the photo", () => {
  const storage = memoryStorage();
  const pending = createPendingCapture({ storage, now: () => T0 });
  pending.write({ account: 41, scope: "message:main:3", path: "/main/messages?threadId=3" });
  assert.ok(pending.read());
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  assert.equal(pending.write({ account: 41, scope: SCOPE, path: PATH }), false);
  assert.equal(pending.read(), null, "conversation 3's record would have taken conversation 7's photo");
  const fresh = createPendingCapture({ storage: memoryStorage(), now: () => T0 });
  for (const place of [{ scope: SCOPE, path: PATH }, { account: 41, path: PATH }, { account: 41, scope: SCOPE }, { account: 41, scope: SCOPE, path: PATH, state: { big: "x".repeat(5000) } }]) {
    assert.equal(fresh.write(place), false, JSON.stringify(Object.keys(place)));
  }
  const unreadable = memoryStorage({ [PENDING_CAPTURE_KEY]: "{not json" });
  assert.equal(createPendingCapture({ storage: unreadable, now: () => T0 }).read(), null);
  assert.equal(unreadable.getItem(PENDING_CAPTURE_KEY), null);
  assert.equal(createPendingCapture({ storage: null }).write({ account: 41, scope: SCOPE, path: PATH }), false, "no storage: no way back, as before");
});

test("the decision: the camera's getPhoto only; a photo only for a fresh record of the signed-in account", () => {
  const record = { v: 1, account: "41", scope: SCOPE, path: PATH, state: STATE, at: T0 };
  assert.equal(restoredCaptureDecision({ result: restored, record, account: "41" }), "restore");
  assert.equal(restoredCaptureDecision({ result: restored, record, account: 41 }), "restore", "the session's id as a number");
  assert.equal(restoredCaptureDecision({ result: restored, record: { ...record, account: "42" }, account: "41" }), "discard");
  assert.equal(restoredCaptureDecision({ result: restored, record: null, account: "41" }), "discard", "missing or expired");
  assert.equal(restoredCaptureDecision({ result: restored, record, account: null }), "discard", "nobody signed in");
  assert.equal(restoredCaptureDecision({ result: cancelled, record, account: "41" }), "cancelled");
  assert.equal(restoredCaptureDecision({ result: { pluginId: "Camera", methodName: "getPhoto", success: false, error: { message: "Unable to process image" } }, record, account: "41" }), "cancelled");
  assert.equal(restoredCaptureDecision({ result: { pluginId: "Share", methodName: "share", success: true, data: {} }, record, account: "41" }), "other");
  assert.equal(restoredCaptureDecision({ result: { pluginId: "Camera", methodName: "pickImages", success: true, data: {} }, record, account: "41" }), "other");
  assert.equal(restoredCaptureDecision({ result: null }), "other");
});

test("a fresh record for the signed-in account reopens its conversation and gives the photo to that composer once", async () => {
  const run = launch();
  assert.equal(run.restore.receive(restored), true, "the start route can stay covered");
  assert.equal(run.restore.restoring(), true, "the camera's file stays until the photo is read");
  run.startSession();
  const outcome = await run.restore.settle({ account: 41, open: run.open });
  assert.equal(outcome, "restore");
  assert.deepEqual(run.calls.open, [{ path: PATH, state: STATE }]);
  // The record's route is one the app's link allowlist opens, with the thread kept.
  assert.equal(parseInternalDestination(PATH, "https://rora.example.test"), PATH);
  assert.equal(run.calls.read.length, 1);
  assert.equal(run.calls.read[0].photo, photoData, "the restored result's own path and webPath");
  assert.equal(run.calls.read[0].generation, run.boundary.capture(), "read for the session that has started");
  assert.equal(run.calls.read[0].cleanupBefore, 0, "nothing deleted the photo before it was read");
  assert.equal(run.calls.read[0].restoring, true);
  await settled();
  assert.equal(run.calls.cleanup, 1, "then the camera's files go");
  assert.equal(run.pending.read(), null, "the record is used once");
  assert.equal(run.restore.restoring(), false);

  const other = [];
  run.restore.take("message:main:8", (result) => other.push(result));
  const mine = [];
  const stop = run.restore.take(SCOPE, (result) => mine.push(result));
  assert.equal(mine.length, 0, "never inside the effect that registered it");
  run.flush();
  assert.equal(other.length, 0, "another conversation's composer does not take it");
  assert.equal(mine.length, 1);
  assert.equal(mine[0].state, "selected");
  assert.equal(mine[0].files[0].type, "image/jpeg");
  stop();
  run.restore.take(SCOPE, (result) => mine.push(result));
  run.flush();
  assert.equal(mine.length, 1, "taken once");
});

test("the photo waits for the session, whichever comes first, and lands after the opening conversation's effects", async () => {
  const run = launch();
  run.startSession();
  assert.equal(await run.restore.settle({ account: "41", open: run.open }), null, "nothing restored yet");
  const composer = [];
  run.restore.take(SCOPE, (result) => composer.push(result));
  run.restore.receive(restored);
  await settled();
  assert.deepEqual(run.calls.open, [{ path: PATH, state: STATE }]);
  assert.equal(composer.length, 0, "offered after the current effects, not during them");
  run.flush();
  assert.equal(composer.length, 1);
});

test("another account's record: the photo and the record are discarded, nothing opens", async () => {
  const run = launch({ record: { account: 42, scope: SCOPE, path: PATH, state: STATE } });
  run.restore.receive(restored);
  run.startSession();
  assert.equal(await run.restore.settle({ account: 41, open: run.open }), "discard");
  await settled();
  assert.deepEqual(run.calls.open, []);
  assert.deepEqual(run.calls.read, [], "the photo is not even read");
  assert.equal(run.calls.cleanup, 1, "its file is deleted");
  assert.equal(run.pending.read(), null);
  const composer = [];
  run.restore.take(SCOPE, (result) => composer.push(result));
  run.flush();
  assert.deepEqual(composer, []);
});

test("no record, an expired record, or nobody signed in: discarded, nothing opens", async () => {
  for (const [label, options, account] of [
    ["missing", { record: null }, 41],
    ["expired", { at: T0 + PENDING_CAPTURE_TTL_MS + 1 }, 41],
    ["signed out", { signedIn: null }, null],
  ]) {
    const run = launch(options);
    run.restore.receive(restored);
    run.startSession();
    assert.equal(await run.restore.settle({ account, open: run.open }), "discard", label);
    await settled();
    assert.deepEqual(run.calls.open, [], label);
    assert.deepEqual(run.calls.read, [], label);
    assert.equal(run.calls.cleanup, 1, label);
    assert.equal(run.restore.restoring(), false, label);
  }
});

test("a cancelled or failed camera only clears the record", async () => {
  const run = launch();
  assert.equal(run.restore.receive(cancelled), false, "nothing to cover the start route for");
  run.startSession();
  assert.equal(await run.restore.settle({ account: 41, open: run.open }), "cancelled");
  await settled();
  assert.deepEqual(run.calls.open, []);
  assert.deepEqual(run.calls.read, []);
  assert.equal(run.pending.read(), null);
  assert.equal(run.calls.cleanup, 1, "the camera's empty file goes too");
});

test("another plugin's restored result tidies the camera's files, as the old listener did", async () => {
  const run = launch();
  assert.equal(run.restore.receive({ pluginId: "Share", methodName: "share", success: true, data: {} }), false);
  await settled();
  assert.equal(run.calls.cleanup, 1);
  assert.equal(run.pending.read(), null, "the camera's own result can no longer come back");
  run.startSession();
  assert.equal(await run.restore.settle({ account: 41, open: run.open }), null);
  assert.deepEqual(run.calls.open, []);
});

test("leaving the account drops a photo not yet taken; a session starting keeps it", async () => {
  const run = launch();
  run.restore.receive(restored);
  run.startSession();
  assert.equal(run.pending.read()?.scope, SCOPE, "a launch's session_start is not a reason to drop it");
  await run.restore.settle({ account: 41, open: run.open });
  run.boundary.reset(null, { reason: "logout" });
  const composer = [];
  run.restore.take(SCOPE, (result) => composer.push(result));
  run.flush();
  assert.deepEqual(composer, [], "a signed-out page never receives it");

  const before = launch();
  before.restore.receive(restored);
  before.boundary.reset("41", { reason: "session_start" });
  before.boundary.reset("52", { reason: "account_change" });
  assert.equal(before.pending.read(), null);
  assert.equal(await before.restore.settle({ account: 52, open: before.open }), null, "nothing left for the next account");
  assert.deepEqual(before.calls.open, []);
});

test("a conversation that cannot be opened keeps no photo for later", async () => {
  const run = launch();
  run.restore.receive(restored);
  run.startSession();
  assert.equal(await run.restore.settle({ account: 41, open: async () => false }), "discard");
  assert.deepEqual(run.calls.read, []);
  const composer = [];
  run.restore.take(SCOPE, (result) => composer.push(result));
  run.flush();
  assert.deepEqual(composer, []);
  await settled();
  assert.equal(run.calls.cleanup, 1);
});

// The wiring lives in components; these stop a later edit quietly undoing it.
const picker = readFileSync(new URL("./devicePicker.js", import.meta.url), "utf8");
const bridge = readFileSync(new URL("./NativePlatformBridge.jsx", import.meta.url), "utf8");
const input = readFileSync(new URL("./NativeFileInput.jsx", import.meta.url), "utf8");
const composer = readFileSync(new URL("../main/messages/components/MessageComposer.jsx", import.meta.url), "utf8");
const section = readFileSync(new URL("../main/messages/MessagesSection.jsx", import.meta.url), "utf8");

test("capturePhoto keeps only this capture's record, written just before the camera, cleared on every return it sees", () => {
  assert.match(picker, /pendingCapture\.clear\(\);\s*if \(restore\) pendingCapture\.write\(\{ \.\.\.restore, account: nativeSessionBoundary\.account\(\) \}\);\s*const photo = await Camera\.getPhoto\(/);
  assert.match(picker, /finally \{ pendingCapture\.clear\(\); await cleanupNativeCaptures\(\)/);
  // The restored photo is read with the same checks as a normal return.
  assert.equal(picker.match(/return await readCapture\(photo, \{ Filesystem, /g)?.length, 2);
});

test("the bridge listens as the app loads, keeps the camera's file while a photo may come back, and waits for an answer", () => {
  const listen = bridge.indexOf("App.addListener('appRestoredResult'");
  assert.ok(listen > 0 && listen < bridge.indexOf("export default function NativePlatformBridge"), "module level, before anything renders");
  assert.equal(bridge.split("'appRestoredResult'").length, 2, "one listener for the app's life");
  assert.doesNotMatch(bridge, /appRestoredResult', \(\) => \{ void cleanupNativeCaptures/);
  assert.match(bridge, /if \(!captureRestore\.restoring\(\)\) void cleanupNativeCaptures\(\)/);
  assert.match(bridge, /const safe = parseInternalDestination\(path, trialSiteOrigin\(\)\);/);
  assert.match(bridge, /if \(!isNativeTrial\(\) \|\| auth\.loading \|\| \(!auth\.user\?\.id && auth\.accountState\?\.retryable\)\) return;\s*void restoreCapture\.current\?\.\(auth\.user\?\.id \?\? null\);/);
});

test("a DM composer names its conversation; the input takes the photo as a camera return", () => {
  assert.match(section, /const cameraReturn = activeMode === "main" && selectedThreadId \? \{ scope: draftScope, place: cameraReturnPlace \} : null;/);
  assert.match(section, /path: `\/main\/messages\?threadId=\$\{encodeURIComponent\(selectedThreadId\)\}`/);
  assert.match(section, /phoneThreadOpen: isPhone \? phoneThreadOpen : false,/);
  assert.match(section, /cameraReturn=\{cameraReturn\}/);
  assert.match(composer, /onChange=\{onPickComposerFiles\}\s*cameraReturn=\{cameraReturn\}/);
  assert.match(input, /capturePhoto\(\{ signal: controller\.signal, restore: cameraPlace\(cameraReturn\) \}\)/);
  assert.match(input, /captureRestore\.take\(returnScope, result => finishRestored\.current\(result\)\)/);
  assert.match(input, /finishRestored\.current = result => \{ generation\.current = nativeSessionBoundary\.capture\(\); finishCamera\(result\); \};/);
});
