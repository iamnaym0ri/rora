#!/usr/bin/env node

import assert from "node:assert/strict";
import {
  createLiveDockController,
  LIVE_DOCK_STATUS,
} from "../liveDockController.js";

const AT = "2026-07-23T18:00:00.000Z";

function target(channelId = 601) {
  return {
    roomId: 501,
    channelId,
    name: `Channel ${channelId}`,
    kind: "talk",
    readPolicy: "members",
    postingState: "enabled",
  };
}

function projection(channelId = 601) {
  return {
    version: 1,
    kind: "dock",
    verseId: 41,
    roomId: 501,
    channelId,
    generatedAt: AT,
    channel: {
      name: `Channel ${channelId}`,
      kind: "talk",
      readPolicy: "members",
      postingState: "enabled",
    },
    unreadCount: 0,
    presence: { activeCount: 0 },
    activity: [],
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function transportError(status) {
  return Object.assign(new Error("transport"), {
    status,
    isNetwork: status === 0,
  });
}

function mount(controller, { eligible = true, primaryChannelId = 600 } = {}) {
  controller.bind({
    verseId: 41,
    actorUserId: 7,
    primaryRoomId: 501,
    primaryChannelId,
  });
  controller.setLifecycle({ eligible, visible: true, online: true });
}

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

await test("no selection means zero requests", async () => {
  let calls = 0;
  const controller = createLiveDockController({
    transport: async () => { calls += 1; return projection(); },
  });
  mount(controller);
  await controller.refresh({ sharedGeneration: AT });
  assert.equal(calls, 0);
  assert.equal(controller.getSnapshot().status, LIVE_DOCK_STATUS.IDLE);
});

await test("one selected target performs one request per shared wall generation", async () => {
  let calls = 0;
  const controller = createLiveDockController({
    transport: async () => { calls += 1; return projection(); },
  });
  mount(controller);
  assert.equal(controller.select(target()), true);
  await controller.refresh({ sharedGeneration: AT });
  await controller.refresh({ sharedGeneration: AT });
  assert.equal(calls, 1);
  assert.equal(controller.getSnapshot().status, LIVE_DOCK_STATUS.READY);
  await controller.refresh({ sharedGeneration: "2026-07-23T18:00:30.000Z" });
  assert.equal(calls, 2);
});

await test("replacement selection aborts and stale completion cannot win", async () => {
  const first = deferred();
  let firstSignal;
  const controller = createLiveDockController({
    transport: ({ channelId, signal }) => {
      if (channelId === 601) {
        firstSignal = signal;
        return first.promise;
      }
      return Promise.resolve(projection(channelId));
    },
  });
  mount(controller);
  controller.select(target(601));
  void controller.refresh({ sharedGeneration: AT });
  controller.select(target(602));
  assert.equal(firstSignal.aborted, true);
  await controller.refresh({ sharedGeneration: AT });
  first.resolve(projection(601));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(controller.getSnapshot().projection.channelId, 602);
});

await test("wide-to-narrow suspension aborts, clears protected rows, and retains target only", async () => {
  const pending = deferred();
  let signal;
  let calls = 0;
  const controller = createLiveDockController({
    transport: ({ signal: requestSignal }) => {
      calls += 1;
      signal = requestSignal;
      return calls === 1 ? Promise.resolve(projection()) : pending.promise;
    },
  });
  mount(controller);
  controller.select(target());
  await controller.refresh({ sharedGeneration: AT });
  void controller.refresh({ sharedGeneration: "2026-07-23T18:00:30.000Z" });
  controller.setLifecycle({ eligible: false, visible: true, online: true });
  assert.equal(signal.aborted, true);
  assert.equal(controller.getSnapshot().status, LIVE_DOCK_STATUS.SUSPENDED);
  assert.equal(controller.getSnapshot().projection, null);
  assert.equal(controller.getSnapshot().selection.channelId, 601);
  const transition = controller.setLifecycle({ eligible: true, visible: true, online: true });
  assert.equal(transition.becameActive, true);
  pending.resolve(projection());
});

await test("hidden and offline lifecycle owns zero requests until shared reauthorization", async () => {
  let calls = 0;
  const controller = createLiveDockController({
    transport: async () => { calls += 1; return projection(); },
  });
  mount(controller);
  controller.select(target());
  controller.setLifecycle({ eligible: true, visible: false, online: true });
  await controller.refresh({ sharedGeneration: AT });
  controller.setLifecycle({ eligible: true, visible: true, online: false });
  await controller.refresh({ sharedGeneration: AT });
  assert.equal(calls, 0);
  assert.equal(controller.getSnapshot().status, LIVE_DOCK_STATUS.OFFLINE);
  controller.setLifecycle({ eligible: true, visible: true, online: true });
  await controller.refresh({ sharedGeneration: AT, force: true });
  assert.equal(calls, 1);
});

await test("primary navigation to dock target auto-clears selection", async () => {
  const controller = createLiveDockController({ transport: async () => projection() });
  mount(controller);
  controller.select(target());
  controller.bind({
    verseId: 41,
    actorUserId: 7,
    primaryRoomId: 501,
    primaryChannelId: 601,
  });
  assert.equal(controller.getSnapshot().selection, null);
  assert.equal(controller.getSnapshot().lastClosedReason, "became_primary");
});

await test("actor and Verse changes clear all selection and protected data", async () => {
  const controller = createLiveDockController({ transport: async () => projection() });
  mount(controller);
  controller.select(target());
  await controller.refresh({ sharedGeneration: AT });
  controller.bind({ verseId: 42, actorUserId: 8 });
  assert.equal(controller.getSnapshot().selection, null);
  assert.equal(controller.getSnapshot().projection, null);
  assert.deepEqual(controller.getSnapshot().scope, { verseId: 42, actorUserId: 8 });
});

await test("429/503 have no automatic retry loop; permanent denial clears", async () => {
  for (const [status, expected] of [
    [429, LIVE_DOCK_STATUS.RATE_LIMITED],
    [503, LIVE_DOCK_STATUS.ERROR],
  ]) {
    let calls = 0;
    const controller = createLiveDockController({
      transport: async () => { calls += 1; throw transportError(status); },
    });
    mount(controller);
    controller.select(target());
    await controller.refresh({ sharedGeneration: AT });
    assert.equal(calls, 1);
    assert.equal(controller.getSnapshot().status, expected);
    assert.ok(controller.getSnapshot().selection);
  }

  const denied = createLiveDockController({
    transport: async () => { throw transportError(404); },
  });
  mount(denied);
  denied.select(target());
  await denied.refresh({ sharedGeneration: AT });
  assert.equal(denied.getSnapshot().selection, null);
  assert.equal(denied.getSnapshot().projection, null);
  assert.equal(denied.getSnapshot().lastClosedReason, "target_unavailable");
});

await test("stress cycles remain one-controller, abortable, and timer-free", async () => {
  let calls = 0;
  const controller = createLiveDockController({
    transport: async ({ channelId }) => {
      calls += 1;
      return projection(channelId);
    },
  });
  mount(controller);
  for (let index = 0; index < 50; index += 1) {
    controller.select(target(601 + (index % 2)));
    await controller.refresh({ sharedGeneration: `${AT}:${index}`, force: true });
    controller.close();
  }
  for (let index = 0; index < 25; index += 1) {
    controller.select(target());
    controller.setLifecycle({ eligible: false, visible: true, online: true });
    await controller.refresh({ sharedGeneration: `narrow:${index}` });
    controller.setLifecycle({ eligible: true, visible: true, online: true });
    controller.close();
  }
  assert.equal(controller.getSnapshot().selection, null);
  assert.equal(controller.getSnapshot().inFlight, false);
  assert.equal(calls, 50);
  controller.stop();
  assert.equal(controller.getSnapshot().scope, null);
});

process.stdout.write(`${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}
