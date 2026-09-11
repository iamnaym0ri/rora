import assert from "node:assert/strict";
import {
  CHAT_AUTHORITY_CODES,
  channelPolicyAllows,
  createChannelHubChatAuthority,
  normalizeChatNumericId,
  selectVerseBoundSubaccountIds,
} from "../verseArch/services/channelHubChatAuthority.js";

const worlds = {
  verses: new Map([
    [1, { verse_id: 1, owner_user_id: 10, template_key: "aesthetic_club", status: "active", is_predefined: false }],
    [2, { verse_id: 2, owner_user_id: 20, template_key: "aesthetic_club", status: "active", is_predefined: false }],
  ]),
  rooms: new Map([
    [101, { id: 101, verse_id: 1, is_private: false, status: "active", name: "main" }],
    [102, { id: 102, verse_id: 1, is_private: true, status: "active", name: "private" }],
    [201, { id: 201, verse_id: 2, is_private: false, status: "active", name: "main" }],
    [202, { id: 202, verse_id: 2, is_private: true, status: "active", name: "private" }],
  ]),
  channels: new Map([
    [1001, { id: 1001, room_id: 101, verse_id: 1, slug: "general", status: "active", read_policy: "members", write_policy: "members", posting_mode: "free" }],
    [1002, { id: 1002, room_id: 101, verse_id: 1, slug: "mods", status: "active", read_policy: "mod", write_policy: "mod", posting_mode: "free" }],
    [1003, { id: 1003, room_id: 101, verse_id: 1, slug: "owner", status: "active", read_policy: "owner", write_policy: "owner", posting_mode: "announcements" }],
    [1004, { id: 1004, room_id: 102, verse_id: 1, slug: "private", status: "active", read_policy: "members", write_policy: "members", posting_mode: "free" }],
    [2001, { id: 2001, room_id: 201, verse_id: 2, slug: "general", status: "active", read_policy: "members", write_policy: "members", posting_mode: "free" }],
    [2002, { id: 2002, room_id: 202, verse_id: 2, slug: "private", status: "active", read_policy: "members", write_policy: "members", posting_mode: "free" }],
  ]),
  memberships: [
    { id: 1, verse_id: 1, user_id: 10, role: "owner", subaccount_id: 110, status: "active" },
    { id: 2, verse_id: 1, user_id: 11, role: "member", subaccount_id: 111, status: "active" },
    { id: 3, verse_id: 1, user_id: 12, role: "mod", subaccount_id: 112, status: "active" },
    { id: 4, verse_id: 1, user_id: 13, role: "member", subaccount_id: 113, status: "inactive" },
    { id: 5, verse_id: 1, user_id: 14, role: "future_role", subaccount_id: 114, status: "active" },
    { id: 6, verse_id: 2, user_id: 20, role: "owner", subaccount_id: 220, status: "active" },
    { id: 7, verse_id: 2, user_id: 21, role: "member", subaccount_id: 221, status: "active" },
  ],
  subaccounts: new Map([
    [110, { id: 110, user_id: 10, verse_id: 1 }],
    [111, { id: 111, user_id: 11, verse_id: 1 }],
    [112, { id: 112, user_id: 12, verse_id: 1 }],
    [114, { id: 114, user_id: 14, verse_id: 1 }],
    [220, { id: 220, user_id: 20, verse_id: 2 }],
    [221, { id: 221, user_id: 21, verse_id: 2 }],
  ]),
  roomMembers: new Set(["102:11", "202:21"]),
  messages: new Map([
    ["m-a", { id: "m-a", room_id: 101, channel_id: 1001 }],
    ["m-a-mod", { id: "m-a-mod", room_id: 101, channel_id: 1002 }],
    ["m-b", { id: "m-b", room_id: 201, channel_id: 2001 }],
  ]),
};

function makeModel(overrides = {}) {
  const calls = [];
  const model = {
    calls,
    async fetchVerseById(id) { calls.push("verse"); return worlds.verses.get(Number(id)) || null; },
    async getVerseChannelById({ channelId }) { calls.push("channel"); return worlds.channels.get(Number(channelId)) || null; },
    async getVerseChannelByRoomAndSlug({ roomId, slug }) {
      calls.push("channel");
      return [...worlds.channels.values()].find((row) => Number(row.room_id) === Number(roomId) && row.slug === slug) || null;
    },
    async getVerseRoomById({ roomId }) { calls.push("room"); return worlds.rooms.get(Number(roomId)) || null; },
    async fetchActiveMembership(verseId, userId) {
      calls.push("membership");
      return worlds.memberships.find((row) => Number(row.verse_id) === Number(verseId) && Number(row.user_id) === Number(userId) && row.status === "active") || null;
    },
    async isRoomMember({ roomId, userId }) { calls.push("room_membership"); return worlds.roomMembers.has(`${roomId}:${userId}`); },
    async fetchSubAccountById({ subAccId }) { calls.push("subaccount"); return worlds.subaccounts.get(Number(subAccId)) || null; },
    async getVerseChatMessageById({ messageId }) { calls.push("reply"); return worlds.messages.get(String(messageId)) || null; },
    ...overrides,
  };
  return model;
}

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  process.stdout.write(`  ✓ ${name}\n`);
}

async function expectDenied(resolve, input, code, status) {
  await assert.rejects(
    () => resolve(input),
    (error) => error?.code === code && error?.httpStatus === status && !String(error?.message || "").includes("Verse 2"),
  );
}

process.stdout.write("\nChannel Hub security authority contract\n");

await test("numeric identifiers reject mixed coercion", async () => {
  assert.throws(() => normalizeChatNumericId("1x"), (error) => error.code === CHAT_AUTHORITY_CODES.INVALID_COORDINATE);
  assert.throws(() => normalizeChatNumericId("1e0"), (error) => error.code === CHAT_AUTHORITY_CODES.INVALID_COORDINATE);
  assert.equal(normalizeChatNumericId("001"), 1);
});

await test("policy defaults and unknown roles fail closed", async () => {
  assert.equal(channelPolicyAllows({ policy: undefined, role: "member" }), false);
  assert.equal(channelPolicyAllows({ policy: "members", role: null }), false);
  assert.equal(channelPolicyAllows({ policy: "members", role: "member" }), true);
});

await test("sender/profile projections retain only Verse-bound subaccounts", async () => {
  const subaccounts = [
    { id: 110, user_id: 10, verse_id: 1 },
    { id: 111, user_id: 11, verse_id: 1 },
    { id: 220, user_id: 20, verse_id: 2 },
  ];
  assert.deepEqual(
    selectVerseBoundSubaccountIds({ verseId: 1, subaccounts }),
    [110, 111],
  );
  assert.deepEqual(
    selectVerseBoundSubaccountIds({
      verseId: 1,
      subaccounts,
      memberships: [
        { verse_id: 1, user_id: 10, subaccount_id: 110 },
        { verse_id: 1, user_id: 999, subaccount_id: 111 },
        { verse_id: 1, user_id: 20, subaccount_id: 220 },
      ],
    }),
    [110],
  );
});

await test("owner, member, moderator, private member, and announcement owner positives", async () => {
  const resolve = createChannelHubChatAuthority({ model: makeModel() });
  assert.equal((await resolve({ requestVerseId: 1, actorUserId: 10, roomId: 101, channelId: 1001 })).role, "owner");
  assert.equal((await resolve({ requestVerseId: 1, actorUserId: 11, roomId: 101, channelId: 1001 })).role, "member");
  assert.equal((await resolve({ requestVerseId: 1, actorUserId: 12, roomId: 101, channelId: 1002 })).role, "mod");
  assert.equal((await resolve({ requestVerseId: 1, actorUserId: 11, roomId: 102, channelId: 1004 })).room.is_private, true);
  assert.equal((await resolve({ requestVerseId: 1, actorUserId: 10, roomId: 101, channelId: 1003, action: "write" })).senderSubaccount.id, 110);
});

await test("owner A and member A cannot use Verse B targets under Verse A", async () => {
  const resolve = createChannelHubChatAuthority({ model: makeModel() });
  await expectDenied(resolve, { requestVerseId: 1, actorUserId: 10, roomId: 201, channelId: 2001 }, CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE, 404);
  await expectDenied(resolve, { requestVerseId: 1, actorUserId: 11, roomId: 201, channelId: 2001, action: "write" }, CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE, 404);
});

await test("nonmember, inactive membership, and unknown role are denied", async () => {
  const resolve = createChannelHubChatAuthority({ model: makeModel() });
  for (const actorUserId of [99, 13, 14]) {
    await expectDenied(resolve, { requestVerseId: 1, actorUserId, roomId: 101, channelId: 1001 }, CHAT_AUTHORITY_CODES.ACCESS_DENIED, 403);
  }
});

await test("private-room outsider is denied while a private-room member succeeds", async () => {
  const resolve = createChannelHubChatAuthority({ model: makeModel() });
  await expectDenied(resolve, { requestVerseId: 1, actorUserId: 12, roomId: 102, channelId: 1004 }, CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE, 404);
  assert.equal((await resolve({ requestVerseId: 1, actorUserId: 11, roomId: 102, channelId: 1004 })).role, "member");
});

await test("channel/room and room/Verse mismatches are content-minimizing 404s", async () => {
  const resolve = createChannelHubChatAuthority({ model: makeModel() });
  await expectDenied(resolve, { requestVerseId: 1, actorUserId: 10, roomId: 102, channelId: 1001 }, CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE, 404);
  await expectDenied(resolve, { requestVerseId: 2, actorUserId: 20, roomId: 101, channelId: 1001 }, CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE, 404);
});

await test("members cannot read/write mod or owner channels; mod cannot use owner channel", async () => {
  const resolve = createChannelHubChatAuthority({ model: makeModel() });
  for (const action of ["read", "write"]) {
    await expectDenied(resolve, { requestVerseId: 1, actorUserId: 11, roomId: 101, channelId: 1002, action }, CHAT_AUTHORITY_CODES.ACCESS_DENIED, 403);
    await expectDenied(resolve, { requestVerseId: 1, actorUserId: 11, roomId: 101, channelId: 1003, action }, CHAT_AUTHORITY_CODES.ACCESS_DENIED, 403);
  }
  await expectDenied(resolve, { requestVerseId: 1, actorUserId: 12, roomId: 101, channelId: 1003, action: "write" }, CHAT_AUTHORITY_CODES.ACCESS_DENIED, 403);
});

await test("sender subaccount Verse and actor mismatches fail before write", async () => {
  const resolve = createChannelHubChatAuthority({ model: makeModel() });
  await expectDenied(resolve, { requestVerseId: 1, actorUserId: 11, roomId: 101, channelId: 1001, action: "write", senderSubaccountId: 220 }, CHAT_AUTHORITY_CODES.ACCESS_DENIED, 403);
  const wrongUserModel = makeModel({
    async fetchSubAccountById({ subAccId }) { return { id: Number(subAccId), user_id: 999, verse_id: 1 }; },
  });
  await expectDenied(createChannelHubChatAuthority({ model: wrongUserModel }), { requestVerseId: 1, actorUserId: 11, roomId: 101, channelId: 1001, action: "write" }, CHAT_AUTHORITY_CODES.ACCESS_DENIED, 403);
});

await test("reply target must share the authoritative room and channel", async () => {
  const resolve = createChannelHubChatAuthority({ model: makeModel() });
  assert.equal((await resolve({ requestVerseId: 1, actorUserId: 11, roomId: 101, channelId: 1001, action: "write", replyToMessageId: "m-a" })).replyTarget.id, "m-a");
  await expectDenied(resolve, { requestVerseId: 1, actorUserId: 12, roomId: 101, channelId: 1002, action: "write", replyToMessageId: "m-a" }, CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE, 404);
  await expectDenied(resolve, { requestVerseId: 1, actorUserId: 11, roomId: 101, channelId: 1001, action: "write", replyToMessageId: "m-b" }, CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE, 404);
});

await test("presence cannot be authorized across instances", async () => {
  const resolve = createChannelHubChatAuthority({ model: makeModel() });
  await expectDenied(resolve, { requestVerseId: 1, actorUserId: 11, roomId: 201, channelId: 2001, action: "presence" }, CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE, 404);
  assert.equal((await resolve({ requestVerseId: 1, actorUserId: 11, roomId: 101, channelId: 1001, action: "presence" })).senderSubaccount.id, 111);
});

await test("access requests skip only channel policy, never hierarchy or private-room identity", async () => {
  const resolve = createChannelHubChatAuthority({ model: makeModel() });
  const allowed = await resolve({ requestVerseId: 1, actorUserId: 11, channelId: 1003, action: "access_request", requireChannel: true });
  assert.equal(allowed.channel.id, 1003);
  assert.equal(allowed.senderSubaccount.id, 111);
  await expectDenied(resolve, { requestVerseId: 1, actorUserId: 11, channelId: 2001, action: "access_request", requireChannel: true }, CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE, 404);
  await expectDenied(resolve, { requestVerseId: 1, actorUserId: 12, channelId: 1004, action: "access_request", requireChannel: true }, CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE, 404);
});

await test("hierarchy resolves before membership and no denial reaches a write", async () => {
  const model = makeModel();
  const resolve = createChannelHubChatAuthority({ model });
  await expectDenied(resolve, { requestVerseId: 1, actorUserId: 11, roomId: 201, channelId: 2001, action: "write" }, CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE, 404);
  assert.deepEqual(model.calls, ["verse", "channel", "room"]);
  assert.equal(model.calls.includes("insert"), false);
});

process.stdout.write(`\nChannel Hub security authority contract — ${passed}/${passed} passed\n`);
