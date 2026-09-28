// Phase 8A live media journey against production, as the operator's test account
// (mr.test, id 50, which has accepted the current legal documents and declared an
// adult birthday). Run from backend-logic with the production env file:
//   node --env-file=.env scripts/phase8a/liveMediaJourney.mjs [--keep]
// A healthy pipeline ends with the job done, action "pass", the post visible/clean
// and a 'cleared' moderation event. While Vision is unavailable the correct result
// is fail-closed: action "review", reason screening_unavailable, post quarantined.
// Posts ONE generated gradient image through the real Main handler, observes the
// publication hold, the queue, the scheduler wake and the worker's result, checks
// anonymous access while held, then deletes the post and the minted session.
// Prints only sanitized facts (ids, states, timings, hashes) — no URLs or secrets.
import zlib from "node:zlib";
import crypto from "node:crypto";
import pg from "pg";
import { mintSession, dropSession } from "../intelligence/e2eSession.mjs";

const API = "https://api.rorasocial.com";
const USER_ID = 50;
const DB = process.env.DATABASE_URL;
const SECRET = process.env.SESSION_SECRET;
if (!DB || !SECRET) throw new Error("env missing");
const keep = process.argv.includes("--keep");
const out = { startedAt: new Date().toISOString(), steps: [] };
const step = (name, data = {}) => { const row = { at: new Date().toISOString(), name, ...data }; out.steps.push(row); console.log(JSON.stringify(row)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (v) => crypto.createHash("sha256").update(String(v)).digest("hex").slice(0, 16);

function gradientPng(w = 192, h = 192) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const i = y * (w * 3 + 1) + 1 + x * 3; raw[i] = 40 + x; raw[i + 1] = 90 + (y >> 1); raw[i + 2] = 200; } }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const db = new pg.Client({ connectionString: DB, application_name: "rora_p8a_live_media_journey" });
await db.connect();
const readState = async (postId) => (await db.query(
  `select visibility_state, decision_state, actioned_by, reason_codes, metadata->'publicationGate'->>'holdReason' as hold_reason,
          (metadata->'publicationGate'->'checks'->>'sourceRevision') is not null as revision_bound
     from public.moderation_subject_state where subject_type='post' and subject_id=$1`, [String(postId)])).rows[0] || null;
const readJobs = async (postId) => (await db.query(
  `select id, status, media_type, attempts, claimed_by is not null as claimed, result->>'action' as action, result->'reasonCodes' as reasons, last_error
     from public.moderation_media_jobs where subject_type='post' and subject_id=$1 order by id`, [String(postId)])).rows;
const readWorker = async () => (await db.query(
  `select runs, last_started_at, last_succeeded_at, error_code, summary::text from public.essential_worker_state where name='essential.moderation_media'`)).rows[0];

let session, postId, cookieJar;
try {
  session = await mintSession({ userId: USER_ID, connectionString: DB, secret: SECRET, ttlMs: 20 * 60 * 1000 });
  step("session_minted", { user: USER_ID });
  const csrfRes = await fetch(`${API}/rora/main/csrf`, { headers: { cookie: session.cookie, origin: "https://rorasocial.com" } });
  const csrf = (await csrfRes.json()).token;
  cookieJar = `${session.cookie}; XSRF-TOKEN=${csrf}`;
  step("csrf", { status: csrfRes.status, token: Boolean(csrf) });

  const png = gradientPng();
  const form = new FormData();
  form.append("postType", "post");
  form.append("caption", "Phase 8A pipeline check - automated test post, removed after the check.");
  form.append("media", new Blob([png], { type: "image/png" }), "phase8a-gradient.png");
  const t0 = Date.now();
  const create = await fetch(`${API}/rora/main/content/create`, { method: "POST", body: form,
    headers: { cookie: cookieJar, "x-csrf-token": csrf, origin: "https://rorasocial.com", "x-rora-client": "web" } });
  const created = await create.json().catch(() => ({}));
  postId = created?.id ?? created?.post?.id ?? created?.postId;
  step("post_created", { status: create.status, postId, imageSha256: sha(png), imageBytes: png.length, error: create.ok ? undefined : created?.error || created?.code });
  if (!create.ok || !postId) throw new Error("create_failed");

  const mediaRow = (await db.query(`select media from public.rora_posts where id=$1`, [postId])).rows[0];
  const mediaUrl = mediaRow?.media?.visualMedia?.[0] || null;
  step("stored_media", { visualMediaCount: mediaRow?.media?.visualMedia?.length || 0, urlShape: mediaUrl ? new URL(mediaUrl).pathname.split("/").slice(0, 4).join("/") + "/…" : null });

  step("initial_state", { state: await readState(postId), jobs: await readJobs(postId) });
  if (mediaUrl) {
    const anon = await fetch(mediaUrl, { redirect: "manual" });
    step("anonymous_media_read_while_held", { status: anon.status, contentType: anon.headers.get("content-type") });
  }

  let final;
  for (let i = 0; i < 40; i++) {
    await sleep(6000);
    const [state, jobs] = [await readState(postId), await readJobs(postId)];
    if (jobs.length && jobs.every((j) => ["done", "failed", "skipped"].includes(j.status))) { final = { state, jobs }; break; }
    if (i % 5 === 0) step("waiting", { elapsedMs: Date.now() - t0, jobStatuses: jobs.map((j) => j.status), visibility: state?.visibility_state });
  }
  const events = (await db.query(`select event_type, actor_type from public.moderation_events where subject_type='post' and subject_id=$1 order by created_at`, [String(postId)])).rows;
  step("final", { events, elapsedMs: Date.now() - t0, ...(final || { state: await readState(postId), jobs: await readJobs(postId) }), scheduler: await readWorker() });
  if (mediaUrl) {
    const anon = await fetch(mediaUrl, { redirect: "manual" });
    step("anonymous_media_read_after", { status: anon.status, contentType: anon.headers.get("content-type") });
  }
} finally {
  if (postId && !keep) {
    const del = await fetch(`${API}/rora/main/content/${postId}`, { method: "DELETE",
      headers: { cookie: cookieJar, "x-csrf-token": cookieJar?.split("XSRF-TOKEN=")[1], origin: "https://rorasocial.com", "x-rora-client": "web" } }).catch((e) => ({ status: String(e) }));
    step("post_deleted", { status: del.status });
  }
  if (session) { await dropSession({ sid: session.sid, connectionString: DB }); step("session_dropped"); }
  await db.end();
}
