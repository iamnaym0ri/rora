/**
 * PS-FUNC-API-065 (release 2.2.2): the author's profile post list answers each
 * held post's moderation stage and the OWNER admission view next to the existing
 * `review: { status, reason }`, so the app can tell an automated check from a
 * person's queue. Additive only; other viewers never receive a held row.
 *
 * The real handler (listProfileMainPosts), the real publication review builder
 * and the real read-filter admission description run. The database, the list
 * model and the profile, contact, lifecycle and eligibility authorities are
 * doubled. No request leaves the process.
 *
 * Run: npx vitest run tests/profileMainPostsReviewStage.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/profile-review-stage.env";
  process.env.SUPABASE_URL = "https://db.profile-review-stage.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "profile-review-stage-not-a-real-key";
  return { rows: [], states: new Map() };
});

vi.mock("../shared/db.js", () => {
  const builder = (table) => {
    const chain = { select: () => chain, eq: () => chain,
      maybeSingle: async () => ({ data: table === "rora" ? { id: 5 } : { privacy_settings: {} }, error: null }) };
    return chain;
  };
  return { supabase: { from: (table) => builder(table), rpc: async () => ({ data: false, error: null }) } };
});
vi.mock("../roraArch/models/mainContentModel.js", () => ({
  parseCursorRaw: () => null,
  listContent: async () => ({ rows: mocks.rows, hasMore: false }),
  resolveAuthors: async () => ({ userMap: { 5: { username: "owner", name: "Owner" } }, profileMap: { 5: { profile_picture: "" } } }),
  checkLikedBatch: async () => new Set(),
}));
vi.mock("../roraArch/models/blockModel.js", () => ({ isBlocked: async () => false }));
vi.mock("../roraArch/models/accountLifecycleModel.js", () => ({ findActiveDeactivation: async () => null }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ filterLifecycleContent: async (rows) => rows }));
vi.mock("../roraArch/services/contactBoundary.js", () => ({ filterContactContent: async (rows) => rows }));
vi.mock("../roraArch/contracts/profileVisibility.js", () => ({ canViewUserProfile: async () => ({ allowed: true }) }));
vi.mock("../roraArch/contracts/contentEligibility.js", () => ({
  classifyContent: () => ({ tier: "general" }), mayAccess: () => ({ allowed: true }), shouldBlur: () => false,
}));
vi.mock("../moderationArch/moderation/repository.js", () => ({
  getSubjectStatesBatch: async (_type, ids) => new Map(ids.map(String).filter((id) => mocks.states.has(id)).map((id) => [id, mocks.states.get(id)])),
  getSubjectState: async () => null,
}));

const { listProfileMainPosts } = await import("../roraArch/services/profileMainPostsService.js");

const OWNER = 5;
const OTHER = 9;
const HELD_AT = "2026-11-01T21:49:28.000Z";
const row = (id) => ({ id, user_id: OWNER, post_type: "image", text_content: `[sweep-test] ${id}`, media: [], metadata: {},
  created_at: `2026-11-01T21:4${id % 10}:00.000Z` });
const gateHold = (block, extra = {}) => ({ visibility_state: "soft_hidden", decision_state: "pending_review",
  reason_codes: block.reasonCodes || [], metadata: { publicationGate: block }, updated_at: "2026-11-01T21:49:29.000Z", ...extra });

async function list(viewer) {
  const response = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } };
  await listProfileMainPosts({ params: { userId: String(OWNER) }, query: {}, session: { user: { id: viewer } } }, response);
  return response;
}
const item = (body, id) => body.items.find((entry) => String(entry.postId ?? entry.id) === String(id));

beforeEach(() => {
  mocks.rows = [row(3501), row(3502), row(3503), row(3504)];
  mocks.states.clear();
  // 3501: an automated check (the machine releases it); 3502: a person's queue;
  // 3503: a machine hold the worker escalated with a restricted code; 3504: visible.
  mocks.states.set("3501", gateHold({ hold: true, holdReason: "uncertain_result", reasonCodes: [], heldAt: HELD_AT }));
  mocks.states.set("3502", gateHold({ hold: true, holdReason: "awaiting_human_review", reasonCodes: ["targeted_harassment"], heldAt: HELD_AT }));
  mocks.states.set("3503", gateHold({ hold: true, holdReason: "uncertain_result", reasonCodes: [], heldAt: HELD_AT },
    { visibility_state: "quarantined", reason_codes: ["child_safety_review_priority"] }));
});

describe("PS-FUNC-API-065: the author's profile post list answers the stage and the owner admission view", () => {
  test("an automated check says automated / checking; the post stays held (in_review) but is the author's own post (#286)", async () => {
    const { statusCode, body } = await list(OWNER);
    expect(statusCode).toBe(200);
    const held = item(body, 3501);
    expect(held.publication.status).toBe("in_review");
    // Owner rule #286: the author's held post carries its own content, so it renders as posted.
    expect(held.unavailable).toBe(false);
    expect(JSON.stringify(held)).toContain("[sweep-test] 3501");
    expect(held.review).toEqual({ status: "in_review", reason: "uncertain_result", stage: "automated",
      admission: { state: "checking", since: HELD_AT } });
  });
  test("a person's queue stays human / awaiting_review with the owner-safe reason", async () => {
    const { body } = await list(OWNER);
    expect(item(body, 3502).review).toEqual({ status: "in_review", reason: "awaiting_human_review", stage: "human",
      admission: { state: "awaiting_review", since: HELD_AT, reasonCode: "targeted_harassment" } });
  });
  test("an escalated hold is human and never names a restricted child-safety code", async () => {
    const { body } = await list(OWNER);
    const escalated = item(body, 3503);
    expect(escalated.review).toEqual({ status: "in_review", reason: "uncertain_result", stage: "human",
      admission: { state: "awaiting_review", since: HELD_AT } });
    expect(JSON.stringify(escalated)).not.toContain("child_safety_review_priority");
  });
  test("a visible post has no review; other viewers get no held row at all", async () => {
    const own = await list(OWNER);
    expect(item(own.body, 3504).review).toBeUndefined();
    expect(item(own.body, 3504).publication.status).toBe("published");
    const other = await list(OTHER);
    expect(other.statusCode).toBe(200);
    expect(other.body.items.map((entry) => String(entry.postId ?? entry.id))).toEqual(["3504"]);
    expect(JSON.stringify(other.body)).not.toMatch(/in_review|checking|awaiting_review|uncertain_result/);
  });
  test("#286: every held post of the author (automated, human or escalated) carries its content; others get none of it", async () => {
    const { body } = await list(OWNER);
    for (const id of [3501, 3502, 3503]) {
      expect(item(body, id).unavailable).toBe(false);
      expect(JSON.stringify(item(body, id))).toContain(`[sweep-test] ${id}`);
    }
    const other = await list(OTHER);
    for (const id of [3501, 3502, 3503]) expect(JSON.stringify(other.body)).not.toContain(`[sweep-test] ${id}`);
  });
  test("a removed post of the author stays a notice shell (no caption), unchanged by #286", async () => {
    mocks.states.set("3504", { visibility_state: "removed", decision_state: "actioned", reason_codes: ["spam"], metadata: {} });
    const { body } = await list(OWNER);
    const removed = item(body, 3504);
    expect(removed.unavailable).toBe(true);
    expect(removed.publication.status).toBe("removed");
    expect(JSON.stringify(removed)).not.toContain("[sweep-test] 3504");
  });
});
