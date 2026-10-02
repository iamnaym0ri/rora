// Is the edge cache defeated for logged-in media? Uses a fresh cache key (?v=<random>)
// on one public Verse hero image. One minted session for mr.test (50), dropped at the end.
import crypto from "node:crypto";
import { mintSession, dropSession } from "/home/iamnaym0ri/projects/rora-p8b-server/backend-logic/scripts/intelligence/e2eSession.mjs";
const API = "https://api.rorasocial.com"; const PATH = process.argv[2];
const DB = process.env.DATABASE_URL; const SECRET = process.env.SESSION_SECRET;
const v = crypto.randomBytes(6).toString("hex");
async function hit(label, headers = {}, mode = {}) {
  const t0 = performance.now();
  const res = await fetch(`${API}${PATH}?v=${v}`, { headers: { origin: "https://localhost", ...headers }, ...mode });
  await res.arrayBuffer();
  console.log(JSON.stringify({ label, status: res.status, ms: Math.round(performance.now() - t0), cf: res.headers.get("cf-cache-status"), setCookie: res.headers.has("set-cookie"), cacheControl: res.headers.get("cache-control"), age: res.headers.get("age") }));
}
let s;
try {
  s = await mintSession({ userId: 50, connectionString: DB, secret: SECRET, ttlMs: 10 * 60 * 1000 });
  const auth = { cookie: s.cookie };
  await hit("1 authenticated, fresh key", auth);
  await hit("2 authenticated, same key", auth);
  await hit("3 authenticated + request no-cache (fetch cache:no-store style)", { ...auth, "cache-control": "no-cache", pragma: "no-cache" });
  await hit("4 anonymous, same key", {});
  await hit("5 anonymous, same key", {});
  await hit("6 authenticated, same key (after anonymous fill)", auth);
  await hit("7 authenticated + request no-cache (after anonymous fill)", { ...auth, "cache-control": "no-cache", pragma: "no-cache" });
} finally { if (s) { await dropSession({ sid: s.sid, connectionString: DB }); console.log(JSON.stringify({ sessionDropped: true })); } }
