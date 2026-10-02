// Controlled timing probe: one public Verse hero image, anonymous vs an authenticated
// designated test account (mr.test, id 50). Mints one session, drops it at the end.
// Prints only timings, statuses and header presence — no cookies, URLs or ids.
import { mintSession, dropSession } from "/home/iamnaym0ri/projects/rora-p8b-server/backend-logic/scripts/intelligence/e2eSession.mjs";
const API = "https://api.rorasocial.com";
const PATH = process.argv[2];
const DB = process.env.DATABASE_URL; const SECRET = process.env.SESSION_SECRET;
if (!PATH || !DB || !SECRET) throw new Error("usage: node --env-file=.env mediaTiming.mjs <gateway path>");
async function timed(headers = {}) {
  const t0 = performance.now();
  const res = await fetch(`${API}${PATH}`, { headers: { origin: "https://localhost", ...headers } });
  const t1 = performance.now();
  const buf = await res.arrayBuffer();
  const t2 = performance.now();
  return { status: res.status, ttfbMs: Math.round(t1 - t0), totalMs: Math.round(t2 - t0), bytes: buf.byteLength,
    setCookie: res.headers.has("set-cookie"), cacheControl: res.headers.get("cache-control"), cf: res.headers.get("cf-cache-status"), server: res.headers.get("server") };
}
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const summary = (label, rows) => console.log(JSON.stringify({ label, n: rows.length, statuses: [...new Set(rows.map((r) => r.status))],
  ttfbP50: q(rows.map((r) => r.ttfbMs), 0.5), ttfbMax: Math.max(...rows.map((r) => r.ttfbMs)), totalP50: q(rows.map((r) => r.totalMs), 0.5), totalMax: Math.max(...rows.map((r) => r.totalMs)),
  bytes: rows[0]?.bytes, setCookie: rows.some((r) => r.setCookie), cacheControl: rows[0]?.cacheControl, cf: [...new Set(rows.map((r) => r.cf))], server: rows[0]?.server }));
let session;
try {
  const anon = []; for (let i = 0; i < 5; i++) anon.push(await timed());
  summary("anonymous sequential x5", anon);
  session = await mintSession({ userId: 50, connectionString: DB, secret: SECRET, ttlMs: 10 * 60 * 1000 });
  const authSeq = []; for (let i = 0; i < 5; i++) authSeq.push(await timed({ cookie: session.cookie }));
  summary("authenticated sequential x5", authSeq);
  const burst = await Promise.all(Array.from({ length: 25 }, () => timed({ cookie: session.cookie })));
  summary("authenticated concurrent burst x25", burst);
  const anonBurst = await Promise.all(Array.from({ length: 25 }, () => timed()));
  summary("anonymous concurrent burst x25", anonBurst);
} finally {
  if (session) { await dropSession({ sid: session.sid, connectionString: DB }); console.log(JSON.stringify({ sessionDropped: true })); }
}
