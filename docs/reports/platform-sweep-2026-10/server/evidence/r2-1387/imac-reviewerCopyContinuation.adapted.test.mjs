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
// server adaptation (#1387 R3 interface): the run now records its work first (plan) and takes the
// notice's recorded hashes; the removal is modelled truthfully on the moderation state (status first),
// as removeTakedownSubject does, instead of a stub that answers already_removed for every item.
function durable() {
  const work = new Map(), hashes = new Set();
  return { hashes, plan: async ({ hashes: hs, items }) => { for (const x of hs) hashes.add(x); for (const i of items) if (!work.has(i.itemKey)) work.set(i.itemKey, { ...i, state: "outstanding" }); return [...work.values()].map((w) => ({ ...w })); },
    record(settle) { for (const x of settle) { const w = work.get(x.itemKey); if (w && w.state === "outstanding") w.state = x.state; } const o = [...work.values()].filter((w) => w.state === "outstanding"); return { complete: o.length === 0, outstanding: o.map((w) => w.itemKey) }; } };
}
const truthful = (failing = new Set()) => async (s) => {
  const rows = h.store.tables.moderation_subject_state;
  if (rows.some((r) => r.subject_type === s.subjectType && r.subject_id === String(s.subjectId) && r.visibility_state === "removed")) return { outcome: "already_removed" };
  if (failing.has(`${s.subjectType}:${s.subjectId}`)) return { outcome: "failed", code: "fixture_outage" };
  rows.push({ subject_type: s.subjectType, subject_id: String(s.subjectId), visibility_state: "removed" }); return { outcome: "removed" };
};
const runWith = (d, n, removeSubject) => removeTakedownContent({ reference, named: n, plan: d.plan, knownHashes: [...d.hashes], removeSubject,
  findCopies: (x, k) => findIdenticalCopies(x, { knownHashes: k }) });
async function firstRun(d) {
  const out = await runWith(d, named, truthful(new Set(["post:20"])));
  expect(out.record).toMatchObject({ namedObjects: 1, imageHashes: 1, copiesOutstanding: 1 });
  expect(out.record.subjects).toContainEqual(expect.objectContaining({ subjectType: "post", subjectId: "20", outcome: "failed" }));
  expect(d.record(out.settle)).toEqual({ complete: false, outstanding: ["post:20"] });
}
test("REPRO R3: a changed seed profile makes unresolved identical copies disappear from the next run", async () => {
  const d = durable();
  await firstRun(d);
  h.store.tables.user_profiles[0].profile_picture = null;
  const second = await runWith(d, named, truthful());
  const settled = d.record(second.settle);
  // REPRO asserts the defect: complete while post 20 stays live and unremoved.
  expect(settled.complete && !h.store.tables.moderation_subject_state.some((r) => r.subject_type === "post" && r.subject_id === "20" && r.visibility_state === "removed")).toBe(true);
});
test("REPRO R3: a different named item drops the prior outstanding work even while the original seed exists", async () => {
  const d = durable();
  await firstRun(d);
  const second = await runWith(d, [{ subjectType: "user_profile", subjectId: "11" }], truthful());
  const settled = d.record(second.settle);
  expect(settled.complete && !h.store.tables.moderation_subject_state.some((r) => r.subject_type === "post" && r.subject_id === "20" && r.visibility_state === "removed")).toBe(true);
});
test("server check: in both schedules post 20 is retried from the durable work and removed before anything completes", async () => {
  const d = durable();
  await firstRun(d);
  h.store.tables.user_profiles[0].profile_picture = null;
  const second = await runWith(d, named, truthful());
  expect(second.record.subjects).toContainEqual({ subjectType: "post", subjectId: "20", via: "copy", outcome: "removed" });
  expect(d.record(second.settle)).toEqual({ complete: true, outstanding: [] });
});
