import test from "node:test";
import assert from "node:assert/strict";
import { createBadgeSync } from "./badgeSync.js";
import { createSessionBoundary } from "./sessionBoundary.js";

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
};

// Every ask's answer is released by hand, so a test can land them in any order.
function badge(device = async () => {}) {
  const boundary = createSessionBoundary();
  const asks = [];
  const applied = [];
  const refresh = createBadgeSync({
    boundary,
    fetchTotal: () => { const ask = deferred(); asks.push(ask); return ask.promise; },
    apply: (count) => { applied.push(count); return device(count); },
  });
  return { boundary, asks, applied, refresh };
}

test("a whole-number total is applied, and so is 0: it clears the badge", async () => {
  const { asks, applied, refresh } = badge();
  const first = refresh();
  asks[0].resolve(4);
  await first;
  const second = refresh();
  asks[1].resolve(0);
  await second;
  assert.deepEqual(applied, [4, 0]);
});

test("an unknown total leaves the badge as it is, never a made-up 0", async () => {
  for (const total of [null, undefined, -1, 2.5, "3", NaN, Infinity]) {
    const { asks, applied, refresh } = badge();
    const done = refresh();
    asks[0].resolve(total);
    await done;
    assert.deepEqual(applied, [], `${String(total)} is not a total`);
  }
});

test("a failed ask (offline, or a server without the route) leaves the badge, and never rejects", async () => {
  const { asks, applied, refresh } = badge();
  const done = refresh();
  asks[0].reject(Object.assign(new Error("Not Found"), { status: 404 }));
  await assert.doesNotReject(done);
  assert.deepEqual(applied, []);
});

test("a shell without setBadgeCount does not reject either", async () => {
  const { asks, refresh } = badge(async () => { throw new Error("UNIMPLEMENTED"); });
  const done = refresh();
  asks[0].resolve(3);
  await assert.doesNotReject(done);
});

test("an answer that lands after a logout or account change is dropped", async () => {
  const { boundary, asks, applied, refresh } = badge();
  const before = refresh();
  boundary.reset(); // clearNotificationState has cleared the badge
  asks[0].resolve(7);
  await before;
  assert.deepEqual(applied, [], "the previous account's count does not come back");
  const after = refresh();
  asks[1].resolve(2);
  await after;
  assert.deepEqual(applied, [2], "an ask made after the reset applies");
});

test("answers that land in order are each applied", async () => {
  const { asks, applied, refresh } = badge();
  const older = refresh();
  const newer = refresh();
  asks[0].resolve(4);
  await older;
  asks[1].resolve(1);
  await newer;
  assert.deepEqual(applied, [4, 1]);
});

test("an older answer that lands after a newer one was applied is dropped", async () => {
  const { asks, applied, refresh } = badge();
  const foreground = refresh();
  const read = refresh(); // a read here forces one past the cooldown
  asks[1].resolve(1);
  await read;
  asks[0].resolve(4);
  await foreground;
  assert.deepEqual(applied, [1], "the stale 4 does not replace the newer 1");
});

test("an older answer that lands while a newer one is still being applied is dropped", async () => {
  const native = deferred();
  const { asks, applied, refresh } = badge(() => native.promise);
  const settle = () => new Promise((r) => setTimeout(r, 0));
  const older = refresh();
  const newer = refresh();
  asks[1].resolve(1);
  await settle(); // the newer total is with the device now
  asks[0].resolve(4);
  await settle();
  native.resolve();
  await Promise.all([older, newer]);
  assert.deepEqual(applied, [1]);
});

test("a newer ask that fails or has no total applies nothing, so an older answer still lands", async () => {
  const outcomes = [
    ["failed", (ask) => ask.reject(new Error("offline"))],
    ["unknown", (ask) => ask.resolve(null)],
  ];
  for (const [label, settle] of outcomes) {
    const { asks, applied, refresh } = badge();
    const older = refresh();
    const newer = refresh();
    settle(asks[1]);
    await newer;
    asks[0].resolve(4);
    await older;
    assert.deepEqual(applied, [4], `newer ask ${label}`);
  }
});
