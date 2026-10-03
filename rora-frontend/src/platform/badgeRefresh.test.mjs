import test from "node:test";
import assert from "node:assert/strict";
import { createBadgeRefresher } from "./badgeRefresh.js";
import { createSessionBoundary } from "./sessionBoundary.js";

// The server's answer (contract r5 §6): the total and the session's own account.
const answer = (badge, account = "A") => ({ badge, messages: 0, inbox: 0, account });

function harness(answers) {
  const boundary = createSessionBoundary();
  boundary.reset("A");
  const set = [];
  const clock = { t: 0 };
  const asked = { n: 0 };
  let pending = null;
  const refresh = createBadgeRefresher({
    fetchBadge: () => {
      asked.n += 1;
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
  return { boundary, set, clock, asked, refresh, release: (value) => pending(value) };
}

test("a known total is applied; unknown, errors and negative numbers leave the badge alone", async () => {
  const h = harness([answer(7), answer(null), new Error("404"), answer(-1), answer(0)]);
  assert.equal(await h.refresh({ force: true }), "applied");
  assert.equal(await h.refresh({ force: true }), "unknown");
  assert.equal(await h.refresh({ force: true }), "unknown");
  assert.equal(await h.refresh({ force: true }), "unknown");
  assert.equal(await h.refresh({ force: true }), "applied", "a known 0 clears");
  assert.deepEqual(h.set, [7, 0]);
});

test("a foreground refresh waits out the cooldown; a read does not", async () => {
  const h = harness([answer(3), answer(4), answer(5)]);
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
    h.release(answer(9));
    assert.equal(await pending, "stale");
    assert.deepEqual(h.set, [], "the previous account's count never reaches the icon");
  }
});

test("r5: an answer the server attributes to another account, or to none, is never applied", async () => {
  const h = harness([answer(4, "B"), answer(4, 28), { badge: 4 }, answer(6, "A")]);
  assert.equal(await h.refresh({ force: true }), "foreign");
  assert.equal(await h.refresh({ force: true }), "foreign", "a number that is not the account on screen");
  assert.equal(await h.refresh({ force: true }), "foreign", "a server without the account field");
  assert.equal(await h.refresh({ force: true }), "applied");
  assert.deepEqual(h.set, [6]);
  const n = harness([answer(2, 28)]);
  n.boundary.reset("28", { reason: "account_change" });
  assert.equal(await n.refresh({ force: true }), "applied", "a numeric account matches its string form");
  assert.deepEqual(n.set, [2]);
});

test("r5: signed out, nothing is asked and the badge is left to the boundary's clear", async () => {
  const h = harness([answer(3)]);
  h.boundary.reset(null, { reason: "session_ended" });
  assert.equal(await h.refresh({ force: true }), "signed_out");
  assert.equal(h.asked.n, 0);
  assert.deepEqual(h.set, []);
});
