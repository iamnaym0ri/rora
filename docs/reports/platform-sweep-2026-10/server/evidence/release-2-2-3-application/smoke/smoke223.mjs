// PLATFORM-SWEEP release 2.2.3 smoke S2–S5 and S10 (proposal §3.7), as the designated test account mr.test (50), in its
// private Verse 293 (50 the only member; persona 378), plus UNAUTHENTICATED requests as "another viewer". Real HTTP
// through Cloudflare; one new session from R2.2.3's scripts/intelligence/e2eSession.mjs, dropped after. Generated PNG only.
//   S2 the author's own Only-me post (a) and staged-PNG post (b), read at once: Post Focus, the persona profile list, the
//      watch page, comments, Overview content (owner projection)
//   S3 the same routes unauthenticated (401, no content) and the public share resolver (refused, no content)
//   S4 070 (counts): the 3 open resource removal steps (known: still open, the scrub's NOT NULL blocker)
//   S5 069: the settled files-hold admission
//   S10 both posts deleted (author GET 404); the session dropped
// Ledger: smoke/ledger.jsonl. Prints ids, states, codes and booleans only; never a cookie, token or content.
//   node --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env smoke223.mjs
import fs from "node:fs";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { mintSession, dropSession } from "/home/iamnaym0ri/rora-ps-release223/src/backend-logic/scripts/intelligence/e2eSession.mjs";
import { priv } from "/home/iamnaym0ri/rora-ps-release222/smoke/smoke-db.mjs";

const USER = 50, V = 293, VT = "aesthetic_club", PERSONA = 378;
const API = "https://api.rorasocial.com";
const DIR = "/home/iamnaym0ri/rora-ps-release223/smoke";
const LEDGER = `${DIR}/ledger.jsonl`;
const UA = "Mozilla/5.0 rora-release-2-2-3-smoke";
const TAG = "[sweep-test]";
const log = (o) => { const row = { at: new Date().toISOString(), ...o }; fs.appendFileSync(LEDGER, JSON.stringify(row) + "\n"); console.log(JSON.stringify(row)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const conn = process.env.DATABASE_URL;
const jar = new Map();
const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
const absorb = (r) => { for (const c of r.headers.getSetCookie?.() || []) { const [kv] = c.split(";"); const i = kv.indexOf("="); jar.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim()); } };
let csrf = null;
async function call(method, path, { body, form, anon = false } = {}) {
  const headers = { "user-agent": UA, accept: "application/json", "x-requested-with": "XMLHttpRequest", origin: "https://rorasocial.com", referer: "https://rorasocial.com/" };
  if (!anon) { headers.cookie = cookie(); if (csrf && method !== "GET") headers["x-csrf-token"] = csrf; }
  if (body) headers["content-type"] = "application/json";
  const r = await fetch(`${API}${path}`, { method, headers, body: form || (body ? JSON.stringify(body) : undefined), redirect: "manual", signal: AbortSignal.timeout(120000) });
  if (!anon) absorb(r);
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text };
}
const qs = `verseType=${VT}&verseId=${V}`;
const out = {}; const made = [];
let minted = null;

try {
  minted = await mintSession({ userId: USER, connectionString: conn, secret: process.env.SESSION_SECRET, ttlMs: 30 * 60 * 1000 });
  const [k, v] = minted.cookie.split("="); jar.set(k, v);
  log({ step: "session_minted", account: USER, ttlMinutes: 30 });
  const t = await call("GET", "/rora/main/csrf"); csrf = t.json?.token;
  const me = await call("GET", "/rora/main/me");
  const meId = me.json?.user?.id ?? me.json?.id ?? me.json?.account?.id ?? null;
  log({ step: "auth", csrf: t.status, me: me.status, meIsTestAccount: String(meId) === String(USER) });
  if (t.status !== 200 || !csrf || String(meId) !== String(USER)) throw new Error("session not accepted");

  // ---- S2 (a): an Only-me text post ----
  const fa = new FormData(); fa.append("meta", JSON.stringify({ verseType: VT, verseId: V, visibility: "private", caption: `${TAG} 2.2.3 only-me`, hashtags: [] }));
  const ca = await call("POST", "/verses/aesthetic/posts/create", { form: fa });
  const pa = ca.json?.postId ?? ca.json?.post?.id ?? null; if (pa) made.push(pa);
  log({ step: "S2a_create_only_me", status: ca.status, postId: pa, visibility: ca.json?.post?.visibility ?? null, review: ca.json?.review?.stage ?? null, code: ca.json?.code ?? null });
  // ---- S2 (b): a staged benign PNG post ----
  const png = `${DIR}/media/s2b.png`; fs.mkdirSync(`${DIR}/media`, { recursive: true });
  execFileSync("node", ["/home/iamnaym0ri/rora-ps-release222/smoke/make-png.mjs", png, `rora-2.2.3-smoke-${Date.now()}-${crypto.randomUUID()}`]);
  const bytes = fs.readFileSync(png);
  const source = { name: "s2b.png", type: "image/png", size: bytes.length, sha256: crypto.createHash("sha256").update(bytes).digest("hex") };
  const op = crypto.randomUUID();
  const sf = new FormData(); sf.append("source", JSON.stringify(source)); sf.append("file", new Blob([bytes], { type: "image/png" }), "s2b.png");
  const st = await call("POST", `/verses/aesthetic/posts/uploads/${op}/0?${qs}`, { form: sf });
  log({ step: "S2b_stage", op, status: st.status, state: st.json?.state ?? null });
  const fb = new FormData(); fb.append("meta", JSON.stringify({ verseType: VT, verseId: V, visibility: "private", caption: `${TAG} 2.2.3 staged`, hashtags: [], stagedMedia: { operationId: op, items: [{ slot: 0, source, alt: "", isCover: true }] } }));
  const cb = await call("POST", "/verses/aesthetic/posts/create", { form: fb });
  const pb = cb.json?.postId ?? cb.json?.post?.id ?? null; if (pb) made.push(pb);
  log({ step: "S2b_create_staged", status: cb.status, postId: pb, review: cb.json?.review ? { status: cb.json.review.status, stage: cb.json.review.stage, admission: cb.json.review.admission?.state ?? null } : null, code: cb.json?.code ?? null });

  // ---- S2 reads as the author, at once ----
  const routes = (id) => ({
    focus: `/verses/feed/item?postId=${id}&${qs}`,
    profileList: `/verses/users/subacc/${PERSONA}/posts?${qs}`,
    watch: `/verses/posts/${id}/watch?${qs}`,
    comments: `/verses/posts/${id}/comments?${qs}`,
    overview: `/rora/main/overview/subaccount/${PERSONA}/content?contentType=posts`,
    pool: `/verses/posts?${qs}`,
  });
  const has = (r, id) => r.text.includes(`"${id}"`) || r.text.includes(`:${id},`) || r.text.includes(`:${id}}`);
  out.S2 = {};
  for (const [label, id] of [["a_only_me", pa], ["b_staged", pb]]) {
    if (!id) continue;
    const R = routes(id), res = {};
    for (const [name, path] of Object.entries(R)) {
      const r = await call("GET", path);
      const m = r.json?.post?._moderation || r.json?.item?._moderation || r.json?._moderation || null;
      res[name] = { http: r.status, listsIt: has(r, id), moderation: m ? { viewerVisibility: m.viewerVisibility ?? null, admission: m.admission?.state ?? null, state: m.moderationState ?? null } : null,
        mediaInBody: id === pb ? /\.(png|webp|jpe?g)|"media":\[\{/.test(r.text) : null };
    }
    log({ step: `S2_author_reads_${label}`, postId: id, ...res });
    out.S2[label] = res;
  }
  // ---- S3: the same routes unauthenticated, and the public share resolver ----
  out.S3 = {};
  for (const [label, id] of [["a_only_me", pa], ["b_staged", pb]]) {
    if (!id) continue;
    const R = routes(id), res = {};
    for (const [name, path] of Object.entries(R)) { const r = await call("GET", path, { anon: true }); res[name] = { http: r.status, leaksContent: r.text.includes(TAG) || has(r, id) }; }
    const sh = await call("GET", `/api/share/resolve/verse-post/${id}`, { anon: true });
    res.shareResolver = { http: sh.status, code: sh.json?.code ?? null, leaksContent: sh.text.includes(TAG) || /\.(png|webp|jpe?g)/.test(sh.text) };
    log({ step: `S3_unauthenticated_${label}`, postId: id, ...res });
    out.S3[label] = res;
  }
  // (b) after its check releases it: the author's view, and the unauthenticated share resolver again
  if (pb) {
    const end = Date.now() + 5 * 60 * 1000; let last = null;
    while (Date.now() < end) { const r = await call("GET", routes(pb).focus); const m = r.json?.post?._moderation || r.json?.item?._moderation || {}; last = { http: r.status, admission: m.admission?.state ?? null, viewerVisibility: m.viewerVisibility ?? null }; if (last.admission === "released" || last.viewerVisibility === "full") break; await sleep(4000); }
    const sh = await call("GET", `/api/share/resolve/verse-post/${pb}`, { anon: true });
    log({ step: "S2b_after_release", author: last, unauthenticatedShare: { http: sh.status, code: sh.json?.code ?? null, leaksContent: sh.text.includes(TAG) } });
    out.S2.b_released = last;
  }

  // ---- S4 / S5 (counts, privileged READ ONLY) ----
  const db = await priv(async (q) => ({
    openResourceSteps: Number((await q("SELECT count(*) n FROM public.media_removal_steps WHERE kind = 'resource' AND completed_at IS NULL"))[0].n),
    steps: await q("SELECT left(entity_id,8) id, attempts, last_error_code err FROM public.media_removal_steps WHERE kind = 'resource' AND completed_at IS NULL ORDER BY 1"),
    storageObjects: Number((await q("SELECT count(*) n FROM storage.objects o JOIN public.verse_resources r ON r.storage_bucket = o.bucket_id AND r.storage_object_key = o.name JOIN public.media_removal_steps s ON s.kind = 'resource' AND s.entity_id = r.id::text AND s.completed_at IS NULL"))[0].n),
    admission: (await q("SELECT state, (decided_at IS NOT NULL) decided FROM public.media_admissions WHERE id = '7c1f0cca-4069-4838-892e-589036576b44'"))[0] || null,
    admissionPendingJobs: Number((await q("SELECT count(*) n FROM public.moderation_media_jobs WHERE admission_id = '7c1f0cca-4069-4838-892e-589036576b44' AND status = 'pending'"))[0].n),
    operationalHoldsOnDeleted: Number((await q("SELECT count(*) n FROM public.media_admissions ma JOIN public.verse_resources r ON r.id::text = ma.subject_id WHERE ma.subject_type = 'verse_resource' AND r.status = 'deleted' AND (ma.state = 'checking' OR (ma.state = 'awaiting_review' AND ma.human_decision IS NULL AND ma.hold_reason IN ('screening_unavailable','required_capability_unavailable','coverage_incomplete','unsupported_media_class','external_media_unverified')))"))[0].n),
  }));
  log({ step: "S4_S5_counts", ...db, steps: db.steps.map((s) => `${s.id}:${s.attempts}:${s.err}`) });
  out.S4 = { openResourceSteps: db.openResourceSteps, storageObjects: db.storageObjects }; out.S5 = { admission: db.admission, pendingJobs: db.admissionPendingJobs, operationalHoldsOnDeleted: db.operationalHoldsOnDeleted };
} catch (e) {
  log({ step: "error", message: String(e.message).slice(0, 200) });
  process.exitCode = 1;
} finally {
  for (const p of made) {
    const d = await call("DELETE", `/verses/aesthetic/posts/${p}?${qs}`);
    const after = await call("GET", `/verses/feed/item?postId=${p}&${qs}`);
    const g = await call("GET", `/verses/aesthetic/posts/get?postId=${p}&${qs}`);
    log({ step: "S10_delete_post", postId: p, status: d.status, deleted: d.json?.deleted ?? null, focusAfter: after.status, getAfter: g.status });
  }
  if (minted) { await dropSession({ sid: minted.sid, connectionString: conn }); log({ step: "session_dropped", account: USER }); }
  fs.writeFileSync(`${DIR}/smoke223-result.json`, JSON.stringify({ ...out, made }, null, 1));
}
