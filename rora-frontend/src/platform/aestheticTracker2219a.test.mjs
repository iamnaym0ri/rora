// Release 2.2.19a: the tracker's pull to refresh keeps People and For You.
// The pull used the refresh POST, whose answer carries no details, so both sections emptied until the tracker was
// reopened (found on the iPhone, 2.2.19 release smoke). The pull is now the forced read, which recomputes the tracker
// and returns this surface's details in one answer. These run the real callbacks (cpSourceHarness), not copies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readTrackerResponse, trackerRevision } from "../verses/trackerResponse.js";
import { sourceFunction } from "../../tests/contracts/cpSourceHarness.mjs";

const details = { sections: { people: { coreMatches: [{ id: 1 }, { id: 2 }] }, recommendations: { posts: [{ id: 3 }] } } };
const previous = { snapshot: { revision: 7, status: "ready" }, details };

function trackerLoad(answer) {
  const stateRef = { current: { scope: "a", tracker: previous, source: "snapshot", stale: false } };
  const calls = { get: [], post: [] };
  const load = sourceFunction("verses/useAestheticTracker.js", "load", {
    cachedRef: { current: null }, scope: "a", scopeRef: { current: "a" }, flight: { current: null }, sequence: { current: 0 },
    stateRef, subaccountId: 9001, verseId: 1, verseType: "aesthetics", detail: 1,
    seeded: () => null, publishSharedTracker: () => ({ applied: true }),
    empty: (scope) => ({ scope, tracker: null, loading: true }), setState: (value) => { stateRef.current = value; },
    timezone: () => "UTC", readTrackerResponse, trackerRevision, patchRef: { current: () => {} }, toast: { success: () => {} },
    axios: {
      get: async (...args) => { calls.get.push(args); return { data: answer }; },
      post: async (...args) => { calls.post.push(args); return { data: { tracker: { snapshot: answer.tracker.snapshot } } }; },
    },
  });
  return { load, calls, stateRef };
}

test("the phone tracker's pull is the forced read, not the refresh POST", async () => {
  const asked = [];
  const refresh = sourceFunction("verses/aestheticPhone/AestheticPhoneTracker.jsx", "refresh", {
    load: (options) => { asked.push(options); return Promise.resolve({ fresh: true }); },
  });
  await refresh();
  assert.deepEqual(asked, [{ force: true }]);
});

test("the forced read recomputes and keeps this surface's details", async () => {
  const answer = { source: "fresh", tracker: { status: "ready", snapshot: { revision: 8, status: "ready" }, details } };
  const h = trackerLoad(answer);
  const result = await h.load({ force: true });
  assert.equal(h.calls.post.length, 0);
  assert.equal(h.calls.get.length, 1);
  const [path, { params }] = h.calls.get[0];
  assert.equal(path, "/verses/aesthetic/tracker");
  assert.equal(params.detail, 1);
  assert.equal(params.forceRefresh, 1);
  assert.equal(result.fresh, true);
  assert.equal(h.stateRef.current.tracker.snapshot.revision, 8);
  assert.deepEqual(h.stateRef.current.tracker.details, details);
});

test("why: the refresh POST's answer has no details, so it emptied People and For You", async () => {
  const answer = { source: "fresh", tracker: { status: "ready", snapshot: { revision: 8, status: "ready" }, details } };
  const h = trackerLoad(answer);
  await h.load({ force: true, post: true });
  assert.equal(h.calls.post.length, 1);
  assert.equal(h.stateRef.current.tracker.details ?? null, null);
});

test("a forced read the server could not recompute still says so in place", async () => {
  const h = trackerLoad({ source: "refresh_failed_fallback", stale: true, tracker: { status: "ready", snapshot: { revision: 7, status: "ready" }, details } });
  const result = await h.load({ force: true });
  assert.equal(result.fresh, false);
  assert.equal(h.stateRef.current.stale, true);
  assert.match(h.stateRef.current.error, /could not be refreshed/);
});
