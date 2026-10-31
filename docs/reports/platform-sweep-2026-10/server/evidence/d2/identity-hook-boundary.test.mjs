// PLATFORM-SWEEP iMac cross-check #1134 (PS-SAFE-API-011): the same flagged/visible
// decision is REFUSED by the pre-persistence Verse identity hook and left visible by the
// post-persistence profile hook. Fixture: policyService is the baseline shape; the write-time
// decision is the REAL decisionService.evaluate (imported under a distinct URL so the
// moderateAtWriteTime wrapper can call it); the media queue is a no-op. No database.
//   cd backend-logic && SUPABASE_URL=http://gate-tests.invalid SUPABASE_SERVICE_ROLE_KEY=x \
//     node --experimental-test-module-mocks --test <this file>
import assert from "node:assert/strict";
import { mock, test } from "node:test";
const ROOT = "../../../../../../backend-logic/moderationArch";
const { baselinePolicyConfig } = await import(`${ROOT}/moderation/policyBaseline.js`);
const live = baselinePolicyConfig();
mock.module(`${ROOT}/moderation/policyService.js`, { namedExports: {
  getActivePolicyId: async () => "baseline-shape",
  getAutoRemovePatterns: async () => live.autoRemovePatterns,
  getTextBlocklist: async () => live.textBlocklist,
  isClassifierEnabled: async (name) => name === "textPatternMatching",
  getAutoQuarantineThresholds: async () => live.autoQuarantineThresholds,
  getAutoFlagThresholds: async () => live.autoFlagThresholds,
  getRateLimits: async () => live.rateLimits,
} });
const real = await import(new URL(`${ROOT}/moderation/decisionService.js?real`, import.meta.url).href);
mock.module(`${ROOT}/moderation/decisionService.js`, { namedExports: {
  moderateAtWriteTime: async (subject) => real.evaluate(subject),
} });
mock.module(`${ROOT}/moderation/asyncMediaReview.js`, { namedExports: { queueForMediaReview: async () => {} } });
const hooks = await import(`${ROOT}/moderationHooks.js`);
const TEXT = "[sweep-test] we should dox them tonight";

test("the decision itself is flagged + visible (string entry 0.7 < quarantine 0.9)", async () => {
  const d = await real.evaluate({ subject_type: "verse_profile", subject_id: "x", content_kind: "profile", text_payload: TEXT });
  assert.equal(d.decision, "flagged");
  assert.equal(d.visibility, "visible");
});
test("Verse identity field (pre-persistence): blocked, so the caller refuses before saving", async () => {
  const r = await hooks.moderateVerseIdentityField({ field: "name", value: TEXT, ownerUserId: 1, verseType: "aesthetic", verseId: 7 });
  assert.equal(r.blocked, true);
  assert.equal(r.decision?.decision, "flagged", "blocked by the stricter caller rule, not by a swallowed error");
});
test("Main profile bio hook (called after the save): not blocked, the bio stays visible", async () => {
  const r = await hooks.moderateUserProfile({ userId: 1, textPayload: TEXT, mediaPayload: [], metadataSnapshot: {} });
  assert.equal(r.blocked, false);
  assert.equal(r.decision?.decision, "flagged", "the hook ran (no swallowed error) and the hit is only flagged");
  assert.equal(r.decision?.visibility, "visible");
});
