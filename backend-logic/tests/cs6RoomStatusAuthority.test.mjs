// PLATFORM-SWEEP release 2.2, review R3 (PS-SEC-API-725; contract cs6-room-retry-2026-11-01.3): the status read
// of a keyed room send returns the message's content ONLY after the same current read checks as an ordinary room
// read (room/channel authority with the reader's current persona, or the predefined Verse persona, then the
// moderation filter). Denied: the minimal committed receipt, no content, never "send again". Unknown: 503.
// The REAL getRoomOperationStatus over in-memory tables; the room authority is a controlled stand-in.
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
const mocks = vi.hoisted(() => ({ memory: null, writes: [], writeError: null, afterWrite: null, messages: new Map(), authority: null, sub: null, visible: true,
  realFilter: false, modStates: new Map() }));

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
  fetchSubAccountUserForRequest: vi.fn(async () => mocks.sub),
  fetchSelfVerseFeedPool: vi.fn(), verseIsPredefined: vi.fn(), fetchAuthorizedSelfVersePost: vi.fn(), resolveSelfVersePostVerseId: vi.fn(),
}));
// Review R3 round 2: the REAL read filter over a mocked moderation repository (its redaction is the contract).
vi.mock("../moderationArch/moderation/repository.js", () => ({
  getSubjectModerationMap: vi.fn(async (_type, ids) => new Map(ids.filter((id) => mocks.modStates.has(id)).map((id) => [id, mocks.modStates.get(id)]))),
  getUserReportedSubjectIds: vi.fn(async () => new Set()),
}));
vi.mock("../roraArch/services/contactBoundary.js", () => ({ filterContactContent: vi.fn(async (x) => x) }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ filterLifecycleContent: vi.fn(async (x) => x) }));
vi.mock("../verseArch/services/channelHubChatAuthority.js", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, createChannelHubChatAuthority: () => async (args) => mocks.authority(args) };
});
vi.mock("../moderationArch/moderationHooks.js", () => ({
  moderateVerseChatMessage: vi.fn(async () => ({})), moderateVerseDm: vi.fn(), moderateVerseIdentityField: vi.fn(),
  invalidateVerseInternalModerationCache: vi.fn(), filterVerseDmMessages: vi.fn(async (x) => x), filterVerseChatMessages: vi.fn(async (x, viewer) => {
    if (mocks.realFilter) return (await import("../moderationArch/moderation/readFilter.js")).filterContentList(x, { subjectType: "verse_chat_message", viewerUserId: viewer });
    return mocks.visible ? x : [];
  }),
  filterComments: vi.fn(async (x) => x), filterSinglePost: vi.fn(async (x) => x), moderateComment: vi.fn(), moderateVerseProfile: vi.fn(async () => ({})),
}));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const service = await import("../verseArch/verseService.js");
const op = await import("../verseArch/chat/roomOperation.js");
const { ChannelHubChatAuthorityError } = await import("../verseArch/services/channelHubChatAuthority.js");

function response() {
  const res = { statusCode: 200, headers: {}, body: undefined };
  res.status = (code) => { res.statusCode = code; return res; };
  res.set = (k, v) => { res.headers[k] = v; return res; };
  res.setHeader = res.set;
  res.json = (payload) => { res.body = payload; return res; };
  return res;
}
const request = () => {
  const headers = { "idempotency-key": KEY };
  return { verseCtx: { userId: 30, verseType: "anime", verseId: null }, user: { id: 30 },
    body: { verseType: "anime", channelKey: "general", content: "[sweep-test] private" }, files: [], headers,
    get(name) { return headers[String(name).toLowerCase()]; }, query: {}, params: {} };
};
async function status() { const res = response(); await service.getRoomOperationStatus({ user: { id: 30 }, params: { operationId: KEY } }, res); return res; }
const PREDEFINED = { id: MESSAGE, verse_type: "anime", channel_key: "general", room_id: null, channel_id: null, sender_subaccount_id: 501, content: "[sweep-test] private", created_at: "2026-11-01T10:00:00.000Z" };
const ROOM = { ...PREDEFINED, room_id: 61, channel_id: 71 };

async function seed(row) {
  mocks.messages = new Map([[MESSAGE, row]]);
  const operation = await op.requestRoomOperation(request(), 30);
  mocks.memory = createMemoryTables({
    verse_chat_operation_receipts: [{ user_id: 30, operation_id: operation.id, request_hash: operation.requestHash, message_id: MESSAGE, replaces_message_id: null, created_at: new Date(NOW).toISOString() }],
    verse_chat_operation_tombstones: [], media_admissions: [], held_texts: [], verse_chat_rooms: [{ id: 61, verse_id: 140 }],
  });
}
const deny = (code, status) => () => { throw new ChannelHubChatAuthorityError(code, status, "denied"); };
const noContent = (res) => {
  expect(res.body).toEqual({ code: "operation_committed_unavailable", committed: true, operationId: KEY });
  expect(JSON.stringify(res.body)).not.toContain("private");
};

beforeEach(() => {
  mocks.sub = { id: 501, user_id: 30, acc_settings: {} };
  mocks.visible = true; mocks.realFilter = false; mocks.modStates = new Map();
  mocks.authority = async () => ({ verseId: 140, room: { id: 61 }, channel: { id: 71 }, membership: { subaccount_id: 501 } });
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW);
});

describe("room operation status: content only with current read authority (review R3)", () => {
  test("control: the owner with current access reads their committed message (predefined Verse and room/channel)", async () => {
    await seed(PREDEFINED);
    let res = await status();
    expect(res.statusCode).toBe(200); expect(res.body.result.message.content).toBe("[sweep-test] private");
    await seed(ROOM);
    let seen = null;
    mocks.authority = async (args) => { seen = args; return { verseId: 140, room: { id: 61 }, channel: { id: 71 }, membership: { subaccount_id: 501 } }; };
    res = await status();
    expect(res.statusCode).toBe(200);
    expect(seen).toMatchObject({ requestVerseId: 140, actorUserId: 30, roomId: 61, channelId: 71, action: "read", requireChannel: true });
  });

  test("left or kicked (membership refused), closed channel, and a private room the reader lost: committed, no content", async () => {
    for (const authority of [deny("CHAT_ACCESS_DENIED", 403), deny("CHAT_TARGET_UNAVAILABLE", 404), deny("CHANNEL_CLOSED", 403)]) {
      await seed(ROOM);
      mocks.authority = authority;
      const res = await status();
      expect(res.statusCode).toBe(410); noContent(res);
    }
  });

  test("wrong persona: the reader's current persona is not the message's (room and predefined)", async () => {
    await seed(ROOM);
    mocks.authority = async () => ({ verseId: 140, room: { id: 61 }, channel: { id: 71 }, membership: { subaccount_id: 777 } });
    let res = await status(); expect(res.statusCode).toBe(410); noContent(res);
    await seed(PREDEFINED);
    mocks.sub = { id: 777, user_id: 30 };
    res = await status(); expect(res.statusCode).toBe(410); noContent(res);
    mocks.sub = null;
    res = await status(); expect(res.statusCode).toBe(410); noContent(res);
  });

  test("a removed or quarantined message (the moderation read filter hides it): committed, no content", async () => {
    for (const row of [PREDEFINED, ROOM]) {
      await seed(row);
      mocks.visible = false;
      const res = await status(); expect(res.statusCode).toBe(410); noContent(res);
      mocks.visible = true;
    }
  });

  test("authority that cannot answer is unknown (503, retry the status), never content and never 'not found'", async () => {
    await seed(ROOM);
    mocks.authority = deny("CHAT_AUTHORITY_UNAVAILABLE", 503);
    const res = await status();
    expect(res.statusCode).toBe(503); expect(res.body).toEqual({ code: "operation_status_unavailable" });
    expect(res.headers["Retry-After"]).toBe("3");
  });
});

const RAW_TEXT = "[sweep-test] private";
const modState = (over) => ({ subject_type: "verse_chat_message", subject_id: MESSAGE, owner_user_id: 30, visibility_state: "visible",
  decision_state: "none", reason_codes: [], metadata: {}, ...over });

describe("room operation status keeps the moderation read filter's projection (review R3, round 2)", () => {
  beforeEach(() => { mocks.realFilter = true; });

  test("a removed message: the owner gets the filter's redacted removed_notice, never the original text", async () => {
    await seed(PREDEFINED);
    mocks.modStates.set(MESSAGE, modState({ visibility_state: "removed", decision_state: "actioned", reason_codes: ["spam"] }));
    const res = await status();
    expect(res.statusCode).toBe(200);
    expect(res.body.result.message._moderation.viewerVisibility).toBe("removed_notice");
    expect(JSON.stringify(res.body)).not.toContain(RAW_TEXT);
  });

  test("a stripped row (removed content seen by someone the filter does not treat as owner) stays stripped", async () => {
    await seed(PREDEFINED);
    mocks.modStates.set(MESSAGE, modState({ visibility_state: "removed", decision_state: "actioned", owner_user_id: 99 }));
    const res = await status();
    expect(res.statusCode).toBe(200);
    expect(res.body.result.message._moderation.viewerVisibility).toBe("stripped");
    expect(JSON.stringify(res.body)).not.toContain(RAW_TEXT);
  });

  test("the owner's message under review is the under_review_notice the room read gives the owner", async () => {
    await seed(ROOM);
    mocks.modStates.set(MESSAGE, modState({ visibility_state: "quarantined", decision_state: "pending_review" }));
    const res = await status();
    expect(res.statusCode).toBe(200);
    expect(res.body.result.message._moderation.viewerVisibility).toBe("under_review_notice");
  });

  test("normal content is unchanged (no moderation state: full content)", async () => {
    await seed(PREDEFINED);
    const res = await status();
    expect(res.statusCode).toBe(200);
    expect(res.body.result.message.content).toBe(RAW_TEXT);
  });

  test("the in-send replay of the same key after removal also returns the filter's projection, never the original", async () => {
    await seed(PREDEFINED);
    mocks.modStates.set(MESSAGE, modState({ visibility_state: "removed", decision_state: "actioned" }));
    const res = response();
    await service.sendChatMessage(request(), res);
    expect(mocks.writes).toEqual([]);
    expect(JSON.stringify(res.body)).not.toContain(RAW_TEXT);
    expect(res.statusCode).toBe(200);
    expect(res.body.operation).toMatchObject({ replayed: true });
    expect(res.body.message._moderation.viewerVisibility).toBe("removed_notice");
  });
});

