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
const { decideTakedownRequest, recordTakedownRemoval } = await import("../roraArch/services/takedownRequestService.js");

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
    expect(found).toMatchObject({ namedObjects: 1, hashes: 1, unhashedObjects: 0, truncated: false });
    expect(found.copies).toEqual([{ subjectType: "post", subjectId: "102" }, { subjectType: "verse_profile", subjectId: "501" }]);
    expect(found.manual).toEqual([
      { sourceTable: "verse_resources", sourceId: "r9", reason: "no_moderation_subject" },
      { sourceTable: "channel_hub_messages", sourceId: "77", reason: "no_moderation_subject" },
    ]);
    // Not copies: the named post itself, an inactive reference (103), a deleted object (104), another hash (105, message 78).
    expect(JSON.stringify(found)).not.toMatch(/"10[345]"|"78"|u\/|aaaa/);
  });

  test("an object without an admission hash (historical) is counted, never guessed; no hash means no copies", async () => {
    const found = await copies.findIdenticalCopies([{ subjectType: "post", subjectId: "200" }], { objectsOf: objectsOf({ "post:200": ["h/5.jpg"] }) });
    const none = { copies: [], alreadyRemoved: 0, remaining: 0, manual: [], truncated: false, scanLimited: false };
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

describe("the removal and its record", () => {
  const named = [{ subjectType: "post", subjectId: "101" }];
  const findCopies = async () => ({ namedObjects: 1, hashes: 1, unhashedObjects: 0, truncated: false, scanLimited: false, alreadyRemoved: 0, remaining: 0,
    copies: [{ subjectType: "post", subjectId: "102" }, { subjectType: "verse_profile", subjectId: "501" }],
    manual: [{ sourceTable: "verse_resources", sourceId: "r9", reason: "no_moderation_subject" }] });
  const now = () => new Date("2026-10-30T12:00:00Z");
  const r9 = { sourceTable: "verse_resources", sourceId: "r9" };

  test("copies are found BEFORE anything is removed, then named items and copies are removed in that order; a copy a person must remove keeps the run incomplete until attested", async () => {
    const order = [];
    const out = await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now,
      findCopies: async (n) => { order.push("find"); return findCopies(n); },
      removeSubject: async (s) => { order.push(`${s.subjectType}:${s.subjectId}`); return { outcome: "removed" }; } });
    expect(order).toEqual(["find", "post:101", "post:102", "verse_profile:501"]);
    expect(out.complete).toBe(false);
    expect(out.record).toEqual({ version: "takedown-removal-2026-10-30.2", reference: "TD-ABCDEFGH23", decidedAt: "2026-10-30T12:00:00.000Z",
      namedObjects: 1, imageHashes: 1, unhashedObjects: 0, copiesTruncated: false, scanLimited: false, copiesRemoved: 2, copiesAlreadyRemoved: 0,
      copiesRemaining: 0, namedOutstanding: 0, copiesOutstanding: 1, complete: false, manualResolved: [],
      subjects: [{ subjectType: "post", subjectId: "101", via: "named", outcome: "removed" },
        { subjectType: "post", subjectId: "102", via: "copy", outcome: "removed" },
        { subjectType: "verse_profile", subjectId: "501", via: "copy", outcome: "removed" }],
      manual: [{ sourceTable: "verse_resources", sourceId: "r9", reason: "no_moderation_subject", resolved: false }] });
    // The operator attests the hand removal: this run, or an earlier run of the notice, counts.
    const attested = await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now, findCopies, attested: [r9], removeSubject: async () => ({ outcome: "already_removed" }) });
    expect(attested).toMatchObject({ complete: true, record: { copiesOutstanding: 0, manualResolved: [r9], manual: [{ ...r9, resolved: true }] } });
    expect((await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now, findCopies, priorAttested: [r9], removeSubject: async () => ({ outcome: "already_removed" }) })).complete).toBe(true);
    // An attestation for an item the lookup does not list counts for nothing.
    expect((await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now, findCopies, attested: [{ sourceTable: "verse_resources", sourceId: "r8" }],
      removeSubject: async () => ({ outcome: "removed" }) })).record).toMatchObject({ manualResolved: [], copiesOutstanding: 1, complete: false });
  });

  test("a named item not removed, or a failed copy, keeps the run incomplete; failures are recorded and counted outstanding, never hidden", async () => {
    const failNamed = await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now, findCopies, attested: [r9],
      removeSubject: async (s) => (s.subjectId === "101" ? { outcome: "not_found" } : { outcome: "removed" }) });
    expect(failNamed).toMatchObject({ complete: false, record: { namedOutstanding: 1, copiesOutstanding: 0 } });
    const failCopy = await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now, findCopies, attested: [r9],
      removeSubject: async (s) => { if (s.subjectId === "102") throw Object.assign(new Error("db 'detail'"), { code: "moderation_state_unavailable" }); return { outcome: s.subjectId === "501" ? "already_removed" : "removed" }; } });
    expect(failCopy.complete).toBe(false);
    expect(failCopy.record.subjects[1]).toEqual({ subjectType: "post", subjectId: "102", via: "copy", outcome: "failed", code: "moderation_state_unavailable" });
    expect(failCopy.record).toMatchObject({ copiesRemoved: 1, copiesOutstanding: 1, namedOutstanding: 0, complete: false });
    const odd = await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now, findCopies: async () => ({ namedObjects: 0, hashes: 0, unhashedObjects: 0, truncated: false, scanLimited: false, alreadyRemoved: 0, remaining: 0, copies: [], manual: [] }),
      removeSubject: async () => { throw new Error("raw text with \"quotes\""); } });
    expect(odd.record.subjects[0]).toEqual({ subjectType: "post", subjectId: "101", via: "named", outcome: "failed", code: "removal_failed" });
    expect(odd.complete).toBe(false);
    // A cut-short scan never completes, even with nothing else outstanding.
    expect((await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now, findCopies: async () => ({ ...(await findCopies()), manual: [], scanLimited: true }),
      removeSubject: async () => ({ outcome: "removed" }) })).complete).toBe(false);
  });

  test("a `removed` decision never closes a notice directly: only a complete removal run does (record_takedown_removal_v1)", async () => {
    h.store.tables.takedown_requests.push({ reference: "TD-ABCDEFGH23", status: "received" });
    const actor = { id: "44444444-4444-4444-8444-444444444444" };
    await expect(decideTakedownRequest({ reference: "TD-ABCDEFGH23", decision: "removed", note: "done", actor, removalRecord: { subjects: [] } }))
      .rejects.toMatchObject({ status: 400, code: "takedown_removal_required" });
    expect(h.store.tables.takedown_requests[0].status).toBe("received");
    const calls = [];
    const db = (outcome) => ({ rpc: async (name, args) => { calls.push({ name, args }); return { data: [{ outcome, run_number: 2, status: outcome === "removed" ? "removed" : "in_review", decided_at: outcome === "removed" ? "t" : null }], error: null }; } });
    expect(await recordTakedownRemoval({ reference: "TD-ABCDEFGH23", actor, complete: true, record: { a: 1 }, note: " done ", db: db("removed") }))
      .toEqual({ closed: true, run: 2, status: "removed", decidedAt: "t" });
    expect(calls[0]).toEqual({ name: "record_takedown_removal_v1", args: { p_reference: "TD-ABCDEFGH23", p_actor: actor.id, p_complete: true, p_record: { a: 1 }, p_note: "done" } });
    expect(await recordTakedownRemoval({ reference: "TD-ABCDEFGH23", actor, complete: false, record: { a: 1 }, note: "x", db: db("open") }))
      .toEqual({ closed: false, run: 2, status: "in_review", decidedAt: null });
    await expect(recordTakedownRemoval({ reference: "TD-ABCDEFGH23", actor, complete: false, record: {}, db: db("closed") })).rejects.toMatchObject({ status: 409, code: "takedown_request_closed" });
    await expect(recordTakedownRemoval({ reference: "TD-ABCDEFGH23", actor, complete: false, record: {}, db: { rpc: async () => ({ data: null, error: { code: "08006" } }) } }))
      .rejects.toMatchObject({ status: 503 });
  });
});

describe("continuation (iMac #1377 R3)", () => {
  const named = [{ subjectType: "post", subjectId: "101" }];
  const reference = "TD-ABCDEFGH23";
  const find = (n) => copies.findIdenticalCopies(n, { objectsOf: objectsOf({ "post:101": ["u/1.jpg"] }) });
  // The ordinary removal, modelled on the moderation state: status first, then removed.
  const removeSubject = (failing = new Set()) => async (s) => {
    const rows = h.store.tables.moderation_subject_state;
    if (rows.some((r) => r.subject_type === s.subjectType && r.subject_id === String(s.subjectId) && r.visibility_state === "removed")) return { outcome: "already_removed" };
    if (failing.has(s.subjectId)) return { outcome: "failed", code: "fixture_outage" };
    rows.push({ subject_type: s.subjectType, subject_id: String(s.subjectId), visibility_state: "removed" });
    return { outcome: "removed" };
  };

  test("the iMac's schedule 1: named removed, two automatic copies fail, two items need a person: incomplete with 4 outstanding, and the next run finishes it", async () => {
    const first = await copies.removeTakedownContent({ reference, named, findCopies: find, removeSubject: removeSubject(new Set(["102", "501"])) });
    expect(first.complete).toBe(false);
    expect(first.record).toMatchObject({ namedOutstanding: 0, copiesOutstanding: 4, copiesRemoved: 0 });
    // Next decision: the named post is already removed (checked, not removed again), the copies succeed, the operator attests the two.
    const second = await copies.removeTakedownContent({ reference, named, findCopies: find, removeSubject: removeSubject(),
      attested: [{ sourceTable: "verse_resources", sourceId: "r9" }, { sourceTable: "channel_hub_messages", sourceId: "77" }] });
    expect(second.record.subjects).toEqual([{ subjectType: "post", subjectId: "101", via: "named", outcome: "already_removed" },
      { subjectType: "post", subjectId: "102", via: "copy", outcome: "removed" }, { subjectType: "verse_profile", subjectId: "501", via: "copy", outcome: "removed" }]);
    expect(second).toMatchObject({ complete: true, record: { copiesOutstanding: 0, namedOutstanding: 0 } });
  });

  test("the iMac's schedule 2: 201 copies: the first run removes 200 and stays incomplete (1 remaining); the next run moves past the removed ones and completes", async () => {
    h.store.tables.media_storage_references = [{ bucket: B, object_key: "u/1.jpg", source_table: "rora_posts", source_id: "101", active: true },
      ...Array.from({ length: 201 }, (_, i) => ({ bucket: B, object_key: "u/2.jpg", source_table: "rora_posts", source_id: String(1000 + i), active: true }))];
    h.store.tables.channel_hub_message_attachments = [];
    const first = await copies.removeTakedownContent({ reference, named, findCopies: find, removeSubject: removeSubject() });
    expect(first).toMatchObject({ complete: false, record: { copiesTruncated: true, copiesRemoved: 200, copiesRemaining: 1, copiesOutstanding: 1 } });
    const second = await copies.removeTakedownContent({ reference, named, findCopies: find, removeSubject: removeSubject() });
    expect(second.record).toMatchObject({ copiesTruncated: false, copiesRemoved: 1, copiesAlreadyRemoved: 200, copiesRemaining: 0, copiesOutstanding: 0, complete: true });
    expect(second.record.subjects.filter((s) => s.via === "copy")).toEqual([{ subjectType: "post", subjectId: "1200", via: "copy", outcome: "removed" }]);
  });

  test("the lookup reads every page (more references than one page), never only the first", async () => {
    h.store.tables.media_storage_references = Array.from({ length: 650 }, (_, i) => ({ bucket: B, object_key: "u/2.jpg", source_table: "rora_posts", source_id: String(5000 + i), active: true }));
    h.store.tables.channel_hub_message_attachments = [];
    const found = await find(named);
    expect(found).toMatchObject({ alreadyRemoved: 0, remaining: 450, truncated: true, scanLimited: false });
    expect(found.copies).toHaveLength(200);
  });

  test("the operator's hand-removal list: at most 200 known-shaped items, folded", () => {
    expect(copies.parseManualResolved(undefined)).toEqual([]);
    expect(copies.parseManualResolved([{ sourceTable: "verse_resources", sourceId: "r9" }, { sourceTable: "verse_resources", sourceId: "r9" }])).toEqual([{ sourceTable: "verse_resources", sourceId: "r9" }]);
    for (const bad of ["x", [{ sourceTable: "Bad Table", sourceId: "1" }], [{ sourceTable: "t", sourceId: "1 OR 1" }], Array.from({ length: 201 }, (_, i) => ({ sourceTable: "t", sourceId: String(i) }))]) {
      expect(() => copies.parseManualResolved(bad)).toThrow(expect.objectContaining({ code: "takedown_manual_invalid" }));
    }
  });
});
