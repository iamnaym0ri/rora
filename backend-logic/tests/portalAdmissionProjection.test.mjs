// PS-FUNC-ADMIN-069: actual queue/detail read projections with isolated IO,
// and the presentation helpers consumed by both portal screens. No live queue.
import fs from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";

const io = vi.hoisted(() => ({ rows: [], error: null, calls: [] }));
vi.mock("../shared/db.js", () => ({ supabase: {
  from(table) {
    io.calls.push(["from", table]);
    const q = {};
    for (const method of ["select", "eq", "order", "range", "contains"]) {
      q[method] = (...args) => { io.calls.push([method, ...args]); return q; };
    }
    q.then = (ok, fail) => Promise.resolve({ data: io.rows, count: io.rows.length, error: io.error }).then(ok, fail);
    return q;
  },
} }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
const { listByDecisionState } = await import("../moderationArch/moderation/repository.js");
const { getPostReviewSnapshot } = await import("../moderationArch/privilege/reviewedPostService.js");
const portal = await import("../../rora-admin-portal/src/lib/mediaSafety.js");
const files = Object.freeze({ hold: true, holdReason: "awaiting_attached_file", reasonCodes: [] });
const row = (patch = {}) => ({ subject_type: "post", subject_id: "601", visibility_state: "soft_hidden",
  decision_state: "pending_review", metadata: { publicationGate: files }, ...patch });
beforeEach(() => { io.rows = []; io.error = null; io.calls = []; });

describe("069 queue and detail carry the existing files-hold metadata", () => {
  test.each(["pending_review", "flagged"])("%s queue preserves the files hold and paging", async (decision) => {
    io.rows = [row({ decision_state: decision })];
    const result = await listByDecisionState(decision, { limit: 25, subjectType: "post" });
    expect(result).toMatchObject({ items: io.rows, total: 1, hasMore: false, sortScope: "dataset" });
    expect(portal.admissionStageOf(result.items[0])).toBe("checking");
    expect(io.calls).toContainEqual(["eq", "decision_state", decision]);
    expect(io.calls).toContainEqual(["eq", "subject_type", "post"]);
    expect(io.calls).toContainEqual(["select", "*", { count: "exact" }]);
  });
  test("queue storage failure is not an empty queue", async () => {
    io.error = new Error("fixture unavailable");
    await expect(listByDecisionState("pending_review")).rejects.toThrow("fixture unavailable");
  });
  test("atomic detail snapshot preserves files hold and review version", async () => {
    const modState = row();
    const rpc = vi.fn(async () => ({ data: { modState, reviewVersion: "a".repeat(64),
      post: { id: 601, verse_type: "aesthetic_club", text_content: "[sweep-test] benign fixture", media: [] } }, error: null }));
    const result = await getPostReviewSnapshot(601, { db: { rpc } });
    expect(rpc).toHaveBeenCalledWith("get_post_moderation_review_v1", { p_post_id: 601 });
    expect(result.modState).toEqual(modState);
    expect(result.reviewVersion).toBe("a".repeat(64));
    expect(portal.admissionStageOf(result.modState)).toBe("checking");
  });
});

describe("069 current decisions win over historical hold metadata", () => {
  test.each([
    ["files", { publicationGate: files }],
    ["message", { admission: { state: "checking" } }],
  ])("%s released and removed rows are no longer checking", (_name, metadata) => {
    expect(portal.admissionStageOf(row({ visibility_state: "visible", decision_state: "clean", metadata }))).toBeNull();
    expect(portal.admissionStageOf(row({ visibility_state: "removed", decision_state: "removed", metadata }))).toBeNull();
  });
  test("a human keep-held decision is not relabelled automated", () => {
    expect(portal.admissionStageOf(row({ actioned_by: 91 }))).toBe("awaiting_review");
  });
  test("an admission failure cannot fall back to the old automated gate", () => {
    expect(portal.admissionStageOf(row({ metadata: { publicationGate: files, admission: { state: "failed" } } }))).toBeNull();
  });
  test("pure attached-file hold stays automated; codes, quarantine and errors stay human", () => {
    expect(portal.admissionStageOf(row())).toBe("checking");
    expect(portal.admissionStageOf(row({ visibility_state: "quarantined" }))).toBe("awaiting_review");
    for (const patch of [{ reasonCodes: ["spam"] }, { operationalError: "gate_error" }, { operationalError: "required_capability_unavailable" }]) {
      expect(portal.admissionStageOf(row({ metadata: { publicationGate: { ...files, ...patch } } }))).toBe("awaiting_review");
    }
    expect(portal.admissionStageOf({})).toBeNull();
  });
});


describe("069 queue/detail presentation uses one current hold explanation", () => {
  test("files-only reason is explicit; a human decision keeps the reason but changes the stage", () => {
    expect(portal.holdReasonOf(row())).toBe("Waiting for its attached file check · Checking media (automated)");
    expect(portal.holdReasonOf(row({ actioned_by: 91 }))).toBe("Waiting for its attached file check · Awaiting human review");
  });
  test.each(["visible", "removed"])("%s content has no stale waiting label", (visibility_state) => {
    expect(portal.holdReasonOf(row({ visibility_state, decision_state: "clean" }))).toBeNull();
  });
  test("message admission and legacy gate reasons remain readable", () => {
    expect(portal.holdReasonOf(row({ metadata: { admission: { state: "awaiting_review" } } }))).toBe("Awaiting human review");
    expect(portal.holdReasonOf(row({ metadata: { publicationGate: { hold: true, holdReason: "legacy_reason" } } }))).toBe("legacy_reason · Awaiting human review");
    expect(portal.holdReasonOf({})).toBeNull();
  });
  test.each(["QueueScreen", "ContentDetailScreen"])("%s consumes the shared explanation (source wiring only)", (screen) => {
    const source = fs.readFileSync(new URL(`../../rora-admin-portal/src/screens/${screen}.jsx`, import.meta.url), "utf8");
    expect(source).toMatch(/import \{[^}]*holdReasonOf[^}]*\} from "\.\.\/lib\/mediaSafety\.js"/);
    expect(source).toContain(screen === "QueueScreen" ? "holdReasonOf(item)" : "holdReasonOf(modState)");
    if (screen === "ContentDetailScreen") expect(source).toContain("Each attached file must clear its own media review");
  });
});
