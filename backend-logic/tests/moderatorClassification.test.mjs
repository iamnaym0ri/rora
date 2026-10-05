/**
 * Phase 8B follow-up (§5.2) — the enforced-classification writer's service:
 * what it sends the database writer, how the byte fence follows the STORED
 * classification (author warning and moderator value kept apart), and how a
 * refusal or an incomplete fence surfaces. The database half (the writer
 * function, the guard, the audit rows) is proven on the production schema in
 * tests/moderatorReview.pgproof.mjs.
 *
 *   node --experimental-test-module-mocks --test tests/moderatorClassification.test.mjs
 */
import { test, mock } from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_URL ||= "http://classification-tests.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "classification-tests-not-a-real-key";
mock.module("../shared/logger.js", { namedExports: { logger: { info() {}, warn() {}, error() {}, debug() {} } } });

const svc = await import("../moderationArch/privilege/contentClassificationService.js");

const expectedReviewVersion = "a".repeat(64);
const actor = { id: "00000000-0000-4000-8000-0000000000a1", tier: "mod" };
function harness(rpcAnswer, { fence = { ok: true, restricted: 1 } } = {}) {
  const seen = { rpc: [], fence: [], dispatch: 0 };
  const db = { rpc: async (name, args) => { seen.rpc.push({ name, args }); return rpcAnswer; } };
  const deps = {
    db,
    recordRestriction: async (postId, classification, post) => { seen.fence.push({ postId, classification, post }); return fence; },
    dispatch: async () => { seen.dispatch += 1; return { state: "idle" }; },
  };
  return { seen, deps };
}
const stored = (metadata, extra = {}) => ({ data: { changed: true, previous: null, lowered: false, ...extra,
  post: { id: 4242, media: { visualMedia: ["https://storage.invalid/storage/v1/object/public/rora-media/a.png"] }, metadata } }, error: null });

test("the writer gets only what it needs: minimised note, coarsened network, the actor's session", async () => {
  const { seen, deps } = harness(stored({ contentClassification: "mature" }));
  await svc.setPostClassification({ expectedReviewVersion, actor, sessionId: "s-1", ipAddress: "203.0.113.77", postId: 4242, classification: "mature",
    reasonCodes: ["adult_policy_violation"], note: "see https://example.invalid/x" }, deps);
  assert.equal(seen.rpc.length, 1);
  const { name, args } = seen.rpc[0];
  assert.equal(name, "decide_reviewed_post_v1");
  assert.deepEqual({ ...args, p_payload: undefined, p_ip_address: undefined }, {
    p_action: "classify", p_expected_review_version: expectedReviewVersion, p_appeal_id: null,
    p_post_id: 4242, p_classification: "mature", p_actor: actor.id, p_session: "s-1",
    p_reason_codes: ["adult_policy_violation"], p_payload: undefined, p_ip_address: undefined,
  });
  assert.equal(args.p_ip_address, "203.0.113.x", "the stored address is the /24, as every audit row");
  assert.deepEqual(args.p_payload, { reasonCodes: ["adult_policy_violation"], note: "[restricted-reference-required]" });
});

test("the fence follows the STORED classification, and the purge worker is woken", async () => {
  const { seen, deps } = harness(stored({ contentWarning: false, contentClassification: "mature" }));
  const out = await svc.setPostClassification({ expectedReviewVersion, actor, sessionId: "s", postId: 4242, classification: "mature" }, deps);
  assert.equal(seen.fence.length, 1);
  assert.equal(seen.fence[0].postId, 4242);
  assert.equal(seen.fence[0].classification, "mature");
  assert.deepEqual(seen.fence[0].post.media, { visualMedia: ["https://storage.invalid/storage/v1/object/public/rora-media/a.png"] });
  assert.equal(seen.dispatch, 1);
  assert.deepEqual({ changed: out.changed, enforced: out.enforced, authorWarning: out.authorWarning, effective: out.effective, fence: out.fence },
    { changed: true, enforced: "mature", authorWarning: false, effective: "mature", fence: { ok: true, restrictedObjects: 1 } });
});

test("the author's warning stays the author's: a moderator's general cannot unfence a post its author marked", async () => {
  const { seen, deps } = harness(stored({ contentWarning: true, contentClassification: "general" }, { previous: "mature", lowered: true }));
  const out = await svc.setPostClassification({ expectedReviewVersion, actor: { ...actor, tier: "admin" }, sessionId: "s", postId: 4242, classification: "general" }, deps);
  assert.equal(seen.fence[0].classification, "mature", "effective = stronger of the two");
  assert.deepEqual({ enforced: out.enforced, authorWarning: out.authorWarning, effective: out.effective, lowered: out.lowered },
    { enforced: "general", authorWarning: true, effective: "mature", lowered: true });
});

test("a restrictive classification whose fence could not be written answers 503, so the moderator retries", async () => {
  const { deps } = harness(stored({ contentClassification: "prohibited" }), { fence: { ok: false, reason: "write_failed" } });
  await assert.rejects(svc.setPostClassification({ expectedReviewVersion, actor, sessionId: "s", postId: 4242, classification: "prohibited" }, deps),
    (err) => err.status === 503 && err.code === "fence_incomplete");
  // Lowering to general needs no fence row, so a failed (empty) rewrite is not an outage.
  const general = harness(stored({ contentClassification: "general" }), { fence: { ok: false, reason: "write_failed" } });
  const out = await svc.setPostClassification({ expectedReviewVersion, actor: { ...actor, tier: "admin" }, sessionId: "s", postId: 4242, classification: "general" }, general.deps);
  assert.equal(out.effective, "general");
});

test("database refusals keep their meaning; anything else is 503, never success", async () => {
  const cases = [
    ["classification_lowering_requires_admin", 403], ["moderator_session_required", 401], ["moderator_required", 403],
    ["review_conflict", 409], ["review_precondition_required", 428], ["post_not_found", 404], ["account_pending_deletion", 409], ["invalid_classification", 400],
  ];
  for (const [code, status] of cases) {
    const { deps, seen } = harness({ data: null, error: { message: `${code}`, code: "P0001" } });
    await assert.rejects(svc.setPostClassification({ expectedReviewVersion, actor, sessionId: "s", postId: 1, classification: "mature" }, deps),
      (err) => err.status === status && err.code === code, code);
    assert.equal(seen.fence.length, 0, `${code}: nothing fenced after a refusal`);
  }
  const missing = harness({ data: null, error: { message: "Could not find the function", code: "PGRST202" } });
  await assert.rejects(svc.setPostClassification({ expectedReviewVersion, actor, sessionId: "s", postId: 1, classification: "mature" }, missing.deps),
    (err) => err.status === 503 && err.code === "review_unavailable");
  await assert.rejects(svc.setPostClassification({ expectedReviewVersion, actor, sessionId: "s", postId: 1, classification: "adult" }, harness(null).deps),
    (err) => err.status === 400);
});

test("lowering means moving below the stored enforced value, never below the author's mark", () => {
  assert.equal(svc.isLowering("mature", "general"), true);
  assert.equal(svc.isLowering("prohibited", "mature"), true);
  assert.equal(svc.isLowering("mature", "prohibited"), false);
  assert.equal(svc.isLowering(null, "general"), false, "an unassessed post has nothing to lower");
  assert.equal(svc.isLowering("mature", "mature"), false);
  assert.equal(svc.parsePostId("12"), 12);
  for (const bad of ["0", "-1", "1.5", "abc", "", null, "99999999999999999999"]) assert.equal(svc.parsePostId(bad), null, String(bad));
});


test("missing viewed version refuses before any RPC or byte fence", async () => {
  const { deps, seen } = harness(stored({ contentClassification: "mature" }));
  await assert.rejects(svc.setPostClassification({ actor, sessionId: "s", postId: 4242, classification: "mature" }, deps),
    err => err.status === 428 && err.code === "review_precondition_required");
  assert.equal(seen.rpc.length, 0);
  assert.equal(seen.fence.length, 0);
});
