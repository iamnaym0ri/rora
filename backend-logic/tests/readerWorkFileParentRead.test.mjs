/**
 * PS-FUNC-API-729 (iMac review of 79172fd4, R1): a Reader work published while a claimed work file is still being
 * checked reaches nobody but its author until every claimed file clears, through the REAL post read path.
 *
 * The real moderation read filter (`filterContentList`, the one every post list and the single-post read use) over
 * the exact moderation_subject_state rows the database writes for such a work:
 *   - held: what rora_post_publication_hold_v1 writes in the create's own transaction for the files block the API
 *     sends (tests/publicationGateEdits.test.mjs, describe R222: holdReason awaiting_attached_file);
 *   - released / removed: what reader_work_file_parent_v1 writes when the last file clears or one is refused
 *     (migration 27; tests/readerWorkFileStages.pgproof.mjs proves each transition, including the races).
 * The repository, contact boundary and lifecycle filter are doubles (pass-through); no request leaves the process.
 *
 * Run: npx vitest run tests/readerWorkFileParentRead.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/reader-parent-read.env";
  process.env.SUPABASE_URL = process.env.SUPABASE_URL || "http://127.0.0.1:9";
  process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "reader-parent-read-not-a-real-key";
  return { states: new Map() };
});
vi.mock("../moderationArch/moderation/repository.js", () => ({
  getSubjectModerationMap: async (_type, ids) => new Map(ids.map(String).filter((id) => mocks.states.has(id)).map((id) => [id, mocks.states.get(id)])),
  getUserReportedSubjectIds: async () => new Set(),
  getSubjectState: async (_type, id) => mocks.states.get(String(id)) || null,
  hasUserReported: async () => false,
  getMatchingMediaAdmissions: async () => new Map(),
}));
vi.mock("../roraArch/services/contactBoundary.js", () => ({ filterContactContent: async (rows) => rows }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ filterLifecycleContent: async (rows) => rows }));

const { filterContentList, filterSingleItem } = await import("../moderationArch/moderation/readFilter.js");

const AUTHOR = 7;
const READER = 9;
const WORK = 501;
const FILE = "c93cec57-af28-50db-ab98-48caaffffc1a";
const BLOCK = Object.freeze({ hold: true, holdReason: "awaiting_attached_file", reasonCodes: [], checks: {}, awaitingResources: [FILE],
  heldAt: "2026-11-02T00:00:00.000Z" });
const work = () => ({ id: WORK, user_id: AUTHOR, visibility: "public", text_content: "[sweep-test] the work's body",
  metadata: { reader: { kind: "work", title: "[sweep-test] work", resourceIds: [FILE], stageClaims: [FILE] }, moderationGate: BLOCK } });
// rora_post_publication_hold_v1, for the block above (TRACK_B_2026-09-23_publication_gate.sql).
const HELD = { visibility_state: "soft_hidden", decision_state: "pending_review", owner_user_id: AUTHOR, origin_architecture: "verse",
  reason_codes: [], actioned_by: null, metadata: { publicationGate: BLOCK } };
// reader_work_file_parent_v1 (migration 27).
const RELEASED = { ...HELD, visibility_state: "visible", decision_state: "clean",
  metadata: { publicationGate: BLOCK, readerWorkFiles: { decision: "released", decidedAt: "2026-11-02T00:01:00.000Z" } } };
const REMOVED = { ...HELD, visibility_state: "removed", decision_state: "actioned", reason_codes: ["attached_file_refused"],
  metadata: { publicationGate: BLOCK, readerWorkFiles: { decision: "removed", refused: [FILE], decidedAt: "2026-11-02T00:01:00.000Z" } } };

const list = (viewer) => filterContentList([work()], { subjectType: "post", viewerUserId: viewer });
const single = (viewer) => filterSingleItem(work(), { subjectType: "post", viewerUserId: viewer });

beforeEach(() => mocks.states.clear());

describe("729: the parent follows every claimed file, through the real read filter", () => {
  test("held for its files: another reader gets nothing (list and single read); the author gets the work itself (#286)", async () => {
    mocks.states.set(String(WORK), HELD);
    expect(await list(READER)).toEqual([]);
    expect(await single(READER)).toBeNull();
    const [own] = await list(AUTHOR);
    // Every held post's author view (the client renders it as posted: #286); the body is the author's own.
    expect(own._moderation.viewerVisibility).toBe("under_review_notice");
    expect(own.text_content).toBe("[sweep-test] the work's body");
  });
  test("the reviewer's case (no hold written) WOULD have been visible: the same work with no state reads full to another reader", async () => {
    const [row] = await list(READER);
    expect(row._moderation.viewerVisibility).toBe("full");
  });
  test("released when its last file cleared: everyone reads it in full", async () => {
    mocks.states.set(String(WORK), RELEASED);
    expect((await list(READER))[0]._moderation.viewerVisibility).toBe("full");
    expect((await list(AUTHOR))[0]._moderation.viewerVisibility).toBe("full");
  });
  test("removed when a file was refused: the author gets the removal notice without the body, another reader a stripped shell", async () => {
    mocks.states.set(String(WORK), REMOVED);
    const [own] = await list(AUTHOR);
    expect(own._moderation.viewerVisibility).toBe("removed_notice");
    expect(JSON.stringify(own)).not.toContain("the work's body");
    const [other] = await list(READER);
    expect(other._moderation.viewerVisibility).toBe("stripped");
    expect(JSON.stringify(other)).not.toContain("the work's body");
    expect(JSON.stringify(other)).not.toContain("attached_file_refused");
  });
});
