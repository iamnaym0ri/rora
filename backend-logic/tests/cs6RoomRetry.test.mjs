// PLATFORM-SWEEP release 2.2, CS6-ROOM-RETRY (contract cs6-room-retry; migration 22): the API layer of the
// keyed native room send, through the REAL verseService handlers over in-memory tables (the database rules
// themselves are proven on postgres by tests/verseChatOperations.pgproof.mjs). The contract's examples are what
// these handlers answer; UPDATE_CONTRACT_FIXTURES=1 rewrites them.
import fs from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { generateKeyMaterial } from "../shared/protectedData.js";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
process.env.RORA_VERIFIER_KEY_ACTIVE = "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= generateKeyMaterial();

const MESSAGE = "9b0e4c71-2f5a-4e8d-b3c6-1d7a9f2e5c40";
const ORIGINAL = "2c4e6a80-1b3d-4f57-9a1c-3e5f7a9b1d2f";
const KEY = "6f1c2b9e-4d3a-4f6b-9c1e-2a7d5b8e0f13";
const NOW = Date.parse("2026-11-01T10:00:00.000Z");
const mocks = vi.hoisted(() => ({ memory: null, writes: [], writeError: null, afterWrite: null, messages: new Map() }));

vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) } }));
vi.mock("../verseArch/verseModel.js", () => ({
  sendRoomMessage: vi.fn(async (args) => {
    mocks.writes.push(args);
    if (mocks.writeError) { const e = mocks.writeError; mocks.afterWrite?.(); throw e; }
    const row = { id: MESSAGE, verse_type: args.verseType, channel_key: args.channelKey, room_id: null, channel_id: null,
      sender_subaccount_id: args.senderSubAccId, content: args.content, reply_to_message_id: args.replyToId, created_at: "2026-11-01T10:00:00.000Z" };
    mocks.messages.set(MESSAGE, row);
    return row;
  }),
  getVerseChatMessageForMutation: vi.fn(async ({ messageId }) => mocks.messages.get(messageId) || null),
}));
vi.mock("../verseArch/shared/verseContentSubstrate.js", () => ({
  fetchSubAccountUserForRequest: vi.fn(async () => ({ id: 501, user_id: 30, acc_settings: {} })),
  fetchSelfVerseFeedPool: vi.fn(), verseIsPredefined: vi.fn(), fetchAuthorizedSelfVersePost: vi.fn(), resolveSelfVersePostVerseId: vi.fn(),
}));
vi.mock("../moderationArch/moderationHooks.js", () => ({
  moderateVerseChatMessage: vi.fn(async () => ({})), moderateVerseDm: vi.fn(), moderateVerseIdentityField: vi.fn(),
  invalidateVerseInternalModerationCache: vi.fn(), filterVerseDmMessages: vi.fn(async (x) => x), filterVerseChatMessages: vi.fn(async (x) => x),
  filterComments: vi.fn(async (x) => x), filterSinglePost: vi.fn(async (x) => x), moderateComment: vi.fn(), moderateVerseProfile: vi.fn(async () => ({})),
}));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const service = await import("../verseArch/verseService.js");
const op = await import("../verseArch/chat/roomOperation.js");
const gate = await import("../middlewares/textScreeningGate.js");
const CONTRACT_URL = new URL("../../docs/reports/platform-sweep-2026-10/server/contracts/cs6-room-retry-contract.json", import.meta.url);
const contract = JSON.parse(fs.readFileSync(CONTRACT_URL, "utf8"));

let cancelAnswer = null;
function freshTables(seed = {}) {
  mocks.messages = new Map(); mocks.writeError = null; mocks.afterWrite = null; mocks.writes = [];
  mocks.memory = createMemoryTables({ verse_chat_operation_receipts: [], verse_chat_operation_tombstones: [], media_admissions: [], held_texts: [], ...seed }, {
    rpc: { cancel_verse_chat_operation_v1: async () => { if (cancelAnswer instanceof Error) throw cancelAnswer; return [cancelAnswer]; } },
  });
}
function response() {
  const res = { statusCode: 200, headers: {}, body: undefined };
  res.status = (code) => { res.statusCode = code; return res; };
  res.set = (k, v) => { res.headers[k] = v; return res; };
  res.setHeader = res.set;
  res.json = (payload) => { res.body = payload; return res; };
  return res;
}
const request = ({ key = KEY, body = {}, files = [] } = {}) => {
  const headers = key ? { "idempotency-key": key } : {};
  return { verseCtx: { userId: 30, verseType: "anime", verseId: null }, user: { id: 30 },
    body: { verseType: "anime", channelKey: "general", content: "[sweep-test] hello", ...body }, files, headers,
    get(name) { return headers[String(name).toLowerCase()]; }, query: {}, params: {} };
};
async function send(args) { const res = response(); await service.sendChatMessage(request(args), res); return res; }
async function status(id = KEY) { const res = response(); await service.getRoomOperationStatus({ user: { id: 30 }, params: { operationId: id } }, res); return res; }
async function cancel(id = KEY) { const res = response(); await service.cancelRoomOperationRequest({ user: { id: 30 }, params: { operationId: id } }, res); return res; }
const view = (res) => ({ status: res.statusCode, body: res.body && JSON.parse(JSON.stringify(res.body, (k, v) => (k === "traceId" ? undefined : v))) });
async function receiptFor(args = {}, { createdAt = new Date(NOW).toISOString(), replaces = null } = {}) {
  const operation = await op.requestRoomOperation(request(args), 30);
  return { user_id: 30, operation_id: operation.id, request_hash: operation.requestHash, message_id: MESSAGE, replaces_message_id: replaces, created_at: createdAt };
}

beforeEach(() => {
  mocks.writes = []; mocks.writeError = null; mocks.afterWrite = null; mocks.messages = new Map(); cancelAnswer = null;
  freshTables();
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW);
});

// The contract's response examples, each produced by the handlers above.
async function scenarios() {
  const out = {};
  freshTables(); out.unkeyedSend = view(await send({ key: null }));
  freshTables(); out.keyedSend = view(await send());
  freshTables(); mocks.messages.set(MESSAGE, { id: MESSAGE, verse_type: "anime", channel_key: "general", room_id: null, channel_id: null, sender_subaccount_id: 501, content: "[sweep-test] hello", created_at: "2026-11-01T10:00:00.000Z" });
  mocks.memory.tables.verse_chat_operation_receipts.push(await receiptFor());
  out.replayed = view(await send());
  out.idempotencyConflict = view(await send({ body: { content: "[sweep-test] different" } }));
  freshTables(); mocks.memory.tables.verse_chat_operation_receipts.push(await receiptFor({}, { createdAt: new Date(NOW - 31 * 24 * 3600_000).toISOString() }));
  out.operationExpired = view(await send());
  freshTables(); mocks.memory.tables.verse_chat_operation_receipts.push(await receiptFor());
  out.committedUnavailable = view(await send());
  freshTables(); out.replacementWithoutKey = view(await send({ key: null, body: { replacesMessageId: ORIGINAL } }));
  freshTables(); out.invalidKey = view(await send({ key: "not-a-uuid" }));
  for (const [name, code, message] of [["replacementExists", "RMS11", "replacement_exists"], ["originalNotFailed", "RMS11", "replacement_original_not_failed"],
    ["originalRemoved", "RMS11", "replacement_original_removed"], ["originalNotOwned", "RMS11", "replacement_original_not_owned"],
    ["originalUnavailable", "RMS11", "replacement_original_unavailable"], ["targetMismatch", "RMS11", "replacement_target_mismatch"],
    ["operationCancelled", "RMS10", "operation_cancelled"]]) {
    freshTables(); mocks.writeError = Object.assign(new Error(message), { code });
    out[name] = view(await send({ body: { replacesMessageId: ORIGINAL } }));
  }
  freshTables(); mocks.writeError = Object.assign(new Error('duplicate key value violates unique constraint "verse_chat_operation_receipts_replaces_key"'), { code: "23505" });
  out.replacementKeyBackstop = view(await send({ body: { replacesMessageId: ORIGINAL } }));
  // A concurrent first send of the same operation committed: the insert hits the receipt key, then replays it.
  freshTables(); mocks.writeError = Object.assign(new Error('duplicate key value violates unique constraint "verse_chat_operation_receipts_pkey"'), { code: "23505" });
  const raced = await receiptFor();
  mocks.afterWrite = () => { mocks.memory.tables.verse_chat_operation_receipts.push(raced); mocks.messages.set(MESSAGE, { id: MESSAGE, verse_type: "anime", channel_key: "general", room_id: null, channel_id: null, sender_subaccount_id: 501, content: "[sweep-test] hello", created_at: "2026-11-01T10:00:00.000Z" }); };
  out.concurrentSameOperationReplayed = view(await send());
  // Status reads.
  freshTables(); mocks.messages.set(MESSAGE, { id: MESSAGE, verse_type: "anime", channel_key: "general", room_id: null, channel_id: null, sender_subaccount_id: 501, content: "[sweep-test] hello", created_at: "2026-11-01T10:00:00.000Z" });
  mocks.memory.tables.media_admissions.push({ subject_type: "verse_chat_message", subject_id: MESSAGE, state: "checking", admitted_at: "2026-11-01T10:00:00.000Z" });
  mocks.memory.tables.verse_chat_operation_receipts.push(await receiptFor({ body: { replacesMessageId: ORIGINAL } }, { replaces: ORIGINAL }));
  out.statusCommitted = view(await status());
  freshTables(); mocks.memory.tables.verse_chat_operation_receipts.push(await receiptFor());
  out.statusCommittedUnavailable = view(await status());
  freshTables(); mocks.memory.tables.verse_chat_operation_receipts.push(await receiptFor({}, { createdAt: new Date(NOW - 31 * 24 * 3600_000).toISOString() }));
  out.statusExpired = view(await status());
  freshTables({ verse_chat_operation_tombstones: [{ user_id: 30, operation_id: KEY, cancelled_at: "2026-11-01T09:59:00.000Z", reason: "client_cancelled" }] });
  out.statusCancelled = view(await status());
  const heldRow = (state) => ({ id: "4e2a9c10-7b3d-4f51-8e6a-0c9d2b7f1a35", user_id: 30, surface: "verse_chat", kind: "create", target_type: "verse_channel", target_id: "general",
    operation_scope: op.ROOM_OPERATION_HELD_SCOPE, operation_key: KEY, target_context: { verseType: "anime" }, held_fields: { held: ["content"], notApplied: [] }, state,
    created_at: "2026-11-01T09:58:00.000Z", expires_at: "2026-11-08T09:58:00.000Z", decided_at: state === "held" ? null : "2026-11-01T09:59:00.000Z", decision_detail: null, release_in_doubt_at: null });
  freshTables({ held_texts: [heldRow("held")] }); out.statusHeld = view(await status());
  freshTables({ held_texts: [heldRow("refused")] }); out.statusHeldRefused = view(await status());
  freshTables(); out.statusNotFound = view(await status());
  out.statusInvalid = view(await status("nope"));
  freshTables({}); mocks.memory = createMemoryTables({}, {}); // no receipt table: the read fails closed
  mocks.memory.client.from = () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: "57014", message: "timeout" } }) }) }) }) });
  out.statusUnavailable = view(await status());
  // Cancel.
  freshTables(); cancelAnswer = { state: "committed", message_id: MESSAGE, cancelled_at: null }; out.cancelCommitted = view(await cancel());
  freshTables(); cancelAnswer = { state: "cancelled", message_id: null, cancelled_at: "2026-11-01T10:00:00.000Z" }; out.cancelCancelled = view(await cancel());
  freshTables(); cancelAnswer = Object.assign(new Error("db"), { code: "57014" }); out.cancelUnavailable = view(await cancel());
  return out;
}

describe("CS6-ROOM-RETRY API", () => {
  test("the contract's examples are exactly what the handlers answer (UPDATE_CONTRACT_FIXTURES=1 rewrites them)", async () => {
    const produced = await scenarios();
    if (process.env.UPDATE_CONTRACT_FIXTURES === "1") {
      fs.writeFileSync(CONTRACT_URL, `${JSON.stringify({ ...contract, examples: produced }, null, 2)}\n`);
      return;
    }
    expect(contract.version).toBe(op.ROOM_OPERATION_CONTRACT);
    expect(Object.keys(contract.examples)).toEqual(Object.keys(produced));
    for (const [name, value] of Object.entries(produced)) expect(contract.examples[name], name).toEqual(value);
  });

  test("an unkeyed send writes exactly today's columns and answers without an operation", async () => {
    const res = await send({ key: null });
    expect(res.statusCode).toBe(200);
    expect(mocks.writes[0].operationColumns).toEqual({});
    expect(res.body.operation).toBeUndefined();
  });

  test("a keyed send passes the operation id, its keyed fingerprint and no replacement to the writer", async () => {
    const res = await send();
    expect(res.statusCode).toBe(200);
    const cols = mocks.writes[0].operationColumns;
    expect(cols.client_operation_id).toBe(KEY);
    expect(cols.client_request_hash).toMatch(/^vfy\./);
    expect(cols.replaces_message_id).toBeNull();
    expect(res.body.operation).toEqual({ kind: "verse_chat_message", id: KEY, replayed: false, replacesMessageId: null });
  });

  test("a replay answers from the receipt: no write, the same message, replayed true", async () => {
    mocks.messages.set(MESSAGE, { id: MESSAGE, verse_type: "anime", channel_key: "general", room_id: null, channel_id: null, sender_subaccount_id: 501, content: "[sweep-test] hello", created_at: "2026-11-01T10:00:00.000Z" });
    mocks.memory.tables.verse_chat_operation_receipts.push(await receiptFor());
    const res = await send();
    expect(res.statusCode).toBe(200);
    expect(mocks.writes).toHaveLength(0);
    expect(res.body.message.id).toBe(MESSAGE);
    expect(res.body.operation.replayed).toBe(true);
    expect(res.body.routing.source).toBe("operation_receipt");
  });

  test("the fingerprint covers the body and each file's exact bytes; replacesMessageId needs a key", async () => {
    const base = await op.requestRoomOperation(request(), 30);
    expect((await op.requestRoomOperation(request(), 30)).requestHash).toBe(base.requestHash);
    expect((await op.requestRoomOperation(request({ body: { content: "[sweep-test] other" } }), 30)).requestHash).not.toBe(base.requestHash);
    const fileA = { originalname: "a.png", mimetype: "image/png", buffer: Buffer.from([1, 2, 3]) };
    const fileB = { ...fileA, buffer: Buffer.from([1, 2, 4]) };
    expect((await op.requestRoomOperation(request({ files: [fileA] }), 30)).requestHash).not.toBe((await op.requestRoomOperation(request({ files: [fileB] }), 30)).requestHash);
    await expect(op.requestRoomOperation(request({ key: null, body: { replacesMessageId: ORIGINAL } }), 30)).rejects.toMatchObject({ code: "replacement_requires_operation", status: 400 });
    expect(await op.requestRoomOperation(request({ key: null }), 30)).toBeNull();
  });

  test("every database refusal is definite and maps to its code; an unknown error is not one of ours", () => {
    expect(op.roomOperationError({ code: "RMS11", message: "replacement_exists" })).toMatchObject({ status: 409, body: { code: "replacement_exists" } });
    expect(op.roomOperationError({ code: "RMS11", message: "replacement_original_not_owned" }).status).toBe(403);
    expect(op.roomOperationError({ code: "RMS11", message: "replacement_original_unavailable" }).status).toBe(404);
    expect(op.roomOperationError({ code: "RMS10", message: "operation_cancelled" }).status).toBe(409);
    expect(op.roomOperationError({ code: "RMS12", message: "replacement_requires_operation" }).status).toBe(400);
    expect(op.roomOperationError({ code: "RMS12", message: "operation_sender_unknown" }).body.code).toBe("invalid_operation_identity");
    expect(op.roomOperationError({ code: "RMS11", message: "operation_decided" }).body.code).toBe("operation_decided");
    expect(op.roomOperationError({ code: "23503", message: "fk" })).toBeNull();
    expect(op.isReceiptReplayConflict({ code: "23505", message: 'duplicate key value violates unique constraint "verse_chat_operation_receipts_pkey"' })).toBe(true);
    expect(op.isReceiptReplayConflict({ code: "23505", message: 'duplicate key value violates unique constraint "verse_chat_messages_pkey"' })).toBe(false);
    expect(op.isReplacementKeyConflict({ code: "23505", details: "Key (replaces_message_id)=(x) already exists.", message: 'violates "verse_chat_operation_receipts_replaces_key"' })).toBe(true);
  });

  test("the gate resolves a committed receipt first, and only when the request carries a key", async () => {
    const probe = gate.verseChatOperationReceipt({ db: () => mocks.memory.client });
    expect(probe.receiptName).toBe("verse_chat_operation_receipts");
    expect(await probe({ headers: {}, get: () => undefined, user: { id: 30 } })).toBe(false);
    mocks.memory.tables.verse_chat_operation_receipts.push(await receiptFor());
    expect(await probe({ headers: { "idempotency-key": KEY }, get: () => KEY, user: { id: 30 } })).toBe(true);
    const src = fs.readFileSync(new URL("../verseArch/verseController.js", import.meta.url), "utf8");
    expect(src).toMatch(/router\.post\("\/chat\/send",[^\n]*screenTextBeforeWrite\("verse_chat", \["content"\], \{ existingOperation: verseChatOperationReceipt\(\) \}\)/);
    expect(src).toMatch(/router\.get\("\/chat\/operations\/:operationId", requireAuth, rateLimit\("vchat-op", 60, 120\), verseService\.getRoomOperationStatus\)/);
    expect(src).toMatch(/router\.post\("\/chat\/operations\/:operationId\/cancel", requireAuth, rateLimit\("vchat-op", 60, 120\), verseService\.cancelRoomOperationRequest\)/);
  });

  test("a cancel of a held operation also withdraws its held copy (the tombstone already refuses its write)", async () => {
    freshTables({ held_texts: [{ id: "4e2a9c10-7b3d-4f51-8e6a-0c9d2b7f1a35", user_id: 30, surface: "verse_chat", state: "held", operation_scope: op.ROOM_OPERATION_HELD_SCOPE,
      operation_key: KEY, created_at: "2026-11-01T09:58:00.000Z", expires_at: "2026-11-08T09:58:00.000Z", target_type: "verse_channel", target_id: "general" }] });
    cancelAnswer = { state: "cancelled", message_id: null, cancelled_at: "2026-11-01T10:00:00.000Z" };
    const res = await cancel();
    expect({ status: res.statusCode, body: res.body }).toMatchObject({ status: 200, body: { state: "cancelled" } });
    expect(mocks.memory.tables.held_texts[0].state).toBe("withdrawn");
  });

  test("the retention job prunes room receipts and tombstones older than 30 days and skips a database without 22", async () => {
    const { cleanupReliableActionReceipts } = await import("../roraArch/services/mobileRetentionService.js");
    const old = new Date(NOW - 31 * 24 * 3600_000).toISOString();
    const memory = createMemoryTables({ client_operation_receipts: [], verse_chat_operation_receipts: [
      { user_id: 30, operation_id: KEY, created_at: old }, { user_id: 30, operation_id: ORIGINAL, created_at: new Date(NOW).toISOString() }],
    verse_chat_operation_tombstones: [{ user_id: 30, operation_id: MESSAGE, cancelled_at: old }] }, { rpc: { expire_verse_dm_operations_v1: async () => 0 } });
    const out = await cleanupReliableActionReceipts({ db: memory.client, now: NOW });
    expect(out.roomExpired).toBe(2);
    expect(memory.tables.verse_chat_operation_receipts.map((r) => r.operation_id)).toEqual([ORIGINAL]);
    const missing = createMemoryTables({ client_operation_receipts: [] }, { rpc: { expire_verse_dm_operations_v1: async () => 0 },
      failures: { verse_chat_operation_receipts: { code: "42P01", message: "missing" }, verse_chat_operation_tombstones: { code: "42P01", message: "missing" } } });
    expect(await cleanupReliableActionReceipts({ db: missing.client, now: NOW })).toEqual({ completed: 0, nativeExpired: 0 });
  });
});
