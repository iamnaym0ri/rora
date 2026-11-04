#!/usr/bin/env node
// CHILD-SAFETY-L1: this file tests other upload behaviour, so the known-content
// stage clears every upload here (tests/childSafetyL1*.test.mjs prove the stage).
import { __setKnownContentStageForTests, __passThroughKnownContentStageForTests } from "../mediaArch/knownContent/admissionStage.js";
__setKnownContentStageForTests(__passThroughKnownContentStageForTests());

import assert from "node:assert/strict";
process.env.RORA_PUBLIC_MEDIA_ORIGIN ||= "https://api.fixture.invalid";
process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";

const {
  AttachmentInspectionError,
  inspectAttachmentBytes,
} = await import("../verseArch/channelHub/attachments/attachmentInspection.js");
const {
  PrivateAttachmentStorageError,
  channelHubPrivateBucket,
  makePrivateAttachmentStorage,
} = await import("../verseArch/channelHub/attachments/privateAttachmentStorage.js");
const {
  ChannelHubAttachmentError,
  createChannelHubAttachmentService,
} = await import("../verseArch/channelHub/attachments/attachmentService.js");
const { createAttachmentCleanupWorker } = await import("../verseArch/channelHub/attachments/attachmentCleanupWorker.js");
const { attachSafeChannelHubAttachmentDescriptors } = await import("../verseArch/channelHub/attachments/attachmentProjection.js");
const {
  createAttachmentAccessHandler,
  createAttachmentContentHandler,
  createAttachmentStageHandler,
} = await import("../verseArch/channelHub/attachments/attachmentHandler.js");

let passed = 0;
const failures = [];
async function test(name, fn) {
  try { await fn(); passed += 1; }
  catch (error) { failures.push(`${name}: ${error?.stack || error}`); }
}

const ACTION = "11111111-1111-4111-8111-111111111111";
const STAGE = "22222222-2222-4222-8222-222222222222";
const MESSAGE = "33333333-3333-4333-8333-333333333333";
const ATTACHMENT = "44444444-4444-4444-8444-444444444444";
const {default:sharp}=await import('sharp');
const PNG = await sharp({create:{width:2,height:2,channels:4,background:'#12345680'}}).png().toBuffer();
const FILE = { buffer: PNG, size: PNG.length, mimetype: "image/png", originalname: "proof.png" };

function stageRequest() {
  return { version: 1, actionKey: ACTION, roomId: 7, channelId: 9, ordinal: 0 };
}

function authority() {
  return {
    verse: { verse_id: 41, template_key: "aesthetic_club", status: "active" },
    room: { id: 7, verse_id: 41, name: "Main", status: "active" },
    channel: { id: 9, room_id: 7, verse_id: 41, status: "active", recipe_instance_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
    senderSubaccount: { id: 88, user_id: 5, verse_id: 41 },
  };
}

function serviceHarness({ replay = false, storedBytes = null, uploadError = null, downloadError = null, moderationVisibility = "full", withheld = false } = {}) {
  const calls = [];
  let allocated = null;
  const model = {
    async allocateStage(args) {
      calls.push(["allocate", args]);
      if (!allocated) allocated = {
        ...args,
        stageId: STAGE,
        status: replay ? "verified" : "initiated",
        expiresAt: "2026-07-23T12:00:00.000Z",
        replayed: replay,
      };
      return allocated;
    },
    async markUploaded(args) { calls.push(["uploaded", args]); return { ...allocated, status: "uploaded" }; },
    async markVerified(args) {
      calls.push(["verified", args]);
      allocated = { ...allocated, status: "verified" };
      return allocated;
    },
    async recordFailure(args) { calls.push(["failure", args]); return { ...allocated, status: args.terminal ? "failed" : allocated.status }; },
    async getAccessTarget() {
      calls.push(["access_target"]);
      return {
        messageId: MESSAGE, attachmentId: ATTACHMENT, verseId: 41, roomId: 7, channelId: 9,
        bucket: "rora-channel-private", objectKey: `channel-hub/stages/${STAGE}/${"a".repeat(32)}`,
        message: { id: MESSAGE, user_id: 5, sender_subaccount_id: 88, content: "safe" },
      };
    },
  };
  const storage = {
    async upload(args) { calls.push(["storage_upload", args]); if (uploadError) throw uploadError; },
    async download(args) { calls.push(["storage_download", args]); if (downloadError) throw downloadError; return storedBytes||calls.find(([name])=>name==="storage_upload")?.[1].bytes||PNG; },
    async remove(args) { calls.push(["storage_remove", args]); return { removed: true }; },
    async sign(args) { calls.push(["storage_sign", args]); return { url: "https://signed.invalid/token", expiresInSeconds: 120, expiresAt: "2026-07-22T12:02:00.000Z" }; },
  };
  const service = createChannelHubAttachmentService({
    async resolveAuthority(args) { calls.push(["authority", args]); return authority(); },
    async getActiveRecipeInstance() { calls.push(["recipe"]); return { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", recipe_key: "channel_hub", status: "active" }; },
    model,
    storage,
    isWithheld: async () => withheld,
    enqueuePrescreen: async () => {},
    async moderationFilter(messages) {
      calls.push(["moderation"]);
      if (moderationVisibility === "omitted") return [];
      return messages.map((message) => ({ ...message, _moderation: { viewerVisibility: moderationVisibility } }));
    },
  });
  return { service, calls };
}

await test("byte inspection accepts the narrow signature and returns server hash truth", () => {
  const inspected = inspectAttachmentBytes({ buffer: PNG, claimedMimeType: "image/png", displayName: "proof.png" });
  assert.equal(inspected.mimeType, "image/png");
  assert.equal(inspected.mediaClass, "image");
  assert.match(inspected.sha256, /^[0-9a-f]{64}$/);
});

await test("50 MB document keeps its original filename and rejects one extra byte before authority or storage", async () => {
  process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET = "rora-channel-private";
  const bytes = Buffer.alloc(50_000_000, 0x20); bytes.write("%PDF-1.4\n"); bytes.write("\n%%EOF", bytes.length - 6);
  const file = { buffer: bytes, size: bytes.length, mimetype: "application/pdf", originalname: "Original café document.pdf" };
  const { service, calls } = serviceHarness();
  const result = await service.stage({ actorUserId: 5, pathVerseId: 41, request: stageRequest(), file });
  assert.equal(result.attachment.sizeBytes, 50_000_000); assert.equal(result.attachment.name, file.originalname);
  assert.equal(calls.filter(([name]) => name === "storage_upload").length, 1);
  const denied = serviceHarness();
  await assert.rejects(denied.service.stage({ actorUserId: 5, pathVerseId: 41, request: stageRequest(),
    file: { ...file, buffer: Buffer.alloc(50_000_001), size: 50_000_001 } }), error => error.code === "CHANNEL_HUB_ATTACHMENT_TOO_LARGE");
  assert.equal(denied.calls.length, 0);
});

await test("extension, MIME, content, unsafe text, empty, and size spoofing fail closed", () => {
  for (const input of [
    { buffer: PNG, claimedMimeType: "image/png", displayName: "proof.pdf" },
    { buffer: Buffer.from("not png"), claimedMimeType: "image/png", displayName: "proof.png" },
    { buffer: Buffer.from([0x61,0x00,0x62]), claimedMimeType: "text/plain", displayName: "proof.txt" },
    { buffer: Buffer.alloc(0), claimedMimeType: "image/png", displayName: "proof.png" },
    { buffer: Buffer.alloc(9), claimedMimeType: "image/png", displayName: "proof.png", maxBytes: 8 },
  ]) assert.throws(() => inspectAttachmentBytes(input), AttachmentInspectionError);
});

await test("private storage is required and has no public/local fallback", async () => {
  const previous = process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET;
  delete process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET;
  assert.throws(() => channelHubPrivateBucket(), (error) => error instanceof PrivateAttachmentStorageError && error.code === "PRIVATE_STORAGE_NOT_CONFIGURED");
  process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET = "rora-channel-private";
  const calls = [];
  const storage = makePrivateAttachmentStorage({ storage: { from(bucket) {
    calls.push(bucket);
    return { async upload() { return { error: new Error("down") }; } };
  } } });
  await assert.rejects(storage.upload({ objectKey: `channel-hub/stages/${STAGE}/${"a".repeat(32)}`, bytes: PNG, mimeType: "image/png" }), (error) => error.code === "PRIVATE_STORAGE_UPLOAD_FAILED");
  assert.deepEqual(calls, ["rora-channel-private"]);
  if (previous == null) delete process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET;
  else process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET = previous;
});

await test("stage authorizes before allocation, uploads once, re-reads bytes, and verifies", async () => {
  process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET = "rora-channel-private";
  const { service, calls } = serviceHarness();
  const receipt = await service.stage({ actorUserId: 5, pathVerseId: 41, request: stageRequest(), file: FILE });
  assert.equal(receipt.status, "verified");
  assert.equal(receipt.stageId, STAGE);
  const served=calls.find(([name])=>name==='storage_upload')[1].bytes;
  const allocation=calls.find(([name])=>name==='allocate')[1];
  assert.equal(allocation.sizeBytes,served.length);
  assert.equal(allocation.sha256,(await import('node:crypto')).createHash('sha256').update(served).digest('hex'));
  assert.deepEqual(calls.map(([name]) => name), ["authority", "recipe", "allocate", "storage_upload", "storage_download", "uploaded", "verified"]);
  assert.equal(JSON.stringify(receipt).includes("storage_"), false);
});

await test("verified replay performs no storage or lifecycle mutation", async () => {
  process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET = "rora-channel-private";
  const { service, calls } = serviceHarness({ replay: true });
  const receipt = await service.stage({ actorUserId: 5, pathVerseId: 41, request: stageRequest(), file: FILE });
  assert.equal(receipt.replayed, true);
  assert.deepEqual(calls.map(([name]) => name), ["authority", "recipe", "allocate"]);
});

await test("ambiguous upload is recovered by verifying the same server key", async () => {
  process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET = "rora-channel-private";
  const { service, calls } = serviceHarness({ uploadError: new Error("response lost") });
  const receipt = await service.stage({ actorUserId: 5, pathVerseId: 41, request: stageRequest(), file: FILE });
  assert.equal(receipt.status, "verified");
  assert.equal(calls.filter(([name]) => name === "storage_upload").length, 1);
});

await test("storage outage is retryable and keeps the same staged identity", async () => {
  process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET = "rora-channel-private";
  const failure = new PrivateAttachmentStorageError("PRIVATE_STORAGE_DOWNLOAD_FAILED");
  const { service, calls } = serviceHarness({ uploadError: failure, downloadError: failure });
  await assert.rejects(
    service.stage({ actorUserId: 5, pathVerseId: 41, request: stageRequest(), file: FILE }),
    (error) => error instanceof ChannelHubAttachmentError && error.retryable === true,
  );
  assert.equal(calls.find(([name]) => name === "failure")[1].terminal, false);
});

await test("post-upload byte mismatch is terminal and queues/removes the uncommitted object", async () => {
  process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET = "rora-channel-private";
  const { service, calls } = serviceHarness({ storedBytes: Buffer.from("%PDF-1.7") });
  await assert.rejects(
    service.stage({ actorUserId: 5, pathVerseId: 41, request: stageRequest(), file: FILE }),
    (error) => error instanceof AttachmentInspectionError,
  );
  assert.equal(calls.find(([name]) => name === "failure")[1].terminal, true);
  assert.equal(calls.some(([name]) => name === "storage_remove"), true);
});

await test("signed access occurs only after exact read and moderation authority", async () => {
  process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET = "rora-channel-private";
  const { service, calls } = serviceHarness();
  const access = await service.access({ actorUserId: 5, pathVerseId: 41, messageId: MESSAGE, attachmentId: ATTACHMENT });
  assert.equal(access.expiresInSeconds, 120);
  assert.deepEqual(calls.map(([name]) => name), ["access_target", "authority", "moderation", "storage_sign"]);
  const denied = serviceHarness({ moderationVisibility: "under_review_notice" });
  await assert.rejects(
    denied.service.access({ actorUserId: 5, pathVerseId: 41, messageId: MESSAGE, attachmentId: ATTACHMENT }),
    (error) => error.code === "CHANNEL_HUB_ATTACHMENT_NOT_FOUND",
  );
  assert.equal(denied.calls.some(([name]) => name === "storage_sign"), false);
});

await test("withheld objects never receive signed access", async () => {
  const { service, calls } = serviceHarness({ withheld: true });
  await assert.rejects(service.access({ actorUserId: 5, pathVerseId: 41, messageId: MESSAGE, attachmentId: ATTACHMENT }),
    error => error.code === "CHANNEL_HUB_ATTACHMENT_NOT_FOUND");
  assert.equal(calls.some(([name]) => name === "storage_sign"), false);
});

await test("message projection exposes metadata only after moderation-safe visibility", async () => {
  const visible = { id: MESSAGE, content: "safe", _moderation: { viewerVisibility: "full" } };
  const removed = { id: "77777777-7777-4777-8777-777777777777", _removed: true, _moderation: { viewerVisibility: "stripped" } };
  let requested = [];
  const projected = await attachSafeChannelHubAttachmentDescriptors([visible, removed], {
    model: { async listMessageAttachments(ids) {
      requested = ids;
      return [{
        messageId: MESSAGE,
        attachmentId: ATTACHMENT,
        displayName: "proof.png",
        mediaClass: "image",
        mimeType: "image/png",
        sizeBytes: 8,
        storageObjectKey: "must-not-project",
        sha256: "a".repeat(64),
      }];
    } },
  });
  assert.deepEqual(requested, [MESSAGE]);
  assert.deepEqual(projected[0].attachments, [{
    id: ATTACHMENT,
    name: "proof.png",
    mediaClass: "image",
    mimeType: "image/png",
    sizeBytes: 8,
    access: { available: true },
  }]);
  assert.equal(projected[1].attachments, undefined);
  assert.equal(JSON.stringify(projected).includes("must-not-project"), false);
  assert.equal(JSON.stringify(projected).includes("sha256"), false);
});

await test("cleanup is bounded, reauthorizes immediately before delete, and retries safely", async () => {
  const calls = [];
  const candidates = [
    { stageId: STAGE, leaseToken: ACTION, bucket: "rora-channel-private", objectKey: `channel-hub/stages/${STAGE}/${"a".repeat(32)}` },
    { stageId: ATTACHMENT, leaseToken: ACTION, bucket: "rora-channel-private", objectKey: `channel-hub/stages/${ATTACHMENT}/${"b".repeat(32)}` },
  ];
  const worker = createAttachmentCleanupWorker({
    isEnabled: () => true,
    batchSize: 1000,
    model: {
      async claimCleanupBatch(args) { calls.push(["claim", args]); return candidates; },
      async authorizeCleanup(item) { calls.push(["authorize", item.stageId]); return { delete_allowed: item.stageId === STAGE }; },
      async completeCleanup(item) { calls.push(["complete", item.stageId]); },
      async retryCleanup(item) { calls.push(["retry", item.stageId]); },
    },
    storage: { async remove(item) { calls.push(["remove", item.objectKey]); } },
  });
  const result = await worker.tick();
  assert.equal(calls[0][1].limit, 100);
  assert.equal(result.cleaned, 1);
  assert.equal(calls.findIndex(([name]) => name === "authorize") < calls.findIndex(([name]) => name === "remove"), true);
  assert.equal(calls.some(([name, id]) => name === "remove" && String(id).includes("b".repeat(32))), false);
});

await test("HTTP handlers derive the actor from auth context and make signed responses non-cacheable", async () => {
  function response() {
    return {
      statusCode: 200,
      headers: {},
      body: null,
      status(code) { this.statusCode = code; return this; },
      setHeader(name, value) { this.headers[name] = value; },
      json(body) { this.body = body; return this; },
    };
  }
  const calls = [];
  const stage = createAttachmentStageHandler({ service: { async stage(args) {
    calls.push(["stage", args]);
    return {
      version: 1, stageId: STAGE, actionKey: ACTION,
      target: { verseId: 41, roomId: 7, channelId: 9 }, ordinal: 0,
      attachment: { name: "proof.png", mediaClass: "image", mimeType: "image/png", sizeBytes: 8 },
      status: "verified", expiresAt: "2026-07-23T12:00:00.000Z", replayed: false,
    };
  } } });
  const stagedResponse = response();
  await stage({ verseCtx: { userId: 5 }, params: { id: "41" }, body: stageRequest(), file: FILE }, stagedResponse);
  assert.equal(stagedResponse.statusCode, 200);
  assert.equal(calls[0][1].actorUserId, 5);
  // MEDIA GATEWAY. The receipt is still issued only to a viewer who passes the
  // full authority chain — the handler runs `resolveAccessTarget`, not a bare
  // lookup — but the URL it names is now a Rora byte route rather than a signed
  // Storage URL. The envelope is unchanged because the browser transport
  // validates it field by field.
  const access = createAttachmentAccessHandler({ service: {
    async resolveAccessTarget(args) {
      calls.push(["resolve", args]);
      return { bucket: "rora-channel-private", objectKey: "channel-hub/stages/x/y", mimeType: "image/png", filename: "proof.png" };
    },
    async access(args) {
      calls.push(["access", args]);
      return { url: "https://signed.invalid/token", expiresInSeconds: 120, expiresAt: "2026-07-22T12:02:00.000Z" };
    },
  } });
  const accessResponse = response();
  await access({ verseCtx: { userId: 5 }, params: { id: "41", messageId: MESSAGE, attachmentId: ATTACHMENT } }, accessResponse);
  assert.equal(accessResponse.headers["Cache-Control"], "private, no-store, max-age=0");
  assert.equal(accessResponse.body.access.expiresInSeconds, 120);
  assert.equal(JSON.stringify(accessResponse.body).includes("objectKey"), false);

  // Authority ran before a URL was produced.
  assert.equal(calls.some(([name]) => name === "resolve"), true);
  // No signed Storage URL reaches the browser, and the byte route names the
  // Verse, the message and the attachment — identities the caller already had.
  const receiptUrl = accessResponse.body.access.url;
  assert.equal(receiptUrl.includes("signed.invalid"), false);
  assert.match(receiptUrl, /^https?:\/\//, "the transport rejects anything not absolute");
  assert.ok(receiptUrl.endsWith(`/verses/41/channel-hub/messages/${MESSAGE}/attachments/${ATTACHMENT}/content`), receiptUrl);
  // …and nothing about the private bucket travels with it.
  assert.equal(JSON.stringify(accessResponse.body).includes("rora-channel-private"), false);
});

await test("the byte route re-runs authority and never trusts the receipt", async () => {
  function response() {
    return {
      statusCode: 200, headers: {}, body: null,
      status(code) { this.statusCode = code; return this; },
      setHeader(name, value) { this.headers[name] = value; },
      json(body) { this.body = body; return this; },
    };
  }
  const calls = [];
  const content = createAttachmentContentHandler({ service: {
    async resolveAccessTarget(args) {
      calls.push(["resolve", args]);
      const denied = new Error("Attachment unavailable");
      denied.code = "CHANNEL_HUB_ATTACHMENT_NOT_FOUND";
      denied.httpStatus = 404;
      denied.publicMessage = "Attachment unavailable";
      throw Object.assign(denied, { name: "ChannelHubAttachmentError" });
    },
  } });
  const denied = response();
  await content({ verseCtx: { userId: 5 }, params: { id: "41", messageId: MESSAGE, attachmentId: ATTACHMENT } }, denied);
  // Authority is consulted on the BYTE request, not only when the receipt was
  // issued — which is what makes a revoked membership take effect at once.
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "resolve");
  assert.equal(calls[0][1].actorUserId, 5);
  // A denied byte request discloses nothing beyond "unavailable".
  assert.equal(denied.statusCode >= 400, true);
  assert.equal(JSON.stringify(denied.body).includes("rora-channel-private"), false);
  assert.equal(JSON.stringify(denied.body).includes("channel-hub/stages"), false);
});

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exitCode = 1;
}
