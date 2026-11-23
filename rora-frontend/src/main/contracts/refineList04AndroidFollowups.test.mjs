// Refinement list 04 follow-ups (coordinator #2615), android.
// Run: node --test src/main/contracts/refineList04AndroidFollowups.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cachedGet, createResourceCache, readThrough, sameEtag } from "../../platform/resourceCache.js";
import { createSessionBoundary } from "../../platform/sessionBoundary.js";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");

function memoryStorage() {
  const map = new Map();
  return { get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null, getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); }, removeItem: (k) => { map.delete(k); } };
}

// ─── 1: thread list and Look Into preflighted on every read ──────────────────────────────────────────────────────
// Cause (A16, in-page A/B on one URL, 4 s apart): an If-None-Match set by script makes the request a cache validation,
// and the WebView then skips its preflight cache (3 of 3 preflighted). Without it, 1 of 3; the WebView's HTTP cache
// sent its own If-None-Match and the wire answered 304 every time, its kept body handed to script as a 200.

test("1: a revalidated read carries no validator of its own; the same tag is an unchanged answer", async () => {
  const calls = [];
  let reply = { status: 200, data: { threads: [{ id: 2 }] }, headers: { etag: '"t1"' } };
  const request = { get: async (url, config) => { calls.push({ url, config }); return reply; } };
  assert.deepEqual(await cachedGet(request, "/rora/main/messages/threads", { etag: '"t1"' }), { status: 304 });
  assert.equal(calls[0].config.headers, undefined, "no If-None-Match from script");
  assert.deepEqual(await cachedGet(request, "/rora/main/messages/threads", { etag: 'W/"t1"' }), { status: 304 }, "weak comparison");
  reply = { status: 200, data: { threads: [] }, headers: { etag: '"t2"' } };
  assert.deepEqual(await cachedGet(request, "/rora/main/messages/threads", { etag: '"t1"' }), { status: 200, data: { threads: [] }, etag: '"t2"' });
  reply = { status: 200, data: { ok: 1 }, headers: {} };
  assert.deepEqual(await cachedGet(request, "/rora/main/settings", { etag: '"t1"' }), { status: 200, data: { ok: 1 }, etag: null }, "no tag: a new answer");
  // A fetch-style Headers object.
  reply = { status: 200, data: { ok: 2 }, headers: { get: (name) => (name === "etag" ? '"t3"' : null) } };
  assert.deepEqual(await cachedGet(request, "/rora/main/settings", { etag: '"t3"' }), { status: 304 });
  // Every request: the same URL and the same header names (the per-request X-Request-ID value is not part of the key).
  assert.ok(calls.every((c) => c.config.params === undefined && c.config.headers === undefined));
  assert.equal(sameEtag('"a"', '"a"'), true);
  assert.equal(sameEtag('W/"a"', '"a"'), true);
  assert.equal(sameEtag('"a"', '"b"'), false);
  assert.equal(sameEtag(null, '"a"'), false);
  assert.equal(sameEtag('"a"', ""), false);
});

test("1: the thread list keeps its object on an unchanged answer, takes a changed one, and the freshness window holds", async () => {
  const cache = createResourceCache({ storage: memoryStorage(), boundary: createSessionBoundary() });
  const calls = [];
  let reply = { status: 200, data: { threads: [{ id: 2 }] }, headers: { etag: '"t1"' } };
  const request = { get: async (url, config) => { calls.push(config); return reply; } };
  let t = 1_000_000;
  const now = () => t;
  const first = await readThrough(request, "28", "messages.threads", "/rora/main/messages/threads", { cache, now });
  const kept = cache.data("28", "messages.threads");
  assert.deepEqual(first, { threads: [{ id: 2 }] });
  // The WebView cache's 304: its kept body (a new object) with the same tag.
  reply = { status: 200, data: { threads: [{ id: 2 }] }, headers: { etag: '"t1"' } };
  t += 60_000;
  const again = await readThrough(request, "28", "messages.threads", "/rora/main/messages/threads", { cache, now });
  assert.equal(again, kept, "the kept object itself (no re-render)");
  assert.equal(cache.peek("28", "messages.threads").etag, '"t1"');
  // A timed reader inside the 75 s island window: no request.
  const before = calls.length;
  await readThrough(request, "28", "messages.threads", "/rora/main/messages/threads", { cache, now, freshMs: 75_000 });
  assert.equal(calls.length, before);
  // A change: the new body and tag are kept.
  reply = { status: 200, data: { threads: [{ id: 2 }, { id: 3 }] }, headers: { etag: '"t2"' } };
  t += 60_000;
  const changed = await readThrough(request, "28", "messages.threads", "/rora/main/messages/threads", { cache, now });
  assert.deepEqual(changed, { threads: [{ id: 2 }, { id: 3 }] });
  assert.equal(cache.peek("28", "messages.threads").etag, '"t2"');
  assert.ok(calls.every((c) => c.headers === undefined), "never a script validator");
});

test("1: no app source sets If-None-Match itself", () => {
  const src = fileURLToPath(new URL("../../", import.meta.url));
  const hits = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) { if (name !== "node_modules") walk(full); continue; }
      if (!/\.(jsx?|mjs)$/.test(name) || /\.test\.mjs$/.test(name)) continue;
      const text = readFileSync(full, "utf8");
      if (/["']If-None-Match["']\s*:/i.test(text) || /setRequestHeader\(\s*["']If-None-Match/i.test(text)) hits.push(path.relative(src, full));
    }
  };
  walk(src);
  assert.deepEqual(hits, []);
  // The server's answers stay storable and must be revalidated: the WebView cache depends on it.
  assert.match(read("../../../../backend-logic/middlewares/revalidatedJson.js"), /export const REVALIDATED_JSON_CACHE = "private, no-cache";/);
});

// ─── 3: Android keeps a shown video only off mobile data ─────────────────────────────────────────────────────────

const videoElement = ({ duration = 16.07, buffered = [[0, 0.5]], readyState = 4, ended = false } = {}) => ({
  duration, readyState, ended,
  buffered: { length: buffered.length, start: (i) => buffered[i][0], end: (i) => buffered[i][1] },
});
const wifi = { type: "wifi", saveData: false };
const cellular = { type: "cellular", saveData: false };

test("3: kept once shown only on wifi or ethernet, or an unknown type with Save-Data off", async () => {
  const { keepsShownVideos } = await import("../../platform/nativeMedia.js");
  assert.equal(keepsShownVideos(wifi), true);
  assert.equal(keepsShownVideos({ type: "ethernet", saveData: false }), true);
  assert.equal(keepsShownVideos(cellular), false, "mobile data");
  assert.equal(keepsShownVideos({ type: "wifi", saveData: true }), false, "Save-Data on, even on wifi");
  assert.equal(keepsShownVideos({ type: "unknown", saveData: false }), true, "unknown type, Save-Data off");
  assert.equal(keepsShownVideos({ saveData: false }), true, "no type, Save-Data off");
  assert.equal(keepsShownVideos({ type: "unknown", saveData: true }), false, "unknown type, Save-Data on");
  assert.equal(keepsShownVideos({ type: "unknown" }), false, "unknown type, Save-Data not known to be off");
  for (const type of ["bluetooth", "wimax", "none", "other", "mixed"]) assert.equal(keepsShownVideos({ type, saveData: false }), false, type);
  assert.equal(keepsShownVideos(null), false, "no connection information");
});

test("3: both paths: on wifi a shown video is kept at once; on mobile data or Save-Data only after a full load", async () => {
  const { videoKeepNow } = await import("../../platform/nativeMedia.js");
  const shown = videoElement();
  const full = videoElement({ buffered: [[0, 16.07]] });
  // Android, wifi.
  assert.equal(videoKeepNow(shown, { android: true, onScreen: true, connection: wifi }), "shown");
  assert.equal(videoKeepNow(shown, { android: true, onScreen: false, connection: wifi }), null, "not while off screen");
  // Android, mobile data or Save-Data: as iOS.
  for (const connection of [cellular, { type: "wifi", saveData: true }, { type: "unknown", saveData: true }]) {
    assert.equal(videoKeepNow(shown, { android: true, onScreen: true, connection }), null, JSON.stringify(connection));
    assert.equal(videoKeepNow(full, { android: true, onScreen: true, connection }), "full", "a full load still keeps it");
    assert.equal(videoKeepNow(videoElement({ ended: true }), { android: true, onScreen: true, connection }), "full");
  }
  // iOS (not android): unchanged, whatever the connection.
  assert.equal(videoKeepNow(shown, { android: false, onScreen: true, connection: wifi }), null);
  assert.equal(videoKeepNow(full, { android: false, connection: wifi }), "full");
});

test("3: a shown video waiting its turn is not fetched once the connection went onto mobile data", async () => {
  const { keepShownVideo } = await import("../../platform/nativeMedia.js");
  const kept = new Map();
  const store = { get: async (url) => kept.get(url) || null, put: async (url, blob) => { kept.set(url, { blob }); return true; } };
  const fetched = [];
  const connection = { type: "wifi", saveData: false };
  const fetchImpl = async (url) => {
    fetched.push(url);
    await new Promise((r) => setTimeout(r, 5));
    connection.type = "cellular"; // left the wifi while the first one downloaded
    return {
      ok: true, status: 200, body: { cancel: async () => {} },
      headers: { get: (name) => ({ "cache-control": "private, max-age=86400, immutable", "content-type": "video/mp4", "content-length": "674398" })[name] },
      blob: async () => ({ size: 674398, type: "video/mp4" }),
    };
  };
  const urls = ["https://api.test/media/v1/o/f3a.t.mp4", "https://api.test/media/v1/o/f3b.t.mp4"];
  const results = await Promise.all(urls.map((url) => keepShownVideo(url, { store, fetchImpl, connection })));
  assert.deepEqual(results, [true, false]);
  assert.deepEqual(fetched, [urls[0]], "the second never downloaded on mobile data");
  assert.equal(await keepShownVideo("https://api.test/media/v1/o/f3c.t.mp4", { store, fetchImpl, connection: cellular }), false);
  assert.equal(fetched.length, 1);
  // With no connection information (node has no navigator.connection): not kept once shown.
  assert.equal(await keepShownVideo("https://api.test/media/v1/o/f3d.t.mp4", { store, fetchImpl }), false);
  assert.equal(fetched.length, 1);
});

test("3: ProtectedVideo asks videoKeepNow; a shown keep refused for mobile data leaves the full-load keep open", () => {
  const video = read("../../components/media/ProtectedVideo.jsx");
  assert.match(video, /const keepShown = keepWhenShown && isNativeAndroidMedia\(\);/);
  assert.match(video, /const keep = videoKeepNow\(node, \{ android: keepShown, onScreen \}\);/);
  assert.match(video, /if \(keep === "full"\) \{ void storeVideoAfterFullLoad\(streamingSource\); return; \}/);
  assert.match(video, /void keepShownVideo\(streamingSource\)\.then\(\(kept\) => \{ if \(!kept && !keepsShownVideos\(\)\) asked = false; \}\);/);
  assert.match(read("../../platform/nativeMedia.js"), /export function keepsShownVideos\(connection = globalThis\.navigator\?\.connection\) \{/);
});
