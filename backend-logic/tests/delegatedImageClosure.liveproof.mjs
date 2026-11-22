// DELEGATED IMAGE AUTHORITY CLOSURE — LIVE PROOF
// ============================================================================
// The Showcase Work-image gate, end to end, against the real database and real
// self-hosted Storage, with the real router and the real authority chain.
//
// This gate was the last place a signed Storage URL reached a browser. It did
// so as a 302 `Location`, which is easy to miss precisely because nothing in the
// response body mentions Storage: the browser learned the private host, and for
// a private object received a bearer credential that outlived the Work
// visibility check that produced it and kept working after the Work was hidden.
//
// What is proven here is not "the bytes arrive" — it is that the WORK ROW is
// still the authority, that it is re-proved on the byte request, and that
// nothing about Storage survives on the wire.
//
//   node --env-file=<env> tests/delegatedImageClosure.liveproof.mjs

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
  console.error("delegatedImageClosure.liveproof requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  process.exit(2);
}
if (/\.supabase\.co$/i.test(new URL(STORAGE_URL).host)) {
  console.error(`refusing to run against a managed Supabase host (${new URL(STORAGE_URL).host})`);
  process.exit(2);
}

process.env.SESSION_SECRET ||= "delegated-image-closure-liveproof";

const { supabase } = await import("../shared/db.js");
const showcaseRouter = (await import("../verseArch/recipes/showcaseRoutes.js")).default;

let passed = 0;
const failures = [];

async function check(label, fn) {
  try { await fn(); passed += 1; }
  catch (error) { failures.push(`${label} — ${error?.message || error}`); }
}

// ─── Fixture discovery ───────────────────────────────────────────────────────
// A Showcase Work whose cover Resource is a PRIVATE object: the case that used
// to hand out a signed URL.

const { data: works } = await supabase
  .from("rora_posts")
  .select("id, verse_id, user_id, visibility, metadata")
  .not("metadata->showcase", "is", null)
  .limit(50);

const candidates = (works || []).filter((row) => row?.metadata?.showcase?.coverResourceId);
if (!candidates.length) { console.error("no Showcase work with a cover resource"); process.exit(2); }

const { data: resources } = await supabase
  .from("verse_resources")
  .select("id, verse_id, resource_type, status, moderation_status, storage_access_mode, storage_bucket, storage_object_key, mime_type, metadata")
  .in("id", candidates.map((w) => String(w.metadata.showcase.coverResourceId)));

const resourceById = new Map((resources || []).map((r) => [String(r.id).toLowerCase(), r]));
const work = candidates.find((w) => {
  const r = resourceById.get(String(w.metadata.showcase.coverResourceId).toLowerCase());
  return r && r.storage_object_key && r.status === "active" && r.moderation_status === "clean";
});
if (!work) { console.error("no Showcase work with a resolvable cover resource"); process.exit(2); }
const resource = resourceById.get(String(work.metadata.showcase.coverResourceId).toLowerCase());

const { data: verseRow } = await supabase
  .from("verses").select("verse_id, slug, visibility, owner_user_id").eq("verse_id", work.verse_id).maybeSingle();

const { data: members } = await supabase
  .from("verse_memberships").select("user_id, role, status").eq("verse_id", work.verse_id).eq("status", "active");
const owner = Number(verseRow?.owner_user_id ?? members?.find((m) => m.role === "owner")?.user_id);

const { data: accounts } = await supabase.from("rora").select("id").limit(200);
const memberIds = new Set((members || []).map((m) => Number(m.user_id)));
const outsider = (accounts || []).map((a) => Number(a.id)).find((id) => id !== owner && !memberIds.has(id));
if (!owner || !outsider) { console.error(`incomplete actors (owner=${owner} outsider=${outsider})`); process.exit(2); }

// ─── The app ─────────────────────────────────────────────────────────────────
const app = express();
app.use(helmet({ hsts: false }));
app.use(cors({ origin: (_o, cb) => cb(null, true), credentials: true }));
app.use(express.json());
app.use((req, _res, next) => {
  const actor = Number(req.headers["x-test-actor"]);
  req.session = Number.isFinite(actor) && actor > 0 ? { user: { id: actor } } : {};
  next();
});
app.use("/verses", showcaseRouter);

const server = http.createServer(app);
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

const IMAGE = `/verses/${work.verse_id}/showcase/works/${work.id}/image`;

function as(actor, path, { method = "GET", headers = {} } = {}) {
  return fetch(`${ORIGIN}${path}`, {
    method,
    headers: actor ? { "x-test-actor": String(actor), ...headers } : headers,
    // Manual, so a 302 is observed rather than silently followed — the whole
    // point of this proof is that there is no longer one.
    redirect: "manual",
  });
}

async function storageBytes(bucket, key) {
  const encoded = key.split("/").map(encodeURIComponent).join("/");
  return fetch(`${STORAGE_URL}/storage/v1/object/${bucket}/${encoded}`, {
    headers: { Authorization: `Bearer ${SERVICE_KEY}`, apikey: SERVICE_KEY },
  });
}

const NO_LEAK = [
  new URL(STORAGE_URL).host,
  resource.storage_bucket,
  resource.storage_object_key,
  "storage/v1",
  "/object/sign/",
  SERVICE_KEY.slice(0, 24),
];

function assertNoInfrastructure(text, label) {
  for (const leak of NO_LEAK) {
    if (!leak) continue;
    assert.equal(text.includes(leak), false, `${label} leaked ${String(leak).slice(0, 40)}`);
  }
}

console.log(`work ${work.id} in verse ${work.verse_id} (${verseRow?.visibility}), work visibility ${work.visibility}`);
console.log(`cover ${resource.id} — ${resource.storage_access_mode} ${resource.mime_type}`);
console.log(`actors: owner ${owner}, outsider ${outsider}`);

// ─────────────────────────────────────────────────────────────────────────────
// §1 The gate serves bytes, and never a redirect
// ─────────────────────────────────────────────────────────────────────────────

await check("§1.1 an authorised viewer receives the image bytes, not a redirect", async () => {
  const res = await as(owner, IMAGE);
  assert.equal(res.status, 200, `expected 200, got ${res.status}`);
  assert.equal(res.headers.get("location"), null, "the gate must not redirect");
  const body = Buffer.from(await res.arrayBuffer());
  const direct = Buffer.from(await (await storageBytes(resource.storage_bucket, resource.storage_object_key)).arrayBuffer());
  assert.equal(
    crypto.createHash("sha256").update(body).digest("hex"),
    crypto.createHash("sha256").update(direct).digest("hex"),
  );
});

await check("§1.2 no signed Storage URL, host, bucket or key appears anywhere in the response", async () => {
  const res = await as(owner, IMAGE);
  const headerText = [...res.headers.entries()].map(([k, v]) => `${k}: ${v}`).join("\n");
  assertNoInfrastructure(headerText, "work image headers");
  assert.equal(/token=/.test(headerText), false, "no signed-URL token parameter");
  await res.body?.cancel();
});

await check("§1.3 the content type comes from the resource row", async () => {
  const res = await as(owner, IMAGE);
  assert.equal(res.headers.get("content-type"), resource.mime_type);
  await res.body?.cancel();
});

await check("§1.4 the deliberate gate headers are preserved", async () => {
  const res = await as(owner, IMAGE);
  // Both still load-bearing: helmet's global same-origin CORP would block the
  // app origin's <img> without this. REFINEMENT List 03 part 2 (owner's call,
  // option B): the UNVERSIONED path stays `private, no-store`; the path the
  // reads mint now carries `?v=<coverResourceId>` and is checked below.
  assert.equal(res.headers.get("cache-control"), "private, no-store");
  assert.equal(res.headers.get("cross-origin-resource-policy"), "cross-origin");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  await res.body?.cancel();
});

await check("§1.4b the versioned path (List 03 part 2) is kept on the device only for a write-once, unrestricted cover", async () => {
  // A cover Resource's object is written once and never replaced, so `?v=<coverResourceId>` always means the same
  // bytes; such an answer follows the DM-media rule. A name that is not write-once, or a restricted object, does not.
  const res = await as(owner, `${IMAGE}?v=${String(resource.id).toLowerCase()}`);
  const { isWriteOnceObjectKey } = await import("../mediaArch/mediaContract.js");
  const writeOnce = isWriteOnceObjectKey(resource.storage_object_key);
  assert.ok(["private, max-age=86400, immutable", "private, no-store"].includes(res.headers.get("cache-control")));
  if (!writeOnce) assert.equal(res.headers.get("cache-control"), "private, no-store");
  const stale = await as(owner, `${IMAGE}?v=00000000-0000-4000-8000-000000000000`);
  assert.equal(stale.headers.get("cache-control"), "private, no-store");
  await res.body?.cancel(); await stale.body?.cancel();
});

await check("§1.5 HEAD answers with metadata and no body", async () => {
  const res = await as(owner, IMAGE, { method: "HEAD" });
  assert.equal(res.status, 200);
  assert.ok(Number(res.headers.get("content-length")) > 0);
  assert.equal((await res.arrayBuffer()).byteLength, 0);
});

await check("§1.6 Range is supported on the gate", async () => {
  const res = await as(owner, IMAGE, { headers: { Range: "bytes=0-63" } });
  assert.equal(res.status, 206);
  assert.equal((await res.arrayBuffer()).byteLength, 64);
});

// ─────────────────────────────────────────────────────────────────────────────
// §2 The WORK row is still the authority, and it is re-proved per request
// ─────────────────────────────────────────────────────────────────────────────

await check("§2.1 an outsider is refused, and the refusal discloses nothing", async () => {
  const res = await as(outsider, IMAGE);
  assert.equal(res.status === 200, false, "an outsider must not receive the bytes");
  assertNoInfrastructure(await res.text(), "outsider refusal");
});

await check("§2.2 an unauthenticated request is refused", async () => {
  const res = await fetch(`${ORIGIN}${IMAGE}`, { redirect: "manual" });
  assert.equal(res.status, 401);
  await res.body?.cancel();
});

await check("§2.3 a work id from another Verse is indistinguishable from a missing one", async () => {
  const otherVerse = (await supabase.from("verses").select("verse_id").neq("verse_id", work.verse_id).limit(1)).data?.[0];
  assert.ok(otherVerse, "a second verse exists");
  const crossVerse = await as(owner, `/verses/${otherVerse.verse_id}/showcase/works/${work.id}/image`);
  const missing = await as(owner, `/verses/${work.verse_id}/showcase/works/999999999/image`);
  assert.equal(crossVerse.status, missing.status, "cross-verse and missing answer alike");
  assert.equal(crossVerse.status === 200, false);
  assertNoInfrastructure(await crossVerse.text(), "cross-verse refusal");
  await missing.body?.cancel();
});

await check("§2.4 hiding the Work takes effect on the very next byte request", async () => {
  // The property the signed URL could not have: revocation is immediate,
  // because the byte request re-proves visibility rather than trusting a URL
  // that was minted when the Work was still visible.
  const before = await as(owner, IMAGE);
  assert.equal(before.status, 200);
  await before.body?.cancel();

  const original = work.visibility;
  const { error: hideError } = await supabase
    .from("rora_posts").update({ visibility: "private" }).eq("id", work.id);
  assert.equal(hideError ?? null, null, `could not hide the work: ${hideError?.message}`);
  try {
    // A viewer who is NOT the owner loses access at once. The owner keeps it,
    // which is the correct product behaviour for their own private work.
    const outsiderAfter = await as(outsider, IMAGE);
    assert.equal(outsiderAfter.status === 200, false, "a hidden work still served bytes");
    await outsiderAfter.body?.cancel();
  } finally {
    const { error: restoreError } = await supabase
      .from("rora_posts").update({ visibility: original }).eq("id", work.id);
    assert.equal(restoreError ?? null, null, `FAILED TO RESTORE work visibility: ${restoreError?.message}`);
  }

  // Restored, and proven restored.
  const after = await as(owner, IMAGE);
  assert.equal(after.status, 200, "the fixture was left as it was found");
  await after.body?.cancel();
});

await check("§2.5 a moderated cover resource goes dark without saying why", async () => {
  const { error: hideError } = await supabase
    .from("verse_resources").update({ moderation_status: "removed" }).eq("id", resource.id);
  assert.equal(hideError ?? null, null, `could not moderate the resource: ${hideError?.message}`);
  try {
    const res = await as(owner, IMAGE);
    assert.equal(res.status === 200, false, "a moderated image still served bytes");
    assertNoInfrastructure(await res.text(), "moderated refusal");
  } finally {
    const { error: restoreError } = await supabase
      .from("verse_resources").update({ moderation_status: resource.moderation_status }).eq("id", resource.id);
    assert.equal(restoreError ?? null, null, `FAILED TO RESTORE moderation_status: ${restoreError?.message}`);
  }
  const after = await as(owner, IMAGE);
  assert.equal(after.status, 200, "the fixture was left as it was found");
  await after.body?.cancel();
});

// ─────────────────────────────────────────────────────────────────────────────
// §3 No bearer replacement was introduced
// ─────────────────────────────────────────────────────────────────────────────

await check("§3.1 the gate path grants nothing on its own — an outsider replaying it is refused", async () => {
  const authorised = await as(owner, IMAGE);
  assert.equal(authorised.status, 200);
  await authorised.body?.cancel();
  // The exact same path, which is all the DOM ever contains.
  const replayed = await as(outsider, IMAGE);
  assert.equal(replayed.status === 200, false);
  await replayed.body?.cancel();
});

await check("§3.2 extra query parameters cannot redirect the fetch", async () => {
  const res = await as(owner, `${IMAGE}?url=http://169.254.169.254/&bucket=rora-media&key=../../etc/passwd`);
  assert.equal(res.status, 200, "the work identity still decides");
  const body = Buffer.from(await res.arrayBuffer());
  const direct = Buffer.from(await (await storageBytes(resource.storage_bucket, resource.storage_object_key)).arrayBuffer());
  assert.equal(body.equals(direct), true);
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
console.log(`\nDelegated image closure live proof — ${passed}/${total} checks passed`);
if (failures.length) {
  console.log(failures.map((f) => `\n  ✗ ${f}`).join(""));
  process.exit(1);
}
