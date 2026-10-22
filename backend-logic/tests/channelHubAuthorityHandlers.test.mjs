/**
 * Channel Hub Phase 4A-S handler integration contracts.
 *
 * Exercises the real verseService handlers over an in-memory verseModel.  The
 * resolver itself has a larger pure matrix in channelHubSecurityAuthorityContract;
 * this suite proves the handler cannot reach read/write model methods before
 * the shared resolver succeeds, and closes read-marker, pin, and access-request
 * semantics at the application boundary.
 */

import { beforeEach, describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL = process.env.SUPABASE_URL || "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || "test_service_role_key_placeholder";

const mocks = vi.hoisted(() => {
  const base = () => ({
    verses: new Map([
      [1, { verse_id: 1, owner_user_id: 10, template_key: "aesthetic_club", status: "active", is_predefined: false }],
      [2, { verse_id: 2, owner_user_id: 20, template_key: "aesthetic_club", status: "active", is_predefined: false }],
    ]),
    rooms: new Map([
      [101, { id: 101, verse_id: 1, name: "main", is_private: false, status: "active" }],
      [102, { id: 102, verse_id: 1, name: "private", is_private: true, status: "active" }],
      [201, { id: 201, verse_id: 2, name: "main", is_private: false, status: "active" }],
    ]),
    channels: new Map([
      [1001, { id: 1001, verse_id: 1, room_id: 101, slug: "general", status: "active", read_policy: "members", write_policy: "members", posting_mode: "free" }],
      [1002, { id: 1002, verse_id: 1, room_id: 101, slug: "owners", status: "active", read_policy: "owner", write_policy: "owner", posting_mode: "announcements" }],
      [1003, { id: 1003, verse_id: 1, room_id: 102, slug: "private", status: "active", read_policy: "members", write_policy: "members", posting_mode: "free" }],
      [2001, { id: 2001, verse_id: 2, room_id: 201, slug: "general", status: "active", read_policy: "members", write_policy: "members", posting_mode: "free" }],
    ]),
    memberships: [
      { id: 1, verse_id: 1, user_id: 10, role: "owner", subaccount_id: 110, status: "active" },
      { id: 2, verse_id: 1, user_id: 11, role: "member", subaccount_id: 111, status: "active" },
      { id: 3, verse_id: 1, user_id: 12, role: "mod", subaccount_id: 112, status: "active" },
      { id: 4, verse_id: 2, user_id: 20, role: "owner", subaccount_id: 220, status: "active" },
      { id: 5, verse_id: 2, user_id: 21, role: "member", subaccount_id: 221, status: "active" },
    ],
    subaccounts: new Map([
      [110, { id: 110, user_id: 10, verse_id: 1 }],
      [111, { id: 111, user_id: 11, verse_id: 1 }],
      [112, { id: 112, user_id: 12, verse_id: 1 }],
      [220, { id: 220, user_id: 20, verse_id: 2 }],
      [221, { id: 221, user_id: 21, verse_id: 2 }],
    ]),
    privateMembers: new Set(["102:11"]),
    messages: new Map([
      ["msg-a", { id: "msg-a", verse_type: "aesthetic_club", channel_key: "1:main:general", room_id: 101, channel_id: 1001 }],
      ["msg-b", { id: "msg-b", verse_type: "aesthetic_club", channel_key: "2:main:general", room_id: 201, channel_id: 2001 }],
      ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", verse_type: "aesthetic_club", channel_key: "1:main:general", room_id: 101, channel_id: 1001 }],
      ["bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", verse_type: "aesthetic_club", channel_key: "2:main:general", room_id: 201, channel_id: 2001 }],
    ]),
    pins: new Map([
      [501, { id: 501, verse_id: 1, channel_id: 1001 }],
      [502, { id: 502, verse_id: 2, channel_id: 2001 }],
    ]),
    requests: new Map([
      [701, { id: 701, verse_id: 1, channel_id: 1002, user_id: 11, status: "pending" }],
      [702, { id: 702, verse_id: 2, channel_id: 2001, user_id: 21, status: "pending" }],
      [703, { id: 703, verse_id: 1, channel_id: 1002, user_id: 11, status: "denied" }],
    ]),
  });

  const state = base();
  function restore() {
    const next = base();
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state, next);
  }

  const model = {
    fetchVerseById: vi.fn(async (id) => state.verses.get(Number(id)) || null),
    getVerseChannelById: vi.fn(async ({ channelId }) => state.channels.get(Number(channelId)) || null),
    getVerseChannelByRoomAndSlug: vi.fn(async ({ roomId, slug }) =>
      [...state.channels.values()].find((row) => Number(row.room_id) === Number(roomId) && row.slug === slug) || null
    ),
    getVerseRoomById: vi.fn(async ({ roomId }) => state.rooms.get(Number(roomId)) || null),
    fetchActiveMembership: vi.fn(async (verseId, userId) =>
      state.memberships.find((row) => Number(row.verse_id) === Number(verseId) && Number(row.user_id) === Number(userId) && row.status === "active") || null
    ),
    isRoomMember: vi.fn(async ({ roomId, userId }) => state.privateMembers.has(`${roomId}:${userId}`)),
    fetchSubAccountById: vi.fn(async ({ subAccId }) => state.subaccounts.get(Number(subAccId)) || null),
    getVerseChatMessageById: vi.fn(async ({ messageId }) => state.messages.get(String(messageId)) || null),
    getRoomMessagesByRoomId: vi.fn(async ({ roomId, channelId }) => [
      { id: `read-${roomId}-${channelId ?? "room"}`, room_id: roomId, channel_id: channelId, sender_subaccount_id: 111 },
      { id: "foreign-sender", room_id: roomId, channel_id: channelId, sender_subaccount_id: 221, sender: { profiledata: { displayName: "foreign" } } },
    ]),
    getLatestRoomMessage: vi.fn(async (row) => ({ id: "latest-1", content: "safe", ...row })),
    getChatPresenceRow: vi.fn(async () => ({ last_seen_at: "2026-07-18T00:00:00.000Z" })),
    countUnreadRoomMessages: vi.fn(async () => 1),
    getActiveChatMembers: vi.fn(async () => [
      { id: 111, versetype: "aesthetic_club", profiledata: { displayName: "member-a" } },
      { id: 221, versetype: "aesthetic_club", profiledata: { displayName: "member-b" } },
    ]),
    listActiveMembershipSubAccIds: vi.fn(async ({ verseId }) =>
      state.memberships
        .filter((row) => Number(row.verse_id) === Number(verseId) && row.status === "active")
        .map((row) => row.subaccount_id)
    ),
    listVerseSubAccountIds: vi.fn(async ({ verseId }) =>
      [...state.subaccounts.values()]
        .filter((row) => Number(row.verse_id) === Number(verseId))
        .map((row) => row.id)
    ),
    sendRoomMessageByRoomId: vi.fn(async (row) => ({ id: "sent-1", ...row })),
    upsertChatPresence: vi.fn(async (row) => ({ ...row, active: true })),
    upsertVerseChannelRead: vi.fn(async (row) => ({ ...row, persisted: true })),
    insertVerseChannelPin: vi.fn(async (row) => ({ id: 599, ...row })),
    deleteVerseChannelPin: vi.fn(async ({ pinId, verseId }) => {
      const pin = state.pins.get(Number(pinId));
      if (!pin || Number(pin.verse_id) !== Number(verseId)) return null;
      state.pins.delete(Number(pinId));
      return pin;
    }),
    // VERSE-B6 C6-CH-GRANT: this harness is a database WITHOUT the grants
    // migration: nobody holds a grant and approval is unavailable (typed 409).
    hasActiveChannelGrant: vi.fn(async () => false),
    approveChannelAccessRequest: vi.fn(async () => {
      throw Object.assign(new Error("access approval unavailable"), { code: "ACCESS_APPROVAL_UNAVAILABLE" });
    }),
    revokeChannelGrant: vi.fn(async () => null),
    insertVerseChannelAccessRequest: vi.fn(async (row) => ({ id: 799, status: "pending", ...row })),
    getVerseChannelAccessRequest: vi.fn(async ({ requestId, verseId }) => {
      const row = state.requests.get(Number(requestId));
      return row && Number(row.verse_id) === Number(verseId) ? row : null;
    }),
    resolveVerseChannelAccessRequest: vi.fn(async ({ requestId, verseId, resolverUserId, status }) => {
      const row = state.requests.get(Number(requestId));
      if (!row || Number(row.verse_id) !== Number(verseId) || row.status !== "pending") return null;
      const next = { ...row, status, resolved_by: resolverUserId };
      state.requests.set(Number(requestId), next);
      return next;
    }),
  };

  return {
    state,
    restore,
    model,
    audit: vi.fn(async () => ({ recorded: true })),
    filterChat: vi.fn(async (rows) => rows),
    moderateChat: vi.fn(async () => ({})),
  };
});

vi.mock("../verseArch/verseModel.js", () => mocks.model);
vi.mock("../verseArch/services/auditService.js", () => ({ recordVerseAuditEvent: mocks.audit }));
vi.mock("../moderationArch/moderationHooks.js", () => ({
  moderateVerseChatMessage: mocks.moderateChat,
  moderateVerseProfile: vi.fn(async () => ({})),
  filterVerseChatMessages: mocks.filterChat,
}));

const service = await import("../verseArch/verseService.js");

function req({ userId, params = {}, query = {}, body = {}, verseCtx = null } = {}) {
  return {
    headers: { "x-request-id": "phase4a-handler-proof" },
    user: userId == null ? null : { id: userId },
    params,
    query,
    body,
    files: [],
    verseCtx,
  };
}

function res() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    locals: {},
    setHeader(name, value) { this.headers[name] = value; },
    set(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
}

async function invoke(handler, request) {
  const response = res();
  await handler(request, response);
  return response;
}

beforeEach(() => {
  mocks.restore();
  vi.clearAllMocks();
});

describe("canonical chat handlers use the shared authority boundary", () => {
  test("legacy numeric-prefixed keys cannot collide with canonical Verse keys", () => {
    expect(service.__test.scopeChatChannelKey({
      verseId: null,
      channelKey: "1:main:general",
      isPredefined: true,
    })).toBe("legacy:1:main:general");
    expect(service.__test.scopeChatChannelKey({
      verseId: 1,
      channelKey: "2:main:general",
      isPredefined: false,
    })).toBe("1:main:general");
  });

  test("same-instance channel read succeeds and preserves channel scope", async () => {
    const response = await invoke(service.getChatMessages, req({
      userId: 11,
      verseCtx: { userId: 11, verseId: 1, verseType: "aesthetic_club" },
      query: { channel_id: "1001", limit: "25" },
    }));
    expect(response.statusCode).toBe(200);
    expect(response.body.routing).toEqual({ room_id: 101, channel_id: 1001, source: "channel_id" });
    expect(response.body.messages).toHaveLength(1);
    expect(response.body.messages[0].sender_subaccount_id).toBe(111);
    expect(mocks.model.getRoomMessagesByRoomId).toHaveBeenCalledWith(expect.objectContaining({
      roomId: 101,
      channelId: 1001,
      roomOnly: false,
      senderSubaccountIds: [110, 111, 112],
    }));
  });

  test("caller Verse ids reach strict parsing before any target lookup", async () => {
    const response = await invoke(service.getChatMessages, req({
      userId: 11,
      query: {
        verseType: "aesthetic_club",
        verseId: "1e0",
        channel_id: "1001",
      },
    }));
    expect(response.statusCode).toBe(400);
    expect(response.body).toMatchObject({
      code: "CHAT_COORDINATE_INVALID",
      error: "Invalid chat coordinates",
    });
    expect(mocks.model.fetchVerseById).not.toHaveBeenCalled();
    expect(mocks.model.getRoomMessagesByRoomId).not.toHaveBeenCalled();
  });

  test("room-only read cannot include child-channel messages", async () => {
    const response = await invoke(service.getChatMessages, req({
      userId: 11,
      verseCtx: { userId: 11, verseId: 1, verseType: "aesthetic_club" },
      query: { room_id: "101" },
    }));
    expect(response.statusCode).toBe(200);
    expect(mocks.model.getRoomMessagesByRoomId).toHaveBeenCalledWith(expect.objectContaining({
      roomId: 101,
      channelId: null,
      roomOnly: true,
    }));
  });

  test("cross-instance channel read is content-minimizing and performs no message read", async () => {
    const response = await invoke(service.getChatMessages, req({
      userId: 11,
      verseCtx: { userId: 11, verseId: 1, verseType: "aesthetic_club" },
      query: { channel_id: "2001" },
    }));
    expect(response.statusCode).toBe(404);
    expect(response.body).toMatchObject({ code: "CHAT_TARGET_UNAVAILABLE", error: "Chat target unavailable" });
    expect(mocks.model.getRoomMessagesByRoomId).not.toHaveBeenCalled();
  });

  test("same-instance write binds the membership subaccount and canonical hierarchy", async () => {
    const response = await invoke(service.sendChatMessage, req({
      userId: 11,
      verseCtx: { userId: 11, verseId: 1, verseType: "aesthetic_club" },
      body: { channel_id: 1001, content: "hello" },
    }));
    expect(response.statusCode).toBe(200);
    expect(mocks.model.sendRoomMessageByRoomId).toHaveBeenCalledWith(expect.objectContaining({
      roomId: 101,
      channelId: 1001,
      senderSubAccId: 111,
      content: "hello",
    }));
  });

  test("cross-instance and reply-swapped writes never reach persistence", async () => {
    const foreign = await invoke(service.sendChatMessage, req({
      userId: 11,
      verseCtx: { userId: 11, verseId: 1, verseType: "aesthetic_club" },
      body: { channel_id: 2001, content: "blocked" },
    }));
    expect(foreign.statusCode).toBe(404);
    expect(mocks.model.sendRoomMessageByRoomId).not.toHaveBeenCalled();

    const replySwap = await invoke(service.sendChatMessage, req({
      userId: 11,
      verseCtx: { userId: 11, verseId: 1, verseType: "aesthetic_club" },
      body: { channel_id: 1001, content: "blocked", replyToId: "msg-b" },
    }));
    expect(replySwap.statusCode).toBe(404);
    expect(mocks.model.sendRoomMessageByRoomId).not.toHaveBeenCalled();
  });

  test("room presence is Verse-bound and a foreign room performs no heartbeat write", async () => {
    const valid = await invoke(service.heartbeatChatPresence, req({
      userId: 11,
      verseCtx: { userId: 11, verseId: 1, verseType: "aesthetic_club" },
      body: { room_id: 101, channelKey: "main" },
    }));
    expect(valid.statusCode).toBe(200);
    expect(mocks.model.upsertChatPresence).toHaveBeenCalledWith({
      verseType: "aesthetic_club",
      channelKey: "1:main",
      subAccId: 111,
    });

    vi.clearAllMocks();
    const foreign = await invoke(service.heartbeatChatPresence, req({
      userId: 11,
      verseCtx: { userId: 11, verseId: 1, verseType: "aesthetic_club" },
      body: { room_id: 201, channelKey: "main" },
    }));
    expect(foreign.statusCode).toBe(404);
    expect(mocks.model.upsertChatPresence).not.toHaveBeenCalled();
  });

  test("canonical summary binds message and unread queries to the resolved hierarchy", async () => {
    const response = await invoke(service.getChatSummary, req({
      userId: 11,
      verseCtx: { userId: 11, verseId: 1, verseType: "aesthetic_club" },
      query: { channel_id: "1001" },
    }));
    expect(response.statusCode).toBe(200);
    expect(mocks.model.getLatestRoomMessage).toHaveBeenCalledWith(expect.objectContaining({
      roomId: 101,
      channelId: 1001,
      roomOnly: false,
      channelKey: "1:main:general",
      senderSubaccountIds: [110, 111, 112],
    }));
    expect(mocks.model.countUnreadRoomMessages).toHaveBeenCalledWith(expect.objectContaining({
      roomId: 101,
      channelId: 1001,
      roomOnly: false,
      senderSubaccountIds: [110, 111, 112],
    }));
  });

  test("canonical summary suppresses an unbound historical sender projection", async () => {
    mocks.model.getLatestRoomMessage.mockResolvedValueOnce({
      id: "foreign-latest",
      sender_subaccount_id: 221,
      content: "must not project",
      sender: { profiledata: { displayName: "foreign" } },
    });
    const response = await invoke(service.getChatSummary, req({
      userId: 11,
      verseCtx: { userId: 11, verseId: 1, verseType: "aesthetic_club" },
      query: { channel_id: "1001" },
    }));
    expect(response.statusCode).toBe(200);
    expect(response.body.summary.latestMessage).toBeNull();
    expect(response.body.summary.latestMessagePreview).toBe("");
  });

  test("canonical active presence omits foreign subaccounts from collided historical rows", async () => {
    const response = await invoke(service.getActiveChatMembers, req({
      userId: 11,
      verseCtx: { userId: 11, verseId: 1, verseType: "aesthetic_club" },
      query: { channel_id: "1001" },
    }));
    expect(response.statusCode).toBe(200);
    expect(response.body.users).toHaveLength(1);
    expect(response.body.users[0].id).toBe(111);
    expect(response.body.users[0].profiledata.displayName).toBe("member-a");
    expect(mocks.model.listActiveMembershipSubAccIds).toHaveBeenCalledWith({ verseId: 1 });
  });
});

describe("D-005 read-marker and pin closure", () => {
  test("read marker is authorized before an idempotent upsert", async () => {
    for (let i = 0; i < 2; i += 1) {
      const response = await invoke(service.markVerseChannelReadHandler, req({
        userId: 11,
        params: { id: "1", channelId: "1001" },
        body: { last_read_at: "2026-07-18T00:00:00.000Z" },
      }));
      expect(response.statusCode).toBe(200);
    }
    expect(mocks.model.upsertVerseChannelRead).toHaveBeenCalledTimes(2);
    expect(mocks.model.upsertVerseChannelRead).toHaveBeenLastCalledWith(expect.objectContaining({
      verseId: 1,
      channelId: 1001,
      userId: 11,
    }));
  });

  test("foreign, nonmember, private outsider, and owner-policy member create no read marker", async () => {
    const cases = [
      { userId: 11, channelId: 2001, code: 404 },
      { userId: 99, channelId: 1001, code: 403 },
      { userId: 12, channelId: 1003, code: 404 },
      { userId: 11, channelId: 1002, code: 403 },
    ];
    for (const entry of cases) {
      const response = await invoke(service.markVerseChannelReadHandler, req({
        userId: entry.userId,
        params: { id: "1", channelId: String(entry.channelId) },
      }));
      expect(response.statusCode).toBe(entry.code);
    }
    expect(mocks.model.upsertVerseChannelRead).not.toHaveBeenCalled();
  });

  test("pin creation binds a message to the request Verse, room, and channel before insert", async () => {
    const valid = await invoke(service.createVerseChannelPinHandler, req({
      userId: 10,
      params: { id: "1", channelId: "1001" },
      body: { kind: "message", message_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
    }));
    expect(valid.statusCode).toBe(201);
    expect(mocks.model.insertVerseChannelPin).toHaveBeenCalledTimes(1);

    vi.clearAllMocks();
    const foreign = await invoke(service.createVerseChannelPinHandler, req({
      userId: 10,
      params: { id: "1", channelId: "1001" },
      body: { kind: "message", message_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },
    }));
    expect(foreign.statusCode).toBe(404);
    expect(foreign.body.code).toBe("CHAT_TARGET_UNAVAILABLE");
    expect(mocks.model.insertVerseChannelPin).not.toHaveBeenCalled();
  });

  test("pin delete is owner-only, Verse-scoped, idempotent, and audits exactly once", async () => {
    const foreign = await invoke(service.deleteVerseChannelPinHandler, req({
      userId: 10,
      params: { id: "1", pinId: "502" },
    }));
    expect(foreign.statusCode).toBe(200);
    expect(foreign.body.removed).toBe(false);
    expect(mocks.audit).not.toHaveBeenCalled();

    const removed = await invoke(service.deleteVerseChannelPinHandler, req({
      userId: 10,
      params: { id: "1", pinId: "501" },
    }));
    expect(removed.body.removed).toBe(true);
    expect(mocks.audit).toHaveBeenCalledTimes(1);

    const repeated = await invoke(service.deleteVerseChannelPinHandler, req({
      userId: 10,
      params: { id: "1", pinId: "501" },
    }));
    expect(repeated.body.removed).toBe(false);
    expect(mocks.audit).toHaveBeenCalledTimes(1);

    const member = await invoke(service.deleteVerseChannelPinHandler, req({
      userId: 11,
      params: { id: "1", pinId: "501" },
    }));
    expect(member.statusCode).toBe(403);
  });
});

describe("access-request scope and honest semantics", () => {
  test("active member may request an owner-policy channel without bypassing hierarchy", async () => {
    const valid = await invoke(service.createVerseChannelAccessRequestHandler, req({
      userId: 11,
      params: { id: "1", channelId: "1002" },
      body: { note: "please" },
    }));
    expect(valid.statusCode).toBe(201);
    expect(mocks.model.insertVerseChannelAccessRequest).toHaveBeenCalledWith({
      verseId: 1,
      channelId: 1002,
      userId: 11,
      note: "please",
    });
  });

  test("foreign channel and private-room outsider create no request", async () => {
    const foreign = await invoke(service.createVerseChannelAccessRequestHandler, req({
      userId: 11,
      params: { id: "1", channelId: "2001" },
    }));
    expect(foreign.statusCode).toBe(404);

    const privateOutsider = await invoke(service.createVerseChannelAccessRequestHandler, req({
      userId: 12,
      params: { id: "1", channelId: "1003" },
    }));
    expect(privateOutsider.statusCode).toBe(404);
    expect(mocks.model.insertVerseChannelAccessRequest).not.toHaveBeenCalled();
  });

  test("approval is explicitly unsupported and performs no fake grant/status write", async () => {
    const response = await invoke(service.resolveVerseChannelAccessRequestHandler, req({
      userId: 10,
      params: { id: "1", requestId: "701" },
      body: { status: "approved" },
    }));
    expect(response.statusCode).toBe(409);
    expect(response.body.code).toBe("ACCESS_APPROVAL_UNSUPPORTED");
    expect(mocks.model.resolveVerseChannelAccessRequest).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  test("denial is Verse-scoped, pending-only, revalidates requester, and audits after mutation", async () => {
    const valid = await invoke(service.resolveVerseChannelAccessRequestHandler, req({
      userId: 10,
      params: { id: "1", requestId: "701" },
      body: { status: "denied" },
    }));
    expect(valid.statusCode).toBe(200);
    expect(valid.body.request.status).toBe("denied");
    expect(mocks.model.resolveVerseChannelAccessRequest).toHaveBeenCalledWith(expect.objectContaining({
      requestId: 701,
      verseId: 1,
      resolverUserId: 10,
      status: "denied",
    }));
    expect(mocks.audit).toHaveBeenCalledTimes(1);

    vi.clearAllMocks();
    const foreign = await invoke(service.resolveVerseChannelAccessRequestHandler, req({
      userId: 10,
      params: { id: "1", requestId: "702" },
      body: { status: "denied" },
    }));
    expect(foreign.statusCode).toBe(404);
    expect(mocks.model.resolveVerseChannelAccessRequest).not.toHaveBeenCalled();

    const alreadyResolved = await invoke(service.resolveVerseChannelAccessRequestHandler, req({
      userId: 10,
      params: { id: "1", requestId: "703" },
      body: { status: "denied" },
    }));
    expect(alreadyResolved.statusCode).toBe(404);
    expect(mocks.model.resolveVerseChannelAccessRequest).not.toHaveBeenCalled();
  });
});


describe("Phase 4 legacy writer installed-client compatibility", () => {
  test("Channel Hub self-Verse rejects an unsupported client after access; supported and predefined sends persist", async () => {
    const { parseInstalledClient } = await import("../roraArch/contracts/installedClient.js");
    const row = mocks.state.verses.get(1);
    row.compiled_payload = { manifest: { recipe: { key: "chat_community.channel_hub" } } };
    const request = (userId, caps) => ({
      ...req({ userId, verseCtx: { userId, verseId: 1, verseType: "aesthetic_club" }, body: { channel_id: 1001, content: "mobile" } }),
      installedClient: parseInstalledClient(`platform=ios; app=1; contract=1; caps=${caps}`),
    });
    const denied = await invoke(service.sendChatMessage, request(21, ""));
    expect(denied.statusCode).toBe(403);
    expect(denied.body.compatibility).toBeUndefined();
    expect(mocks.model.sendRoomMessageByRoomId).not.toHaveBeenCalled();
    const unsupported = await invoke(service.sendChatMessage, request(11, ""));
    expect(unsupported.statusCode).toBe(409);
    expect(unsupported.body.compatibility.recipeKey).toBe("chat_community.channel_hub");
    expect(mocks.model.sendRoomMessageByRoomId).not.toHaveBeenCalled();
    expect(mocks.moderateChat).not.toHaveBeenCalled();
    const supported = await invoke(service.sendChatMessage, request(11, "chat_community"));
    expect(supported.statusCode).toBe(200);
    expect(mocks.model.sendRoomMessageByRoomId).toHaveBeenCalledTimes(1);
    row.is_predefined = true;
    row.compiled_payload = { manifest: { kind: "predefined" } };
    const predefined = await invoke(service.sendChatMessage, request(11, ""));
    expect(predefined.statusCode).toBe(200);
    expect(mocks.model.sendRoomMessageByRoomId).toHaveBeenCalledTimes(2);
  });
});
