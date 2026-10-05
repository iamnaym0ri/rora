import test from "node:test";
import assert from "node:assert/strict";
import { isProtectedMediaUrl, loadProtectedMedia, createProtectedMediaController, createSharedProtectedMediaLoader } from "./nativeMedia.js";
import { createSessionBoundary } from "./sessionBoundary.js";

const API = "https://api.trial.test";

test("only URLs the API serves are gated; the document's own and external ones stay plain", () => {
  assert.equal(isProtectedMediaUrl(`${API}/media/v1/o/abc`, API), true);
  assert.equal(isProtectedMediaUrl(`${API}/verses/9/works/3/image`, API), true);
  assert.equal(isProtectedMediaUrl("/media/owned/xyz", API), true, "relative paths resolve against the API");
  assert.equal(isProtectedMediaUrl("//evil.test/x", API), false);
  assert.equal(isProtectedMediaUrl("/icons/avatar.png", API), false, "bundled assets keep the document origin");
  assert.equal(isProtectedMediaUrl("https://cdn.example/a.png", API), false);
  assert.equal(isProtectedMediaUrl("blob:https://localhost/1", API), false);
  assert.equal(isProtectedMediaUrl("data:image/png;base64,AAAA", API), false);
  assert.equal(isProtectedMediaUrl("", API), false);
  assert.equal(isProtectedMediaUrl(`${API}/x`, ""), false, "no configured origin, nothing is gated");
});

function fakeUrlApi() {
  const created = [];
  const revoked = [];
  return {
    created,
    revoked,
    createObjectURL: (blob) => { const url = `blob:test/${created.length + 1}`; created.push({ url, blob }); return url; },
    revokeObjectURL: (url) => { revoked.push(url); },
  };
}

const okFetch = (type = "image/png") => async () => ({ ok: true, status: 200, blob: async () => ({ type }) });

test("a protected load hands back a revocable object URL and revokes exactly once", async () => {
  const urlApi = fakeUrlApi();
  const result = await loadProtectedMedia(`${API}/media/v1/o/a`, { fetchImpl: okFetch(), urlApi });
  assert.equal(result.url, "blob:test/1");
  result.revoke();
  result.revoke();
  assert.deepEqual(urlApi.revoked, ["blob:test/1"]);
});

test("a refused byte route and a mislabelled object both fail closed, holding nothing", async () => {
  const urlApi = fakeUrlApi();
  await assert.rejects(
    loadProtectedMedia(`${API}/media/v1/o/a`, { fetchImpl: async () => ({ ok: false, status: 403 }), urlApi }),
    (error) => error.status === 403,
  );
  await assert.rejects(
    loadProtectedMedia(`${API}/media/v1/o/a`, { fetchImpl: okFetch("text/html"), urlApi }),
    TypeError,
  );
  await assert.rejects(loadProtectedMedia("http://insecure.test/a", { fetchImpl: okFetch(), urlApi }), TypeError);
  assert.equal(urlApi.created.length, 0);
});

test("the controller releases what it holds on the next request and on release()", async () => {
  const urlApi = fakeUrlApi();
  const load = (source, options) => loadProtectedMedia(source, { ...options, fetchImpl: okFetch(), urlApi });
  const controller = createProtectedMediaController({ load });
  assert.equal(await controller.request(`${API}/media/v1/o/a`), "blob:test/1");
  assert.equal(controller.holding, true);
  assert.equal(await controller.request(`${API}/media/v1/o/b`), "blob:test/2");
  assert.deepEqual(urlApi.revoked, ["blob:test/1"], "the previous picture is released before the next is held");
  controller.release();
  assert.equal(controller.holding, false);
  assert.deepEqual(urlApi.revoked, ["blob:test/1", "blob:test/2"]);
});

test("an account change revokes every held blob and drops a late response from the old account", async () => {
  const urlApi = fakeUrlApi();
  const boundary = createSessionBoundary();
  let resolveSlow;
  const slow = new Promise((resolve) => { resolveSlow = resolve; });
  const load = async (source, options) => {
    if (source.endsWith("/slow")) { await slow; }
    return loadProtectedMedia(source, { ...options, fetchImpl: okFetch(), urlApi });
  };
  const held = createProtectedMediaController({ load, boundary });
  const pending = createProtectedMediaController({ load, boundary });
  assert.equal(await held.request(`${API}/media/v1/o/held`), "blob:test/1");
  const late = pending.request(`${API}/media/v1/o/slow`);

  boundary.reset("other-account");
  assert.deepEqual(urlApi.revoked, ["blob:test/1"], "the held picture is gone the moment the account changes");
  assert.equal(held.holding, false);

  resolveSlow();
  assert.equal(await late, null, "the old account's late bytes are never handed to the UI");
  assert.deepEqual(urlApi.revoked, ["blob:test/1", "blob:test/2"], "…and are revoked, not leaked");
  assert.equal(pending.holding, false);
});

test("release() aborts the in-flight fetch", async () => {
  let observed = null;
  const load = async (source, { signal }) => {
    observed = signal;
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (signal.aborted) { const error = new Error("aborted"); error.name = "AbortError"; throw error; }
    return { url: "blob:test/x", revoke() {} };
  };
  const controller = createProtectedMediaController({ load });
  const request = controller.request(`${API}/media/v1/o/a`);
  controller.release();
  assert.equal(observed.aborted, true);
  assert.equal(await request, null, "a released request resolves to nothing rather than throwing into the UI");
});

// ─── One fetch per URL, shared by every consumer (PERF-1, Phase 8B) ──────────
// On the phones one avatar was fetched in bursts of 25 identical requests: a
// profile renders the owner's picture once per timeline row, and each mounted
// image fetched its own copy and discarded it on unmount.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function countingLoad() {
  const calls = [];
  let revoked = 0;
  const load = (source, { signal } = {}) => {
    calls.push({ source, signal });
    return new Promise((resolve, reject) => {
      const done = () => resolve({ url: `blob:test/${calls.length}`, revoke: () => { revoked += 1; } });
      if (String(source).includes("fail")) { setTimeout(() => reject(Object.assign(new Error("nope"), { status: 404 })), 1); return; }
      setTimeout(done, 5);
      signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    });
  };
  return { load, calls, revoked: () => revoked };
}

test("twenty-five consumers of one URL share one fetch and one object URL", async () => {
  const counter = countingLoad();
  const shared = createSharedProtectedMediaLoader({ load: counter.load, graceMs: 20 });
  const results = await Promise.all(Array.from({ length: 25 }, () => shared(`${API}/media/v1/o/avatar.jpg`)));
  assert.equal(counter.calls.length, 1);
  assert.equal(new Set(results.map((r) => r.url)).size, 1);
  results.forEach((r) => r.revoke());
  assert.equal(counter.revoked(), 0, "nothing is revoked inside the grace period");
  await sleep(40);
  assert.equal(counter.revoked(), 1, "the bytes go once the last holder has been gone for the grace period");
});

test("a remount inside the grace period reuses the bytes; after it, they are fetched again", async () => {
  const counter = countingLoad();
  const shared = createSharedProtectedMediaLoader({ load: counter.load, graceMs: 30 });
  const first = await shared(`${API}/media/v1/o/bg.jpg`);
  first.revoke();
  const again = await shared(`${API}/media/v1/o/bg.jpg`);
  assert.equal(counter.calls.length, 1);
  again.revoke();
  await sleep(60);
  await shared(`${API}/media/v1/o/bg.jpg`);
  assert.equal(counter.calls.length, 2);
});

test("a failure is not cached, so a retry fetches again", async () => {
  const counter = countingLoad();
  const shared = createSharedProtectedMediaLoader({ load: counter.load, graceMs: 30 });
  await assert.rejects(shared(`${API}/media/v1/o/fail.jpg`));
  await assert.rejects(shared(`${API}/media/v1/o/fail.jpg`));
  assert.equal(counter.calls.length, 2);
});

test("one consumer giving up does not cancel the fetch the others still wait for", async () => {
  const counter = countingLoad();
  const shared = createSharedProtectedMediaLoader({ load: counter.load, graceMs: 30 });
  const leaving = new AbortController();
  const gone = shared(`${API}/media/v1/o/a.jpg`, { signal: leaving.signal });
  const staying = shared(`${API}/media/v1/o/a.jpg`);
  leaving.abort();
  await assert.rejects(gone, { name: "AbortError" });
  const kept = await staying;
  assert.match(kept.url, /^blob:test\//);
  assert.equal(counter.calls.length, 1);
});

test("an account change drops every shared object at once", async () => {
  const counter = countingLoad();
  const boundary = createSessionBoundary();
  const shared = createSharedProtectedMediaLoader({ load: counter.load, boundary, graceMs: 60_000 });
  const held = await shared(`${API}/media/v1/o/a.jpg`);
  held.revoke();
  boundary.reset();
  await sleep(0); // revocation runs as soon as the load's promise settles
  assert.equal(counter.revoked(), 1, "no grace across accounts");
  await shared(`${API}/media/v1/o/a.jpg`);
  assert.equal(counter.calls.length, 2);
});
