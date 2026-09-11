#!/usr/bin/env node

import assert from "node:assert/strict";
import { ReliableSendError } from "../verseArch/channelHub/send/reliableSendService.js";

process.env.SUPABASE_URL = "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test_service_role_key_placeholder";

const { getDeclaration } = await import(
  "../verseArch/configCore/routeCapabilityRegistry.js"
);
const { createReliableSendHandler } = await import(
  "../verseArch/channelHub/send/reliableSendHandler.js"
);
const { CHANNEL_HUB_RELIABLE_SEND_ROUTE } = await import(
  "../verseArch/channelHub/send/reliableSendRoutes.js"
);

let passed = 0;
const failures = [];
async function test(name, fn) {
  try { await fn(); passed += 1; }
  catch (error) { failures.push(`${name}: ${error?.stack || error}`); }
}

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

const receipt = {
  version: 1,
  actionKey: "11111111-1111-4111-8111-111111111111",
  status: "created",
  messageId: "22222222-2222-4222-8222-222222222222",
  createdAt: "2026-07-22T12:00:00.000Z",
  replayed: false,
  retryable: false,
  target: { verseId: 41, roomId: 7, channelId: 9 },
};

await test("handler takes actor identity from authenticated server context", async () => {
  const calls = [];
  const handler = createReliableSendHandler({
    service: { async send(args) { calls.push(args); return receipt; } },
  });
  const req = {
    verseCtx: { userId: 5 },
    user: { id: 999 },
    params: { id: "41" },
    body: { actorUserId: 777, payload: "validated upstream" },
  };
  const res = response();
  await handler(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls[0].actorUserId, 5);
  assert.equal(calls[0].pathVerseId, "41");
  assert.equal(calls[0].request, req.body);
});

await test("unauthenticated handler calls fail before the service", async () => {
  let called = false;
  const handler = createReliableSendHandler({ service: { async send() { called = true; } } });
  const res = response();
  await handler({ params: { id: "41" }, body: {} }, res);
  assert.equal(res.statusCode, 401);
  assert.equal(called, false);
  assert.deepEqual(res.body, { code: "UNAUTHENTICATED", error: "Unauthorized" });
});

await test("typed errors return bounded code/message without raw details", async () => {
  const handler = createReliableSendHandler({
    service: {
      async send() {
        throw new ReliableSendError("CHANNEL_HUB_IDEMPOTENCY_CONFLICT", 409, "This send action conflicts with its original content");
      },
    },
  });
  const res = response();
  await handler({ user: { id: 5 }, params: { id: "41" }, body: {} }, res);
  assert.equal(res.statusCode, 409);
  assert.deepEqual(Object.keys(res.body).sort(), ["code", "error"]);
  assert.equal(JSON.stringify(res.body).includes("sql"), false);
});

await test("unexpected failures are content-free temporary 503 responses", async () => {
  const handler = createReliableSendHandler({
    service: { async send() { throw new Error("select secret from private_rows"); } },
  });
  const res = response();
  await handler({ user: { id: 5 }, params: { id: "41" }, body: {} }, res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, "CHANNEL_HUB_SEND_TEMPORARY_FAILURE");
  assert.equal(JSON.stringify(res.body).includes("private_rows"), false);
});

await test("reliable send route is registered as authenticated-only", () => {
  assert.equal(CHANNEL_HUB_RELIABLE_SEND_ROUTE, "/:id/channel-hub/messages/send");
  const declaration = getDeclaration("POST", CHANNEL_HUB_RELIABLE_SEND_ROUTE);
  assert.equal(declaration.classification, "auth_only");
  assert.equal(declaration.capability, null);
});

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}
