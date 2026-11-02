// PLATFORM-SWEEP release 2.2.2 smoke S2–S6 and S11 (proposal §3.7), as the designated test account mr.test (50).
// Verse 293 (channel_hub; 50 the only member; room 164 / channel 225) and Reader Verse 229 (D.1: an existing private,
// invite-only Reader Verse of account 50, 50 its only member; none is created). Real HTTP through Cloudflare. Session from
// R2.2.2's scripts/intelligence/e2eSession.mjs (a new session row, dropped after). Generated PNGs only. Ledger:
// smoke/ledger.jsonl. Prints ids, states, codes and counts only; never a cookie, token or content beyond [sweep-test].
//   S2  staged Verse post: stage -> status -> prescreen done -> Create (no files) -> author sees it as posted -> released;
//       stage published + reconciliationRequired; one composer_stage_consumers row; screening results unchanged by Create
//   S3  (i) a second Create naming S2's stage; (ii) a race: two concurrent Creates on one fresh stage (the only path to
//       migration 26's database rule); at most one post, one consumption row
//   S4  staged room message: stage -> keyed send (Idempotency-Key = op, stagedMedia) -> same key again -> released
//   S5  Reader work file A: staged; in no list; generic routes 404 to the owner, 401 unauthenticated; then discarded
//   S6  Reader work file B: staged then published at once; if still checking, the guard probe (database owner, rolled back)
//   S11 every post, message, work and resource deleted; the session dropped
//   node --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env smoke222.mjs
import fs from "node:fs";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mintSession, dropSession } from "/home/iamnaym0ri/rora-ps-release222/src/backend-logic/scripts/intelligence/e2eSession.mjs";
import { audit, priv, svc } from "./smoke-db.mjs";
const require = createRequire("/home/iamnaym0ri/rora-ps-release222/src/backend-logic/package.json");
const pg = require("pg");

const USER = 50, V = 293, RV = 229, VT = "aesthetic_club", ROOM = 164, CHAN = 225;
const API = "https://api.rorasocial.com";
const DIR = "/home/iamnaym0ri/rora-ps-release222/smoke";
const LEDGER = `${DIR}/ledger.jsonl`;
const UA = "Mozilla/5.0 rora-release-2-2-2-smoke";
const START = new Date(Date.now() - 1000);
const log = (o) => { const row = { at: new Date().toISOString(), ...o }; fs.appendFileSync(LEDGER, JSON.stringify(row) + "\n"); console.log(JSON.stringify(row)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const conn = process.env.DATABASE_URL;
const jar = new Map();
const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
const absorb = (r) => { for (const c of r.headers.getSetCookie?.() || []) { const [kv] = c.split(";"); const i = kv.indexOf("="); jar.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim()); } };
let csrf = null;
async function call(method, path, { body, form, headers: extra = {}, anon = false } = {}) {
  const headers = { "user-agent": UA, accept: "application/json", "x-requested-with": "XMLHttpRequest", origin: "https://rorasocial.com", referer: "https://rorasocial.com/", ...extra };
  if (!anon) { headers.cookie = cookie(); if (csrf && method !== "GET") headers["x-csrf-token"] = csrf; }
  if (body) headers["content-type"] = "application/json";
  const r = await fetch(`${API}${path}`, { method, headers, body: form || (body ? JSON.stringify(body) : undefined), redirect: "manual", signal: AbortSignal.timeout(120000) });
  if (!anon) absorb(r);
  let json = null; const ct = r.headers.get("content-type") || "";
  if (ct.includes("json")) { try { json = await r.json(); } catch {} } else { await r.arrayBuffer().catch(() => {}); }
  return { status: r.status, json };
}
const png = (label) => {
  const out = `${DIR}/media/${label}.png`;
  execFileSync("node", [`${DIR}/make-png.mjs`, out, `rora-2.2.2-smoke-${label}-${Date.now()}-${crypto.randomUUID()}`]);
  const bytes = fs.readFileSync(out);
  return { bytes, source: { name: `${label}.png`, type: "image/png", size: bytes.length, sha256: crypto.createHash("sha256").update(bytes).digest("hex") } };
};
const stageForm = (img) => { const f = new FormData(); f.append("source", JSON.stringify(img.source)); f.append("file", new Blob([img.bytes], { type: "image/png" }), img.source.name); return f; };
const qs = `verseType=${VT}&verseId=${V}`;
const stageRow = async (prefix) => (await priv(async (q) => ({ r: await q("SELECT id, sha256, status FROM public.media_upload_stages WHERE owner_user_id = $1 AND intended_use LIKE $2 AND created_at >= $3 ORDER BY created_at DESC LIMIT 1", [USER, prefix + "%", START]) }))).r[0] || null;
const consumers = async (stageId) => Number((await priv(async (q) => ({ n: (await q("SELECT count(*) n FROM public.composer_stage_consumers WHERE stage_id = $1", [stageId]))[0].n }))).n);
const msr = async (sha) => (await priv(async (q) => ({ r: await q("SELECT capability, provider, status FROM public.media_screening_results WHERE owner_user_id = $1 AND sha256 = $2 ORDER BY 1, 2", [USER, sha]) }))).r;
const prescreen = async (sha) => (await priv(async (q) => ({ r: await q("SELECT id, surface, status, outcome FROM public.media_prescreen_jobs WHERE owner_user_id = $1 AND sha256 = $2", [USER, sha]) }))).r[0] || null;
const postsSince = async () => Number((await priv(async (q) => ({ n: (await q("SELECT count(*) n FROM public.rora_posts WHERE user_id::text = $1 AND verse_id::text = $2 AND created_at >= $3", [String(USER), String(V), START]))[0].n }))).n);
const until = async (label, fn, ok, ms = 8 * 60 * 1000, step = 4000) => { const end = Date.now() + ms; let v, last = ""; while (Date.now() < end) { v = await fn(); const k = JSON.stringify(v); if (k !== last) { log({ step: label, value: v }); last = k; } if (ok(v)) return v; await sleep(step); } return v; };
const out = { startedAt: START.toISOString() };
const made = { posts: [], messages: [], works: [], resources: [], readerStages: [] };
let minted = null, firstCreateAt = null;

try {
  minted = await mintSession({ userId: USER, connectionString: conn, secret: process.env.SESSION_SECRET, ttlMs: 50 * 60 * 1000 });
  const [k, v] = minted.cookie.split("="); jar.set(k, v);
  log({ step: "session_minted", account: USER, ttlMinutes: 50 });
  const t = await call("GET", "/rora/main/csrf"); csrf = t.json?.token;
  const me = await call("GET", "/rora/main/me");
  const meId = me.json?.user?.id ?? me.json?.id ?? me.json?.account?.id ?? null;
  log({ step: "auth", csrf: t.status, me: me.status, meIsTestAccount: String(meId) === String(USER) });
  if (t.status !== 200 || !csrf || String(meId) !== String(USER)) throw new Error("session not accepted");
  const rt = await call("GET", `/verses/${RV}/reader/runtime`);
  log({ step: "reader_runtime_229", status: rt.status, code: rt.json?.code ?? null });

  // ---- S2: staged Verse post ----
  const opA = crypto.randomUUID(), imgA = png("s2-post");
  const st = await call("POST", `/verses/aesthetic/posts/uploads/${opA}/0?${qs}`, { form: stageForm(imgA) });
  log({ step: "S2_stage", op: opA, status: st.status, state: st.json?.state ?? null, contract: st.json?.contract ?? null, code: st.json?.code ?? null });
  if (![200, 201].includes(st.status)) throw new Error("S2 stage failed");
  const ss = await call("POST", `/verses/aesthetic/posts/uploads/${opA}/0/status?${qs}`, { body: { source: imgA.source } });
  log({ step: "S2_stage_status", status: ss.status, state: ss.json?.state ?? null });
  const sA = await stageRow("verse_post-media-v1:");
  log({ step: "S2_stage_row", stageId: sA?.id ?? null, storedSha256: sA?.sha256 ?? null, status: sA?.status ?? null });
  const jobA = await until("S2_prescreen", () => prescreen(sA.sha256), (j) => j && ["done", "failed", "skipped"].includes(j.status));
  const msrBefore = await msr(sA.sha256);
  log({ step: "S2_screening_results_before_create", count: msrBefore.length, rows: msrBefore.map((x) => `${x.capability}/${x.provider}/${x.status}`) });
  const metaA = { verseType: VT, verseId: V, visibility: "private", caption: "[sweep-test] release 2.2.2 smoke S2: generated colour squares", hashtags: [],
    stagedMedia: { operationId: opA, items: [{ slot: 0, source: imgA.source, alt: "", isCover: true }] } };
  const fA = new FormData(); fA.append("meta", JSON.stringify(metaA));
  firstCreateAt = Date.now();
  const cA = await call("POST", "/verses/aesthetic/posts/create", { form: fA });
  const postA = cA.json?.postId ?? cA.json?.post?.id ?? null; if (postA) made.posts.push(postA);
  log({ step: "S2_create", status: cA.status, postId: postA, review: cA.json?.review ? { status: cA.json.review.status, reason: cA.json.review.reason, stage: cA.json.review.stage, admission: cA.json.review.admission?.state ?? null } : null, mediaCount: cA.json?.post?.media?.length ?? null, code: cA.json?.code ?? null });
  if (!postA) throw new Error("S2 create failed");
  const authorRead = async () => { const g = await call("GET", `/verses/aesthetic/posts/get?postId=${postA}&${qs}`); const m = g.json?.post?._moderation || {}; return { http: g.status, moderationState: m.moderationState ?? null, viewerVisibility: m.viewerVisibility ?? null, admission: m.admission?.state ?? null, reviewStage: m.review?.stage ?? null }; };
  const anonRead = async () => { const g = await call("GET", `/api/share/resolve/verse-post/${postA}`, { anon: true }); return { http: g.status, code: g.json?.code ?? null }; };
  const a0 = await authorRead(), n0 = await anonRead();
  log({ step: "S2_reads_just_after_create", author: a0, unauthenticated: n0 });
  const a1 = await until("S2_author_read_until_released", authorRead, (x) => x.admission === "released" || x.moderationState === "visible");
  const n1 = await anonRead();
  log({ step: "S2_unauthenticated_after_release", unauthenticated: n1 });
  const ssAfter = await call("POST", `/verses/aesthetic/posts/uploads/${opA}/0/status?${qs}`, { body: { source: imgA.source } });
  const nConsA = await consumers(sA.id);
  const msrAfter = await msr(sA.sha256);
  log({ step: "S2_after", stageStatus: { http: ssAfter.status, state: ssAfter.json?.state ?? null, reconciliationRequired: ssAfter.json?.reconciliationRequired ?? null }, consumptionRows: nConsA,
    screeningResultsUnchanged: JSON.stringify(msrBefore) === JSON.stringify(msrAfter), screeningResultsAfter: msrAfter.length });
  out.S2 = { stage: st.json?.state, contract: st.json?.contract, prescreen: jobA && { status: jobA.status, outcome: jobA.outcome, surface: jobA.surface }, create: { http: cA.status, review: cA.json?.review ?? null },
    authorJustAfter: a0, authorReleased: a1, unauthenticated: [n0, n1], stageAfter: ssAfter.json?.state, reconciliationRequired: ssAfter.json?.reconciliationRequired, consumptionRows: nConsA, reused: msrBefore.length > 0 && JSON.stringify(msrBefore) === JSON.stringify(msrAfter) };

  // ---- S3 (i): a second Create naming S2's stage ----
  const before3 = await postsSince();
  const f3 = new FormData(); f3.append("meta", JSON.stringify({ ...metaA, caption: "[sweep-test] release 2.2.2 smoke S3: second create" }));
  const c3 = await call("POST", "/verses/aesthetic/posts/create", { form: f3 });
  if (c3.json?.postId) made.posts.push(c3.json.postId);
  const after3 = await postsSince();
  log({ step: "S3_second_create_sequential", status: c3.status, code: c3.json?.code ?? null, reason: c3.json?.reason ?? null, postId: c3.json?.postId ?? null, postsSinceStart: { before: before3, after: after3 }, consumptionRowsForS2Stage: await consumers(sA.id) });
  // ---- S3 (ii): the race on a fresh stage ----
  const opR = crypto.randomUUID(), imgR = png("s3-race");
  const sr = await call("POST", `/verses/aesthetic/posts/uploads/${opR}/0?${qs}`, { form: stageForm(imgR) });
  log({ step: "S3_race_stage", op: opR, status: sr.status, state: sr.json?.state ?? null });
  const sR = await stageRow("verse_post-media-v1:");
  const metaR = { verseType: VT, verseId: V, visibility: "private", caption: "[sweep-test] release 2.2.2 smoke S3: race", hashtags: [], stagedMedia: { operationId: opR, items: [{ slot: 0, source: imgR.source, alt: "", isCover: true }] } };
  const beforeR = await postsSince();
  const race = await Promise.all([0, 1].map(() => { const f = new FormData(); f.append("meta", JSON.stringify(metaR)); return call("POST", "/verses/aesthetic/posts/create", { form: f }); }));
  for (const r of race) if (r.json?.postId) made.posts.push(r.json.postId);
  const afterR = await postsSince();
  log({ step: "S3_race_two_concurrent_creates", answers: race.map((r) => ({ status: r.status, code: r.json?.code ?? null, reason: r.json?.reason ?? null, postId: r.json?.postId ?? null })), postsSinceStart: { before: beforeR, after: afterR }, consumptionRows: sR ? await consumers(sR.id) : null });
  out.S3 = { sequential: { http: c3.status, code: c3.json?.code, reason: c3.json?.reason, newPosts: after3 - before3 }, race: { answers: race.map((r) => [r.status, r.json?.code ?? null, r.json?.reason ?? null]), newPosts: afterR - beforeR } };

  // ---- S4: staged room message ----
  const opM = crypto.randomUUID(), imgM = png("s4-room");
  const sm = await call("POST", `/verses/chat/uploads/${opM}/0?${qs}`, { form: stageForm(imgM) });
  log({ step: "S4_stage", op: opM, status: sm.status, state: sm.json?.state ?? null, contract: sm.json?.contract ?? null, code: sm.json?.code ?? null });
  const sM = await stageRow("verse_room-media-v1:");
  const roomForm = () => { const f = new FormData(); for (const [kk, vv] of Object.entries({ verseType: VT, verseId: String(V), channelKey: "main", room_id: String(ROOM), channel_id: String(CHAN), content: "[sweep-test] release 2.2.2 smoke S4", stagedMedia: JSON.stringify({ operationId: opM, items: [{ slot: 0, source: imgM.source }] }) })) f.append(kk, vv); return f; };
  const s4a = await call("POST", "/verses/chat/send", { form: roomForm(), headers: { "Idempotency-Key": opM } });
  const msgM = s4a.json?.message?.id ?? null; if (msgM) made.messages.push(msgM);
  log({ step: "S4_send", status: s4a.status, messageId: msgM, operation: s4a.json?.operation ?? null, admission: s4a.json?.message?._moderation?.admission?.state ?? null, code: s4a.json?.code ?? null });
  const s4b = await call("POST", "/verses/chat/send", { form: roomForm(), headers: { "Idempotency-Key": opM } });
  log({ step: "S4_repeat", status: s4b.status, sameMessage: s4b.json?.message?.id === msgM, replayed: s4b.json?.operation?.replayed ?? null, routingSource: s4b.json?.routing?.source ?? null });
  const rows4 = await priv(async (q) => ({ msgs: Number((await q("SELECT count(*) n FROM public.verse_chat_messages WHERE client_operation_id = $1", [opM]))[0].n), receipts: Number((await q("SELECT count(*) n FROM public.verse_chat_operation_receipts WHERE user_id = $1 AND operation_id = $2", [USER, opM]))[0].n) }));
  const cons4 = sM ? await consumers(sM.id) : null;
  log({ step: "S4_rows", messagesWithOperation: rows4.msgs, receipts: rows4.receipts, consumptionRows: cons4 });
  const adm4 = msgM ? await until("S4_admission", async () => ((await priv(async (q) => ({ r: await q("SELECT state FROM public.media_admissions WHERE subject_type = 'verse_chat_message' AND subject_id = $1 ORDER BY updated_at DESC NULLS LAST LIMIT 1", [msgM]) }))).r[0]?.state ?? null), (s) => s && !["pending", "checking", "queued"].includes(s)) : null;
  out.S4 = { stage: sm.json?.state, send: s4a.status, replayed: s4b.json?.operation?.replayed === true && s4b.json?.message?.id === msgM, rows: rows4, consumptionRows: cons4, admission: adm4 };

  // ---- S5: Reader work file A: unreachable before Publish, then discarded ----
  const opW = crypto.randomUUID(), imgW = png("s5-reader");
  const fw = new FormData(); fw.append("file", new Blob([imgW.bytes], { type: "image/png" }), imgW.source.name); fw.append("title", "[sweep-test] reader 2.2.2 file");
  const sw = await call("POST", `/verses/${RV}/reader/work-files/${opW}`, { form: fw });
  const ridW = sw.json?.file?.resourceId ?? null; made.readerStages.push(opW);
  log({ step: "S5_stage", op: opW, status: sw.status, state: sw.json?.state ?? null, contract: sw.json?.contract ?? null, review: sw.json?.review ?? null, resourceId: ridW, code: sw.json?.code ?? null });
  if (ridW) {
    const sts = await call("GET", `/verses/${RV}/reader/work-files/${opW}`);
    const lib = await call("GET", `/verses/${RV}/resources`);
    const shelf = await call("GET", `/verses/${RV}/resources?scope_type=verse&limit=24`);
    const inList = (j) => JSON.stringify(j || {}).includes(ridW);
    const owner = {}, anon = {};
    for (const p of ["", "/access", "/content"]) { owner[p || "/"] = (await call("GET", `/verses/${RV}/resources/${ridW}${p}`)).status; anon[p || "/"] = (await call("GET", `/verses/${RV}/resources/${ridW}${p}`, { anon: true })).status; }
    const row = (await priv(async (q) => ({ r: await q("SELECT visibility, moderation_status, metadata->>'authority' authority, metadata->>'bindingStatus' binding FROM public.verse_resources WHERE id = $1", [ridW]) }))).r[0];
    log({ step: "S5_unreachable_before_publish", statusRead: { http: sts.status, state: sts.json?.state ?? null }, inLibraryList: inList(lib.json), libraryHttp: lib.status, inReferenceShelf: inList(shelf.json), shelfHttp: shelf.status, genericRoutesOwner: owner, genericRoutesUnauthenticated: anon, row });
    const dw = await call("DELETE", `/verses/${RV}/reader/work-files/${opW}`);
    log({ step: "S5_discard", status: dw.status, state: dw.json?.state ?? null, discarded: dw.json?.discarded ?? null });
    if (dw.json?.discarded) made.readerStages.splice(made.readerStages.indexOf(opW), 1);
    out.S5 = { stage: sw.json?.state, statusRead: sts.json?.state, inLibraryList: inList(lib.json), inReferenceShelf: inList(shelf.json), owner, anon, row, discarded: dw.json?.discarded ?? null };
  }

  // ---- S6: Reader work file B, published at once; the guard probe while it is still checking ----
  const wait = 65000 - (Date.now() - firstCreateAt); if (wait > 0) { log({ step: "S6_wait_for_create_rate_window", ms: wait }); await sleep(wait); }
  const opB = crypto.randomUUID(), imgB = png("s6-reader");
  const fb = new FormData(); fb.append("file", new Blob([imgB.bytes], { type: "image/png" }), imgB.source.name); fb.append("title", "[sweep-test] reader 2.2.2 work file");
  const sb = await call("POST", `/verses/${RV}/reader/work-files/${opB}`, { form: fb });
  const ridB = sb.json?.file?.resourceId ?? null; made.readerStages.push(opB);
  const keyB = crypto.randomUUID();
  const fp = new FormData(); fp.append("meta", JSON.stringify({ verseId: RV, verseType: VT, idempotencyKey: keyB, caption: "[sweep-test] release 2.2.2 smoke S6", visibility: "private", hashtags: [],
    reader: { kind: "work", title: "[sweep-test] reader 2.2.2 work", resourceIds: [ridB], discussionEnabled: false } }));
  const pb = await call("POST", "/verses/aesthetic/posts/create", { form: fp, headers: { "Idempotency-Key": keyB } });
  const work = pb.json?.postId ?? null; if (work) { made.works.push(work); made.readerStages.splice(made.readerStages.indexOf(opB), 1); made.resources.push(ridB); }
  log({ step: "S6_stage_then_publish", op: opB, stageHttp: sb.status, stageReview: sb.json?.review ?? null, resourceId: ridB, publishHttp: pb.status, workId: work,
    review: pb.json?.review ? { status: pb.json.review.status, reason: pb.json.review.reason, stage: pb.json.review.stage, admission: pb.json.review.admission?.state ?? null } : null, code: pb.json?.code ?? null });
  if (work) {
    // The guard probe: the database owner, one transaction, ALWAYS rolled back.
    const c = new pg.Client({ connectionString: conn, application_name: "rora-release222-guard-probe" }); await c.connect();
    const probe = { at: new Date().toISOString() };
    try {
      await c.query("BEGIN"); await c.query("SET LOCAL lock_timeout = '5s'");
      probe.waiting = (await c.query("SELECT cardinality(public.reader_work_file_waiting_v1($1)) n", [work])).rows[0].n;
      probe.before = (await c.query("SELECT visibility_state, decision_state FROM public.moderation_subject_state WHERE subject_type = 'post' AND subject_id = $1", [String(work)])).rows[0] || null;
      if (probe.waiting > 0) {
        await c.query("SAVEPOINT p");
        try { await c.query("UPDATE public.moderation_subject_state SET visibility_state = 'visible', decision_state = 'clean', updated_at = now() WHERE subject_type = 'post' AND subject_id = $1", [String(work)]); probe.result = "NOT REFUSED"; }
        catch (e) { probe.result = { code: e.code, message: String(e.message).slice(0, 80) }; await c.query("ROLLBACK TO SAVEPOINT p"); }
        probe.afterInTx = (await c.query("SELECT visibility_state, decision_state FROM public.moderation_subject_state WHERE subject_type = 'post' AND subject_id = $1", [String(work)])).rows[0] || null;
      } else probe.result = "not observable: the file had already cleared at Publish";
    } finally { await c.query("ROLLBACK").catch(() => {}); probe.rolledBack = true; await c.end(); }
    log({ step: "S6_guard_probe", ...probe });
    const wr = async () => { const g = await call("GET", `/verses/${RV}/reader/works/${work}`); const m = g.json?.work?._moderation || g.json?._moderation || {}; return { http: g.status, moderationState: m.moderationState ?? null, viewerVisibility: m.viewerVisibility ?? null, admission: m.admission?.state ?? null, reviewStage: m.review?.stage ?? null }; };
    const released = await until("S6_work_until_released", wr, (x) => x.moderationState === "visible" || x.admission === "released" || x.http === 404);
    const db6 = await priv(async (q) => ({ s: (await q("SELECT visibility_state, decision_state, metadata->'readerWorkFiles'->>'decision' decision FROM public.moderation_subject_state WHERE subject_type = 'post' AND subject_id = $1", [String(work)]))[0] || null,
      cleared: Number((await q("SELECT count(*) n FROM public.moderation_events WHERE subject_type = 'post' AND subject_id = $1 AND event_type = 'cleared' AND actor_type = 'system'", [String(work)]))[0].n),
      res: (await q("SELECT visibility, metadata->>'authority' authority, metadata->>'bindingStatus' binding, metadata->'stage'->>'consumedBy' consumed_by FROM public.verse_resources WHERE id = $1", [ridB]))[0] || null }));
    const stB = await call("GET", `/verses/${RV}/reader/work-files/${opB}`);
    const resB = await call("GET", `/verses/${RV}/resources/${ridB}`);
    log({ step: "S6_after", work: released, db: db6, stageStatus: { http: stB.status, state: stB.json?.state ?? null, workId: stB.json?.workId ?? null }, resourceOwnerHttp: resB.status });
    out.S6 = { publish: { http: pb.status, review: pb.json?.review ?? null }, probe, released, db: db6, stage: stB.json?.state };
  }
} catch (e) {
  log({ step: "error", message: String(e.message).slice(0, 200) });
  process.exitCode = 1;
} finally {
  // ---- S11: reverse ----
  for (const w of [...made.works]) {
    const g = await call("GET", `/verses/${RV}/reader/works/${w}`);
    const upd = g.json?.work?.updatedAt ?? g.json?.updatedAt ?? null;
    const d = await call("DELETE", `/verses/${RV}/reader/works/${w}`, { body: { expectedUpdatedAt: upd } });
    const after = await call("GET", `/verses/${RV}/reader/works/${w}`);
    log({ step: "S11_delete_work", workId: w, status: d.status, deleted: d.json?.deleted ?? null, code: d.json?.code ?? null, getAfter: after.status });
  }
  for (const rid of [...made.resources]) {
    const d = await call("DELETE", `/verses/${RV}/resources/${rid}`);
    log({ step: "S11_delete_resource", resourceId: rid, status: d.status, code: d.json?.code ?? null });
  }
  for (const op of [...made.readerStages]) { const d = await call("DELETE", `/verses/${RV}/reader/work-files/${op}`); log({ step: "S11_discard_reader_stage", op, status: d.status, state: d.json?.state ?? null }); }
  for (const m of [...made.messages]) {
    const d = await call("DELETE", `/verses/chat/messages/${m}`, { body: { verseType: VT, verseId: V, room_id: ROOM, channel_id: CHAN } });
    log({ step: "S11_delete_message", messageId: m, status: d.status, deleted: d.json?.deleted ?? null, code: d.json?.code ?? null });
  }
  for (const p of [...new Set(made.posts)]) {
    const d = await call("DELETE", `/verses/aesthetic/posts/${p}?${qs}`);
    const after = await call("GET", `/verses/aesthetic/posts/get?postId=${p}&${qs}`);
    log({ step: "S11_delete_post", postId: p, status: d.status, deleted: d.json?.deleted ?? null, code: d.json?.code ?? null, getAfter: after.status });
  }
  if (minted) { await dropSession({ sid: minted.sid, connectionString: conn }); log({ step: "session_dropped", account: USER }); }
  fs.writeFileSync(`${DIR}/smoke222-result.json`, JSON.stringify({ ...out, made }, null, 1));
}
