// MEDIA SAFETY (MSG) — THE API ON THE REAL MIGRATIONS
// ============================================================================
// Production's public+storage schema (schema-only dump) restored into a
// disposable Supabase Postgres, MEDIA_SAFETY 01–14 applied, a real PostgREST in
// front of it, and THE API'S OWN HANDLERS (messagingService, operationService,
// mediaReleaseDrainer, lookIntoService, identityService) talking to it through
// supabase-js. Storage is an in-process stand-in that enforces the bucket
// allowlist and writes storage.objects rows the way storage-api does (the real
// storage-api boundary is proven separately: msgMediaSafetyStorage.dockerproof.mjs).
//
//   RORA_MEDIA_SAFETY_SCHEMA_DUMP=/abs/schema-public-storage.sql REDIS_URL= \
//     node tests/msgMediaSafetyApi.rehearsal.mjs [--out=/abs/receipt.json]
//
// Internal Docker network, no published ports, synthetic people only.
import http from "node:http";
import { existsSync } from "node:fs";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import sharp from "sharp";
import { openProof, assert } from "./helpers/mediaSafetySchemaProof.mjs";
import * as F from "./helpers/mediaSafetySchemaFixtures.mjs";

// C7 adds fault scenarios only when explicitly requested by this local proof.
// Never let a production database or worker credential enter that run.
const c7A4 = process.env.RORA_C7_A4 === "1";
if (c7A4) {
  assert.ok(!existsSync(".env"), "C7 A4 must run from a worktree without a .env file");
  for (const key of ["DATABASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "EMBED_WORKER_URL", "EMBED_WORKER_TOKEN", "REDIS_URL"])
    assert.ok(!process.env[key], `C7 A4 must start without ${key}`);
}

const docker = (args) => execFileSync("docker", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const b64 = (value) => Buffer.from(value).toString("base64url");
const jwt = (payload, secret) => { const h = b64(JSON.stringify({ alg: "HS256", typ: "JWT" })), p = b64(JSON.stringify(payload)); return `${h}.${p}.${createHmac("sha256", secret).update(`${h}.${p}`).digest("base64url")}`; };
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

const proof = await openProof("msg-api");
const { env } = proof;
const DB = await env.clone("msg_api");
const admin = await env.client(DB, { user: "supabase_admin" });
const one = async (sql, params = []) => (await admin.query(sql, params)).rows[0];
const rows = async (sql, params = []) => (await admin.query(sql, params)).rows;

const A = 9301, B = 9302, C = 9303, T = 884001;
let rest = null, proxy = null;
try {
  // ── Schema: every migration, the bucket before 12 (as the release order does) ──
  F.applyMigrations(env, DB, F.MIGRATIONS.filter((m) => m !== "12_storage_quicktime"));
  await F.seedBucket(admin);
  env.psql(DB, F.sqlFile("12_storage_quicktime"));
  await F.seedPeople(admin, [A, B, C]);
  for (const id of [A, B, C]) await admin.query(`INSERT INTO public.user_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [id]);
  await F.seedMainThread(admin, { threadId: T, userIds: [A, B], lastReadAt: "2026-01-01T00:00:00Z" });
  await admin.query(`INSERT INTO public.friends (user_id, friend_id) VALUES ($1,$2),($2,$1),($1,$3),($3,$1) ON CONFLICT DO NOTHING`, [A, B, C]).catch(() => {});

  // ── PostgREST (real) on the rehearsal network ──
  const secret = randomBytes(48).toString("base64url"), now = Math.floor(Date.now() / 1000);
  const serviceKey = jwt({ role: "service_role", iss: "msg-api", iat: now, exp: now + 7200 }, secret);
  rest = `${env.name}-rest`;
  docker(["run", "-d", "--name", rest, "--network", env.name, "--label", "rora.proof=media-safety", "--memory=256m",
    "-e", `PGRST_DB_URI=postgres://authenticator@${env.host}:5432/${DB}`, "-e", "PGRST_DB_SCHEMAS=public",
    "-e", "PGRST_DB_ANON_ROLE=anon", "-e", `PGRST_JWT_SECRET=${secret}`, "-e", "PGRST_DB_MAX_ROWS=1000", "postgrest/postgrest:v14.12"]);
  const restUrl = `http://${JSON.parse(docker(["inspect", rest]))[0].NetworkSettings.Networks[env.name].IPAddress}:3000`;
  // The schema's OpenAPI root can take longer than the readiness timeout to
  // render. An empty relation query tests readiness without generating it.
  for (let i = 0; i < 80; i += 1) { try { if ((await fetch(`${restUrl}/rora?select=id&limit=0`, { signal: AbortSignal.timeout(1500) })).status < 500) break; } catch { /* starting */ } await sleep(250); }

  // ── Gateway stand-in: /rest/v1 → PostgREST, /storage/v1 → storage stand-in ──
  const blobs = new Map();
  const storageAnswer = (res, status, body) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  async function storage(req, res, path, body) {
    let m;
    if (req.method === "GET" && (m = /^\/bucket\/([^/]+)$/.exec(path))) {
      const bucket = await one(`SELECT id, name, public, allowed_mime_types FROM storage.buckets WHERE id=$1`, [decodeURIComponent(m[1])]);
      return bucket ? storageAnswer(res, 200, bucket) : storageAnswer(res, 400, { statusCode: "404", error: "Bucket not found", message: "Bucket not found" });
    }
    if (req.method === "POST" && (m = /^\/object\/([^/]+)\/(.+)$/.exec(path))) {
      const [bucketId, key] = [decodeURIComponent(m[1]), decodeURIComponent(m[2])];
      const mime = String(req.headers["content-type"] || "").split(";")[0];
      const bucket = await one(`SELECT allowed_mime_types FROM storage.buckets WHERE id=$1`, [bucketId]);
      const allowed = bucket?.allowed_mime_types;
      if (allowed && !allowed.some((a) => a === mime || (a.endsWith("/*") && mime.startsWith(a.slice(0, -1))))) {
        return storageAnswer(res, 400, { statusCode: "415", error: "invalid_mime_type", message: `mime type ${mime} is not supported` });
      }
      if (blobs.has(`${bucketId}/${key}`)) return storageAnswer(res, 400, { statusCode: "409", error: "Duplicate", message: "The resource already exists" });
      blobs.set(`${bucketId}/${key}`, body);
      await admin.query(`INSERT INTO storage.objects (bucket_id, name, metadata) VALUES ($1,$2,$3)`, [bucketId, key, { size: body.length, mimetype: mime }]);
      return storageAnswer(res, 200, { Key: `${bucketId}/${key}`, Id: randomUUID() });
    }
    if (req.method === "GET" && (m = /^\/object\/(?:authenticated\/)?([^/]+)\/(.+)$/.exec(path))) {
      const bytes = blobs.get(`${decodeURIComponent(m[1])}/${decodeURIComponent(m[2])}`);
      if (!bytes) return storageAnswer(res, 400, { statusCode: "404", error: "not_found", message: "Object not found" });
      res.writeHead(200, { "content-type": "application/octet-stream" }); return res.end(bytes);
    }
    return storageAnswer(res, 400, { statusCode: "400", error: "unsupported", message: `stand-in does not serve ${req.method} ${path}` });
  }
  proxy = http.createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    try {
      if (req.url.startsWith("/storage/v1/")) return await storage(req, res, req.url.slice("/storage/v1".length).split("?")[0], body);
      if (req.url.startsWith("/rest/v1/")) {
        const upstream = await fetch(`${restUrl}${req.url.slice("/rest/v1".length)}`, { method: req.method, headers: Object.fromEntries(Object.entries(req.headers).filter(([k]) => !["host", "content-length", "connection"].includes(k))), body: ["GET", "HEAD"].includes(req.method) ? undefined : body });
        res.writeHead(upstream.status, Object.fromEntries([...upstream.headers].filter(([k]) => !["content-encoding", "transfer-encoding", "connection"].includes(k))));
        return res.end(Buffer.from(await upstream.arrayBuffer()));
      }
      res.writeHead(404); res.end();
    } catch (error) { res.writeHead(502); res.end(String(error.message)); }
  });
  await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));

  let blockedExternalFetches = 0;
  if (c7A4) {
    const allowedOrigins = new Set([new URL(restUrl).origin, `http://127.0.0.1:${proxy.address().port}`]);
    const localFetch = globalThis.fetch;
    globalThis.fetch = (input, ...args) => {
      const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
      if (!allowedOrigins.has(url.origin)) {
        blockedExternalFetches += 1;
        return Promise.reject(new Error("C7 A4 external fetch forbidden"));
      }
      return localFetch(input, ...args);
    };
    await proof.check("C7 A4 isolation: internal Docker network, no published ports, external fetch refused before network", async () => {
      const network = JSON.parse(docker(["network", "inspect", env.name]))[0];
      assert.equal(network.Internal, true);
      const containers = JSON.parse(docker(["inspect", env.name, rest]));
      for (const container of containers) assert.deepEqual(container.HostConfig.PortBindings || {}, {});
      await assert.rejects(fetch("https://example.invalid/c7-a4-negative-control"), /external fetch forbidden/);
      return { network: env.name, containers: [env.name, rest], internalNetwork: true, publishedPorts: 0, appGateway: "loopback ephemeral port", databaseRows: "synthetic only", externalFetchNegativeControl: "blocked", pushDispatcherStarted: false, providerStarted: false };
    });
  }

  // ── The API, pointed at this database (no .env, no production) ──
  Object.assign(process.env, {
    SUPABASE_URL: `http://127.0.0.1:${proxy.address().port}`, SUPABASE_SERVICE_ROLE_KEY: serviceKey, SUPABASE_ANON_KEY: serviceKey,
    SUPABASE_MEDIA_BUCKET: "rora-media", REDIS_URL: "", NODE_ENV: "test",
  });
  // Synthetic per-run protected-data keys (operation fingerprints are keyed).
  for (const family of ["DATA", "INDEX", "VERIFIER"]) {
    process.env[`RORA_${family}_KEY_PROOF`] = randomBytes(32).toString("base64");
    process.env[`RORA_${family}_KEY_ACTIVE`] = "proof";
  }
  delete process.env.EMBED_WORKER_URL; delete process.env.RORA_MEDIA_ADMISSION_MODE;
  const messaging = await import("../roraArch/services/messagingService.js");
  const operations = await import("../roraArch/reliability/operationService.js");
  const model = await import("../roraArch/models/messagingModel.js");
  const drainer = await import("../roraArch/services/mediaReleaseDrainer.js");
  const lookInto = await import("../roraArch/services/lookIntoService.js");
  const identity = await import("../roraArch/services/identityService.js");
  const { supabase } = await import("../shared/db.js");

  const call = async (handler, { user, body = {}, files = [], file = null, key = null, params = {} }) => {
    const headers = key ? { "idempotency-key": key } : {};
    const req = { user: { id: user }, session: { user: { id: user, username: `ms_user_${user}` } }, body, files, file, params, query: {}, headers, get: (n) => headers[String(n).toLowerCase()] };
    const out = { statusCode: 200, body: undefined, headers: {} };
    const res = { status(c) { out.statusCode = c; return res; }, json(b) { out.body = b; return res; }, set(n, v) { out.headers[n] = v; return res; } };
    await handler(req, res);
    return out;
  };
  const png = await sharp({ create: { width: 3, height: 3, channels: 3, background: "teal" } }).png().toBuffer();
  const pngFile = () => ({ buffer: Buffer.from(png), mimetype: "image/png", originalname: "pic.png", size: png.length });

  let textId, heldId, heldOp, textCursor, releasedVisibleAt;

  await proof.check("text-only send: 201, delivered at creation (visible_at = created_at, microseconds), no envelope", async () => {
    const r = await call(messaging.sendMessage, { user: A, body: { threadId: T, text: "hello" }, key: randomUUID() });
    assert.equal(r.statusCode, 201, JSON.stringify(r.body));
    textId = r.body.payload.id;
    const row = await one(`SELECT created_at::text c, visible_at::text v, (to_jsonb(m)->>'created_at') cj, (to_jsonb(m)->>'visible_at') vj, meta FROM main_messages m WHERE id=$1`, [textId]);
    assert.equal(row.c, row.v);
    assert.equal(row.meta.mediaAdmission, undefined);
    assert.equal(r.body.payload.visibleAt, row.vj, "the payload carries the database's own string");
    textCursor = `${r.body.payload.visibleAt}|${textId}`;
    return { id: textId, visibleAt: r.body.payload.visibleAt };
  });

  await proof.check("media send: 201 numeric id (C5), held in the insert by the database, owner sees checking; no push job, no recipient unread", async () => {
    heldOp = randomUUID();
    const r = await call(messaging.sendMessage, { user: A, body: { threadId: T, text: "look" }, files: [pngFile()], key: heldOp });
    assert.equal(r.statusCode, 201, JSON.stringify(r.body));
    heldId = r.body.payload.id;
    assert.equal(typeof heldId, "number");
    assert.equal(r.body.payload.visibleAt, null);
    assert.equal(r.body.payload._moderation.admission.state, "checking");
    assert.equal(r.body.payload.meta.mediaAdmission, undefined);
    const row = await one(`SELECT visible_at, meta->'mediaAdmission' env FROM main_messages WHERE id=$1`, [heldId]);
    assert.equal(row.visible_at, null);
    assert.equal(row.env.origin, "api");
    assert.equal(row.env.kind, "first_delivery");
    const adm = await one(`SELECT * FROM media_admissions WHERE subject_type='main_dm_message' AND subject_id=$1`, [String(heldId)]);
    assert.equal(adm.state, "checking");
    assert.deepEqual(adm.required_capabilities, ["suitability.image"]);
    assert.equal(adm.objects[0].mime, "image/png");
    assert.match(adm.objects[0].sha256, /^[0-9a-f]{64}$/);
    const job = await one(`SELECT status FROM moderation_media_jobs WHERE admission_id=$1`, [adm.id]);
    assert.equal(job?.status, "pending");
    assert.equal((await one(`SELECT count(*)::int n FROM main_message_notification_jobs WHERE message_id=$1`, [heldId])).n, 0);
    const unread = await one(`SELECT unread_count::int n FROM main_thread_unread_counts_v1($1) WHERE thread_id=$2`, [B, T]);
    assert.equal(unread?.n ?? 0, 1, "only the text message counts for the recipient");
    assert.equal((await one(`SELECT count(*)::int n FROM inbox_events WHERE target_id=$1`, [String(heldId)])).n, 0);
    return { heldId, admission: adm.id, revision: adm.revision, origin: adm.origin };
  });

  await proof.check("reads: the recipient never sees the held message (history or since); the sender sees it under review", async () => {
    const recipient = await call(messaging.getThread, { user: B, params: { threadId: String(T) }, body: {} });
    assert.equal(recipient.statusCode, 200);
    assert.ok(!recipient.body.messages.some((m) => m.id === heldId));
    const since = await model.getThreadForUser(B, T, { since: textCursor });
    assert.deepEqual(since.messages.map((m) => m.id), []);
    const sender = await call(messaging.getThread, { user: A, params: { threadId: String(T) }, body: {} });
    const own = sender.body.messages.find((m) => m.id === heldId);
    assert.ok(own, "the sender's history includes it");
    assert.equal(own._moderation.viewerVisibility, "under_review_notice");
    return { recipientIds: recipient.body.messages.map((m) => m.id), senderSees: own._moderation.viewerVisibility };
  });

  await proof.check("GET /actions: the owner's held message is 200 committed with the admission state (not 410)", async () => {
    const r = await call(operations.getOperationResult, { user: A, params: { kind: "main_message", operationId: heldOp } });
    assert.equal(r.statusCode, 200, JSON.stringify(r.body));
    assert.equal(r.body.state, "committed");
    assert.equal(r.body.result.payload.id, heldId);
    assert.equal(r.body.result.payload._moderation.admission.state, "checking");
    const missing = await call(operations.getOperationResult, { user: A, params: { kind: "main_message", operationId: randomUUID() } });
    assert.deepEqual([missing.statusCode, missing.body], [404, { code: "operation_not_found" }]);
  });

  await proof.check("cancel (cancel_client_operation_v1): unknown → cancelled; GET → 404 operation_cancelled; a later POST → 409 definite; the DB guard refuses the insert itself (RMS10)", async () => {
    const op = randomUUID();
    const cancel = await call(operations.cancelOperationRequest, { user: A, params: { kind: "main_message", operationId: op } });
    assert.deepEqual([cancel.statusCode, cancel.body], [200, { state: "cancelled" }]);
    const status = await call(operations.getOperationResult, { user: A, params: { kind: "main_message", operationId: op } });
    assert.deepEqual([status.statusCode, status.body], [404, { code: "operation_cancelled", state: "cancelled" }]);
    const late = await call(messaging.sendMessage, { user: A, body: { threadId: T, text: "late" }, key: op });
    assert.equal(late.statusCode, 409);
    assert.equal(late.body.code, "operation_cancelled");
    assert.equal(late.body.definite, true);
    const guard = await model.addMessage({ threadId: T, senderUserId: A, body: "late", meta: {}, operation: { id: op, userId: A, kind: "main_message", requestHash: "h".repeat(64) } }).catch((e) => e);
    assert.equal(guard.code, "RMS10");
    const committed = await call(operations.cancelOperationRequest, { user: A, params: { kind: "main_message", operationId: heldOp } });
    assert.equal(committed.body.state, "committed");
    assert.equal(committed.body.result.payload.id, heldId, "never 'recalled': the real message");
    return { guard: { code: guard.code, message: guard.message } };
  });

  await proof.check("audio: the bucket allowlist refuses it (typed 400 source:storage, definite); with audio allowed, the database holds it for a person", async () => {
    const mp3 = Buffer.concat([Buffer.from("ID3"), Buffer.alloc(64, 1)]);
    const audio = () => ({ buffer: Buffer.from(mp3), mimetype: "audio/mpeg", originalname: "a.mp3", size: mp3.length });
    const refused = await call(messaging.sendMessage, { user: A, body: { threadId: T }, files: [audio()], key: randomUUID() });
    assert.equal(refused.statusCode, 400);
    assert.deepEqual([refused.body.code, refused.body.source, refused.body.definite, refused.body.operation], ["unsupported_media_type", "storage", true, { state: "not_committed" }]);
    const allowlist = (await one(`SELECT allowed_mime_types FROM storage.buckets WHERE id='rora-media'`)).allowed_mime_types;
    await admin.query(`UPDATE storage.buckets SET allowed_mime_types = array_append(allowed_mime_types, 'audio/mpeg') WHERE id='rora-media'`);
    const r = await call(messaging.sendMessage, { user: A, body: { threadId: T }, files: [audio()], key: randomUUID() });
    await admin.query(`UPDATE storage.buckets SET allowed_mime_types = $1 WHERE id='rora-media'`, [allowlist]);
    assert.equal(r.statusCode, 201, JSON.stringify(r.body));
    assert.equal(r.body.payload._moderation.admission.state, "awaiting_review");
    const adm = await one(`SELECT state, hold_reason FROM media_admissions WHERE subject_type='main_dm_message' AND subject_id=$1`, [String(r.body.payload.id)]);
    assert.deepEqual(adm, { state: "awaiting_review", hold_reason: "unsupported_media_class" });
    return { bucketAllowlist: allowlist, refused: refused.body };
  });

  await proof.check("release (media_safety_release_v1) → the API's outbox drainer delivers once: seats, doorbell, inbox dm:<msg>:<seat>, unread signal; a second drain does nothing", async () => {
    const adm = await one(`SELECT id, revision FROM media_admissions WHERE subject_type='main_dm_message' AND subject_id=$1`, [String(heldId)]);
    await admin.query("BEGIN");
    await admin.query("SELECT set_config('rora.media_safety_writer','decision',true)");
    await admin.query(`UPDATE media_admissions SET assessment=$2 WHERE id=$1`, [adm.id, {
      schema: "rora.media-safety.v1", subject: { type: "main_dm_message", id: String(heldId), revision: adm.revision },
      capabilities: { "suitability.image": { status: "completed", outcome: "pass" } },
      suitability: { verdict: "pass", reasonCodes: [] }, decision: { action: "release", complete: true },
    }]);
    await admin.query("COMMIT");
    const released = (await one(`SELECT media_safety_release_v1($1,$2,'{"type":"system","workerId":"msg-api-proof"}'::jsonb) r`, [adm.id, adm.revision])).r;
    assert.equal(released.outcome, "released", JSON.stringify(released));
    assert.equal(released.delivery, "first_delivery");
    const first = await drainer.drainReleaseOutbox({ db: supabase, owner: "msg-api-proof" });
    assert.deepEqual({ claimed: first.claimed, done: first.done, failed: first.failed }, { claimed: 1, done: 1, failed: 0 });
    const box = await one(`SELECT done_at, effects FROM media_safety_release_outbox WHERE admission_id=$1`, [adm.id]);
    assert.ok(box.done_at);
    assert.deepEqual(Object.keys(box.effects).sort(), ["deliver", "reopen_seats", "signal_unread"]);
    let inbox = null;
    for (let i = 0; i < 40 && !inbox; i += 1) { inbox = await one(`SELECT idempotency_key, created_at::text FROM inbox_events WHERE target_id=$1 AND user_id=$2`, [String(heldId), B]); if (!inbox) await sleep(250); }
    assert.equal(inbox?.idempotency_key, `dm:${heldId}:${B}`);
    assert.equal((await one(`SELECT count(*)::int n FROM inbox_events WHERE target_id=$1 AND user_id=$2`, [String(heldId), A])).n, 0, "the sender gets no inbox event");
    assert.ok((await one(`SELECT count(*)::int n FROM message_unread_signals WHERE user_id=$1 AND thread_id=$2`, [B, String(T)])).n >= 1);
    const second = await drainer.drainReleaseOutbox({ db: supabase, owner: "msg-api-proof-2" });
    assert.equal(second.claimed, 0);
    releasedVisibleAt = (await one(`SELECT to_jsonb(m)->>'visible_at' v FROM main_messages m WHERE id=$1`, [heldId])).v;
    return { outcome: released.outcome, effects: Object.keys(box.effects), inboxKey: inbox.idempotency_key, visibleAt: releasedVisibleAt };
  });

  await proof.check("after release: the recipient's since page delivers it once, nextSince is the database's visible_at string (microseconds), unread counts from release", async () => {
    const page = await model.getThreadForUser(B, T, { since: textCursor });
    assert.deepEqual(page.messages.map((m) => m.id), [heldId]);
    assert.equal(page.messages[0].visibleAt, releasedVisibleAt);
    assert.equal(page.pagination.nextSince, `${releasedVisibleAt}|${heldId}`);
    // The cursor is the database's own text, byte for byte (Postgres prints up
    // to six fractional digits and drops trailing zeros); never a JS Date.
    assert.match(releasedVisibleAt, /:\d{2}(\.\d{1,6})?\+00:00$/);
    assert.equal(page.pagination.nextSince.split("|")[0], (await one(`SELECT to_jsonb(visible_at)#>>'{}' v FROM main_messages WHERE id=$1`, [heldId])).v);
    const again = await model.getThreadForUser(B, T, { since: page.pagination.nextSince });
    assert.deepEqual(again.messages, []);
    const unread = await one(`SELECT unread_count::int n FROM main_thread_unread_counts_v1($1) WHERE thread_id=$2`, [B, T]);
    assert.equal(unread.n, 2);
    return { nextSince: page.pagination.nextSince };
  });

  await proof.check("forward: a held source is not found; a released one is re-staged as the forwarder's object and admitted", async () => {
    const heldAgain = await call(messaging.sendMessage, { user: A, body: { threadId: T }, files: [pngFile()], key: randomUUID() });
    const blocked = await call(messaging.forwardMessage, { user: B, body: { sourceThreadId: T, messageId: heldAgain.body.payload.id, targetUserId: A } });
    assert.equal(blocked.statusCode, 404);
    const fwd = await call(messaging.forwardMessage, { user: B, body: { sourceThreadId: T, messageId: heldId, targetUserId: A } });
    assert.equal(fwd.statusCode, 201, JSON.stringify(fwd.body));
    const row = await one(`SELECT visible_at, sender_id, meta->'attachments'->0->>'storageObjectKey' k FROM main_messages WHERE id=$1`, [fwd.body.payload.id]);
    assert.equal(row.visible_at, null, "the copy is held for its own screening");
    assert.match(row.k, new RegExp(`^main/messages/${T}/${B}/`), "a new object under the forwarder");
  });

  await proof.check("Look Into unread uses dm_thread_unread_counts_v1: a held Verse DM is nobody's unread", async () => {
    const verse = await F.seedVerse(admin, { userIds: [A, B], verseType: "ms_msg" });
    const thread = randomUUID();
    await F.seedDmThread(admin, { threadId: thread, verseType: "ms_msg", subaccountIds: [verse.subs[A], verse.subs[B]], lastReadAt: "2026-01-01T00:00:00Z" });
    await admin.query(`INSERT INTO dm_messages (id, thread_id, sender_subaccount_id, content) VALUES ($1,$2,$3,'hi')`, [randomUUID(), thread, verse.subs[A]]);
    const obj = await F.seedObject(admin, { ownerId: A, key: `verse-dm/ms_msg/${thread}/x.png`, mime: "image/png" });
    await admin.query(`INSERT INTO dm_messages (id, thread_id, sender_subaccount_id, content, media_url, media_storage_bucket, media_storage_object_key) VALUES ($1,$2,$3,'',$4,'rora-media',$5)`,
      [randomUUID(), thread, verse.subs[A], obj.url, obj.key]);
    await admin.query(`UPDATE dm_threads SET last_message_at=now() WHERE id=$1`, [thread]);
    const held = await one(`SELECT count(*)::int n FROM dm_messages WHERE thread_id=$1 AND visible_at IS NULL AND media_admission IS NOT NULL`, [thread]);
    assert.equal(held.n, 1, "the database held the media row");
    assert.equal(await lookInto.countUnreadLookInto(B), 1);
  });

  // A release as the worker's decision path makes it: a complete passing
  // assessment of this revision, then media_safety_release_v1 (system).
  async function releaseAdmission(admissionId) {
    const adm = await one(`SELECT id, revision, subject_type, subject_id FROM media_admissions WHERE id=$1`, [admissionId]);
    await admin.query("BEGIN");
    await admin.query("SELECT set_config('rora.media_safety_writer','decision',true)");
    await admin.query(`UPDATE media_admissions SET assessment=$2 WHERE id=$1`, [adm.id, {
      schema: "rora.media-safety.v1", subject: { type: adm.subject_type, id: adm.subject_id, revision: adm.revision },
      capabilities: { "suitability.image": { status: "completed", outcome: "pass" } },
      suitability: { verdict: "pass", reasonCodes: [] }, decision: { action: "release", complete: true },
    }]);
    await admin.query("COMMIT");
    return (await one(`SELECT media_safety_release_v1($1,$2,'{"type":"system","workerId":"msg-api-proof"}'::jsonb) r`, [adm.id, adm.revision])).r;
  }

  await proof.check("profile picture: admitted into a pending slot (subject <userId>:profile_picture), live field unchanged, the owner sees it pending; release installs it and the drainer rings friends", async () => {
    const before = (await one(`SELECT profile_picture FROM user_profiles WHERE user_id=$1`, [A])).profile_picture;
    const r = await call(identity.updateProfile, { user: A, body: {}, files: { pfp: [pngFile()] } });
    assert.equal(r.statusCode, 200, JSON.stringify(r.body));
    assert.equal(r.body.pendingMedia?.pfp?.admission?.state, "checking");
    assert.equal((await one(`SELECT profile_picture FROM user_profiles WHERE user_id=$1`, [A])).profile_picture, before, "live value unchanged");
    const adm = await one(`SELECT id, subject_id, state, required_capabilities, pending_target FROM media_admissions WHERE subject_type='user_profile' AND subject_id=$1 ORDER BY admitted_at DESC LIMIT 1`, [`${A}:profile_picture`]);
    assert.deepEqual([adm.subject_id, adm.state, adm.required_capabilities, adm.pending_target.column], [`${A}:profile_picture`, "checking", ["suitability.image"], "profile_picture"]);
    const owner = await call(identity.updateProfile, { user: A, body: {}, files: {} });
    assert.equal(owner.body.pendingMedia?.pfp?.admission?.state, "checking", "the owner still sees it pending");
    const { profileSlotState, pendingProfileView } = await import("../roraArch/services/profileMediaAdmission.js");
    assert.equal(pendingProfileView((await profileSlotState(A)).pending).pfp?.admission?.state, "checking", "the owner's profile read (GET /profile/:id) shows it pending");
    assert.ok(await one(`SELECT 1 FROM moderation_media_jobs WHERE admission_id=$1`, [adm.id]), "a worker job exists");
    const released = await releaseAdmission(adm.id);
    assert.equal(released.outcome, "released", JSON.stringify(released));
    const installed = (await one(`SELECT profile_picture FROM user_profiles WHERE user_id=$1`, [A])).profile_picture;
    assert.equal(installed, adm.pending_target.value);
    const drained = await drainer.drainReleaseOutbox({ db: supabase, owner: "msg-api-slot" });
    assert.equal(drained.done, 1);
    const box = await one(`SELECT effects FROM media_safety_release_outbox WHERE admission_id=$1`, [adm.id]);
    assert.deepEqual(Object.keys(box.effects), ["profile_doorbell"]);
    return { admission: adm.id, delivery: released.delivery, installed };
  });

  await proof.check("group avatar (D-001): owned by the creator, admitted (subject = thread id), meta.avatarUrl unset until release installs it", async () => {
    const r = await call(messaging.createGroup, { user: A, body: { title: "G", participantUserIds: `[${C}]` }, file: pngFile() });
    assert.equal(r.statusCode, 201, JSON.stringify(r.body));
    assert.equal(r.body.avatar?.admission?.state, "checking", JSON.stringify(r.body.avatar));
    const threadId = r.body.threadId;
    assert.equal((await one(`SELECT meta->>'avatarUrl' a FROM main_message_threads WHERE id=$1`, [threadId])).a, null);
    const adm = await one(`SELECT id, subject_id, pending_target FROM media_admissions WHERE subject_type='main_group_avatar' AND subject_id=$1`, [String(threadId)]);
    assert.deepEqual(adm.pending_target.path, ["avatarUrl"]);
    const released = await releaseAdmission(adm.id);
    assert.equal(released.outcome, "released", JSON.stringify(released));
    const avatar = (await one(`SELECT meta->>'avatarUrl' a FROM main_message_threads WHERE id=$1`, [threadId])).a;
    assert.equal(avatar, adm.pending_target.value);
    const drained = await drainer.drainReleaseOutbox({ db: supabase, owner: "msg-api-avatar" });
    assert.equal(drained.done, 1);
    return { threadId, installed: avatar };
  });

  await proof.check("profile picture AND banner in one request: a banner never supersedes a pending picture; both install on release", async () => {
    const r = await call(identity.updateProfile, { user: B, body: {}, files: { pfp: [pngFile()], banner: [pngFile()] } });
    assert.equal(r.statusCode, 200, JSON.stringify(r.body));
    assert.deepEqual([r.body.pendingMedia?.pfp?.admission?.state, r.body.pendingMedia?.banner?.admission?.state], ["checking", "checking"]);
    const rowsNow = await rows(`SELECT id, subject_id, state, pending_target FROM media_admissions WHERE subject_type='user_profile' AND subject_id LIKE $1 ORDER BY admitted_at`, [`${B}:%`]);
    assert.deepEqual(Object.fromEntries(rowsNow.map((x) => [x.subject_id, x.state])), { [`${B}:profile_picture`]: "checking", [`${B}:banner_picture`]: "checking" });
    for (const row of rowsNow) assert.equal((await releaseAdmission(row.id)).outcome, "released");
    const live = await one(`SELECT profile_picture, banner_picture FROM user_profiles WHERE user_id=$1`, [B]);
    const byColumn = Object.fromEntries(rowsNow.map((x) => [x.pending_target.column, x.pending_target.value]));
    assert.deepEqual(live, { profile_picture: byColumn.profile_picture, banner_picture: byColumn.banner_picture });
    const drained = await drainer.drainReleaseOutbox({ db: supabase, owner: "msg-api-slots" });
    assert.equal(drained.done, 2);
    return { subjects: rowsNow.map((x) => x.subject_id), installed: live };
  });

  await proof.check("account deletion census: every user column of the migrated schema is classified by the manifest", async () => {
    const { assertManifestCoversSchema } = await import("../roraArch/contracts/accountDeletion.js");
    const USER_COLUMNS = ["user_id", "owner_user_id", "actor_user_id", "sender_id", "recipient_id", "author_user_id", "appellant_user_id",
      "friend_id", "target_user_id", "blocked_user_id", "reporter_user_id", "liker_id", "commenter_id", "inviter_user_id", "requester_user_id",
      "referrer_user_id", "joined_user_id", "friend_user_id"];
    const live = await rows(`SELECT c.table_name::text AS table, array_agg(c.column_name::text ORDER BY c.column_name) AS columns
      FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema, table_name)
      WHERE c.table_schema='public' AND t.table_type='BASE TABLE' AND c.column_name = ANY($1) GROUP BY c.table_name`, [USER_COLUMNS]);
    const mediaSafety = live.filter((t) => ["media_admissions", "media_screening_results", "client_operation_tombstones"].includes(t.table));
    const result = assertManifestCoversSchema(mediaSafety);
    assert.deepEqual(result.unclassified, [], "the three new owner-scoped tables are classified");
    const whole = assertManifestCoversSchema(live);
    return { mediaSafetyTables: mediaSafety.map((t) => t.table), wholeSchemaUnclassified: whole.unclassified };
  });
  if (c7A4) {
    const { runC7A4ApiCases } = await import("./c7A4ApiCases.mjs");
    await runC7A4ApiCases({ proof, admin, one, rows, messaging, operations, call, pngFile, A, B, C });
    await proof.check("C7 A4 no external dispatch: only the intentional negative control requested an external fetch", async () => {
      assert.equal(blockedExternalFetches, 1);
      return { externalRequestsBlocked: 1, unexpectedExternalRequests: 0, externalRequestsSent: 0 };
    });
  }
} finally {
  if (proxy) proxy.close();
  if (rest) { try { docker(["rm", "-f", rest]); } catch { /* gone */ } }
  await admin.end().catch(() => {});
  await proof.finish();
}
