// Phase 8B R3: after the ban/containment deploy -- Main's Verse read rule (which now asks
// account_content_hidden_v1 for self-Verse owners) answers as before for known posts, as the
// controlled account 78. Reads only; one minted session, dropped. Prints statuses only.
//   node --env-file=<backend .env> liveBanDeployChecks.mjs <expectedShaPrefix>
import { mintSession, dropSession } from "/home/iamnaym0ri/projects/rora-p8b-r3/backend-logic/scripts/intelligence/e2eSession.mjs";
const API = "https://api.rorasocial.com", ORIGIN = "https://rorasocial.com";
const DB = process.env.DATABASE_URL, SECRET = process.env.SESSION_SECRET;
const expected = process.argv[2];
const out = (o) => console.log(JSON.stringify({ at: new Date().toISOString(), ...o }));
// From the round 2 live checks: expected answers for account 78 (unchanged by a ban policy with no bans).
const POSTS = { visibleNameKeyed: [76, 200], quarantinedNameKeyed: [138, 404], privateWorkInPublicVerse: [3449, 404] };
let s;
try {
  const health = await (await fetch(`${API}/health`)).json();
  out({ check: "health", status: health.status, deployedSha: String(health.deployedSha || "").slice(0, 12), checks: health.checks });
  if (expected && !String(health.deployedSha || "").startsWith(expected)) { out({ abort: "API not on the expected SHA" }); process.exit(2); }
  s = await mintSession({ userId: 78, connectionString: DB, secret: SECRET, ttlMs: 10 * 60 * 1000 });
  const get = (path) => fetch(`${API}${path}`, { headers: { origin: ORIGIN, cookie: s.cookie } });
  out({ check: "me", status: (await get("/rora/main/me")).status });
  for (const [name, [id, want]] of Object.entries(POSTS)) {
    const r = await get(`/rora/main/content/${id}/interactions`);
    out({ check: "verse_post_interactions", post: name, status: r.status, expected: want, pass: r.status === want });
  }
} catch (error) {
  out({ error: String(error?.message || error).slice(0, 200) });
} finally {
  if (s) await dropSession({ sid: s.sid, connectionString: DB }).catch(() => {});
}
