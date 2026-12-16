// #3009 measurement preload: counts every fetch / pg / Redis call per incoming request. Local disposable stack only.
import { AsyncLocalStorage } from "node:async_hooks"; import http from "node:http"; import net from "node:net"; import { createRequire } from "node:module";
const WT = "/home/iamnaym0ri/rora-release-2219n/wt/backend-logic"; const req = createRequire(WT + "/package.json");
const als = new AsyncLocalStorage(); const recs = new Map(); const bg = [];
const ctl = { delay: 0, noBg: 0 };
const REST = process.env.WL_REST, allowed = new Set(process.env.WL_ALLOWED.split(","));
const now = () => performance.now(); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const note = (k, name) => { const s = als.getStore(); const c = { k, name, t0: now(), t1: null }; if (!s && k !== "redis") { const o = Error.stackTraceLimit; Error.stackTraceLimit = 60; const e = new Error(); Error.stackTraceLimit = o; c.st = (e.stack || "").split("\n").slice(1).map((l) => l.match(/backend-logic\/((?!node_modules|shared\/(db|boundedFetch|requestContext|observerReadRetry|supabaseAdmin))[^:)]+:\d+)/)?.[1]).filter(Boolean).slice(0, 4); } (s ? s.calls : bg).push(c); return c; };
// sockets: refuse anything that is not the disposable stack
const origConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...a) { const o = Array.isArray(a[0]) ? a[0][0] : a[0]; const h = typeof o === "object" ? (o?.path || o?.host || "localhost") : "localhost";
  if (!allowed.has(String(h)) ) { const e = new Error("egress refused"); console.error("EGRESS REFUSED", String(h).slice(0, 60)); process.nextTick(() => this.destroy(e)); return this; } return origConnect.apply(this, a); };
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const u = new URL(String(input?.url || input)); const method = (init?.method || input?.method || "GET").toUpperCase();
  if (u.hostname !== "stack.local") { console.error("FETCH REFUSED", u.hostname); note("refused", u.hostname).t1 = now(); throw new Error("egress refused " + u.hostname); }
  if (ctl.noBg && !als.getStore()) return Response.json({ message: "paused" }, { status: 503 });
  if (u.pathname.startsWith("/rest/v1")) {
    const path = u.pathname.slice(8); const c = note(path.startsWith("/rpc/") ? "rpc" : "rest", `${method} ${path}`); c.q = u.search.slice(0, 400);
    if (ctl.delay) await sleep(ctl.delay);
    try { const r = await realFetch(REST + path + u.search, init); const b = await r.arrayBuffer(); c.status = r.status; c.bytes = b.byteLength;
      if (r.status >= 400) { c.err = Buffer.from(b).toString().slice(0, 300); }
      const headers = new Headers(r.headers); headers.delete("content-encoding"); headers.delete("content-length");
      return new Response([101, 204, 205, 304].includes(r.status) || method === "HEAD" ? null : b, { status: r.status, headers }); }
    finally { c.t1 = now(); }
  }
  const c = note("storage", `${method} ${u.pathname.split("/").slice(0, 5).join("/")}`); if (ctl.delay) await sleep(ctl.delay); c.t1 = now();
  if (u.pathname.startsWith("/storage/v1/object/sign/")) { let paths = null; try { paths = JSON.parse(init?.body || "{}").paths; } catch {}
    return Response.json(Array.isArray(paths) ? paths.map((p) => ({ path: p, signedURL: `/object/sign/x/${p}?token=t`, error: null })) : { signedURL: `${u.pathname.slice(11)}?token=t` }); }
  return Response.json({ error: "not_found", statusCode: "404", message: "Object not found" }, { status: 404 });
};
const pg = req("pg"); const oq = pg.Client.prototype.query;
pg.Client.prototype.query = function (...a) { const text = String(a[0]?.text || a[0]); const c = note("sql", text.replace(/\s+/g, " ").slice(0, 120)); c.client = this.processID;
  const run = () => oq.apply(this, a);
  const cb = a.findIndex((x) => typeof x === "function"); if (cb >= 0) { const f = a[cb]; a[cb] = (...r) => { c.t1 = now(); f(...r); }; if (ctl.delay) { setTimeout(run, ctl.delay); return; } return run(); }
  if (ctl.delay) return sleep(ctl.delay).then(run).finally(() => { c.t1 = now(); });
  const p = run(); if (p?.then) return p.finally(() => { c.t1 = now(); }); return p; };
const oc = pg.Client.prototype.connect; pg.Client.prototype.connect = function (...a) { const c = note("pgconnect", "connect"); if (typeof a[0] === "function") { const f = a[0]; a[0] = (...r) => { c.t1 = now(); f(...r); }; return oc.apply(this, a); } const p = oc.apply(this, a); return p?.finally ? p.finally(() => { c.t1 = now(); }) : p; };
const Redis = req("ioredis"); const R = Redis.default || Redis; const os = R.prototype.sendCommand;
R.prototype.sendCommand = function (cmd, ...r) { const c = note("redis", cmd?.name || "?"); const p = os.call(this, cmd, ...r); if (p?.finally) p.finally(() => { c.t1 = now(); }).catch(() => {}); else c.t1 = now(); return p; };
const emit = http.Server.prototype.emit;
http.Server.prototype.emit = function (ev, rq, rs, ...x) {
  if (ev !== "request" || this === ctlServer) return emit.call(this, ev, rq, rs, ...x);
  const id = rq.headers["x-workload-id"]; const store = { id, url: rq.url, t0: now(), calls: [], tEnd: null }; if (id) recs.set(id, store);
  rs.once("finish", () => { store.tEnd = now(); store.status = rs.statusCode; });
  return als.run(store, () => emit.call(this, ev, rq, rs, ...x)); };
const ctlServer = http.createServer((rq, rs) => { const u = new URL(rq.url, "http://x"); if (u.pathname === "/set") { for (const [k, v] of u.searchParams) ctl[k] = Number(v); rs.end("ok"); }
  else if (u.pathname === "/rec") rs.end(JSON.stringify(recs.get(u.searchParams.get("id")) || null)); else if (u.pathname === "/bg") rs.end(JSON.stringify(bg)); else rs.end(); });
ctlServer.listen(Number(process.env.WL_CTL), "127.0.0.1");
