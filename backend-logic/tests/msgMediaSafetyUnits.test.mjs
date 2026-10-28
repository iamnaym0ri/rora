// CHILD-SAFETY-L1: this file tests other upload behaviour, so the known-content
// stage clears every upload here (tests/childSafetyL1*.test.mjs prove the stage).
import { __setKnownContentStageForTests, __passThroughKnownContentStageForTests } from "../mediaArch/knownContent/admissionStage.js";
__setKnownContentStageForTests(__passThroughKnownContentStageForTests());
// Media safety (MSG workstream) — unit proofs with injected fakes. No network,
// no database, no .env. Run: REDIS_URL= node --test tests/msgMediaSafetyUnits.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import express from "express";
import request from "supertest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:1";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "synthetic-no-network";

const classes = await import("../shared/mediaClasses.js");
const errors = await import("../shared/mediaErrors.js");
const admission = await import("../shared/mediaAdmission.js");
const { stageMediaUpload } = await import("../shared/stagedMediaUpload.js");
const { prepareUploadBytes } = await import("../shared/uploadBytes.js");
const { createMediaWorkerDispatcher, dispatchConfig } = await import("../shared/mediaWorkerDispatch.js");
const gifImport = await import("../shared/externalMediaImport.js");
const capabilities = await import("../shared/schemaCapabilities.js");
const multer = await import("../middlewares/multer.js");
const { resolveProfileUrlInput, admitProfileSlotFile } = await import("../roraArch/services/profileMediaAdmission.js");
const fixture = (await import("./fixtures/msgMediaSafety-storage-quicktime-proof.json", { with: { type: "json" } })).default;

const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: "red" } }).png().toBuffer();
const animatedGif = await sharp(Buffer.from([255, 0, 0, 0, 255, 0]), { raw: { width: 1, height: 2, channels: 3, pageHeight: 1 } }).gif({ delay: [100, 100], loop: 0 }).toBuffer();
const stillGif = await sharp({ create: { width: 2, height: 2, channels: 3, background: "blue" } }).gif().toBuffer();
function quickTime() {
  const box = (type, body) => { const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length); h.write(type, 4, "ascii"); return Buffer.concat([h, body]); };
  return Buffer.concat([box("ftyp", Buffer.concat([Buffer.from("qt  "), Buffer.from([0, 0, 2, 0]), Buffer.from("qt  ")])), box("moov", box("mvhd", Buffer.alloc(100))), box("mdat", Buffer.alloc(64, 1))]);
}

// ─── M02.1: one table ────────────────────────────────────────────────────────

test("M02.1 every chat-parser type is known to the table and to the byte validator, with one class", async () => {
  const samples = {
    "image/png": png, "image/jpg": await sharp(png).jpeg().toBuffer(), "image/jpeg": await sharp(png).jpeg().toBuffer(),
    "image/webp": await sharp(png).webp().toBuffer(), "image/gif": stillGif,
    "video/mp4": quickTime(), "video/quicktime": quickTime(),
    "video/webm": Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from("....webm....")]),
    "application/pdf": Buffer.from("%PDF-1.4\n1 0 obj\n%%EOF"), "text/plain": Buffer.from("hello"),
    "audio/ogg": Buffer.concat([Buffer.from("OggS"), Buffer.alloc(40)]),
    "audio/mpeg": Buffer.concat([Buffer.from("ID3"), Buffer.alloc(40)]), "audio/mp3": Buffer.concat([Buffer.from("ID3"), Buffer.alloc(40)]),
  };
  const wav = Buffer.alloc(44); wav.write("RIFF", 0); wav.writeUInt32LE(36, 4); wav.write("WAVE", 8); samples["audio/wav"] = wav;
  for (const mime of classes.SURFACE_MIME.chat) {
    assert.ok(classes.surfaceAllows("chat", mime), mime);
    assert.ok(classes.mediaClassForMime(mime), `${mime} has a class`);
    const prepared = await prepareUploadBytes({ buffer: samples[mime], mimetype: mime, originalname: "f" });
    assert.equal(classes.mediaClassForMime(prepared.mimetype), classes.mediaClassForMime(mime), mime);
  }
  assert.equal(classes.mediaClassForMime("video/quicktime"), "video");
  assert.deepEqual(classes.requiredCapabilitiesFor("video"), ["suitability.video"]);
  for (const cls of ["audio", "pdf", "text"]) assert.deepEqual(classes.requiredCapabilitiesFor(cls), []);
});

test("M02.1 profile and group-avatar parsers take still images only; video is refused at the parser", async () => {
  for (const mime of ["video/mp4", "video/webm", "video/quicktime", "audio/mpeg", "application/pdf"]) assert.equal(classes.surfaceAllows("profileImage", mime), false, mime);
  for (const mime of classes.IMAGE_MIME) assert.equal(classes.surfaceAllows("profileImage", mime), true, mime);
  const app = express();
  app.post("/p", multer.uploadProfileImages.fields([{ name: "pfp", maxCount: 1 }]), (_req, res) => res.json({ ok: true }));
  app.post("/g", multer.uploadGroupAvatar.single("avatar"), (_req, res) => res.json({ ok: true }));
  app.use((err, _req, res, _next) => { const m = multer.mapUploadError(err); res.status(m?.status || 500).json(m?.body || {}); });
  const video = await request(app).post("/p").attach("pfp", quickTime(), { filename: "a.png", contentType: "video/mp4" });
  assert.deepEqual([video.status, video.body.code], [400, "unsupported_media_type"]);
  const avatarPdf = await request(app).post("/g").attach("avatar", Buffer.from("%PDF"), { filename: "a.png", contentType: "application/pdf" });
  assert.deepEqual([avatarPdf.status, avatarPdf.body.code], [400, "unsupported_media_type"]);
  const ok = await request(app).post("/g").attach("avatar", png, { filename: "a.png", contentType: "image/png" });
  assert.equal(ok.status, 200);
});

test("M02.1 animation is read from the bytes: multi-frame GIF/WebP → animated_image", async () => {
  assert.equal(classes.admissionClassFor({ mime: "image/gif", buffer: animatedGif }), "animated_image");
  assert.equal(classes.admissionClassFor({ mime: "image/gif", buffer: stillGif }), "image");
  const animatedWebp = await sharp(animatedGif, { animated: true }).webp().toBuffer();
  assert.equal(classes.admissionClassFor({ mime: "image/webp", buffer: animatedWebp }), "animated_image");
  assert.equal(classes.admissionClassFor({ mime: "image/webp", buffer: await sharp(png).webp().toBuffer() }), "image");
  assert.equal(classes.admissionClassFor({ mime: "application/x-msdownload", buffer: png }), null);
});

// ─── M02.3: typed errors ─────────────────────────────────────────────────────

test("M02.3 the typed error table: status, definite only after the receipt, Retry-After on transient", () => {
  const table = {
    unsupported_media_type: 400, invalid_media_bytes: 400, file_too_large: 400, too_many_files: 400, external_media_unverified: 400,
    media_upload_key_conflict: 409, operation_cancelled: 409, media_upload_expired: 410,
    media_upload_transient: 503, temporarily_unavailable: 503, outcome_unknown: 503, media_uploads_paused: 503,
  };
  for (const [code, status] of Object.entries(table)) {
    const before = errors.mediaErrorResponse(errors.mediaError(code));
    const after = errors.mediaErrorResponse(errors.mediaError(code), { afterReceiptBeforeInsert: true });
    assert.equal(before.status, status, code);
    assert.equal(before.body.code, code);
    const definite = errors.DEFINITE_REFUSALS.has(code);
    assert.equal(before.body.definite, code === "operation_cancelled" ? true : undefined, `${code} before receipt`);
    assert.equal(after.body.definite, definite || code === "operation_cancelled" ? true : undefined, `${code} after receipt`);
    assert.deepEqual(after.body.operation, definite ? { state: "not_committed" } : undefined, code);
    assert.equal(Boolean(before.headers["Retry-After"]), ["media_upload_transient", "temporarily_unavailable"].includes(code), code);
  }
  assert.equal(errors.mediaErrorResponse(new Error("random")), null);
  assert.equal(errors.mediaErrorResponse({ code: "image_processing_busy", status: 503 }).body.code, "media_upload_transient");
});

test("M02.3 storage refusals are classified from the captured storage-api answers", () => {
  // The exact provider answer captured by tests/msgMediaSafetyStorage.dockerproof.mjs.
  assert.equal(fixture.raw.body.statusCode, "415");
  assert.equal(errors.storageRefusal(fixture.supabaseJsError).kind, "unsupported_media_type");
  assert.deepEqual(fixture.mapped, { code: "unsupported_media_type", status: 400, source: "storage", storageStatus: 400, storageStatusCode: "415" });
  const as = (statusCode, message) => ({ name: "StorageApiError", status: 400, statusCode, message });
  assert.equal(errors.storageRefusal(as("413", "The object exceeded the maximum allowed size")).kind, "file_too_large");
  assert.equal(errors.storageRefusal(as("409", "The resource already exists")).kind, "duplicate");
  assert.equal(errors.storageRefusal(as("404", "Bucket not found")).kind, "transient");
  assert.equal(errors.storageRefusal(as("403", "Invalid Compact JWS")).kind, "transient");
  assert.equal(errors.storageRefusal({ name: "StorageUnknownError", message: "fetch failed" }).kind, "transient");
  assert.equal(errors.storageRefusal({ status: 502, statusCode: "502", message: "Bad gateway" }).kind, "transient");
});

test("M02.3 insert failures: a database answer is definite, a lost answer is outcome_unknown", () => {
  assert.equal(errors.classifyCommitError({ code: "P0001", message: "operation_cancelled" }).typed.code, "operation_cancelled");
  assert.equal(errors.classifyCommitError({ code: "40001", message: "serialization" }).typed.code, "temporarily_unavailable");
  assert.equal(errors.classifyCommitError({ code: "PGRST001", message: "db down" }).typed.code, "temporarily_unavailable");
  assert.deepEqual(errors.classifyCommitError({ code: "23514", message: "check" }), { outcome: "definite", typed: null });
  const lost = errors.classifyCommitError(new TypeError("fetch failed"));
  assert.equal(lost.outcome, "unknown");
  assert.equal(lost.typed.code, "outcome_unknown");
  assert.equal(errors.classifyPrecommitError(new TypeError("fetch failed")).code, "temporarily_unavailable");
  assert.equal(errors.classifyPrecommitError({ code: "42703", message: "column x does not exist" }), null);
});

// ─── M02.2/M02.3: staging with an injected storage ───────────────────────────

function stagingClient({ upload = async () => ({ error: null }), download = async () => ({ data: null, error: { message: "not found" } }), reserve, finish } = {}) {
  const calls = [];
  return {
    calls,
    storage: { getBucket: async () => ({ data: { public: false }, error: null }), from: () => ({ upload: async (...a) => { calls.push("upload"); return upload(...a); }, download }) },
    rpc: async (name, args) => {
      calls.push(name);
      if (name === "reserve_media_upload_v1") return reserve ? reserve(args) : { data: { id: "s1", object_id: "o1", object_key: args.p_key, status: "reserved" }, error: null };
      if (name === "finish_media_upload_v1") return finish ? finish(args) : { error: null };
      throw new Error(name);
    },
  };
}
const stageArgs = (buffer = quickTime(), mimetype = "video/quicktime") => ({ file: { buffer, mimetype, originalname: "clip.mov" }, bucket: "rora-media", folder: "main/messages/2/28", ownerId: 28, requestKey: "op:0" });

test("M02.3 staging maps each storage outcome to its typed error", async () => {
  const refuse = (statusCode, message) => async () => ({ error: Object.assign(new Error(message), { name: "StorageApiError", status: 400, statusCode }) });
  await assert.rejects(stageMediaUpload(stageArgs(), stagingClient({ upload: refuse("415", "mime type video/quicktime is not supported") })),
    (e) => e.code === "unsupported_media_type" && e.status === 400 && e.source === "storage" && e.storageStatusCode === "415");
  await assert.rejects(stageMediaUpload(stageArgs(), stagingClient({ upload: refuse("413", "The object exceeded the maximum allowed size") })),
    (e) => e.code === "file_too_large" && e.status === 400 && e.source === "storage");
  await assert.rejects(stageMediaUpload(stageArgs(), stagingClient({ upload: async () => { throw new TypeError("fetch failed"); } })),
    (e) => e.code === "media_upload_transient" && e.status === 503);
  await assert.rejects(stageMediaUpload(stageArgs(), stagingClient({ upload: refuse("500", "Internal Server Error") })),
    (e) => e.code === "media_upload_transient");
  await assert.rejects(stageMediaUpload(stageArgs(), stagingClient({ reserve: async () => ({ error: { message: "media_upload_key_conflict" } }) })),
    (e) => e.code === "media_upload_key_conflict" && e.status === 409);
  await assert.rejects(stageMediaUpload(stageArgs(), stagingClient({ reserve: async () => ({ error: { message: "media_upload_expired" } }) })),
    (e) => e.code === "media_upload_expired" && e.status === 410);
  await assert.rejects(stageMediaUpload(stageArgs(), stagingClient({ finish: async () => ({ error: { message: "media_upload_expired" } }) })),
    (e) => e.code === "media_upload_expired");
  await assert.rejects(stageMediaUpload(stageArgs(Buffer.from("not a movie")), stagingClient()), (e) => e.code === "invalid_media_bytes" && e.status === 400);
  await assert.rejects(stageMediaUpload(stageArgs(png, "image/svg+xml"), stagingClient()), (e) => e.code === "unsupported_media_type");
});

test("M02.3 a lost upload answer is verified by digest: same bytes succeed, other bytes are a key conflict", async () => {
  const bytes = quickTime();
  const dup = async () => ({ error: Object.assign(new Error("The resource already exists"), { status: 400, statusCode: "409" }) });
  const same = await stageMediaUpload(stageArgs(bytes), stagingClient({ upload: dup, download: async () => ({ data: new Blob([bytes]), error: null }) }));
  assert.equal(same.mediaClass, "video");
  assert.equal(same.mime, "video/quicktime");
  assert.match(same.sha256, /^[0-9a-f]{64}$/);
  await assert.rejects(stageMediaUpload(stageArgs(bytes), stagingClient({ upload: dup, download: async () => ({ data: new Blob([Buffer.from("other")]), error: null }) })),
    (e) => e.code === "media_upload_key_conflict" && e.status === 409);
});

// ─── Admission description ───────────────────────────────────────────────────

test("M04 admission: digests, classes, required capabilities; unsupported classes and hold_all wait for a human", () => {
  const image = { objectId: "a", sha256: "1".repeat(64), mime: "image/png", class: "image", bytes: 10 };
  const video = { objectId: "b", sha256: "2".repeat(64), mime: "video/quicktime", class: "video", bytes: 20 };
  const pdf = { objectId: "c", sha256: "3".repeat(64), mime: "application/pdf", class: "pdf", bytes: 30 };
  const enforce = admission.buildMediaAdmission({ objects: [image, video], mode: "enforce" });
  assert.deepEqual(enforce.requiredCapabilities, ["suitability.image", "suitability.video"]);
  assert.equal(enforce.hold, null);
  assert.equal(enforce.policy, "mediaSafety.v1");
  assert.match(enforce.revision, /^[0-9a-f]{64}$/);
  assert.notEqual(enforce.revision, admission.buildMediaAdmission({ objects: [video, image] }).revision, "order is part of the revision");
  assert.deepEqual(admission.buildMediaAdmission({ objects: [image, pdf] }).hold, { stage: "human", reason: "unsupported_media_class" });
  assert.deepEqual(admission.buildMediaAdmission({ objects: [image], mode: "hold_all" }).hold, { stage: "human", reason: "admission_mode_hold_all" });
  assert.throws(() => admission.buildMediaAdmission({ objects: [] }));
});

test("M04 admission mode: enforce by default, typos hold everything, publish-first does not exist", () => {
  assert.equal(admission.admissionMode({}), "enforce");
  assert.equal(admission.admissionMode({ RORA_MEDIA_ADMISSION_MODE: "refuse_new" }), "refuse_new");
  assert.equal(admission.admissionMode({ RORA_MEDIA_ADMISSION_MODE: "HOLD_ALL" }), "hold_all");
  for (const value of ["off", "publish_first", "disabled", "enforce "]) {
    const mode = admission.admissionMode({ RORA_MEDIA_ADMISSION_MODE: value });
    assert.ok(["enforce", "hold_all"].includes(mode), value);
    if (value !== "enforce ") assert.equal(mode, "hold_all", value);
  }
});

test("M04 fail closed: refuse_new and a schema without admission objects refuse media with media_uploads_paused", async () => {
  capabilities.__setSchemaCapability(null);
  await assert.rejects(admission.assertMediaAdmissionReady({ surface: "main_dm", env: { RORA_MEDIA_ADMISSION_MODE: "refuse_new" } }),
    (e) => e.code === "media_uploads_paused" && e.status === 503 && e.reason === "admission_mode_refuse_new");
  const oldSchema = { from: () => ({ select: () => ({ limit: async () => ({ data: null, error: { code: "42703", message: "column main_messages.visible_at does not exist" } }) }) }) };
  await assert.rejects(admission.assertMediaAdmissionReady({ surface: "main_dm", env: {}, db: oldSchema }),
    (e) => e.code === "media_uploads_paused" && e.reason === "admission_schema_unavailable");
  capabilities.__setSchemaCapability(null);
  const unreachable = { from: () => ({ select: () => ({ limit: async () => ({ data: null, error: { code: "08006", message: "connection failure" } }) }) }) };
  await assert.rejects(admission.assertMediaAdmissionReady({ surface: "look_into", env: {}, db: unreachable }),
    (e) => e.code === "media_uploads_paused" && e.reason === "admission_schema_unverified");
  capabilities.__setSchemaCapability(null);
  const ready = { from: () => ({ select: (column) => ({ limit: async () => ({ data: [{ [column]: null }], error: null }) }) }) };
  assert.equal(await admission.assertMediaAdmissionReady({ surface: "main_dm", env: { RORA_MEDIA_ADMISSION_MODE: "hold_all" }, db: ready }), "hold_all");
  capabilities.__setSchemaCapability(null);
});

test("§4.3 owner admission view maps media_admissions states; unknown states add nothing", () => {
  const at = "2026-10-06T10:00:00Z";
  assert.deepEqual(admission.ownerAdmissionView({ state: "checking", admitted_at: at }), { admission: { state: "checking", since: at }, review: { stage: "automated" } });
  assert.deepEqual(admission.ownerAdmissionView({ state: "awaiting_review", admitted_at: at, decided_at: "d", hold_reason: "coverage_incomplete" }),
    { admission: { state: "awaiting_review", since: "d", reasonCode: "coverage_incomplete" }, review: { stage: "human" } });
  assert.deepEqual(admission.ownerAdmissionView({ state: "released", released_at: "r", human_decision: { actor: 1 } }), { admission: { state: "released", since: "r" }, review: { stage: "human" } });
  assert.equal(admission.ownerAdmissionView({ state: "cancelled" }), null);
  const merged = admission.withOwnerAdmission({ id: 1, _moderation: { viewerVisibility: "under_review_notice" } }, admission.ownerAdmissionView({ state: "checking", admitted_at: at }));
  assert.equal(merged._moderation.viewerVisibility, "under_review_notice", "the read filter's fields are kept");
  assert.equal(merged._moderation.admission.state, "checking");
});

// ─── M06.1: dispatch ─────────────────────────────────────────────────────────

test("M06.1 dispatch is debounced, authenticated, and a failure never throws", async () => {
  const calls = [];
  const env = { EMBED_WORKER_URL: "https://worker.invalid/", EMBED_WORKER_TOKEN: "t0k3n" };
  const logs = [];
  const log = { warn: (fields) => logs.push(fields), debug: () => {} };
  const ok = createMediaWorkerDispatcher({ env, debounceMs: 5, log, fetchImpl: async (url, init) => { calls.push([url, init.headers.Authorization]); return { ok: true }; } });
  ok.request(); ok.request(); ok.request();
  await new Promise((r) => setTimeout(r, 20)); await ok.flush();
  assert.equal(calls.length, 1, "three requests in one window → one POST");
  assert.deepEqual(calls[0], ["https://worker.invalid/moderation/dispatch", "Bearer t0k3n"]);
  const failing = createMediaWorkerDispatcher({ env, debounceMs: 0, log, fetchImpl: async () => { throw new Error("ECONNREFUSED"); } });
  assert.doesNotThrow(() => failing.request());
  await new Promise((r) => setTimeout(r, 5)); await failing.flush();
  assert.equal(failing.stats.failed, 1);
  assert.equal(logs.at(-1).context, "media.dispatch");
  assert.equal(dispatchConfig({}), null, "unconfigured → the recovery sweep owns it");
});

// ─── External media ──────────────────────────────────────────────────────────

test("§1 external media: only allowlisted provider CDN hosts over https; every hop is checked", async () => {
  assert.ok(gifImport.allowlistedGifUrl("https://media2.giphy.com/media/x/giphy.gif", "giphy"));
  assert.ok(gifImport.allowlistedGifUrl("https://i.giphy.com/x.gif", "giphy"));
  assert.ok(gifImport.allowlistedGifUrl("https://media.tenor.com/x/y.gif", "tenor"));
  for (const [url, provider] of [["http://media.giphy.com/x.gif", "giphy"], ["https://evil.example/x.gif", "giphy"], ["https://media.giphy.com.evil.example/x.gif", "giphy"],
    ["https://user:pw@media.giphy.com/x.gif", "giphy"], ["https://media.tenor.com/x.gif", "giphy"], ["https://media.giphy.com/x.gif", "imgur"]]) {
    assert.equal(gifImport.allowlistedGifUrl(url, provider), null, url);
  }
  await assert.rejects(gifImport.fetchAllowlistedGif({ url: "https://evil.example/x.gif", provider: "giphy" }), (e) => e.code === "external_media_unverified" && e.status === 400);
  // A redirect off the provider's hosts is refused at the transport.
  const redirected = await gifImport.fetchAllowlistedGif({ url: "https://media.giphy.com/x.gif", provider: "giphy" }, {
    fetchAsset: async (_url, { request }) => request(new URL("https://evil.example/x.gif"), {}, () => {}),
  }).catch((e) => e);
  assert.equal(redirected.code, "external_media_unverified");
  const fetched = await gifImport.fetchAllowlistedGif({ url: "https://media.giphy.com/x.gif", provider: "giphy" }, {
    fetchAsset: async () => new Response(animatedGif, { status: 200 }),
  });
  assert.equal(fetched.mimetype, "image/gif");
  const html = await gifImport.fetchAllowlistedGif({ url: "https://media.giphy.com/x.gif", provider: "giphy" }, { fetchAsset: async () => new Response("<html>", { status: 200 }) }).catch((e) => e);
  assert.equal(html.code, "invalid_media_bytes");
  const gone = await gifImport.fetchAllowlistedGif({ url: "https://media.giphy.com/x.gif", provider: "giphy" }, { fetchAsset: async () => new Response("", { status: 404 }) }).catch((e) => e);
  assert.equal(gone.code, "external_media_unverified");
  const down = await gifImport.fetchAllowlistedGif({ url: "https://media.giphy.com/x.gif", provider: "giphy" }, { fetchAsset: async () => { throw new Error("ETIMEDOUT"); } }).catch((e) => e);
  assert.equal(down.code, "media_upload_transient");
});

// ─── M04.4: profile URL inputs ───────────────────────────────────────────────

test("M04.4 profile URL inputs cannot bypass admission", () => {
  const current = "https://cdn.example/storage/v1/object/public/rora-media/users/7/pfp/a.png";
  assert.deepEqual(resolveProfileUrlInput({ input: "", current }), { value: null }, "clearing is allowed");
  assert.equal(resolveProfileUrlInput({ input: current, current }).unchanged, true);
  assert.equal(resolveProfileUrlInput({ input: "/brand/default-avatar.png", current: null }).value, null, "the default avatar keeps the field empty");
  assert.equal(resolveProfileUrlInput({ input: "/brand/other.png", current }).value, "/brand/other.png");
  const pending = "https://cdn.example/storage/v1/object/public/rora-media/users/7/pfp/new.png";
  assert.equal(resolveProfileUrlInput({ input: pending, current, pendingValue: pending }).value, current, "naming the pending picture keeps the live one");
  const released = "https://cdn.example/storage/v1/object/public/rora-media/users/7/banner/old.png";
  assert.equal(resolveProfileUrlInput({ input: released, current, released: [released] }).value, released);
  assert.throws(() => resolveProfileUrlInput({ input: "https://evil.example/x.png", current }), (e) => e.code === "external_media_unverified" && e.status === 400);
  assert.throws(() => resolveProfileUrlInput({ input: "https://cdn.example/storage/v1/object/public/rora-media/users/8/pfp/b.png", current }), (e) => e.code === "external_media_unverified");
});

test("M04.4 a profile slot refuses video before any upload", async () => {
  await assert.rejects(admitProfileSlotFile({ userId: 7, slotName: "pfp", file: { buffer: quickTime(), mimetype: "video/mp4" }, mode: "enforce" }),
    (e) => e.code === "unsupported_media_type");
});

// ─── M05.2: the delivery predicates (shared with the database, migration 05) ─

test("M05.2 held = NULL visible_at + envelope; NULL without an envelope is a delivered pre-column row", async () => {
  const d = await import("../roraArch/contracts/deliveryOrder.js");
  const held = { visible_at: null, created_at: "c", meta: { mediaAdmission: { admissionId: "a" } } };
  const legacy = { visible_at: null, created_at: "c", meta: {} };
  const released = { visible_at: "v", created_at: "c", meta: { mediaAdmission: { admissionId: "a", state: "released" } } };
  assert.equal(d.isHeldRow(held), true);
  assert.equal(d.deliveredAtOf(held), null);
  assert.equal(d.isHeldRow(legacy), false);
  assert.equal(d.deliveredAtOf(legacy), "c");
  assert.equal(d.deliveredAtOf(released), "v");
  assert.equal(d.isHeldRow({ visible_at: null, media_admission: { admissionId: "x" } }, "dm_messages"), true);
  assert.equal(d.isHeldRow({ visible_at: null, media_admission: null }, "dm_messages"), false);
  const recorded = [];
  const q = { or: (expr) => { recorded.push(expr); return q; }, gt: (c, v) => { recorded.push(["gt", c, v]); return q; } };
  d.afterDeliveryCursor(q, { ts: '2026-10-06T10:00:00Z",evil', id: "1" }, { table: "main_messages" });
  assert.deepEqual(recorded.at(-1), ["gt", "visible_at", '2026-10-06T10:00:00Z",evil'], "an invalid cursor is never interpolated");
  assert.throws(() => d.deliveredBetween(q, { table: "main_messages", after: "x),evil" }));
});

test("§4.3 the fallback owner view prefers the database envelope's state", () => {
  assert.deepEqual(admission.initialOwnerAdmissionView({ state: "awaiting_review", heldAt: "h" }, "c"),
    { admission: { state: "awaiting_review", since: "h" }, review: { stage: "human" } });
  assert.deepEqual(admission.initialOwnerAdmissionView({ hold: { stage: "human", reason: "unsupported_media_class" } }, "c"),
    { admission: { state: "awaiting_review", since: "c", reasonCode: "unsupported_media_class" }, review: { stage: "human" } });
  assert.deepEqual(admission.initialOwnerAdmissionView({}, "c"), { admission: { state: "checking", since: "c" }, review: { stage: "automated" } });
});

test("lead addendum: the ledger SQLSTATEs are typed, never a 500 (RMS10/RMS01/RMS02)", () => {
  const cancelled = errors.classifyCommitError({ code: "RMS10", message: "operation_cancelled" });
  assert.deepEqual([cancelled.outcome, cancelled.typed.code, cancelled.typed.status], ["definite", "operation_cancelled", 409]);
  assert.equal(errors.mediaErrorResponse(cancelled.typed).body.definite, true);
  for (const [code, message, reason] of [["RMS01", "media_admission_release_required", "admission_release_required"], ["RMS02", "media_admission_write_forbidden", "admission_write_forbidden"]]) {
    const commit = errors.classifyCommitError({ code, message });
    assert.deepEqual([commit.outcome, commit.typed.code, commit.typed.reason], ["definite", "media_uploads_paused", reason]);
    assert.equal(errors.classifyPrecommitError({ code, message }).code, "media_uploads_paused");
  }
});

// ─── Review fixes (2026-10-07) ───────────────────────────────────────────────

test("review: unexpected pre-commit errors stay 500 (only network or retryable DB answers are 503)", () => {
  assert.equal(errors.classifyPrecommitError(new TypeError("Cannot read properties of undefined")), null);
  assert.equal(errors.classifyPrecommitError(Object.assign(new Error("An authenticated uploader and file are required."), { code: "media_owner_required" })), null);
  assert.equal(errors.classifyPrecommitError({ message: "TypeError: fetch failed", code: "" }).code, "temporarily_unavailable");
  assert.equal(errors.classifyPrecommitError({ code: "57014", message: "canceling statement due to statement timeout" }).code, "temporarily_unavailable");
  assert.equal(errors.classifyPrecommitError({ code: "PGRST116", message: "no rows" }), null);
});

test("review: a throttled or timed-out GIF provider is transient, not a definite refusal", async () => {
  for (const status of [408, 429, 503]) {
    const e = await gifImport.fetchAllowlistedGif({ url: "https://media.giphy.com/x.gif", provider: "giphy" }, { fetchAsset: async () => new Response("", { status }) }).catch((x) => x);
    assert.equal(e.code, "media_upload_transient", String(status));
  }
});

test("review: readiness also requires migration 04 (moderation_media_jobs.admission_id)", async () => {
  capabilities.__setSchemaCapability(null);
  const without04 = { from: (table) => ({ select: (column) => ({ limit: async () => (table === "moderation_media_jobs"
    ? { data: null, error: { code: "42703", message: `column moderation_media_jobs.${column} does not exist` } }
    : { data: [{ [column]: null }], error: null }) }) }) };
  await assert.rejects(admission.assertMediaAdmissionReady({ surface: "main_dm", env: {}, db: without04 }),
    (e) => e.code === "media_uploads_paused" && e.reason === "admission_schema_unavailable");
  capabilities.__setSchemaCapability(null);
});

test("review: picking the same bytes again after a finished slot admission is a new admission (salted revision)", async () => {
  const { admitSlotMedia } = await import("../roraArch/models/mediaAdmissionModel.js");
  const inserted = [];
  const existing = { id: "old", state: "released", revision: "a".repeat(64) };
  const db = { from: () => {
    const chain = {
      insert(row) { inserted.push(row); chain.row = row; return chain; },
      select() { return chain; }, eq() { return chain; },
      single: async () => (inserted.length === 1 ? { data: null, error: { code: "23505", message: "duplicate" } } : { data: { ...chain.row, id: "new" }, error: null }),
      maybeSingle: async () => ({ data: existing, error: null }),
    };
    return chain;
  } };
  const admissionDesc = admission.buildMediaAdmission({ objects: [{ objectId: "o", sha256: "1".repeat(64), mime: "image/png", class: "image", bytes: 1 }] });
  const row = await admitSlotMedia({ subjectType: "user_profile", subjectId: "7:profile_picture", ownerUserId: 7, admission: admissionDesc, pendingTarget: {} }, { db });
  assert.equal(row.id, "new");
  assert.equal(inserted.length, 2);
  assert.notEqual(inserted[1].revision, inserted[0].revision);
  assert.match(inserted[1].revision, /^[0-9a-f]{64}$/);
});
