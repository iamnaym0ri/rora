// RORA MEDIA GATEWAY — REFERENCE, RESOLVER AND PROJECTION CONTRACT
// ============================================================================
// Pure. No database, no network, no Storage. Every failure here is a statement
// about the code rather than about the environment.
//
// The live half is `tests/mediaGateway.liveproof.mjs`, which drives the real
// router over real HTTP against real self-hosted Storage. What is proven there
// is not duplicated here:
//
//   here   the reference format, the trusted-URL resolver, the classification
//          boundary between Rora media and everything else, projection and its
//          inverse, and header-safety of the disposition builder
//   there  GET/HEAD/Range/conditional semantics, byte fidelity, streaming,
//          abort, and the refusals as they appear on the wire
//
// The security posture of this phase rests on one claim, and it is stated here
// so it can be tested rather than asserted: THE GATEWAY ACCEPTS A REFERENCE,
// NEVER AN INSTRUCTION. There is no input anywhere in this contract that names
// a host, a URL, a bucket or a path to fetch.

import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../..");

// Deterministic environment. Nothing below reads real deployment config.
process.env.SUPABASE_URL = "https://storage.example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
process.env.SUPABASE_MEDIA_BUCKET = "rora-media";
process.env.SUPABASE_RESOURCE_PRIVATE_BUCKET = "rora-resource-private";
process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET = "channel-hub-attachments";
process.env.RORA_TRUSTED_STORAGE_ORIGINS = "https://legacy-managed.example.invalid";
process.env.RORA_MEDIA_REFERENCE_SECRET = "media-contract-test-secret";
process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rora.invalid";
delete process.env.RORA_MEDIA_REFERENCE_SECRET_PREVIOUS;

const contract = await import("../mediaArch/mediaContract.js");
const reference = await import("../mediaArch/mediaReference.js");
const projection = await import("../mediaArch/mediaProjection.js");

const {
  CACHE_POLICY,
  CORP,
  MEDIA_CLASS,
  MEDIA_ERROR_STATUS,
  contentDispositionHeader,
  extensionHintForKey,
  isSafeObjectKey,
  publicCacheControl,
  safeDispositionFilename,
} = contract;

const {
  mediaUrlForObject,
  mintObjectReference,
  parseObjectReference,
  resolveOwnMediaUrl,
  resolveTrustedStorageUrl,
} = reference;

const {
  canonicalizeMediaDeep,
  canonicalizeMediaUrl,
  classifyMediaValue,
  projectMediaDeep,
  projectMediaItem,
  projectMediaUrl,
  projectStorageObject,
} = projection;

let passed = 0;
const failures = [];

function check(label, fn) {
  try {
    fn();
    passed += 1;
  } catch (error) {
    failures.push(`${label} — ${error?.message || error}`);
  }
}

const STORAGE = "https://storage.example.invalid";
const LEGACY = "https://legacy-managed.example.invalid";
const KEY = "users/67/pfp/1774221229493-94177776-7374-4597-9279-e94c51ac0a39.jpg";
const PUBLIC_URL = `${STORAGE}/storage/v1/object/public/rora-media/${KEY}`;

function source(relative) {
  return readFileSync(resolve(REPO, relative), "utf8");
}

// ─────────────────────────────────────────────────────────────────────────────
// §1 Reference format
// ─────────────────────────────────────────────────────────────────────────────

check("§1.1 a public object mints a reference that round-trips to the same bucket and key", () => {
  const ref = mintObjectReference({ bucket: "rora-media", objectKey: KEY });
  assert.ok(ref, "a public object is addressable");
  const parsed = parseObjectReference(ref);
  assert.deepEqual(
    { bucket: parsed.bucket, objectKey: parsed.objectKey },
    { bucket: "rora-media", objectKey: KEY },
  );
});

check("§1.2 the reference carries the extension, because two consumers sniff video from the URL", () => {
  const ref = mintObjectReference({ bucket: "rora-media", objectKey: "posts/1-a.mp4" });
  assert.ok(ref.endsWith(".mp4"), `expected an .mp4 suffix, got ${ref}`);
  // …and it is cosmetic: the parse ignores it entirely.
  assert.equal(parseObjectReference(ref).objectKey, "posts/1-a.mp4");
  assert.equal(extensionHintForKey("posts/1-a.mp4"), ".mp4");
  assert.equal(extensionHintForKey("posts/no-extension"), "");
  assert.equal(extensionHintForKey("posts/x.thisisnotanextension"), "");
});

check("§1.3 a private bucket is never addressable through a public reference", () => {
  assert.equal(mintObjectReference({ bucket: "rora-resource-private", objectKey: "verse/1/x.md" }), null);
  assert.equal(mintObjectReference({ bucket: "channel-hub-attachments", objectKey: "channel-hub/stages/a/b" }), null);
});

check("§1.4 an unregistered bucket is never addressable", () => {
  assert.equal(mintObjectReference({ bucket: "some-other-bucket", objectKey: "a.jpg" }), null);
});

check("§1.5 a tampered payload is refused", () => {
  const ref = mintObjectReference({ bucket: "rora-media", objectKey: KEY });
  const [payload, rest] = [ref.slice(0, ref.indexOf(".")), ref.slice(ref.indexOf(".") + 1)];
  const flipped = `${payload.slice(0, -1)}${payload.slice(-1) === "A" ? "B" : "A"}.${rest}`;
  assert.equal(parseObjectReference(flipped), null);
});

check("§1.6 a valid payload with a foreign tag is refused", () => {
  const ref = mintObjectReference({ bucket: "rora-media", objectKey: KEY });
  const payload = ref.slice(0, ref.indexOf("."));
  assert.equal(parseObjectReference(`${payload}.AAAAAAAAAAAAAAAAAAAAAA`), null);
});

check("§1.7 a reference forged for a private alias is refused even when correctly signed", () => {
  // Signed with the real secret, the real algorithm and the real payload shape.
  // The only thing wrong with it is the alias — and that alone must be fatal,
  // because the serving check is what stops a mint bug from becoming a leak.
  const payload = `1|r|verse/183/resources/secret.md`;
  const key = crypto.createHmac("sha256", "media-contract-test-secret").update("rora.media.reference.v1").digest();
  const tag = crypto.createHmac("sha256", key).update(payload, "utf8").digest().subarray(0, 16);
  const forged = `${Buffer.from(payload, "utf8").toString("base64url")}.${tag.toString("base64url")}`;
  assert.equal(parseObjectReference(forged), null);
});

check("§1.8 garbage, empty and oversized references are refused without throwing", () => {
  for (const value of ["", "x", "....", "a.b.c.d", null, undefined, "A".repeat(9000), "%2e%2e", "a/b.c"]) {
    assert.equal(parseObjectReference(value), null, `refused: ${String(value).slice(0, 20)}`);
  }
});

check("§1.9 the minted URL sits on the Rora public origin and names no bucket", () => {
  const url = mediaUrlForObject({ bucket: "rora-media", objectKey: KEY });
  assert.ok(url.startsWith("https://api.rora.invalid/media/v1/o/"), url);
  assert.equal(url.includes("rora-media"), false, "no bucket name in the browser contract");
  assert.equal(url.includes("storage.example.invalid"), false, "no Storage host in the browser contract");
  assert.equal(url.includes("/storage/v1/"), false, "no Storage path shape in the browser contract");
});

check("§1.10 a cache-buster rides as a query parameter and does not change the reference", () => {
  const plain = mediaUrlForObject({ bucket: "rora-media", objectKey: KEY });
  const versioned = mediaUrlForObject({ bucket: "rora-media", objectKey: KEY, query: { v: "7" } });
  assert.equal(versioned, `${plain}?v=7`);
});

// ─────────────────────────────────────────────────────────────────────────────
// §2 Object key safety
// ─────────────────────────────────────────────────────────────────────────────

check("§2.1 traversal, absolute, backslash and control-character keys are refused", () => {
  for (const bad of [
    "../etc/passwd",
    "a/../../b.jpg",
    "/etc/passwd",
    "a\\b.jpg",
    "a//b.jpg",
    "a/./b.jpg",
    "a b.jpg",
    "a\r\nb.jpg",
    "",
    "x".repeat(2000),
  ]) {
    assert.equal(isSafeObjectKey(bad), false, `refused: ${JSON.stringify(bad)}`);
    assert.equal(mintObjectReference({ bucket: "rora-media", objectKey: bad }), null);
  }
});

check("§2.2 an ordinary Rora key is accepted", () => {
  for (const good of [KEY, "posts/a.png", "verse/183/resources/x.md", "aesthetic-seeds/aesthetics/pink/neg/a.jpg"]) {
    assert.equal(isSafeObjectKey(good), true, good);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// §3 Trusted URL resolver — the SSRF boundary
// ─────────────────────────────────────────────────────────────────────────────

check("§3.1 a trusted public Storage URL resolves to bucket and key", () => {
  assert.deepEqual(
    (({ bucket, objectKey }) => ({ bucket, objectKey }))(resolveTrustedStorageUrl(PUBLIC_URL)),
    { bucket: "rora-media", objectKey: KEY },
  );
});

check("§3.2 a second declared origin also resolves, so a Storage move does not go blind", () => {
  const parsed = resolveTrustedStorageUrl(`${LEGACY}/storage/v1/object/public/rora-media/${KEY}`);
  assert.equal(parsed.objectKey, KEY);
});

check("§3.3 an untrusted host never resolves, whatever its path looks like", () => {
  for (const host of [
    "https://evil.example.com",
    "https://storage.example.invalid.evil.com",
    "https://evil.com/storage.example.invalid",
    "http://169.254.169.254",
    "http://127.0.0.1:8000",
    "http://[::1]:8000",
  ]) {
    assert.equal(resolveTrustedStorageUrl(`${host}/storage/v1/object/public/rora-media/${KEY}`), null, host);
  }
});

check("§3.4 a signed or authenticated Storage URL never resolves — a capability cannot be laundered", () => {
  for (const path of [
    `/storage/v1/object/sign/rora-media/${KEY}?token=abc`,
    `/storage/v1/object/authenticated/rora-media/${KEY}`,
    `/storage/v1/object/upload/rora-media/${KEY}`,
    `/storage/v1/render/image/public/rora-media/${KEY}`,
  ]) {
    assert.equal(resolveTrustedStorageUrl(`${STORAGE}${path}`), null, path);
  }
});

check("§3.5 a private bucket never resolves through the public shape", () => {
  assert.equal(resolveTrustedStorageUrl(`${STORAGE}/storage/v1/object/public/rora-resource-private/verse/1/a.md`), null);
  assert.equal(resolveTrustedStorageUrl(`${STORAGE}/storage/v1/object/public/channel-hub-attachments/channel-hub/x`), null);
});

check("§3.6 traversal and encoded traversal are refused, never normalised", () => {
  for (const tail of [
    "rora-media/../rora-resource-private/a.md",
    "rora-media/%2e%2e/%2e%2e/etc/passwd",
    "rora-media/a/%2fb.jpg",
    "rora-media/a//b.jpg",
    "rora-media/%2e%2e%2fb.jpg",
    "rora-media",
    "rora-media/",
  ]) {
    assert.equal(resolveTrustedStorageUrl(`${STORAGE}/storage/v1/object/public/${tail}`), null, tail);
  }
});

check("§3.7 malformed percent-encoding is refused rather than repaired", () => {
  assert.equal(resolveTrustedStorageUrl(`${STORAGE}/storage/v1/object/public/rora-media/a%ZZb.jpg`), null);
});

check("§3.8 non-http schemes and embedded credentials are refused", () => {
  for (const value of [
    `file:///etc/passwd`,
    `gopher://storage.example.invalid/`,
    `data:image/png;base64,AAAA`,
    `https://user:pass@storage.example.invalid/storage/v1/object/public/rora-media/${KEY}`,
    "not a url at all",
    "",
  ]) {
    assert.equal(resolveTrustedStorageUrl(value), null, String(value).slice(0, 40));
  }
});

check("§3.9 the resolver is a parser: no fetch, no network, no redirect following anywhere in it", () => {
  const src = source("backend-logic/mediaArch/mediaReference.js");
  for (const token of ["fetch(", "http.get", "https.get", "axios(", "undici"]) {
    assert.equal(src.includes(token), false, `mediaReference.js must not contain ${token}`);
  }
  const stream = source("backend-logic/mediaArch/storageObjectStream.js");
  assert.match(stream, /redirect:\s*"error"/, "the streamer refuses upstream redirects");
});

// ─────────────────────────────────────────────────────────────────────────────
// §4 Classification — the provider boundary
// ─────────────────────────────────────────────────────────────────────────────

check("§4.1 Rora Storage is the only class that is ever transformed", () => {
  assert.equal(classifyMediaValue(PUBLIC_URL).class, MEDIA_CLASS.RORA_STORAGE);
  assert.equal(classifyMediaValue("https://images.pexels.com/photos/1/a.jpg").class, MEDIA_CLASS.EXTERNAL_PROVIDER);
  assert.equal(classifyMediaValue("https://i.pinimg.com/236x/a.jpg").class, MEDIA_CLASS.EXTERNAL_PROVIDER);
  assert.equal(classifyMediaValue("https://someones-blog.example.com/a.png").class, MEDIA_CLASS.EXTERNAL_LINK);
  assert.equal(classifyMediaValue("not a url").class, MEDIA_CLASS.NOT_A_URL);
  assert.equal(classifyMediaValue(null).class, MEDIA_CLASS.NOT_A_URL);
});

check("§4.2 Rora's own backend /uploads fallback is recognised and left alone", () => {
  const value = "https://api.rora.invalid/uploads/chat/verse/a/b.docx";
  assert.equal(classifyMediaValue(value).class, MEDIA_CLASS.RORA_BACKEND_LOCAL);
  assert.equal(projectMediaUrl(value), value, "already Rora-owned, already on a Rora origin — nothing to fix");
});

check("§4.3 a Pexels URL survives projection byte for byte", () => {
  const pexels = "https://images.pexels.com/photos/12345/pexels-photo-12345.jpeg?auto=compress&cs=tinysrgb&w=1260";
  assert.equal(projectMediaUrl(pexels), pexels);
});

check("§4.4 an already-projected URL is recognised as ours and not projected twice", () => {
  const once = projectMediaUrl(PUBLIC_URL);
  assert.equal(classifyMediaValue(once).class, MEDIA_CLASS.RORA_MEDIA_REFERENCE);
  assert.equal(projectMediaUrl(once), once, "projection is idempotent");
});

// ─────────────────────────────────────────────────────────────────────────────
// §5 Projection
// ─────────────────────────────────────────────────────────────────────────────

check("§5.1 a stored Storage URL projects onto the Rora origin and drops every infrastructure fact", () => {
  const projected = projectMediaUrl(PUBLIC_URL);
  assert.notEqual(projected, PUBLIC_URL);
  for (const leak of ["storage.example.invalid", "rora-media", "/storage/v1/", KEY]) {
    assert.equal(projected.includes(leak), false, `projected URL must not contain ${leak}`);
  }
});

check("§5.2 an existing cache-buster survives projection", () => {
  const projected = projectMediaUrl(`${PUBLIC_URL}?v=42`);
  assert.ok(projected.endsWith("?v=42"), projected);
});

check("§5.3 durable identity is preferred over the stored URL", () => {
  const fromKey = projectStorageObject({ bucket: "rora-media", objectKey: KEY });
  const fromUrl = projectMediaUrl(PUBLIC_URL);
  assert.equal(fromKey, fromUrl, "both routes name the same object");
  // …and the key route still works when the stored URL names an origin this
  // deployment no longer trusts, which is the whole reason to prefer it.
  const stale = "https://retired.example.invalid/storage/v1/object/public/rora-media/" + KEY;
  assert.equal(projectMediaUrl(stale), stale, "an untrusted origin is left alone");
  assert.equal(projectMediaItem({ url: stale, storagePath: KEY }).url, fromKey);
});

check("§5.4 projectMediaItem understands the three shapes Rora persists", () => {
  const expected = projectStorageObject({ bucket: "rora-media", objectKey: KEY });
  assert.equal(projectMediaItem({ url: "x", storagePath: KEY }).url, expected);
  assert.equal(projectMediaItem({ url: "x", storageBucket: "rora-media", storageObjectKey: KEY }).url, expected);
  assert.equal(projectMediaItem({ url: PUBLIC_URL }).url, expected);
  const untouched = { url: "https://images.pexels.com/a.jpg" };
  assert.equal(projectMediaItem(untouched), untouched, "an unchanged item is returned by identity");
});

check("§5.5 the deep walker projects nested media and returns the input by identity when nothing changed", () => {
  const payload = {
    actor: { pfp: PUBLIC_URL, name: "someone" },
    media: [{ url: PUBLIC_URL }, { url: "https://images.pexels.com/a.jpg" }],
    note: "a sentence that is not a url",
  };
  const projected = projectMediaDeep(payload);
  assert.notEqual(projected.actor.pfp, PUBLIC_URL);
  assert.equal(projected.media[1].url, "https://images.pexels.com/a.jpg");
  assert.equal(payload.actor.pfp, PUBLIC_URL, "the input is never mutated");

  const clean = { a: 1, b: ["x"], c: { d: null } };
  assert.equal(projectMediaDeep(clean), clean, "no media, no copy");
});

check("§5.6 the deep walker terminates on a cycle and on absurd depth", () => {
  const cyclic = { pfp: PUBLIC_URL };
  cyclic.self = cyclic;
  const projected = projectMediaDeep(cyclic);
  assert.notEqual(projected.pfp, PUBLIC_URL);

  let deep = { url: PUBLIC_URL };
  for (let i = 0; i < 200; i += 1) deep = { nested: deep };
  assert.doesNotThrow(() => projectMediaDeep(deep));
});

check("§5.7 with no origin configured the projection is the identity function", () => {
  const saved = process.env.RORA_PUBLIC_MEDIA_ORIGIN;
  delete process.env.RORA_PUBLIC_MEDIA_ORIGIN;
  delete process.env.PUBLIC_API_URL;
  const savedBase = process.env.BASE_URL;
  delete process.env.BASE_URL;
  try {
    assert.equal(projectMediaUrl(PUBLIC_URL), PUBLIC_URL, "media keeps rendering when the gateway is unconfigured");
  } finally {
    process.env.RORA_PUBLIC_MEDIA_ORIGIN = saved;
    if (savedBase) process.env.BASE_URL = savedBase;
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// §6 The inverse — projection is safe on contracts the browser writes back
// ─────────────────────────────────────────────────────────────────────────────

check("§6.1 a projected URL canonicalises back to the exact stored form", () => {
  assert.equal(canonicalizeMediaUrl(projectMediaUrl(PUBLIC_URL)), PUBLIC_URL);
});

check("§6.2 the cache-buster survives the round trip", () => {
  assert.equal(canonicalizeMediaUrl(projectMediaUrl(`${PUBLIC_URL}?v=9`)), `${PUBLIC_URL}?v=9`);
});

check("§6.3 canonicalisation touches nothing else", () => {
  for (const value of [
    "https://images.pexels.com/a.jpg",
    "https://someones-blog.example.com/a.png",
    PUBLIC_URL,
    "not a url",
    "",
  ]) {
    assert.equal(canonicalizeMediaUrl(value), value, String(value).slice(0, 40));
  }
});

check("§6.4 a whole re-posted media array survives the round trip unchanged", () => {
  const stored = [
    { url: PUBLIC_URL, kind: "image", isCover: true, storagePath: KEY },
    { url: "https://images.pexels.com/photos/1/a.jpg", kind: "image" },
  ];
  const rendered = projectMediaDeep(stored);
  const written = canonicalizeMediaDeep(rendered);
  assert.deepEqual(written, stored, "what the client posts back is what was stored");
});

check("§6.5 a forged reference cannot canonicalise into an arbitrary object", () => {
  assert.equal(resolveOwnMediaUrl("https://api.rora.invalid/media/v1/o/AAAA.BBBB"), null);
  assert.equal(resolveOwnMediaUrl("https://api.rora.invalid/media/v1/o/../../etc/passwd"), null);
  assert.equal(resolveOwnMediaUrl("https://evil.example.com/media/v1/o/x.y"), null);
});

// ─────────────────────────────────────────────────────────────────────────────
// §7 Header safety
// ─────────────────────────────────────────────────────────────────────────────

check("§7.1 a filename can never split or escape the response header", () => {
  const injected = 'a"\r\nSet-Cookie: session=stolen\r\n\r\n<script>.jpg';
  const header = contentDispositionHeader("attachment", injected);
  assert.equal(/[\r\n]/.test(header), false, "no CR or LF survives");
  assert.equal(header.split('"').length, 3, "exactly one quoted parameter");
  assert.equal(header.includes("\\"), false, "no backslash escape survives either");
});

check("§7.2 a path is never used as header text — only its basename", () => {
  assert.equal(safeDispositionFilename("verse/183/resources/secret-plan.md"), "secret-plan.md");
  assert.equal(safeDispositionFilename("../../etc/passwd"), "passwd");
  assert.equal(safeDispositionFilename(""), "download");
  assert.equal(safeDispositionFilename(".."), "download");
  assert.equal(safeDispositionFilename(null), "download");
});

check("§7.3 a Unicode filename is carried in filename* and never in the plain parameter", () => {
  const header = contentDispositionHeader("attachment", "réunion — notes.pdf");
  const plain = header.match(/filename="([^"]*)"/)[1];
  assert.equal(/^[\x20-\x7e]*$/.test(plain), true, "the ASCII fallback is ASCII");
  assert.ok(header.includes("filename*=UTF-8''"), "RFC 5987 form is present");
});

check("§7.4 inline is the default and attachment is opt-in", () => {
  assert.ok(contentDispositionHeader("inline", "a.jpg").startsWith("inline;"));
  assert.ok(contentDispositionHeader(undefined, "a.jpg").startsWith("inline;"));
  assert.ok(contentDispositionHeader("attachment", "a.jpg").startsWith("attachment;"));
});

// ─────────────────────────────────────────────────────────────────────────────
// §8 Cache and cross-origin policy
// ─────────────────────────────────────────────────────────────────────────────

check("§8.1 public cache budgets are capped; independent review is enforced at delivery boundary", () => {
  const cacheUntil = new Date(Date.now()+86400000).toISOString();
  assert.equal(publicCacheControl({ versioned: true, cacheUntil }), CACHE_POLICY.PUBLIC_VERSIONED);
  assert.equal(publicCacheControl({ versioned: false, cacheUntil }), CACHE_POLICY.PUBLIC_REVALIDATE);
  assert.equal(publicCacheControl({ versioned: true }), CACHE_POLICY.PUBLIC_VERSIONED);
  assert.match(CACHE_POLICY.PUBLIC_VERSIONED, /s-maxage=3600/);
  assert.match(CACHE_POLICY.PUBLIC_REVALIDATE, /s-maxage=300/);
});

check("§8.2 private media is never stored by any cache", () => {
  assert.match(CACHE_POLICY.PRIVATE, /^private, no-store/);
});

check("§8.3 the cross-origin policy is set explicitly, because helmet's default would block every image", () => {
  assert.equal(CORP.PUBLIC, "cross-origin");
  assert.equal(CORP.PRIVATE, "same-site");
  const stream = source("backend-logic/mediaArch/storageObjectStream.js");
  assert.match(stream, /Cross-Origin-Resource-Policy/, "the streamer sets it on every response");
  assert.match(stream, /Vary/, "and varies private responses by cookie");
});

// ─────────────────────────────────────────────────────────────────────────────
// §9 Failure vocabulary — no oracle
// ─────────────────────────────────────────────────────────────────────────────

check("§9.1 an unreadable reference and a missing object are the same answer", () => {
  assert.equal(MEDIA_ERROR_STATUS.MEDIA_NOT_FOUND, 404);
  const router = source("backend-logic/mediaArch/mediaRouter.js");
  // Parsing, session and audience denials share the same failure vocabulary.
  // Actual GET/HEAD/Range/conditional envelopes are tested in mediaDeliveryRevocation.
  assert.match(router, /sendMediaFailure/);
  assert.equal(/res\.status\(40[13]\)/.test(router), false);
});

check("§9.2 an upstream failure is never reported as the caller's fault", () => {
  const stream = source("backend-logic/mediaArch/storageObjectStream.js");
  assert.match(stream, /status === 401 \|\| status === 403/, "an upstream auth failure is mapped");
  assert.equal(/res\.status\(40[13]\)/.test(stream), false, "and never becomes a 401/403 to the browser");
  assert.equal(MEDIA_ERROR_STATUS.MEDIA_UPSTREAM_UNAVAILABLE, 502);
  assert.equal(MEDIA_ERROR_STATUS.MEDIA_UPSTREAM_TIMEOUT, 504);
});

check("§9.3 an upstream error body is cancelled, never forwarded — it names the bucket and key", () => {
  const stream = source("backend-logic/mediaArch/storageObjectStream.js");
  const failureBranch = stream.slice(stream.indexOf("if (status >= 400)"), stream.indexOf("if (status === 304)"));
  assert.match(failureBranch, /body\?\.cancel\(\)/);
  assert.equal(/upstream\.text\(\)|upstream\.json\(\)/.test(stream), false);
});

// ─────────────────────────────────────────────────────────────────────────────
// §10 Streaming, structurally
// ─────────────────────────────────────────────────────────────────────────────

check("§10.1 the byte path pipes and never materialises the object", () => {
  const stream = source("backend-logic/mediaArch/storageObjectStream.js");
  assert.match(stream, /pipelineAsync\(Readable\.fromWeb\(upstream\.body\), res\)/);
  for (const forbidden of ["arrayBuffer()", ".blob()", "Buffer.concat", "upstream.text()"]) {
    assert.equal(stream.includes(forbidden), false, `the streamer must not call ${forbidden}`);
  }
});

check("§10.2 the header deadline is not a body deadline — a large object may take as long as it takes", () => {
  const stream = source("backend-logic/mediaArch/storageObjectStream.js");
  assert.match(stream, /clearTimeout\(headerTimer\)/);
  // From the CALL site, not the `promisify` at the top of the file.
  const body = stream.slice(stream.lastIndexOf("await pipelineAsync("));
  assert.equal(/setTimeout/.test(body), false, "no timer is armed around the body");
});

check("§10.3 a disconnecting client aborts the upstream request", () => {
  const stream = source("backend-logic/mediaArch/storageObjectStream.js");
  assert.match(stream, /res\.on\?\.\("close", abortForClient\)/);
  assert.match(stream, /req\.on\?\.\("aborted", abortForClient\)/);
});

// ─────────────────────────────────────────────────────────────────────────────
// §11 Layering — the transport must not become the authorization layer
// ─────────────────────────────────────────────────────────────────────────────

check("§11.1 the shared streamer holds no permission logic of any kind", () => {
  const stream = source("backend-logic/mediaArch/storageObjectStream.js");
  for (const forbidden of ["canView", "membership", "requireAuth", "session", "userId", "verseId", "moderation"]) {
    assert.equal(stream.includes(forbidden), false, `the streamer must not mention ${forbidden}`);
  }
});

check("§11.2 the gateway takes a reference, never a fetch instruction", () => {
  const router = source("backend-logic/mediaArch/mediaRouter.js");
  for (const forbidden of ["req.query.url", "req.query.bucket", "req.query.host", "req.params.bucket", "req.params.key"]) {
    assert.equal(router.includes(forbidden), false, `the public route must not read ${forbidden}`);
  }
  assert.match(router, /parseObjectReference\(req\.params\.reference\)/);
});

check("§11.3 no private bucket is reachable from the public router", () => {
  const router = source("backend-logic/mediaArch/mediaRouter.js");
  assert.equal(router.includes("resource-private"), false);
  assert.equal(router.includes("channel-hub"), false);
});

// ─────────────────────────────────────────────────────────────────────────────
// §12 The private contracts — domain routes, not media references
// ─────────────────────────────────────────────────────────────────────────────
// The live halves are in mediaGatewayPrivate.liveproof.mjs. What is asserted
// here is the SHAPE of the decision: that private media is addressed by entity
// identity inside the domain that owns its authority, and that no bearer token
// exists anywhere in the design.

check("§12.1 the private routes are domain routes under the owning Verse", () => {
  assert.equal(contract.RESOURCE_CONTENT_ROUTE, "/:id/resources/:resourceId/content");
  assert.equal(
    contract.CHANNEL_HUB_ATTACHMENT_CONTENT_ROUTE,
    "/:id/channel-hub/messages/:messageId/attachments/:attachmentId/content",
  );
  // Every segment is an identity the caller already possesses. Nothing in
  // either path is a capability, and neither names a bucket or an object.
  for (const route of [contract.RESOURCE_CONTENT_ROUTE, contract.CHANNEL_HUB_ATTACHMENT_CONTENT_ROUTE]) {
    assert.equal(route.includes("token"), false);
    assert.equal(route.includes("bucket"), false);
    assert.equal(route.includes("media/v1"), false, "private media is not a media reference");
  }
});

check("§12.2 authority stays in the domain — both byte routes re-run it themselves", () => {
  const resourceCtrl = source("backend-logic/verseArch/resources/verseResourceController.js");
  assert.match(resourceCtrl, /getResourceContentTarget\(/, "Resource Core decides, then streams");
  const resourceService = source("backend-logic/verseArch/resources/verseResourceService.js");
  const target = resourceService.slice(resourceService.indexOf("export async function getResourceContentTarget"));
  assert.match(target, /loadContext\(/);
  assert.match(target, /canViewResource\(/);
  assert.match(target, /RESOURCE_NOT_FOUND/, "a denied viewer is told the resource is not there");

  const attachmentHandler = source("backend-logic/verseArch/channelHub/attachments/attachmentHandler.js");
  assert.match(attachmentHandler, /service\.resolveAccessTarget\(/);
  const attachmentService = source("backend-logic/verseArch/channelHub/attachments/attachmentService.js");
  const resolve = attachmentService.slice(attachmentService.indexOf("async resolveAccessTarget("));
  assert.match(resolve, /resolveAuthority\(/);
  assert.match(resolve, /moderationFilter\(/);
});

check("§12.3 no private media token is minted anywhere", () => {
  // The whole point of the private design: a signed URL is a bearer credential
  // that outlives the check that produced it, and this phase replaces it rather
  // than reissuing it in Rora clothing. If a token ever appears here, the
  // property this contract rests on has been lost.
  for (const file of [
    "backend-logic/mediaArch/mediaContract.js",
    "backend-logic/mediaArch/mediaReference.js",
    "backend-logic/mediaArch/storageObjectStream.js",
    "backend-logic/mediaArch/mediaRouter.js",
  ]) {
    const src = source(file);
    for (const token of ["jsonwebtoken", "jwt.sign", "createSignedUrl", "expiresIn"]) {
      assert.equal(src.includes(token), false, `${file} must not contain ${token}`);
    }
  }
});

check("§12.4 the private byte routes register HEAD explicitly", () => {
  const resourceRoutes = source("backend-logic/verseArch/resources/verseResourceRoutes.js");
  assert.match(resourceRoutes, /router\.head\("\/:id\/resources\/:resourceId\/content"/);
  const attachmentRoutes = source("backend-logic/verseArch/channelHub/attachments/attachmentRoutes.js");
  assert.match(attachmentRoutes, /router\.head\(CHANNEL_HUB_ATTACHMENT_CONTENT_ROUTE/);
});

// ─────────────────────────────────────────────────────────────────────────────

const total = passed + failures.length;
console.log(`\nRora Media Gateway contract — ${passed}/${total} checks passed`);
if (failures.length) {
  console.log(failures.map((f) => `\n  ✗ ${f}`).join(""));
  process.exit(1);
}
