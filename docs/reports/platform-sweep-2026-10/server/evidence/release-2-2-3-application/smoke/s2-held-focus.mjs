// Release 2.2.3 smoke S2 repeat (R222-A1): the author's OWN HELD post opens in Post Focus. Stage one generated PNG, create,
// then read Post Focus and the profile list immediately (before the check releases it), with the DB state at that
// moment (privileged READ ONLY, states only); delete; drop the session. Ledgered.
import fs from "node:fs";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { mintSession, dropSession } from "/home/iamnaym0ri/rora-ps-release223/src/backend-logic/scripts/intelligence/e2eSession.mjs";
import { priv } from "/home/iamnaym0ri/rora-ps-release222/smoke/smoke-db.mjs";
const API = "https://api.rorasocial.com", V = 293, VT = "aesthetic_club", PERSONA = 378, qs = `verseType=${VT}&verseId=${V}`;
const LEDGER = "/home/iamnaym0ri/rora-ps-release223/smoke/ledger.jsonl";
const log = (o) => { const row = { at: new Date().toISOString(), ...o }; fs.appendFileSync(LEDGER, JSON.stringify(row) + "\n"); console.log(JSON.stringify(row)); };
const conn = process.env.DATABASE_URL; const jar = new Map(); let csrf = null, minted = null, post = null;
const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
async function call(method, path, { form } = {}) {
  const headers = { "user-agent": "Mozilla/5.0 rora-release-2-2-3-smoke", accept: "application/json", "x-requested-with": "XMLHttpRequest", origin: "https://rorasocial.com", referer: "https://rorasocial.com/", cookie: cookie() };
  if (csrf && method !== "GET") headers["x-csrf-token"] = csrf;
  const r = await fetch(`${API}${path}`, { method, headers, body: form, redirect: "manual" });
  for (const c of r.headers.getSetCookie?.() || []) { const [kv] = c.split(";"); const i = kv.indexOf("="); jar.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim()); }
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {} return { status: r.status, json, text };
}
try {
  minted = await mintSession({ userId: 50, connectionString: conn, secret: process.env.SESSION_SECRET, ttlMs: 10 * 60 * 1000 });
  const [k, v] = minted.cookie.split("="); jar.set(k, v); log({ step: "S2r_session_minted", account: 50 });
  csrf = (await call("GET", "/rora/main/csrf")).json?.token;
  const png = "/home/iamnaym0ri/rora-ps-release223/smoke/media/s2r.png";
  execFileSync("node", ["/home/iamnaym0ri/rora-ps-release222/smoke/make-png.mjs", png, `rora-2.2.3-s2r-${Date.now()}-${crypto.randomUUID()}`]);
  const bytes = fs.readFileSync(png); const source = { name: "s2r.png", type: "image/png", size: bytes.length, sha256: crypto.createHash("sha256").update(bytes).digest("hex") };
  const op = crypto.randomUUID();
  const sf = new FormData(); sf.append("source", JSON.stringify(source)); sf.append("file", new Blob([bytes], { type: "image/png" }), "s2r.png");
  const st = await call("POST", `/verses/aesthetic/posts/uploads/${op}/0?${qs}`, { form: sf });
  const f = new FormData(); f.append("meta", JSON.stringify({ verseType: VT, verseId: V, visibility: "private", caption: "[sweep-test] 2.2.3 held focus", hashtags: [], stagedMedia: { operationId: op, items: [{ slot: 0, source, alt: "", isCover: true }] } }));
  const c = await call("POST", "/verses/aesthetic/posts/create", { form: f }); post = c.json?.postId ?? null;
  const [focus, list, db] = await Promise.all([
    call("GET", `/verses/feed/item?postId=${post}&${qs}`),
    call("GET", `/verses/users/subacc/${PERSONA}/posts?${qs}`),
    priv(async (q) => ({ s: (await q("SELECT visibility_state, decision_state FROM public.moderation_subject_state WHERE subject_type = 'post' AND subject_id = $1", [String(post)]))[0] || null, a: (await q("SELECT state FROM public.media_admissions WHERE subject_type = 'post' AND subject_id = $1 ORDER BY updated_at DESC NULLS LAST LIMIT 1", [String(post)]))[0]?.state ?? null })),
  ]);
  const m = focus.json?.post?._moderation || null;
  const li = (focus.json && list.json) ? (JSON.stringify(list.json).includes(`"${post}"`) || list.text.includes(`:${post},`)) : null;
  const lm = (Array.isArray(list.json?.posts) ? list.json.posts : []).find((p) => String(p.id) === String(post))?._moderation || null;
  log({ step: "S2r_held_post_focus", stageHttp: st.status, createHttp: c.status, postId: post, review: c.json?.review ? { status: c.json.review.status, stage: c.json.review.stage, admission: c.json.review.admission?.state } : null,
    focus: { http: focus.status, hasPost: String(focus.json?.post?.id ?? focus.json?.post?.postId ?? "") === String(post) || focus.text.includes(`"${post}"`), moderation: m && { moderationState: m.moderationState, viewerVisibility: m.viewerVisibility, admission: m.admission?.state ?? null, reviewStage: m.review?.stage ?? null } },
    profileList: { http: list.status, listsIt: li, moderation: lm && { viewerVisibility: lm.viewerVisibility, admission: lm.admission?.state ?? null } }, dbAtThatMoment: db });
} finally {
  if (post) { const d = await call("DELETE", `/verses/aesthetic/posts/${post}?${qs}`); const g = await call("GET", `/verses/feed/item?postId=${post}&${qs}`); log({ step: "S2r_delete_post", postId: post, status: d.status, deleted: d.json?.deleted ?? null, focusAfter: g.status }); }
  if (minted) { await dropSession({ sid: minted.sid, connectionString: conn }); log({ step: "S2r_session_dropped", account: 50 }); }
}
