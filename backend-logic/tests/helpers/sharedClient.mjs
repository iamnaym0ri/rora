// THE SHARED CLIENT, RUN IN NODE -- the plain (non-React) modules the phones
// install, taken verbatim from a git commit, one independent copy per simulated
// device, talking to a real server over HTTP and the real SSE stream.
//
//   const client = await loadSharedClient({ commit: "b56eb442" });
//   const phone = client.device("A1", { base, userId });
//   await phone.login();
//   const { adapter, ownReadEcho, coalescedRuns, threadLoadOrder } = phone.modules;
//
// Each device has:
//   - its own module instances (sharedClientLoader.mjs), so its realtime client
//     holds its own stream, handler map and subscription state;
//   - a cookie jar and an axios instance, standing in for `axios.jsx`;
//   - an EventSource that reads the real `/rora/realtime/v1/stream` with the
//     device's cookie and hands every frame to the client through a gate the
//     proof can close: frames can be held, released in a chosen order, or the
//     stream dropped (the client then reconnects exactly as it would);
//   - request gates: one matching request can be parked before it is sent or
//     its answer parked before the caller sees it.
// Every request and frame is recorded in `phone.trace`.

import axiosModule from "axios";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { register } from "node:module";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const axios = axiosModule.default || axiosModule;

export const SHARED_CLIENT_FILES = Object.freeze([
  "rora-frontend/src/platform/ownReadEcho.js",
  "rora-frontend/src/platform/coalescedRuns.js",
  "rora-frontend/src/platform/threadLoadOrder.js",
  "rora-frontend/src/main/lib/roraRealtimeAdapter.js",
  "rora-frontend/src/main/lib/roraRealtimeClient.js",
  "rora-frontend/src/main/messages/lib/cursorUtils.js",
]);

let hooksRegistered = false;
const devices = new Map();

function gitShow(commit, file) {
  return execFileSync("git", ["show", `${commit}:${file}`], { encoding: "utf8", maxBuffer: 16 << 20 });
}
function gitBlob(commit, file) {
  return execFileSync("git", ["rev-parse", `${commit}:${file}`], { encoding: "utf8" }).trim();
}

/** Copy the client files of `commit` (with optional per-file overrides) into a fresh directory. */
export function extractSharedClient({ commit, overrides = {}, label = commit }) {
  const dir = mkdtempSync(path.join(os.tmpdir(), `rora-shared-client-${String(label).replace(/[^a-z0-9]+/gi, "-")}-`));
  writeFileSync(path.join(dir, "package.json"), JSON.stringify({ type: "module" }));
  const files = {};
  for (const file of SHARED_CLIENT_FILES) {
    const target = path.join(dir, file);
    mkdirSync(path.dirname(target), { recursive: true });
    if (overrides[file] != null) {
      writeFileSync(target, overrides[file]);
      files[file] = { source: "override" };
    } else {
      writeFileSync(target, gitShow(commit, file));
      files[file] = { source: commit, blob: gitBlob(commit, file) };
    }
  }
  return { dir, commit, files };
}

function ensureHooks() {
  if (hooksRegistered) return;
  register(new URL("./sharedClientLoader.mjs", import.meta.url));
  hooksRegistered = true;
  globalThis.window ??= globalThis;
  globalThis.__roraSharedClient = {
    env: (name) => devices.get(name)?.env || {},
    axios: (name) => devices.get(name)?.http,
  };
  globalThis.EventSource = DeviceEventSource;
}

function parseSetCookie(jar, headers) {
  const lines = headers?.["set-cookie"] || [];
  for (const line of Array.isArray(lines) ? lines : [lines]) {
    const [pair, ...attributes] = String(line).split(";").map((part) => part.trim());
    const at = pair.indexOf("=");
    const name = pair.slice(0, at); const value = pair.slice(at + 1);
    const expired = !value || attributes.some((a) => /^max-age=0$/i.test(a) || (/^expires=/i.test(a) && Date.parse(a.slice(8)) < Date.now()));
    if (expired) jar.delete(name); else jar.set(name, value);
  }
}

/**
 * The browser's EventSource, for one device: a real streaming GET with the
 * device's cookie. The device URL's host names the device
 * (`http://device-<name>.test`), which is what `VITE_BACKEND_URL` is set to.
 */
class DeviceEventSource {
  constructor(url) {
    const parsed = new URL(url);
    const name = decodeURIComponent(parsed.hostname.replace(/^device-/, "").replace(/\.test$/, ""));
    this.device = devices.get(name);
    if (!this.device) throw new Error(`no device for ${url}`);
    this.url = `${this.device.base}${parsed.pathname}${parsed.search}`;
    this.listeners = new Map();
    this.onerror = null;
    this.readyState = 0;
    this.controller = new AbortController();
    this.device.streams.push(this);
    void this.#run();
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  close() {
    if (this.readyState === 2) return;
    this.readyState = 2;
    this.controller.abort();
  }
  /** Deliver one parsed frame to the client (called by the device's frame gate). */
  dispatch(type, data) {
    if (this.readyState === 2) return;
    for (const fn of [...(this.listeners.get(type) || [])]) fn({ type, data });
  }
  fail() {
    if (this.readyState === 2) return;
    this.readyState = 2;
    this.controller.abort();
    this.device.record({ kind: "stream_error" });
    this.onerror?.({ type: "error" });
  }
  async #run() {
    try {
      const res = await fetch(this.url, { headers: { cookie: this.device.cookie(), accept: "text/event-stream" }, signal: this.controller.signal });
      if (!res.ok || !res.body) throw new Error(`stream answered ${res.status}`);
      this.readyState = 1;
      const decoder = new TextDecoder();
      let buffer = "";
      for await (const chunk of res.body) {
        buffer += decoder.decode(chunk, { stream: true });
        let end;
        while ((end = buffer.indexOf("\n\n")) >= 0) {
          const block = buffer.slice(0, end); buffer = buffer.slice(end + 2);
          let type = "message"; const data = [];
          for (const line of block.split("\n")) {
            if (line.startsWith("event: ")) type = line.slice(7);
            else if (line.startsWith("data: ")) data.push(line.slice(6));
          }
          this.device.frameIn(this, type, data.join("\n"));
        }
      }
      // The server ended the stream (lifetime, drain, session end).
      this.fail();
    } catch (error) {
      if (this.readyState !== 2) this.fail();
    }
  }
}

function createDevice(name, { base, userId, client }) {
  const jar = new Map();
  const trace = [];
  const t0 = Date.now();
  const record = (entry) => { trace.push({ t: Date.now() - t0, ...entry }); };
  const requestGates = [];
  const everyGate = [];
  const frameState = { holding: false, held: [] };
  let inFlight = 0;

  const http = axios.create({ baseURL: base, timeout: 12_000 });
  const takeGate = (config, phase) => {
    const method = String(config.method || "get").toUpperCase();
    const url = `${config.url}${config.params ? `?${new URLSearchParams(config.params)}` : ""}`;
    const at = requestGates.findIndex((g) => g.phase === phase && g.method === method && g.url.test(url));
    return at < 0 ? null : requestGates.splice(at, 1)[0];
  };
  http.interceptors.request.use(async (config) => {
    inFlight += 1;
    config.headers = config.headers || {};
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) config.headers.cookie = cookie;
    config.__responseGate = takeGate(config, "response");
    const gateBefore = takeGate(config, "request");
    record({ kind: "request", method: String(config.method).toUpperCase(), url: config.url, params: config.params || null, held: Boolean(gateBefore) });
    if (gateBefore) { gateBefore.signal(); await gateBefore.released; record({ kind: "request_released", url: config.url }); }
    return config;
  });
  http.interceptors.response.use(async (response) => {
    parseSetCookie(jar, response.headers);
    const g = response.config.__responseGate;
    if (g) { record({ kind: "answer_held", url: response.config.url }); g.signal(); await g.released; }
    if (g?.fail) {
      // The server answered, but the answer never reaches the phone (a reset
      // connection): the caller sees a network error with no response.
      inFlight -= 1;
      record({ kind: "answer_lost", url: response.config.url, status: response.status });
      throw Object.assign(new Error("socket hang up"), { code: "ECONNRESET", config: response.config, isAxiosError: true });
    }
    inFlight -= 1;
    record({ kind: "answer", url: response.config.url, status: response.status });
    return response;
  }, async (error) => {
    const g = error?.config?.__responseGate;
    if (g) { g.signal(); await g.released; }
    inFlight -= 1;
    record({ kind: "answer_error", url: error?.config?.url, status: error?.response?.status ?? null });
    throw error;
  });

  const device = {
    name, base, userId, jar, http, trace, record, client,
    env: { VITE_RORA_REALTIME: "1", VITE_BACKEND_URL: `http://device-${encodeURIComponent(name)}.test` },
    streams: [],
    cookie: () => [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
    inFlight: () => inFlight,
    async login() {
      const res = await http.post("/test/login", { userId });
      if (res.status !== 200) throw new Error(`login failed for ${name}`);
    },
    /** Park the next matching request before it is sent ("request") or its answer ("response"). */
    hold({ method, url, phase = "request", fail = false }) {
      const g = { fail };
      g.entered = new Promise((done) => { g.signal = done; });
      g.released = new Promise((done) => { g.release = done; });
      requestGates.push({ ...g, method: method.toUpperCase(), url, phase });
      everyGate.push(g);
      return g;
    },
    pendingGates: () => requestGates.length,
    /** End of a case: unclaimed gates are dropped and every parked request goes on. */
    releaseAll() { requestGates.length = 0; for (const g of everyGate) g.release(); },
    frameIn(source, type, data) {
      let parsed = null;
      try { parsed = JSON.parse(data || "{}"); } catch { parsed = null; }
      const frame = { source, type, data, topic: parsed?.topic ?? null, event: parsed?.event ?? null, reason: parsed?.reason ?? null };
      if (type === "hb") return source.dispatch(type, data);
      if (frameState.holding && type !== "ready") {
        frameState.held.push(frame);
        record({ kind: "frame_held", type, event: frame.event, reason: frame.reason });
        return undefined;
      }
      return device.deliver(frame);
    },
    deliver(frame) {
      record({ kind: "frame", type: frame.type, event: frame.event, topic: frame.topic, reason: frame.reason });
      frame.source.dispatch(frame.type, frame.data);
    },
    /** From now on, frames (except the stream's `ready`) wait in `held` until released. */
    holdFrames() { frameState.holding = true; },
    heldFrames: () => [...frameState.held],
    /** Deliver held frames: all in arrival order, or the ones `pick` selects, in `pick`'s order. */
    releaseFrames(pick = null) {
      const chosen = pick ? pick([...frameState.held]) : [...frameState.held];
      for (const frame of chosen) {
        const at = frameState.held.indexOf(frame);
        if (at >= 0) frameState.held.splice(at, 1);
        device.deliver(frame);
      }
      return chosen.length;
    },
    /** Drop held frames without delivering them (a lost doorbell). */
    discardFrames(pick = null) {
      const chosen = pick ? pick([...frameState.held]) : [...frameState.held];
      for (const frame of chosen) {
        const at = frameState.held.indexOf(frame);
        if (at >= 0) frameState.held.splice(at, 1);
        record({ kind: "frame_discarded", type: frame.type, event: frame.event });
      }
      return chosen.length;
    },
    passFrames() { frameState.holding = false; return device.releaseFrames(); },
    /** A frame the server would send, delivered on the live stream (e.g. the hub's slow-client resync). */
    inject(type, payload) {
      const source = device.streams.find((s) => s.readyState === 1);
      if (!source) throw new Error(`${name}: no live stream to inject into`);
      device.deliver({ source, type, data: JSON.stringify(payload), topic: payload?.topic ?? null, event: payload?.event ?? null, reason: payload?.reason ?? null, injected: true });
    },
    /** The connection dies under the client (a network change). */
    dropStream() {
      const live = device.streams.filter((s) => s.readyState !== 2);
      for (const stream of live) stream.fail();
      return live.length;
    },
    liveStreams: () => device.streams.filter((s) => s.readyState === 1).length,
    modules: null,
  };
  return device;
}

/** Load a client build (a commit, plus optional file overrides) for any number of devices. */
export async function loadSharedClient({ commit, overrides = {}, label = commit }) {
  ensureHooks();
  const extracted = extractSharedClient({ commit, overrides, label });
  const fileUrl = (file, name) => `${pathToFileURL(path.join(extracted.dir, file)).href}?device=${encodeURIComponent(name)}`;
  return {
    ...extracted,
    async device(rawName, { base, userId }) {
      // A device's name is a host label in its URL, and hosts are case-insensitive.
      const name = String(rawName).toLowerCase();
      if (devices.has(name)) throw new Error(`device ${name} exists`);
      const device = createDevice(name, { base, userId, client: extracted });
      devices.set(name, device);
      device.modules = {
        adapter: await import(fileUrl("rora-frontend/src/main/lib/roraRealtimeAdapter.js", name)),
        realtimeClient: await import(fileUrl("rora-frontend/src/main/lib/roraRealtimeClient.js", name)),
        ownReadEcho: await import(fileUrl("rora-frontend/src/platform/ownReadEcho.js", name)),
        coalescedRuns: await import(fileUrl("rora-frontend/src/platform/coalescedRuns.js", name)),
        threadLoadOrder: await import(fileUrl("rora-frontend/src/platform/threadLoadOrder.js", name)),
        cursorUtils: await import(fileUrl("rora-frontend/src/main/messages/lib/cursorUtils.js", name)),
      };
      return device;
    },
  };
}

export function forgetDevices() {
  for (const device of devices.values()) {
    try { device.modules?.realtimeClient?.closeRealtime?.(); } catch { /* closing anyway */ }
    for (const stream of device.streams) { try { stream.close(); } catch { /* gone */ } }
  }
  devices.clear();
}
