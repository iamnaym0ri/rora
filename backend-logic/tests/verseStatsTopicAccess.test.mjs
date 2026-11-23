// REFINEMENT list 04 item 2: `verse.stats:<verseId>` for the Joined feed (android subscribes up to 8 at once, next to
// its own topics). Real: the topic authorizer, the hub (subscriptions, the cap, the re-authorization sweep, fan-out).
// Faked: the Verse and membership reads (the two the rule makes), recorded so the columns read are checked.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  verses: new Map(),      // verseId -> { verse_id, owner_user_id, status, privacy }
  members: new Map(),     // `${verseId}:${userId}` -> membership status
  reads: [],              // ["verse", id, columns] | ["membership", verseId, userId]
}));

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../verseArch/verseModel.js", () => ({
  fetchVerseById: async (id, { columns = "*" } = {}) => {
    h.reads.push(["verse", Number(id), columns]);
    const verse = h.verses.get(Number(id));
    // the model's own filter: terminal Verses are not returned
    return verse && !["archived", "discarded"].includes(verse.status) ? { ...verse } : null;
  },
  fetchActiveMembership: async (verseId, userId) => {
    h.reads.push(["membership", Number(verseId), Number(userId)]);
    return h.members.get(`${verseId}:${userId}`) === "active"
      ? { verse_id: Number(verseId), user_id: Number(userId), role: "member", status: "active" } : null;
  },
}));

process.env.RORA_REALTIME_ENABLED = "1";
delete process.env.REDIS_URL;
delete process.env.RORA_REALTIME_MAX_TOPICS;
const { TOPIC, FRAME, EVENT, realtimeLimits } = await import("../realtimeArch/realtimeContract.js");
const hub = await import("../realtimeArch/realtimeHub.js");
const { emitVerseStatsChanged } = await import("../realtimeArch/realtimeEmit.js");

const OWNER = 10, MEMBER = 20, OUTSIDER = 30, PENDING = 40;
const PUBLIC = 101, INVITE_ONLY = 102, ARCHIVED = 103;
const SELF_TOPICS = [TOPIC.INBOX, TOPIC.MESSAGES_UNREAD, TOPIC.PROFILE_ACTIVITY, TOPIC.POSTS_PUBLICATION, TOPIC.CALLS_INCOMING, TOPIC.HELD_TEXT];

function connect(userId) {
  const written = [];
  const { connection } = hub.openConnection({ userId, write: (frame, data) => { written.push([frame, data]); return true; }, close: () => {} });
  return { id: connection.id, written, stats: () => written.filter(([f, d]) => f === FRAME.EVENT && d.event === EVENT.VERSE_STATS_CHANGED) };
}

beforeEach(() => {
  h.reads.length = 0;
  h.verses.clear(); h.members.clear();
  h.verses.set(PUBLIC, { verse_id: PUBLIC, owner_user_id: OWNER, status: "active", privacy: "public" });
  h.verses.set(INVITE_ONLY, { verse_id: INVITE_ONLY, owner_user_id: OWNER, status: "active", privacy: "invite_only" });
  h.verses.set(ARCHIVED, { verse_id: ARCHIVED, owner_user_id: OWNER, status: "archived", privacy: "public" });
  for (const v of [PUBLIC, INVITE_ONLY, ARCHIVED]) h.members.set(`${v}:${MEMBER}`, "active");
  h.members.set(`${INVITE_ONLY}:${PENDING}`, "pending");
});
afterEach(() => { hub.__test.reset(); });

describe("who gets verse.stats:<verseId>", () => {
  it("members of a joined Verse, public or invite-only, and its owner", async () => {
    const member = connect(MEMBER);
    expect((await hub.setSubscriptions(member.id, [`verse.stats:${PUBLIC}`, `verse.stats:${INVITE_ONLY}`])).topics)
      .toEqual([`verse.stats:${PUBLIC}`, `verse.stats:${INVITE_ONLY}`]);
    const owner = connect(OWNER);
    expect((await hub.setSubscriptions(owner.id, [`verse.stats:${INVITE_ONLY}`])).topics).toEqual([`verse.stats:${INVITE_ONLY}`]);
  });

  it("a non-member is refused, for an invite-only Verse and for a public one alike; so is a pending membership", async () => {
    const outsider = connect(OUTSIDER);
    const refusedOutsider = await hub.setSubscriptions(outsider.id, [`verse.stats:${INVITE_ONLY}`, `verse.stats:${PUBLIC}`]);
    expect(refusedOutsider.topics).toEqual([]);
    expect(refusedOutsider.refused.map((r) => r.code)).toEqual(["forbidden", "forbidden"]);
    const pending = connect(PENDING);
    expect((await hub.setSubscriptions(pending.id, [`verse.stats:${INVITE_ONLY}`])).refused).toEqual([{ topic: `verse.stats:${INVITE_ONLY}`, code: "forbidden" }]);
  });

  it("an archived Verse is refused, even to a member", async () => {
    const member = connect(MEMBER);
    expect((await hub.setSubscriptions(member.id, [`verse.stats:${ARCHIVED}`])).refused).toEqual([{ topic: `verse.stats:${ARCHIVED}`, code: "forbidden" }]);
  });

  it("the rule reads five columns of the Verse, never the whole row (2.2.19y: + is_predefined, template_key)", async () => {
    const member = connect(MEMBER);
    await hub.setSubscriptions(member.id, [`verse.stats:${PUBLIC}`]);
    expect(h.reads).toEqual([["verse", PUBLIC, "verse_id, owner_user_id, status, is_predefined, template_key"], ["membership", PUBLIC, MEMBER]]);
  });

  it("a member who leaves loses the topic at the next sweep", async () => {
    const member = connect(MEMBER);
    await hub.setSubscriptions(member.id, [`verse.stats:${INVITE_ONLY}`]);
    h.members.set(`${INVITE_ONLY}:${MEMBER}`, "left");
    await hub.sweepAuthority();
    expect(emitVerseStatsChanged({ verseId: INVITE_ONLY, postId: 5, surface: "verse_post" })).toBe(0);
  });
});

describe("the per-connection cap", () => {
  it("is 48; 6 own topics + 8 verse.stats + an open thread's 2 = 16 fit, with the sweep costing 2 reads per Verse topic", async () => {
    expect(realtimeLimits().maxTopicsPerConnection).toBe(48);
    const ids = Array.from({ length: 8 }, (_, i) => 200 + i);
    for (const id of ids) { h.verses.set(id, { verse_id: id, owner_user_id: OWNER, status: "active" }); h.members.set(`${id}:${MEMBER}`, "active"); }
    const member = connect(MEMBER);
    const list = [...SELF_TOPICS, ...ids.map((id) => `verse.stats:${id}`)];
    const verdict = await hub.setSubscriptions(member.id, list);
    expect(verdict.topics).toHaveLength(14);
    expect(verdict.refused).toEqual([]);
    h.reads.length = 0;
    await hub.sweepAuthority();
    expect(h.reads).toHaveLength(16); // 8 Verse reads + 8 membership reads; own topics are not re-read
  });

  it("over 48 the whole new set is refused and the connection keeps its current one", async () => {
    const ids = Array.from({ length: 43 }, (_, i) => 300 + i);
    for (const id of ids) { h.verses.set(id, { verse_id: id, owner_user_id: OWNER, status: "active" }); h.members.set(`${id}:${MEMBER}`, "active"); }
    const member = connect(MEMBER);
    await hub.setSubscriptions(member.id, [...SELF_TOPICS]);
    const verdict = await hub.setSubscriptions(member.id, [...SELF_TOPICS, ...ids.map((id) => `verse.stats:${id}`)]); // 49
    expect(verdict).toEqual({ ok: false, code: "limit_exceeded" });
    expect([...hub.__test.connections.get(member.id).topics]).toEqual(SELF_TOPICS);
  });
});

describe("fan-out", () => {
  it("one count change: one frame to each connection holding the topic, none to anyone else, no read per recipient", async () => {
    const a = connect(MEMBER); const b = connect(MEMBER); const owner = connect(OWNER); const other = connect(MEMBER);
    for (const c of [a, b, owner]) await hub.setSubscriptions(c.id, [`verse.stats:${PUBLIC}`]);
    await hub.setSubscriptions(other.id, [`verse.stats:${INVITE_ONLY}`]);
    h.reads.length = 0;
    expect(emitVerseStatsChanged({ verseId: PUBLIC, postId: 9, surface: "verse_post", counts: { likes: 3 } })).toBe(3);
    expect([a, b, owner].map((c) => c.stats().length)).toEqual([1, 1, 1]);
    expect(other.stats()).toEqual([]);
    expect(h.reads).toEqual([]);
  });
});
