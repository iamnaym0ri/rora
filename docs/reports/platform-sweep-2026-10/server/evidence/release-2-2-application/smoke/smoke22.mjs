// PLATFORM-SWEEP release 2.2 smoke S2–S6 and S10 (proposal §3.8): as the designated test account mr.test (50) in its
// private Verse 293 (channel_hub recipe; 50 is the only member). Real HTTP path through Cloudflare (api.rorasocial.com).
//   S2 presend reuse: stage one benign generated PNG as a Hub attachment (stage on selection), wait for its L2 prescreen
//      job to finish, count media_screening_results for (50, the stored sha256), Send, wait for the message's admission,
//      count again: the Send must make no second provider answer; the message is released.
//   S3 room retry status: a keyed POST /verses/chat/send (Idempotency-Key), the same key again, the status read, delete,
//      the status read again (410 operation_committed_unavailable, no content).
//   S4 Hub receipt: a text-only Hub send with action key X, the lookup, delete, the lookup again, a never-sent key Y, then
//      a POST replay of X (410 CHANNEL_HUB_SEND_COMMITTED_UNAVAILABLE, writes nothing), one tombstone for X.
//   S5 the object fence: media_object_withholds_v1() complete and empty; withholds/events 0; S2's attachment is served.
//   S6 re-check OFF: mode off, items 0.
//   S10 reverse: every message deleted (S3's and S4's deletions are part of the checks), the session dropped.
// Session: R2.2's scripts/intelligence/e2eSession.mjs mints a NEW session row and drops it. Ledger: smoke/ledger.jsonl.
// Prints ids, states, codes and counts only; never a cookie, token or content beyond the [sweep-test] labels.
//   node --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env smoke22.mjs
import fs from "node:fs";
import crypto from "node:crypto";
import { mintSession, dropSession } from "/home/iamnaym0ri/rora-ps-release22/src/backend-logic/scripts/intelligence/e2eSession.mjs";
import { audit, priv, svc } from "./smoke-db.mjs";

const USER = 50, VERSE = 293;
const API = "https://api.rorasocial.com";
const DIR = "/home/iamnaym0ri/rora-ps-release22/smoke";
const PNG = `${DIR}/media/s2-benign.png`;
const LEDGER = `${DIR}/ledger.jsonl`;
const UA = "Mozilla/5.0 rora-release-2-2-smoke";
const START = new Date();
const log = (o) => { const row = { at: new Date().toISOString(), ...o }; fs.appendFileSync(LEDGER, JSON.stringify(row) + "\n"); console.log(JSON.stringify(row)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const conn = process.env.DATABASE_URL;
const jar = new Map();
const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
const absorb = (r) => { for (const c of r.headers.getSetCookie?.() || []) { const [kv] = c.split(";"); const i = kv.indexOf("="); jar.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim()); } };
let csrf = null;
async function call(method, path, { body, form, headers: extra = {} } = {}) {
  const headers = { "user-agent": UA, accept: "application/json", "x-requested-with": "XMLHttpRequest", origin: "https://rorasocial.com", referer: "https://rorasocial.com/", cookie: cookie(), ...extra };
  if (csrf && method !== "GET") headers["x-csrf-token"] = csrf;
  if (body) headers["content-type"] = "application/json";
  const r = await fetch(`${API}${path}`, { method, headers, body: form || (body ? JSON.stringify(body) : undefined), redirect: "manual", signal: AbortSignal.timeout(120000) });
  absorb(r); let json = null; let raw = null;
  const ct = r.headers.get("content-type") || "";
  if (ct.includes("json")) { try { json = await r.json(); } catch {} } else { raw = Buffer.from(await r.arrayBuffer()); }
  return { status: r.status, json, raw, ct };
}
const short = (j) => j && Object.fromEntries(Object.entries(j).filter(([k]) => !["content", "body", "message", "result", "receipt"].includes(k)));
const out = { startedAt: START.toISOString() };
const made = []; // { kind, id, roomId, channelId } to delete in finally
let minted = null, R = null, C = null, SLUG = null;

const del = async (messageId, label) => {
  const d = await call("DELETE", `/verses/chat/messages/${messageId}`, { body: { verseType: "channel_hub", verseId: VERSE, room_id: R, channel_id: C } });
  log({ step: `delete_${label}`, messageId, status: d.status, ok: d.json?.ok ?? null, deleted: d.json?.deleted ?? null, code: d.json?.code ?? null });
  const i = made.findIndex((m) => m.id === messageId); if (d.status === 200 && i >= 0) made.splice(i, 1);
  return d;
};
const msgCountSinceStart = () => priv(async (q) => ({ n: Number((await q("SELECT count(*) n FROM public.verse_chat_messages WHERE room_id = $1 AND channel_id = $2 AND created_at >= $3", [R, C, START]))[0].n) }));

try {
  minted = await mintSession({ userId: USER, connectionString: conn, secret: process.env.SESSION_SECRET, ttlMs: 50 * 60 * 1000 });
  const [k, v] = minted.cookie.split("="); jar.set(k, v);
  log({ step: "session_minted", account: USER, ttlMinutes: 50 });
  const t = await call("GET", "/rora/main/csrf"); csrf = t.json?.token;
  const me = await call("GET", "/rora/main/me");
  const meId = me.json?.user?.id ?? me.json?.id ?? me.json?.account?.id ?? null;
  log({ step: "auth", csrf: t.status, me: me.status, meIsTestAccount: String(meId) === String(USER) });
  if (t.status !== 200 || !csrf || me.status !== 200 || String(meId) !== String(USER)) throw new Error("session not accepted");

  // Target: a readable channel with posting enabled in Verse 293's Channel Hub.
  const ws = await call("GET", `/verses/${VERSE}/channel-hub/wall-summary?limit=30`);
  const chans = (ws.json?.rooms || []).flatMap((r) => (r.channels || []).map((c) => ({ ...c, roomId: c.roomId ?? r.id })));
  const pick = chans.find((c) => c.access === "readable" && c.postingState === "enabled");
  log({ step: "target", status: ws.status, rooms: ws.json?.rooms?.length ?? null, channels: chans.length, picked: pick ? { roomId: pick.roomId, channelId: pick.id, postingState: pick.postingState } : null });
  if (!pick) throw new Error("no postable channel in Verse 293");
  R = Number(pick.roomId); C = Number(pick.id); SLUG = pick.slug || "general";

  // ---- S2 part 1: stage on selection ----
  const A = crypto.randomUUID();
  const png = fs.readFileSync(PNG);
  const fd = new FormData();
  fd.append("version", "1"); fd.append("actionKey", A); fd.append("roomId", String(R)); fd.append("channelId", String(C)); fd.append("ordinal", "0");
  fd.append("attachment", new Blob([png], { type: "image/png" }), "s2-benign.png");
  const st = await call("POST", `/verses/${VERSE}/channel-hub/attachments/stage`, { form: fd });
  const stageId = st.json?.stageId ?? null;
  log({ step: "S2_stage", actionKey: A, status: st.status, stageId, stageStatus: st.json?.status ?? null, replayed: st.json?.replayed ?? null, mediaClass: st.json?.attachment?.mediaClass ?? null, code: st.json?.code ?? null, uploadedSha256: crypto.createHash("sha256").update(png).digest("hex") });
  out.S2 = { actionKey: A, stage: { status: st.status, stageStatus: st.json?.status, stageId } };
  if (st.status !== 200 || !stageId) throw new Error("S2 stage failed");
  const attachName = st.json?.attachment?.name || "s2-benign.png", attachMime = st.json?.attachment?.mimeType || "image/png";

  // The prescreen job for (50, the stored digest); the server re-encodes images, so the digest is read server-side.
  let job = null; const jDeadline = Date.now() + 8 * 60 * 1000; let lastJob = "";
  while (Date.now() < jDeadline) {
    const r = await priv(async (q) => ({ jobs: await q("SELECT id, sha256, surface, media_class, status, outcome, attempts FROM public.media_prescreen_jobs WHERE owner_user_id = $1 AND created_at >= $2 ORDER BY id", [USER, START]) }));
    job = r.jobs[0] || null;
    const key = JSON.stringify(r.jobs.map((j) => [j.id, j.status, j.outcome]));
    if (key !== lastJob) { log({ step: "S2_prescreen_poll", jobs: r.jobs.map((j) => ({ id: Number(j.id), sha256: j.sha256, surface: j.surface, class: j.media_class, status: j.status, outcome: j.outcome, attempts: j.attempts })) }); lastJob = key; }
    if (job && ["done", "failed", "skipped"].includes(job.status)) break;
    await sleep(5000);
  }
  out.S2.prescreen = job && { id: Number(job.id), sha256: job.sha256, surface: job.surface, status: job.status, outcome: job.outcome };
  const SHA = job?.sha256 || null;
  const msrCount = async () => priv(async (q) => ({ rows: await q("SELECT capability, provider, status FROM public.media_screening_results WHERE owner_user_id = $1 AND sha256 = $2 ORDER BY capability, provider", [USER, SHA]) }));
  const msrBefore = SHA ? await msrCount() : null;
  log({ step: "S2_screening_results_before_send", sha256: SHA, count: msrBefore?.rows.length ?? null, rows: msrBefore?.rows.map((x) => `${x.capability}/${x.provider}/${x.status}`) ?? null });
  out.S2.resultsBeforeSend = msrBefore?.rows.length ?? null;

  // ---- S3: room retry status (independent of S2's wait) ----
  const B = crypto.randomUUID();
  const roomForm = () => { const f = new FormData(); for (const [kk, vv] of Object.entries({ verseType: "channel_hub", verseId: String(VERSE), channelKey: SLUG, room_id: String(R), channel_id: String(C), content: "[sweep-test] release 2.2 smoke S3: keyed room send" })) f.append(kk, vv); return f; };
  const s3a = await call("POST", "/verses/chat/send", { form: roomForm(), headers: { "Idempotency-Key": B } });
  const s3id = s3a.json?.message?.id ?? null; if (s3id) made.push({ kind: "room", id: s3id });
  log({ step: "S3_send", operationId: B, status: s3a.status, messageId: s3id, operation: s3a.json?.operation ?? null, routingSource: s3a.json?.routing?.source ?? null, code: s3a.json?.code ?? null });
  const s3b = await call("POST", "/verses/chat/send", { form: roomForm(), headers: { "Idempotency-Key": B } });
  log({ step: "S3_repeat", operationId: B, status: s3b.status, messageId: s3b.json?.message?.id ?? null, sameMessage: s3b.json?.message?.id === s3id, operation: s3b.json?.operation ?? null, routingSource: s3b.json?.routing?.source ?? null });
  const s3rows = await priv(async (q) => ({ receipts: Number((await q("SELECT count(*) n FROM public.verse_chat_operation_receipts WHERE user_id = $1 AND operation_id = $2", [USER, B]))[0].n), messages: Number((await q("SELECT count(*) n FROM public.verse_chat_messages WHERE client_operation_id = $1", [B]))[0].n) }));
  log({ step: "S3_rows_after_repeat", operationId: B, receipts: s3rows.receipts, messages: s3rows.messages });
  const s3s1 = await call("GET", `/verses/chat/operations/${B}`);
  log({ step: "S3_status", operationId: B, status: s3s1.status, state: s3s1.json?.state ?? null, committed: s3s1.json?.committed ?? null, contract: s3s1.json?.contract ?? null, messageId: s3s1.json?.messageId ?? null, ownerProjection: Boolean(s3s1.json?.result?.message?.id === s3id && s3s1.json?.result?.message?._moderation) });
  if (s3id) await del(s3id, "S3");
  const s3s2 = await call("GET", `/verses/chat/operations/${B}`);
  log({ step: "S3_status_after_delete", operationId: B, status: s3s2.status, body: short(s3s2.json), hasContent: Boolean(s3s2.json && ("result" in s3s2.json || "message" in s3s2.json || "content" in s3s2.json)) });
  out.S3 = { send: s3a.status, replayed: s3b.json?.operation?.replayed === true && s3b.json?.message?.id === s3id, rows: s3rows, status: s3s1.json?.state, statusAfterDelete: { http: s3s2.status, code: s3s2.json?.code, hasContent: Boolean(s3s2.json && ("result" in s3s2.json || "message" in s3s2.json)) } };

  // ---- S4: Hub receipt (text only) ----
  const X = crypto.randomUUID(), Y = crypto.randomUUID();
  const hubBody = (key) => ({ version: 1, actionKey: key, target: { verseId: VERSE, roomId: R, channelId: C }, body: "[sweep-test] release 2.2 smoke S4: hub receipt", replyToMessageId: null, attachments: [] });
  const lookup = (key) => call("GET", `/verses/${VERSE}/channel-hub/messages/send-receipts/${key}?roomId=${R}&channelId=${C}`);
  const s4a = await call("POST", `/verses/${VERSE}/channel-hub/messages/send`, { body: hubBody(X) });
  const s4id = s4a.json?.messageId ?? null; if (s4id) made.push({ kind: "hub", id: s4id });
  log({ step: "S4_send", actionKey: X, status: s4a.status, messageId: s4id, sendStatus: s4a.json?.status ?? null, replayed: s4a.json?.replayed ?? null, code: s4a.json?.code ?? null });
  const s4l1 = await lookup(X);
  log({ step: "S4_lookup_X", status: s4l1.status, state: s4l1.json?.state ?? null, exactReplayAllowed: s4l1.json?.exactReplayAllowed ?? null, receiptStatus: s4l1.json?.receipt?.status ?? null, receiptMessage: s4l1.json?.receipt?.messageId === s4id, contract: s4l1.json?.contract ?? null });
  if (s4id) await del(s4id, "S4");
  const s4l2 = await lookup(X);
  log({ step: "S4_lookup_X_after_delete", status: s4l2.status, state: s4l2.json?.state ?? null, reason: s4l2.json?.reason ?? null, exactReplayAllowed: s4l2.json?.exactReplayAllowed ?? null });
  const s4l3 = await lookup(Y);
  log({ step: "S4_lookup_Y_never_sent", actionKey: Y, status: s4l3.status, state: s4l3.json?.state ?? null, reason: s4l3.json?.reason ?? null, exactReplayAllowed: s4l3.json?.exactReplayAllowed ?? null });
  const beforeReplay = await msgCountSinceStart();
  const s4r = await call("POST", `/verses/${VERSE}/channel-hub/messages/send`, { body: hubBody(X) });
  if (s4r.json?.messageId && s4r.status === 200) made.push({ kind: "hub", id: s4r.json.messageId });
  const afterReplay = await msgCountSinceStart();
  const s4rows = await priv(async (q) => ({ receiptsX: Number((await q("SELECT count(*) n FROM public.channel_hub_send_receipts WHERE actor_user_id = $1 AND verse_id = $2 AND action_id = $3", [USER, VERSE, X]))[0].n), tombstonesX: Number((await q("SELECT count(*) n FROM public.channel_hub_send_receipt_tombstones WHERE actor_user_id = $1 AND verse_id = $2 AND action_id = $3", [USER, VERSE, X]))[0].n) }));
  log({ step: "S4_replay_X", status: s4r.status, code: s4r.json?.code ?? null, messageId: s4r.json?.messageId ?? null, messagesInChannelSinceStart: { before: beforeReplay.n, after: afterReplay.n }, receiptsX: s4rows.receiptsX, tombstonesX: s4rows.tombstonesX });
  out.S4 = { send: s4a.status, lookupX: s4l1.json?.state, afterDelete: { state: s4l2.json?.state, reason: s4l2.json?.reason }, Y: { state: s4l3.json?.state, reason: s4l3.json?.reason, exactReplayAllowed: s4l3.json?.exactReplayAllowed }, replay: { http: s4r.status, code: s4r.json?.code, wroteNothing: afterReplay.n === beforeReplay.n && s4rows.receiptsX === 0 }, tombstonesX: s4rows.tombstonesX };

  // ---- S2 part 2: Send the staged attachment, after its prescreen ----
  const s2 = await call("POST", `/verses/${VERSE}/channel-hub/messages/send`, { body: { version: 1, actionKey: A, target: { verseId: VERSE, roomId: R, channelId: C }, body: "[sweep-test] release 2.2 smoke S2: generated colour squares", replyToMessageId: null, attachments: [{ clientAttachmentId: stageId, name: attachName, mediaType: attachMime }] } });
  const s2id = s2.json?.messageId ?? null; if (s2id) made.push({ kind: "hub", id: s2id });
  const attId = s2.json?.attachments?.[0]?.id ?? null;
  log({ step: "S2_send", actionKey: A, status: s2.status, messageId: s2id, sendStatus: s2.json?.status ?? null, attachmentId: attId, code: s2.json?.code ?? null });
  let adm = null; const aDeadline = Date.now() + 8 * 60 * 1000; let lastAdm = "";
  while (s2id && Date.now() < aDeadline) {
    const r = await priv(async (q) => ({ rows: await q("SELECT subject_type, state, hold_reason FROM public.media_admissions WHERE subject_id = $1 ORDER BY updated_at DESC NULLS LAST", [s2id]) }));
    adm = r.rows[0] || null;
    const key = JSON.stringify(r.rows);
    if (key !== lastAdm) { log({ step: "S2_admission_poll", messageId: s2id, admissions: r.rows }); lastAdm = key; }
    if (adm && !["pending", "checking", "queued", "screening"].includes(adm.state)) break;
    await sleep(5000);
  }
  const msrAfter = SHA ? await msrCount() : null;
  log({ step: "S2_screening_results_after_send", sha256: SHA, count: msrAfter?.rows.length ?? null, unchanged: msrBefore && msrAfter ? JSON.stringify(msrBefore.rows) === JSON.stringify(msrAfter.rows) : null });
  out.S2.send = { http: s2.status, messageId: s2id, admission: adm };
  out.S2.resultsAfterSend = msrAfter?.rows.length ?? null;
  out.S2.reused = Boolean(msrBefore && msrAfter && msrBefore.rows.length > 0 && JSON.stringify(msrBefore.rows) === JSON.stringify(msrAfter.rows));

  // ---- S5: the object fence, and S2's attachment is served ----
  if (s2id && attId) {
    const g = await call("GET", `/verses/${VERSE}/channel-hub/messages/${s2id}/attachments/${attId}/content?roomId=${R}&channelId=${C}`);
    const servedSha = g.raw ? crypto.createHash("sha256").update(g.raw).digest("hex") : null;
    log({ step: "S5_attachment_served", status: g.status, contentType: g.ct, bytes: g.raw?.length ?? null, sha256MatchesPrescreen: servedSha && SHA ? servedSha === SHA : null, code: g.json?.code ?? null });
    out.S5 = { served: { http: g.status, bytes: g.raw?.length ?? null, shaMatch: servedSha === SHA } };
  }
  const fence = await svc(async (q) => ({ v: (await q("SELECT public.media_object_withholds_v1() v"))[0].v }));
  const counts = await audit(async (q) => { const o = {}; for (const tb of ["media_object_withholds", "media_object_withhold_events", "media_recheck_items", "media_prescreen_jobs", "verse_chat_operation_receipts", "channel_hub_send_receipt_tombstones"]) o[tb] = Number((await q("SELECT sweep_audit.row_count($1::regclass) n", ["public." + tb]))[0].n); return o; });
  const rc = await svc(async (q) => ({ v: (await q("SELECT public.media_recheck_status_v1() v"))[0].v }));
  log({ step: "S5_S6_reads", fenceAs: fence.as, fence: fence.v, auditAs: counts.as, counts: Object.fromEntries(Object.entries(counts).filter(([kk]) => kk !== "as")), recheck: { mode: rc.v.mode, cycle: rc.v.cycle, inventory: rc.v.inventory } });
  out.S5 = { ...(out.S5 || {}), fence: fence.v, withholds: counts.media_object_withholds, events: counts.media_object_withhold_events };
  out.S6 = { mode: rc.v.mode, items: counts.media_recheck_items };
  out.totals = counts;

  // ---- S10: delete S2's message ----
  if (s2id) await del(s2id, "S2");
} catch (e) {
  log({ step: "error", message: String(e.message).slice(0, 200) });
  process.exitCode = 1;
} finally {
  for (const m of [...made]) { try { await del(m.id, `cleanup_${m.kind}`); } catch (e) { log({ step: "cleanup_error", id: m.id, message: String(e.message).slice(0, 120) }); } }
  out.leftOver = made.map((m) => m.id);
  if (minted) { await dropSession({ sid: minted.sid, connectionString: conn }); log({ step: "session_dropped", account: USER }); }
  fs.writeFileSync(`${DIR}/smoke22-result.json`, JSON.stringify(out, null, 1));
}
