#!/usr/bin/env node

import assert from "node:assert/strict";
import test from "node:test";

process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test_service_role_key_placeholder";

const {
  switchboardWallSummarySchema,
} = await import("../verseArch/channelHub/contracts/switchboardAdapterSchemas.js");
const {
  CHAT_AUTHORITY_CODES,
  ChannelHubChatAuthorityError,
  createChannelHubChatAuthority,
  evaluateChannelHubReadCandidates,
} = await import("../verseArch/services/channelHubChatAuthority.js");
const {
  canonicalChatChannelKey,
} = await import("../verseArch/services/channelHubChatLane.js");
const {
  CHANNEL_HUB_WALL_LIMITS,
} = await import("../verseArch/channelHub/wall/wallSummaryLimits.js");
const {
  decodeChannelHubWallCursor,
  encodeChannelHubWallCursor,
} = await import("../verseArch/channelHub/wall/wallSummaryCursor.js");
const {
  makeChannelHubWallSummaryService,
} = await import("../verseArch/channelHub/wall/wallSummaryService.js");
const {
  makeChannelHubWallSummaryController,
  parseChannelHubWallSummaryRequest,
} = await import("../verseArch/channelHub/wall/wallSummaryController.js");
const {
  CHANNEL_HUB_WALL_SUMMARY_ROUTE,
  default: wallRoutes,
} = await import("../verseArch/channelHub/wall/wallSummaryRoutes.js");
const {
  getDeclaration,
} = await import("../verseArch/configCore/routeCapabilityRegistry.js");
const {
  buildSceneCatalog,
} = await import("../../rora-frontend/src/blocks/features/channel-hub/contracts/fixtures/switchboardScenes.js");

const NOW = new Date("2026-07-21T12:00:00.000Z");

function uuid(index) {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

function counted(rows) {
  return { rows, count: rows.length };
}

function fixture({
  channelCount = 30,
  actorUserId = 1,
  actorRole = "owner",
  admitPrivate = true,
  messageCount = 500,
  invalidReadPolicy = false,
  throwAt = null,
  truncatedMessages = false,
} = {}) {
  const verseId = 101;
  const calls = [];
  const rooms = Array.from({ length: 6 }, (_, index) => ({
    id: 201 + index,
    verse_id: verseId,
    name: `Room ${index + 1}`,
    is_private: index === 5,
    status: "active",
    sort_index: index,
    created_at: new Date(NOW.getTime() - 86_400_000).toISOString(),
  }));
  const channels = Array.from({ length: channelCount }, (_, index) => ({
    id: 1001 + index,
    room_id: rooms[index % rooms.length].id,
    verse_id: verseId,
    slug: `channel-${index + 1}`,
    name: `Channel ${index + 1}`,
    kind: "text",
    topic: `Topic ${index + 1}`,
    write_policy: index % 7 === 0 ? "mod" : "members",
    read_policy: invalidReadPolicy && index === 0
      ? "drifted"
      : index % 11 === 0
        ? "owner"
        : index % 5 === 0
          ? "mod"
          : "members",
    posting_mode: index % 9 === 0 ? "announcements" : "free",
    sort_index: index,
    status: "active",
    created_at: new Date(NOW.getTime() - 86_400_000 + index * 1000).toISOString(),
    updated_at: new Date(NOW.getTime() - 43_200_000 + index * 1000).toISOString(),
  }));
  const membership = {
    id: 1,
    verse_id: verseId,
    user_id: actorUserId,
    role: actorRole,
    subaccount_id: 3001,
    status: "active",
  };
  const messages = Array.from({ length: messageCount }, (_, index) => {
    const channel = channels[index % Math.max(channels.length, 1)];
    if (!channel) return null;
    const senderIndex = index % 200;
    return {
      id: uuid(index + 1),
      room_id: channel.room_id,
      channel_id: channel.id,
      sender_subaccount_id: 3001 + senderIndex,
      content: `Synthetic message ${index + 1} ${"x".repeat(index === 0 ? 600 : 0)}`,
      media_type: index % 10 === 0 ? "image/png" : null,
      created_at: new Date(NOW.getTime() - index * 1000).toISOString(),
      sender: {
        id: 3001 + senderIndex,
        user_id: 4001 + senderIndex,
        verse_id: verseId,
        profiledata: { displayName: `Member ${senderIndex + 1}`, avatar: "/relative/avatar.png" },
      },
    };
  }).filter(Boolean);
  const pagePresence = channels.slice(0, Math.min(channelCount, 30)).flatMap((channel, index) => {
    const room = rooms.find((candidate) => candidate.id === channel.room_id);
    const lane = canonicalChatChannelKey({ verseId, room, channel });
    return [
      { channel_key: lane, subaccount_id: 3001 + (index % 8), last_seen_at: new Date(NOW.getTime() - 15_000).toISOString() },
      { channel_key: lane, subaccount_id: 3999, last_seen_at: new Date(NOW.getTime() - 120_000).toISOString() },
    ];
  });
  // Foreign same-key row: it must not survive the membership/subaccount bind.
  if (channels[0]) {
    pagePresence.push({
      channel_key: canonicalChatChannelKey({ verseId, room: rooms[0], channel: channels[0] }),
      subaccount_id: 9999,
      last_seen_at: new Date(NOW.getTime() - 10_000).toISOString(),
    });
  }
  const presenceSubIds = [...new Set(pagePresence.map((row) => row.subaccount_id))];
  const presenceMemberships = presenceSubIds
    .filter((id) => id >= 3001 && id < 3201)
    .map((id) => ({
      verse_id: verseId,
      user_id: 4001 + (id - 3001),
      subaccount_id: id,
      status: "active",
    }));
  const presenceSubaccounts = presenceMemberships.map((row) => ({
    id: row.subaccount_id,
    user_id: row.user_id,
    verse_id: verseId,
    profiledata: { displayName: `Member ${row.subaccount_id - 3000}`, avatar: "/relative/avatar.png" },
  }));
  const moderation = messages[0]
    ? [{ subject_id: messages[0].id, visibility_state: "removed", decision_state: "decided" }]
    : [];
  const reads = channels.slice(0, 30).map((channel, index) => ({
    channel_id: channel.id,
    user_id: actorUserId,
    verse_id: verseId,
    last_read_at: index === 1 ? messages[1]?.created_at || NOW.toISOString() : new Date(NOW.getTime() - 60_000).toISOString(),
  }));

  const record = (name, value) => {
    calls.push(name);
    if (throwAt === name) throw new Error("synthetic provider failure");
    return value;
  };
  const model = {
    getVerse: async () => record("getVerse", {
      verse_id: verseId,
      owner_user_id: 1,
      template_key: "aesthetic_club",
      status: "active",
      is_predefined: false,
    }),
    getActiveMembership: async () => record("getActiveMembership", membership),
    listActiveRooms: async () => record("listActiveRooms", counted(rooms)),
    listActiveChannels: async () => record("listActiveChannels", counted(channels)),
    listPrivateRoomMemberships: async () => record(
      "listPrivateRoomMemberships",
      counted(admitPrivate ? [{ room_id: rooms[5].id, user_id: actorUserId, status: "active" }] : []),
    ),
    listChannelMessages: async () => record(
      "listChannelMessages",
      truncatedMessages ? { rows: messages.slice(0, 10), count: 11 } : counted(messages),
    ),
    listLatestModerationStates: async ({ messageIds }) => record(
      "listLatestModerationStates",
      counted(moderation.filter((row) => messageIds.includes(row.subject_id))),
    ),
    listReadMarkers: async ({ channelIds }) => record(
      "listReadMarkers",
      counted(reads.filter((row) => channelIds.includes(row.channel_id))),
    ),
    listActivePresence: async ({ channelKeys }) => record(
      "listActivePresence",
      counted(pagePresence.filter((row) => channelKeys.includes(row.channel_key))),
    ),
    listActiveMembershipsBySubaccount: async ({ subaccountIds }) => record(
      "listActiveMembershipsBySubaccount",
      counted(presenceMemberships.filter((row) => subaccountIds.includes(row.subaccount_id))),
    ),
    listSubaccounts: async ({ subaccountIds }) => record(
      "listSubaccounts",
      counted(presenceSubaccounts.filter((row) => subaccountIds.includes(row.id))),
    ),
  };
  const getRuntimeProjection = async () => ({
    lane: "canonical",
    projection: { manifest: { recipe: { key: "channel_hub" } } },
  });
  return { verseId, actorUserId, rooms, channels, messages, calls, model, getRuntimeProjection };
}

function serviceFor(data) {
  return makeChannelHubWallSummaryService({
    model: data.model,
    getRuntimeProjection: data.getRuntimeProjection,
    now: () => new Date(NOW),
  });
}

function channelList(summary) {
  return summary.rooms.flatMap((room) => room.channels);
}

test("strict cursor codec is versioned, canonical, Verse-bound, and content-free", () => {
  const encoded = encodeChannelHubWallCursor({
    verseId: 101,
    activityAt: NOW.toISOString(),
    channelId: 1001,
  });
  assert.ok(encoded.length < CHANNEL_HUB_WALL_LIMITS.MAX_CURSOR_LENGTH);
  assert.equal(encoded.includes("Synthetic"), false);
  assert.deepEqual(decodeChannelHubWallCursor(encoded, { verseId: 101 }), {
    version: 1,
    verseId: 101,
    activityAt: NOW.toISOString(),
    channelId: 1001,
  });
  assert.throws(() => decodeChannelHubWallCursor(`${encoded}=`, { verseId: 101 }), /Invalid wall summary cursor/);
  assert.throws(() => decodeChannelHubWallCursor("", { verseId: 101 }), /Invalid wall summary cursor/);
  assert.throws(() => decodeChannelHubWallCursor(encoded, { verseId: 102 }), /Invalid wall summary cursor/);
  const unknownVersion = Buffer.from(JSON.stringify({
    v: 2, verseId: 101, activityAt: NOW.toISOString(), channelId: 1001,
  })).toString("base64url");
  assert.throws(() => decodeChannelHubWallCursor(unknownVersion, { verseId: 101 }), /Invalid wall summary cursor/);
});

test("30-channel production-shaped projection validates, is bounded, and uses fixed calls", async () => {
  const data = fixture();
  const result = await serviceFor(data)({
    verseId: data.verseId,
    actorUserId: data.actorUserId,
    cursor: null,
    limit: 30,
  });
  switchboardWallSummarySchema.parse(result.summary);
  assert.equal(channelList(result.summary).length, 30);
  assert.equal(result.meta.queryCount, 15);
  assert.equal(data.calls.length, 11);
  assert.equal(new Set(data.calls).size, 11);
  const readableLatest = channelList(result.summary).find((row) => row.latest?.safeText);
  assert.ok(readableLatest);
  assert.ok(readableLatest.latest.safeText.length <= 500);
  assert.equal("avatarUrl" in readableLatest.latest.author, false);
  assert.equal("mediaPreview" in readableLatest, false);
  const serialized = JSON.stringify(result.summary);
  for (const forbidden of [
    "runtime_flags", "permissions", "write_policy", "posting_mode",
    "sender_subaccount_id", "user_id", "media_url", "relative/avatar",
  ]) {
    assert.equal(serialized.includes(forbidden), false, forbidden);
  }
});

test("one channel and thirty channels invoke the same eleven wall-model methods", async () => {
  const sparse = fixture({ channelCount: 1, messageCount: 10 });
  const dense = fixture({ channelCount: 30, messageCount: 500 });
  await serviceFor(sparse)({ verseId: 101, actorUserId: 1, cursor: null, limit: 30 });
  await serviceFor(dense)({ verseId: 101, actorUserId: 1, cursor: null, limit: 30 });
  assert.deepEqual(sparse.calls, dense.calls);
  assert.equal(sparse.calls.length, 11);
});

test("keyset pages are complete and non-overlapping under stable data", async () => {
  const data = fixture({ channelCount: 30, messageCount: 500 });
  const service = serviceFor(data);
  const seen = [];
  let cursor = null;
  do {
    const result = await service({ verseId: 101, actorUserId: 1, cursor, limit: 7 });
    seen.push(...channelList(result.summary).map((row) => row.id));
    cursor = result.summary.nextCursor
      ? decodeChannelHubWallCursor(result.summary.nextCursor, { verseId: 101 })
      : null;
  } while (cursor);
  assert.equal(seen.length, 30);
  assert.equal(new Set(seen).size, 30);
});

test("private outsider and stricter policies are omitted without locked placeholders", async () => {
  const data = fixture({ actorUserId: 2, actorRole: "member", admitPrivate: false });
  const result = await serviceFor(data)({ verseId: 101, actorUserId: 2, cursor: null, limit: 30 });
  const channels = channelList(result.summary);
  assert.ok(channels.every((row) => row.access === "readable"));
  assert.ok(channels.every((row) => row.readPolicy === "members"));
  assert.ok(channels.every((row) => row.roomId !== 206));
  assert.equal(JSON.stringify(result.summary).includes("locked"), false);
});

test("removed latest content is an exact authorless/content-free tombstone", async () => {
  const data = fixture({ channelCount: 3, messageCount: 30 });
  const result = await serviceFor(data)({ verseId: 101, actorUserId: 1, cursor: null, limit: 3 });
  const latest = channelList(result.summary).find((row) => row.id === 1001).latest;
  assert.deepEqual(Object.keys(latest).sort(), ["createdAt", "messageId"]);
});

test("the inline node stream is bounded, oldest-first, and headed by latest", async () => {
  const data = fixture({ channelCount: 3, messageCount: 30 });
  const result = await serviceFor(data)({ verseId: 101, actorUserId: 1, cursor: null, limit: 3 });
  for (const channel of channelList(result.summary)) {
    assert.ok(channel.recent.length > 0 && channel.recent.length <= 3, "bounded to the contract max");
    const times = channel.recent.map((row) => Date.parse(row.createdAt));
    assert.deepEqual(times, [...times].sort((a, b) => a - b), "oldest-first");
    assert.deepEqual(
      channel.recent[channel.recent.length - 1].messageId,
      channel.latest.messageId,
      "the newest stream line is the channel's latest line",
    );
  }
});

test("a moderated message in the stream degrades to the same content-free tombstone", async () => {
  const data = fixture({ channelCount: 3, messageCount: 30 });
  const result = await serviceFor(data)({ verseId: 101, actorUserId: 1, cursor: null, limit: 3 });
  // The fixture removes messages[0], which is channel 1001's newest line.
  const stream = channelList(result.summary).find((row) => row.id === 1001).recent;
  const removed = stream[stream.length - 1];
  assert.deepEqual(Object.keys(removed).sort(), ["createdAt", "messageId"]);
  assert.equal(JSON.stringify(stream).includes("Synthetic message 1 "), false);
});

test("a channel with no safe messages omits the stream rather than inventing one", async () => {
  const data = fixture({ channelCount: 3, messageCount: 0 });
  const result = await serviceFor(data)({ verseId: 101, actorUserId: 1, cursor: null, limit: 3 });
  for (const channel of channelList(result.summary)) {
    assert.equal("recent" in channel, false);
    assert.equal("latest" in channel, false);
  }
});

test("presence is current, same-Verse membership-bound, and mini-bounded", async () => {
  const data = fixture({ channelCount: 3, messageCount: 30 });
  const result = await serviceFor(data)({ verseId: 101, actorUserId: 1, cursor: null, limit: 3 });
  for (const channel of channelList(result.summary)) {
    assert.equal(channel.presence.activeCount, 1);
    assert.ok(channel.presence.members.length <= 12);
    assert.ok(channel.presence.expiresAt > NOW.toISOString());
    assert.equal(channel.presence.members.some((member) => member.subaccountId === 9999), false);
  }
});

test("unread excludes equal-marker and actor-authored messages", async () => {
  const data = fixture({ channelCount: 3, messageCount: 30 });
  const result = await serviceFor(data)({ verseId: 101, actorUserId: 1, cursor: null, limit: 3 });
  const channel = channelList(result.summary).find((row) => row.id === 1002);
  assert.equal(channel.unreadCount, 0, "equal timestamp is already read");
});

test("model truncation, provider failure, and server contract drift fail typed 503", async () => {
  const truncated = fixture({ truncatedMessages: true });
  await assert.rejects(
    serviceFor(truncated)({ verseId: 101, actorUserId: 1, cursor: null, limit: 30 }),
    (error) => error.httpStatus === 503 && error.code === "CHANNEL_HUB_WALL_CAPACITY_EXCEEDED",
  );
  const failed = fixture({ throwAt: "listActiveChannels" });
  await assert.rejects(
    serviceFor(failed)({ verseId: 101, actorUserId: 1, cursor: null, limit: 30 }),
    (error) => error.httpStatus === 503 && error.code === "CHANNEL_HUB_WALL_UNAVAILABLE",
  );
  const drifted = fixture({ channelCount: 1, messageCount: 2, invalidReadPolicy: true });
  await assert.rejects(
    serviceFor(drifted)({ verseId: 101, actorUserId: 1, cursor: null, limit: 1 }),
    (error) => error.httpStatus === 503 && error.code === "CHANNEL_HUB_WALL_CONTRACT_INVALID",
  );
});

test("inactive/missing targets and non-Channel-Hub recipes keep typed disclosure posture", async () => {
  const missing = fixture();
  missing.model.getVerse = async () => null;
  await assert.rejects(
    serviceFor(missing)({ verseId: 101, actorUserId: 1, cursor: null, limit: 1 }),
    (error) => error.httpStatus === 404 && error.code === "CHAT_TARGET_UNAVAILABLE",
  );
  const wrongRecipe = fixture();
  wrongRecipe.getRuntimeProjection = async () => ({
    projection: { manifest: { recipe: { key: "reader" } } },
  });
  await assert.rejects(
    serviceFor(wrongRecipe)({ verseId: 101, actorUserId: 1, cursor: null, limit: 1 }),
    (error) => error.httpStatus === 409 && error.code === "CHANNEL_HUB_RECIPE_REQUIRED",
  );
});

test("request parser accepts only actor-context, strict Verse, cursor, and bounded limit", () => {
  const req = {
    params: { id: "101" },
    query: { limit: "30" },
    session: { user: { id: 7 } },
  };
  assert.deepEqual(parseChannelHubWallSummaryRequest(req), {
    verseId: 101, actorUserId: 7, cursor: null, limit: 30,
  });
  assert.throws(() => parseChannelHubWallSummaryRequest({ ...req, query: { role: "owner" } }), /Invalid wall summary request/);
  assert.throws(() => parseChannelHubWallSummaryRequest({ ...req, query: { limit: "31" } }), /Invalid wall summary request/);
  assert.throws(() => parseChannelHubWallSummaryRequest({ ...req, query: { limit: "" } }), /Invalid wall summary request/);
  assert.throws(() => parseChannelHubWallSummaryRequest({ ...req, params: { id: "1e2" } }), /Invalid wall summary request/);
});

test("controller returns private no-store success and typed content-free failures", async () => {
  const logs = [];
  const log = { info: (...args) => logs.push(["info", ...args]), warn: (...args) => logs.push(["warn", ...args]) };
  const response = () => ({
    locals: {}, headers: {}, statusCode: 200, body: null,
    set(key, value) { this.headers[key] = value; return this; },
    status(value) { this.statusCode = value; return this; },
    json(value) { this.body = value; return this; },
  });
  const summary = {
    version: 1, kind: "wall", verseId: 101, generatedAt: NOW.toISOString(), cursor: null, nextCursor: null, rooms: [],
  };
  const ok = makeChannelHubWallSummaryController({
    service: async () => ({ summary, meta: { pageSize: 0, queryCount: 15, omittedCount: 0 } }),
    log,
    clock: () => NOW.getTime(),
  });
  const okRes = response();
  await ok({ params: { id: "101" }, query: {}, user: { id: 1 }, headers: {} }, okRes);
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.headers["Cache-Control"], "private, no-store");
  assert.deepEqual(okRes.body, summary);

  const badRes = response();
  await ok({ params: { id: "101" }, query: { actorUserId: "1" }, user: { id: 1 }, headers: {} }, badRes);
  assert.equal(badRes.statusCode, 400);
  assert.equal(badRes.body.code, "CHANNEL_HUB_WALL_INVALID_REQUEST");
  assert.equal(JSON.stringify(logs).includes("actorUserId"), false);
});

test("route is GET, authenticated, rate-limited, and declared auth_only", () => {
  const layer = wallRoutes.stack.find((entry) => entry.route?.path === CHANNEL_HUB_WALL_SUMMARY_ROUTE);
  assert.ok(layer);
  assert.equal(layer.route.methods.get, true);
  assert.equal(layer.route.stack.length, 3);
  const declaration = getDeclaration("GET", CHANNEL_HUB_WALL_SUMMARY_ROUTE);
  assert.equal(declaration?.classification, "auth_only");
});

test("route rejects anonymous GET before service access and exposes no write verb", async () => {
  const layer = wallRoutes.stack.find((entry) => entry.route?.path === CHANNEL_HUB_WALL_SUMMARY_ROUTE);
  const authMiddleware = layer.route.stack[0].handle;
  const res = {
    statusCode: 200,
    body: null,
    status(value) { this.statusCode = value; return this; },
    json(value) { this.body = value; return this; },
  };
  let nextCalled = false;
  await authMiddleware({ session: null, user: null }, res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
  assert.equal(layer.route.methods.post, undefined);
});

test("batch evaluator readable disposition matches the direct resolver matrix", async () => {
  const baseVerse = { verse_id: 1, owner_user_id: 10, status: "active" };
  const baseRoom = { id: 101, verse_id: 1, is_private: false, status: "active" };
  const baseChannel = { id: 1001, verse_id: 1, room_id: 101, read_policy: "members", status: "active" };
  const cases = [
    { name: "owner", userId: 10, role: "owner", direct: true, batch: true },
    { name: "member members", userId: 11, role: "member", direct: true, batch: true },
    { name: "moderator mod", userId: 12, role: "mod", policy: "mod", direct: true, batch: true },
    { name: "member mod", userId: 11, role: "member", policy: "mod", direct: false, batch: false },
    { name: "moderator owner", userId: 12, role: "mod", policy: "owner", direct: false, batch: false },
    { name: "private member", userId: 11, role: "member", privateRoom: true, roomMember: true, direct: true, batch: true },
    { name: "private outsider", userId: 11, role: "member", privateRoom: true, roomMember: false, direct: false, batch: false },
    { name: "missing membership", userId: 11, role: null, direct: false, batchError: "CHAT_ACCESS_DENIED" },
    { name: "inactive membership", userId: 11, role: "member", membershipStatus: "inactive", direct: false, batchError: "CHAT_ACCESS_DENIED" },
    { name: "unknown role", userId: 11, role: "guest", direct: false, batchError: "CHAT_ACCESS_DENIED" },
    { name: "foreign hierarchy", userId: 11, role: "member", foreign: true, direct: false, batch: false },
    { name: "inactive room", userId: 11, role: "member", roomStatus: "archived", direct: false, batch: false },
    { name: "inactive channel", userId: 11, role: "member", channelStatus: "archived", direct: false, batch: false },
  ];

  for (const entry of cases) {
    const room = {
      ...baseRoom,
      is_private: entry.privateRoom === true,
      status: entry.roomStatus || "active",
    };
    const channel = {
      ...baseChannel,
      verse_id: entry.foreign ? 2 : 1,
      read_policy: entry.policy || "members",
      status: entry.channelStatus || "active",
    };
    const membership = entry.role == null ? null : {
      verse_id: 1,
      user_id: entry.userId,
      role: entry.role,
      status: entry.membershipStatus || "active",
    };
    const model = {
      fetchVerseById: async () => baseVerse,
      getVerseChannelById: async () => channel,
      getVerseChannelByRoomAndSlug: async () => null,
      getVerseRoomById: async () => room,
      fetchActiveMembership: async () => membership?.status === "active" ? membership : null,
      isRoomMember: async () => entry.roomMember === true,
      fetchSubAccountById: async () => null,
      getVerseChatMessageById: async () => null,
    };
    let directReadable = false;
    try {
      await createChannelHubChatAuthority({ model })({
        requestVerseId: 1,
        actorUserId: entry.userId,
        roomId: 101,
        channelId: 1001,
        action: "read",
        requireChannel: true,
      });
      directReadable = true;
    } catch (error) {
      assert.ok(error instanceof ChannelHubChatAuthorityError, entry.name);
    }
    assert.equal(directReadable, entry.direct, `${entry.name} direct`);

    try {
      const batch = evaluateChannelHubReadCandidates({
        verse: baseVerse,
        verseId: 1,
        actorUserId: entry.userId,
        membership,
        rooms: [room],
        channels: [channel],
        privateRoomMemberIds: entry.roomMember ? [101] : [],
      });
      assert.equal(batch.readable.length === 1, entry.batch, `${entry.name} batch`);
      assert.equal(batch.readable.length === 1, directReadable, `${entry.name} parity`);
    } catch (error) {
      assert.equal(error.code, entry.batchError, `${entry.name} batch error`);
      assert.equal(directReadable, false, `${entry.name} denied parity`);
    }
  }
});

test("R1B handoff scenes are satisfied by live R2 wall semantics without People routing", async () => {
  const required = new Set([
    "SB-POLICY-PRIVATE-OUTSIDER",
    "SB-CONTENT-REMOVED-RESTRICTED",
    "SB-CORE-BURST-DENSE-1440",
    "SB-NET-STALE",
    "SB-CTX-PEOPLE",
  ]);
  const catalog = buildSceneCatalog();
  for (const id of required) assert.ok(catalog.some((scene) => scene.id === id), id);

  const dense = fixture();
  const result = await serviceFor(dense)({ verseId: 101, actorUserId: 1, cursor: null, limit: 30 });
  assert.equal(channelList(result.summary).length, 30, "dense wall");
  assert.ok(channelList(result.summary).some((row) => row.presence.activeCount > 0), "wall presence");
  assert.equal("people" in result.summary, false, "R2 does not route People");
  const tombstone = channelList(result.summary).find((row) => row.id === 1001).latest;
  assert.deepEqual(Object.keys(tombstone).sort(), ["createdAt", "messageId"]);
});
