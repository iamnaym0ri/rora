/**
 * VERSE-B6 Channel Hub: CH-HIST-1 (history keyset) and owner Q6 (per-member
 * channel grants, C6-CH-GRANT), at the application boundary.
 *
 * The real verseService handlers and the real shared chat authority run over
 * an in-memory verseModel (the Phase 4A-S handler harness). The database half
 * of Q6 (the table, the atomic approve function, the two patched authorities,
 * rollback) is proven on PostgreSQL in tests/verseB6ChannelGrants.pgproof.mjs.
 *
 * Run: npx vitest run tests/verseB6ChannelHistoryAndGrants.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL = process.env.SUPABASE_URL || "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "test_service_role_key_placeholder";

const mocks = vi.hoisted(() => {
  const base = () => ({
    verses: new Map([[1, { verse_id: 1, owner_user_id: 10, template_key: "aesthetic_club", status: "active", is_predefined: false }]]),
    rooms: new Map([
      [101, { id: 101, verse_id: 1, name: "main", is_private: false, status: "active" }],
      [102, { id: 102, verse_id: 1, name: "private", is_private: true, status: "active" }],
    ]),
    channels: new Map([
      [1001, { id: 1001, verse_id: 1, room_id: 101, slug: "general", status: "active", read_policy: "members", write_policy: "members", posting_mode: "free" }],
      [1002, { id: 1002, verse_id: 1, room_id: 101, slug: "news", status: "active", read_policy: "members", write_policy: "owner", posting_mode: "announcements" }],
      [1004, { id: 1004, verse_id: 1, room_id: 101, slug: "mods", status: "active", read_policy: "mod", write_policy: "mod", posting_mode: "free" }],
      [1003, { id: 1003, verse_id: 1, room_id: 102, slug: "private", status: "active", read_policy: "mod", write_policy: "mod", posting_mode: "free" }],
    ]),
    memberships: [
      { id: 1, verse_id: 1, user_id: 10, role: "owner", subaccount_id: 110, status: "active" },
      { id: 2, verse_id: 1, user_id: 11, role: "member", subaccount_id: 111, status: "active" },
      { id: 3, verse_id: 1, user_id: 12, role: "mod", subaccount_id: 112, status: "active" },
      { id: 4, verse_id: 1, user_id: 13, role: "member", subaccount_id: 113, status: "active", metadata: { muted_until: "2999-01-01T00:00:00.000Z" } },
    ],
    subaccounts: new Map([110, 111, 112, 113].map((id) => [id, { id, user_id: id - 100, verse_id: 1 }])),
    privateMembers: new Set(),
    messages: [],
    grants: new Map(),
    requests: new Map([
      [701, { id: 701, verse_id: 1, channel_id: 1004, user_id: 11, status: "pending" }],
    ]),
  });
  const state = base();
  function restore() { const next = base(); for (const key of Object.keys(state)) delete state[key]; Object.assign(state, next); }
  const grantKey = (channelId, userId) => `${Number(channelId)}:${Number(userId)}`;

  const model = {
    fetchVerseById: vi.fn(async (id) => state.verses.get(Number(id)) || null),
    getVerseChannelById: vi.fn(async ({ channelId }) => state.channels.get(Number(channelId)) || null),
    getVerseChannelByRoomAndSlug: vi.fn(async () => null),
    getVerseRoomById: vi.fn(async ({ roomId }) => state.rooms.get(Number(roomId)) || null),
    fetchActiveMembership: vi.fn(async (verseId, userId) => state.memberships.find((row) =>
      Number(row.verse_id) === Number(verseId) && Number(row.user_id) === Number(userId) && row.status === "active") || null),
    isRoomMember: vi.fn(async ({ roomId, userId }) => state.privateMembers.has(`${roomId}:${userId}`)),
    fetchSubAccountById: vi.fn(async ({ subAccId }) => state.subaccounts.get(Number(subAccId)) || null),
    getVerseChatMessageById: vi.fn(async () => null),
    listVerseSubAccountIds: vi.fn(async () => [...state.subaccounts.keys()]),
    // The real query's semantics: room/channel scope, (created_at, id) DESC,
    // the keyset or the legacy `before`, then the limit.
    getRoomMessagesByRoomId: vi.fn(async ({ roomId, channelId, roomOnly, limit, before, keyset }) => {
      let rows = state.messages.filter((m) => m.room_id === roomId
        && (channelId != null ? m.channel_id === channelId : roomOnly ? m.channel_id == null : true));
      if (keyset) rows = rows.filter((m) => m.created_at < keyset.createdAt || (m.created_at === keyset.createdAt && m.id < keyset.id));
      else if (before) rows = rows.filter((m) => m.created_at < before);
      rows.sort((a, b) => (a.created_at === b.created_at ? (a.id < b.id ? 1 : -1) : (a.created_at < b.created_at ? 1 : -1)));
      return rows.slice(0, limit);
    }),
    // C6-CH-GRANT
    hasActiveChannelGrant: vi.fn(async ({ channelId, userId }) => state.grants.get(grantKey(channelId, userId))?.status === "active"),
    approveChannelAccessRequest: vi.fn(async ({ verseId, requestId, ownerUserId }) => {
      const row = state.requests.get(Number(requestId));
      if (!row || Number(row.verse_id) !== Number(verseId)) throw Object.assign(new Error("x"), { code: "ACCESS_REQUEST_UNAVAILABLE" });
      const key = grantKey(row.channel_id, row.user_id);
      if (row.status === "approved" && state.grants.get(key)?.access_request_id === row.id) {
        return { outcome: "already_approved", grantId: String(state.grants.get(key).id) };
      }
      if (row.status !== "pending") throw Object.assign(new Error("x"), { code: "ACCESS_REQUEST_UNAVAILABLE" });
      state.requests.set(row.id, { ...row, status: "approved", resolved_by: ownerUserId });
      const grant = { id: 9000 + state.grants.size, channel_id: row.channel_id, user_id: row.user_id, status: "active", access_request_id: row.id };
      state.grants.set(key, grant);
      return { outcome: "approved", grantId: String(grant.id) };
    }),
    // VERSE-B6S2 (iMac SR-EE2-03): the exact one-grant read, over the same state.
    readChannelGrantStatus: vi.fn(async ({ channelId, userId }) => {
      const grant = state.grants.get(grantKey(channelId, userId));
      if (!grant) return { state: "none", grant: null };
      return { state: grant.status === "active" ? "active" : "revoked", grant: { ...grant, revoked_at: grant.status === "active" ? null : "2026-10-26T09:00:00.000Z" } };
    }),
    revokeChannelGrant: vi.fn(async ({ channelId, userId }) => {
      const grant = state.grants.get(grantKey(channelId, userId));
      if (!grant || grant.status !== "active") return null;
      grant.status = "revoked";
      return grant;
    }),
    insertVerseChannelAccessRequest: vi.fn(async (row) => ({ id: 799, status: "pending", ...row })),
    getVerseChannelAccessRequest: vi.fn(async ({ requestId, verseId }) => {
      const row = state.requests.get(Number(requestId));
      return row && Number(row.verse_id) === Number(verseId) ? row : null;
    }),
    resolveVerseChannelAccessRequest: vi.fn(async () => null),
  };
  return { state, restore, model, audit: vi.fn(async () => ({ recorded: true })),
    filterChat: vi.fn(async (rows) => rows.filter((row) => !row.hidden)) };
});

vi.mock("../verseArch/verseModel.js", () => mocks.model);
vi.mock("../verseArch/services/auditService.js", () => ({ recordVerseAuditEvent: mocks.audit }));
vi.mock("../moderationArch/moderationHooks.js", () => ({
  moderateVerseChatMessage: vi.fn(async () => ({})),
  moderateVerseProfile: vi.fn(async () => ({})),
  filterVerseChatMessages: mocks.filterChat,
}));

const service = await import("../verseArch/verseService.js");
const authority = await import("../verseArch/services/channelHubChatAuthority.js");

const req = ({ userId, params = {}, query = {}, body = {} } = {}) => ({
  headers: { "x-request-id": "b6-hist-grants" }, user: userId == null ? null : { id: userId },
  params, query, body, files: [], verseCtx: userId == null ? null : { userId, verseId: 1, verseType: "aesthetic_club" },
});
function res() {
  return { statusCode: 200, body: null, headers: {}, locals: {}, setHeader(n, v) { this.headers[n] = v; }, set(n, v) { this.headers[n] = v; return this; },
    status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } };
}
const invoke = async (handler, request) => { const response = res(); await handler(request, response); return response; };
const read = (userId, query) => invoke(service.getChatMessages, req({ userId, query: { channel_id: "1001", ...query } }));

// One minute apart: unique unless a test makes them collide on purpose.
const stamp = (n) => new Date(Date.UTC(2026, 9, 1) + n * 60_000).toISOString();
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
function seed(count, { hidden = () => false, at = stamp } = {}) {
  for (let n = 0; n < count; n += 1) {
    mocks.state.messages.push({ id: uuid(n), room_id: 101, channel_id: 1001, sender_subaccount_id: 111, content: `m${n}`,
      created_at: at(n), hidden: hidden(n) });
  }
}
async function readAll(userId, pageSize = 50) {
  const pages = [];
  let cursor;
  for (let i = 0; i < 20; i += 1) {
    const r = await read(userId, { limit: String(pageSize), ...(cursor ? { cursor } : {}) });
    expect(r.statusCode).toBe(200);
    pages.push(r.body);
    if (!r.body.hasMore) break;
    cursor = r.body.nextCursor;
  }
  return pages;
}

beforeEach(() => { mocks.restore(); vi.clearAllMocks(); });

describe("CH-HIST-1: the history keyset (C6-CH-HIST)", () => {
  test("paging a long history reaches every visible message once, in order, then stops", async () => {
    seed(130, { hidden: (n) => n % 4 === 0 });
    const pages = await readAll(11);
    const ids = pages.flatMap((p) => p.messages.map((m) => m.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(130 - 33);
    expect(pages.at(-1)).toMatchObject({ hasMore: false, nextCursor: null });
    // Each page is oldest → newest, and pages go back in time.
    for (const page of pages) {
      const times = page.messages.map((m) => m.created_at);
      expect([...times].sort()).toEqual(times);
    }
  });
  test("rows sharing one created_at across a page boundary are not skipped", async () => {
    seed(60, { at: (n) => (n >= 45 && n < 55 ? "2026-10-01T00:47:30.000Z" : stamp(n)) });
    const ids = (await readAll(11, 50)).flatMap((p) => p.messages.map((m) => m.id));
    expect(new Set(ids).size).toBe(60);
  });
  test("a page whose rows are all filtered out is not the end of history", async () => {
    seed(120, { hidden: (n) => n >= 70 });            // the newest 50 are hidden
    const first = await read(11, { limit: "50" });
    expect(first.body.messages).toHaveLength(0);
    expect(first.body).toMatchObject({ hasMore: true });
    expect(typeof first.body.nextCursor).toBe("string");
    const ids = (await readAll(11, 50)).flatMap((p) => p.messages.map((m) => m.id));
    expect(ids).toHaveLength(70);
  });
  test("a malformed or foreign cursor is refused; the legacy `before` still works", async () => {
    seed(10);
    expect((await read(11, { cursor: "not-a-cursor" })).body.code).toBe("CHAT_CURSOR_INVALID");
    const page = await read(11, { limit: "5" });
    const elsewhere = await invoke(service.getChatMessages, req({ userId: 11, query: { room_id: "101", cursor: page.body.nextCursor } }));
    expect(elsewhere.statusCode).toBe(400);
    expect(elsewhere.body.code).toBe("CHAT_CURSOR_INVALID");
    const legacy = await read(11, { before: stamp(5) });
    expect(legacy.body.messages.map((m) => m.content)).toEqual(["m0", "m1", "m2", "m3", "m4"]);
  });
  // SR6-08 (iMac #624): a cursor is opaque to clients, but a forged one must
  // be refused before the keyset predicate is built.
  const forge = (fields) => Buffer.from(JSON.stringify({ v: 1, r: 101, c: 1001, t: stamp(1), i: uuid(1), ...fields })).toString("base64url");
  test.each([
    ["a non-UUID id", { i: "abc" }],
    ["a hex string that isn't a UUID", { i: "deadbeef" }],
    ["a space-separated timestamp", { t: "2026-10-01 00:00:00" }],
    ["a timestamp carrying filter syntax", { t: "2026-10-01T00:00:00Z),id.gt.(x" }],
    ["more than microsecond precision", { t: "2026-10-01T00:00:00.1234567Z" }],
    ["an impossible date", { t: "2026-13-45T99:99:99Z" }],
    ["no timestamp", { t: "" }],
    // iMac #632: calendar-valid only; Date.parse would roll these over.
    ["February 30", { t: "2026-02-30T00:00:00.123456+00:00" }],
    ["April 31", { t: "2026-04-31T00:00:00.123456+00:00" }],
    ["year zero", { t: "0000-01-01T00:00:00.123456+00:00" }],
    ["February 29 in a common year", { t: "2026-02-29T00:00:00Z" }],
    ["February 29 in 1900 (not a leap year)", { t: "1900-02-29T00:00:00Z" }],
    ["hour 24", { t: "2026-10-01T24:00:00Z" }],
    ["a leap second", { t: "2026-06-30T23:59:60Z" }],
    ["an offset beyond ±14:00", { t: "2026-10-01T00:00:00+15:00" }],
    ["offset minutes 60", { t: "2026-10-01T00:00:00+05:60" }],
  ])("a forged cursor with %s is 400 CHAT_CURSOR_INVALID, and no messages are read", async (_label, fields) => {
    seed(5);
    mocks.model.getRoomMessagesByRoomId.mockClear();
    const response = await read(11, { cursor: forge(fields) });
    expect(response.statusCode).toBe(400);
    expect(response.body.code).toBe("CHAT_CURSOR_INVALID");
    expect(mocks.model.getRoomMessagesByRoomId).not.toHaveBeenCalled();
  });
  test.each([
    ["a leap day", "2024-02-29T23:59:59.999999+00:00"],
    ["2000-02-29 (a leap century)", "2000-02-29T00:00:00Z"],
    ["a half-hour offset with microseconds", "2026-10-01T05:30:00.000001+05:30"],
    ["the last microsecond of a year at -12:00", "2026-12-31T23:59:59.999999-12:00"],
    ["+14:00", "2026-10-01T00:00:00+14:00"],
  ])("a valid cursor timestamp (%s) reaches the query as the exact string", async (_label, t) => {
    seed(3);
    mocks.model.getRoomMessagesByRoomId.mockClear();
    const response = await read(11, { cursor: forge({ t, i: uuid(2) }) });
    expect(response.statusCode).toBe(200);
    expect(mocks.model.getRoomMessagesByRoomId).toHaveBeenCalledWith(expect.objectContaining({ keyset: { createdAt: t, id: uuid(2) } }));
  });
  test("a well-formed cursor keeps PostgreSQL's microseconds exactly (no Date round-trip)", async () => {
    for (let n = 0; n < 6; n += 1) {
      mocks.state.messages.push({ id: uuid(n), room_id: 101, channel_id: 1001, sender_subaccount_id: 111, content: `m${n}`,
        created_at: `2026-10-01T00:00:0${n}.12345${n}+00:00` });
    }
    const first = await read(11, { limit: "3" });
    mocks.model.getRoomMessagesByRoomId.mockClear();
    const second = await read(11, { limit: "3", cursor: first.body.nextCursor });
    expect(second.statusCode).toBe(200);
    expect(mocks.model.getRoomMessagesByRoomId).toHaveBeenCalledWith(expect.objectContaining({
      keyset: { createdAt: "2026-10-01T00:00:03.123453+00:00", id: uuid(3) } }));
    expect(second.body.messages.map((m) => m.content)).toEqual(["m0", "m1", "m2"]);
  });
  test("every page re-authorizes: a member removed mid-scroll gets the typed denial, no rows", async () => {
    seed(80);
    const page = await read(11, { limit: "50" });
    mocks.state.memberships = mocks.state.memberships.filter((m) => m.user_id !== 11);
    const next = await read(11, { cursor: page.body.nextCursor });
    expect(next.statusCode).toBe(403);
    expect(next.body.code).toBe("CHAT_ACCESS_DENIED");
    expect(next.body.messages).toBeUndefined();
  });
});

describe("Q6: a grant admits its holder, and only to its channel (C6-CH-GRANT)", () => {
  test("policy: a grant passes read and write policies (announcements included) but never stands in for a role", () => {
    expect(authority.channelPolicyAllows({ action: "write", policy: "owner", postingMode: "announcements", role: "member" })).toBe(false);
    expect(authority.channelPolicyAllows({ action: "write", policy: "owner", postingMode: "announcements", role: "member", granted: true })).toBe(true);
    expect(authority.channelPolicyAllows({ action: "read", policy: "mod", role: "member", granted: true })).toBe(true);
    expect(authority.channelPolicyAllows({ action: "read", policy: "members", role: null, granted: true })).toBe(false);
  });
  test("posting state: granted members get an enabled composer; a mute still restricts them", () => {
    const channel = mocks.state.channels.get(1002);
    const member = { user_id: 11, role: "member", status: "active" };
    expect(authority.resolveChannelPostingRestriction({ channel, role: "member", membership: member }).restriction).toBe("channel_policy");
    expect(authority.resolveChannelPostingRestriction({ channel, role: "member", membership: member, granted: true }).postingState).toBe("enabled");
    expect(authority.resolveChannelPostingRestriction({ channel, role: "member", granted: true,
      membership: { ...member, metadata: { muted_until: "2999-01-01T00:00:00.000Z" } } }).restriction).toBe("muted");
  });
  test("aggregate reads: a granted channel becomes readable; a private room still needs admission", () => {
    const evaluate = (grantedChannelIds, privateRoomMemberIds = []) => authority.evaluateChannelHubReadCandidates({
      verse: mocks.state.verses.get(1), verseId: 1, actorUserId: 11, membership: mocks.state.memberships[1],
      rooms: [...mocks.state.rooms.values()], channels: [...mocks.state.channels.values()], privateRoomMemberIds, grantedChannelIds,
    }).readable.map((r) => [r.channel.id, r.granted]);
    expect(evaluate([])).toEqual([[1001, false], [1002, false]]);
    expect(evaluate([1004, 1003])).toEqual([[1001, false], [1002, false], [1004, true]]);
    expect(evaluate([1004, 1003], [102])).toEqual([[1001, false], [1002, false], [1004, true], [1003, true]]);
  });
  test("the shared resolver reads a grant only when the policy refuses, and returns it", async () => {
    const resolve = authority.createChannelHubChatAuthority({ model: mocks.model });
    await expect(resolve({ requestVerseId: 1, actorUserId: 11, channelId: 1004, action: "read", requireChannel: true }))
      .rejects.toMatchObject({ code: "CHAT_ACCESS_DENIED" });
    mocks.state.grants.set("1004:11", { id: 1, channel_id: 1004, user_id: 11, status: "active" });
    await expect(resolve({ requestVerseId: 1, actorUserId: 11, channelId: 1004, action: "read", requireChannel: true }))
      .resolves.toMatchObject({ granted: true });
    mocks.model.hasActiveChannelGrant.mockClear();
    await resolve({ requestVerseId: 1, actorUserId: 11, channelId: 1001, action: "read", requireChannel: true });
    expect(mocks.model.hasActiveChannelGrant).not.toHaveBeenCalled();
    // Muted holders of a grant are still muted at the write.
    mocks.state.grants.set("1002:13", { id: 2, channel_id: 1002, user_id: 13, status: "active" });
    await expect(resolve({ requestVerseId: 1, actorUserId: 13, channelId: 1002, action: "write", requireChannel: true }))
      .rejects.toMatchObject({ code: "CHAT_MUTED" });
  });
  test("an unreadable grant fails closed (503), never open", async () => {
    const resolve = authority.createChannelHubChatAuthority({ model: { ...mocks.model, hasActiveChannelGrant: async () => { throw new Error("db down"); } } });
    await expect(resolve({ requestVerseId: 1, actorUserId: 11, channelId: 1004, action: "read", requireChannel: true }))
      .rejects.toMatchObject({ code: "CHAT_AUTHORITY_UNAVAILABLE", httpStatus: 503 });
  });
  test("history of a granted channel is readable through the handler; revoking closes it", async () => {
    mocks.state.messages.push({ id: uuid(1), room_id: 101, channel_id: 1004, sender_subaccount_id: 112, content: "mods", created_at: stamp(1) });
    const denied = await invoke(service.getChatMessages, req({ userId: 11, query: { channel_id: "1004" } }));
    expect(denied.statusCode).toBe(403);
    mocks.state.grants.set("1004:11", { id: 1, channel_id: 1004, user_id: 11, status: "active" });
    const allowed = await invoke(service.getChatMessages, req({ userId: 11, query: { channel_id: "1004" } }));
    expect(allowed.statusCode).toBe(200);
    expect(allowed.body.messages.map((m) => m.content)).toEqual(["mods"]);
    const revoked = await invoke(service.revokeVerseChannelGrantHandler, req({ userId: 10, params: { id: "1", channelId: "1004", userId: "11" } }));
    expect(revoked.body).toMatchObject({ revoked: true, grant: { status: "revoked" } });
    expect((await invoke(service.getChatMessages, req({ userId: 11, query: { channel_id: "1004" } }))).statusCode).toBe(403);
  });
});

describe("Q6: approval admits; the request flow is truthful", () => {
  test("approving writes the grant (one call, audited once); a committed retry answers replayed without a second audit", async () => {
    const approve = () => invoke(service.resolveVerseChannelAccessRequestHandler, req({ userId: 10, params: { id: "1", requestId: "701" }, body: { status: "approved" } }));
    const first = await approve();
    expect(first.statusCode).toBe(200);
    expect(first.body).toMatchObject({ request: { status: "approved" }, grant: { channelId: 1004, userId: 11, status: "active" } });
    expect(first.body.replayed).toBeUndefined();
    expect(mocks.model.resolveVerseChannelAccessRequest).not.toHaveBeenCalled();
    expect(mocks.audit).toHaveBeenCalledTimes(1);
    // The response was lost; the owner taps Approve again on the now-approved request.
    expect(mocks.state.requests.get(701).status).toBe("approved");
    const retry = await approve();
    expect(retry.body).toMatchObject({ replayed: true, grant: { id: first.body.grant.id } });
    expect(mocks.audit).toHaveBeenCalledTimes(1);
  });
  test("denying an approved request is still refused (only an approval retries)", async () => {
    mocks.state.requests.set(701, { id: 701, verse_id: 1, channel_id: 1004, user_id: 11, status: "approved" });
    const response = await invoke(service.resolveVerseChannelAccessRequestHandler, req({ userId: 10, params: { id: "1", requestId: "701" }, body: { status: "denied" } }));
    expect(response.statusCode).toBe(404);
    expect(mocks.model.approveChannelAccessRequest).not.toHaveBeenCalled();
  });
  test("an approval the database refuses is a 404, never a success", async () => {
    mocks.model.approveChannelAccessRequest.mockImplementationOnce(async () => { throw Object.assign(new Error("x"), { code: "ACCESS_REQUEST_UNAVAILABLE" }); });
    const response = await invoke(service.resolveVerseChannelAccessRequestHandler, req({ userId: 10, params: { id: "1", requestId: "701" }, body: { status: "approved" } }));
    expect(response.statusCode).toBe(404);
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  test("before the migration (no approve function) approval stays the typed 409", async () => {
    mocks.model.approveChannelAccessRequest.mockImplementationOnce(async () => { throw Object.assign(new Error("x"), { code: "ACCESS_APPROVAL_UNAVAILABLE" }); });
    const response = await invoke(service.resolveVerseChannelAccessRequestHandler, req({ userId: 10, params: { id: "1", requestId: "701" }, body: { status: "approved" } }));
    expect(response.statusCode).toBe(409);
    expect(response.body.code).toBe("ACCESS_APPROVAL_UNSUPPORTED");
  });
  test("a member already granted can't file a request; only the owner can revoke", async () => {
    mocks.state.grants.set("1004:11", { id: 1, channel_id: 1004, user_id: 11, status: "active" });
    const again = await invoke(service.createVerseChannelAccessRequestHandler, req({ userId: 11, params: { id: "1", channelId: "1004" } }));
    expect(again.statusCode).toBe(409);
    expect(again.body.code).toBe("ACCESS_ALREADY_GRANTED");
    expect(mocks.model.insertVerseChannelAccessRequest).not.toHaveBeenCalled();
    const byMember = await invoke(service.revokeVerseChannelGrantHandler, req({ userId: 12, params: { id: "1", channelId: "1004", userId: "11" } }));
    expect([403, 404]).toContain(byMember.statusCode);
    expect(mocks.state.grants.get("1004:11").status).toBe("active");
    const missing = await invoke(service.revokeVerseChannelGrantHandler, req({ userId: 10, params: { id: "1", channelId: "1001", userId: "11" } }));
    expect(missing.statusCode).toBe(404);
    expect(missing.body.code).toBe("CHANNEL_GRANT_NOT_FOUND");
  });
});

// ─── VERSE-B6S2 android CP04-CONTRACT-01 (#812) R4: one ChannelAccessPage ────
// The owner approves, declines, or withdraws an existing grant. A member files
// a request; there is no route for a member to withdraw their own (C6-S2-GOV-ACCESS).
describe("R4: the owner's access decisions, each safe to send again", () => {
  const resolve = (userId, status, requestId = "701") => invoke(service.resolveVerseChannelAccessRequestHandler, req({ userId, params: { id: "1", requestId }, body: { status } }));
  const declineLikeTheDatabase = () => mocks.model.resolveVerseChannelAccessRequest.mockImplementation(async ({ requestId, verseId, resolverUserId, status }) => {
    const row = mocks.state.requests.get(Number(requestId));
    if (!row || Number(row.verse_id) !== Number(verseId) || row.status !== "pending") return null;
    const next = { ...row, status, resolved_by: resolverUserId, resolved_at: "2026-10-26T09:00:00.000Z" };
    mocks.state.requests.set(row.id, next);
    return next;
  });

  test("a decline sent again after a lost answer is answered replayed: one write, one audit", async () => {
    declineLikeTheDatabase();
    const first = await resolve(10, "denied");
    expect(first.statusCode).toBe(200);
    expect(first.body.request).toMatchObject({ status: "denied", resolved_by: 10 });
    expect(first.body.replayed).toBeUndefined();
    const again = await resolve(10, "denied");
    expect(again.statusCode).toBe(200);
    expect(again.body).toMatchObject({ replayed: true, request: { status: "denied" } });
    expect(mocks.model.resolveVerseChannelAccessRequest).toHaveBeenCalledTimes(1);
    expect(mocks.audit).toHaveBeenCalledTimes(1);
    // Approving a declined request is not a retry: refused.
    expect((await resolve(10, "approved")).statusCode).toBe(404);
    expect(mocks.state.grants.size).toBe(0);
  });

  test("only the owner decides: a moderator is refused and nothing changes", async () => {
    declineLikeTheDatabase();
    const byMod = await resolve(12, "denied");
    expect(byMod.statusCode).toBe(403);
    expect(mocks.state.requests.get(701).status).toBe("pending");
    expect(mocks.model.resolveVerseChannelAccessRequest).not.toHaveBeenCalled();
  });

  test("withdrawing a grant: 200 once; the same withdrawal again is 404 CHANNEL_GRANT_NOT_FOUND (re-read the grants)", async () => {
    await resolve(10, "approved");
    const withdraw = () => invoke(service.revokeVerseChannelGrantHandler, req({ userId: 10, params: { id: "1", channelId: "1004", userId: "11" } }));
    const first = await withdraw();
    expect(first.body).toMatchObject({ revoked: true, grant: { channelId: 1004, userId: 11, status: "revoked" } });
    const again = await withdraw();
    expect(again.statusCode).toBe(404);
    expect(again.body.code).toBe("CHANNEL_GRANT_NOT_FOUND");
    expect(mocks.audit).toHaveBeenCalledTimes(2);
  });

  test("after an uncertain withdrawal, the exact read answers: active before, revoked after, none if never granted; owner only; a failed read is 503", async () => {
    const status = (userId, member = "11", channelId = "1004") => invoke(service.readVerseChannelGrantHandler, req({ userId, params: { id: "1", channelId, userId: member } }));
    expect((await status(10, "11")).body.grant).toMatchObject({ status: "none", id: null });
    await resolve(10, "approved");
    expect((await status(10)).body.grant).toMatchObject({ channelId: 1004, userId: 11, status: "active" });
    await invoke(service.revokeVerseChannelGrantHandler, req({ userId: 10, params: { id: "1", channelId: "1004", userId: "11" } }));
    expect((await status(10)).body.grant).toMatchObject({ status: "revoked", revokedAt: expect.any(String) });
    expect((await status(12)).statusCode).toBe(403);
    mocks.model.readChannelGrantStatus.mockImplementationOnce(async () => { throw Object.assign(new Error("x"), { code: "57014" }); });
    const failed = await status(10);
    expect(failed.statusCode).toBe(503);
    expect(failed.body.code).toBe("CHANNEL_GRANT_READ_FAILED");
  });

  describe("fixtures", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "shared", "contracts", "verseCommandPanel", "v1", "fixtures");
    const scrub = (value) => JSON.parse(JSON.stringify(value, (key, v) => (key === "traceId" ? "<trace id>" : v)));
    const check = (name, resultState, note, response) => {
      const text = `${JSON.stringify(scrub({ contract: "C6-S2-GOV-ACCESS", case: note, resultState, status: response.statusCode, body: response.body }), null, 2)}\n`;
      const file = path.join(dir, `${name}.json`);
      if (process.env.UPDATE_CONTRACT_FIXTURES === "1") fs.writeFileSync(file, text);
      expect(fs.readFileSync(file, "utf8")).toBe(text);
    };
    test("access.request.created", async () => {
      // The real model's answer: `select("id, verse_id, channel_id, user_id, note, status, requested_at")`.
      mocks.model.insertVerseChannelAccessRequest.mockImplementationOnce(async ({ verseId, channelId, userId, note }) => ({
        id: 799, verse_id: verseId, channel_id: channelId, user_id: userId, note, status: "pending", requested_at: "2026-10-26T09:00:00.000Z" }));
      check("access.request.created", "confirmed", "A member asks to join a channel their role can't read.",
        await invoke(service.createVerseChannelAccessRequestHandler, req({ userId: 11, params: { id: "1", channelId: "1004" }, body: { note: "I help run events." } })));
    });
    test("access.request.already-granted", async () => {
      mocks.state.grants.set("1004:11", { id: 1, channel_id: 1004, user_id: 11, status: "active" });
      check("access.request.already-granted", "refused_invalid", "A member the owner already admitted asks again.",
        await invoke(service.createVerseChannelAccessRequestHandler, req({ userId: 11, params: { id: "1", channelId: "1004" } })));
    });
    test("access.approve.confirmed", async () => {
      check("access.approve.confirmed", "confirmed", "The owner approves: the grant is written with the decision.", await resolve(10, "approved"));
    });
    test("access.approve.replayed", async () => {
      await resolve(10, "approved");
      check("access.approve.replayed", "confirmed", "The same approval again after a lost answer.", await resolve(10, "approved"));
    });
    test("access.decline.confirmed", async () => {
      declineLikeTheDatabase();
      check("access.decline.confirmed", "confirmed", "The owner declines.", await resolve(10, "denied"));
    });
    test("access.decline.replayed", async () => {
      declineLikeTheDatabase();
      await resolve(10, "denied");
      check("access.decline.replayed", "confirmed", "The same decline again after a lost answer.", await resolve(10, "denied"));
    });
    test("access.refused.unavailable-request", async () => {
      declineLikeTheDatabase();
      await resolve(10, "denied");
      check("access.refused.unavailable-request", "refused_invalid", "Approving a request that was already declined (or is gone).", await resolve(10, "approved"));
    });
    test("access.grant.withdrawn", async () => {
      await resolve(10, "approved");
      check("access.grant.withdrawn", "confirmed", "The owner withdraws an existing grant.",
        await invoke(service.revokeVerseChannelGrantHandler, req({ userId: 10, params: { id: "1", channelId: "1004", userId: "11" } })));
    });
    test("access.grant.not-found", async () => {
      check("access.grant.not-found", "refused_invalid", "No active grant (never granted, or already withdrawn): re-read the grants.",
        await invoke(service.revokeVerseChannelGrantHandler, req({ userId: 10, params: { id: "1", channelId: "1004", userId: "11" } })));
    });
    test("access.grant.status-revoked", async () => {
      await resolve(10, "approved");
      await invoke(service.revokeVerseChannelGrantHandler, req({ userId: 10, params: { id: "1", channelId: "1004", userId: "11" } }));
      check("access.grant.status-revoked", "confirmed", "After an uncertain withdrawal: the exact read says the grant is withdrawn.",
        await invoke(service.readVerseChannelGrantHandler, req({ userId: 10, params: { id: "1", channelId: "1004", userId: "11" } })));
    });
    test("access.grant.status-unavailable", async () => {
      mocks.model.readChannelGrantStatus.mockImplementationOnce(async () => { throw Object.assign(new Error("x"), { code: "57014" }); });
      check("access.grant.status-unavailable", "unavailable", "The exact read failed: the withdrawal's outcome is still unknown.",
        await invoke(service.readVerseChannelGrantHandler, req({ userId: 10, params: { id: "1", channelId: "1004", userId: "11" } })));
    });
    test("access.refused.owner-only", async () => {
      check("access.refused.owner-only", "refused_permission", "A moderator tries to decide a request.", await resolve(12, "denied"));
    });
  });
});
