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
const { decideTakedownRequest } = await import("../roraArch/services/takedownRequestService.js");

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
    expect(found).toEqual({ namedObjects: 1, hashes: 0, unhashedObjects: 1, copies: [], manual: [], truncated: false });
    expect(await copies.findIdenticalCopies([{ subjectType: "comment", subjectId: "9" }], { objectsOf: objectsOf({}) }))
      .toEqual({ namedObjects: 0, hashes: 0, unhashedObjects: 0, copies: [], manual: [], truncated: false });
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
  const findCopies = async () => ({ namedObjects: 1, hashes: 1, unhashedObjects: 0, truncated: false,
    copies: [{ subjectType: "post", subjectId: "102" }, { subjectType: "verse_profile", subjectId: "501" }],
    manual: [{ sourceTable: "verse_resources", sourceId: "r9", reason: "no_moderation_subject" }] });
  const now = () => new Date("2026-10-30T12:00:00Z");

  test("copies are found BEFORE anything is removed, then named items and copies are removed in that order", async () => {
    const order = [];
    const out = await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now,
      findCopies: async (n) => { order.push("find"); return findCopies(n); },
      removeSubject: async (s) => { order.push(`${s.subjectType}:${s.subjectId}`); return { outcome: "removed" }; } });
    expect(order).toEqual(["find", "post:101", "post:102", "verse_profile:501"]);
    expect(out.complete).toBe(true);
    expect(out.record).toEqual({ version: "takedown-removal-2026-10-30.1", reference: "TD-ABCDEFGH23", decidedAt: "2026-10-30T12:00:00.000Z",
      namedObjects: 1, imageHashes: 1, unhashedObjects: 0, copiesTruncated: false, copiesRemoved: 2, copiesOutstanding: 1,
      subjects: [{ subjectType: "post", subjectId: "101", via: "named", outcome: "removed" },
        { subjectType: "post", subjectId: "102", via: "copy", outcome: "removed" },
        { subjectType: "verse_profile", subjectId: "501", via: "copy", outcome: "removed" }],
      manual: [{ sourceTable: "verse_resources", sourceId: "r9", reason: "no_moderation_subject" }] });
  });

  test("a named item not removed keeps the notice open; a failed copy is recorded and counted outstanding, never hidden", async () => {
    const failNamed = await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now, findCopies,
      removeSubject: async (s) => (s.subjectId === "101" ? { outcome: "not_found" } : { outcome: "removed" }) });
    expect(failNamed.complete).toBe(false);
    const failCopy = await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now, findCopies,
      removeSubject: async (s) => { if (s.subjectId === "102") throw Object.assign(new Error("db 'detail'"), { code: "moderation_state_unavailable" }); return { outcome: s.subjectId === "501" ? "already_removed" : "removed" }; } });
    expect(failCopy.complete).toBe(true);
    expect(failCopy.record.subjects[1]).toEqual({ subjectType: "post", subjectId: "102", via: "copy", outcome: "failed", code: "moderation_state_unavailable" });
    expect(failCopy.record).toMatchObject({ copiesRemoved: 1, copiesOutstanding: 2 });
    const odd = await copies.removeTakedownContent({ reference: "TD-ABCDEFGH23", named, now, findCopies: async () => ({ namedObjects: 0, hashes: 0, unhashedObjects: 0, truncated: false, copies: [], manual: [] }),
      removeSubject: async () => { throw new Error("raw text with \"quotes\""); } });
    expect(odd.record.subjects[0]).toEqual({ subjectType: "post", subjectId: "101", via: "named", outcome: "failed", code: "removal_failed" });
    expect(odd.complete).toBe(false);
  });

  test("a `removed` decision closes a notice only with a removal record, which is stored with it", async () => {
    h.store.tables.takedown_requests.push({ reference: "TD-ABCDEFGH23", status: "received" });
    const actor = { id: "44444444-4444-4444-8444-444444444444" };
    await expect(decideTakedownRequest({ reference: "TD-ABCDEFGH23", decision: "removed", note: "done", actor }))
      .rejects.toMatchObject({ status: 400, code: "takedown_removal_required" });
    const record = { version: "takedown-removal-2026-10-30.1", subjects: [] };
    expect(await decideTakedownRequest({ reference: "TD-ABCDEFGH23", decision: "removed", note: "done", actor, removalRecord: record })).toMatchObject({ status: "removed" });
    expect(h.store.tables.takedown_requests[0].removal_record).toEqual(record);
  });
});
