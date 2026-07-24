#!/usr/bin/env node

import assert from "node:assert/strict";
import {
  CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE,
} from "../verseArch/channelHub/contracts/sendIdempotencySchemas.js";
import {
  computeReliableSendFingerprint,
  createReliableSendService,
} from "../verseArch/channelHub/send/reliableSendService.js";
import { RELIABLE_SEND_DB_CODE } from "../verseArch/channelHub/send/reliableSendDbCodes.js";

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
  } catch (error) {
    failures.push(`${name}: ${error?.stack || error}`);
  }
}

const ACTION = "11111111-1111-4111-8111-111111111111";
const MESSAGE = "22222222-2222-4222-8222-222222222222";
const REPLY = "33333333-3333-4333-8333-333333333333";

function request(overrides = {}) {
  return {
    version: 1,
    actionKey: ACTION,
    target: { verseId: 41, roomId: 7, channelId: 9 },
    body: "  hello reliable world  ",
    replyToMessageId: null,
    attachments: [],
    ...overrides,
  };
}

function authority(overrides = {}) {
  return {
    verse: { verse_id: 41, template_key: "aesthetic_club", status: "active" },
    room: { id: 7, verse_id: 41, name: "Main", status: "active" },
    channel: {
      id: 9,
      room_id: 7,
      verse_id: 41,
      slug: "general",
      status: "active",
      recipe_instance_id: "44444444-4444-4444-8444-444444444444",
    },
    senderSubaccount: { id: 88, user_id: 5, verse_id: 41 },
    ...overrides,
  };
}

function harness({ commit, resolved = authority(), createdHook, postFailure } = {}) {
  const calls = [];
  const service = createReliableSendService({
    async resolveAuthority(args) {
      calls.push(["authority", args]);
      return resolved;
    },
    async getActiveRecipeInstance(verseId) {
      calls.push(["recipe", verseId]);
      return {
        id: "44444444-4444-4444-8444-444444444444",
        verse_id: 41,
        recipe_key: "channel_hub",
        status: "active",
      };
    },
    model: {
      async commitTextMessage(args) {
        calls.push(["commit", args]);
        if (commit) return commit(args);
        return {
          messageId: MESSAGE,
          createdAt: "2026-07-22T12:00:00.000Z",
          replayed: false,
          roomId: 7,
          channelId: 9,
        };
      },
    },
    async onCreated(args) {
      calls.push(["created_hook", args]);
      if (createdHook) return createdHook(args);
    },
    onPostCommitFailure() {
      calls.push(["post_failure"]);
      postFailure?.();
    },
  });
  return { service, calls };
}

await test("malformed requests fail before target authority and mutation", async () => {
  const { service, calls } = harness();
  await assert.rejects(
    service.send({ actorUserId: 5, pathVerseId: 41, request: { ...request(), actionKey: "bad" } }),
    (error) => error.code === CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.INVALID,
  );
  assert.deepEqual(calls, []);
});

await test("zero, negative, exponent-string, and overflowing coordinates fail before authority", async () => {
  for (const roomId of [0, -1, "1e3", Number.MAX_SAFE_INTEGER + 1]) {
    const { service, calls } = harness();
    await assert.rejects(
      service.send({
        actorUserId: 5,
        pathVerseId: 41,
        request: request({ target: { verseId: 41, roomId, channelId: 9 } }),
      }),
      (error) => error.code === CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.INVALID,
    );
    assert.deepEqual(calls, []);
  }
});

await test("path/body Verse mismatch is content-free and performs no authority or mutation", async () => {
  const { service, calls } = harness();
  await assert.rejects(
    service.send({ actorUserId: 5, pathVerseId: 42, request: request() }),
    (error) => error.code === "CHAT_TARGET_UNAVAILABLE" && error.httpStatus === 404,
  );
  assert.deepEqual(calls, []);
});

await test("shared authority and recipe identity complete before commit", async () => {
  const { service, calls } = harness();
  await service.send({ actorUserId: 5, pathVerseId: 41, request: request() });
  assert.deepEqual(calls.map(([name]) => name), ["authority", "recipe", "commit", "created_hook"]);
  const authArgs = calls[0][1];
  assert.deepEqual(authArgs, {
    requestVerseId: 41,
    actorUserId: 5,
    roomId: 7,
    channelId: 9,
    action: "write",
    requireChannel: true,
    replyToMessageId: null,
  });
});

await test("verified attachment stage identity extends the same atomic send action", async () => {
  const { service, calls } = harness({
    commit: async () => ({
      messageId: MESSAGE,
      createdAt: "2026-07-22T12:00:00.000Z",
      replayed: false,
      roomId: 7,
      channelId: 9,
      attachment: {
        id: "55555555-5555-4555-8555-555555555555",
        stageId: REPLY,
        ordinal: 0,
        name: "proof.png",
        mediaClass: "image",
        mimeType: "image/png",
        sizeBytes: 8,
      },
    }),
  });
  const receipt = await service.send({
    actorUserId: 5,
    pathVerseId: 41,
    request: request({ body: "", attachments: [{ clientAttachmentId: REPLY, name: "client-hint.exe", mediaType: "application/octet-stream" }] }),
  });
  assert.deepEqual(calls.map(([name]) => name), ["authority", "recipe", "commit", "created_hook"]);
  assert.equal(calls.find(([name]) => name === "commit")[1].attachmentStageId, REPLY);
  assert.equal(receipt.attachments[0].name, "proof.png");
  assert.equal(receipt.attachments[0].mimeType, "image/png");
});

await test("the server normalizes text and binds authoritative sender into the fingerprint", async () => {
  const { service, calls } = harness();
  await service.send({ actorUserId: 5, pathVerseId: 41, request: request() });
  const commit = calls.find(([name]) => name === "commit")[1];
  assert.equal(commit.content, "hello reliable world");
  assert.equal(commit.senderSubaccountId, 88);
  assert.match(commit.requestFingerprint, /^[0-9a-f]{64}$/);
});

await test("fingerprints are deterministic and bind actor target sender text reply and ordered attachments", () => {
  const base = {
    version: 1,
    actorUserId: 5,
    target: { verseId: 41, roomId: 7, channelId: 9 },
    senderSubaccountId: 88,
    body: "hello",
    replyToMessageId: null,
    attachments: [],
  };
  assert.equal(computeReliableSendFingerprint(base), computeReliableSendFingerprint(structuredClone(base)));
  for (const changed of [
    { ...base, actorUserId: 6 },
    { ...base, target: { ...base.target, channelId: 10 } },
    { ...base, senderSubaccountId: 89 },
    { ...base, body: "edited" },
    { ...base, replyToMessageId: REPLY },
    { ...base, attachments: [{ clientAttachmentId: REPLY, name: "a", mediaType: "image/png" }] },
  ]) assert.notEqual(computeReliableSendFingerprint(base), computeReliableSendFingerprint(changed));
});

await test("created receipt is bounded and invokes the post-commit hook once", async () => {
  const { service, calls } = harness();
  const receipt = await service.send({ actorUserId: 5, pathVerseId: 41, request: request() });
  assert.deepEqual(receipt, {
    version: 1,
    actionKey: ACTION,
    status: "created",
    messageId: MESSAGE,
    createdAt: "2026-07-22T12:00:00.000Z",
    replayed: false,
    retryable: false,
    target: { verseId: 41, roomId: 7, channelId: 9 },
  });
  assert.equal(calls.filter(([name]) => name === "created_hook").length, 1);
});

await test("replayed receipt skips the post-commit hook", async () => {
  const { service, calls } = harness({
    commit: async () => ({
      messageId: MESSAGE,
      createdAt: "2026-07-22T12:00:00.000Z",
      replayed: true,
      roomId: 7,
      channelId: 9,
    }),
  });
  const receipt = await service.send({ actorUserId: 5, pathVerseId: 41, request: request() });
  assert.equal(receipt.status, "duplicate");
  assert.equal(receipt.replayed, true);
  assert.equal(calls.some(([name]) => name === "created_hook"), false);
});

await test("a malformed committed target fails closed instead of returning a drifting receipt", async () => {
  const { service } = harness({
    commit: async () => ({
      messageId: MESSAGE,
      createdAt: "2026-07-22T12:00:00.000Z",
      replayed: false,
      roomId: 7,
      channelId: 10,
    }),
  });
  await assert.rejects(
    service.send({ actorUserId: 5, pathVerseId: 41, request: request() }),
    (error) => error.code === CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.TEMPORARY_FAILURE
      && error.httpStatus === 503,
  );
});

await test("post-commit moderation failure does not turn a committed message into false failure", async () => {
  const { service, calls } = harness({ createdHook: async () => { throw new Error("synthetic"); } });
  const receipt = await service.send({ actorUserId: 5, pathVerseId: 41, request: request() });
  assert.equal(receipt.status, "created");
  assert.equal(calls.filter(([name]) => name === "post_failure").length, 1);
});

await test("database idempotency conflicts map to a typed terminal 409", async () => {
  const { service } = harness({ commit: async () => { const error = new Error("raw"); error.code = RELIABLE_SEND_DB_CODE.IDEMPOTENCY_CONFLICT; throw error; } });
  await assert.rejects(
    service.send({ actorUserId: 5, pathVerseId: 41, request: request() }),
    (error) => error.code === CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.IDEMPOTENCY_CONFLICT && error.httpStatus === 409,
  );
});

await test("database authority races map to the existing target-unavailable family", async () => {
  const { service } = harness({ commit: async () => { const error = new Error("raw"); error.code = RELIABLE_SEND_DB_CODE.AUTHORITY_DENIED; throw error; } });
  await assert.rejects(
    service.send({ actorUserId: 5, pathVerseId: 41, request: request() }),
    (error) => error.code === "CHAT_TARGET_UNAVAILABLE" && error.httpStatus === 404,
  );
});

await test("unknown database failures map to bounded retryable service unavailability", async () => {
  const { service } = harness({ commit: async () => { throw new Error("raw sql content"); } });
  await assert.rejects(
    service.send({ actorUserId: 5, pathVerseId: 41, request: request() }),
    (error) => error.code === CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.TEMPORARY_FAILURE
      && error.httpStatus === 503
      && !error.publicMessage.includes("sql"),
  );
});

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}
