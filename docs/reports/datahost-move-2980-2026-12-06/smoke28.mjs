// #2980 data-host move, post-promote smoke AS TEST ACCOUNT 28 ONLY, through the LIVE API on localhost with the app's
// own routes (one minted session for 28, CSRF double-submit, origin lock header from the container env; the session row
// is deleted at the end). Prints statuses, counts, booleans and shapes only: no ids other than 28 and the owner-agreed
// test thread 214, no cookie, no token, no names, no message text other than the test's own.
//   node smoke28.mjs dry                 login, feed, Verse entry, DM thread read, realtime stream + subscription
//   node smoke28.mjs post <png> <verseJSON>  one image post as 28 into the given Aesthetic Verse, read back, deleted
//   node smoke28.mjs dm                  one text DM 28 -> owner in thread 214, seen on 28's realtime stream, deleted
process.chdir("/app/backend-logic");
const fs = await import("node:fs");
const crypto = await import("node:crypto");
const [step = "dry", ...args] = process.argv.slice(2);
const port = Number(process.env.PORT) || 5000, base = `http://127.0.0.1:${port}`;
const { mintSession } = await import("/app/backend-logic/scripts/intelligence/e2eSession.mjs");
const { sessionRowKey } = await import("/app/backend-logic/roraArch/services/protectedSessionStore.js");
const { getSessionCache } = await import("/app/backend-logic/roraArch/services/sessionCache.js");
const pg = (await import("node:module")).createRequire("/app/backend-logic/package.json")("pg");
const lock = String(process.env.RORA_ORIGIN_LOCK_SECRET || "").trim();
const H = lock ? { "x-rora-origin-auth": lock } : {};
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, application_name: "rora-2980-smoke28" }); await db.connect();
const q = async (s, p = []) => (await db.query(s, p)).rows;
const sidOf = (cookie) => decodeURIComponent(cookie.split("=")[1]).slice(2).split(".")[0];
const ME = 28, THREAD = 214;
const out = { step, at: new Date().toISOString(), deployedSha: process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 12) || null };
let s = null, cookie = "", token = "";
const keys = (o) => (o && typeof o === "object" && !Array.isArray(o) ? Object.keys(o).sort().slice(0, 30) : Array.isArray(o) ? `array(${o.length})` : typeof o);
async function call(method, path, { json, form, headers = {} } = {}) {
  const h = { ...H, cookie, "x-csrf-token": token, accept: "application/json", ...headers };
  let body;
  if (json !== undefined) { h["content-type"] = "application/json"; body = JSON.stringify(json); }
  if (form) body = form;
  const t0 = Date.now();
  const r = await fetch(base + path, { method, headers: h, body, redirect: "manual" });
  const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch { j = { raw: text.slice(0, 60) }; }
  return { status: r.status, ms: Date.now() - t0, j };
}
// Realtime: open 28's stream, wait for `ready`, subscribe, collect frames (names + topics only).
async function openStream(topics) {
  const ac = new AbortController();
  const r = await fetch(base + "/rora/realtime/v1/stream", { headers: { ...H, cookie, accept: "text/event-stream" }, signal: ac.signal });
  const frames = []; let buf = ""; let readyId = null;
  const reader = r.body.getReader(); const dec = new TextDecoder();
  const pump = (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf("\n\n")) >= 0) {
          const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = /event: (.*)/.exec(chunk)?.[1]; const data = /data: (.*)/.exec(chunk)?.[1];
          let d = null; try { d = JSON.parse(data || "{}"); } catch {}
          frames.push({ event: ev, topic: d?.topic ?? null, kind: d?.event ?? d?.kind ?? d?.type ?? null, at: Date.now() });
          if (ev === "ready") readyId = d?.connectionId || null;
        }
      }
    } catch {}
  })();
  for (let n = 0; n < 50 && !readyId; n++) await new Promise((res) => setTimeout(res, 100));
  let sub = null;
  if (readyId) sub = await call("POST", "/rora/realtime/v1/subscriptions", { json: { connectionId: readyId, topics } });
  return { status: r.status, ready: Boolean(readyId), sub: sub ? { status: sub.status, topics: sub.j?.topics?.length ?? null, refused: sub.j?.refused?.length ?? null } : null, frames, close: () => { ac.abort(); return pump; } };
}
try {
  s = await mintSession({ userId: ME, connectionString: process.env.DATABASE_URL, secret: String(process.env.SESSION_SECRET || "").trim(), ttlMs: 15 * 60_000 });
  const csrf = await fetch(base + "/rora/main/csrf", { headers: { ...H, cookie: s.cookie, accept: "application/json" } });
  const cb = await csrf.json().catch(() => ({}));
  const tc = (csrf.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).find((c) => c.startsWith("XSRF-TOKEN="));
  token = tc ? decodeURIComponent(tc.split("=")[1]) : (cb.csrfToken || cb.token || "");
  cookie = `${s.cookie}; XSRF-TOKEN=${encodeURIComponent(token)}`;
  const me = await call("GET", "/rora/main/me");
  out.login = { sessionMinted: true, csrf: csrf.status, me: me.status, is28: Number(me.j?.user?.id ?? me.j?.id) === ME, ms: me.ms };
  if (!out.login.is28) throw new Error("session is not account 28");

  if (step === "dry") {
    const feed = await call("GET", "/rora/main/feed/joined-verses?limit=20");
    const items = feed.j?.items ?? feed.j?.posts ?? feed.j?.packets ?? feed.j?.rows ?? null;
    out.feed = { status: feed.status, ms: feed.ms, keys: keys(feed.j), items: Array.isArray(items) ? items.length : null };
    const mine = await call("GET", "/verses/mine");
    const list = [...(mine.j?.owned || []), ...(mine.j?.joined || [])];
    out.verseCandidates = list.map((v) => ({ id: v.id ?? v.verseId ?? null, type: v.type ?? v.verseType ?? v.verse_type ?? v.verseKey ?? null, slug: v.slug ?? v.verseSlug ?? null, role: v.role ?? v.myRole ?? v.membershipRole ?? null, owned: (mine.j?.owned || []).includes(v) })).slice(0, 12);
    out.verseItemKeys = list[0] ? keys(list[0]) : null;
    out.verseEntry = { status: mine.status, ms: mine.ms, keys: keys(mine.j), verses: Array.isArray(list) ? list.length : null,
      firstKeys: Array.isArray(list) && list[0] ? keys(list[0]) : null,
      aesthetic: Array.isArray(list) ? list.filter((v) => /aesthetic/i.test(String(v.type ?? v.verseType ?? v.verse_type ?? v.verseKey ?? ""))).map((v) => ({ id: v.id ?? v.verseId ?? null, type: v.type ?? v.verseType ?? v.verse_type ?? null, slug: v.slug ?? null, role: v.role ?? v.myRole ?? null })).slice(0, 5) : null };
    const th = await call("GET", `/rora/main/messages/threads/${THREAD}`);
    out.dmRead = { status: th.status, ms: th.ms, keys: keys(th.j), messages: Array.isArray(th.j?.messages) ? th.j.messages.length : null };
    const inbox = await call("GET", "/rora/main/messages/threads");
    out.inbox = { status: inbox.status, keys: keys(inbox.j) };
    const st = await openStream([`messages.thread:${THREAD}`]);
    await new Promise((res) => setTimeout(res, 1500));
    out.realtime = { status: st.status, ready: st.ready, subscribe: st.sub, frames: st.frames.map((f) => f.event) };
    await st.close();
  } else if (step === "post") {
    const [file, verseJson] = args; const verse = JSON.parse(verseJson || "{}");
    const meta = { verseId: verse.verseId, verseType: verse.verseType || "aesthetics", caption: "Rora test (data host check)", location: "", mood: "", vibeTags: [], hashtags: [],
      visibility: verse.visibility || "private", contentWarning: false, allowComments: false, showLikes: true, allowRemix: false, style: { layout: "carousel", grain: 0 }, coverIndex: 0,
      mediaMeta: [{ alt: "", isCover: true, existing: false, removed: false }] };
    const fd = new FormData(); fd.append("meta", JSON.stringify(meta)); fd.append("media", new Blob([fs.readFileSync(file)], { type: "image/png" }), "rora-test.png");
    const r = await call("POST", "/verses/aesthetic/posts/create", { form: fd, headers: { "Idempotency-Key": crypto.randomUUID() } });
    const postId = r.j?.postId ?? r.j?.post?.id ?? null;
    out.post = { status: r.status, ms: r.ms, ok: r.j?.ok ?? null, hasPostId: Boolean(postId), outcome: r.j?.outcome ?? r.j?.postState ?? r.j?.post?.moderation?.moderationState ?? null, code: r.j?.code ?? null, keys: keys(r.j) };
    if (postId) {
      const media = await q("SELECT count(*)::int n FROM storage.objects WHERE name LIKE $1 OR name LIKE $2", [`%/${postId}/%`, `%${postId}%`]).catch(() => [{ n: null }]);
      out.post.storageObjects = media[0]?.n ?? null;
      const get = await call("GET", `/verses/aesthetic/posts/get?postId=${postId}&verseType=${encodeURIComponent(meta.verseType)}&verseId=${encodeURIComponent(verse.verseId)}`);
      out.postRead = { status: get.status, ms: get.ms, keys: keys(get.j) };
      const del = await call("DELETE", `/verses/aesthetic/posts/${postId}?verseType=${encodeURIComponent(meta.verseType)}&verseId=${encodeURIComponent(verse.verseId)}`);
      out.postDelete = { status: del.status, ms: del.ms, ok: del.j?.ok ?? null, deleted: del.j?.deleted ?? null, code: del.j?.code ?? null };
      const rowAfter = await q("SELECT count(*)::int n FROM public.rora_posts WHERE id = $1", [postId]).catch((e) => [{ n: String(e.message).slice(0, 60) }]);
      const objAfter = await q("SELECT count(*)::int n FROM storage.objects WHERE name LIKE $1 OR name LIKE $2", [`%/${postId}/%`, `%${postId}%`]).catch(() => [{ n: null }]);
      out.postAfterDelete = { postRows: rowAfter[0]?.n ?? null, storageObjects: objAfter[0]?.n ?? null };
    }
  } else if (step === "dmdel") {
    // Cleanup for a test DM whose id the send response did not expose: exactly one message from 28 in thread 214 since the given ISO time.
    const since = args[0];
    const rows = await q("SELECT id FROM public.main_messages WHERE thread_id = $1 AND sender_id = $2 AND created_at >= $3::timestamptz ORDER BY id", [THREAD, ME, since]);
    out.dmCandidates = rows.length;
    if (rows.length !== 1) throw new Error(`expected exactly 1 test message since ${since}, found ${rows.length}`);
    const del = await call("DELETE", `/rora/main/messages/${rows[0].id}`, { json: { threadId: THREAD } });
    out.dmDelete = { status: del.status, ms: del.ms, ok: del.j?.ok ?? null, deleted: del.j?.deleted ?? null, keys: keys(del.j) };
    const after = await q("SELECT count(*)::int n FROM public.main_messages WHERE id = $1", [rows[0].id]);
    out.dmRowsAfter = after[0].n;
  } else if (step === "dm") {
    const st = await openStream([`messages.thread:${THREAD}`]);
    out.realtime = { status: st.status, ready: st.ready, subscribe: st.sub };
    const before = st.frames.length;
    const r = await call("POST", "/rora/main/messages/send", { json: { threadId: THREAD, text: "Rora test" }, headers: { "Idempotency-Key": crypto.randomUUID() } });
    const messageId = r.j?.message?.id ?? r.j?.messageId ?? r.j?.id ?? null;
    out.dm = { status: r.status, ms: r.ms, stored: Boolean(messageId), keys: keys(r.j), code: r.status < 300 ? undefined : (r.j?.code || r.j?.error) };
    for (let n = 0; n < 40 && !st.frames.slice(before).some((f) => f.topic === `messages.thread:${THREAD}`); n++) await new Promise((res) => setTimeout(res, 100));
    const hit = st.frames.slice(before).find((f) => f.topic === `messages.thread:${THREAD}`);
    out.realtime.eventOnThreadTopic = Boolean(hit); out.realtime.frames = st.frames.map((f) => f.event);
    await st.close();
    if (messageId) {
      const del = await call("DELETE", `/rora/main/messages/${messageId}`, { json: { threadId: THREAD } });
      out.dmDelete = { status: del.status, ms: del.ms, ok: del.j?.ok ?? null, code: del.j?.code ?? null };
      const after = await q("SELECT count(*)::int n FROM public.main_messages WHERE id = $1", [messageId]);
      out.dmRowsAfter = after[0].n;
    }
  }
} catch (e) { out.error = String(e?.message || e).slice(0, 200); }
finally {
  if (s) { const key = sessionRowKey(sidOf(s.cookie)); out.sessionCleanup = (await db.query("DELETE FROM public.session WHERE sid = $1", [key])).rowCount; await getSessionCache()?.invalidate?.([key], { optional: true }).catch(() => {}); }
  await db.end();
}
console.log(JSON.stringify(out)); process.exit(0);
