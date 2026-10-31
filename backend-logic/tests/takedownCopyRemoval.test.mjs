/**
 * PS-SAFE-API-012 copy removal: the REAL copy finder, owner resolver and
 * removal orchestration against memory tables. Fixture rows only (generated
 * keys and fake hashes); nothing is removed anywhere.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/takedownCopyRemoval.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({ store: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const copies = await import("../moderationArch/privilege/takedownCopyRemoval.js");
const { decideTakedownRequest, recordTakedownRemoval, planTakedownRemoval, getTakedownRequest, loadRemovalHashes, readOutstandingWork } = await import("../roraArch/services/takedownRequestService.js");

const H = "a".repeat(64), OTHER = "b".repeat(64);
const B = "rora-media";
// The image of named post 101 (object o1) is also uploaded as o2 and o3 (same hash):
// o2 shows in post 102, a Verse profile 501 and a Verse resource r9; o3 is deleted.
// o4 has another hash; o5 is historical (no admission hash). A Channel Hub
// attachment carries the same hash on message 77.
function seed() {
  h.store = createMemoryTables({
    media_upload_stages: [
      { id: "s1", object_id: "o1", bucket: B, object_key: "u/1.jpg", sha256: H },
      { id: "s2", object_id: "o2", bucket: B, object_key: "u/2.jpg", sha256: H },
      { id: "s3", object_id: "o3", bucket: B, object_key: "u/3.jpg", sha256: H },
      { id: "s4", object_id: "o4", bucket: B, object_key: "u/4.jpg", sha256: OTHER },
      { id: "s6", object_id: null, bucket: B, object_key: "u/6.jpg", sha256: H },
    ],
    owned_media_objects: [
      { id: "o1", bucket: B, object_key: "u/1.jpg", deleted_at: null },
      { id: "o2", bucket: B, object_key: "u/2.jpg", deleted_at: null },
      { id: "o3", bucket: B, object_key: "u/3.jpg", deleted_at: "2026-10-01T00:00:00Z" },
      { id: "o4", bucket: B, object_key: "u/4.jpg", deleted_at: null },
      { id: "o5", bucket: B, object_key: "h/5.jpg", deleted_at: null },
    ],
    media_storage_references: [
      { bucket: B, object_key: "u/1.jpg", source_table: "rora_posts", source_id: "101", active: true },
      { bucket: B, object_key: "u/2.jpg", source_table: "rora_posts", source_id: "102", active: true },
      { bucket: B, object_key: "u/2.jpg", source_table: "verse_sub_accounts", source_id: "501", active: true },
      { bucket: B, object_key: "u/2.jpg", source_table: "verse_resources", source_id: "r9", active: true },
      { bucket: B, object_key: "u/2.jpg", source_table: "rora_posts", source_id: "103", active: false },
      { bucket: B, object_key: "u/3.jpg", source_table: "rora_posts", source_id: "104", active: true },
      { bucket: B, object_key: "u/4.jpg", source_table: "rora_posts", source_id: "105", active: true },
    ],
    channel_hub_message_attachments: [{ id: "c1", message_id: 77, sha256: H }, { id: "c2", message_id: 78, sha256: OTHER }],
    main_messages: [{ id: 900, sender_id: 30 }],
    dm_messages: [{ id: "11111111-1111-4111-8111-111111111111", sender_subaccount_id: 501 }],
    verse_sub_accounts: [{ id: 501, user_id: 28 }],
    user_profiles: [{ user_id: 30 }],
    moderation_subject_state: [],
    takedown_requests: [],
  });
}
beforeEach(seed);

// The named subject's live objects, as subjectReviewObjects returns them.
const objectsOf = (map) => async (type, id) => ({ items: (map[`${type}:${id}`] || []).map((objectKey, index) => ({ index, bucket: B, objectKey })) });

describe("finding identical copies (read-only)", () => {
  test("every live item showing the same image, mapped to its moderation subject; others listed for a person", async () => {
    const found = await copies.findIdenticalCopies([{ subjectType: "post", subjectId: "101" }], { objectsOf: objectsOf({ "post:101": ["u/1.jpg"] }) });
    expect(found).toMatchObject({ namedObjects: 1, hashes: 1, unhashedObjects: 0, scanLimited: false, removedCopies: [], alreadyRemoved: 0 });
    expect(found.hashValues).toEqual([H]); // only for the notice's durable record
    expect(found.copies).toEqual([{ subjectType: "post", subjectId: "102" }, { subjectType: "verse_profile", subjectId: "501" }]);
    expect(found.manual).toEqual([
      { sourceTable: "verse_resources", sourceId: "r9", reason: "no_moderation_subject" },
      { sourceTable: "channel_hub_messages", sourceId: "77", reason: "no_moderation_subject" },
    ]);
    // Not copies: the named post itself, an inactive reference (103), a deleted object (104), another hash (105, message 78).
    const { hashValues: _h, ...shown } = found;
    expect(JSON.stringify(shown)).not.toMatch(/"10[345]"|"78"|u\/|aaaa/);
  });

  test("an object without an admission hash (historical) is counted, never guessed; no hash means no copies", async () => {
    const found = await copies.findIdenticalCopies([{ subjectType: "post", subjectId: "200" }], { objectsOf: objectsOf({ "post:200": ["h/5.jpg"] }) });
    const none = { hashValues: [], copies: [], removedCopies: [], alreadyRemoved: 0, manual: [], scanLimited: false };
    expect(found).toEqual({ namedObjects: 1, hashes: 0, unhashedObjects: 1, ...none });
    expect(await copies.findIdenticalCopies([{ subjectType: "comment", subjectId: "9" }], { objectsOf: objectsOf({}) }))
      .toEqual({ namedObjects: 0, hashes: 0, unhashedObjects: 0, ...none });
  });

  test("a lookup failure refuses (503), so a removal never runs on a partial copy list", async () => {
    h.store = createMemoryTables({ media_upload_stages: [] }, { failures: { media_upload_stages: { code: "08006", message: "down" } } });
    await expect(copies.findIdenticalCopies([{ subjectType: "post", subjectId: "101" }], { objectsOf: objectsOf({ "post:101": ["u/1.jpg"] }) }))
      .rejects.toMatchObject({ status: 503, code: "takedown_copy_lookup_unavailable" });
  });
});

describe("the named items", () => {
  test("1-20 known subjects with ids in their shape, duplicates folded", () => {
    expect(copies.parseNamedSubjects([{ subjectType: "post", subjectId: "101" }, { subjectType: "post", subjectId: 101 },
      { subjectType: "verse_dm_message", subjectId: "11111111-1111-4111-8111-111111111111" }]))
      .toEqual([{ subjectType: "post", subjectId: "101" }, { subjectType: "verse_dm_message", subjectId: "11111111-1111-4111-8111-111111111111" }]);
    for (const bad of [undefined, [], Array.from({ length: 21 }, (_, i) => ({ subjectType: "post", subjectId: String(i + 1) }))]) {
      expect(() => copies.parseNamedSubjects(bad)).toThrow(expect.objectContaining({ code: "takedown_subjects_required" }));
    }
    for (const bad of [{ subjectType: "seed_asset", subjectId: "1" }, { subjectType: "post", subjectId: "0" }, { subjectType: "post", subjectId: "1 OR 1=1" },
      { subjectType: "verse_chat_message", subjectId: "12" }, { subjectType: "__proto__", subjectId: "1" }]) {
      expect(() => copies.parseNamedSubjects([bad])).toThrow(expect.objectContaining({ code: "takedown_subjects_invalid" }));
    }
  });

  test("owners for a removal's moderation state: messages and profiles read here, posts and comments by the report resolver", async () => {
    expect(await copies.resolveTakedownSubjectOwner("main_dm_message", "900")).toEqual({ ownerUserId: 30, ownerSubaccountId: null, originArchitecture: "main", verseType: null });
    expect(await copies.resolveTakedownSubjectOwner("verse_dm_message", "11111111-1111-4111-8111-111111111111")).toEqual({ ownerUserId: 28, ownerSubaccountId: 501, originArchitecture: "verse", verseType: null });
    expect(await copies.resolveTakedownSubjectOwner("verse_profile", "501")).toEqual({ ownerUserId: 28, ownerSubaccountId: 501, originArchitecture: "verse", verseType: null });
    expect(await copies.resolveTakedownSubjectOwner("user_profile", "30")).toEqual({ ownerUserId: 30, ownerSubaccountId: null, originArchitecture: "main", verseType: null });
    expect(await copies.resolveTakedownSubjectOwner("main_dm_message", "901")).toBe(null);
    const resolve = vi.fn(async () => ({ ownerUserId: 5 }));
    expect(await copies.resolveTakedownSubjectOwner("post", "7", { resolve })).toEqual({ ownerUserId: 5 });
    expect(resolve).toHaveBeenCalledWith("post", "7", expect.any(Object));
  });
});

// The durable work of one notice, modelled as migration 06 keeps it: plan records hashes and items (an
// item already recorded keeps its state) and answers every item; record settles outstanding items only.
function durable() {
  const work = new Map(), hashes = new Set();
  return {
    work, hashes,
    plan: async ({ hashes: hs, items }) => {
      for (const h0 of hs) hashes.add(h0);
      for (const i of items) if (!work.has(i.itemKey)) work.set(i.itemKey, { ...i, state: "outstanding" });
      return [...work.values()].map((w) => ({ ...w }));
    },
    record(settle) {
      for (const x of settle) { const w = work.get(x.itemKey); if (!w) throw new Error(`${x.itemKey} was never planned`); if (w.state === "outstanding") w.state = x.state; }
      const out = [...work.values()].filter((w) => w.state === "outstanding");
      return { named: out.filter((w) => w.kind === "named").length, copies: out.filter((w) => w.kind !== "named").length };
    },
  };
}
const removeVia = (failing = new Set()) => async (s) => {
  const rows = h.store.tables.moderation_subject_state;
  if (rows.some((r) => r.subject_type === s.subjectType && r.subject_id === String(s.subjectId) && r.visibility_state === "removed")) return { outcome: "already_removed" };
  if (failing.has(String(s.subjectId))) return { outcome: "failed", code: "fixture_outage" };
  rows.push({ subject_type: s.subjectType, subject_id: String(s.subjectId), visibility_state: "removed" });
  return { outcome: "removed" };
};

describe("the removal and its record", () => {
  const named = [{ subjectType: "post", subjectId: "101" }];
  const now = () => new Date("2026-10-30T12:00:00Z");
  const find = (n, known) => copies.findIdenticalCopies(n, { objectsOf: objectsOf({ "post:101": ["u/1.jpg"] }), knownHashes: known });

  test("copies are found and the work recorded BEFORE anything is removed; named items first, then copies; a copy a person must remove stays outstanding until attested", async () => {
    const d = durable();
    const order = [];
    const out = await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now,
      findCopies: async (n, k) => { order.push("find"); return find(n, k); },
      plan: async (x) => { order.push("plan"); return d.plan(x); },
      removeSubject: async (s) => { order.push(`${s.subjectType}:${s.subjectId}`); return removeVia()(s); } });
    expect(order).toEqual(["find", "plan", "post:101", "post:102", "verse_profile:501"]);
    expect([...d.hashes]).toEqual([H]);
    expect([...d.work.keys()]).toEqual(["post:101", "post:102", "verse_profile:501", "manual:verse_resources:r9", "manual:channel_hub_messages:77"]);
    expect(out.settle).toEqual([{ itemKey: "post:101", state: "removed" }, { itemKey: "post:102", state: "removed" }, { itemKey: "verse_profile:501", state: "removed" }]);
    expect(out.record).toMatchObject({ version: "takedown-removal-2026-10-30.4", copiesRemoved: 2, namedOutstanding: 0, copiesOutstanding: 2, complete: false, copiesTruncated: false, scanLimited: false,
      manual: [{ sourceTable: "verse_resources", sourceId: "r9" }, { sourceTable: "channel_hub_messages", sourceId: "77" }] });
    expect(JSON.stringify(out.record)).not.toMatch(/aaaa|u\//);
    expect(d.record(out.settle)).toEqual({ named: 0, copies: 2 });
    // The operator attests both hand removals in the next decision: nothing is removed twice, and the work settles.
    const next = await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now, findCopies: find, plan: d.plan, knownHashes: [...d.hashes], removeSubject: removeVia(),
      attested: [{ sourceTable: "verse_resources", sourceId: "r9" }, { sourceTable: "channel_hub_messages", sourceId: "77" }, { sourceTable: "verse_resources", sourceId: "r8" }] });
    expect(next.record.manualResolved).toEqual([{ sourceTable: "verse_resources", sourceId: "r9" }, { sourceTable: "channel_hub_messages", sourceId: "77" }]);
    expect(next.record.subjects).toEqual([]);
    expect(d.record(next.settle)).toEqual({ named: 0, copies: 0 });
    expect(next.record.complete).toBe(true);
  });

  test("a named item not found stays outstanding until the operator withdraws it with a reason; a copy that no longer exists settles as gone; a failure stays outstanding and is recorded, never hidden", async () => {
    const d = durable();
    const named2 = [{ subjectType: "post", subjectId: "101" }, { subjectType: "post", subjectId: "999" }];
    const out = await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named: named2, now, findCopies: find, plan: d.plan,
      attested: [{ sourceTable: "verse_resources", sourceId: "r9" }, { sourceTable: "channel_hub_messages", sourceId: "77" }],
      removeSubject: async (s) => (s.subjectId === "999" ? { outcome: "not_found" } : s.subjectId === "102" ? { outcome: "not_found" }
        : s.subjectId === "501" ? (() => { throw Object.assign(new Error("db 'detail'"), { code: "moderation_state_unavailable" }); })() : removeVia()(s)) });
    expect(out.record.subjects.find((x) => x.subjectId === "501")).toEqual({ subjectType: "verse_profile", subjectId: "501", via: "copy", outcome: "failed", code: "moderation_state_unavailable" });
    expect(out.settle.find((x) => x.itemKey === "post:102")).toEqual({ itemKey: "post:102", state: "gone", note: "no longer exists" });
    expect(d.record(out.settle)).toEqual({ named: 1, copies: 1 });
    expect(JSON.stringify(out.record)).not.toMatch(/db 'detail'/);
    const next = await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now, findCopies: find, plan: d.plan, knownHashes: [...d.hashes], removeSubject: removeVia(),
      withdrawals: [{ itemKey: "post:999", reason: "[sweep-test] wrong id typed; the notice points to post 101" }] });
    expect(next.record.withdrawn).toEqual([{ itemKey: "post:999", reason: "[sweep-test] wrong id typed; the notice points to post 101" }]);
    expect(d.record(next.settle)).toEqual({ named: 0, copies: 0 });
    // A cut-short scan never completes, even with nothing outstanding.
    const cut = await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now, plan: d.plan, removeSubject: removeVia(),
      findCopies: async (n, k) => ({ ...(await find(n, k)), scanLimited: true }) });
    expect(cut.record).toMatchObject({ scanLimited: true, complete: false });
  });

  test("a `removed` decision never closes a notice directly; the plan and the run go through the database functions", async () => {
    h.store.tables.takedown_requests.push({ reference: "TD-ABCDEFGH23", status: "received" });
    const actor = { id: "44444444-4444-4444-8444-444444444444" };
    await expect(decideTakedownRequest({ reference: "TD-ABCDEFGH23", decision: "removed", note: "done", actor }))
      .rejects.toMatchObject({ status: 400, code: "takedown_removal_required" });
    expect(h.store.tables.takedown_requests[0].status).toBe("received");
    const calls = [];
    const db = (row) => ({ rpc: async (name, args) => { calls.push({ name, args }); return { data: [row], error: null }; } });
    expect(await planTakedownRemoval({ reference: "TD-ABCDEFGH23", hashes: [H], items: [{ itemKey: "post:1", kind: "named", detail: {} }], db: db({ outcome: "planned", work: [{ itemKey: "post:1", state: "outstanding" }] }) }))
      .toEqual([{ itemKey: "post:1", state: "outstanding" }]);
    expect(calls[0]).toEqual({ name: "plan_takedown_removal_v1", args: { p_reference: "TD-ABCDEFGH23", p_hashes: [H], p_items: [{ itemKey: "post:1", kind: "named", detail: {} }] } });
    await expect(planTakedownRemoval({ reference: "TD-ABCDEFGH23", hashes: [], items: [], db: db({ outcome: "closed" }) })).rejects.toMatchObject({ status: 409, code: "takedown_request_closed" });
    expect(await recordTakedownRemoval({ reference: "TD-ABCDEFGH23", actor, record: { a: 1 }, settle: [{ itemKey: "post:1", state: "removed" }], note: " done ",
      db: db({ outcome: "removed", run_number: 2, status: "removed", decided_at: "t", named_outstanding: 0, copies_outstanding: 0 }) }))
      .toEqual({ closed: true, run: 2, status: "removed", decidedAt: "t", namedOutstanding: 0, copiesOutstanding: 0 });
    expect(calls.at(-1)).toEqual({ name: "record_takedown_removal_v1", args: { p_reference: "TD-ABCDEFGH23", p_actor: actor.id, p_record: { a: 1 }, p_settle: [{ itemKey: "post:1", state: "removed" }], p_note: "done" } });
    expect(await recordTakedownRemoval({ reference: "TD-ABCDEFGH23", actor, record: {}, db: db({ outcome: "open", run_number: 3, status: "in_review", decided_at: null, named_outstanding: 0, copies_outstanding: 2 }) }))
      .toMatchObject({ closed: false, run: 3, copiesOutstanding: 2 });
    await expect(recordTakedownRemoval({ reference: "TD-ABCDEFGH23", actor, record: {}, db: { rpc: async () => ({ data: null, error: { code: "08006" } }) } })).rejects.toMatchObject({ status: 503 });
  });
});

describe("continuation over the durable work (iMac #1377 R3, #1387 R3)", () => {
  const reference = "TD-ABCDEFGH23";
  // The named profile 30 shows u/1.jpg (hash H); post 20 shows u/2.jpg (the same image).
  const seedProfile = () => {
    h.store.tables.media_storage_references = [{ bucket: B, object_key: "u/1.jpg", source_table: "user_profiles", source_id: "30", active: true },
      { bucket: B, object_key: "u/2.jpg", source_table: "rora_posts", source_id: "20", active: true }];
    h.store.tables.channel_hub_message_attachments = [];
  };
  const run = (d, named, objects, opts = {}) => copies.removeTakedownContent({ reference, named, plan: d.plan, knownHashes: [...d.hashes], removeSubject: removeVia(opts.failing),
    findCopies: (n, k) => copies.findIdenticalCopies(n, { objectsOf: objectsOf(objects), knownHashes: k }), ...opts.extra });

  test("iMac #1387 schedule 1: run 1 removes the named profile but post 20 fails; the profile's image is then cleared; run 2 still finds post 20 by the recorded hash, removes it, and only then is nothing outstanding", async () => {
    seedProfile();
    const d = durable();
    const named = [{ subjectType: "user_profile", subjectId: "30" }];
    const first = await run(d, named, { "user_profile:30": ["u/1.jpg"] }, { failing: new Set(["20"]) });
    expect(d.record(first.settle)).toEqual({ named: 0, copies: 1 });
    h.store.tables.media_storage_references = h.store.tables.media_storage_references.filter((r) => r.source_table !== "user_profiles"); // the seed is cleared
    const second = await run(d, named, {});
    expect(second.record).toMatchObject({ namedObjects: 0, knownHashes: 1, imageHashes: 1 });
    expect(second.record.subjects).toEqual([{ subjectType: "post", subjectId: "20", via: "copy", outcome: "removed" }]);
    expect(d.record(second.settle)).toEqual({ named: 0, copies: 0 });
  });

  test("iMac #1387 schedule 2: a second decision naming a DIFFERENT item keeps the first notice's work: post 20 is still outstanding and is removed", async () => {
    seedProfile();
    const d = durable();
    const first = await run(d, [{ subjectType: "user_profile", subjectId: "30" }], { "user_profile:30": ["u/1.jpg"] }, { failing: new Set(["20"]) });
    d.record(first.settle);
    const second = await run(d, [{ subjectType: "post", subjectId: "777" }], {});
    expect(second.record.subjects.map((x) => `${x.subjectType}:${x.subjectId}:${x.outcome}`)).toEqual(["post:777:removed", "post:20:removed"]);
    expect(d.record(second.settle)).toEqual({ named: 0, copies: 0 });
  });

  test("even with the copy undiscoverable (its upload stage gone too), the outstanding item is retried from the durable work (settled items are never redone)", async () => {
    seedProfile();
    const d = durable();
    const first = await run(d, [{ subjectType: "user_profile", subjectId: "30" }], { "user_profile:30": ["u/1.jpg"] }, { failing: new Set(["20"]) });
    d.record(first.settle);
    h.store.tables.media_upload_stages = [];
    const second = await run(d, [{ subjectType: "user_profile", subjectId: "30" }], {});
    expect(second.record.subjects.map((x) => `${x.subjectId}:${x.outcome}`)).toEqual(["20:removed"]);
    expect(d.record(second.settle)).toEqual({ named: 0, copies: 0 });
  });

  test("an interrupted run (its record never written after removals) leaves the work outstanding; the next run checks each item first and removes nothing twice", async () => {
    seedProfile();
    const d = durable();
    await run(d, [{ subjectType: "user_profile", subjectId: "30" }], { "user_profile:30": ["u/1.jpg"] }); // removals happen; d.record is never called
    expect([...d.work.values()].every((w) => w.state === "outstanding")).toBe(true);
    const removedBefore = h.store.tables.moderation_subject_state.length;
    const second = await run(d, [{ subjectType: "user_profile", subjectId: "30" }], { "user_profile:30": ["u/1.jpg"] });
    expect(h.store.tables.moderation_subject_state.length).toBe(removedBefore);
    expect(second.record).toMatchObject({ copiesAlreadyRemoved: 1 });
    expect(d.record(second.settle)).toEqual({ named: 0, copies: 0 });
  });

  test("201 copies: run 1 removes 200 and leaves 1 outstanding; run 2 moves past the removed ones and finishes", async () => {
    h.store.tables.media_storage_references = [{ bucket: B, object_key: "u/1.jpg", source_table: "rora_posts", source_id: "101", active: true },
      ...Array.from({ length: 201 }, (_, i) => ({ bucket: B, object_key: "u/2.jpg", source_table: "rora_posts", source_id: String(1000 + i), active: true }))];
    h.store.tables.channel_hub_message_attachments = [];
    const d = durable();
    const named = [{ subjectType: "post", subjectId: "101" }];
    const first = await run(d, named, { "post:101": ["u/1.jpg"] });
    expect(first.record).toMatchObject({ copiesTruncated: true, copiesRemoved: 200, copiesRemaining: 1 });
    expect(d.record(first.settle)).toEqual({ named: 0, copies: 1 });
    const second = await run(d, named, { "post:101": ["u/1.jpg"] });
    expect(second.record).toMatchObject({ copiesTruncated: false, copiesRemoved: 1, copiesRemaining: 0, workItems: 202 });
    expect(second.record.subjects.filter((x) => x.via === "copy")).toEqual([{ subjectType: "post", subjectId: "1200", via: "copy", outcome: "removed" }]);
    expect(d.record(second.settle)).toEqual({ named: 0, copies: 0 });
  });

  test("the lookup reads every page (more references than one page), never only the first", async () => {
    h.store.tables.media_storage_references = Array.from({ length: 650 }, (_, i) => ({ bucket: B, object_key: "u/2.jpg", source_table: "rora_posts", source_id: String(5000 + i), active: true }));
    h.store.tables.channel_hub_message_attachments = [];
    const found = await copies.findIdenticalCopies([{ subjectType: "post", subjectId: "101" }], { objectsOf: objectsOf({ "post:101": ["u/1.jpg"] }) });
    expect(found).toMatchObject({ alreadyRemoved: 0, scanLimited: false });
    expect(found.copies).toHaveLength(650);
  });

  test("the operator's lists: hand removals and withdrawals, bounded and shaped", () => {
    expect(copies.parseManualResolved(undefined)).toEqual([]);
    expect(copies.parseManualResolved([{ sourceTable: "verse_resources", sourceId: "r9" }, { sourceTable: "verse_resources", sourceId: "r9" }])).toEqual([{ sourceTable: "verse_resources", sourceId: "r9" }]);
    for (const bad of ["x", [{ sourceTable: "Bad Table", sourceId: "1" }], [{ sourceTable: "t", sourceId: "1 OR 1" }], Array.from({ length: 201 }, (_, i) => ({ sourceTable: "t", sourceId: String(i) }))]) {
      expect(() => copies.parseManualResolved(bad)).toThrow(expect.objectContaining({ code: "takedown_manual_invalid" }));
    }
    expect(copies.parseWithdrawals([{ itemKey: "post:102", reason: " not the image " }])).toEqual([{ itemKey: "post:102", reason: "not the image" }]);
    for (const bad of ["x", [{ itemKey: "post:102" }], [{ itemKey: "post 102", reason: "r" }], [{ itemKey: "post:1", reason: "x".repeat(501) }]]) {
      expect(() => copies.parseWithdrawals(bad)).toThrow(expect.objectContaining({ code: "takedown_withdrawal_invalid" }));
    }
  });
});

// iMac #1392 R3: the durable work and hashes are read in full (keyset pages that
// advance by the rows actually answered), or the run says it could not and can't
// complete. `maxRows` models PostgREST's db-max-rows below the requested range.
describe("durable reads (iMac #1392 R3)", () => {
  const reference = "TD-ABCDEFGH23";
  const noticeRow = { id: "fixture-notice", reference, status: "in_review" };
  const hex = (i) => (i + 1).toString(16).padStart(64, "0");
  const pad = (i) => String(i).padStart(5, "0");
  const manualRow = (i, state) => ({ request_id: noticeRow.id, item_key: `manual:verse_resources:r${pad(i)}`, kind: "manual",
    detail: { sourceTable: "verse_resources", sourceId: `r${pad(i)}` }, state, first_seen_at: "2026-10-30T00:00:00Z" });

  test("reviewer schedule 1, corrected: 5,000 settled items before one outstanding hand-only item: exact counts and the item listed (with its tick), under a 333-row cap", async () => {
    h.store = createMemoryTables({ takedown_requests: [noticeRow], takedown_removal_runs: [],
      takedown_removal_work: Array.from({ length: 5001 }, (_, i) => manualRow(i, i === 5000 ? "outstanding" : "attested")) }, { maxRows: 333 });
    const actual = await getTakedownRequest(reference, { db: h.store.client });
    expect(actual.removal_work).toEqual({ counts: { total: 5001, outstanding: 1, removed: 0, gone: 0, attested: 5000, withdrawn: 0 },
      outstanding: [{ itemKey: "manual:verse_resources:r05000", kind: "manual", detail: { sourceTable: "verse_resources", sourceId: "r05000" } }], after: null, nextAfter: null });
  });

  test("outstanding pages: exactly 500 has no next page; 501 continues to the last; settling the first page advances it; under a 7-row cap", async () => {
    h.store = createMemoryTables({ takedown_removal_work: Array.from({ length: 501 }, (_, i) => manualRow(i, "outstanding")) }, { maxRows: 7 });
    const db = h.store.client;
    const first = await readOutstandingWork(noticeRow.id, { db });
    expect([first.items.length, first.items[0].item_key, first.nextAfter]).toEqual([500, "manual:verse_resources:r00000", "manual:verse_resources:r00499"]);
    const second = await readOutstandingWork(noticeRow.id, { db, after: first.nextAfter });
    expect([second.items.map((w) => w.item_key), second.nextAfter]).toEqual([["manual:verse_resources:r00500"], null]);
    h.store.tables.takedown_removal_work.pop();
    expect((await readOutstandingWork(noticeRow.id, { db })).nextAfter).toBeNull();
    for (const w of h.store.tables.takedown_removal_work.slice(0, 498)) w.state = "attested";
    expect((await readOutstandingWork(noticeRow.id, { db })).items.map((w) => w.item_key)).toEqual(["manual:verse_resources:r00498", "manual:verse_resources:r00499"]);
  });

  test("reviewer schedule 2, corrected: 10,001 stored hashes, the named profile cleared and post 20 matching ONLY the last one: every hash is read through a 333-row cap, post 20 is found and removed, and only then is the run complete", async () => {
    const hashes = Array.from({ length: 10001 }, (_, i) => hex(i));
    const objectId = "00000000-0000-4000-8000-000000000001";
    h.store = createMemoryTables({ takedown_requests: [noticeRow],
      takedown_removal_hashes: [...hashes].reverse().map((sha256) => ({ request_id: noticeRow.id, sha256 })),
      media_upload_stages: [{ id: "s20", object_id: objectId, bucket: B, object_key: "fixture/last.jpg", sha256: hashes.at(-1) }],
      owned_media_objects: [{ id: objectId, bucket: B, object_key: "fixture/last.jpg", deleted_at: null }],
      media_storage_references: [{ bucket: B, object_key: "fixture/last.jpg", source_table: "rora_posts", source_id: "20", active: true }],
      moderation_subject_state: [], channel_hub_message_attachments: [] }, { maxRows: 333 });
    const known = await loadRemovalHashes(reference, { db: h.store.client });
    expect([known.complete, known.hashes.length]).toEqual([true, 10001]);
    expect(known.hashes).toEqual([...hashes].sort());
    const d = durable();
    const out = await copies.removeTakedownContent({ reference, named: [{ subjectType: "user_profile", subjectId: "10" }], knownHashes: known.hashes, knownHashesComplete: known.complete,
      findCopies: (n, k) => copies.findIdenticalCopies(n, { db: h.store.client, objectsOf: async () => ({ items: [] }), knownHashes: k }), plan: d.plan, removeSubject: removeVia() });
    expect(out.record.subjects).toEqual([{ subjectType: "user_profile", subjectId: "10", via: "named", outcome: "removed" }, { subjectType: "post", subjectId: "20", via: "copy", outcome: "removed" }]);
    expect(out.record).toMatchObject({ imageHashes: 10001, knownHashes: 10001, knownHashesLimited: false, scanLimited: false, complete: true });
    expect(d.record(out.settle)).toEqual({ named: 0, copies: 0 });
  });

  test("the enforced hash limit is explicit: past `max` the read is incomplete, and the run records knownHashesLimited and scanLimited and can't complete; exactly `max` is complete", async () => {
    h.store = createMemoryTables({ takedown_requests: [noticeRow], takedown_removal_hashes: Array.from({ length: 51 }, (_, i) => ({ request_id: noticeRow.id, sha256: hex(i) })) }, { maxRows: 7 });
    const over = await loadRemovalHashes(reference, { db: h.store.client, max: 50 });
    expect([over.complete, over.hashes.length]).toEqual([false, 50]);
    h.store.tables.takedown_removal_hashes.pop();
    const exact = await loadRemovalHashes(reference, { db: h.store.client, max: 50 });
    expect([exact.complete, exact.hashes.length]).toEqual([true, 50]);
    seed();
    const d = durable();
    const out = await copies.removeTakedownContent({ reference, named: [{ subjectType: "post", subjectId: "101" }], knownHashes: over.hashes, knownHashesComplete: over.complete,
      attested: [{ sourceTable: "verse_resources", sourceId: "r9" }, { sourceTable: "channel_hub_messages", sourceId: "77" }],
      findCopies: (n, k) => copies.findIdenticalCopies(n, { objectsOf: objectsOf({ "post:101": ["u/1.jpg"] }), knownHashes: k }), plan: d.plan, removeSubject: removeVia() });
    expect(d.record(out.settle)).toEqual({ named: 0, copies: 0 });
    expect(out.record).toMatchObject({ knownHashes: 50, knownHashesLimited: true, scanLimited: true, complete: false });
  });

  test("every lookup advances by the rows actually answered: under a 7-row cap the finder answers exactly what it answers without one", async () => {
    const plain = await copies.findIdenticalCopies([{ subjectType: "post", subjectId: "101" }], { objectsOf: objectsOf({ "post:101": ["u/1.jpg"] }) });
    const tables = h.store.tables;
    h.store = createMemoryTables(tables, { maxRows: 7 });
    const capped = await copies.findIdenticalCopies([{ subjectType: "post", subjectId: "101" }], { objectsOf: objectsOf({ "post:101": ["u/1.jpg"] }) });
    expect(capped).toEqual(plain);
    h.store.tables.media_storage_references = Array.from({ length: 650 }, (_, i) => ({ bucket: B, object_key: "u/2.jpg", source_table: "rora_posts", source_id: String(5000 + i), active: true }));
    h.store.tables.channel_hub_message_attachments = [];
    const many = await copies.findIdenticalCopies([{ subjectType: "post", subjectId: "101" }], { objectsOf: objectsOf({ "post:101": ["u/1.jpg"] }) });
    expect([many.copies.length, many.scanLimited]).toEqual([650, false]);
  });

  test("#1405 A: a reference deleted between two pages (sync_media_reference_v1 deletes and re-inserts) hides no later one: the read is a keyset on the primary key, never an offset", async () => {
    h.store.tables.channel_hub_message_attachments = [];
    h.store.tables.media_storage_references = Array.from({ length: 650 }, (_, i) => ({ bucket: B, object_key: "u/2.jpg", source_table: "rora_posts", source_id: String(5000 + i), active: true }));
    let reads = 0;
    const db = { from: (t) => {
      if (t === "media_storage_references" && ++reads === 2) h.store.tables.media_storage_references.splice(0, 1); // post 5000 leaves before page 2
      return h.store.client.from(t);
    } };
    const moved = await copies.findIdenticalCopies([{ subjectType: "post", subjectId: "101" }], { db, objectsOf: objectsOf({ "post:101": ["u/1.jpg"] }) });
    // Under an offset, post 5500 would move to offset 499 and be skipped; the keyset still reads it.
    expect(moved.copies.map((c) => c.subjectId)).toContain("5500");
    expect([moved.scanLimited, moved.copies.length]).toEqual([false, 650]); // post 5000 was read before it left; its removal answers not_found (gone)
  });

  test("#1405 A, the iMac's default-boundary schedule corrected: 500 references fill page 1, one earlier post's five references are deleted before the next read, and the last copy (post 9999) is still found; the run is complete only after it is removed", async () => {
    const H1 = "c".repeat(64);
    const objs = Array.from({ length: 5 }, (_, i) => ({ id: `ob${i}`, bucket: B, object_key: `fixture/k${i}.jpg`, deleted_at: null }));
    const refs = objs.flatMap((o) => Array.from({ length: 100 }, (_, i) => ({ bucket: B, object_key: o.object_key, source_table: "rora_posts", source_id: String(1000 + i), active: true })));
    refs.push({ bucket: B, object_key: objs[4].object_key, source_table: "rora_posts", source_id: "9999", active: true });
    h.store = createMemoryTables({ media_upload_stages: objs.map((o, i) => ({ id: `st${i}`, object_id: o.id, bucket: B, object_key: o.object_key, sha256: H1 })),
      owned_media_objects: objs, media_storage_references: refs, moderation_subject_state: [], channel_hub_message_attachments: [] });
    let reads = 0;
    const db = { from: (t) => {
      if (t === "media_storage_references" && ++reads === 2) h.store.tables.media_storage_references = h.store.tables.media_storage_references.filter((r) => r.source_id !== "1000");
      return h.store.client.from(t);
    } };
    const named = [{ subjectType: "user_profile", subjectId: "10" }];
    const found = await copies.findIdenticalCopies(named, { db, objectsOf: async () => ({ items: [] }), knownHashes: [H1] });
    expect(found.copies.map((c) => c.subjectId)).toContain("9999");
    expect([found.copies.length, found.scanLimited]).toEqual([101, false]);
    const d = durable();
    const removed = [];
    const out = await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, knownHashes: [H1], findCopies: async () => found, plan: d.plan,
      removeSubject: async (sub) => { removed.push(sub.subjectId); return { outcome: sub.subjectId === "1000" ? "not_found" : "removed" }; } });
    expect(removed).toContain("9999");
    expect(d.record(out.settle)).toEqual({ named: 0, copies: 0 });
    expect(out.record).toMatchObject({ complete: true, scanLimited: false, copiesOutstanding: 0 });
  });

  test("#1405 A under a 1-row cap: two references, the first deleted after it is read; the second is still found", async () => {
    h.store = createMemoryTables({ media_upload_stages: [{ id: "s1", object_id: "o1", bucket: B, object_key: "u/1.jpg", sha256: H }],
      owned_media_objects: [{ id: "o1", bucket: B, object_key: "u/1.jpg", deleted_at: null }],
      media_storage_references: [{ bucket: B, object_key: "u/1.jpg", source_table: "rora_posts", source_id: "1", active: true }, { bucket: B, object_key: "u/1.jpg", source_table: "rora_posts", source_id: "2", active: true }],
      moderation_subject_state: [], channel_hub_message_attachments: [] }, { maxRows: 1 });
    let reads = 0;
    const db = { from: (t) => { if (t === "media_storage_references" && ++reads === 2) h.store.tables.media_storage_references.shift(); return h.store.client.from(t); } };
    const found = await copies.findIdenticalCopies([], { db, objectsOf: async () => ({ items: [] }), knownHashes: [H] });
    expect(found.copies.map((c) => c.subjectId)).toEqual(["1", "2"]);
    expect(found.scanLimited).toBe(false);
  });

  test("the scan limit is truthful at its boundary: exactly MAX_SCAN_ROWS references is complete; one more says scanLimited", async () => {
    const refs = (n) => Array.from({ length: n }, (_, i) => ({ bucket: B, object_key: "u/2.jpg", source_table: "rora_posts", source_id: String(100000 + i), active: true }));
    h.store.tables.channel_hub_message_attachments = [];
    h.store.tables.media_storage_references = refs(copies.MAX_SCAN_ROWS);
    const exact = await copies.findIdenticalCopies([{ subjectType: "post", subjectId: "101" }], { objectsOf: objectsOf({ "post:101": ["u/1.jpg"] }) });
    expect([exact.copies.length, exact.scanLimited]).toEqual([copies.MAX_SCAN_ROWS, false]);
    h.store.tables.media_storage_references = refs(copies.MAX_SCAN_ROWS + 1);
    const over = await copies.findIdenticalCopies([{ subjectType: "post", subjectId: "101" }], { objectsOf: objectsOf({ "post:101": ["u/1.jpg"] }) });
    expect(over.scanLimited).toBe(true);
  }, 60_000);
});
