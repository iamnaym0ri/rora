// PS-UX-IOS-707 (owner triage: one read-only server log correlation). The iPhone saw the Showcase 215 preview time
// out at 2026-10-29T00:10:42Z (one retry, same failure) and a 200 at 00:59:21Z. This reads the API deployment that was
// live then (8bb1a0cd, 76f721a6) through Railway's read-only log query, and prints AGGREGATES only: per route
// template, method and status, the count and response-time quantiles, plus error-level lines per message text.
// No user id, request id, IP, query string or body is printed. Railway auth: the CLI login (~/.railway/config.json).
import fs from "node:fs";
import os from "node:os";
const DEPLOYMENT = process.argv[2] || "8bb1a0cd-e29c-45a2-b881-a1c11fc3105e";
const START = process.argv[3] || "2026-10-29T00:00:00Z", END = process.argv[4] || "2026-10-29T01:10:00Z";
const user = JSON.parse(fs.readFileSync(`${os.homedir()}/.railway/config.json`, "utf8")).user || {};
const TOKEN = user.accessToken || user.token;
async function gql(query, variables) {
  const r = await fetch("https://backboard.railway.com/graphql/v2", { method: "POST", signal: AbortSignal.timeout(60000),
    headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json", "user-agent": "rora-sweep-707-readonly/1" }, body: JSON.stringify({ query, variables }) });
  const b = await r.json();
  if (!r.ok || b.errors) throw new Error("Railway read failed: " + (b.errors?.[0]?.message || r.status));
  return b.data;
}
const template = (url) => String(url || "").split("?")[0]
  .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "/:uuid").replace(/\/\d+(?=\/|$)/g, "/:id")
  .replace(/^(\/verses\/preview\/)[^/]+/, "$1:key").replace(/^(\/verses\/[^/]+\/)/, (m) => (/^\/verses\/(settings-root|preview|library|hub|search)\//.test(m) ? m : "/verses/:verse/"));
const q = (arr, p) => arr.length ? arr.slice().sort((a, b) => a - b)[Math.min(arr.length - 1, Math.floor(p * arr.length))] : null;
let logs, mode = "window";
try {
  logs = (await gql("query($d:String!,$s:DateTime,$e:DateTime,$l:Int){deploymentLogs(deploymentId:$d,startDate:$s,endDate:$e,limit:$l){timestamp message severity attributes{key value}}}", { d: DEPLOYMENT, s: START, e: END, l: 5000 })).deploymentLogs || [];
} catch (e) {
  mode = "unavailable: " + e.message.slice(0, 120);
  logs = [];
}
const inWindow = logs.filter((l) => l.timestamp >= START && l.timestamp <= END);
const routes = new Map(); const errors = new Map(); const aborted = new Map(); const buckets = new Map(); let parsed = 0, unparsed = 0;
const attr = (l, k) => { const a = (l.attributes || []).find((x) => x.key === k); if (!a) return undefined; try { return JSON.parse(a.value); } catch { return a.value; } };
// The iPhone's failed preview and its retry: 2026-10-29T00:10:42.871Z (evidence/flows-retry/20-preview-retry.json).
const NEAR = ["2026-10-29T00:09:30Z", "2026-10-29T00:12:00Z"]; const near = []; const nearCompleted = [];
const bucket = (t) => `${t.slice(11, 15)}0`; // ten-minute buckets, HH:M0
for (const l of inWindow) {
  const level = Number(attr(l, "level")); const req = attr(l, "req"); const res = attr(l, "res"); const ms = Number(attr(l, "responseTime"));
  if (req && typeof req === "object") {
    parsed += 1;
    const route = `${req.method} ${req.route || "(no route matched)"}`; // the logger keeps only the Express route pattern
    if (/request aborted/.test(l.message)) { aborted.set(route, (aborted.get(route) || 0) + 1);
      if (l.timestamp >= NEAR[0] && l.timestamp <= NEAR[1]) near.push({ at: l.timestamp.slice(11, 23), method: req.method, msUntilAbort: Number.isFinite(ms) ? ms : null }); const b = bucket(l.timestamp); buckets.set(b, { ...(buckets.get(b) || {}), aborted: ((buckets.get(b) || {}).aborted || 0) + 1 }); continue; }
    if (l.timestamp >= NEAR[0] && l.timestamp <= NEAR[1]) nearCompleted.push({ at: l.timestamp.slice(11, 23), method: req.method, status: res?.statusCode ?? null, ms: Number.isFinite(ms) ? ms : null });
    const key = `${route} ${res?.statusCode ?? "?"}`;
    const e = routes.get(key) || { n: 0, ms: [] }; e.n += 1; if (Number.isFinite(ms)) e.ms.push(ms); routes.set(key, e);
    const b = bucket(l.timestamp); const bb = buckets.get(b) || {}; bb.requests = (bb.requests || 0) + 1; if (Number(res?.statusCode) >= 500) bb.s5xx = (bb.s5xx || 0) + 1; if (ms > 5000) bb.over5s = (bb.over5s || 0) + 1; buckets.set(b, bb);
  } else {
    unparsed += 1;
    if (level >= 50 || /retry|fail|unavailable|timeout/i.test(l.message)) { const k = `${attr(l, "context") || "-"} | ${String(l.message).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, "<uuid>").replace(/\d+/g, "#").slice(0, 70)} | level ${level}`; errors.set(k, (errors.get(k) || 0) + 1); }
  }
}
const verseRoutes = [...routes].filter(([k]) => /\/verses|\/showcase|\/reader|\/channel/.test(k));
console.log(JSON.stringify({ deployment: DEPLOYMENT, window: [START, END], mode, linesReturned: logs.length, linesInWindow: inWindow.length,
  firstLine: logs[0]?.timestamp ?? null, lastLine: logs.at(-1)?.timestamp ?? null, parsed, unparsed,
  requestsInWindow: [...routes.values()].reduce((a, e) => a + e.n, 0),
  statusTotals: [...routes].reduce((acc, [k, e]) => { const s = k.split(" ").at(-1); acc[s] = (acc[s] || 0) + e.n; return acc; }, {}),
  slowOver5s: [...routes].reduce((a, [, e]) => a + e.ms.filter((x) => x > 5000).length, 0),
  routesTop: [...routes].sort((a, b) => b[1].n - a[1].n).slice(0, 25).map(([k, e]) => ({ route: k, n: e.n, p95ms: q(e.ms, 0.95), maxms: e.ms.length ? Math.max(...e.ms) : null })),
  verseRoutes: verseRoutes.map(([k, e]) => ({ route: k, n: e.n, p50ms: q(e.ms, 0.5), p95ms: q(e.ms, 0.95), maxms: e.ms.length ? Math.max(...e.ms) : null })),
  nearFailure: { window: NEAR, aborted: near, completedCount: nearCompleted.length, completedStatus: nearCompleted.reduce((a, c) => { a[c.status] = (a[c.status] || 0) + 1; return a; }, {}),
    completedMaxMs: nearCompleted.length ? Math.max(...nearCompleted.map((c) => c.ms || 0)) : null, completedTimes: nearCompleted.map((c) => c.at) },
  abortedByRoute: [...aborted].sort((a, b) => b[1] - a[1]).map(([route, n]) => ({ route, n })),
  tenMinuteBuckets: Object.fromEntries([...buckets].sort()),
  otherNotableLines: [...errors].map(([k, n]) => ({ what: k, n })) }, null, 1));
