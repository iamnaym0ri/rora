/**
 * Release 2.2.18 (owner item 20): active / idle / offline / hidden for Verse personas (DMs and Look Into).
 *   - POST /verses/presence/heartbeat { verseType, verseId, state } records the persona's state and when it was seen;
 *     "active" also moves lastActiveAt; a missing table (before migration 53) answers recorded:false.
 *   - presence: active or idle while the last heartbeat is <= 2 minutes old; else offline with lastActiveAt; hidden
 *     (no time) for an owner whose Main privacy.showOnlineStatus is false, or a block or restriction (Main's rule,
 *     fail-closed). The viewer's own persona carries none.
 *   - DM threads (list, legacy alias, thread read) carry each other member's presence; the Look Into thread carries the
 *     other persona's; Verse and Look Into sends count as activity. No origin marker anywhere (owner).
 * REAL: services/versePresence.js, presenceContract.presenceHiddenUserIds, verseService.heartbeatVersePresence.
 * EMULATED: the PostgREST builder, Main settings and block lookups.
 * Run: npx vitest run tests/release2218VersePresence.test.mjs
 */
import fs from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";

const h = vi.hoisted(() => ({ presence: [], settings: [], blocked: [], restrictors: [], upserts: [], failTable: null, failSettings: false, persona: null }));
function builder(table) {
  const filters = [];
  const result = () => {
    if (h.failTable === table) return { data: null, error: { code: "42P01", message: `relation "public.${table}" does not exist` } };
    if (table === "verse_persona_presence") return { data: h.presence.filter((r) => filters.every(([k, v]) => v.map(String).includes(String(r[k])))), error: null };
    if (table === "rora_main_settings") return h.failSettings ? { data: null, error: { message: "down" } } : { data: h.settings, error: null };
    return { data: [], error: null };
  };
  const q = {
    select: () => q, in(k, v) { filters.push([k, v]); return q; }, eq: () => q,
    upsert: async (row, opts) => { if (h.failTable === table) return result(); h.upserts.push({ table, row, opts }); return { error: null }; },
    then: (ok, ko) => Promise.resolve(result()).then(ok, ko),
  };
  return q;
}
vi.mock("../shared/db.js", () => ({ supabase: { from: (t) => builder(t), rpc: async () => ({ data: null, error: null }) } }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {}, child() { return this; } } }));
vi.mock("../roraArch/models/blockModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getBidirectionalBlockedIds: vi.fn(async () => h.blocked),
  filterRestrictorsOf: vi.fn(async () => h.restrictors),
}));
vi.mock("../verseArch/shared/verseContentSubstrate.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchSubAccountUserForRequest: vi.fn(async () => h.persona),
}));

const presence = await import("../verseArch/services/versePresence.js");
const { presenceHiddenUserIds } = await import("../roraArch/contracts/presenceContract.js");
const verseService = await import("../verseArch/verseService.js");

const NOW = Date.parse("2026-11-14T12:00:00Z");
const ago = (s) => new Date(NOW - s * 1000).toISOString();
beforeEach(() => {
  h.presence = []; h.settings = []; h.blocked = []; h.restrictors = []; h.upserts = []; h.failTable = null; h.failSettings = false;
  h.persona = { id: 7, user_id: 501, versetype: "aesthetics", verse_id: null };
});

describe("the rule", () => {
  test("active or idle while the last heartbeat is no older than 2 minutes", () => {
    expect(presence.presenceFromRow({ state: "active", seen_at: ago(119), last_active_at: ago(119) }, { now: NOW })).toEqual({ status: "active", lastActiveAt: ago(119) });
    expect(presence.presenceFromRow({ state: "idle", seen_at: ago(30), last_active_at: ago(400) }, { now: NOW })).toEqual({ status: "idle", lastActiveAt: ago(400) });
  });
  test("otherwise offline, with when they were last active", () => {
    expect(presence.presenceFromRow({ state: "active", seen_at: ago(121), last_active_at: ago(121) }, { now: NOW })).toEqual({ status: "offline", lastActiveAt: ago(121) });
    expect(presence.presenceFromRow(null, { now: NOW, fallbackLastActiveAt: ago(9999) })).toEqual({ status: "offline", lastActiveAt: ago(9999) });
    expect(presence.presenceFromRow(null, { now: NOW })).toEqual({ status: "offline", lastActiveAt: null });
  });
  test("hidden says nothing, not even a time", () => {
    expect(presence.presenceFromRow({ state: "active", seen_at: ago(1), last_active_at: ago(1) }, { hidden: true, now: NOW })).toEqual({ status: "hidden", lastActiveAt: null });
  });
});

describe("Main's hidden rule, for persona owners", () => {
  test("showOnlineStatus false hides; never from yourself", async () => {
    h.settings = [{ user_id: 502, settings: { privacy: { showOnlineStatus: false } } }, { user_id: 501, settings: { privacy: { showOnlineStatus: false } } }];
    expect([...(await presenceHiddenUserIds([501, 502, 503], 501))]).toEqual([502]);
  });
  test("a block either way, or a restriction of the viewer, hides", async () => {
    h.blocked = [503]; h.restrictors = [504];
    expect([...(await presenceHiddenUserIds([502, 503, 504], 501))].sort()).toEqual([503, 504]);
  });
  test("an unreadable privacy answer hides everyone but yourself (fail-closed)", async () => {
    h.failSettings = true;
    expect([...(await presenceHiddenUserIds([501, 502], 501))]).toEqual([502]);
  });
});

describe("recording", () => {
  test("active moves lastActiveAt; idle does not", async () => {
    await presence.recordVersePersonaHeartbeat({ subAccId: 7, state: "active", now: new Date(NOW) });
    await presence.recordVersePersonaHeartbeat({ subAccId: 7, state: "idle", now: new Date(NOW) });
    expect(h.upserts.map((u) => u.row)).toEqual([
      { subaccount_id: 7, state: "active", seen_at: new Date(NOW).toISOString(), last_active_at: new Date(NOW).toISOString() },
      { subaccount_id: 7, state: "idle", seen_at: new Date(NOW).toISOString() },
    ]);
    expect(h.upserts[0].opts).toEqual({ onConflict: "subaccount_id" });
  });
  test("before migration 53 a heartbeat is simply not recorded", async () => {
    h.failTable = "verse_persona_presence";
    expect(await presence.recordVersePersonaHeartbeat({ subAccId: 7, state: "active" })).toBe(false);
    expect(await presence.noteVersePersonaActivity(7)).toBe(false);
  });
  test("the heartbeat route: state must be active or idle; records for the viewer's persona", async () => {
    const res = () => ({ statusCode: 200, status(n) { this.statusCode = n; return this; }, json(b) { this.body = b; return this; } });
    const bad = res();
    await verseService.heartbeatVersePresence({ user: { id: 501 }, body: { verseType: "aesthetics", state: "online" } }, bad);
    expect(bad.statusCode).toBe(400);
    const ok = res();
    await verseService.heartbeatVersePresence({ user: { id: 501 }, body: { verseType: "aesthetics", state: "idle" } }, ok);
    expect(ok.body).toEqual({ ok: true, recorded: true });
    expect(h.upserts.at(-1).row).toMatchObject({ subaccount_id: 7, state: "idle" });
  });
});

describe("reading presence", () => {
  test("each other member of a thread gets presence; the viewer's own persona none", async () => {
    h.presence = [{ subaccount_id: 8, state: "active", seen_at: new Date().toISOString(), last_active_at: new Date().toISOString() }];
    h.settings = [{ user_id: 503, settings: { privacy: { showOnlineStatus: false } } }];
    const me = { id: 7, userId: 501 }, a = { id: 8, userId: 502 }, b = { id: 9, userId: 503 };
    const threads = [{ id: "t1", members: [me, a], others: [{ ...a }], other: { ...a } }, { id: "t2", members: [{ ...me }, b], others: [{ ...b }], other: { ...b } }];
    await presence.withDmMemberPresence(threads, { viewerUserId: 501, selfSubAccId: 7 });
    expect(threads[0].members[0].presence).toBeUndefined();
    expect(threads[0].members[1].presence.status).toBe("active");
    expect(threads[0].other.presence.status).toBe("active");
    expect(threads[0].others[0].presence.status).toBe("active");
    expect(threads[1].other.presence).toEqual({ status: "hidden", lastActiveAt: null });
  });
  test("an unreadable presence table reads as offline", async () => {
    h.failTable = "verse_persona_presence";
    const map = await presence.versePresenceFor({ personas: [{ id: 8, user_id: 502 }], viewerUserId: 501 });
    expect(map.get("8")).toEqual({ status: "offline", lastActiveAt: null });
  });
  test("wiring (source): thread list, legacy alias and thread read carry presence; sends count as activity; Look Into thread", () => {
    const vs = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
    expect(vs.match(/withDmMemberPresence\(/g)?.length).toBe(3);
    const send = vs.slice(vs.indexOf("export async function sendDmMessage"), vs.indexOf("function sendMessageMutationOutcome"));
    expect(send).toMatch(/void noteVersePersonaActivity\(subAcc\.id\);/);
    const li = fs.readFileSync(new URL("../roraArch/services/lookIntoService.js", import.meta.url), "utf8");
    expect(li).toMatch(/void noteVersePersonaActivity\(sa\.id\);/);
    expect(li).toMatch(/thread: thread \? \{ \.\.\.thread, \.\.\.\(presence \? \{ presence \} : \{\}\) \} : null,/);
    const ctl = fs.readFileSync(new URL("../verseArch/verseController.js", import.meta.url), "utf8");
    expect(ctl).toMatch(/router\.post\("\/presence\/heartbeat", requireAuth, rateLimit\("vpresence", 60, 12\), validate\(presenceHeartbeatSchema\)/);
    // No origin marker: the Look Into send writes the same message shape as before (nothing names Look Into on it).
    expect(li).not.toMatch(/origin:\s*["']look_into["']/);
  });
});
