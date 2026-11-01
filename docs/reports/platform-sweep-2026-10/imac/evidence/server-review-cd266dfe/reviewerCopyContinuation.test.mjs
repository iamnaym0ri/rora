// Synthetic rows only, no media bytes or network. PASS REPRO means defect present.
import { beforeEach, expect, test, vi } from "vitest";
import fs from "node:fs";
const h = vi.hoisted(() => ({ store: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => h.store.client.from(...a) } }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const { findIdenticalCopies, removeTakedownContent } = await import("../moderationArch/privilege/takedownCopyRemoval.js");
const B = "rora-media", H = "a".repeat(64);
const O1 = "00000000-0000-4000-8000-000000000001", O2 = "00000000-0000-4000-8000-000000000002";
const named = [{ subjectType: "user_profile", subjectId: "10" }];
const reference = "TD-ABCDEFGH23";
beforeEach(() => {
  h.store = createMemoryTables({
    user_profiles: [{ user_id: 10, profile_picture: `/media/owned/${O1}` }, { user_id: 11, profile_picture: null }],
    media_upload_stages: [{ id: "s1", object_id: O1, bucket: B, object_key: "u/1.jpg", sha256: H },
      { id: "s2", object_id: O2, bucket: B, object_key: "u/2.jpg", sha256: H }],
    owned_media_objects: [{ id: O1, bucket: B, object_key: "u/1.jpg", deleted_at: null },
      { id: O2, bucket: B, object_key: "u/2.jpg", deleted_at: null }],
    media_storage_references: [{ bucket: B, object_key: "u/1.jpg", source_table: "user_profiles", source_id: "10", active: true },
      { bucket: B, object_key: "u/2.jpg", source_table: "rora_posts", source_id: "20", active: true }],
    moderation_subject_state: [], channel_hub_message_attachments: [], media_erasure_ledger: [], media_storage_fences: [],
  });
});
async function firstRun() {
  const out = await removeTakedownContent({ reference, named, findCopies: findIdenticalCopies,
    removeSubject: async s => s.subjectType === "user_profile" ? { outcome: "removed" } : { outcome: "failed", code: "fixture_outage" } });
  expect(out).toMatchObject({ complete: false, record: { namedObjects: 1, imageHashes: 1, copiesOutstanding: 1 } });
  expect(out.record.subjects).toContainEqual(expect.objectContaining({ subjectType: "post", subjectId: "20", outcome: "failed" }));
  h.store.tables.moderation_subject_state.push({ subject_type: "user_profile", subject_id: "10", visibility_state: "removed" });
  return out;
}
test("REPRO R3: a changed seed profile makes unresolved identical copies disappear from the next run", async () => {
  const first = await firstRun();
  // An ordinary profile edit/cleanup can remove this reference between decisions.
  h.store.tables.user_profiles[0].profile_picture = null;
  const second = await removeTakedownContent({ reference, named, priorAttested: first.record.manualResolved,
    findCopies: findIdenticalCopies, removeSubject: async () => ({ outcome: "already_removed" }) });
  expect(second).toMatchObject({ complete: true, record: { namedObjects: 0, imageHashes: 0, copiesOutstanding: 0 } });
  expect(h.store.tables.media_storage_references.some(r => r.source_id === "20" && r.active)).toBe(true);
  expect(h.store.tables.moderation_subject_state.some(r => r.subject_type === "post" && r.subject_id === "20" && r.visibility_state === "removed")).toBe(false);
  fs.writeFileSync(new URL("../../docs/reports/platform-sweep-2026-10/server/evidence/r2-1377/reviewer-copy-runs.json", import.meta.url), JSON.stringify([first.record, second.record], null, 2));
});
test("REPRO R3: a different named item drops the prior outstanding work even while the original seed exists", async () => {
  const first = await firstRun();
  const second = await removeTakedownContent({ reference, named: [{ subjectType: "user_profile", subjectId: "11" }],
    priorAttested: first.record.manualResolved, findCopies: findIdenticalCopies, removeSubject: async () => ({ outcome: "removed" }) });
  expect(second).toMatchObject({ complete: true, record: { namedObjects: 0, copiesOutstanding: 0 } });
  expect((await findIdenticalCopies(named)).copies).toEqual([{ subjectType: "post", subjectId: "20" }]);
});
