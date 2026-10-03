import test from "node:test";
import assert from "node:assert/strict";
import { createBadgeRefresher } from "./badgeRefresh.js";
import { createSessionBoundary } from "./sessionBoundary.js";

function harness(answers) {
  const boundary = createSessionBoundary();
  boundary.reset("A");
  const set = [];
  const clock = { t: 0 };
  let pending = null;
  const refresh = createBadgeRefresher({
    fetchBadge: () => {
      const next = answers.shift();
      if (next === "hold") return new Promise((resolve) => { pending = resolve; });
      if (next instanceof Error) return Promise.reject(next);
      return Promise.resolve(next);
    },
    setBadge: async (count) => { set.push(count); },
    boundary,
    cooldownMs: 15_000,
    now: () => clock.t,
  });
  return { boundary, set, clock, refresh, release: (value) => pending(value) };
}

test("a known total is applied; unknown, errors and negative numbers leave the badge alone", async () => {
  const h = harness([7, null, new Error("404"), -1, 0]);
  assert.equal(await h.refresh({ force: true }), "applied");
  assert.equal(await h.refresh({ force: true }), "unknown");
  assert.equal(await h.refresh({ force: true }), "unknown");
  assert.equal(await h.refresh({ force: true }), "unknown");
  assert.equal(await h.refresh({ force: true }), "applied", "a known 0 clears");
  assert.deepEqual(h.set, [7, 0]);
});

test("a foreground refresh waits out the cooldown; a read does not", async () => {
  const h = harness([3, 4, 5]);
  assert.equal(await h.refresh(), "applied");
  h.clock.t += 5_000;
  assert.equal(await h.refresh(), "cooldown");
  assert.equal(await h.refresh({ force: true }), "applied");
  h.clock.t += 15_001;
  assert.equal(await h.refresh(), "applied");
  assert.deepEqual(h.set, [3, 4, 5]);
});

test("an answer that lands after a logout or an account switch is dropped", async () => {
  for (const next of [null, "B"]) {
    const h = harness(["hold"]);
    const pending = h.refresh({ force: true });
    h.boundary.reset(next, { reason: next ? "account_change" : "logout" });
    h.release(9);
    assert.equal(await pending, "stale");
    assert.deepEqual(h.set, [], "the previous account's count never reaches the icon");
  }
});
