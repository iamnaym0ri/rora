import test from "node:test";
import assert from "node:assert/strict";
import { createBadgeSync } from "./badgeSync.js";
import { createSessionBoundary } from "./sessionBoundary.js";

// One module, two regression sets: the iMac's ordering cases (cf0a90fb) and the
// laptop's cooldown/boundary/account cases (595d70e8, r5). Answers have the r5
// shape: { badge, messages, inbox, account }.
const answer = (badge, account = "A") => ({ badge, messages: 0, inbox: 0, account });

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
};

// The iMac's harness: every ask's answer is released by hand, so a test can land
// them in any order. No cooldown here, so asks can overlap as a foreground and a
// forced read do.
function badge(device = async () => {}) {
  const boundary = createSessionBoundary();
  boundary.reset("A", { reason: "session_start" });
  const asks = [];
  const applied = [];
  const refresh = createBadgeSync({
    boundary,
    fetchBadge: () => { const ask = deferred(); asks.push(ask); return ask.promise; },
    apply: (count) => { applied.push(count); return device(count); },
    cooldownMs: 0,
  });
  return { boundary, asks, applied, refresh };
}

test("a whole-number total is applied, and so is 0: it clears the badge", async () => {
  const { asks, applied, refresh } = badge();
  const first = refresh();
  asks[0].resolve(answer(4));
  await first;
  const second = refresh();
  asks[1].resolve(answer(0));
  await second;
  assert.deepEqual(applied, [4, 0]);
});

test("an unknown total leaves the badge as it is, never a made-up 0", async () => {
  for (const total of [null, undefined, -1, 2.5, "3", NaN, Infinity]) {
    const { asks, applied, refresh } = badge();
    const done = refresh();
    asks[0].resolve(answer(total));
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
  asks[0].resolve(answer(3));
  await assert.doesNotReject(done);
});

test("an answer that lands after a logout or account change is dropped", async () => {
  const { boundary, asks, applied, refresh } = badge();
  const before = refresh();
  boundary.reset("B", { reason: "account_change" }); // clearNotificationState has cleared the badge
  asks[0].resolve(answer(7, "A"));
  await before;
  assert.deepEqual(applied, [], "the previous account's count does not come back");
  const after = refresh();
  asks[1].resolve(answer(2, "B"));
  await after;
  assert.deepEqual(applied, [2], "an ask made after the reset applies");
});

test("answers that land in order are each applied", async () => {
  const { asks, applied, refresh } = badge();
  const older = refresh();
  const newer = refresh();
  asks[0].resolve(answer(4));
  await older;
  asks[1].resolve(answer(1));
  await newer;
  assert.deepEqual(applied, [4, 1]);
});

test("an older answer that lands after a newer one was applied is dropped", async () => {
  const { asks, applied, refresh } = badge();
  const foreground = refresh();
  const read = refresh(); // a read here forces one past the cooldown
  asks[1].resolve(answer(1));
  await read;
  asks[0].resolve(answer(4));
  await foreground;
  assert.deepEqual(applied, [1], "the stale 4 does not replace the newer 1");
});

test("an older answer that lands while a newer one is still being applied is dropped", async () => {
  const native = deferred();
  const { asks, applied, refresh } = badge(() => native.promise);
  const settle = () => new Promise((r) => setTimeout(r, 0));
  const older = refresh();
  const newer = refresh();
  asks[1].resolve(answer(1));
  await settle(); // the newer total is with the device now
  asks[0].resolve(answer(4));
  await settle();
  native.resolve();
  await Promise.all([older, newer]);
  assert.deepEqual(applied, [1]);
});

test("a newer ask that fails or has no total applies nothing, so an older answer still lands", async () => {
  const outcomes = [
    ["failed", (ask) => ask.reject(new Error("offline"))],
    ["unknown", (ask) => ask.resolve(answer(null))],
  ];
  for (const [label, settle] of outcomes) {
    const { asks, applied, refresh } = badge();
    const older = refresh();
    const newer = refresh();
    settle(asks[1]);
    await newer;
    asks[0].resolve(answer(4));
    await older;
    assert.deepEqual(applied, [4], `newer ask ${label}`);
  }
});

// The laptop's harness: answers queued up front, a clock, and the real cooldown.
function timed(answers) {
  const boundary = createSessionBoundary();
  boundary.reset("A", { reason: "session_start" });
  const set = [];
  const clock = { t: 0 };
  const asked = { n: 0 };
  let pending = null;
  const refresh = createBadgeSync({
    boundary,
    fetchBadge: () => {
      asked.n += 1;
      const next = answers.shift();
      if (next === "hold") return new Promise((resolve) => { pending = resolve; });
      if (next instanceof Error) return Promise.reject(next);
      return Promise.resolve(next);
    },
    apply: async (count) => { set.push(count); },
    cooldownMs: 15_000,
    now: () => clock.t,
  });
  return { boundary, set, clock, asked, refresh, release: (value) => pending(value) };
}

test("a foreground refresh waits out the cooldown; a read does not", async () => {
  const h = timed([answer(3), answer(4), answer(5)]);
  assert.equal(await h.refresh(), "applied");
  h.clock.t += 5_000;
  assert.equal(await h.refresh(), "cooldown");
  assert.equal(await h.refresh({ force: true }), "applied");
  h.clock.t += 15_001;
  assert.equal(await h.refresh(), "applied");
  assert.deepEqual(h.set, [3, 4, 5]);
});

test("an answer that lands after a logout is dropped, with its outcome named", async () => {
  const h = timed(["hold"]);
  const pending = h.refresh({ force: true });
  h.boundary.reset(null, { reason: "logout" });
  h.release(answer(9));
  assert.equal(await pending, "stale");
  assert.deepEqual(h.set, []);
});

test("r5: an answer the server attributes to another account, or to none, is never applied", async () => {
  const h = timed([answer(4, "B"), answer(4, 28), { badge: 4 }, answer(6, "A")]);
  assert.equal(await h.refresh({ force: true }), "foreign");
  assert.equal(await h.refresh({ force: true }), "foreign", "a number that is not the account on screen");
  assert.equal(await h.refresh({ force: true }), "foreign", "a server without the account field");
  assert.equal(await h.refresh({ force: true }), "applied");
  assert.deepEqual(h.set, [6]);
  const n = timed([answer(2, 28)]);
  n.boundary.reset("28", { reason: "account_change" });
  assert.equal(await n.refresh({ force: true }), "applied", "a numeric account matches its string form");
  assert.deepEqual(n.set, [2]);
});

test("r5: signed out, nothing is asked and the badge is left to the boundary's clear", async () => {
  const h = timed([answer(3)]);
  h.boundary.reset(null, { reason: "session_ended" });
  assert.equal(await h.refresh({ force: true }), "signed_out");
  assert.equal(h.asked.n, 0);
  assert.deepEqual(h.set, []);
});

test("outcomes are named: unknown for an error or a bad total, older for a superseded answer", async () => {
  const h = timed([new Error("offline"), answer(-2)]);
  assert.equal(await h.refresh({ force: true }), "unknown");
  assert.equal(await h.refresh({ force: true }), "unknown");
  const o = badge();
  const older = o.refresh();
  const newer = o.refresh();
  o.asks[1].resolve(answer(1));
  await newer;
  o.asks[0].resolve(answer(4));
  assert.equal(await older, "older");
});
