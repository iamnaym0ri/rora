#!/usr/bin/env node

import assert from "node:assert/strict";

import {
  CHANNEL_HUB_PRESENTATION_FAMILY,
  CHANNEL_HUB_PUBLIC_PRESENTATION,
  selectChannelHubPresentation,
} from "../presentationSelection.js";
import { parseWallSummaryPayload, WallSummaryContractError } from "../wallSummaryContract.js";
import {
  createWallSummaryController,
  expireStaleWallPresence,
  WALL_NETWORK_STATE,
  WALL_REFRESH_REASON,
} from "../wallSummaryController.js";
import { mapChatRuntimeToStage, stageSourceKey } from "../stageAdapter.js";
import {
  HUB_HISTORY_STATE_KEY,
  resolveHistorySwitchboardState,
  resolveInitialSwitchboardState,
  writeSwitchboardHistory,
} from "../semanticNavigation.js";

let passed = 0;
let failed = 0;
const failures = [];

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

function wall({
  verseId = 41,
  generatedAt = "2026-07-22T16:00:00.000Z",
  cursor = null,
  nextCursor = null,
  channels = [],
} = {}) {
  return {
    version: 1,
    kind: "wall",
    verseId,
    generatedAt,
    cursor,
    nextCursor,
    rooms: channels.length ? [{ id: 501, name: "Workshop", channels }] : [],
  };
}

function channel(id, overrides = {}) {
  return {
    access: "readable",
    id,
    roomId: 501,
    slug: `channel-${id}`,
    name: `Channel ${id}`,
    kind: "talk",
    readPolicy: "members",
    postingState: "enabled",
    unreadCount: 0,
    presence: { activeCount: 0 },
    activityAt: "2026-07-22T15:59:00.000Z",
    ...overrides,
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function transportError(status, extras = {}) {
  return Object.assign(new Error("transport"), {
    status,
    code: extras.code || "TEST_ERROR",
    isNetwork: status === 0,
    retryAfterMs: extras.retryAfterMs ?? null,
    ...extras,
  });
}

await test("eligible Channel Hubs use Switchboard or honest unavailable truth", () => {
  const selected = selectChannelHubPresentation({
    blockMode: "self_verse",
    recipeKey: "channel_hub",
    presentationKey: CHANNEL_HUB_PUBLIC_PRESENTATION.SWITCHBOARD_V2,
    presentationStatus: "ready",
  });
  assert.equal(selected.family, CHANNEL_HUB_PRESENTATION_FAMILY.SWITCHBOARD);
  assert.equal(selected.diagnostic, null);
  for (const presentationKey of [null, undefined, "", "switchboard_v2", "unknown", "channel_hub_legacy"]) {
    const result = selectChannelHubPresentation({
      blockMode: "self_verse",
      recipeKey: "channel_hub",
      presentationKey,
      presentationStatus: "ready",
    });
    assert.equal(result.family, CHANNEL_HUB_PRESENTATION_FAMILY.UNAVAILABLE);
    assert.ok(result.diagnostic);
  }
  assert.deepEqual(selectChannelHubPresentation({
    blockMode: "self_verse",
    recipeKey: "channel_hub",
    presentationKey: null,
    presentationStatus: "loading",
  }), {
    family: CHANNEL_HUB_PRESENTATION_FAMILY.UNAVAILABLE,
    diagnostic: "canonical_presentation_loading",
  });
  assert.deepEqual(selectChannelHubPresentation({
    blockMode: "predefined",
    recipeKey: "channel_hub",
    presentationKey: CHANNEL_HUB_PUBLIC_PRESENTATION.SWITCHBOARD_V2,
  }), { family: CHANNEL_HUB_PRESENTATION_FAMILY.EXISTING, diagnostic: null });
  assert.deepEqual(selectChannelHubPresentation({
    blockMode: "self_verse",
    recipeKey: "reader",
    presentationKey: CHANNEL_HUB_PUBLIC_PRESENTATION.SWITCHBOARD_V2,
  }), { family: CHANNEL_HUB_PRESENTATION_FAMILY.EXISTING, diagnostic: null });
});

await test("locked wall parser accepts a bounded R2 page and clones it", () => {
  const input = wall({ channels: [channel(9001, {
    latest: {
      messageId: "11111111-1111-4111-8111-111111111111",
      createdAt: "2026-07-22T15:58:00.000Z",
      safeText: "Bounded line",
      author: { subaccountId: 7001, displayName: "Member" },
    },
  })] });
  const parsed = parseWallSummaryPayload(input, { verseId: 41 });
  assert.deepEqual(parsed, input);
  assert.notEqual(parsed, input);
  assert.notEqual(parsed.rooms[0], input.rooms[0]);
});

await test("validated avatar/media URLs are omitted before Switchboard props", () => {
  const input = wall({ channels: [channel(9001, {
    latest: {
      messageId: "11111111-1111-4111-8111-111111111111",
      createdAt: "2026-07-22T15:58:00.000Z",
      safeText: "Safe line",
      author: {
        subaccountId: 7001,
        displayName: "Member",
        avatarUrl: "https://media.invalid/private-avatar",
      },
    },
    mediaPreview: {
      kind: "image",
      resourceId: "22222222-2222-4222-8222-222222222222",
      safePreviewUrl: "https://media.invalid/private-preview",
      mediaType: "image/png",
    },
  })] });
  const parsed = parseWallSummaryPayload(input, { verseId: 41 });
  assert.equal(JSON.stringify(parsed).includes("media.invalid"), false);
  assert.deepEqual(Object.keys(parsed.rooms[0].channels[0].latest.author).sort(), ["displayName", "subaccountId"]);
  assert.deepEqual(
    Object.keys(parsed.rooms[0].channels[0].mediaPreview).sort(),
    ["kind", "mediaType", "resourceId"],
  );
});

await test("malformed, cross-Verse, duplicate, and extra-field wall payloads fail closed", () => {
  const cases = [
    { ...wall(), version: 2 },
    wall({ verseId: 42 }),
    wall({ channels: [channel(9001), channel(9001)] }),
    { ...wall(), runtime_flags: { presentation: {} } },
    wall({ channels: [{ access: "locked", id: 3, roomId: 501, name: "leak" }] }),
  ];
  for (const value of cases) {
    assert.throws(
      () => parseWallSummaryPayload(value, { verseId: 41 }),
      WallSummaryContractError,
    );
  }
});

await test("removed latest tombstones remain content-free and locked cards never become targets", async () => {
  const tombstone = channel(9001, {
    latest: {
      messageId: "11111111-1111-4111-8111-111111111111",
      createdAt: "2026-07-22T15:58:00.000Z",
    },
  });
  const parsed = parseWallSummaryPayload(wall({ channels: [
    tombstone,
    { access: "locked", id: 9002, roomId: 501 },
  ] }), { verseId: 41 });
  assert.deepEqual(Object.keys(parsed.rooms[0].channels[0].latest).sort(), ["createdAt", "messageId"]);

  const controller = createWallSummaryController({
    transport: async () => parsed,
    setTimeoutFn: () => 1,
    clearTimeoutFn: () => {},
  });
  controller.bind({ verseId: 41, actorUserId: 7 });
  await controller.start();
  assert.equal(controller.findTarget(501, 9002), null);
  assert.deepEqual(
    await controller.ensureTarget({ roomId: 501, channelId: 9002 }),
    { authorized: false, reason: "target_unavailable" },
  );
  controller.stop();
});

await test("stale Verse A completion cannot win after a bind to Verse B", async () => {
  const a = deferred();
  const b = deferred();
  const calls = [];
  const controller = createWallSummaryController({
    transport: ({ verseId, signal }) => {
      calls.push({ verseId, signal });
      return verseId === 41 ? a.promise : b.promise;
    },
    setIntervalFn: () => 1,
    clearIntervalFn: () => {},
  });
  controller.bind({ verseId: 41, actorUserId: 7 });
  void controller.start();
  controller.bind({ verseId: 42, actorUserId: 7 });
  assert.equal(calls[0].signal.aborted, true);
  b.resolve(wall({ verseId: 42, channels: [channel(9201)] }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  a.resolve(wall({ verseId: 41, channels: [channel(9101)] }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(controller.getSnapshot().wall.verseId, 42);
  assert.ok(controller.getSnapshot().staleDiscardedCount >= 1);
  controller.stop();
});

await test("account switch aborts the prior actor request and clears actor data", async () => {
  const first = deferred();
  let call = 0;
  const controller = createWallSummaryController({
    transport: ({ signal }) => {
      call += 1;
      if (call === 1) return first.promise;
      return Promise.resolve(wall({ channels: [channel(9002)] }));
    },
    setIntervalFn: () => 1,
    clearIntervalFn: () => {},
  });
  controller.bind({ verseId: 41, actorUserId: 7 });
  void controller.start();
  controller.bind({ verseId: 41, actorUserId: 8 });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(controller.getSnapshot().scope.actorUserId, 8);
  assert.equal(controller.getSnapshot().wall.rooms[0].channels[0].id, 9002);
  controller.stop();
});

await test("refresh bursts coalesce to one useful trailing head request", async () => {
  const first = deferred();
  const second = deferred();
  let calls = 0;
  const controller = createWallSummaryController({
    transport: () => {
      calls += 1;
      return calls === 1 ? first.promise : second.promise;
    },
    setIntervalFn: () => 1,
    clearIntervalFn: () => {},
  });
  controller.bind({ verseId: 41, actorUserId: 7 });
  void controller.start();
  void controller.refresh(WALL_REFRESH_REASON.TIMER);
  void controller.refresh(WALL_REFRESH_REASON.VISIBILITY);
  void controller.refresh(WALL_REFRESH_REASON.RECONNECT);
  assert.equal(calls, 1);
  first.resolve(wall({ channels: [channel(9001)] }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(calls, 2);
  second.resolve(wall({ generatedAt: "2026-07-22T16:01:00.000Z", channels: [channel(9001)] }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(calls, 2);
  controller.stop();
});

await test("429 honors bounded Retry-After and 503/network use bounded retry", async () => {
  for (const error of [
    transportError(429, { retryAfterMs: 2500 }),
    transportError(503),
    transportError(0),
  ]) {
    let calls = 0;
    const waits = [];
    const controller = createWallSummaryController({
      transport: async () => {
        calls += 1;
        if (calls < 3) throw error;
        return wall({ channels: [channel(9001)] });
      },
      wait: async (ms) => { waits.push(ms); },
      setIntervalFn: () => 1,
      clearIntervalFn: () => {},
    });
    controller.bind({ verseId: 41, actorUserId: 7 });
    await controller.start();
    assert.equal(calls, 3);
    assert.equal(waits.length, 2);
    assert.ok(waits.every((ms) => ms <= 30_000));
    if (error.status === 429) assert.deepEqual(waits, [2500, 2500]);
    controller.stop();
  }
});

await test("400/401/403/404/409 never enter an automatic retry storm", async () => {
  for (const status of [400, 401, 403, 404, 409]) {
    let calls = 0;
    const controller = createWallSummaryController({
      transport: async () => { calls += 1; throw transportError(status); },
      wait: async () => assert.fail("permanent errors must not wait/retry"),
      setIntervalFn: () => 1,
      clearIntervalFn: () => {},
    });
    controller.bind({ verseId: 41, actorUserId: 7 });
    await controller.start();
    assert.equal(calls, 1, `status ${status}`);
    assert.equal(controller.getSnapshot().network.state, WALL_NETWORK_STATE.TYPED_DENIAL);
    controller.stop();
  }
});

await test("offline keeps only prior scoped truth, while offline before data stays empty", async () => {
  const withPrior = createWallSummaryController({
    transport: async () => wall({ channels: [channel(9001)] }),
    setTimeoutFn: () => 1,
    clearTimeoutFn: () => {},
  });
  withPrior.bind({ verseId: 41, actorUserId: 7 });
  await withPrior.start();
  withPrior.setOnline(false);
  assert.equal(withPrior.getSnapshot().network.state, WALL_NETWORK_STATE.OFFLINE);
  assert.equal(withPrior.getSnapshot().wall.rooms[0].channels[0].id, 9001);
  withPrior.stop();

  const pending = deferred();
  const withoutPrior = createWallSummaryController({
    transport: () => pending.promise,
    setTimeoutFn: () => 1,
    clearTimeoutFn: () => {},
  });
  withoutPrior.bind({ verseId: 41, actorUserId: 7 });
  void withoutPrior.start();
  withoutPrior.setOnline(false);
  assert.equal(withoutPrior.getSnapshot().network.state, WALL_NETWORK_STATE.OFFLINE);
  assert.equal(withoutPrior.getSnapshot().wall, null);
  withoutPrior.stop();
});

await test("invalid append cursor is cleared once and cannot create a repeated 400 loop", async () => {
  let calls = 0;
  const controller = createWallSummaryController({
    transport: async ({ cursor }) => {
      calls += 1;
      if (cursor) throw transportError(400);
      return wall({ nextCursor: "opaque-invalid", channels: [channel(9001)] });
    },
    wait: async () => assert.fail("400 must not retry"),
    setTimeoutFn: () => 1,
    clearTimeoutFn: () => {},
  });
  controller.bind({ verseId: 41, actorUserId: 7 });
  await controller.start();
  await controller.append();
  await controller.append();
  assert.equal(calls, 2);
  assert.equal(controller.getSnapshot().wall.rooms[0].channels[0].id, 9001);
  controller.stop();
});

await test("401 after prior data clears actor-scoped wall immediately", async () => {
  let calls = 0;
  const controller = createWallSummaryController({
    transport: async () => {
      calls += 1;
      if (calls === 1) return wall({ channels: [channel(9001)] });
      throw transportError(401);
    },
    setTimeoutFn: () => 1,
    clearTimeoutFn: () => {},
  });
  controller.bind({ verseId: 41, actorUserId: 7 });
  await controller.start();
  await controller.refresh();
  assert.equal(controller.getSnapshot().wall, null);
  assert.equal(controller.getSnapshot().network.state, WALL_NETWORK_STATE.TYPED_DENIAL);
  controller.stop();
});

await test("foreground timer pauses hidden and refreshes once on visibility/reconnect", async () => {
  const timers = [];
  let calls = 0;
  // Fixed injected clock: the timer delay is a pure function of now(), so an
  // exact 30_000ms assertion must not depend on real wall-clock drift between
  // the reset-refresh startTimer and the post-fetch startTimer.
  const nowMs = Date.parse("2026-07-22T16:00:00.000Z");
  const controller = createWallSummaryController({
    now: () => nowMs,
    transport: async () => { calls += 1; return wall({ channels: [channel(9001)] }); },
    setIntervalFn: (fn, ms) => {
      const timer = { fn, ms, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearIntervalFn: (timer) => { timer.cleared = true; },
  });
  controller.bind({ verseId: 41, actorUserId: 7 });
  await controller.start();
  assert.equal(calls, 1);
  assert.equal(timers.at(-1).ms, 30_000);
  controller.setVisible(false);
  assert.equal(timers.at(-1).cleared, true);
  // Await the triggered refresh directly — deterministic, no real-time race.
  await controller.setVisible(true);
  assert.equal(calls, 2);
  controller.setOnline(false);
  assert.equal(controller.getSnapshot().network.state, WALL_NETWORK_STATE.OFFLINE);
  await controller.setOnline(true);
  assert.equal(calls, 3);
  controller.stop();
});

await test("presence expires on its exact wall deadline without creating a second timer owner", async () => {
  let nowMs = Date.parse("2026-07-22T16:00:00.000Z");
  const timers = [];
  let calls = 0;
  const controller = createWallSummaryController({
    transport: async () => {
      calls += 1;
      return wall({ channels: [channel(9001, {
        presence: {
          activeCount: 3,
          memberPreview: [{ subaccountId: 701, displayName: "Present member" }],
          expiresAt: "2026-07-22T16:00:05.000Z",
        },
      })] });
    },
    now: () => nowMs,
    setTimeoutFn: (fn, ms) => {
      const timer = { fn, ms, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimeoutFn: (timer) => { timer.cleared = true; },
  });
  controller.bind({ verseId: 41, actorUserId: 7 });
  await controller.start();
  assert.equal(calls, 1);
  assert.equal(timers.at(-1).ms, 5_000);
  nowMs += 5_000;
  timers.at(-1).fn();
  assert.deepEqual(
    controller.getSnapshot().wall.rooms[0].channels[0].presence,
    { activeCount: 0 },
  );
  assert.equal(calls, 1);
  controller.stop();

  const alreadyExpired = expireStaleWallPresence(wall({ channels: [channel(9002, {
    presence: { activeCount: 1, expiresAt: "2026-07-22T15:59:59.000Z" },
  })] }), nowMs);
  assert.deepEqual(alreadyExpired.rooms[0].channels[0].presence, { activeCount: 0 });
});

await test("append deduplicates channels and a fresh head resets cursor lineage", async () => {
  const responses = [
    wall({ nextCursor: "opaque-1", channels: [channel(9001)] }),
    wall({ cursor: "opaque-1", nextCursor: "opaque-2", channels: [channel(9001), channel(9002)] }),
    wall({ generatedAt: "2026-07-22T16:02:00.000Z", channels: [channel(9003)] }),
  ];
  const cursors = [];
  const controller = createWallSummaryController({
    transport: async ({ cursor }) => { cursors.push(cursor); return responses.shift(); },
    setIntervalFn: () => 1,
    clearIntervalFn: () => {},
  });
  controller.bind({ verseId: 41, actorUserId: 7 });
  await controller.start();
  await controller.append();
  assert.deepEqual(controller.getSnapshot().wall.rooms[0].channels.map((c) => c.id), [9001, 9002]);
  await controller.refresh();
  assert.deepEqual(controller.getSnapshot().wall.rooms[0].channels.map((c) => c.id), [9003]);
  assert.deepEqual(cursors, [null, "opaque-1", null]);
  controller.stop();
});

await test("concurrent append signals serialize and do not reuse an exhausted cursor", async () => {
  const page = deferred();
  const cursors = [];
  const controller = createWallSummaryController({
    transport: async ({ cursor }) => {
      cursors.push(cursor);
      if (cursor == null) return wall({ nextCursor: "opaque-only", channels: [channel(9001)] });
      return page.promise;
    },
    setTimeoutFn: () => 1,
    clearTimeoutFn: () => {},
  });
  controller.bind({ verseId: 41, actorUserId: 7 });
  await controller.start();
  const first = controller.append();
  const second = controller.append();
  page.resolve(wall({ cursor: "opaque-only", nextCursor: null, channels: [channel(9002)] }));
  await Promise.all([first, second]);
  assert.deepEqual(cursors, [null, "opaque-only"]);
  controller.stop();
});

await test("authorized off-page target is discovered through opaque cursor pages without appending UI", async () => {
  const cursors = [];
  const controller = createWallSummaryController({
    transport: async ({ cursor }) => {
      cursors.push(cursor);
      if (cursor == null) return wall({ nextCursor: "opaque-a", channels: [channel(9001)] });
      return wall({ cursor: "opaque-a", nextCursor: null, channels: [channel(9099)] });
    },
    setIntervalFn: () => 1,
    clearIntervalFn: () => {},
  });
  controller.bind({ verseId: 41, actorUserId: 7 });
  await controller.start();
  const result = await controller.ensureTarget({ roomId: 501, channelId: 9099 });
  assert.equal(result.authorized, true);
  assert.equal(result.identity.name, "Channel 9099");
  assert.deepEqual(controller.getSnapshot().wall.rooms[0].channels.map((c) => c.id), [9001]);
  assert.deepEqual(cursors, [null, "opaque-a"]);
  controller.stop();
});

await test("semantic entry obeys authorized deep link > authorized resume > Floor", async () => {
  const authorizeTarget = async ({ verseId, roomId, channelId }) => ({
    authorized: channelId !== 999,
    verseId,
    roomId,
    channelId,
    reason: channelId === 999 ? "private_denied" : null,
  });
  const deep = await resolveInitialSwitchboardState({
    verseId: 41,
    search: "?room=501&channel=9001",
    resumePointer: { roomId: 501, channelId: 9002 },
    authorizeTarget,
  });
  assert.equal(deep.primary.channelId, 9001);
  const resumed = await resolveInitialSwitchboardState({
    verseId: 41,
    search: "?room=501&channel=999",
    resumePointer: { roomId: 501, channelId: 9002 },
    authorizeTarget,
  });
  assert.equal(resumed.primary.channelId, 9002);
  const floor = await resolveInitialSwitchboardState({
    verseId: 41,
    search: "",
    resumePointer: null,
    authorizeTarget,
  });
  assert.equal(floor.view, "floor");
});

await test("history Floor does not reopen resume and stamped push supports back/forward ownership", async () => {
  const floor = await resolveHistorySwitchboardState({
    verseId: 41,
    search: "",
    authorizeTarget: async () => assert.fail("Floor traversal must not authorize resume"),
  });
  assert.equal(floor.view, "floor");
  const calls = [];
  const history = {
    state: { router: true },
    pushState(state, _title, url) { calls.push({ method: "push", state, url }); this.state = state; },
    replaceState(state, _title, url) { calls.push({ method: "replace", state, url }); this.state = state; },
  };
  writeSwitchboardHistory({
    history,
    location: { pathname: "/verse/workshop/messages", search: "", hash: "" },
    fromSearch: "",
    state: {
      version: 1,
      verseId: 41,
      view: "channel",
      primary: { roomId: 501, channelId: 9001, replyToMessageId: null, scrollAnchorId: null, pendingJump: null },
      entry: { mode: "deep_link", fallbackReason: null },
      resume: { lastValidRoomId: 501, lastValidChannelId: 9001 },
      dock: { status: "inactive", target: null },
    },
    cause: "user_navigation",
  });
  assert.equal(calls[0].method, "push");
  assert.equal(calls[0].state[HUB_HISTORY_STATE_KEY], true);
  assert.equal(calls[0].url, "/verse/workshop/messages?room=501&channel=9001");
});

await test("stage adapter binds exact coordinates and admits only bounded profile pictures", () => {
  const sourceKey = stageSourceKey({ verseId: 41, roomId: 501, channelId: 9001 });
  const stage = mapChatRuntimeToStage({
    sourceKey,
    status: "ready",
    messages: [{
      id: 71,
      senderSubAccId: 7001,
      displayName: "Member",
      content: "Safe body",
      createdAt: "2026-07-22T15:00:00.000Z",
      pfp: "https://private.invalid/avatar.png?token=signed",
      attachments: [{ url: "https://private.invalid/file", token: "secret" }],
      permissions: { canWrite: true },
    }],
  }, { verseId: 41, roomId: 501, channelId: 9001 });
  assert.equal(stage.messages[0].safeText, "Safe body");
  assert.deepEqual(Object.keys(stage.messages[0]).sort(), ["author", "channelId", "createdAt", "id", "roomId", "safeText"].sort());
  assert.equal(stage.messages[0].author.avatar, undefined);
  assert.equal(JSON.stringify(stage).includes("private.invalid"), false);

  const safe = mapChatRuntimeToStage({
    sourceKey,
    status: "ready",
    messages: [{
      id: 72,
      senderSubAccId: 7001,
      displayName: "Member",
      content: "Safe body",
      createdAt: "2026-07-22T15:00:00.000Z",
      pfp: "https://media.example.invalid/avatar.png",
    }],
  }, { verseId: 41, roomId: 501, channelId: 9001 });
  assert.equal(safe.messages[0].author.avatar.src, "https://media.example.invalid/avatar.png");
  assert.equal(safe.messages[0].author.avatar.rendition, "avatar.sq");
  assert.equal(mapChatRuntimeToStage({ ...stage, sourceKey: "42:501:9001" }, { verseId: 41, roomId: 501, channelId: 9001 }), null);
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed > 0) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exit(1);
}
