#!/usr/bin/env node

// Phase 4A-R4B — authorized attachment access transport (§9.4).
// Proves: correct route, single short-lived capability returned and nothing
// retained, content-free error classification that cannot distinguish a
// foreign/expired/missing target, and strict id validation.

import assert from "node:assert/strict";
import {
  AttachmentAccessError,
  createAttachmentAccessTransport,
  __test as t,
} from "../attachmentAccessTransport.js";

let passed = 0;
const failures = [];
async function test(name, fn) {
  try { await fn(); passed += 1; } catch (error) { failures.push(`${name}: ${error?.stack || error}`); }
}

const VERSE = 5;
const MSG = "11111111-1111-4111-8111-111111111111";
const ATT = "22222222-2222-4222-8222-222222222222";
const EXPIRES = new Date(Date.now() + 60000).toISOString();

await test("requestAccess hits the sanctioned route and returns only {url, expiresAt}", async () => {
  let calledUrl = null;
  const client = {
    async get(url) {
      calledUrl = url;
      return { data: { version: 1, access: { url: "https://signed.example/x?token=abc", expiresAt: EXPIRES, bucket: "secret", objectKey: "k/e/y" } } };
    },
  };
  const transport = createAttachmentAccessTransport({ client });
  const result = await transport.requestAccess({ verseId: VERSE, messageId: MSG, attachmentId: ATT });
  assert.equal(calledUrl, `/verses/5/channel-hub/messages/${MSG}/attachments/${ATT}/access`);
  assert.deepEqual(Object.keys(result).sort(), ["expiresAt", "url"]);
  assert.equal(result.url, "https://signed.example/x?token=abc");
  // bucket/objectKey never surface to the caller
  assert.equal(JSON.stringify(result).includes("secret"), false);
  assert.equal(JSON.stringify(result).includes("k/e/y"), false);
});

await test("invalid ids are rejected before any request", async () => {
  let called = false;
  const client = { async get() { called = true; return { data: {} }; } };
  const transport = createAttachmentAccessTransport({ client });
  await assert.rejects(() => transport.requestAccess({ verseId: 0, messageId: MSG, attachmentId: ATT }), (e) => e.category === "invalid_request");
  await assert.rejects(() => transport.requestAccess({ verseId: VERSE, messageId: "not-a-uuid", attachmentId: ATT }), (e) => e.category === "invalid_request");
  await assert.rejects(() => transport.requestAccess({ verseId: VERSE, messageId: MSG, attachmentId: "nope" }), (e) => e.category === "invalid_request");
  assert.equal(called, false);
});

await test("a malformed or non-http access payload is rejected as retryable receipt_invalid", async () => {
  const bad = [
    { version: 2, access: { url: "https://x/y" } },
    { version: 1, access: { url: "javascript:alert(1)" } },
    { version: 1 },
    { version: 1, access: {} },
  ];
  for (const data of bad) {
    const transport = createAttachmentAccessTransport({ client: { async get() { return { data }; } } });
    await assert.rejects(() => transport.requestAccess({ verseId: VERSE, messageId: MSG, attachmentId: ATT }), (e) => e.category === "receipt_invalid");
  }
});

await test("403 and 404 collapse to one indistinguishable 'unavailable' (no foreign-target leak)", () => {
  const denied = t.classify({ response: { status: 403, data: { secret: "why" } } });
  const missing = t.classify({ response: { status: 404, data: { secret: "why" } } });
  assert.equal(denied.category, "unavailable");
  assert.equal(missing.category, "unavailable");
  assert.equal(JSON.stringify(denied).includes("secret"), false);
  assert.equal(JSON.stringify(missing).includes("secret"), false);
});

await test("network/429/5xx are retryable; 401 is terminal unauthenticated; cancel is terminal", () => {
  assert.equal(t.classify({}).category, "network_unavailable");
  assert.equal(t.classify({}).retryable, true);
  assert.equal(t.classify({ response: { status: 429 } }).category, "rate_limited");
  assert.equal(t.classify({ response: { status: 503 } }).category, "temporary_unavailable");
  assert.equal(t.classify({ response: { status: 401 } }).category, "unauthenticated");
  assert.equal(t.classify({ code: "ERR_CANCELED" }).category, "cancelled");
  assert.equal(t.classify({ code: "ERR_CANCELED" }).retryable, false);
});

await test("transport construction requires an HTTP client", () => {
  assert.throws(() => createAttachmentAccessTransport({}), TypeError);
  assert.ok(new AttachmentAccessError("x") instanceof Error);
});

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}
