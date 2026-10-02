// Post-deploy: logged-in public media must now be edge-cacheable. mr.test (50), one session, dropped after.
import crypto from "node:crypto";
import { mintSession, dropSession } from "/home/iamnaym0ri/projects/rora-p8b-integration/backend-logic/scripts/intelligence/e2eSession.mjs";
const API = "https://api.rorasocial.com"; const DB = process.env.DATABASE_URL; const SECRET = process.env.SESSION_SECRET;
const [publicPath] = process.argv.slice(2);
const v = crypto.randomBytes(6).toString("hex");
let s;
async function hit(label, path, headers) {
  const t0 = performance.now();
  const r = await fetch(`${API}${path}`, { headers: { origin: "https://localhost", ...headers } });
  await r.arrayBuffer();
  console.log(JSON.stringify({ label, status: r.status, ms: Math.round(performance.now() - t0), cf: r.headers.get("cf-cache-status"), setCookie: r.headers.has("set-cookie"), cacheControl: r.headers.get("cache-control"), corp: r.headers.get("cross-origin-resource-policy"), acao: r.headers.get("access-control-allow-origin") }));
}
try {
  s = await mintSession({ userId: 50, connectionString: DB, secret: SECRET, ttlMs: 5 * 60 * 1000 });
  const auth = { cookie: s.cookie };
  await hit("logged-in, public object, fresh key", `${publicPath}?v=${v}`, auth);
  await hit("logged-in again, same key", `${publicPath}?v=${v}`, auth);
  await hit("logged-in third, same key", `${publicPath}?v=${v}`, auth);
  await hit("logged-in, malformed reference (falls through to the session route)", "/media/v1/o/not-a-reference.jpg", auth);
} finally { if (s) await dropSession({ sid: s.sid, connectionString: DB }); console.log(JSON.stringify({ sessionDropped: true })); }
