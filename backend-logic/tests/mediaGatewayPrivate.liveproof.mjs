// RORA MEDIA GATEWAY — PRIVATE BYTE ROUTES, LIVE PROOF
// ============================================================================
// The two private contracts, end to end, with nothing faked below the session:
// the real Express routers, the real requireAuth, the real Verse runtime
// context, the real Resource Core and Channel Hub services, the real chat
// authority, the real moderation filter, the real database over PostgREST, and
// the real self-hosted Storage.
//
// Only one thing is synthesised — the session cookie, which is replaced by a
// middleware that puts `{ user: { id } }` on `req.session` from a test header.
// Everything after that point, `requireAuth` included, runs for real against
// real rows.
//
// This file exists because a contract test cannot see the failures that matter
// here. An in-memory fake will happily agree that a member may read an
// attachment; only the live run proves that THIS member, on THIS verse, passes
// the real authority chain — and only the live run catches the fact that every
// object in the attachment bucket reports application/octet-stream, which is
// what would silently break image previews if the gateway trusted Storage's
// content type instead of the row's.
//
//   node --env-file=<env> tests/mediaGatewayPrivate.liveproof.mjs
//
// Fixtures are discovered from live data, so the file does not rot when ids
// change. Nothing is written; no row and no object is modified.

import { closeRateLimitRedis } from "../shared/rateLimit.js";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";

import express from "express";
import helmet from "helmet";
import cors from "cors";

const STORAGE_URL = String(process.env.SUPABASE_URL || "").trim();
const SERVICE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

if (!STORAGE_URL || !SERVICE_KEY) {
  console.error("mediaGatewayPrivate.liveproof requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  process.exit(2);
}
if (/\.supabase\.co$/i.test(new URL(STORAGE_URL).host)) {
  console.error(`refusing to run against a managed Supabase host (${new URL(STORAGE_URL).host})`);
  process.exit(2);
}

process.env.SESSION_SECRET ||= "media-gateway-private-liveproof";
process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET ||= "channel-hub-attachments";

const { supabase } = await import("../shared/db.js");
const resourceRouter = (await import("../verseArch/resources/verseResourceRoutes.js")).default;
const attachmentRouter = (await import("../verseArch/channelHub/attachments/attachmentRoutes.js")).default;

let passed = 0;
const failures = [];

async function check(label, fn) {
  try {
    await fn();
    passed += 1;
  } catch (error) {
    failures.push(`${label} — ${error?.message || error}`);
  }
}

// ─── Fixture discovery ───────────────────────────────────────────────────────

const { data: attachmentRows } = await supabase
  .from("channel_hub_message_attachments")
  .select("id, message_id, mime_type, display_name, size_bytes, stage_id")
  .limit(20);

const { data: stageRows } = await supabase
  .from("channel_hub_attachment_stages")
  .select("id, verse_id, actor_user_id, storage_bucket, storage_object_key, status")
  .eq("status", "committed")
  .limit(50);

const stageById = new Map((stageRows || []).map((row) => [row.id, row]));
const attachment = (attachmentRows || [])
  .map((row) => ({ ...row, stage: stageById.get(row.stage_id) }))
  .find((row) => row.stage);

const { data: resourceRows } = await supabase
  .from("verse_resources")
  .select("id, verse_id, resource_type, visibility, status, moderation_status, mime_type, original_filename, storage_bucket, storage_object_key")
  .eq("storage_access_mode", "private")
  .eq("status", "active")
  .limit(10);
const resource = (resourceRows || []).find((row) => row.storage_object_key);

if (!attachment || !resource) {
  console.error(`no live fixture found (attachment=${Boolean(attachment)} resource=${Boolean(resource)})`);
  process.exit(2);
}

async function membersOf(verseId) {
  const { data } = await supabase
    .from("verse_memberships")
    .select("user_id, role, status")
    .eq("verse_id", verseId)
    .eq("status", "active");
  return data || [];
}

const attachmentMembers = await membersOf(attachment.stage.verse_id);
const resourceMembers = await membersOf(resource.verse_id);
const attachmentViewer = attachmentMembers[0]?.user_id;
const resourceViewer = resourceMembers.find((m) => m.role === "owner")?.user_id ?? resourceMembers[0]?.user_id;

// An outsider: an active account that belongs to neither verse.
// The accounts table is `rora`; `public.users` does not exist in this schema.
const { data: candidateUsers } = await supabase.from("rora").select("id").limit(200);
const attachmentMemberIds = new Set(attachmentMembers.map((m) => Number(m.user_id)));
const resourceMemberIds = new Set(resourceMembers.map((m) => Number(m.user_id)));
const outsider = (candidateUsers || [])
  .map((u) => Number(u.id))
  .find((id) => !attachmentMemberIds.has(id) && !resourceMemberIds.has(id));

if (!attachmentViewer || !resourceViewer || !outsider) {
  console.error(`incomplete actor fixture (viewer=${attachmentViewer} resourceViewer=${resourceViewer} outsider=${outsider})`);
  process.exit(2);
}

// ─── The app ─────────────────────────────────────────────────────────────────
// Real routers, real middleware chain. The session is the only synthetic part:
// `requireAuth` still validates the account against the live database.
const app = express();
app.use(helmet({ hsts: false }));
app.use(cors({ origin: (_origin, cb) => cb(null, true), credentials: true }));
app.use(express.json());
app.use((req, _res, next) => {
  const actor = Number(req.headers["x-test-actor"]);
  req.session = Number.isFinite(actor) && actor > 0 ? { user: { id: actor } } : {};
  next();
});
app.use("/verses", resourceRouter);
app.use("/verses", attachmentRouter);

const server = http.createServer(app);
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;
process.env.RORA_PUBLIC_MEDIA_ORIGIN = ORIGIN;

function as(actor, path, { method = "GET", headers = {} } = {}) {
  return fetch(`${ORIGIN}${path}`, {
    method,
    headers: { "x-test-actor": String(actor), ...headers },
    redirect: "manual",
  });
}

const ATTACHMENT_CONTENT =
  `/verses/${attachment.stage.verse_id}/channel-hub/messages/${attachment.message_id}/attachments/${attachment.id}/content`;
const ATTACHMENT_ACCESS =
  `/verses/${attachment.stage.verse_id}/channel-hub/messages/${attachment.message_id}/attachments/${attachment.id}/access`;
const RESOURCE_CONTENT = `/verses/${resource.verse_id}/resources/${resource.id}/content`;
const RESOURCE_ACCESS = `/verses/${resource.verse_id}/resources/${resource.id}/access`;

console.log(`attachment: verse ${attachment.stage.verse_id}, ${attachment.mime_type}, ${attachment.size_bytes} bytes`);
console.log(`resource:   verse ${resource.verse_id}, ${resource.mime_type}, ${resource.visibility}`);
console.log(`actors:     attachment viewer ${attachmentViewer}, resource viewer ${resourceViewer}, outsider ${outsider}`);

async function storageBytes(bucket, key, headers = {}) {
  const encoded = key.split("/").map(encodeURIComponent).join("/");
  return fetch(`${STORAGE_URL}/storage/v1/object/${bucket}/${encoded}`, {
    headers: { Authorization: `Bearer ${SERVICE_KEY}`, apikey: SERVICE_KEY, ...headers },
  });
}

const NO_LEAK = [
  new URL(STORAGE_URL).host,
  "rora-resource-private",
  "channel-hub-attachments",
  "channel-hub/stages",
  "storage/v1",
  SERVICE_KEY.slice(0, 24),
];

function assertNoInfrastructure(text, label) {
  for (const leak of NO_LEAK) {
    assert.equal(text.includes(leak), false, `${label} leaked ${leak.slice(0, 32)}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// §1 Channel Hub attachment bytes
// ─────────────────────────────────────────────────────────────────────────────

await check("§1.1 an authorised chat member receives the attachment bytes", async () => {
  const res = await as(attachmentViewer, ATTACHMENT_CONTENT);
  assert.equal(res.status, 200, `expected 200, got ${res.status}`);
  assert.equal(Number(res.headers.get("content-length")), Number(attachment.size_bytes));
  const body = Buffer.from(await res.arrayBuffer());
  const direct = Buffer.from(await (await storageBytes(attachment.stage.storage_bucket, attachment.stage.storage_object_key)).arrayBuffer());
  assert.equal(crypto.createHash("sha256").update(body).digest("hex"), crypto.createHash("sha256").update(direct).digest("hex"));
});

await check("§1.2 the served type comes from the row, not from Storage — which says octet-stream", async () => {
  const upstream = await storageBytes(attachment.stage.storage_bucket, attachment.stage.storage_object_key);
  const upstreamType = upstream.headers.get("content-type");
  await upstream.body?.cancel();
  const res = await as(attachmentViewer, ATTACHMENT_CONTENT);
  assert.equal(res.headers.get("content-type"), attachment.mime_type);
  await res.body?.cancel();
  // Not a tautology: the S3 import lost every content type in this bucket, so
  // an implementation that passed Storage's answer through would hand an
  // image/* preview an application/octet-stream blob and it would refuse to
  // render. Recorded rather than asserted, so the proof still holds if a later
  // import restores the types.
  console.log(`  content-type: Storage says ${upstreamType}, the row says ${attachment.mime_type}`);
});

await check("§1.3 an outsider is refused, and the refusal discloses nothing", async () => {
  const res = await as(outsider, ATTACHMENT_CONTENT);
  assert.equal(res.status >= 400, true, `expected a refusal, got ${res.status}`);
  assert.equal(res.status === 200, false);
  assertNoInfrastructure(await res.text(), "attachment refusal");
});

await check("§1.4 an unauthenticated request is refused", async () => {
  const res = await fetch(`${ORIGIN}${ATTACHMENT_CONTENT}`);
  assert.equal(res.status, 401);
  await res.body?.cancel();
});

await check("§1.5 the private response is uncacheable and varies by cookie", async () => {
  const res = await as(attachmentViewer, ATTACHMENT_CONTENT);
  assert.match(res.headers.get("cache-control"), /^private, no-store/);
  assert.match(res.headers.get("vary") || "", /Cookie/);
  assert.equal(res.headers.get("cross-origin-resource-policy"), "same-site");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  await res.body?.cancel();
});

await check("§1.6 no response header names the bucket, the key, the Storage host or the credential", async () => {
  const res = await as(attachmentViewer, ATTACHMENT_CONTENT);
  assertNoInfrastructure([...res.headers.entries()].map(([k, v]) => `${k}: ${v}`).join("\n"), "attachment headers");
  await res.body?.cancel();
});

await check("§1.7 attachment bytes support Range, so a large file can be resumed", async () => {
  const res = await as(attachmentViewer, ATTACHMENT_CONTENT, { headers: { Range: "bytes=0-99" } });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("content-range"), `bytes 0-99/${attachment.size_bytes}`);
  assert.equal((await res.arrayBuffer()).byteLength, 100);
});

await check("§1.8 HEAD answers with metadata and no body", async () => {
  const res = await as(attachmentViewer, ATTACHMENT_CONTENT, { method: "HEAD" });
  assert.equal(res.status, 200);
  assert.equal(Number(res.headers.get("content-length")), Number(attachment.size_bytes));
  assert.equal((await res.arrayBuffer()).byteLength, 0);
});

await check("§1.9 ?dl=1 attaches with the stored display name, sanitised", async () => {
  const res = await as(attachmentViewer, `${ATTACHMENT_CONTENT}?dl=1`);
  const disposition = res.headers.get("content-disposition");
  assert.match(disposition, /^attachment;/);
  assert.ok(disposition.includes(attachment.display_name), disposition);
  assert.equal(/[\r\n]/.test(disposition), false);
  await res.body?.cancel();
});

await check("§1.10 the access receipt names the Rora byte route and carries no capability", async () => {
  const res = await as(attachmentViewer, ATTACHMENT_ACCESS);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.version, 1);
  assert.match(body.access.url, /^https?:\/\//, "the browser transport requires an absolute URL");
  assert.ok(body.access.url.endsWith(ATTACHMENT_CONTENT), body.access.url);
  assert.ok(Number.isFinite(Date.parse(body.access.expiresAt)), "expiresAt stays parseable");
  assertNoInfrastructure(JSON.stringify(body), "attachment receipt");
});

await check("§1.11 an outsider cannot obtain a receipt either", async () => {
  const res = await as(outsider, ATTACHMENT_ACCESS);
  assert.equal(res.status >= 400, true);
  assertNoInfrastructure(await res.text(), "attachment receipt refusal");
});

// ─────────────────────────────────────────────────────────────────────────────
// §2 Resource Core bytes
// ─────────────────────────────────────────────────────────────────────────────

await check("§2.1 an authorised viewer receives the private resource bytes", async () => {
  const res = await as(resourceViewer, RESOURCE_CONTENT);
  assert.equal(res.status, 200, `expected 200, got ${res.status}`);
  const body = Buffer.from(await res.arrayBuffer());
  const direct = Buffer.from(await (await storageBytes(resource.storage_bucket, resource.storage_object_key)).arrayBuffer());
  assert.equal(crypto.createHash("sha256").update(body).digest("hex"), crypto.createHash("sha256").update(direct).digest("hex"));
});

await check("§2.2 an outsider is refused with the same answer as a missing resource", async () => {
  const res = await as(outsider, RESOURCE_CONTENT);
  assert.equal(res.status, 404, `expected 404, got ${res.status}`);
  const text = await res.text();
  assertNoInfrastructure(text, "resource refusal");

  // A resource that does not exist answers identically, so presence cannot be
  // probed by comparing the two.
  const missing = await as(outsider, `/verses/${resource.verse_id}/resources/00000000-0000-4000-8000-000000000000/content`);
  assert.equal(missing.status, 404);
  assert.equal(JSON.parse(text).code, JSON.parse(await missing.text()).code);
});

await check("§2.3 an unauthenticated request is refused", async () => {
  const res = await fetch(`${ORIGIN}${RESOURCE_CONTENT}`);
  assert.equal(res.status, 401);
  await res.body?.cancel();
});

await check("§2.4 the private resource response is uncacheable and varies by cookie", async () => {
  const res = await as(resourceViewer, RESOURCE_CONTENT);
  assert.match(res.headers.get("cache-control"), /^private, no-store/);
  assert.match(res.headers.get("vary") || "", /Cookie/);
  assert.equal(res.headers.get("cross-origin-resource-policy"), "same-site");
  await res.body?.cancel();
});

await check("§2.5 the resource content type comes from the row", async () => {
  const res = await as(resourceViewer, RESOURCE_CONTENT);
  assert.equal(res.headers.get("content-type"), resource.mime_type);
  await res.body?.cancel();
});

await check("§2.6 private resource bytes support Range and HEAD", async () => {
  const ranged = await as(resourceViewer, RESOURCE_CONTENT, { headers: { Range: "bytes=0-15" } });
  assert.equal(ranged.status, 206);
  assert.equal((await ranged.arrayBuffer()).byteLength, 16);
  const head = await as(resourceViewer, RESOURCE_CONTENT, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal((await head.arrayBuffer()).byteLength, 0);
});

await check("§2.7 ?dl=1 attaches with the original filename", async () => {
  const res = await as(resourceViewer, `${RESOURCE_CONTENT}?dl=1`);
  const disposition = res.headers.get("content-disposition");
  assert.match(disposition, /^attachment;/);
  assert.ok(disposition.includes(resource.original_filename.split("/").pop()), disposition);
  assert.equal(disposition.includes(resource.storage_object_key), false, "the object key is not header text");
  await res.body?.cancel();
});

await check("§2.8 the access endpoint returns the byte route and never a signed Storage URL", async () => {
  const res = await as(resourceViewer, RESOURCE_ACCESS);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.access.mode, "private");
  assert.ok(body.access.url.endsWith(RESOURCE_CONTENT), body.access.url);
  assert.equal(body.access.url.includes("token="), false);
  assertNoInfrastructure(JSON.stringify(body), "resource access receipt");
});

await check("§2.9 the resource listing discloses no private bucket or object key", async () => {
  const res = await as(resourceViewer, `/verses/${resource.verse_id}/resources`);
  assert.equal(res.status, 200);
  assertNoInfrastructure(await res.text(), "resource listing");
});

// ─────────────────────────────────────────────────────────────────────────────
// §3 The byte route is authority, not a token
// ─────────────────────────────────────────────────────────────────────────────

await check("§3.1 a URL issued to one viewer does not work for another", async () => {
  const receipt = await (await as(resourceViewer, RESOURCE_ACCESS)).json();
  const url = new URL(receipt.access.url);
  // The exact URL the authorised viewer was given, replayed by an outsider.
  // A signed Storage URL would have served the bytes; this one re-checks.
  const replayed = await fetch(`${ORIGIN}${url.pathname}`, { headers: { "x-test-actor": String(outsider) } });
  assert.equal(replayed.status, 404, `a replayed URL served ${replayed.status} to an outsider`);
  await replayed.body?.cancel();
});

await check("§3.2 the byte route accepts no bucket, key, host or URL parameter", async () => {
  const res = await as(
    resourceViewer,
    `${RESOURCE_CONTENT}?bucket=rora-media&url=http://169.254.169.254/&key=../../etc/passwd&host=evil.example.com`,
  );
  assert.equal(res.status, 200, "the extra parameters are inert");
  const body = Buffer.from(await res.arrayBuffer());
  const direct = Buffer.from(await (await storageBytes(resource.storage_bucket, resource.storage_object_key)).arrayBuffer());
  assert.equal(body.equals(direct), true, "the resource identity still decided which bytes were served");
});

await check("§3.3 no private route ever redirects the browser to Storage", async () => {
  for (const path of [RESOURCE_CONTENT, ATTACHMENT_CONTENT, `${RESOURCE_CONTENT}?dl=1`]) {
    const actor = path.startsWith(`/verses/${resource.verse_id}/resources`) ? resourceViewer : attachmentViewer;
    const res = await as(actor, path);
    assert.equal(res.status >= 300 && res.status < 400, false, `${path} redirected`);
    assert.equal(res.headers.get("location"), null);
    await res.body?.cancel();
  }
});

// ─────────────────────────────────────────────────────────────────────────────

// Closing the listener is not enough. Every request in this proof went through
// global fetch, which keeps its sockets alive, and `server.close()` waits for
// open connections rather than severing them — so the callback never fired and
// the process sat there with all assertions already green. Release the sockets
// explicitly, then wait.
// Teardown, in dependency order. Each of these held the event loop open, and
// the proof was being SIGKILLed by its runner with every assertion already
// green — a hang that was really a missing close.
await new Promise((done) => {
  server.close(done);
  // fetch() keeps its sockets alive and server.close() waits for them, so the
  // callback never fires unless the connections are severed first.
  server.closeIdleConnections?.();
  server.closeAllConnections?.();
});
// The rate limiter opens a module-level ioredis client on first use. Connected
// or reconnecting, it keeps the loop alive on its own.
await closeRateLimitRedis().catch(() => {});

const total = passed + failures.length;
console.log(`\nRora Media Gateway private live proof — ${passed}/${total} checks passed`);
if (failures.length) {
  console.log(failures.map((f) => `\n  ✗ ${f}`).join(""));
  process.exit(1);
}
