#!/usr/bin/env node

import assert from "node:assert/strict";
import fs from "node:fs";
import {
  HUB_DOCK_INACTIVE,
  HUB_ENTRY_MODE,
  HUB_FALLBACK_REASON,
  HUB_VIEW,
  createHubDraftMemoryAdapter,
  createHubResumeStorageAdapter,
  decideHubHistoryTransition,
  hubResumeStorageKey,
  parseHubUrlCandidate,
  resolveHubSemanticState,
  serializeHubUrlTarget,
  transitionHubTarget,
  validateHubSemanticState,
} from "../semanticState.js";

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

const authorizeExact = async ({ verseId, roomId, channelId }) => ({
  authorized: true,
  verseId,
  roomId,
  channelId,
});

console.log("Channel Hub semantic-state contract");

await test("first entry resolves to a valid floor without calling authority", async () => {
  let calls = 0;
  const state = await resolveHubSemanticState({
    verseId: 41,
    urlCandidate: "",
    authorizeTarget: async () => { calls += 1; return { authorized: false }; },
  });
  assert.equal(state.view, HUB_VIEW.FLOOR);
  assert.equal(state.entry.mode, HUB_ENTRY_MODE.FIRST);
  assert.deepEqual(state.primary, {
    roomId: null,
    channelId: null,
    replyToMessageId: null,
    scrollAnchorId: null,
    pendingJump: null,
  });
  assert.deepEqual(state.dock, HUB_DOCK_INACTIVE);
  assert.equal(validateHubSemanticState(state).ok, true);
  assert.equal(calls, 0);
});

await test("versioned schema rejects unknown fields, modes, and stale versions", async () => {
  const state = await resolveHubSemanticState({
    verseId: 41,
    urlCandidate: "",
    authorizeTarget: authorizeExact,
  });
  assert.equal(validateHubSemanticState({ ...state, version: 2 }).ok, false);
  assert.equal(validateHubSemanticState({ ...state, draftBody: "must not enter semantic state" }).ok, false);
  assert.equal(validateHubSemanticState({
    ...state,
    entry: { mode: "restored_from_cache", fallbackReason: null },
  }).ok, false);
});

await test("authorized deep link has precedence over resume", async () => {
  const calls = [];
  const state = await resolveHubSemanticState({
    verseId: 41,
    urlCandidate: "?room=7&channel=9",
    resumePointer: { roomId: 1, channelId: 2 },
    authorizeTarget: async (candidate) => { calls.push(candidate); return { authorized: true, ...candidate }; },
  });
  assert.equal(state.view, HUB_VIEW.CHANNEL);
  assert.equal(state.entry.mode, HUB_ENTRY_MODE.DEEP_LINK);
  assert.deepEqual(state.primary, {
    roomId: 7,
    channelId: 9,
    replyToMessageId: null,
    scrollAnchorId: null,
    pendingJump: null,
  });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], { verseId: 41, roomId: 7, channelId: 9 });
});

await test("denied deep link falls back to a separately authorized resume", async () => {
  const state = await resolveHubSemanticState({
    verseId: 41,
    urlCandidate: "?room=99&channel=100",
    resumePointer: { roomId: 7, channelId: 9 },
    authorizeTarget: async (candidate) => candidate.roomId === 7
      ? { authorized: true, ...candidate }
      : { authorized: false, reason: HUB_FALLBACK_REASON.PRIVATE_DENIED, privateName: "NEVER LEAK" },
  });
  assert.equal(state.entry.mode, HUB_ENTRY_MODE.RESUME);
  assert.equal(state.entry.fallbackReason, HUB_FALLBACK_REASON.PRIVATE_DENIED);
  assert.equal(state.primary.roomId, 7);
  assert.equal(state.primary.channelId, 9);
  assert.equal(JSON.stringify(state).includes("NEVER LEAK"), false);
});

await test("invalid IDs fall back deterministically without authority lookup", async () => {
  let calls = 0;
  const state = await resolveHubSemanticState({
    verseId: 41,
    urlCandidate: "?room=private-room&channel=-2",
    authorizeTarget: async () => { calls += 1; return { authorized: true }; },
  });
  assert.equal(state.view, HUB_VIEW.FLOOR);
  assert.equal(state.entry.fallbackReason, HUB_FALLBACK_REASON.INVALID_ID);
  assert.equal(calls, 0);
});

await test("untrusted candidate reason strings cannot enter fallback state", async () => {
  const state = await resolveHubSemanticState({
    verseId: 41,
    urlCandidate: {
      present: true,
      valid: false,
      roomId: null,
      channelId: null,
      reason: "private channel named Never Leak",
    },
    authorizeTarget: authorizeExact,
  });
  assert.equal(state.entry.fallbackReason, HUB_FALLBACK_REASON.INVALID_ID);
  assert.equal(JSON.stringify(state).includes("Never Leak"), false);
});

await test("missing/archived/cross-Verse/private denial reasons remain bounded and content-free", async () => {
  for (const reason of [
    HUB_FALLBACK_REASON.MISSING_TARGET,
    HUB_FALLBACK_REASON.ARCHIVED_TARGET,
    HUB_FALLBACK_REASON.CROSS_VERSE_TARGET,
    HUB_FALLBACK_REASON.PRIVATE_DENIED,
  ]) {
    const state = await resolveHubSemanticState({
      verseId: 41,
      urlCandidate: "?room=7&channel=9",
      authorizeTarget: async () => ({
        authorized: false,
        reason,
        channelName: "Secret room",
        latest: "Secret message",
      }),
    });
    assert.equal(state.view, HUB_VIEW.FLOOR);
    assert.equal(state.entry.fallbackReason, reason);
    assert.equal(JSON.stringify(state).includes("Secret"), false);
  }
});

await test("an authorized response must match the exact Verse/room/channel target", async () => {
  const state = await resolveHubSemanticState({
    verseId: 41,
    urlCandidate: "?room=7&channel=9",
    authorizeTarget: async () => ({
      authorized: true,
      verseId: 42,
      roomId: 7,
      channelId: 9,
      reason: HUB_FALLBACK_REASON.CROSS_VERSE_TARGET,
    }),
  });
  assert.equal(state.view, HUB_VIEW.FLOOR);
  assert.equal(state.entry.fallbackReason, HUB_FALLBACK_REASON.CROSS_VERSE_TARGET);
});

await test("URL codec uses only stable positive IDs and rejects malformed targets", () => {
  assert.deepEqual(parseHubUrlCandidate("?room=7&channel=9&name=private"), {
    present: true,
    valid: true,
    roomId: 7,
    channelId: 9,
    reason: null,
  });
  assert.equal(serializeHubUrlTarget({ roomId: 7, channelId: 9 }), "?room=7&channel=9");
  assert.equal(serializeHubUrlTarget({ view: HUB_VIEW.FLOOR }), "");
  assert.equal(parseHubUrlCandidate("?room=0&channel=9").valid, false);
  assert.equal(parseHubUrlCandidate("?room=7").valid, false);
  assert.throws(() => serializeHubUrlTarget({ roomId: 7, channelId: "secret-name" }), /positive room/);
});

await test("transient reply/scroll/jump survive only for the exact authorized channel", async () => {
  const messageId = "33333333-3333-4333-8333-333333333333";
  const state = await resolveHubSemanticState({
    verseId: 41,
    urlCandidate: "?room=7&channel=9",
    transientPrimary: {
      roomId: 7,
      channelId: 9,
      replyToMessageId: messageId,
      scrollAnchorId: "44",
      pendingJump: { type: "message", messageId },
    },
    authorizeTarget: authorizeExact,
  });
  assert.equal(state.primary.replyToMessageId, messageId);
  assert.equal(state.primary.scrollAnchorId, "44");
  assert.deepEqual(state.primary.pendingJump, { type: "message", messageId });

  const changed = transitionHubTarget(state, { roomId: 7, channelId: 10 });
  assert.deepEqual(changed.primary, {
    roomId: 7,
    channelId: 10,
    replyToMessageId: null,
    scrollAnchorId: null,
    pendingJump: null,
  });
  const denied = await resolveHubSemanticState({
    verseId: 41,
    urlCandidate: "?room=7&channel=9",
    transientPrimary: state.primary,
    authorizeTarget: async () => ({ authorized: false, reason: HUB_FALLBACK_REASON.PRIVATE_DENIED }),
  });
  assert.equal(denied.view, HUB_VIEW.FLOOR);
  assert.equal(denied.primary.replyToMessageId, null);
  assert.equal(denied.primary.scrollAnchorId, null);
  assert.equal(denied.primary.pendingJump, null);
});

await test("history intent uses push for user navigation and replace for canonicalization", () => {
  const channel = {
    view: HUB_VIEW.CHANNEL,
    primary: { roomId: 7, channelId: 9 },
  };
  assert.deepEqual(decideHubHistoryTransition({
    fromSearch: "",
    toState: channel,
    cause: "user_navigation",
  }), {
    method: "push",
    search: "?room=7&channel=9",
    trapBack: false,
    allowGlobalExit: true,
  });
  assert.equal(decideHubHistoryTransition({
    fromSearch: "?room=bad&channel=9",
    toState: channel,
    cause: "canonicalize",
  }).method, "replace");
  assert.equal(decideHubHistoryTransition({
    fromSearch: "?room=7&channel=9",
    toState: channel,
    cause: "history_traversal",
  }).method, "none");
});

await test("resume persistence is user+Verse scoped and stores IDs only", () => {
  const memory = new Map();
  const storage = {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, value),
    removeItem: (key) => memory.delete(key),
  };
  const adapter = createHubResumeStorageAdapter(storage);
  const scope = { userId: 5, verseId: 41 };
  assert.equal(hubResumeStorageKey(scope), "rora:channel-hub:v1:resume:u5:v41");
  assert.equal(adapter.save(scope, { roomId: 7, channelId: 9, draft: "never persist" }), true);
  assert.deepEqual(adapter.load(scope), { roomId: 7, channelId: 9 });
  assert.equal([...memory.values()][0].includes("draft"), false);
  assert.equal(adapter.load({ userId: 6, verseId: 41 }), null);
  assert.equal(adapter.load({ userId: 5, verseId: 42 }), null);
});

await test("drafts are memory-only and exact user/Verse/channel scoped", () => {
  const drafts = createHubDraftMemoryAdapter();
  const scope = { userId: 5, verseId: 41, channelId: 9 };
  drafts.save(scope, "private draft");
  assert.equal(drafts.load(scope), "private draft");
  assert.equal(drafts.load({ ...scope, userId: 6 }), "");
  assert.equal(drafts.load({ ...scope, verseId: 42 }), "");
  assert.equal(drafts.load({ ...scope, channelId: 10 }), "");
  assert.equal(serializeHubUrlTarget({ roomId: 7, channelId: 9 }).includes("draft"), false);
});

await test("dock and global-exit invariants remain inactive and untrapped", async () => {
  const state = await resolveHubSemanticState({
    verseId: 41,
    urlCandidate: "?room=7&channel=9",
    authorizeTarget: authorizeExact,
  });
  assert.deepEqual(state.dock, { status: "inactive", target: null });
  const decision = decideHubHistoryTransition({
    fromSearch: "?room=7&channel=9",
    toState: state,
    cause: "global_exit",
  });
  assert.equal(decision.trapBack, false);
  assert.equal(decision.allowGlobalExit, true);
  assert.equal(decision.method, "none");
});

await test("legacy navigator is not wired to the new dormant contracts in R1A", () => {
  const navigator = fs.readFileSync(
    new URL("../../../../../verseNav.jsx", import.meta.url),
    "utf8"
  );
  assert.equal(navigator.includes("channel-hub/contracts"), false);
  assert.equal(navigator.includes("channel_hub_switchboard_v2"), false);
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  console.error(`Failures: ${failures.join(", ")}`);
  process.exit(1);
}
