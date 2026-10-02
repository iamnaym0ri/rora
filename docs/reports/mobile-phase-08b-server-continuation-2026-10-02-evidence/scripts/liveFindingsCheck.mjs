// Post-deploy functional checks as the designated test account mr.test (50); read-only requests.
// Prints only shapes, statuses and timings (no URLs, bodies or names).
import { mintSession, dropSession } from "/home/iamnaym0ri/projects/rora-p8b-integration/backend-logic/scripts/intelligence/e2eSession.mjs";
const API = "https://api.rorasocial.com"; const DB = process.env.DATABASE_URL; const SECRET = process.env.SESSION_SECRET;
let s;
try {
  s = await mintSession({ userId: 50, connectionString: DB, secret: SECRET, ttlMs: 10 * 60 * 1000 });
  const h = { cookie: s.cookie, origin: "https://rorasocial.com" };
  for (const verseId of [297, 303]) {
    const r = await fetch(`${API}/rora/main/profile/verses/${verseId}/comments`, { headers: h });
    const body = await r.json().catch(() => ({}));
    const pics = (body.comments || []).map((c) => c.profilePicture);
    console.log(JSON.stringify({ check: "profile_verse_comments", verseId, status: r.status, comments: pics.length,
      keys: body.comments?.[0] ? Object.keys(body.comments[0]) : [],
      pictureShapes: pics.map((p) => (p === null ? "null" : p === "null" ? "literal-null" : p.startsWith(`${API}/media/v1/o/`) ? "gateway" : p.startsWith("/brand/") ? "default" : /storage\/v1\/object/.test(p) ? "RAW_STORAGE" : "other")) }));
  }
  const times = [];
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    const r = await fetch(`${API}/rora/main/messages/look-into`, { headers: h });
    const body = await r.json().catch(() => ({}));
    times.push({ status: r.status, ms: Math.round(performance.now() - t0), summaries: Array.isArray(body.summaries) ? body.summaries.length : null });
  }
  console.log(JSON.stringify({ check: "look_into_as_mr_test", runs: times }));
} finally { if (s) await dropSession({ sid: s.sid, connectionString: DB }); console.log(JSON.stringify({ sessionDropped: true })); }
