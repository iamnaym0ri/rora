// PS-FUNC-API-066 (composer-stage-2026-11-01.1): the native room send consumes a file staged on attach, through the
// REAL verseService.sendChatMessage over in-memory tables (the cs6RoomRetry harness). The stage itself is doubled
// at resolveComposerMedia (its own rules are proven in composerStagedMedia.test.mjs); everything after it (the
// message admission, the keyed receipt, the write) is real.
import { beforeEach, describe, expect, test, vi } from "vitest";
import { generateKeyMaterial } from "../shared/protectedData.js";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
process.env.RORA_VERIFIER_KEY_ACTIVE = "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= generateKeyMaterial();

const MESSAGE = "9b0e4c71-2f5a-4e8d-b3c6-1d7a9f2e5c40";
const KEY = "6f1c2b9e-4d3a-4f6b-9c1e-2a7d5b8e0f13";
const OP = "1d2c3b4a-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const NOW = Date.parse("2026-11-01T10:00:00.000Z");
const SOURCE = { name: "[sweep-test] square.png", type: "image/png", size: 1601, sha256: "a".repeat(64) };
const STAGED = { slot: 0, source: SOURCE, publicUrl: "https://api.invalid/media/owned/00000000-0000-4000-8000-0000000000a1",
  bucket: "rora-media", objectKey: "verse/anime/chat/staged-v1/30/00000000-0000-4000-8000-0000000000a1.png",
  mediaId: "00000000-0000-4000-8000-0000000000a1", sha256: "b".repeat(64), mime: "image/png", bytes: 1500, mediaClass: "image" };
const mocks = vi.hoisted(() => ({ memory: null, writes: [], messages: new Map(), resolveCalls: [], resolveError: null, writeError: null, afterWrite: null }));

vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) } }));
vi.mock("../verseArch/verseModel.js", () => ({
  sendRoomMessage: vi.fn(async (args) => {
    mocks.writes.push(args);
    if (mocks.writeError) { const e = mocks.writeError; await mocks.afterWrite?.(); throw e; }
    const row = { id: MESSAGE, verse_type: args.verseType, channel_key: args.channelKey, room_id: null, channel_id: null,
      sender_subaccount_id: args.senderSubAccId, content: args.content, media_url: args.mediaUrl, created_at: "2026-11-01T10:00:00.000Z" };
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
vi.mock("../verseArch/shared/verseMediaAdmission.js", async (importOriginal) => ({
  ...(await importOriginal()),
  assertVerseMediaAdmissionReady: vi.fn(async () => "enforce"),
  activePolicyVersionId: vi.fn(async () => "11111111-2222-4333-8444-555555555555"),
}));
vi.mock("../shared/mediaWorkerDispatch.js", () => ({ requestMediaWorkerDispatch: vi.fn() }));
vi.mock("../roraArch/services/mediaReleaseDrainer.js", () => ({ noteMediaAdmissionPending: vi.fn(), registerReleaseEffect: vi.fn(), wakeMediaReleaseDrainer: vi.fn() }));
vi.mock("../shared/mediaUpload.js", () => ({ uploadToBucket: vi.fn(async () => { throw new Error("no multipart upload in a staged send"); }) }));
vi.mock("../shared/composerStagedMedia.js", async (importOriginal) => ({
  ...(await importOriginal()),
  resolveComposerMedia: vi.fn(async (args) => {
    mocks.resolveCalls.push(args);
    if (mocks.resolveError) throw mocks.resolveError;
    return [STAGED];
  }),
}));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const service = await import("../verseArch/verseService.js");
const op = await import("../verseArch/chat/roomOperation.js");
const { mediaError } = await import("../shared/mediaErrors.js");
const { uploadToBucket } = await import("../shared/mediaUpload.js");

const stagedMedia = (operationId = OP) => ({ operationId, items: [{ slot: 0, source: SOURCE }] });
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
    body: { verseType: "anime", channelKey: "general", content: "[sweep-test] staged", ...body }, files, headers,
    get(name) { return headers[String(name).toLowerCase()]; }, query: {}, params: {} };
};
async function send(args) { const res = response(); await service.sendChatMessage(request(args), res); return res; }

beforeEach(() => {
  mocks.writes = []; mocks.messages = new Map(); mocks.resolveCalls = []; mocks.resolveError = null; mocks.writeError = null; mocks.afterWrite = null;
  mocks.memory = createMemoryTables({ verse_chat_operation_receipts: [], verse_chat_operation_tombstones: [], media_admissions: [], held_texts: [] });
  vi.mocked(uploadToBucket).mockClear();
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW);
});

describe("PS-FUNC-API-066: a native room send consumes the staged file by reference", () => {
  test("a keyed staged send writes the stage's object with its admission; nothing is uploaded again", async () => {
    const res = await send({ body: { stagedMedia: stagedMedia() } });
    expect(res.statusCode).toBe(200);
    expect(uploadToBucket).not.toHaveBeenCalled();
    expect(mocks.resolveCalls).toHaveLength(1);
    expect(mocks.resolveCalls[0]).toMatchObject({ kind: "verse_room", userId: 30, scope: { verseType: "anime" },
      stagedMedia: { operationId: OP, items: [{ slot: 0, source: SOURCE }] } });
    const [write] = mocks.writes;
    expect(write.mediaUrl).toBe(STAGED.publicUrl);
    expect(write.mediaStorageBucket).toBe("rora-media");
    expect(write.mediaStorageObjectKey).toBe(STAGED.objectKey);
    expect(write.mediaAdmission.objects).toEqual([expect.objectContaining({ objectId: STAGED.mediaId, objectKey: STAGED.objectKey, sha256: STAGED.sha256, class: "image" })]);
    expect(write.operationColumns.client_operation_id).toBe(KEY);
  });
  test("a staged file with no text is still a message (never 'Missing content')", async () => {
    const res = await send({ body: { content: "", stagedMedia: stagedMedia() } });
    expect(res.statusCode).toBe(200);
    expect(mocks.writes).toHaveLength(1);
    expect(mocks.writes[0].content).toBe("[attachment]");
  });
  test("files and stagedMedia together are refused before anything is written or resolved", async () => {
    const file = { originalname: "x.png", mimetype: "image/png", size: 4, buffer: Buffer.from("x") };
    const res = await send({ body: { stagedMedia: stagedMedia() }, files: [file] });
    expect(res.statusCode).toBe(400);
    expect(res.body.code).toBe("staged_media_mixed");
    expect(mocks.writes).toHaveLength(0);
    expect(mocks.resolveCalls).toHaveLength(0);
  });
  test("a malformed stagedMedia is refused (400), never ignored", async () => {
    const res = await send({ body: { stagedMedia: { operationId: "not-a-uuid", items: [{ slot: 0, source: SOURCE }] } } });
    expect(res.statusCode).toBe(400);
    expect(res.body.code).toBe("invalid_attachment_source");
    expect(mocks.writes).toHaveLength(0);
  });
  test("an expired or missing stage answers its typed error and writes nothing", async () => {
    mocks.resolveError = mediaError("media_upload_expired");
    const res = await send({ body: { stagedMedia: stagedMedia() } });
    expect(res.statusCode).toBe(410);
    expect(res.body.code).toBe("media_upload_expired");
    expect(mocks.writes).toHaveLength(0);
  });
  test("a committed keyed send replays its receipt without reading any stage", async () => {
    const first = await send({ body: { stagedMedia: stagedMedia() } });
    expect(first.statusCode).toBe(200);
    const operation = await op.requestRoomOperation(request({ body: { stagedMedia: stagedMedia() } }), 30);
    mocks.memory.tables.verse_chat_operation_receipts.push({ user_id: 30, operation_id: operation.id, request_hash: operation.requestHash,
      message_id: MESSAGE, replaces_message_id: null, created_at: new Date(NOW).toISOString() });
    mocks.resolveCalls = []; mocks.writes = [];
    const replay = await send({ body: { stagedMedia: stagedMedia() } });
    expect(replay.statusCode).toBe(200);
    expect(replay.body.operation?.replayed).toBe(true);
    expect(mocks.resolveCalls).toHaveLength(0);
    expect(mocks.writes).toHaveLength(0);
  });
  test("stagedMedia is part of a keyed send's identity: other staged media under the same key is a different request", async () => {
    const a = await op.requestRoomOperation(request({ body: { stagedMedia: stagedMedia() } }), 30);
    const b = await op.requestRoomOperation(request({ body: { stagedMedia: stagedMedia("2d3c4b5a-6e7f-4a8b-9c0d-1e2f3a4b5c6d") } }), 30);
    const c = await op.requestRoomOperation(request({ body: { stagedMedia: stagedMedia() } }), 30);
    expect(a.requestHash).not.toBe(b.requestHash);
    expect(a.requestHash).toBe(c.requestHash);
  });
  test("an unstaged text send is unchanged (no stage read)", async () => {
    const res = await send({ key: null });
    expect(res.statusCode).toBe(200);
    expect(mocks.resolveCalls).toHaveLength(0);
    expect(mocks.writes[0].mediaUrl).toBeNull();
  });
  // PS-FUNC-API-728 (migration 26): the insert refuses a stage another parent consumed (two sends raced on one stage).
  const consumed = () => Object.assign(new Error("media_upload_already_used"), { code: "P0001" });
  test("728: an unkeyed send refused by the database answers the definite 409 (stage again); nothing is reported sent", async () => {
    mocks.writeError = consumed();
    const res = await send({ key: null, body: { stagedMedia: stagedMedia() } });
    expect(res.statusCode).toBe(409);
    expect(res.body.code).toBe("media_upload_key_conflict");
  });
  test("728: a keyed send whose own original committed meanwhile (same key raced) replays that receipt, never a 409", async () => {
    mocks.writeError = consumed();
    mocks.afterWrite = async () => {
      const operation = await op.requestRoomOperation(request({ body: { stagedMedia: stagedMedia() } }), 30);
      mocks.messages.set(MESSAGE, { id: MESSAGE, verse_type: "anime", channel_key: "general", room_id: null, channel_id: null, sender_subaccount_id: 501,
        content: "[sweep-test] staged", created_at: "2026-11-01T10:00:00.000Z" });
      mocks.memory.tables.verse_chat_operation_receipts.push({ user_id: 30, operation_id: operation.id, request_hash: operation.requestHash,
        message_id: MESSAGE, replaces_message_id: null, created_at: new Date(NOW).toISOString() });
    };
    const res = await send({ body: { stagedMedia: stagedMedia() } });
    expect(res.statusCode).toBe(200);
    expect(res.body.operation?.replayed).toBe(true);
  });
  test("728: a keyed send with no receipt (the stage went to another send) answers the definite 409", async () => {
    mocks.writeError = consumed();
    const res = await send({ body: { stagedMedia: stagedMedia() } });
    expect(res.statusCode).toBe(409);
    expect(res.body.code).toBe("media_upload_key_conflict");
  });
});

