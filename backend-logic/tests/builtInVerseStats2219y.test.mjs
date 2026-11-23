// 2.2.19y: live counts for the built-in Verses' posts. `verse.stats:<id>` on a built-in (predefined) Verse admits
// whoever holds its seat (the read rule's `viewerSeatPersona`: an active, non-purged persona of its template,
// unscoped or scoped to it), the audience its posts reach in the Joined feed; memberships and owners as before.
// User Verses, `verse.feed` and the 48-topic cap are unchanged. Also the packet field `verse.statsVerseId`.
// Real: the topic authorizer, the hub, the read rule's seat test, buildContentPacket. Faked: the Verse, membership
// and seat reads.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  verses: new Map(),      // verseId -> row
  members: new Map(),     // `${verseId}:${userId}` -> status
  seats: new Map(),       // userId -> [persona rows]
  seatError: null,
  reads: [],
}));

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../verseArch/verseModel.js", () => ({
  fetchVerseById: async (id, { columns = "*" } = {}) => {
    h.reads.push(["verse", Number(id), columns]);
    const verse = h.verses.get(Number(id));
    return verse && !["archived", "discarded"].includes(verse.status) ? { ...verse } : null;
  },
  fetchActiveMembership: async (verseId, userId) => {
    h.reads.push(["membership", Number(verseId), Number(userId)]);
    return h.members.get(`${verseId}:${userId}`) === "active"
      ? { verse_id: Number(verseId), user_id: Number(userId), role: "member", status: "active" } : null;
  },
}));
vi.mock("../shared/db.js", () => ({
  supabase: {
    from(table) {
      const filters = [];
      const q = {
        select(columns) { filters.push(["select", columns]); return q; },
        eq(column, value) { filters.push(["eq", column, value]); return q; },
        is(column, value) { filters.push(["is", column, value]); return q; },
        limit() { return q; },
        then(resolve, reject) {
          h.reads.push(["seats", table, filters]);
          if (h.seatError) return Promise.resolve({ data: null, error: h.seatError }).then(resolve, reject);
          const user = filters.find(([op, column]) => op === "eq" && column === "user_id")?.[2];
          return Promise.resolve({ data: h.seats.get(Number(user)) || [], error: null }).then(resolve, reject);
        },
      };
      return q;
    },
  },
}));

process.env.RORA_REALTIME_ENABLED = "1";
delete process.env.REDIS_URL;
delete process.env.RORA_REALTIME_MAX_TOPICS;
const { TOPIC, FRAME, EVENT, SUB_ERROR, realtimeLimits } = await import("../realtimeArch/realtimeContract.js");
const hub = await import("../realtimeArch/realtimeHub.js");
const { authorizeTopic } = await import("../realtimeArch/realtimeTopics.js");
const { emitVerseStatsChanged } = await import("../realtimeArch/realtimeEmit.js");
const { buildContentPacket } = await import("../roraArch/contracts/contentPacket.js");

const AESTHETIC = 1, TECH = 2, USER_VERSE = 340, ARCHIVED_BUILTIN = 9;
const LEGACY_SEAT = 41, SCOPED_SEAT = 42, MEMBER_ONLY = 43, OTHER_SCOPE = 44, WRONG_TEMPLATE = 45, GONE = 46, NOBODY = 47;
const persona = (id, user, versetype, verseId, extra = {}) => ({ id, user_id: user, versetype, verse_id: verseId, deactivated_at: null, purged_at: null, ...extra });

function connect(userId) {
  const written = [];
  const { connection } = hub.openConnection({ userId, write: (frame, data) => { written.push([frame, data]); return true; }, close: () => {} });
  return { id: connection.id, stats: () => written.filter(([f, d]) => f === FRAME.EVENT && d.event === EVENT.VERSE_STATS_CHANGED).map(([, d]) => d) };
}

beforeEach(() => {
  h.reads.length = 0; h.seatError = null;
  h.verses.clear(); h.members.clear(); h.seats.clear();
  h.verses.set(AESTHETIC, { verse_id: AESTHETIC, owner_user_id: null, status: "active", is_predefined: true, template_key: "aesthetics" });
  h.verses.set(TECH, { verse_id: TECH, owner_user_id: null, status: "active", is_predefined: true, template_key: "tech" });
  h.verses.set(ARCHIVED_BUILTIN, { verse_id: ARCHIVED_BUILTIN, owner_user_id: null, status: "archived", is_predefined: true, template_key: "anime" });
  h.verses.set(USER_VERSE, { verse_id: USER_VERSE, owner_user_id: 28, status: "active", is_predefined: false, template_key: "aesthetic_club" });
  // An unscoped legacy seat, in the old spelling the read rule folds into `aesthetics`.
  h.seats.set(LEGACY_SEAT, [persona(1, LEGACY_SEAT, "aesthetic", null)]);
  h.seats.set(SCOPED_SEAT, [persona(2, SCOPED_SEAT, "aesthetics", AESTHETIC)]);
  h.members.set(`${AESTHETIC}:${MEMBER_ONLY}`, "active");
  h.seats.set(OTHER_SCOPE, [persona(3, OTHER_SCOPE, "aesthetics", 77)]);
  h.seats.set(WRONG_TEMPLATE, [persona(4, WRONG_TEMPLATE, "tech", TECH)]);
  h.seats.set(GONE, [persona(5, GONE, "aesthetics", null, { deactivated_at: "2026-11-01" }), persona(6, GONE, "aesthetics", AESTHETIC, { purged_at: "2026-11-02" })]);
  // A seat-shaped persona in a USER Verse is not membership: that rule is unchanged.
  h.seats.set(NOBODY, [persona(7, NOBODY, "aesthetic_club", USER_VERSE)]);
});
afterEach(() => { hub.__test.reset(); });

const ok = (userId, topic) => authorizeTopic({ userId, topic });

describe("verse.stats on a built-in Verse: whoever its posts reach in the Joined feed", () => {
  it("a seat holder without a membership row: unscoped (legacy spelling) or scoped to it", async () => {
    expect(await ok(LEGACY_SEAT, `verse.stats:${AESTHETIC}`)).toMatchObject({ ok: true });
    expect(await ok(SCOPED_SEAT, `verse.stats:${AESTHETIC}`)).toMatchObject({ ok: true });
  });

  it("an active membership still admits, with no seat read", async () => {
    h.reads.length = 0;
    expect(await ok(MEMBER_ONLY, `verse.stats:${AESTHETIC}`)).toMatchObject({ ok: true });
    expect(h.reads.some(([kind]) => kind === "seats")).toBe(false);
  });

  it("refused: a seat scoped elsewhere, another template, deactivated or purged seats, no seat", async () => {
    for (const user of [OTHER_SCOPE, WRONG_TEMPLATE, GONE, NOBODY, 999]) {
      expect(await ok(user, `verse.stats:${AESTHETIC}`)).toMatchObject({ ok: false, code: SUB_ERROR.FORBIDDEN });
    }
    expect(await ok(WRONG_TEMPLATE, `verse.stats:${TECH}`)).toMatchObject({ ok: true });
  });

  it("an archived built-in Verse admits nobody", async () => {
    h.seats.set(LEGACY_SEAT, [persona(1, LEGACY_SEAT, "anime", null)]);
    expect(await ok(LEGACY_SEAT, `verse.stats:${ARCHIVED_BUILTIN}`)).toMatchObject({ ok: false, code: SUB_ERROR.FORBIDDEN });
  });

  it("the seat read asks for the user's active, non-purged personas only (six columns)", async () => {
    h.reads.length = 0;
    await ok(LEGACY_SEAT, `verse.stats:${AESTHETIC}`);
    const seatRead = h.reads.find(([kind]) => kind === "seats");
    expect(seatRead[1]).toBe("verse_sub_accounts");
    expect(seatRead[2]).toEqual([["select", "id, user_id, verse_id, versetype, deactivated_at, purged_at"],
      ["eq", "user_id", LEGACY_SEAT], ["is", "deactivated_at", null], ["is", "purged_at", null]]);
  });

  it("a failed seat read is unavailable, never permission", async () => {
    h.seatError = { code: "57014", message: "timeout" };
    const verdict = await ok(LEGACY_SEAT, `verse.stats:${AESTHETIC}`);
    expect(verdict.ok).toBe(false);
    expect(verdict.code).not.toBe(undefined);
  });

  it("the stream: a seat holder gets the frame for a built-in Verse post", async () => {
    const phone = connect(LEGACY_SEAT);
    expect((await hub.setSubscriptions(phone.id, [`verse.stats:${AESTHETIC}`])).topics).toEqual([`verse.stats:${AESTHETIC}`]);
    emitVerseStatsChanged({ verseId: String(AESTHETIC), postId: "5440", surface: "verse_post", counts: { likes: 1, views: 3 } });
    expect(phone.stats()).toEqual([expect.objectContaining({ topic: `verse.stats:${AESTHETIC}`, data: { verseId: "1", postId: "5440", surface: "verse_post", counts: { likes: 1, views: 3 } } })]);
  });
});

describe("unchanged", () => {
  it("verse.feed on a built-in Verse: membership or ownership only (no seat rule)", async () => {
    expect(await ok(LEGACY_SEAT, `verse.feed:${AESTHETIC}`)).toMatchObject({ ok: false, code: SUB_ERROR.FORBIDDEN });
    expect(await ok(MEMBER_ONLY, `verse.feed:${AESTHETIC}`)).toMatchObject({ ok: true });
  });

  it("a user Verse: owner or member; a persona scoped to it is not enough; no seat read", async () => {
    h.reads.length = 0;
    expect(await ok(28, `verse.stats:${USER_VERSE}`)).toMatchObject({ ok: true });
    expect(await ok(NOBODY, `verse.stats:${USER_VERSE}`)).toMatchObject({ ok: false, code: SUB_ERROR.FORBIDDEN });
    expect(h.reads.some(([kind]) => kind === "seats")).toBe(false);
  });

  it("the cap is 48", () => {
    expect(realtimeLimits().maxTopicsPerConnection).toBe(48);
  });
});

describe("packet.verse.statsVerseId", () => {
  const base = { verseKey: "aesthetics", verseName: "Aesthetic", contentId: 5440, contentType: "post", createdAt: "2026-11-23T00:00:00Z" };
  it("a numeric string when known; verseId and isSelfVerse untouched", () => {
    const builtIn = buildContentPacket({ ...base, verseId: null, isSelfVerse: false, statsVerseId: "1" });
    expect(builtIn.verse).toMatchObject({ verseId: null, isSelfVerse: false, statsVerseId: "1" });
    const user = buildContentPacket({ ...base, verseKey: "aesthetic_club", verseId: 340, isSelfVerse: true, statsVerseId: 340 });
    expect(user.verse).toMatchObject({ verseId: 340, isSelfVerse: true, statsVerseId: "340" });
  });
  it("absent when the Verse can't be resolved (never null, never a key)", () => {
    for (const statsVerseId of [undefined, null, "", "aesthetics", 0, "0", "-1", "1.5"]) {
      const packet = buildContentPacket({ ...base, verseId: null, isSelfVerse: false, statsVerseId });
      expect(Object.hasOwn(packet.verse, "statsVerseId")).toBe(false);
    }
  });
});
