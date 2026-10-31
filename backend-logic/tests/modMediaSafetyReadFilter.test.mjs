// READ FILTER — owner-visible admission fields (media-safety contract §4.3).
//
//   SUPABASE_URL=http://rf.invalid SUPABASE_SERVICE_ROLE_KEY=not-a-key REDIS_URL= \
//     npx vitest run tests/modMediaSafetyReadFilter.test.mjs
//
// Owners (and privileged reviewers) see, additively:
//   _moderation.admission = { state: checking|awaiting_review|refused|released, since, reasonCode? }
//   _moderation.review    = { stage: automated|human }
// `viewerVisibility` is unchanged (C5 compatibility); recipients never see a
// held item at all. getPostPublicationReview distinguishes a machine check that
// has not answered from a person's queue. No database: repository and the two
// pre-filters are mocked.

import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ states: new Map(), ledger: new Map() }));

vi.mock("../shared/db.js", () => ({ supabase: { from: () => { throw new Error("no db in this test"); } } }));
vi.mock("../roraArch/services/contactBoundary.js", () => ({ filterContactContent: async (items) => items }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ filterLifecycleContent: async (items) => items }));
vi.mock("../moderationArch/moderation/repository.js", () => ({
  getSubjectModerationMap: async (_type, ids) => new Map(ids.filter((id) => mocks.states.has(id)).map((id) => [id, mocks.states.get(id)])),
  getMatchingMediaAdmissions: async (_type, states) => new Map([...states].map(([id, r]) => [id, mocks.ledger.get(id) || {
    state: r.visibility_state === "visible" ? "released" : r.visibility_state === "removed" ? "refused" : r.metadata.admission.state,
    admitted_at: r.metadata.admission.heldAt, hold_reason: r.reason_codes?.[0], human_decision: r.actioned_by ? { actor: r.actioned_by } : null,
  }])),
  getUserReportedSubjectIds: async () => new Set(),
  getSubjectState: async (_type, id) => mocks.states.get(String(id)) || null,
  hasUserReported: async () => false,
}));

const readFilter = await import("../moderationArch/moderation/readFilter.js");
const { getPostPublicationReview } = await import("../moderationArch/moderation/publicationReview.js");

const OWNER = 5;
const RECIPIENT = 9;
const held = (admission, extra = {}) => ({
  owner_user_id: OWNER, visibility_state: "soft_hidden", decision_state: "pending_review",
  reason_codes: [], updated_at: "2026-10-06T10:00:01Z",
  metadata: { admission: { admissionId: "a1", revision: "r", heldAt: "2026-10-06T10:00:00Z", ...admission } }, ...extra,
});

beforeEach(() => { mocks.states.clear(); mocks.ledger.clear(); });

describe("CS-6 G2 (PLATFORM-SWEEP 20): a message whose checks could not be completed (admission 'failed')", () => {
  const failed = () => held({ state: "failed" }, { decision_state: "clean", reason_codes: ["screening_unavailable"] });

  test("the sender sees failed + automated, with no reason; the message is never under a reviewer's notice", async () => {
    mocks.states.set("f1", failed());
    for (const subjectType of ["main_dm_message", "verse_dm_message", "verse_chat_message"]) {
      const [item] = await readFilter.filterContentList([{ id: "f1", sender_id: OWNER, content: "hi" }], { subjectType, viewerUserId: OWNER });
      expect(item._moderation.admission).toEqual({ state: "failed", since: "2026-10-06T10:00:00Z" });
      expect(item._moderation.review).toEqual({ stage: "automated" });
      expect(item._moderation.viewerVisibility).toBe("own_content");
      expect(item._moderation.removalReasonCode).toBeNull();
    }
  });

  test("a recipient gets nothing", async () => {
    mocks.states.set("f1", failed());
    expect(await readFilter.filterContentList([{ id: "f1", sender_id: OWNER }], { subjectType: "main_dm_message", viewerUserId: RECIPIENT })).toEqual([]);
  });

  test("a marker that says failed while the ledger row says otherwise announces nothing", async () => {
    mocks.states.set("f2", failed());
    mocks.ledger.set("f2", { state: "checking", admitted_at: "2026-10-06T10:00:00Z" });
    const [item] = await readFilter.filterContentList([{ id: "f2", sender_id: OWNER }], { subjectType: "verse_chat_message", viewerUserId: OWNER });
    expect(item._moderation.admission).toBeUndefined();
  });
});

describe("held Verse DM / chat messages (metadata.admission)", () => {
  test("the owner sees checking + automated; viewerVisibility is unchanged", async () => {
    mocks.states.set("m1", held({ state: "checking" }));
    const [item] = await readFilter.filterContentList([{ id: "m1", sender_id: OWNER, content: "hi" }],
      { subjectType: "verse_dm_message", viewerUserId: OWNER });
    expect(item._moderation.viewerVisibility).toBe("under_review_notice");
    expect(item._moderation.admission).toEqual({ state: "checking", since: "2026-10-06T10:00:00Z" });
    expect(item._moderation.review).toEqual({ stage: "automated" });
  });

  test("a recipient gets nothing at all while it is held", async () => {
    mocks.states.set("m1", held({ state: "checking" }));
    const items = await readFilter.filterContentList([{ id: "m1", sender_id: OWNER, content: "hi" }],
      { subjectType: "verse_dm_message", viewerUserId: RECIPIENT });
    expect(items).toEqual([]);
  });

  test("awaiting a person: human stage with the hold's reason", async () => {
    mocks.states.set("m2", held({ state: "awaiting_review" }, { reason_codes: ["unsupported_media_class"] }));
    const [item] = await readFilter.filterContentList([{ id: "m2", sender_id: OWNER }],
      { subjectType: "verse_chat_message", viewerUserId: OWNER });
    expect(item._moderation.admission).toMatchObject({ state: "awaiting_review", reasonCode: "unsupported_media_class" });
    expect(item._moderation.review).toEqual({ stage: "human" });
  });

  test("quarantined after a check is a person's queue, whatever the marker says", async () => {
    mocks.states.set("m3", held({ state: "checking" }, { visibility_state: "quarantined", reason_codes: ["adult_policy_violation"] }));
    const [item] = await readFilter.filterContentList([{ id: "m3", sender_id: OWNER }],
      { subjectType: "verse_dm_message", viewerUserId: OWNER });
    expect(item._moderation.admission.state).toBe("awaiting_review");
    expect(item._moderation.review.stage).toBe("human");
  });

  test("refused by the automated check: refused + automated; by a person: human", async () => {
    mocks.states.set("m4", held({ state: "refused" }, { visibility_state: "removed", decision_state: "actioned", reason_codes: ["adult_policy_violation"] }));
    let [item] = await readFilter.filterContentList([{ id: "m4", sender_id: OWNER }], { subjectType: "verse_dm_message", viewerUserId: OWNER });
    expect(item._moderation.admission.state).toBe("refused");
    expect(item._moderation.review.stage).toBe("automated");
    mocks.states.set("m4", { ...mocks.states.get("m4"), actioned_by: "mod-1" });
    [item] = await readFilter.filterContentList([{ id: "m4", sender_id: OWNER }], { subjectType: "verse_dm_message", viewerUserId: OWNER });
    expect(item._moderation.review.stage).toBe("human");
  });

  test("released: the owner learns it, a recipient sees an ordinary visible item without admission fields", async () => {
    mocks.states.set("m5", { owner_user_id: OWNER, visibility_state: "visible", decision_state: "clean", reason_codes: [],
      metadata: { admission: { admissionId: "a5", state: "checking", heldAt: "2026-10-06T10:00:00Z" } } });
    const [own] = await readFilter.filterContentList([{ id: "m5", sender_id: OWNER }], { subjectType: "verse_dm_message", viewerUserId: OWNER });
    expect(own._moderation.admission.state).toBe("released");
    expect(own._moderation.viewerVisibility).toBe("full");
    const [other] = await readFilter.filterContentList([{ id: "m5", sender_id: OWNER }], { subjectType: "verse_dm_message", viewerUserId: RECIPIENT });
    expect(other._moderation.viewerVisibility).toBe("full");
    expect(other._moderation.admission).toBeUndefined();
    expect(other._moderation.review).toBeUndefined();
  });

  test("content never admitted under a hold carries no admission fields", async () => {
    const [item] = await readFilter.filterContentList([{ id: "m6", sender_id: OWNER }], { subjectType: "verse_dm_message", viewerUserId: OWNER });
    expect(item._moderation.admission).toBeUndefined();
  });
});

describe("posts held by the publication gate", () => {
  const gated = (gate) => ({ owner_user_id: OWNER, visibility_state: "soft_hidden", decision_state: "pending_review",
    reason_codes: gate.reasonCodes || [], metadata: { publicationGate: { hold: true, heldAt: "2026-10-06T09:00:00Z", ...gate } } });

  test("an automated hold is checking; a text or unsupported-class hold is a person's", async () => {
    expect(readFilter.describeAdmission(gated({ holdReason: "uncertain_result" }))).toMatchObject({
      admission: { state: "checking" }, review: { stage: "automated" } });
    expect(readFilter.describeAdmission(gated({ holdReason: "awaiting_human_review", reasonCodes: ["targeted_harassment"] }))).toMatchObject({
      admission: { state: "awaiting_review", reasonCode: "targeted_harassment" }, review: { stage: "human" } });
    expect(readFilter.describeAdmission(gated({ holdReason: "provider_unavailable", operationalError: "required_capability_unavailable" }))).toMatchObject({
      admission: { state: "awaiting_review" }, review: { stage: "human" } });
  });

  test("getPostPublicationReview keeps status in_review and adds the stage", async () => {
    mocks.states.set("41", gated({ holdReason: "uncertain_result" }));
    expect(await getPostPublicationReview(41)).toMatchObject({ status: "in_review", reason: "uncertain_result", stage: "automated",
      admission: { state: "checking" } });
    mocks.states.set("42", gated({ holdReason: "awaiting_human_review", reasonCodes: ["targeted_harassment"] }));
    expect(await getPostPublicationReview(42)).toMatchObject({ status: "in_review", stage: "human", admission: { state: "awaiting_review" } });
    mocks.states.set("43", { visibility_state: "visible", decision_state: "clean", metadata: {} });
    expect(await getPostPublicationReview(43)).toBeNull();
  });

  test("feed packets: the owner gets the admission fields, viewerVisibility unchanged", async () => {
    mocks.states.set("44", gated({ holdReason: "uncertain_result" }));
    const [packet] = await readFilter.annotateContentPackets([{ content: { contentId: 44 }, meta: { authorUserId: OWNER } }], { viewerUserId: OWNER });
    expect(packet.moderation.viewerVisibility).toBe("under_review_notice");
    expect(packet.moderation.admission.state).toBe("checking");
    const others = await readFilter.annotateContentPackets([{ content: { contentId: 44 }, meta: { authorUserId: OWNER } }], { viewerUserId: RECIPIENT });
    expect(others).toEqual([]);
  });
});
