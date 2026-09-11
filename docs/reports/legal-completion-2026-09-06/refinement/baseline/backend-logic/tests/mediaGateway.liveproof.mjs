// RORA MEDIA GATEWAY — LIVE HTTP PROOF
// ============================================================================
// The real router, over real HTTP, against real self-hosted Storage, with real
// objects. Nothing here is faked, because the things this file is for are
// exactly the things a fake gets wrong:
//
//   · Storage answers "no such object" with 400 and a JSON body naming the
//     bucket and the key. A fake would have returned 404 and the mapping bug
//     would have shipped.
//   · helmet's default Cross-Origin-Resource-Policy is `same-origin`, which
//     silently blocks every <img> the gateway exists to serve. Only a response
//     that has been through the real middleware stack proves it was overridden.
//   · Range, conditional requests and 416 are the browser behaviours that make
//     video seek work, and they are pass-through semantics — there is nothing
//     to test except the real pass-through.
//
// Requires: SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY pointing at a reachable
// Storage. Run with the self-hosted values, never production.
//
//   node --env-file=<env> tests/mediaGateway.liveproof.mjs
//
// The one write this file performs is a temporary large object used to prove
// streaming rather than buffering. It is created through the ordinary Storage
// service, lives under an unmistakable key prefix, and is removed in a finally
// block whose success is itself asserted.

import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";

import express from "express";
import helmet from "helmet";
import cors from "cors";
import { createClient } from "@supabase/supabase-js";

const STORAGE_URL = String(process.env.SUPABASE_URL || "").trim();
const SERVICE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const MEDIA_BUCKET = String(process.env.SUPABASE_MEDIA_BUCKET || "rora-media").trim();

if (!STORAGE_URL || !SERVICE_KEY) {
  console.error("mediaGateway.liveproof requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  process.exit(2);
}
if (/\.supabase\.co$/i.test(new URL(STORAGE_URL).host)) {
  console.error(`refusing to run against a managed Supabase host (${new URL(STORAGE_URL).host})`);
  process.exit(2);
}

process.env.SESSION_SECRET ||= "media-gateway-liveproof-secret";
process.env.RORA_PUBLIC_MEDIA_ORIGIN ||= "http://127.0.0.1:0";

const { mintObjectReference, mediaUrlForObject } = await import("../mediaArch/mediaReference.js");
const { projectMediaUrl } = await import("../mediaArch/mediaProjection.js");
const mediaRouter = (await import("../mediaArch/mediaRouter.js")).default;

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

// ─── The app, with the same middleware ordering the server uses ──────────────
// helmet and cors go on first, exactly as in server.js, so the CORP override is
// tested against the header that would actually fight it.
const app = express();
app.use(helmet({ hsts: false }));
app.use(cors({ origin: (_origin, cb) => cb(null, true), credentials: true }));
app.use("/media", mediaRouter);

const server = http.createServer(app);
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const PORT = server.address().port;
const ORIGIN = `http://127.0.0.1:${PORT}`;
process.env.RORA_PUBLIC_MEDIA_ORIGIN = ORIGIN;

const storage = createClient(STORAGE_URL, SERVICE_KEY, { auth: { persistSession: false } });

function get(path, { method = "GET", headers = {} } = {}) {
  return fetch(`${ORIGIN}${path}`, { method, headers, redirect: "manual" });
}

async function sha256Of(response) {
  return crypto.createHash("sha256").update(Buffer.from(await response.arrayBuffer())).digest("hex");
}

async function storageFetch(bucket, key, headers = {}) {
  const encoded = key.split("/").map(encodeURIComponent).join("/");
  return fetch(`${STORAGE_URL}/storage/v1/object/${bucket}/${encoded}`, {
    headers: { Authorization: `Bearer ${SERVICE_KEY}`, apikey: SERVICE_KEY, ...headers },
  });
}

// ─── Fixture discovery ───────────────────────────────────────────────────────
// Walked rather than hardcoded, so the proof follows the data instead of
// pinning it to keys a later import might renumber.
async function discoverLargestObject(bucket, prefix = "", depth = 0) {
  if (depth > 6) return null;
  const { data, error } = await storage.storage.from(bucket).list(prefix, { limit: 200 });
  if (error || !data) return null;
  let best = null;
  for (const entry of data) {
    const key = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.id) {
      const size = Number(entry.metadata?.size || 0);
      if (!best || size > best.size) best = { key, size, mime: entry.metadata?.mimetype || null };
    } else {
      const nested = await discoverLargestObject(bucket, key, depth + 1);
      if (nested && (!best || nested.size > best.size)) best = nested;
    }
  }
  return best;
}

const fixture = await discoverLargestObject(MEDIA_BUCKET);
if (!fixture) {
  console.error(`no object found in bucket ${MEDIA_BUCKET}`);
  process.exit(2);
}

const REF = mintObjectReference({ bucket: MEDIA_BUCKET, objectKey: fixture.key });
const PATH = `/media/v1/o/${REF}`;
const direct = await storageFetch(MEDIA_BUCKET, fixture.key);
const DIRECT_ETAG = direct.headers.get("etag");
const DIRECT_LAST_MODIFIED = direct.headers.get("last-modified");
const DIRECT_SHA = await sha256Of(direct);

console.log(`fixture: ${MEDIA_BUCKET}/${fixture.key}  (${fixture.size} bytes, ${fixture.mime})`);

// ─────────────────────────────────────────────────────────────────────────────
// §1 GET
// ─────────────────────────────────────────────────────────────────────────────

await check("§1.1 a valid reference returns 200 with the object's own type and length", async () => {
  const res = await get(PATH);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), fixture.mime);
  assert.equal(Number(res.headers.get("content-length")), fixture.size);
  assert.equal(res.headers.get("accept-ranges"), "bytes");
  assert.equal(res.headers.get("etag"), DIRECT_ETAG);
  assert.ok(res.headers.get("last-modified"), "last-modified is carried");
  await res.body?.cancel();
});

await check("§1.2 the bytes are the object's bytes — SHA256 identical to Storage", async () => {
  assert.equal(await sha256Of(await get(PATH)), DIRECT_SHA);
});

await check("§1.3 no response header names Storage, the bucket, the key or the credential", async () => {
  const res = await get(PATH);
  const serialized = [...res.headers.entries()].map(([k, v]) => `${k}: ${v}`).join("\n");
  for (const leak of [new URL(STORAGE_URL).host, MEDIA_BUCKET, fixture.key, SERVICE_KEY.slice(0, 24), "storage/v1"]) {
    assert.equal(serialized.includes(leak), false, `response headers leaked ${leak.slice(0, 32)}`);
  }
  await res.body?.cancel();
});

await check("§1.4 the cross-origin policy is cross-origin, so helmet's same-origin default did not win", async () => {
  const res = await get(PATH);
  assert.equal(res.headers.get("cross-origin-resource-policy"), "cross-origin");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  await res.body?.cancel();
});

await check("§1.5 an unversioned URL revalidates and a versioned one is immutable", async () => {
  const plain = await get(PATH);
  assert.match(plain.headers.get("cache-control"), /max-age=300/);
  await plain.body?.cancel();
  const versioned = await get(`${PATH}?v=7`);
  assert.match(versioned.headers.get("cache-control"), /immutable/);
  await versioned.body?.cancel();
});

// ─────────────────────────────────────────────────────────────────────────────
// §2 HEAD
// ─────────────────────────────────────────────────────────────────────────────

await check("§2.1 HEAD reports the same metadata as GET and returns no body", async () => {
  const head = await get(PATH, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(Number(head.headers.get("content-length")), fixture.size);
  assert.equal(head.headers.get("content-type"), fixture.mime);
  assert.equal(head.headers.get("etag"), DIRECT_ETAG);
  assert.equal((await head.arrayBuffer()).byteLength, 0);
});

// ─────────────────────────────────────────────────────────────────────────────
// §3 Range — the semantics video seeking is built on
// ─────────────────────────────────────────────────────────────────────────────

await check("§3.1 a bounded range returns 206 with an exact Content-Range", async () => {
  const res = await get(PATH, { headers: { Range: "bytes=0-99" } });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("content-range"), `bytes 0-99/${fixture.size}`);
  assert.equal(Number(res.headers.get("content-length")), 100);
  assert.equal((await res.arrayBuffer()).byteLength, 100);
});

await check("§3.2 an open-ended range returns the tail", async () => {
  const start = fixture.size - 500;
  const res = await get(PATH, { headers: { Range: `bytes=${start}-` } });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("content-range"), `bytes ${start}-${fixture.size - 1}/${fixture.size}`);
  assert.equal((await res.arrayBuffer()).byteLength, 500);
});

await check("§3.3 a suffix range returns the last N bytes", async () => {
  const res = await get(PATH, { headers: { Range: "bytes=-50" } });
  assert.equal(res.status, 206);
  assert.equal((await res.arrayBuffer()).byteLength, 50);
});

await check("§3.4 ranged bytes match the same slice taken from Storage", async () => {
  const mid = Math.floor(fixture.size / 2);
  const range = `bytes=${mid}-${mid + 4095}`;
  const viaGateway = Buffer.from(await (await get(PATH, { headers: { Range: range } })).arrayBuffer());
  const viaStorage = Buffer.from(await (await storageFetch(MEDIA_BUCKET, fixture.key, { Range: range })).arrayBuffer());
  assert.equal(viaGateway.equals(viaStorage), true);
});

await check("§3.5 an unsatisfiable range is 416 and says what would have been valid", async () => {
  const res = await get(PATH, { headers: { Range: `bytes=${fixture.size + 10_000}-` } });
  assert.equal(res.status, 416);
  assert.ok(res.headers.get("content-range"), "the valid extent is reported");
  await res.body?.cancel();
});

await check("§3.6 HEAD with a range still reports partial content", async () => {
  const res = await get(PATH, { method: "HEAD", headers: { Range: "bytes=0-9" } });
  assert.equal(res.status, 206);
  assert.equal(Number(res.headers.get("content-length")), 10);
  assert.equal((await res.arrayBuffer()).byteLength, 0);
});

// ─────────────────────────────────────────────────────────────────────────────
// §4 Conditional requests — what makes the cache policy real
// ─────────────────────────────────────────────────────────────────────────────

await check("§4.1 If-None-Match on the current ETag is 304 with no body", async () => {
  const res = await get(PATH, { headers: { "If-None-Match": DIRECT_ETAG } });
  assert.equal(res.status, 304);
  assert.equal((await res.arrayBuffer()).byteLength, 0);
  assert.equal(res.headers.get("accept-ranges"), "bytes", "ranges stay advertised on a revalidation");
});

await check("§4.2 If-None-Match on a stale ETag returns the object", async () => {
  const res = await get(PATH, { headers: { "If-None-Match": '"not-the-etag"' } });
  assert.equal(res.status, 200);
  await res.body?.cancel();
});

await check("§4.3 If-Modified-Since is honoured", async () => {
  const res = await get(PATH, { headers: { "If-Modified-Since": DIRECT_LAST_MODIFIED } });
  assert.equal(res.status, 304);
  await res.body?.cancel();
});

await check("§4.4 If-Range with the current ETag still serves the partial range", async () => {
  const res = await get(PATH, { headers: { "If-Range": DIRECT_ETAG, Range: "bytes=0-9" } });
  assert.equal(res.status, 206);
  assert.equal((await res.arrayBuffer()).byteLength, 10);
});

// ─────────────────────────────────────────────────────────────────────────────
// §5 Disposition
// ─────────────────────────────────────────────────────────────────────────────

await check("§5.1 renderable media has no disposition, so it stays inline", async () => {
  const res = await get(PATH);
  assert.equal(res.headers.get("content-disposition"), null);
  await res.body?.cancel();
});

await check("§5.2 dl=1 attaches, with a filename taken from the signed key and never from the query", async () => {
  const res = await get(`${PATH}?dl=1`);
  const disposition = res.headers.get("content-disposition");
  assert.match(disposition, /^attachment;/);
  assert.ok(disposition.includes(fixture.key.split("/").pop()), disposition);
  assert.equal(disposition.includes("/"), false, "the object path is not in the header");
  await res.body?.cancel();
});

// ─────────────────────────────────────────────────────────────────────────────
// §6 Refusals — every one of them looks the same from outside
// ─────────────────────────────────────────────────────────────────────────────

const forgedPrivate = (() => {
  const payload = "1|r|verse/183/resources/1782764534524-73496b8d-266d-4863-9a34-61e7ff4a6e98.md";
  const key = crypto.createHmac("sha256", process.env.SESSION_SECRET).update("rora.media.reference.v1").digest();
  const tag = crypto.createHmac("sha256", key).update(payload, "utf8").digest().subarray(0, 16);
  return `${Buffer.from(payload, "utf8").toString("base64url")}.${tag.toString("base64url")}`;
})();

const signedMissing = mintObjectReference({ bucket: MEDIA_BUCKET, objectKey: "posts/does-not-exist-000000.jpg" });

for (const [label, path] of [
  ["garbage", "/media/v1/o/nonsense"],
  ["empty tag", `/media/v1/o/${REF.slice(0, REF.indexOf("."))}.`],
  ["tampered payload", `/media/v1/o/A${REF}`],
  ["a URL offered as a reference", `/media/v1/o/${encodeURIComponent("https://evil.example.com/x.jpg")}`],
  ["path traversal", "/media/v1/o/..%2f..%2f..%2fetc%2fpasswd"],
  ["encoded traversal inside a reference", `/media/v1/o/${encodeURIComponent("../rora-resource-private/a.md")}`],
  ["a correctly signed reference for a PRIVATE bucket", `/media/v1/o/${forgedPrivate}`],
  ["a correctly signed reference for an object that does not exist", `/media/v1/o/${signedMissing}`],
]) {
  await check(`§6 ${label} is refused as 404, with no detail`, async () => {
    const res = await get(path);
    assert.equal(res.status, 404, `${label} returned ${res.status}`);
    const body = await res.text();
    for (const leak of [MEDIA_BUCKET, "rora-resource-private", new URL(STORAGE_URL).host, "storage/v1", "passwd"]) {
      assert.equal(body.includes(leak), false, `${label} leaked ${leak} in its body`);
    }
    assert.equal(res.headers.get("cache-control"), "no-store");
  });
}

await check("§6.9 a query parameter cannot redirect the fetch — extra parameters are inert", async () => {
  const res = await get(`${PATH}?url=http://169.254.169.254/&bucket=rora-resource-private&host=evil.example.com`);
  assert.equal(res.status, 200, "the reference still decides, and nothing else does");
  assert.equal(await sha256Of(res), DIRECT_SHA);
});

await check("§6.10 the gateway never redirects a browser to Storage", async () => {
  for (const path of [PATH, `${PATH}?dl=1`, "/media/v1/o/nonsense"]) {
    const res = await get(path);
    assert.equal(res.status >= 300 && res.status < 400 && res.status !== 304, false, `${path} redirected`);
    assert.equal(res.headers.get("location"), null);
    await res.body?.cancel();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// §7 Projection — what a browser payload looks like afterwards
// ─────────────────────────────────────────────────────────────────────────────

await check("§7.1 a stored Storage URL projects to a gateway URL that serves the same bytes", async () => {
  const stored = `${STORAGE_URL}/storage/v1/object/public/${MEDIA_BUCKET}/${fixture.key}`;
  const projected = projectMediaUrl(stored);
  assert.notEqual(projected, stored);
  assert.equal(projected.startsWith(`${ORIGIN}/media/v1/o/`), true, projected);
  assert.equal(projected.includes(new URL(STORAGE_URL).host), false);
  assert.equal(projected.includes(MEDIA_BUCKET), false);
  assert.equal(await sha256Of(await fetch(projected)), DIRECT_SHA);
});

await check("§7.2 the minted URL and the projected URL are the same URL", async () => {
  const stored = `${STORAGE_URL}/storage/v1/object/public/${MEDIA_BUCKET}/${fixture.key}`;
  assert.equal(projectMediaUrl(stored), mediaUrlForObject({ bucket: MEDIA_BUCKET, objectKey: fixture.key }));
});

// ─────────────────────────────────────────────────────────────────────────────
// §8 Streaming — proven on an object too large to buffer quietly
// ─────────────────────────────────────────────────────────────────────────────

const LARGE_KEY = `_media-gateway-selfcheck/${crypto.randomUUID()}.bin`;
// 40 MiB: the bucket carries a 50 MiB file_size_limit and an
// {image/*, video/mp4, video/webm} MIME allowlist, so the fixture has to be a
// legal upload as well as a large one.
const LARGE_BYTES = 40 * 1024 * 1024;
let largeCreated = false;

try {
  const payload = Buffer.alloc(LARGE_BYTES, 7);
  const { error } = await storage.storage.from(MEDIA_BUCKET).upload(LARGE_KEY, payload, {
    contentType: "image/jpeg",
    upsert: false,
  });
  if (error) throw error;
  largeCreated = true;

  const largePath = `/media/v1/o/${mintObjectReference({ bucket: MEDIA_BUCKET, objectKey: LARGE_KEY })}`;

  await check("§8.1 a 40 MiB object streams end to end with the right length", async () => {
    const res = await get(largePath);
    assert.equal(res.status, 200);
    assert.equal(Number(res.headers.get("content-length")), LARGE_BYTES);
    let received = 0;
    for await (const chunk of res.body) received += chunk.length;
    assert.equal(received, LARGE_BYTES);
  });

  await check("§8.2 the first byte arrives long before the last — the object is not buffered first", async () => {
    const started = process.hrtime.bigint();
    const res = await get(largePath);
    const reader = res.body.getReader();
    const first = await reader.read();
    const firstByteMs = Number(process.hrtime.bigint() - started) / 1e6;
    assert.ok(first.value?.length > 0, "a chunk arrived");
    let received = first.value.length;
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      received += next.value.length;
    }
    const totalMs = Number(process.hrtime.bigint() - started) / 1e6;
    assert.equal(received, LARGE_BYTES);
    // A handler that materialised the object would have to finish the whole
    // upstream read before writing anything, so first-byte and last-byte would
    // land together. Streaming makes first-byte a small fraction of the total.
    assert.ok(
      firstByteMs < totalMs * 0.5,
      `first byte at ${firstByteMs.toFixed(1)}ms of ${totalMs.toFixed(1)}ms total — looks buffered`,
    );
    console.log(`  streaming: first byte ${firstByteMs.toFixed(1)}ms, complete ${totalMs.toFixed(1)}ms`);
  });

  await check("§8.3 eight concurrent 40 MiB streams do not cost eight buffered copies", async () => {
    const before = process.memoryUsage().rss;
    let peak = before;
    const sampler = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss); }, 5);
    await Promise.all(Array.from({ length: 8 }, async () => {
      const res = await get(largePath);
      for await (const chunk of res.body) peak = Math.max(peak, process.memoryUsage().rss + chunk.length * 0);
    }));
    clearInterval(sampler);
    const growthMb = (peak - before) / (1024 * 1024);
    console.log(`  streaming: peak RSS growth across 8 concurrent 40 MiB reads = ${growthMb.toFixed(1)} MiB`);
    // Buffering would need ~320 MiB for the eight bodies alone. The test client
    // itself accumulates nothing, so anything near that is the server.
    assert.ok(growthMb < 160, `RSS grew ${growthMb.toFixed(1)} MiB — consistent with buffering`);
  });

  await check("§8.4 a client that disconnects mid-stream leaves the server healthy", async () => {
    const controller = new AbortController();
    const res = await fetch(`${ORIGIN}${largePath}`, { signal: controller.signal });
    const reader = res.body.getReader();
    await reader.read();
    controller.abort();
    await new Promise((done) => setTimeout(done, 150));
    // The proof that the abort was handled rather than swallowed: the very next
    // request is served normally by the same process.
    const after = await get(PATH);
    assert.equal(after.status, 200);
    assert.equal(await sha256Of(after), DIRECT_SHA);
  });

  await check("§8.5 range works on the large object, so seeking scales", async () => {
    const res = await get(largePath, { headers: { Range: "bytes=20971520-20971775" } });
    assert.equal(res.status, 206);
    assert.equal(res.headers.get("content-range"), `bytes 20971520-20971775/${LARGE_BYTES}`);
    assert.equal((await res.arrayBuffer()).byteLength, 256);
  });
} catch (error) {
  failures.push(`§8 streaming fixture — ${error?.message || error}`);
} finally {
  if (largeCreated) {
    const { error } = await storage.storage.from(MEDIA_BUCKET).remove([LARGE_KEY]);
    await check("§8.6 the temporary streaming fixture is removed", async () => {
      assert.equal(error ?? null, null, `cleanup failed: ${error?.message}`);
      const probe = await storageFetch(MEDIA_BUCKET, LARGE_KEY);
      assert.ok(probe.status === 400 || probe.status === 404, `fixture still present (${probe.status})`);
      await probe.body?.cancel();
    });
  }
}

// ─────────────────────────────────────────────────────────────────────────────

await new Promise((done) => server.close(done));

const total = passed + failures.length;
console.log(`\nRora Media Gateway live proof — ${passed}/${total} checks passed`);
if (failures.length) {
  console.log(failures.map((f) => `\n  ✗ ${f}`).join(""));
  process.exit(1);
}
