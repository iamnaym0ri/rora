/**
 * Release 2.2.18 (owner item 17): notifications inside the Verse.
 *
 *   1. The bell counts notifications only: /verses/activity/unread-count (countUnreadActivities) and Main's Overview
 *      badge poll (computeBadgesForSlots, which must give the same answer) no longer count dm_message rows; a Verse
 *      DM is the Messages badge's (the threads' unreadCount).
 *   2. Reading a DM thread reads its dm_message activity rows and clears the reader's Messages signal for it.
 *   3. Doorbells, no new topic: every Verse activity row rings its persona's owner's `inbox` doorbell; a Verse DM send
 *      rings the thread doorbell and the recipients' `messages.unread` signal, exactly as a released Verse DM already
 *      did (mediaReleaseDrainer). The signal table accepts source 'direct' | 'look_into' only (live CHECK), and a
 *      Verse DM thread is the look_into rail, so that is the source.
 *   4. The live upsert_activity_event_rollup sets is_read = false when a new event lands on a rollup (checked
 *      read-only on production, evidence item17-shape.txt), so a re-follow or second like is unread again: no
 *      migration.
 *
 * REAL: verseModel's countUnreadActivities / markDmThreadActivitiesRead / upsertActivity, overviewService's batched
 * badge read. EMULATED: the PostgREST builder (records filters) and the realtime emitters.
 *
 * Run: npx vitest run tests/release2218VerseNotifications.test.mjs
 */
import fs from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";

const h = vi.hoisted(() => ({ calls: [], rows: {}, emits: [] }));
function builder(table) {
  const call = { table, filters: [], op: "select" };
  h.calls.push(call);
  const result = () => {
    if (call.op === "rpc") return { data: [{ id: 1, recipient_sub_acc_id: 7 }], error: null };
    if (table === "verse_sub_accounts") return { data: { user_id: 501 }, error: null };
    if (call.head) return { count: 3, error: null };
    return { data: h.rows[table] || [], error: null };
  };
  const q = {
    select(_cols, opts) { if (opts?.head) call.head = true; return q; },
    update(values) { call.op = "update"; call.values = values; return q; },
    insert(values) { call.op = "insert"; call.values = values; return q; },
    eq(k, v) { call.filters.push(["eq", k, v]); return q; },
    neq(k, v) { call.filters.push(["neq", k, v]); return q; },
    in(k, v) { call.filters.push(["in", k, v]); return q; },
    order() { return q; }, limit() { return q; },
    single: async () => result(), maybeSingle: async () => result(),
    then: (ok, ko) => Promise.resolve(result()).then(ok, ko),
  };
  return q;
}
vi.mock("../shared/db.js", () => ({
  supabase: {
    from: (table) => builder(table),
    rpc: async (name) => { h.calls.push({ table: name, op: "rpc", filters: [] }); return { data: [{ id: 1, recipient_sub_acc_id: 7, payload: {} }], error: null }; },
  },
}));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {}, child() { return this; } } }));
vi.mock("../realtimeArch/realtimeEmit.js", async (importOriginal) => ({
  ...(await importOriginal()),
  emitInboxChanged: vi.fn((userId) => { h.emits.push(["inbox", userId]); return 1; }),
}));

const verseModel = await import("../verseArch/verseModel.js");
const { computeBadgesForSlots } = await import("../roraArch/services/overviewService.js");

beforeEach(() => { h.calls.length = 0; h.emits.length = 0; h.rows = {}; });
const flush = () => new Promise((r) => setTimeout(r, 0));

describe("the bell counts notifications only", () => {
  test("countUnreadActivities leaves dm_message rows out", async () => {
    expect(await verseModel.countUnreadActivities({ verseType: "aesthetics", recipientSubAccId: 7 })).toBe(3);
    const call = h.calls.find((c) => c.table === "verse_activity_events");
    expect(call.filters).toEqual(expect.arrayContaining([["eq", "is_read", false], ["neq", "activity_type", "dm_message"], ["eq", "recipient_sub_acc_id", 7]]));
  });

  test("Main's Overview badge poll gives the same answer (no DM rows in its activity half)", async () => {
    await computeBadgesForSlots([{ id: 7, verse_type: "aesthetics" }]);
    const call = h.calls.find((c) => c.table === "verse_activity_events");
    expect(call.filters).toEqual(expect.arrayContaining([["eq", "is_read", false], ["neq", "activity_type", "dm_message"]]));
  });
});

describe("reading a DM thread", () => {
  test("marks that thread's dm_message activity rows read, for this persona only", async () => {
    h.rows.verse_activity_events = [{ id: 11 }, { id: 12 }];
    expect(await verseModel.markDmThreadActivitiesRead({ verseType: "aesthetics", recipientSubAccId: 7, threadId: "t-1" })).toBe(2);
    const call = h.calls.find((c) => c.table === "verse_activity_events");
    expect(call.op).toBe("update");
    expect(call.values.is_read).toBe(true);
    expect(call.filters).toEqual(expect.arrayContaining([["eq", "recipient_sub_acc_id", 7], ["eq", "activity_type", "dm_message"],
      ["eq", "object_type", "dm_thread"], ["eq", "object_id", "t-1"], ["eq", "is_read", false]]));
  });

  test("the read handler calls it and clears the reader's look_into signal (source)", () => {
    const src = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
    const read = src.slice(src.indexOf("export async function markDmThreadRead"), src.indexOf("export async function deleteDmThread"));
    expect(read).toMatch(/markDmThreadActivitiesRead\(\{ verseType, recipientSubAccId: subAcc\.id, threadId \}\)/);
    expect(read).toMatch(/clearUnreadSignals\(\{[\s\S]*source: messageSignalModel\.SIGNAL_SOURCES\.LOOK_INTO,[\s\S]*threadId,/);
  });
});

describe("doorbells", () => {
  test("every Verse activity row rings the persona owner's inbox doorbell, after the write", async () => {
    await verseModel.upsertFollowActivity({ verseType: "aesthetics", recipientSubAccId: 7, actorSubAccId: 8, dedupeKey: "aesthetics:follow:7:8" });
    await flush(); await flush();
    expect(h.calls[0].op).toBe("rpc");
    expect(h.calls.some((c) => c.table === "verse_sub_accounts" && c.filters.some(([, k, v]) => k === "id" && v === 7))).toBe(true);
    expect(h.emits).toEqual([["inbox", 501]]);
  });

  test("a doorbell failure never fails the write", async () => {
    const { emitInboxChanged } = await import("../realtimeArch/realtimeEmit.js");
    emitInboxChanged.mockImplementationOnce(() => { throw new Error("bus down"); });
    await expect(verseModel.upsertActivity({ verseType: "aesthetics", recipientSubAccId: 7, actorSubAccId: 8, activityType: "like_post", objectType: "post", objectId: 1, dedupeKey: "k" }))
      .resolves.toBeTruthy();
    await flush(); await flush();
  });

  test("a Verse DM send rings the thread doorbell and the look_into Messages signal, as a released DM does (source)", () => {
    const src = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
    const send = src.slice(src.indexOf("export async function sendDmMessage"), src.indexOf("function sendMessageMutationOutcome"));
    const held = send.indexOf("if (held) {");
    const ring = send.indexOf("emitLookIntoThreadChanged({ threadId });");
    expect(held).toBeGreaterThan(0);
    expect(ring).toBeGreaterThan(held); // a held message rings nothing
    expect(send).toMatch(/lookIntoRecipients\(threadId, subAcc\.id\)[\s\S]*signalUnread\(\{[\s\S]*source: messageSignalModel\.SIGNAL_SOURCES\.LOOK_INTO,/);
    const drainer = fs.readFileSync(new URL("../roraArch/services/mediaReleaseDrainer.js", import.meta.url), "utf8");
    expect(drainer).toMatch(/emitLookIntoThreadChanged\(\{ threadId \}\)[\s\S]*source: sources\.LOOK_INTO/);
  });
});

describe("Look Into stays indistinguishable (owner: no origin marker)", () => {
  test("a Look Into send writes the activity row and thread preview exactly as a Verse send does (source)", () => {
    const li = fs.readFileSync(new URL("../roraArch/services/lookIntoService.js", import.meta.url), "utf8");
    const vs = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
    const send = li.slice(li.indexOf("export async function sendLookIntoMessage"));
    // Production (read-only, 13 Nov): Look Into rows had a name-only actor and a null intent; Verse rows the full actor
    // and OPEN_DM_THREAD. Both now come from the same rule.
    expect(send).toMatch(/const versePreview = messageText \? messageText\.trim\(\)\.slice\(0, 280\) : "\[media\]";/);
    expect(send).toMatch(/const actor = verseDmActor\(sa\);/);
    expect(send).toMatch(/intent: \{ type: "OPEN_DM_THREAD", payload: \{ threadId, label: actor\.name \|\| "DM" \} \},/);
    expect(send).toMatch(/const preview = versePreview\.slice\(0, 120\);/);
    const verseSend = vs.slice(vs.indexOf("export async function sendDmMessage"));
    expect(verseSend).toMatch(/const preview = hasText \? trimmed\.slice\(0, 280\) : "\[media\]";/);
    expect(verseSend).toMatch(/messagePreview: preview\.slice\(0, 120\),/);
    expect(verseSend).toMatch(/intent: \{ type: "OPEN_DM_THREAD", payload: \{ threadId, label: actor\.name \|\| "DM" \} \},/);
  });
});

