// Owner-requested (2026-10-02): make @rora's profile public through the app's own
// settings endpoint, as @rora (id 54), changing ONLY privacy.profileVisibility.
// One session minted with scripts/intelligence/e2eSession.mjs and dropped after.
// Prints statuses and the privacy section before/after (no other settings).
import { createRequire } from "node:module";
import { mintSession, dropSession } from "/home/iamnaym0ri/projects/rora-p8b-integration/backend-logic/scripts/intelligence/e2eSession.mjs";
const pg = createRequire("/home/iamnaym0ri/projects/rora-p8b-integration/backend-logic/package.json")("pg");
const API = "https://api.rorasocial.com"; const DB = process.env.DATABASE_URL; const SECRET = process.env.SESSION_SECRET;
const db = new pg.Client({ connectionString: DB, application_name: "rora_p8b_rora_profile_public" }); await db.connect();
const privacy = async () => (await db.query("select settings->'privacy' p from public.rora_main_settings where user_id=54")).rows[0]?.p;
let s;
try {
  console.log(JSON.stringify({ step: "before", privacy: await privacy() }));
  s = await mintSession({ userId: 54, connectionString: DB, secret: SECRET, ttlMs: 5 * 60 * 1000 });
  const csrfRes = await fetch(`${API}/rora/main/csrf`, { headers: { cookie: s.cookie, origin: "https://rorasocial.com" } });
  const xsrf = (csrfRes.headers.getSetCookie().find((l) => l.startsWith("XSRF-TOKEN=")) || "").split(";")[0];
  const token = (await csrfRes.json()).token;
  const res = await fetch(`${API}/rora/main/settings`, { method: "PATCH", headers: { cookie: `${s.cookie}; ${xsrf}`, "x-csrf-token": token, origin: "https://rorasocial.com", "content-type": "application/json" },
    body: JSON.stringify({ section: "privacy", updates: { profileVisibility: "public" } }) });
  console.log(JSON.stringify({ step: "patch", status: res.status }));
  console.log(JSON.stringify({ step: "after", privacy: await privacy() }));
} finally {
  if (s) await dropSession({ sid: s.sid, connectionString: DB });
  await db.end();
  console.log(JSON.stringify({ sessionDropped: Boolean(s) }));
}
