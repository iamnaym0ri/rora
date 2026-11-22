import test from "node:test";
import assert from "node:assert/strict";
import { createSessionBoundary } from "./sessionBoundary.js";
import { createMemoryMediaBackend, createPersistentMediaCache } from "./persistentMediaCache.js";
import { installNativeImageRouting, isTransientMediaFailure, loadProtectedMedia, mediaFullyLoaded, readStoredVideo,
  STORED_VIDEO_MAX_BYTES, storeVideoAfterFullLoad } from "./nativeMedia.js";

// Refinement list 03 (owner, I3: no failure sticks, no shown picture is released; I4: small videos kept whole).

const PRIVATE = "private, max-age=86400, immutable";
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function store() {
  const boundary = createSessionBoundary();
  boundary.reset(28, { reason: "session_start" });
  return createPersistentMediaCache({ backend: createMemoryMediaBackend(), boundary, persistDelayMs: 0 });
}
const urlApi = { createObjectURL: () => "blob:kept", revokeObjectURL: () => {} };
const answer = (status, type, cacheControl, body, { length } = {}) => async () => ({
  ok: status >= 200 && status < 300, status,
  headers: { get: (name) => ({ "content-type": type, "cache-control": cacheControl, "content-length": length == null ? null : String(length) })[name.toLowerCase()] ?? null },
  body: { cancel: async () => {} },
  blob: async () => body,
});

test("a network failure, a session hiccup or a busy server is transient; a refusal of the object is not", () => {
  assert.equal(isTransientMediaFailure(new TypeError("Load failed")), true);
  for (const status of [401, 408, 429, 500, 502, 503]) assert.equal(isTransientMediaFailure(Object.assign(new Error("x"), { status })), true, String(status));
  for (const status of [403, 404, 410]) assert.equal(isTransientMediaFailure(Object.assign(new Error("x"), { status })), false, String(status));
  assert.equal(isTransientMediaFailure(new DOMException("Aborted", "AbortError")), false);
  assert.equal(isTransientMediaFailure(Object.assign(new TypeError("kind"), { definitive: true })), false);
});

test("only another media kind is remembered as the wrong kind; a generic answer is asked again", async () => {
  const cache = store();
  const url = "https://api.test/media/v1/o/pic";
  await assert.rejects(loadProtectedMedia(url, { store: cache, urlApi, fetchImpl: answer(200, "application/octet-stream", PRIVATE, new Blob([])) }), TypeError);
  await tick();
  assert.equal(await cache.get(url), null, "an unlabelled answer is not remembered");
  let asked = 0;
  const later = async (...args) => { asked += 1; return answer(200, "image/png", PRIVATE, new Blob([new Uint8Array(4)], { type: "image/png" }))(...args); };
  const result = await loadProtectedMedia(url, { store: cache, urlApi, fetchImpl: later });
  assert.equal(asked, 1);
  assert.equal(result.url, "blob:kept", "the picture shows once the server answers it properly");
  const video = "https://api.test/media/v1/o/clip";
  await assert.rejects(loadProtectedMedia(video, { store: cache, urlApi, fetchImpl: answer(200, "video/mp4", PRIVATE, new Blob([])) }), TypeError);
  await tick();
  assert.equal((await cache.get(video))?.negative, true, "a video asked for as a picture is still remembered");
});

function imageWindow({ shownUrls = new Set() } = {}) {
  const assigned = [];
  class Element { setAttribute(name, value) { assigned.push(["attr", name, value]); } }
  class HTMLImageElement extends Element {}
  Object.defineProperty(HTMLImageElement.prototype, "src", { configurable: true, get() { return this._src; }, set(value) { this._src = value; assigned.push(["prop", value]); } });
  const document = { querySelector: (selector) => {
    const match = /img\[src="(.*)"\]/.exec(selector);
    return match && shownUrls.has(match[1].replace(/\\(.)/g, "$1")) ? {} : null;
  } };
  return { win: { HTMLImageElement, Element, document, setTimeout }, assigned, HTMLImageElement, shownUrls };
}

test("plain <img> routing never releases a picture still on screen, and tries a failure once more", async () => {
  const { win, assigned, HTMLImageElement, shownUrls } = imageWindow();
  const released = [];
  let failNext = 1;
  const installed = installNativeImageRouting({ win, maxHeld: 2, retryMs: 1,
    load: async (source) => {
      if (source.endsWith("/flaky") && failNext > 0) { failNext -= 1; throw new TypeError("Load failed"); }
      return { url: `blob:${source.split("/").pop()}`, revoke: () => released.push(source) };
    },
    toSource: (value) => (String(value).startsWith("https://api.test/") ? String(value) : null) });
  assert.equal(installed, true);
  for (const name of ["a", "b"]) { new HTMLImageElement().src = `https://api.test/m/${name}`; }
  await tick();
  shownUrls.add("blob:a");
  new HTMLImageElement().src = "https://api.test/m/c";
  await tick();
  assert.deepEqual(released, ["https://api.test/m/b"], "the oldest not on screen goes; the shown one stays");
  const flaky = new HTMLImageElement();
  flaky.src = "https://api.test/m/flaky";
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(assigned.filter(([, value]) => String(value).includes("flaky")).at(-1), ["prop", "blob:flaky"], "the retry shows it");
});

test("a small immutable video is kept after its full load and then read with no request; a large one streams", async () => {
  const cache = store();
  const url = "https://api.test/media/v1/o/dm-video";
  assert.equal(await readStoredVideo(url, { store: cache, urlApi }), null, "nothing kept yet: it streams");
  const clip = new Blob([new Uint8Array(4096)], { type: "video/mp4" });
  let fetched = 0;
  const fetchImpl = async (...args) => { fetched += 1; return answer(200, "video/mp4", PRIVATE, clip, { length: 4096 })(...args); };
  assert.equal(await storeVideoAfterFullLoad(url, { store: cache, fetchImpl }), true);
  assert.equal(await storeVideoAfterFullLoad(url, { store: cache, fetchImpl }), true);
  assert.equal(fetched, 1, "once");
  const kept = await readStoredVideo(url, { store: cache, urlApi });
  assert.equal(kept.url, "blob:kept");
  const big = "https://api.test/media/v1/o/big-video";
  assert.equal(await storeVideoAfterFullLoad(big, { store: cache, fetchImpl: answer(200, "video/mp4", PRIVATE, clip, { length: STORED_VIDEO_MAX_BYTES + 1 }) }), false);
  const live = "https://api.test/media/v1/o/no-store-video";
  assert.equal(await storeVideoAfterFullLoad(live, { store: cache, fetchImpl: answer(200, "video/mp4", "private, no-store", clip, { length: 4096 }) }), false);
  assert.equal(await readStoredVideo(big, { store: cache, urlApi }), null);
});

test("a video counts as fully loaded when buffered end to end, or played to its end", () => {
  const ranges = (pairs) => ({ length: pairs.length, start: (i) => pairs[i][0], end: (i) => pairs[i][1] });
  assert.equal(mediaFullyLoaded({ duration: 10, buffered: ranges([[0, 10]]) }), true);
  assert.equal(mediaFullyLoaded({ duration: 10, buffered: ranges([[0, 4]]) }), false);
  assert.equal(mediaFullyLoaded({ duration: 10, ended: true, buffered: ranges([]) }), true);
  assert.equal(mediaFullyLoaded({ duration: NaN, buffered: ranges([[0, 1]]) }), false);
});
