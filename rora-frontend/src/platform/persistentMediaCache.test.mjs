import test from "node:test";
import assert from "node:assert/strict";
import { cacheLifetimeMs, createMemoryMediaBackend, createPersistentMediaCache, PRIVATE_MAX_MS, PUBLIC_MAX_MS } from "./persistentMediaCache.js";
import { createSessionBoundary } from "./sessionBoundary.js";
import { installNativeImageRouting, loadProtectedMedia } from "./nativeMedia.js";

// List 02 follow-up (owner, 22 Nov 2026): the app keeps the media it has seen, per account, across launches.

const PUBLIC = "public, max-age=604800, s-maxage=3600, immutable";
const PRIVATE = "private, max-age=86400, immutable";
const blob = (size, type = "image/jpeg") => new Blob([new Uint8Array(size)], { type });

function setup({ maxBytes = 1000, account = 28 } = {}) {
  let clock = 1_000_000;
  const boundary = createSessionBoundary();
  if (account != null) boundary.reset(account, { reason: "session_start" });
  const backend = createMemoryMediaBackend();
  const cache = createPersistentMediaCache({ backend, boundary, maxBytes, now: () => clock, persistDelayMs: 0 });
  return { cache, backend, boundary, advance: (ms) => { clock += ms; } };
}

test("only an immutable answer with a max-age is kept, capped at 1 day private and 7 days public", () => {
  assert.equal(cacheLifetimeMs(PUBLIC), PUBLIC_MAX_MS);
  assert.equal(cacheLifetimeMs(PRIVATE), PRIVATE_MAX_MS);
  assert.equal(cacheLifetimeMs("private, max-age=31536000, immutable"), PRIVATE_MAX_MS);
  assert.equal(cacheLifetimeMs("public, max-age=60, immutable"), 60_000);
  assert.equal(cacheLifetimeMs("private, no-cache"), 0);
  assert.equal(cacheLifetimeMs("no-store"), 0);
  assert.equal(cacheLifetimeMs("max-age=600"), 0, "not immutable");
  assert.equal(cacheLifetimeMs("immutable, no-store, max-age=600"), 0);
  assert.equal(cacheLifetimeMs(""), 0);
});

test("a miss, then a hit, then expiry", async () => {
  const { cache, advance } = setup();
  assert.equal(await cache.get("https://api/m/a"), null, "miss");
  assert.equal(await cache.put("https://api/m/a", blob(100), { cacheControl: PRIVATE }), true);
  const hit = await cache.get("https://api/m/a");
  assert.equal(hit.blob.size, 100);
  assert.equal(hit.type, "image/jpeg");
  advance(PRIVATE_MAX_MS + 1);
  assert.equal(await cache.get("https://api/m/a"), null, "a private entry expires after a day");
  assert.equal(cache.usage().entries, 0);
});

test("no-store and plain answers are never stored", async () => {
  const { cache } = setup();
  assert.equal(await cache.put("https://api/m/a", blob(10), { cacheControl: "no-store" }), false);
  assert.equal(await cache.put("https://api/m/b", blob(10), { cacheControl: "private, max-age=600" }), false);
  assert.equal(cache.usage().entries, 0);
});

test("the bound evicts the least recently used first", async () => {
  const { cache, advance } = setup({ maxBytes: 1000 });
  await cache.put("https://api/m/1", blob(240), { cacheControl: PUBLIC }); advance(10);
  await cache.put("https://api/m/2", blob(240), { cacheControl: PUBLIC }); advance(10);
  await cache.put("https://api/m/3", blob(240), { cacheControl: PUBLIC }); advance(10);
  await cache.get("https://api/m/1"); advance(10); // 1 is now the most recent
  await cache.put("https://api/m/4", blob(240), { cacheControl: PUBLIC }); advance(10);
  await cache.put("https://api/m/5", blob(240), { cacheControl: PUBLIC });
  assert.equal(await cache.get("https://api/m/2"), null, "the least recently used went first");
  assert.ok(await cache.get("https://api/m/1"));
  assert.ok(await cache.get("https://api/m/5"));
  assert.ok(cache.usage().bytes <= 1000);
});

test("entries are per account, and logout or account removal clears that account only", async () => {
  const { cache, boundary, backend } = setup({ account: 28 });
  await cache.put("https://api/m/shared", blob(50), { cacheControl: PUBLIC });
  boundary.reset(30, { reason: "account_change" });
  assert.equal(await cache.get("https://api/m/shared"), null, "another account never reads 28's entry, even a public one");
  await cache.put("https://api/m/shared", blob(60), { cacheControl: PUBLIC });
  boundary.reset(28, { reason: "account_change" });
  assert.equal((await cache.get("https://api/m/shared")).blob.size, 50, "an account switch keeps each account's own");
  boundary.reset(null, { reason: "logout" });
  await cache.flush();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(cache.usage("28").entries, 0, "logout clears the account that left");
  assert.equal(cache.usage("30").entries, 1, "and only that account");
  assert.equal([...backend.bodies.keys()].filter((key) => key.startsWith("28|")).length, 0, "its bodies are deleted too");
  boundary.reset(30, { reason: "session_start" });
  boundary.reset(null, { reason: "account_missing" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(cache.usage().entries, 0, "an account going away clears it");
});

test("the index survives a relaunch (a new cache over the same storage)", async () => {
  const { cache, backend, boundary } = setup();
  await cache.put("https://api/m/a", blob(80), { cacheControl: PUBLIC });
  await cache.flush();
  const relaunched = createPersistentMediaCache({ backend, boundary, persistDelayMs: 0, now: () => 1_000_000 });
  assert.equal((await relaunched.get("https://api/m/a")).blob.size, 80);
});

test("the loader shows a kept answer with no request, stores an immutable one, and drops one refused with 404", async () => {
  const { cache } = setup({ maxBytes: 10_000 });
  const urlApi = { createObjectURL: () => "blob:x", revokeObjectURL: () => {} };
  let fetches = 0;
  const answer = (status, type, cacheControl, size = 30) => async () => {
    fetches += 1;
    return { ok: status < 400, status, headers: new Map([["cache-control", cacheControl], ["content-type", type]]),
      blob: async () => blob(size, type), body: { cancel: async () => {} } };
  };
  const url = "https://api.test/media/v1/o/a";
  await loadProtectedMedia(url, { store: cache, urlApi, fetchImpl: answer(200, "image/jpeg", PUBLIC) });
  await new Promise((resolve) => setImmediate(resolve));
  await loadProtectedMedia(url, { store: cache, urlApi, fetchImpl: answer(200, "image/jpeg", PUBLIC) });
  assert.equal(fetches, 1, "the second load came from the store");
  await cache.put("https://api.test/media/v1/o/gone", blob(30), { cacheControl: PUBLIC });
  // An expired or refused re-check: the server now says 404.
  await cache.drop("https://api.test/media/v1/o/gone");
  await assert.rejects(loadProtectedMedia("https://api.test/media/v1/o/gone", { store: cache, urlApi, fetchImpl: answer(404, "application/json", "no-store") }));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await cache.get("https://api.test/media/v1/o/gone"), null);
  // A video asked for as a picture: refused before its body is read, then refused again with no request.
  const video = "https://api.test/media/v1/o/v";
  await assert.rejects(loadProtectedMedia(video, { store: cache, urlApi, fetchImpl: answer(200, "video/mp4", PRIVATE, 5000) }), TypeError);
  await new Promise((resolve) => setImmediate(resolve));
  const before = fetches;
  await assert.rejects(loadProtectedMedia(video, { store: cache, urlApi, fetchImpl: answer(200, "video/mp4", PRIVATE, 5000) }), TypeError);
  assert.equal(fetches, before, "the known mismatch made no request");
  // no-store answers still load, and are never kept.
  await loadProtectedMedia("https://api.test/media/v1/o/live", { store: cache, urlApi, fetchImpl: answer(200, "image/png", "no-store") });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await cache.get("https://api.test/media/v1/o/live"), null);
});

test("plain <img> Rora media is routed through the loader before the browser sees it; anything else passes", async () => {
  const assigned = [];
  class Element { setAttribute(name, value) { assigned.push(["attr", name, value]); } }
  class HTMLImageElement extends Element {}
  Object.defineProperty(HTMLImageElement.prototype, "src", { configurable: true, get() { return this._src; }, set(value) { this._src = value; assigned.push(["prop", value]); } });
  const win = { HTMLImageElement, Element };
  const loads = [];
  const installed = installNativeImageRouting({ win,
    load: async (source) => { loads.push(source); return { url: `blob:${loads.length}`, revoke: () => {} }; },
    toSource: (value) => (String(value).startsWith("https://api.test/") ? String(value) : null) });
  assert.equal(installed, true);
  const img = new HTMLImageElement();
  img.setAttribute("src", "https://api.test/media/v1/o/pfp");
  assert.deepEqual(assigned, [], "the API URL never reaches the element");
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(assigned.at(-1), ["attr", "src", "blob:1"]);
  img.src = "/icons/static.png";
  assert.deepEqual(assigned.at(-1), ["prop", "/icons/static.png"], "bundled assets pass straight through");
  const other = new HTMLImageElement();
  other.src = "https://api.test/media/v1/o/pfp";
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(loads, ["https://api.test/media/v1/o/pfp"], "one load per URL, shared");
  assert.equal(installNativeImageRouting({ win, load: async () => ({}), toSource: () => null }), false, "installed once");
});
