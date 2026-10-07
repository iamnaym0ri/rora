#!/usr/bin/env node

import assert from "node:assert/strict";
import test from "node:test";

process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test_service_role_key_placeholder";

const {
  CHANNEL_HUB_DOCK_ERROR_CODES,
  ChannelHubDockError,
} = await import("../verseArch/channelHub/dock/dockErrors.js");
const {
  channelHubDockProjectionSchema,
} = await import("../verseArch/channelHub/dock/dockSchemas.js");
const {
  makeChannelHubDockService,
  __test: dockServiceTest,
} = await import("../verseArch/channelHub/dock/dockService.js");
const {
  makeChannelHubDockController,
  parseChannelHubDockRequest,
} = await import("../verseArch/channelHub/dock/dockController.js");
const {
  CHANNEL_HUB_DOCK_ROUTE,
} = await import("../verseArch/channelHub/dock/dockRoutes.js");
const {
  createChannelHubDockModel,
} = await import("../verseArch/channelHub/dock/dockModel.js");
const {
  getDeclaration,
} = await import("../verseArch/configCore/routeCapabilityRegistry.js");

const NOW = new Date("2026-07-23T18:00:00.000Z");
const VERSE_ID = 41;
const ROOM_ID = 501;
const CHANNEL_ID = 601;
const ACTOR_USER_ID = 11;

function uuid(index) {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

function counted(rows) {
  return { rows, count: rows.length };
}

function fixture({
  rowCount = 16,
  roomPrivate = false,
  admitPrivate = true,
  readPolicy = "members",
  actorRole = "member",
  recipeKey = "channel_hub",
  verseId = VERSE_ID,
  channelVerseId = VERSE_ID,
  roomVerseId = VERSE_ID,
  actorMembership = true,
  foreignSender = false,
  archived = false,
  failAt = null,
} = {}) {
  const calls = [];
  const call = (name, value) => {
    calls.push(name);
    if (failAt === name) throw new Error("synthetic dependency failure");
    return value;
  };
  const membership = actorMembership
    ? {
        id: 1,
        verse_id: verseId,
        user_id: ACTOR_USER_ID,
        role: actorRole,
        subaccount_id: 7001,
        status: "active",
      }
    : null;
  const room = {
    id: ROOM_ID,
    verse_id: roomVerseId,
    name: "Workshop",
    is_private: roomPrivate,
    status: archived ? "archived" : "active",
  };
  const channel = {
    id: CHANNEL_ID,
    room_id: ROOM_ID,
    verse_id: channelVerseId,
    slug: "questions",
    name: "questions",
    kind: "talk",
    topic: "Ask and answer.",
    read_policy: readPolicy,
    write_policy: "members",
    posting_mode: "chat",
    status: archived ? "archived" : "active",
  };
  const messages = Array.from({ length: rowCount }, (_, index) => ({
    id: uuid(index + 1),
    room_id: ROOM_ID,
    channel_id: CHANNEL_ID,
    sender_subaccount_id: foreignSender && index === 0 ? 9901 : 7002 + (index % 3),
    content: `Recent activity ${index + 1}`,
    created_at: new Date(NOW.getTime() - index * 1_000).toISOString(),
    sender: {
      id: foreignSender && index === 0 ? 9901 : 7002 + (index % 3),
      user_id: 22 + index,
      verse_id: foreignSender && index === 0 ? 99 : verseId,
      profiledata: {
        displayName: foreignSender && index === 0 ? "Foreign Secret" : `Member ${index + 1}`,
        email: `private-${index}@invalid.test`,
      },
    },
  }));
  const moderation = messages[1]
    ? [{
        subject_id: messages[1].id,
        visibility_state: "removed",
        decision_state: "decided",
      }]
    : [];
  const presenceRows = [
    { channel_key: "41:501:601", subaccount_id: 7101, last_seen_at: "2026-07-23T17:59:55.000Z" },
    { channel_key: "41:501:601", subaccount_id: 7101, last_seen_at: "2026-07-23T17:59:58.000Z" },
    { channel_key: "41:501:601", subaccount_id: 9902, last_seen_at: "2026-07-23T17:59:57.000Z" },
  ];
  const presenceMemberships = [
    { verse_id: verseId, user_id: 101, subaccount_id: 7101, status: "active" },
    { verse_id: 99, user_id: 202, subaccount_id: 9902, status: "active" },
  ];
  const subaccounts = [
    { id: 7101, user_id: 101, verse_id: verseId, profiledata: { displayName: "Here Now", email: "secret@invalid.test" } },
    { id: 9902, user_id: 202, verse_id: 99, profiledata: { displayName: "Foreign Presence" } },
  ];
  const attachmentMessage = messages[2] || messages[0];
  const attachments = attachmentMessage
    ? [{
        messageId: attachmentMessage.id,
        attachmentId: uuid(9_001),
        displayName: "field-notes.pdf",
        mediaClass: "document",
        mimeType: "application/pdf",
        sizeBytes: 42_000,
        storageObjectKey: "must-not-project",
      }]
    : [];
  const model = {
    getVerse: async () => call("getVerse", {
      verse_id: verseId,
      owner_user_id: 99,
      template_key: "channel_hub",
      status: "active",
      is_predefined: false,
    }),
    getActiveMembership: async () => call("getActiveMembership", membership),
    getRoom: async () => call("getRoom", room),
    getChannel: async () => call("getChannel", channel),
    listPrivateRoomMemberships: async () => call(
      "listPrivateRoomMemberships",
      counted(roomPrivate && admitPrivate
        ? [{ room_id: ROOM_ID, user_id: ACTOR_USER_ID, status: "active" }]
        : []),
    ),
    listRecentMessages: async () => call("listRecentMessages", messages),
    listModerationStates: async () => call("listModerationStates", counted(moderation)),
    listReadMarkers: async () => call("listReadMarkers", counted([{
      channel_id: CHANNEL_ID,
      user_id: ACTOR_USER_ID,
      verse_id: verseId,
      last_read_at: "2026-07-23T17:50:00.000Z",
    }])),
    countUnreadMessages: async () => call("countUnreadMessages", 23),
    listActivePresence: async () => call("listActivePresence", counted(presenceRows)),
    listActiveMembershipsBySubaccount: async () => call(
      "listActiveMembershipsBySubaccount",
      counted(presenceMemberships),
    ),
    listSubaccounts: async () => call("listSubaccounts", counted(subaccounts)),
    listMessageAttachments: async () => call("listMessageAttachments", attachments),
  };
  const getRuntimeProjection = async () => ({
    projection: { manifest: { recipe: { key: recipeKey } } },
  });
  return {
    verseId,
    room,
    channel,
    messages,
    calls,
    model,
    getRuntimeProjection,
  };
}

function serviceFor(data) {
  return makeChannelHubDockService({
    model: data.model,
    getRuntimeProjection: data.getRuntimeProjection,
    now: () => new Date(NOW),
  });
}

async function project(data) {
  return serviceFor(data)({
    verseId: data.verseId,
    actorUserId: ACTOR_USER_ID,
    roomId: ROOM_ID,
    channelId: CHANNEL_ID,
  });
}

test("dock schema accepts the strict safe projection and rejects unknown/tombstone content", () => {
  const data = fixture({ rowCount: 1 });
  return project(data).then(({ projection }) => {
    assert.deepEqual(channelHubDockProjectionSchema.parse(projection), projection);
    assert.throws(() => channelHubDockProjectionSchema.parse({
      ...projection,
      storagePath: "private/object",
    }));
    assert.throws(() => channelHubDockProjectionSchema.parse({
      ...projection,
      activity: [{
        messageId: uuid(1),
        createdAt: NOW.toISOString(),
        state: "removed",
        safeText: "must not survive",
      }],
    }));
  });
});

test("maximum activity is chronological, bounded, tombstoned, same-Instance, and allowlisted", async () => {
  const data = fixture({ rowCount: 16, foreignSender: true });
  const { projection, meta } = await project(data);
  assert.equal(meta.queryCount, dockServiceTest.FIXED_PRODUCTION_QUERY_COUNT);
  assert.equal(meta.queryCount, 17);
  assert.equal(projection.activity.length, 15, "foreign sender is omitted");
  assert.equal(projection.activity.some((row) => row.state === "removed"), true);
  const removed = projection.activity.find((row) => row.state === "removed");
  assert.deepEqual(Object.keys(removed).sort(), ["createdAt", "messageId", "state"]);
  assert.equal(projection.activity[0].createdAt < projection.activity.at(-1).createdAt, true);
  assert.equal(projection.unreadCount, 23);
  assert.equal(projection.presence.activeCount, 1);
  assert.equal(projection.presence.members[0].displayName, "Here Now");
  assert.equal(JSON.stringify(projection).includes("Foreign"), false);
  assert.equal(JSON.stringify(projection).includes("private-"), false);
  assert.equal(JSON.stringify(projection).includes("storage"), false);
  const attachment = projection.activity.flatMap((row) => row.attachments || [])[0];
  assert.deepEqual(Object.keys(attachment).sort(), [
    "access", "id", "mediaClass", "mimeType", "name", "sizeBytes",
  ]);
});

test("one-row and maximum-row projections execute the same thirteen model reads", async () => {
  const one = fixture({ rowCount: 1 });
  const maximum = fixture({ rowCount: 16 });
  await project(one);
  await project(maximum);
  const expected = [
    "getVerse",
    "getActiveMembership",
    "getRoom",
    "getChannel",
    "listPrivateRoomMemberships",
    "listRecentMessages",
    "listModerationStates",
    "listReadMarkers",
    "countUnreadMessages",
    "listActivePresence",
    "listMessageAttachments",
    "listActiveMembershipsBySubaccount",
    "listSubaccounts",
  ];
  assert.deepEqual([...one.calls].sort(), [...expected].sort());
  assert.deepEqual([...maximum.calls].sort(), [...expected].sort());
  assert.equal(one.calls.some((name) => /^(upsert|insert|update|mark)/i.test(name)), false);
  assert.equal(maximum.calls.some((name) => /^(upsert|insert|update|mark)/i.test(name)), false);
});

test("authoritative unread count uses the explicit sender relationship and same-Verse inner fence", async () => {
  const calls = [];
  const query = {
    count: 15,
    error: null,
    eq(field, value) { calls.push(["eq", field, value]); return this; },
    neq(field, value) { calls.push(["neq", field, value]); return this; },
    gt(field, value) { calls.push(["gt", field, value]); return this; },
    not(field, operator, value) { calls.push(["not", field, operator, value]); return this; },
  };
  const client = {
    from(table) {
      calls.push(["from", table]);
      return {
        select(columns, options) {
          calls.push(["select", columns, options]);
          return query;
        },
      };
    },
  };
  const model = createChannelHubDockModel(client, {
    attachments: { listCommittedForMessages: async () => [] },
  });
  assert.equal(await model.countUnreadMessages({
    verseId: VERSE_ID,
    roomId: ROOM_ID,
    channelId: CHANNEL_ID,
    actorSubaccountId: 7001,
    lastReadAt: "2026-07-23T17:50:00.000Z",
  }), 15);
  const select = calls.find(([kind]) => kind === "select");
  assert.match(
    select[1],
    /verse_sub_accounts!verse_chat_messages_sender_subaccount_id_fkey!inner\(verse_id\)/,
  );
  assert.deepEqual(
    calls.find(([kind, field]) => kind === "eq" && field === "sender.verse_id"),
    ["eq", "sender.verse_id", VERSE_ID],
  );
  // Media safety (contract §3.2): unread is counted in delivery order, and a
  // message held under a media admission (visible_at NULL) is not unread.
  assert.deepEqual(calls.find(([kind]) => kind === "not"), ["not", "visible_at", "is", null]);
  assert.deepEqual(calls.find(([kind]) => kind === "gt"), ["gt", "visible_at", "2026-07-23T17:50:00.000Z"]);
});

for (const [label, options, expectedCode, expectedStatus] of [
  ["private outsider", { roomPrivate: true, admitPrivate: false }, CHANNEL_HUB_DOCK_ERROR_CODES.TARGET_UNAVAILABLE, 404],
  ["member blocked by mod policy", { readPolicy: "mod" }, CHANNEL_HUB_DOCK_ERROR_CODES.TARGET_UNAVAILABLE, 404],
  ["missing membership", { actorMembership: false }, CHANNEL_HUB_DOCK_ERROR_CODES.ACCESS_DENIED, 403],
  ["archived hierarchy", { archived: true }, CHANNEL_HUB_DOCK_ERROR_CODES.TARGET_UNAVAILABLE, 404],
  ["foreign channel Verse", { channelVerseId: 99 }, CHANNEL_HUB_DOCK_ERROR_CODES.TARGET_UNAVAILABLE, 404],
  ["foreign room Verse", { roomVerseId: 99 }, CHANNEL_HUB_DOCK_ERROR_CODES.TARGET_UNAVAILABLE, 404],
  ["legacy recipe", { recipeKey: "aesthetic_club" }, CHANNEL_HUB_DOCK_ERROR_CODES.RECIPE_REQUIRED, 409],
]) {
  test(`${label} fails closed without a projection`, async () => {
    await assert.rejects(project(fixture(options)), (error) => (
      error instanceof ChannelHubDockError
      && error.code === expectedCode
      && error.httpStatus === expectedStatus
    ));
  });
}

test("provider uncertainty is dependency-unavailable, never empty", async () => {
  await assert.rejects(project(fixture({ failAt: "listRecentMessages" })), (error) => (
    error instanceof ChannelHubDockError
    && error.code === CHANNEL_HUB_DOCK_ERROR_CODES.UNAVAILABLE
    && error.httpStatus === 503
  ));
});

test("request parser is exact, authenticated, and exposes no client-controlled row limit", () => {
  assert.deepEqual(parseChannelHubDockRequest({
    params: { id: "41" },
    query: { roomId: "501", channelId: "601" },
    session: { user: { id: 11 } },
  }), {
    verseId: 41,
    actorUserId: 11,
    roomId: 501,
    channelId: 601,
  });
  assert.throws(() => parseChannelHubDockRequest({
    params: { id: "41" },
    query: { roomId: "501", channelId: "601", limit: "500" },
    session: { user: { id: 11 } },
  }), /Invalid live dock request/);
  assert.throws(() => parseChannelHubDockRequest({
    params: { id: "41" },
    query: { roomId: ["501"], channelId: "601" },
    session: { user: { id: 11 } },
  }), /Invalid live dock request/);
});

test("controller sets private no-store and logs only bounded operational metadata", async () => {
  const logs = [];
  const service = async () => {
    const output = await project(fixture({ rowCount: 1 }));
    return output;
  };
  const controller = makeChannelHubDockController({
    service,
    log: {
      info: (fields) => logs.push(fields),
      warn: (fields) => logs.push(fields),
    },
  });
  const headers = {};
  let payload;
  const res = {
    locals: {},
    set: (key, value) => { headers[key] = value; },
    status: () => res,
    json: (value) => { payload = value; return value; },
  };
  await controller({
    params: { id: "41" },
    query: { roomId: "501", channelId: "601" },
    session: { user: { id: 11 } },
    headers: {},
  }, res);
  assert.equal(headers["Cache-Control"], "private, no-store");
  assert.equal(payload.kind, "dock");
  const serializedLog = JSON.stringify(logs);
  for (const forbidden of ["Recent activity", "field-notes", "Workshop", "questions"]) {
    assert.equal(serializedLog.includes(forbidden), false);
  }
});

test("dock route is declared auth-only at the isolated recipe-scoped path", () => {
  assert.equal(CHANNEL_HUB_DOCK_ROUTE, "/:id/channel-hub/dock");
  assert.equal(
    getDeclaration("GET", CHANNEL_HUB_DOCK_ROUTE)?.classification,
    "auth_only",
  );
});
