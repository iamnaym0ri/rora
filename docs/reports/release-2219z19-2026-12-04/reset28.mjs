// #2962 / 2.2.19z.19 smoke: "Start my taste over" (the learning reset) AS test account 28 (the request names it: a test account, not 30), through the LIVE API on localhost (session cookie + CSRF),
// adapted from ~/rora-release-2219z1/demo30. One 15-min session for 28 is minted and deleted at the end. Prints
// statuses, shapes and counts only: no id other than 28, no cookie, no token, no other person's data.
process.chdir("/app/backend-logic");
const port = Number(process.env.PORT) || 5000, base = `http://127.0.0.1:${port}`;
const { mintSession } = await import("/app/backend-logic/scripts/intelligence/e2eSession.mjs");
const { sessionRowKey } = await import("/app/backend-logic/roraArch/services/protectedSessionStore.js");
const { getSessionCache } = await import("/app/backend-logic/roraArch/services/sessionCache.js");
const pg = (await import("node:module")).createRequire("/app/backend-logic/package.json")("pg");
const lock = String(process.env.RORA_ORIGIN_LOCK_SECRET || "").trim();
const H = lock ? { "x-rora-origin-auth": lock } : {};
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, application_name: "rora-z19-reset28" }); await db.connect();
const sidOf = (cookie) => decodeURIComponent(cookie.split("=")[1]).slice(2).split(".")[0];
const ME = 28;
const out = { at: new Date().toISOString(), deployedSha: process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 12) || null };
let s = null, cookie = "", token = "";
async function call(path, method = "GET", body) {
  const r = await fetch(base + path, { method, body: body ? JSON.stringify(body) : undefined, headers: { ...H, cookie, "x-csrf-token": token, accept: "application/json", ...(body ? { "content-type": "application/json", "idempotency-key": crypto.randomUUID() } : {}) }, redirect: "manual" });
  const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch { j = { raw: text.slice(0, 80) }; }
  return { status: r.status, j };
}
const shape = (j) => (j && typeof j === "object" ? Object.fromEntries(Object.entries(j).slice(0, 12).map(([k, v]) =>
  [k, Array.isArray(v) ? `array:${v.length}` : v && typeof v === "object" ? `object:${Object.keys(v).length}` : typeof v])) : typeof j);
const counts = async () => (await db.query(`SELECT
  (SELECT count(*)::int FROM verse_feed_events e JOIN verse_sub_accounts s ON s.id=e.subaccount_id WHERE s.user_id=28 AND s.versetype='aesthetics') AS feed28_aesthetics,
  (SELECT count(*)::int FROM verse_feed_events e JOIN verse_sub_accounts s ON s.id=e.subaccount_id WHERE s.user_id=28) AS feed28_all,
  (SELECT count(*)::int FROM verse_feed_events e LEFT JOIN verse_sub_accounts s ON s.id=e.subaccount_id WHERE s.user_id IS DISTINCT FROM 28) AS feed_others,
  (SELECT count(*)::int FROM verse_hub_events WHERE user_id=28) AS hub28,
  (SELECT count(*)::int FROM verse_hub_events WHERE user_id<>28) AS hub_others,
  (SELECT count(*)::int FROM verse_user_taste_profiles WHERE user_id=28) AS taste28,
  (SELECT count(*)::int FROM verse_user_tag_weights WHERE user_id=28) AS tags28`)).rows[0];
const taste = (j) => { const t = j?.settings?.taste ?? j?.data?.settings?.taste ?? j?.taste ?? null; return t ? { tracking: t.tracking, resetAt: Boolean(t.resetAt) } : null; };
try {
  s = await mintSession({ userId: ME, connectionString: process.env.DATABASE_URL, secret: String(process.env.SESSION_SECRET || "").trim(), ttlMs: 15 * 60_000 });
  const csrf = await fetch(base + "/rora/main/csrf", { headers: { ...H, cookie: s.cookie, accept: "application/json" } });
  const cb = await csrf.json().catch(() => ({}));
  const tc = (csrf.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).find((c) => c.startsWith("XSRF-TOKEN="));
  token = tc ? decodeURIComponent(tc.split("=")[1]) : (cb.csrfToken || cb.token || "");
  cookie = `${s.cookie}; XSRF-TOKEN=${encodeURIComponent(token)}`;
  const me = await call("/rora/main/me");
  const meId = Number(me.j?.user?.id ?? me.j?.id);
  out.me = { status: me.status, is28: meId === ME };
  if (meId !== ME) throw new Error("session is not account 28");
  out.before = await counts();
  const g1 = await call("/verses/settings?verseType=aesthetics");
  out.settingsBefore = { status: g1.status, taste: taste(g1.j), shape: shape(g1.j) };
  const p = await call("/verses/settings", "PATCH", { verseType: "aesthetics", patch: { taste: { resetAt: new Date().toISOString() } } });
  out.reset = { status: p.status, taste: taste(p.j), error: p.status >= 400 ? JSON.stringify(p.j).slice(0, 200) : undefined };
  const g2 = await call("/verses/settings?verseType=aesthetics");
  out.settingsAfter = { status: g2.status, taste: taste(g2.j) };
  out.after = await counts();
  const feed = await call("/rora/main/feed/joined-verses");
  out.joinedFeedAfter = { status: feed.status, shape: shape(feed.j) };
} catch (e) { out.error = String(e?.message || e).slice(0, 200); }
finally {
  if (s) { const key = sessionRowKey(sidOf(s.cookie)); out.cleanup = (await db.query("DELETE FROM public.session WHERE sid = $1", [key])).rowCount; await getSessionCache()?.invalidate?.([key], { optional: true }).catch(() => {}); }
  await db.end();
}
console.log(JSON.stringify(out)); process.exit(0);
