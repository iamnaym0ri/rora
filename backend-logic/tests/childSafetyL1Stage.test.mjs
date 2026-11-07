// CHILD-SAFETY-L1 (PLATFORM-SWEEP Part 3): the known-content admission stage,
// the Arachnid Shield adapter and the PhotoDNA slot, on MOCKS ONLY. Every Shield
// answer here is a mocked HTTP response shaped from the official OpenAPI 1.1.0
// document; no request leaves this process. The only image bytes are generated
// solid-colour PNGs.
import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";
import sharp from "sharp";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const { MATCH_STATUS, assertMatcher, assertReporter, aggregateMatchResults } = await import("../mediaArch/knownContent/contract.js");
const { createArachnidShieldMatcher, shieldBaseUrl, interpretScannedMedia } = await import("../mediaArch/knownContent/matchers/arachnidShield.js");
const { createPhotoDnaMatcher } = await import("../mediaArch/knownContent/matchers/photoDna.js");
const { createMatcherRegistry } = await import("../mediaArch/knownContent/matchers/index.js");
const { createManualCyberTiplineReporter } = await import("../mediaArch/knownContent/reporters/manualCyberTipline.js");
const { createKnownContentStage, knownContentBlocked, knownContentHeld, __setKnownContentStageForTests } = await import("../mediaArch/knownContent/admissionStage.js");
const { createKnownContentHealth } = await import("../mediaArch/knownContent/health.js");
const { mediaErrorResponse } = await import("../shared/mediaErrors.js");

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = path.resolve(HERE, "..");
const USERNAME = "fixture-shield-user";
const PASSWORD = "fixture-shield-PASSWORD-must-never-appear";
const BASIC = Buffer.from(`${USERNAME}:${PASSWORD}`).toString("base64");
const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#22aa66" } }).png().toBuffer();
const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const PUBLIC_PEM = publicKey.export({ type: "spki", format: "pem" });
const ENV = { ARACHNID_SHIELD_USERNAME: USERNAME, ARACHNID_SHIELD_PASSWORD: PASSWORD, RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: PUBLIC_PEM, RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
const captured = [];
const log = { warn: (...a) => captured.push(a), error: (...a) => captured.push(a), info: (...a) => captured.push(a) };

const scanned = (classification, extra = {}) => ({
  sha1_base32: "TTY4MGOMVNR5KI2ZZ62EMYDZALUTBOHN", sha256_hex: "8C3B43FB9BA63B7120CEDF87BC9F348BBAAF5D39A97266D0C7587B5EFD6ABA2D",
  size_bytes: png.length, classification, match_type: classification === "no-known-match" ? null : "exact", near_match_details: [], ...extra,
});
function response(status, body, headers = {}) {
  return { status, ok: status >= 200 && status < 300, headers: { get: (n) => headers[String(n).toLowerCase()] ?? null },
    json: async () => (typeof body === "string" ? JSON.parse(body) : body) };
}
function fetchSequence(...answers) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const next = answers.length > 1 ? answers.shift() : answers[0];
    if (next instanceof Error) throw next;
    return typeof next === "function" ? next() : next;
  };
  return { fetchImpl, calls };
}
const shield = (fetchImpl, env = ENV, sleeps = []) => createArachnidShieldMatcher({ env, fetchImpl, sleepImpl: async (ms) => { sleeps.push(ms); } });
const bucketDb = (isPublic = false, probeError = null) => ({ storage: { getBucket: async () => ({ data: { public: isPublic }, error: null }) },
  rpc: async (name) => (probeError ? { data: null, error: probeError } : { data: name === "known_content_evidence_store_ready_v1" ? true : null, error: null }) });

test("contract: both matchers and the reporter conform; aggregation is fail-closed", () => {
  assertMatcher(shield(async () => response(200, scanned("no-known-match"))));
  assertMatcher(createPhotoDnaMatcher({ env: {} }));
  assertReporter(createManualCyberTiplineReporter());
  assert.equal(aggregateMatchResults([]).status, MATCH_STATUS.ERROR, "zero matchers holds");
  assert.equal(aggregateMatchResults([{ status: "no_match" }, { status: "error" }]).status, MATCH_STATUS.ERROR);
  assert.equal(aggregateMatchResults([{ status: "error" }, { status: "match", matchRef: {} }]).status, MATCH_STATUS.MATCH, "a match wins over an error");
  assert.equal(aggregateMatchResults([{ status: "no_match" }, { status: "no_match" }]).status, MATCH_STATUS.NO_MATCH);
  assert.equal(aggregateMatchResults([{ status: "weird" }]).status, MATCH_STATUS.ERROR, "a malformed answer holds");
});

test("PhotoDNA (round 2.2.6 S-02): OFF without its variables (not a matcher); partly set is a holding matcher", async () => {
  const off = createPhotoDnaMatcher({ env: {} });
  assert.equal(off.enabled, false); assert.equal(off.state, "off");
  assert.deepEqual(createMatcherRegistry({ env: {} }).describe().find((m) => m.provider === "photodna"), { provider: "photodna", enabled: false, state: "off" });
  assert.deepEqual(createMatcherRegistry({ env: ENV }).enabled.map((m) => m.id), ["arachnid_shield"], "OFF: Arachnid works alone");
  const alarms = [];
  const partial = createPhotoDnaMatcher({ env: { PHOTODNA_SUBSCRIPTION_KEY: "x", PHOTODNA_ENDPOINT: "https://example.invalid" }, alarm: async (a) => { alarms.push(a); }, autoStart: false });
  assert.equal(partial.enabled, true);
  const r = await partial.match(png, { mime: "image/png", mediaClass: "image" });
  assert.equal(r.status, MATCH_STATUS.ERROR); assert.equal(r.reason, "photodna_partial_configuration");
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(alarms.map((a) => a.reason), ["photodna_partial_configuration"]);
});

test("Shield request: POST raw bytes to https://shield.projectarachnid.com/v1/media/, Basic auth, the media MIME", async () => {
  const { fetchImpl, calls } = fetchSequence(response(200, scanned("no-known-match")));
  const r = await shield(fetchImpl).match(png, { mime: "image/png" });
  assert.equal(r.status, MATCH_STATUS.NO_MATCH); assert.equal(r.provider, "arachnid_shield");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://shield.projectarachnid.com/v1/media/");
  assert.equal(calls[0].init.method, "POST"); assert.equal(calls[0].init.body, png);
  assert.equal(calls[0].init.headers.Authorization, `Basic ${BASIC}`); assert.equal(calls[0].init.headers["Content-Type"], "image/png");
  assert.equal(calls[0].init.redirect, "error");
});

// #1235 (live http_401): credentials pasted with surrounding whitespace or a
// trailing newline. The Basic header is built from the trimmed values.
test("Shield credentials are trimmed before the Basic header is built", async () => {
  const { fetchImpl, calls } = fetchSequence(response(200, scanned("no-known-match")));
  const padded = { ...ENV, ARACHNID_SHIELD_USERNAME: ` ${USERNAME}\n`, ARACHNID_SHIELD_PASSWORD: `${PASSWORD} \r\n` };
  assert.equal((await shield(fetchImpl, padded).match(png, { mime: "image/png" })).status, MATCH_STATUS.NO_MATCH);
  assert.equal(calls[0].init.headers.Authorization, `Basic ${BASIC}`);
  assert.equal(shield(fetchImpl, { ...ENV, ARACHNID_SHIELD_PASSWORD: " \n" }).enabled, false, "whitespace only is not configured");
});

test("Shield answers: every documented classification, a future one, and malformed bodies", async () => {
  for (const [body, status, testFlag] of [
    [scanned("no-known-match"), "no_match"], [scanned("csam"), "match", false], [scanned("harmful-abusive-material", { match_type: "near" }), "match", false],
    [scanned("test"), "match", true], [scanned("some-future-class"), "match", false],
    [scanned(null), "error"], [{ ...scanned("csam"), sha256_hex: undefined }, "error"], [[], "error"], ["null", "error"],
  ]) {
    const r = await shield(fetchSequence(response(200, body)).fetchImpl).match(png, { mime: "image/png" });
    assert.equal(r.status, status, JSON.stringify(body));
    if (status === "match") { assert.equal(r.matchRef.test, testFlag); assert.ok(r.matchRef.scannedSha256); }
    else assert.equal(r.matchRef, null);
  }
  assert.equal(interpretScannedMedia(scanned("csam")).matchRef.matchType, "exact");
});

test("Shield fail-closed: 4xx is final, 5xx/timeout/network retry boundedly, 429 honours a short Retry-After and holds on a long one", async () => {
  let s = [];
  let f = fetchSequence(response(401, { detail: "Please supply your API username and password" }));
  let r = await shield(f.fetchImpl, ENV, s).match(png, { mime: "image/png" });
  assert.equal(r.status, "error"); assert.equal(r.reason, "http_401"); assert.equal(f.calls.length, 1);

  f = fetchSequence(response(500, { detail: "x" }));
  r = await shield(f.fetchImpl, ENV, (s = [])).match(png, { mime: "image/png" });
  assert.equal(r.status, "error"); assert.equal(f.calls.length, 3); assert.deepEqual(s, [250, 750]);

  const abort = Object.assign(new Error("aborted"), { name: "AbortError" });
  f = fetchSequence(abort);
  r = await shield(f.fetchImpl, ENV, (s = [])).match(png, { mime: "image/png" });
  assert.equal(r.reason, "timeout"); assert.equal(f.calls.length, 3);

  f = fetchSequence(new TypeError("fetch failed"));
  r = await shield(f.fetchImpl, ENV, []).match(png, { mime: "image/png" });
  assert.equal(r.reason, "network_error");

  f = fetchSequence(response(429, {}, { "retry-after": "1" }), response(200, scanned("no-known-match")));
  r = await shield(f.fetchImpl, ENV, (s = [])).match(png, { mime: "image/png" });
  assert.equal(r.status, "no_match"); assert.deepEqual(s, [1000]); assert.equal(r.attempts, 2);

  f = fetchSequence(response(429, {}, { "retry-after": "30" }));
  r = await shield(f.fetchImpl, ENV, (s = [])).match(png, { mime: "image/png" });
  assert.equal(r.status, "error"); assert.equal(r.reason, "rate_limited"); assert.equal(f.calls.length, 1); assert.deepEqual(s, []);

  f = fetchSequence(response(200, "not json"));
  f.fetchImpl = async () => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => { throw new SyntaxError("x"); } });
  r = await shield(f.fetchImpl, ENV, []).match(png, { mime: "image/png" });
  assert.equal(r.reason, "response_not_json");
});

test("Shield configuration: credentials required, https only, no credentials in the URL", () => {
  assert.equal(shield(async () => {}, {}).enabled, false);
  assert.equal(shield(async () => {}, { ...ENV, ARACHNID_SHIELD_PASSWORD: " " }).enabled, false);
  assert.equal(shield(async () => {}, { ...ENV, ARACHNID_SHIELD_URL: "http://shield.projectarachnid.com/" }).enabled, false);
  assert.equal(shieldBaseUrl("https://user:pw@shield.projectarachnid.com/"), null);
  assert.equal(shieldBaseUrl("https://shield.projectarachnid.ca/api"), "https://shield.projectarachnid.ca/");
  assert.equal(shieldBaseUrl(undefined), "https://shield.projectarachnid.com/");
});

function stageWith({ answers = [response(200, scanned("no-known-match"))], env = ENV, db = bucketDb(), onMatch } = {}) {
  const f = fetchSequence(...answers);
  const matches = [];
  const stage = createKnownContentStage({
    env, db, log,
    registry: createMatcherRegistry({ env, fetchImpl: f.fetchImpl, sleepImpl: async () => {} }),
    handleMatch: onMatch || (async (args) => { matches.push(args); }),
    health: createKnownContentHealth({ env, send: async () => ({ sent: true }) }),
  });
  return { stage, calls: f.calls, matches };
}
const isHeld = (e) => e.code === "media_upload_transient" && e.status === 503 && e.knownContent === "held";
const isBlocked = (e) => e.code === "invalid_media_bytes" && e.status === 400 && e.knownContent === "blocked";

test("stage readiness fails closed: zero matchers, no evidence key, a weak key, a public or missing evidence bucket all HOLD without scanning", async () => {
  for (const [env, db] of [
    [{ RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: PUBLIC_PEM }, bucketDb()],
    [{ ARACHNID_SHIELD_USERNAME: USERNAME, ARACHNID_SHIELD_PASSWORD: PASSWORD }, bucketDb()],
    [{ ...ENV, RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }).publicKey.export({ type: "spki", format: "pem" }) }, bucketDb()],
    [ENV, bucketDb(true)],
    [ENV, { storage: { getBucket: async () => ({ data: null, error: { message: "Bucket not found" } }) } }],
    // iMac review PS-SAFE-API-712: no owner alert route holds too.
    [{ ARACHNID_SHIELD_USERNAME: USERNAME, ARACHNID_SHIELD_PASSWORD: PASSWORD, RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: PUBLIC_PEM }, bucketDb()],
    // An unapplied migration 01 or 04 (the recording functions or the database fallback are missing) holds instead of failing at match time.
    [ENV, bucketDb(false, { code: "PGRST202", message: "Could not find the function known_content_evidence_store_ready_v1" })],
    [ENV, { storage: { getBucket: async () => ({ data: { public: false }, error: null }) }, rpc: async () => ({ data: false, error: null }) }],
  ]) {
    const { stage, calls } = stageWith({ env, db });
    await assert.rejects(stage.admit({ bytes: png, mime: "image/png", mediaClass: "image", uploaderUserId: 7 }), isHeld);
    assert.equal(calls.length, 0, "nothing is sent to a provider while the stage cannot preserve a match");
  }
});

test("stage outcomes: no_match continues, error holds, match runs match handling once then refuses generically", async () => {
  let { stage, calls, matches } = stageWith();
  const cleared = await stage.admit({ bytes: png, mime: "image/png", mediaClass: "image", uploaderUserId: 7 });
  assert.equal(cleared.scanned, true); assert.deepEqual(cleared.providers, ["arachnid_shield"]);
  assert.equal(calls.length, 1); assert.equal(matches.length, 0);

  ({ stage, matches } = stageWith({ answers: [response(503, { detail: "down" })] }));
  await assert.rejects(stage.admit({ bytes: png, mime: "image/png", mediaClass: "image", uploaderUserId: 7 }), isHeld);
  assert.equal(matches.length, 0);

  ({ stage, matches } = stageWith({ answers: [response(200, scanned("csam"))] }));
  await assert.rejects(stage.admit({ bytes: png, mime: "image/png", mediaClass: "image", uploaderUserId: 7, context: { folder: "shell/posts/7" } }), isBlocked);
  assert.equal(matches.length, 1); assert.equal(matches[0].uploaderUserId, 7); assert.equal(matches[0].matches[0].matchRef.classification, "csam");
  assert.ok(matches[0].bytes.equals(png));

  ({ stage } = stageWith({ answers: [response(200, scanned("csam"))], onMatch: async () => { throw new Error("handler down"); } }));
  await assert.rejects(stage.admit({ bytes: png, mime: "image/png", mediaClass: "image", uploaderUserId: 7 }), isBlocked, "a failing handler still blocks");
});

test("stage scope: images and animated images as uploaded; a video as uploaded plus its covers; text is not sent (CS-1: PDF and audio are scanned as parts, tests/childSafetyCs1Parts.test.mjs)", async () => {
  const { mp4Plain } = await import("./helpers/benignMediaFiles.mjs");
  const { stage, calls } = stageWith();
  for (const mediaClass of ["image", "animated_image"]) await stage.admit({ bytes: png, mime: "image/png", mediaClass, uploaderUserId: 7 });
  await stage.admit({ bytes: await mp4Plain(), mime: "video/mp4", mediaClass: "video", uploaderUserId: 7 });
  assert.equal(calls.length, 3); assert.equal(calls[2].init.headers["Content-Type"], "video/mp4");
  assert.deepEqual(await stage.admit({ bytes: Buffer.from("[sweep-test] notes"), mime: "text/plain", mediaClass: "text", uploaderUserId: 7 }), { scanned: false, reason: "no_image_content" });
  assert.equal(calls.length, 3);
});

test("user-facing answers leak no layer: a block is the ordinary byte refusal, a hold the ordinary retryable 503", () => {
  const blocked = mediaErrorResponse(knownContentBlocked());
  assert.deepEqual(blocked.body, { code: "invalid_media_bytes", message: "This file could not be safely processed. Use a supported image or attachment." });
  const held = mediaErrorResponse(knownContentHeld());
  assert.equal(held.status, 503); assert.equal(held.body.code, "media_upload_transient"); assert.equal(held.body.reason, undefined);
  assert.equal(held.headers["Retry-After"], "3");
});

test("L1 runs before storage: on a match or a hold the staging path makes NO storage or registry call (so nothing reaches Vision, thumbnails or the gateway)", async () => {
  const { stageMediaUpload } = await import("../shared/stagedMediaUpload.js");
  for (const answers of [[response(200, scanned("csam"))], [response(500, { detail: "x" })]]) {
    const { stage } = stageWith({ answers });
    __setKnownContentStageForTests(stage);
    const touched = [];
    const client = { storage: { getBucket: async () => { touched.push("getBucket"); return { data: { public: false } }; },
      from: () => ({ upload: async () => { touched.push("upload"); return { error: null }; } }) },
    rpc: async (name) => { touched.push(name); return { data: null, error: null }; } };
    await assert.rejects(stageMediaUpload({ file: { buffer: png, originalname: "c.png", mimetype: "image/png" }, bucket: "rora-media", folder: "shell/posts/7", ownerId: 7 }, client));
    assert.deepEqual(touched, []);
  }
  const { stage } = stageWith();
  __setKnownContentStageForTests(stage);
  const touched = [];
  const client = { storage: { getBucket: async () => { touched.push("getBucket"); return { data: { public: false } }; },
    from: () => ({ upload: async () => { touched.push("upload"); return { error: null }; } }) },
  rpc: async (name, args) => { touched.push(name); return name === "reserve_media_upload_v1" ? { data: { id: "s", object_id: "o", object_key: args.p_key, status: "reserved" } } : { error: null }; } };
  await stageMediaUpload({ file: { buffer: png, originalname: "c.png", mimetype: "image/png" }, bucket: "rora-media", folder: "shell/posts/7", ownerId: 7 }, client);
  assert.deepEqual(touched, ["getBucket", "reserve_media_upload_v1", "upload", "finish_media_upload_v1"], "cleared bytes continue exactly as before");
  __setKnownContentStageForTests(null);
});

test("health: success rate and latency, no match counts; sustained failure alerts the owner once per throttle window", async () => {
  const sent = [];
  let clock = 1_000_000;
  const health = createKnownContentHealth({ env: { RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" }, send: async (m) => { sent.push(m); return { sent: true }; }, now: () => clock });
  health.setReadiness({ ready: true });
  for (let i = 0; i < 4; i++) health.recordScan({ ok: true, latencyMs: 100 + i });
  for (let i = 0; i < 6; i++) health.recordScan({ ok: false, latencyMs: 15000, reason: "timeout" });
  await new Promise((r) => setImmediate(r));
  assert.equal(sent.length, 1); assert.match(sent[0].subject, /uploads are held/);
  health.recordScan({ ok: false, latencyMs: 1, reason: "timeout" });
  await new Promise((r) => setImmediate(r));
  assert.equal(sent.length, 1, "throttled");
  const snap = health.snapshot(() => []);
  assert.equal(snap.window.scans, 11); assert.equal(snap.window.successRate, 0.364); assert.ok(snap.window.p95Ms >= 15000);
  assert.equal(JSON.stringify(snap).includes("match\""), false);
  assert.equal("matches" in snap.window, false);
});

test("/health wiring: the server includes the knownContent block next to workers", () => {
  const server = readFileSync(path.join(BACKEND, "server.js"), "utf8");
  assert.match(server, /knownContent: getKnownContentHealth\(\),/);
});

function backendSources(dir = BACKEND, out = []) {
  for (const name of readdirSync(dir)) {
    if (["node_modules", "tests", "priv-portal-dist", "test-results", "uploads", ".git"].includes(name)) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) backendSources(full, out);
    else if (/\.(m?js|cjs)$/.test(name)) out.push(full);
  }
  return out;
}

test("entry points: every storage write of request bytes is behind the stage; the test seam is unused outside tests", () => {
  const writers = [];
  for (const file of backendSources()) {
    const rel = path.relative(BACKEND, file).split(path.sep).join("/");
    const source = readFileSync(file, "utf8");
    if (/\.storage\s*\.from\([^)]*\)\s*\.upload\(|client\.storage\.from\(bucket\)\.upload\(/.test(source)) writers.push(rel);
    if (source.includes("__setKnownContentStageForTests(") && rel !== "mediaArch/knownContent/admissionStage.js") assert.fail(`test seam used by ${rel}`);
  }
  assert.deepEqual(writers.sort(), [
    "mediaArch/knownContent/parts/scanPartStore.js",         // writes only the stage's own cleared parts (checked below)
    "scripts/migrate_uploads_to_supabase.js",                // operator script, historical local uploads (backfill scope)
    "scripts/primeSeedEmb.js",                               // operator script, seed embeddings (backfill scope)
    "shared/operatorMediaUpload.js",                          // checked: admitKnownContent before upload
    "shared/stagedMediaUpload.js",                            // checked: admitKnownContent before reserve/upload
    "verseArch/channelHub/attachments/privateAttachmentStorage.js", // called only by attachmentService after the check
  ].sort());
  // CS-1 chunk 2b: the part store's only callers hand it the parts the stage returned as cleared (scanParts of the
  // admitKnownContent answer), after the stage ran; nothing else imports it.
  const partCallers = backendSources().map((f) => path.relative(BACKEND, f).split(path.sep).join("/"))
    .filter((rel) => rel !== "mediaArch/knownContent/parts/scanPartStore.js" && /(from\s+["'][^"']*scanPartStore\.js["']|import\(["'][^"']*scanPartStore\.js["']\))/.test(readFileSync(path.join(BACKEND, rel), "utf8")));
  assert.deepEqual(partCallers.sort(), ["shared/stagedMediaUpload.js", "verseArch/channelHub/attachments/attachmentService.js"]);
  const staged = readFileSync(path.join(BACKEND, "shared/stagedMediaUpload.js"), "utf8");
  assert.match(staged, /const known = await admitKnownContent\(/);
  assert.match(staged, /parts: known\.scanParts \}\);/);
  assert.ok(staged.indexOf("const known = await admitKnownContent(") < staged.indexOf("await storeScanParts("));
  const hub = readFileSync(path.join(BACKEND, "verseArch/channelHub/attachments/attachmentService.js"), "utf8");
  assert.match(hub, /known = await admitKnownContent\(/);
  assert.match(hub, /parts: known\.scanParts \}\);/);
  assert.ok(hub.indexOf("known = await admitKnownContent(") < hub.indexOf("await scanParts("));
  // matchHandling writes only to the private evidence bucket, through putExactlyOnce.
  const handling = readFileSync(path.join(BACKEND, "mediaArch/knownContent/matchHandling.js"), "utf8");
  assert.deepEqual([...handling.matchAll(/storage\.from\(([^)]*)\)/g)].map((m) => m[1]), ["EVIDENCE_BUCKET", "EVIDENCE_BUCKET", "EVIDENCE_BUCKET"]);
  // Round 2.2.6 PS-SAFE-API-756: the third is the notice intake's attempt check, a READ of one pending record.
  assert.match(handling, /await settle\(db\.storage\.from\(EVIDENCE_BUCKET\)\.download\(recordKey\(evidenceId\)\)\)/);
  const order = (rel, before, after) => {
    const s = readFileSync(path.join(BACKEND, rel), "utf8");
    const a = s.indexOf(before), b = s.indexOf(after);
    assert.ok(a > 0 && b > a, `${rel}: ${before} must precede ${after}`);
  };
  order("shared/stagedMediaUpload.js", "await admitKnownContent(", "client.storage.getBucket(bucket)");
  order("shared/stagedMediaUpload.js", "await admitKnownContent(", "reserve_media_upload_v1");
  order("shared/stagedMediaUpload.js", "inspect(file);", "await admitKnownContent(");
  order("shared/stagedMediaUpload.js", "await admitKnownContent(", "await prepare(file);");
  order("shared/operatorMediaUpload.js", "await admitKnownContent(", "await prepareUploadBytes(file);");
  order("verseArch/channelHub/attachments/attachmentService.js", "await admitKnownContent(", "await prepareMessageAttachmentBytes(");
  order("shared/operatorMediaUpload.js", "await admitKnownContent(", ".upload(objectKey");
  // W-10 uses the same post-L1 allocation seam for ordinary and verified-provider
  // stages. Pin both branches; neither may allocate before the original-byte check.
  order("verseArch/channelHub/attachments/attachmentService.js", "await admitKnownContent(", "await (proof ? model.allocateProviderStage : model.allocateStage)(");
  order("verseArch/channelHub/attachments/attachmentService.js", "await admitKnownContent(", "await storage.upload(");
  const storageCallers = backendSources().filter((f) => /makePrivateAttachmentStorage\(/.test(readFileSync(f, "utf8"))).map((f) => path.relative(BACKEND, f).split(path.sep).join("/"));
  for (const caller of storageCallers) {
    const s = readFileSync(path.join(BACKEND, caller), "utf8");
    assert.ok(!/\.upload\(\{/.test(s) || caller.endsWith("attachmentService.js") || caller.endsWith("privateAttachmentStorage.js"), `${caller} uploads private attachments outside the checked path`);
  }
});

test("credentials never appear in results, errors or logs", async () => {
  const { stage } = stageWith({ answers: [response(401, { detail: "Please supply your API username and password in the Authorization header" })] });
  await assert.rejects(stage.admit({ bytes: png, mime: "image/png", mediaClass: "image", uploaderUserId: 7 }), (e) => {
    assert.equal(JSON.stringify({ ...e, message: e.message, stack: e.stack }).includes(PASSWORD), false); return true;
  });
  const r = await shield(fetchSequence(new TypeError(`connect failed ${BASIC}`)).fetchImpl, ENV, []).match(png, { mime: "image/png" });
  const serialized = JSON.stringify([r, captured, stage.healthSnapshot()]);
  for (const secret of [PASSWORD, BASIC, USERNAME]) assert.equal(serialized.includes(secret), false, "secret leaked");
});
