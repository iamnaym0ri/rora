// Look Into: the Channel Hub adapter reads the seat's own posting history in
// its first round trip, stops there when the seat never posted, and reads
// private-room admissions only when the Verse has private rooms. The Channel
// Hub authority still decides for every seat that has posting history.
//
// The real adapter (`listRecipeCommunicationTargets` with the Channel Hub
// profile) and the real `evaluateChannelHubReadCandidates` run. The wall summary
// model is mocked; the own-history scan goes through a recording Supabase
// double. Every read waits until the test releases it, one round trip at a
// time, so the test sees which reads share a round trip. Everything is synthetic.

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const state = { world: null, held: [], calls: [] };
  const hold = (name, answer) => new Promise((resolve, reject) => {
    state.held.push({ name, release: () => { try { resolve(answer()); } catch (error) { reject(error); } } });
  });
  const counted = (rows) => ({ rows, count: rows.length });
  const idSet = (ids) => new Set((ids || []).map(Number));
  // Answers as the real model's queries would (same filters), from `state.world`.
  state.model = {
    getActiveMembership: vi.fn(({ verseId, userId }) => hold("getActiveMembership", () => state.world.memberships.find((row) => (
      row.verse_id === verseId && row.user_id === userId && row.status === "active"
    )) || null)),
    listActiveRooms: vi.fn(({ verseId }) => hold("listActiveRooms", () => counted(state.world.rooms.filter((room) => (
      room.verse_id === verseId && room.status === "active"
    ))))),
    listActiveChannels: vi.fn(({ verseId }) => hold("listActiveChannels", () => counted(state.world.channels.filter((channel) => (
      channel.verse_id === verseId && channel.status === "active"
    ))))),
    listPrivateRoomMemberships: vi.fn(({ userId, roomIds }) => hold("listPrivateRoomMemberships", () => counted(state.world.admissions.filter((row) => (
      row.user_id === userId && row.status === "active" && idSet(roomIds).has(row.room_id)
    ))))),
    listChannelMessages: vi.fn(({ channelIds }) => hold("listChannelMessages", () => counted(state.world.messages
      .filter((message) => idSet(channelIds).has(message.channel_id))
      .sort((left, right) => (left.created_at < right.created_at ? 1 : -1))
      .map((message) => ({
        ...message,
        sender: state.world.subaccounts.find((subaccount) => subaccount.id === message.sender_subaccount_id) || null,
      }))))),
    listReadMarkers: vi.fn(({ verseId, userId, channelIds }) => hold("listReadMarkers", () => counted(state.world.readMarkers.filter((row) => (
      row.verse_id === verseId && row.user_id === userId && idSet(channelIds).has(row.channel_id)
    ))))),
  };
  return state;
});

vi.mock("../shared/db.js", () => {
  const compare = (left, right) => (left === right ? 0 : (left < right ? -1 : 1));
  const tables = () => ({ verse_chat_messages: h.world.messages });
  function evaluate(record) {
    let rows = (tables()[record.table] || []).map((row) => ({ ...row }));
    const orders = [];
    let limit = null;
    for (const [op, column, value, extra] of record.ops) {
      if (op === "select") continue;
      if (op === "eq") rows = rows.filter((row) => String(row[column]) === String(value));
      else if (op === "in") {
        const wanted = new Set(value.map(String));
        rows = rows.filter((row) => wanted.has(String(row[column])));
      } else if (op === "not" && value === "is") rows = rows.filter((row) => (row[column] ?? null) !== extra);
      else if (op === "order") orders.push([column, value?.ascending !== false]);
      else if (op === "limit") limit = column;
      else throw new Error(`db double: unsupported ${op} on ${record.table}`);
    }
    rows.sort((left, right) => {
      for (const [column, ascending] of orders) {
        const order = compare(left[column], right[column]);
        if (order) return ascending ? order : -order;
      }
      return 0;
    });
    if (limit != null) rows = rows.slice(0, limit);
    return { data: rows, error: null };
  }
  function builder(table) {
    const record = { table, ops: [] };
    h.calls.push(record);
    let execution = null;
    // A query is issued when it is awaited (then), as with supabase-js.
    const execute = () => {
      execution ??= new Promise((resolve, reject) => {
        h.held.push({ name: `db:${table}`, release: () => { try { resolve(evaluate(record)); } catch (error) { reject(error); } } });
      });
      return execution;
    };
    const proxy = new Proxy({}, {
      get(_target, prop) {
        if (prop === "then") return (onFulfilled, onRejected) => execute().then(onFulfilled, onRejected);
        return (...args) => { record.ops.push([prop, ...args]); return proxy; };
      },
    });
    return proxy;
  }
  return { supabase: { from: (table) => builder(table) } };
});
vi.mock("../verseArch/channelHub/wall/wallSummaryModel.js", () => ({ channelHubWallSummaryModel: h.model }));
vi.mock("../moderationArch/moderationHooks.js", () => ({ filterVerseChatMessages: vi.fn(async (rows) => rows) }));
// The work-discussion adapters share the module; they are not exercised here.
vi.mock("../verseArch/recipes/readerRuntimeService.js", () => ({ listReaderDiscussion: vi.fn() }));
vi.mock("../verseArch/recipes/showcaseRuntimeService.js", () => ({ listShowcaseDiscussion: vi.fn() }));

import { filterVerseChatMessages } from "../moderationArch/moderationHooks.js";
import { listRecipeCommunicationTargets } from "../roraArch/services/lookIntoCommunicationService.js";
import { resolveLookIntoCommunicationProfile } from "../roraArch/contracts/lookIntoCommunicationContract.js";
import {
  CHAT_AUTHORITY_CODES,
  ChannelHubChatAuthorityError,
  evaluateChannelHubReadCandidates,
} from "../verseArch/services/channelHubChatAuthority.js";

const CHANNEL_HUB = resolveLookIntoCommunicationProfile({ recipeKey: "channel_hub" });
const VERSE_ID = 7001;
const USER = 601; // participating member, seat 8001
const QUIET_USER = 606; // member whose seat 8006 never posted
const FORMER_USER = 602; // seat 8009 posted, then left the Verse
const seat = (id, userId) => ({ id, user_id: userId, verse_id: VERSE_ID, versetype: "aesthetic_club" });
const SEAT = seat(8001, USER);
const QUIET_SEAT = seat(8006, QUIET_USER);
const FORMER_SEAT = seat(8009, FORMER_USER);

const VERSE = {
  verse_id: VERSE_ID,
  slug: "synthetic-hub",
  status: "active",
  owner_user_id: 600,
  template_key: "aesthetic_club",
  is_predefined: false,
  governance: null,
  compiled_payload: { name: "Synthetic Hub", manifest: { recipe: { key: "channel_hub" } } },
};
const membership = (id, userId, subaccountId, status = "active") => ({
  id, verse_id: VERSE_ID, user_id: userId, role: "member", subaccount_id: subaccountId, status, metadata: {},
});
const MEMBERSHIP = membership(9001, USER, 8001);
const MEMBERSHIPS = [MEMBERSHIP, membership(9006, QUIET_USER, 8006), membership(9009, FORMER_USER, 8009, "left")];
const ROOMS = [
  { id: 11, verse_id: VERSE_ID, name: "Lobby", is_private: false, status: "active" },
  { id: 12, verse_id: VERSE_ID, name: "Back room", is_private: true, status: "active" },
  { id: 13, verse_id: VERSE_ID, name: "Staff room", is_private: true, status: "active" },
];
const channel = (id, roomId, slug, extra = {}) => ({
  id, room_id: roomId, verse_id: VERSE_ID, slug, name: slug, kind: "text", topic: null,
  read_policy: "members", write_policy: "members", posting_mode: null, status: "active", ...extra,
});
const CHANNELS = [
  channel(101, 11, "general", { topic: "Anything goes" }),
  channel(102, 11, "announcements", { write_policy: "owner" }),
  channel(103, 11, "moderators", { read_policy: "mod", write_policy: "mod" }),
  channel(121, 12, "back-room"),
  channel(131, 13, "staff"),
];
const SUBACCOUNTS = [
  { id: 8000, user_id: 600, verse_id: VERSE_ID, profiledata: { displayName: "Host" } },
  { id: 8001, user_id: USER, verse_id: VERSE_ID, profiledata: { displayName: "Seat holder" } },
  { id: 8002, user_id: 603, verse_id: VERSE_ID, profiledata: { displayName: "Ada", pfp: "https://cdn.example.test/ada.png" } },
  { id: 8003, user_id: 604, verse_id: VERSE_ID, profiledata: { username: "grace" } },
  { id: 8004, user_id: 605, verse_id: 7999, profiledata: { displayName: "Elsewhere" } },
  { id: 8006, user_id: QUIET_USER, verse_id: VERSE_ID, profiledata: { displayName: "Quiet" } },
  { id: 8009, user_id: FORMER_USER, verse_id: VERSE_ID, profiledata: { displayName: "Former member" } },
];
const message = (id, channelId, roomId, sender, content, createdAt) => ({
  id, channel_id: channelId, room_id: roomId, sender_subaccount_id: sender, content, media_type: null, created_at: createdAt,
});
// Seat 8001 has posted in every channel (readable or not), in a channel that
// no longer exists, and once with no channel at all. Seat 8006 never posted.
const MESSAGES = [
  message("m-1", 101, 11, 8002, "hello", "2026-09-20T10:00:00.000Z"),
  message("m-2", 101, 11, 8001, "hi back", "2026-09-20T11:00:00.000Z"),
  message("m-3", 101, 11, 8002, "news", "2026-09-21T09:00:00.000Z"),
  message("m-4", 101, 11, 8003, "more news", "2026-09-21T10:00:00.000Z"),
  message("m-5", 101, 11, 8004, "from another Verse", "2026-09-21T11:00:00.000Z"),
  message("m-14", 101, 12, 8002, "filed under the wrong room", "2026-09-21T12:00:00.000Z"),
  message("m-6", 102, 11, 8001, "early post", "2026-09-19T08:00:00.000Z"),
  message("m-7", 102, 11, 8000, "announcement", "2026-09-22T08:00:00.000Z"),
  message("m-8", 103, 11, 8001, "mods only", "2026-09-17T08:00:00.000Z"),
  message("m-9", 121, 12, 8001, "back room note", "2026-09-18T08:00:00.000Z"),
  message("m-10", 131, 13, 8001, "staff note", "2026-09-16T08:00:00.000Z"),
  message("m-11", 999, 11, 8001, "deleted channel", "2026-09-15T08:00:00.000Z"),
  message("m-12", null, null, 8001, "no channel", "2026-09-21T08:00:00.000Z"),
  message("m-13", 101, 11, 8009, "before I left", "2026-09-14T08:00:00.000Z"),
];
const READ_MARKERS = [
  { channel_id: 101, user_id: USER, verse_id: VERSE_ID, last_read_at: "2026-09-20T12:00:00.000Z" },
];

function world({ rooms = ROOMS, admittedRoomIds = [12] } = {}) {
  return {
    memberships: MEMBERSHIPS,
    rooms,
    channels: CHANNELS,
    admissions: admittedRoomIds.map((roomId) => ({ room_id: roomId, user_id: USER, status: "active" })),
    messages: MESSAGES,
    subaccounts: SUBACCOUNTS,
    readMarkers: READ_MARKERS,
  };
}

const targetsFor = (userId, subaccount) => listRecipeCommunicationTargets({
  profile: CHANNEL_HUB, verse: VERSE, subaccount, userId,
});

const flush = async () => {
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
};

// Runs the adapter one round trip at a time: whatever it has issued while
// nothing is answered is one round; then that round is answered.
async function inRounds(call) {
  const rounds = [];
  let outcome = null;
  const settled = call().then((value) => { outcome = { value }; }, (error) => { outcome = { error }; });
  for (let round = 0; round < 10; round += 1) {
    await flush();
    const issued = h.held.splice(0);
    if (!issued.length) break;
    rounds.push(issued.map((read) => read.name).sort());
    for (const read of issued) read.release();
  }
  await flush();
  if (!outcome) throw new Error("the adapter stalled with no read in flight");
  await settled;
  return { rounds, ...outcome };
}

const FIRST_ROUND = ["db:verse_chat_messages", "getActiveMembership", "listActiveChannels", "listActiveRooms"];
const byNumber = (left, right) => left - right;

beforeEach(() => {
  h.world = world();
  h.held.length = 0;
  h.calls.length = 0;
  vi.clearAllMocks();
});

describe("Look Into Channel Hub adapter: participation", () => {
  it("a seat that never posted stops after one round trip (membership, rooms, channels, own history) with no private-room read", async () => {
    const { value, error, rounds } = await inRounds(() => targetsFor(QUIET_USER, QUIET_SEAT));
    expect(error).toBeUndefined();
    expect(value).toEqual([]);
    expect(rounds).toEqual([FIRST_ROUND]);
    expect(h.model.listPrivateRoomMemberships).not.toHaveBeenCalled();
    expect(h.model.listChannelMessages).not.toHaveBeenCalled();
    expect(h.model.listReadMarkers).not.toHaveBeenCalled();
  });

  it("a seat that posted but is no longer a member is still refused by the Channel Hub authority", async () => {
    expect(MESSAGES.some((row) => row.sender_subaccount_id === FORMER_SEAT.id && row.channel_id != null)).toBe(true);
    const { value, error } = await inRounds(() => targetsFor(FORMER_USER, FORMER_SEAT));
    expect(value).toBeUndefined();
    expect(error).toBeInstanceOf(ChannelHubChatAuthorityError);
    expect(error).toMatchObject({ code: CHAT_AUTHORITY_CODES.ACCESS_DENIED, httpStatus: 403 });
    expect(h.model.listChannelMessages).not.toHaveBeenCalled();
    expect(h.model.listReadMarkers).not.toHaveBeenCalled();
  });

  it.each([
    ["admitted to the back room", [12], [101, 102, 121]],
    ["admitted to no private room", [], [101, 102]],
  ])("with private rooms (%s) the admissions read runs, and the targets are exactly the authority's readable channels", async (_label, admittedRoomIds, readableIds) => {
    h.world = world({ admittedRoomIds });
    const { value: targets, error } = await inRounds(() => targetsFor(USER, SEAT));
    expect(error).toBeUndefined();
    expect(h.model.listPrivateRoomMemberships).toHaveBeenCalledTimes(1);
    expect(h.model.listPrivateRoomMemberships).toHaveBeenCalledWith({ userId: USER, roomIds: [12, 13] });

    const authority = evaluateChannelHubReadCandidates({
      verse: VERSE,
      verseId: VERSE_ID,
      actorUserId: USER,
      membership: MEMBERSHIP,
      rooms: ROOMS,
      channels: CHANNELS,
      privateRoomMemberIds: admittedRoomIds,
    });
    const roomOfReadable = new Map(authority.readable.map((entry) => [Number(entry.channel.id), Number(entry.room.id)]));
    expect([...roomOfReadable.keys()].sort(byNumber)).toEqual(readableIds);
    // The seat posted in every channel, so its targets are the authority's
    // readable set: no more, no fewer, each in the authority's room.
    expect(targets.map((target) => target.channelId).sort(byNumber)).toEqual([...roomOfReadable.keys()].sort(byNumber));
    for (const target of targets) expect(target.roomId).toBe(roomOfReadable.get(target.channelId));
  });

  it("skips the admissions read when the Verse has no private rooms", async () => {
    h.world = world({ rooms: ROOMS.filter((room) => room.is_private !== true) });
    const { value: targets, rounds } = await inRounds(() => targetsFor(USER, SEAT));
    expect(targets.map((target) => target.channelId)).toEqual([101, 102]);
    expect(h.model.listPrivateRoomMemberships).not.toHaveBeenCalled();
    expect(rounds).toEqual([FIRST_ROUND, ["listChannelMessages", "listReadMarkers"]]);
  });

  it("a participating member's targets keep their shape and values", async () => {
    const { value: targets, error } = await inRounds(() => targetsFor(USER, SEAT));
    expect(error).toBeUndefined();
    expect(targets).toHaveLength(3);
    for (const target of targets) {
      expect(Object.keys(target)).toEqual([
        "targetId", "targetType", "surfaceKind", "title", "subtitle", "roomId", "roomName", "channelId",
        "channelSlug", "channelKind", "channelKey", "unreadCount", "lastMessagePreview", "lastMessageAt",
        "selfSubaccountId", "capabilities", "recent",
      ]);
      expect(Object.keys(target.capabilities)).toEqual([
        "canPreview", "canReply", "canSendMedia", "canEnterVerse", "canMarkRead",
        "postingState", "postingRestriction", "postingRestrictedUntil",
      ]);
      for (const recent of target.recent) {
        expect(Object.keys(recent)).toEqual([
          "messageId", "senderSubaccountId", "senderDisplayName", "senderPfp", "text", "attachments",
          "replyToMessageId", "createdAt",
        ]);
      }
    }
    // Most unread first, then newest.
    expect(targets.map((target) => [
      target.channelId, target.roomId, target.unreadCount, target.lastMessageAt, target.lastMessagePreview,
      target.capabilities.canReply, target.capabilities.postingState, target.capabilities.postingRestriction,
    ])).toEqual([
      [101, 11, 2, "2026-09-21T10:00:00.000Z", "more news", true, "enabled", null],
      [102, 11, 1, "2026-09-22T08:00:00.000Z", "announcement", false, "read_only", "channel_policy"],
      [121, 12, 0, "2026-09-18T08:00:00.000Z", "back room note", true, "enabled", null],
    ]);
    expect(targets[0]).toEqual({
      targetId: "channel:101",
      targetType: "channel",
      surfaceKind: "channel",
      title: "general",
      subtitle: "Anything goes",
      roomId: 11,
      roomName: "Lobby",
      channelId: 101,
      channelSlug: "general",
      channelKind: "text",
      channelKey: "general",
      unreadCount: 2,
      lastMessagePreview: "more news",
      lastMessageAt: "2026-09-21T10:00:00.000Z",
      selfSubaccountId: 8001,
      capabilities: {
        canPreview: true,
        canReply: true,
        canSendMedia: true,
        canEnterVerse: true,
        canMarkRead: true,
        postingState: "enabled",
        postingRestriction: null,
        postingRestrictedUntil: null,
      },
      recent: [
        {
          messageId: "m-2", senderSubaccountId: 8001, senderDisplayName: "Seat holder", senderPfp: null,
          text: "hi back", attachments: [], replyToMessageId: null, createdAt: "2026-09-20T11:00:00.000Z",
        },
        {
          messageId: "m-3", senderSubaccountId: 8002, senderDisplayName: "Ada", senderPfp: "https://cdn.example.test/ada.png",
          text: "news", attachments: [], replyToMessageId: null, createdAt: "2026-09-21T09:00:00.000Z",
        },
        {
          messageId: "m-4", senderSubaccountId: 8003, senderDisplayName: "grace", senderPfp: null,
          text: "more news", attachments: [], replyToMessageId: null, createdAt: "2026-09-21T10:00:00.000Z",
        },
      ],
    });
    // The own-history scan is the same query as before, issued once.
    const scans = h.calls.filter((record) => record.table === "verse_chat_messages");
    expect(scans).toHaveLength(1);
    expect(scans[0].ops).toEqual([
      ["select", "channel_id, created_at"],
      ["eq", "sender_subaccount_id", SEAT.id],
      ["not", "channel_id", "is", null],
      ["order", "created_at", { ascending: false }],
      ["limit", 1000],
    ]);
    expect(h.model.listChannelMessages).toHaveBeenCalledWith({ channelIds: [101, 102, 121] });
  });
});


describe('W-09 existing Channel Hub unread markers', () => {
  it('a later own reply never clears older incoming unread messages', async () => {
    h.world.messages = [...h.world.messages, message('own-latest',101,11,SEAT.id,'own reply','2026-09-23T08:00:00.000Z')];
    const { value, error } = await inRounds(() => targetsFor(USER, SEAT));
    expect(error).toBeUndefined();
    expect(value.find(t=>t.channelId===101)).toMatchObject({unreadCount:2,lastMessagePreview:'own reply'});
  });
  it('existing read markers clear only their own channel, including exact timestamp equality', async () => {
    h.world.readMarkers = [{channel_id:101,user_id:USER,verse_id:VERSE_ID,last_read_at:'2026-09-21T10:00:00.000Z'}];
    const { value, error } = await inRounds(() => targetsFor(USER, SEAT));
    expect(error).toBeUndefined();
    expect(value.map(t=>[t.channelId,t.unreadCount]).sort((a,b)=>a[0]-b[0])).toEqual([[101,0],[102,1],[121,0]]);
  });
  it('messages withheld by the existing moderation projection contribute neither preview nor count', async () => {
    vi.mocked(filterVerseChatMessages).mockImplementationOnce(async rows => rows.filter(r=>!['m-3','m-4'].includes(r.id)));
    const { value, error } = await inRounds(() => targetsFor(USER, SEAT));
    expect(error).toBeUndefined();
    expect(value.find(t=>t.channelId===101)).toMatchObject({unreadCount:0,lastMessagePreview:'hi back'});
  });
  it.each(['listReadMarkers','listChannelMessages'])('%s failure is not a fresh zero', async method => {
    h.model[method].mockRejectedValueOnce(new Error('synthetic read failure'));
    const { value, error } = await inRounds(() => targetsFor(USER, SEAT));
    expect(value).toBeUndefined(); expect(error?.message).toBe('synthetic read failure');
  });
});
