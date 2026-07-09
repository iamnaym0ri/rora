// Discovery Loop — Phase 5 moderation cleanup contract.
// ----------------------------------------------------------------------------
// Proves the write-time adaptive-footprint cleanup on post moderation:
//   * remove/quarantine/soft_hide → feature rows skipped, jobs skipped,
//     aggregate safety_state flipped (best effort);
//   * clear/restore → feature rows staled (re-embed on next update), safety
//     cleared;
//   * NON-BLOCKING + FAIL-SAFE — non-post / non-numeric / no-verse / missing
//     store / throwing lookups never throw and never falsely claim handled;
//   * scope-correct — feature/job writes are keyed by verse_id + post id.

import assert from "node:assert/strict";
import { cleanupSelfVerseTargetOnModeration } from "../verseArch/discoveryLoop/discoveryLoopModerationCleanup.js";
import { FEATURE_STORE_ABSENT } from "../verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureService.js";

let passed = 0;
const run = (label, fn) =>
  Promise.resolve()
    .then(fn)
    .then(() => { passed += 1; console.log(`✓ ${label}`); })
    .catch((err) => { console.error(`✗ ${label}\n  ${err.message}`); process.exitCode = 1; });

function makeModels({ verseId = 900, absent = false, throwFetch = false } = {}) {
  const calls = { skipFeatures: [], skipJobs: [], stale: [], safety: [] };
  const featureModel = {
    async fetchFeatureTargetPost(postId) {
      if (throwFetch) throw new Error("boom");
      return { ok: true, post: String(postId) === "999" ? { verse_id: null } : { verse_id: verseId } };
    },
    async skipTargetFeaturesForPost(args) { calls.skipFeatures.push(args); return absent ? { ok: false, code: FEATURE_STORE_ABSENT } : { ok: true, skipped: 2 }; },
    async skipFeatureJobsForPost(args) { calls.skipJobs.push(args); return absent ? { ok: false, code: FEATURE_STORE_ABSENT } : { ok: true, skipped: 1 }; },
    async markTargetFeaturesStaleForPost(args) { calls.stale.push(args); return absent ? { ok: false, code: FEATURE_STORE_ABSENT } : { ok: true, staled: 2 }; },
  };
  const signalModel = {
    async setTargetSignalStatsSafetyState(args) { calls.safety.push(args); return { ok: true, updated: 1 }; },
  };
  return { featureModel, signalModel, calls, resolveRecipeKey: async () => "discovery_loop" };
}

run("remove skips features + jobs, flips safety_state to removed", async () => {
  const { featureModel, signalModel, calls, resolveRecipeKey } = makeModels();
  const out = await cleanupSelfVerseTargetOnModeration(
    { subjectType: "post", subjectId: "123", action: "remove" },
    { featureModel, signalModel, resolveRecipeKey }
  );
  assert.equal(out.ok, true);
  assert.equal(out.handled, true);
  assert.equal(out.skippedFeatures, 2);
  assert.equal(out.skippedJobs, 1);
  assert.equal(calls.skipFeatures[0].verseId, 900);
  assert.equal(calls.skipFeatures[0].postId, "123");
  assert.equal(calls.safety[0].safetyState, "removed");
  assert.equal(calls.safety[0].targetId, "123");
  assert.equal(calls.stale.length, 0);
});

run("quarantine + soft_hide are treated as removals", async () => {
  for (const action of ["quarantine", "soft_hide"]) {
    const { featureModel, signalModel, calls, resolveRecipeKey } = makeModels();
    const out = await cleanupSelfVerseTargetOnModeration({ subjectType: "post", subjectId: "5", action }, { featureModel, signalModel, resolveRecipeKey });
    assert.equal(out.handled, true, action);
    assert.equal(calls.skipFeatures.length, 1, action);
    assert.equal(calls.safety[0].safetyState, "removed", action);
  }
});

run("clear/restore stales features and clears safety_state", async () => {
  const { featureModel, signalModel, calls, resolveRecipeKey } = makeModels();
  const out = await cleanupSelfVerseTargetOnModeration({ subjectType: "post", subjectId: "77", action: "clear" }, { featureModel, signalModel, resolveRecipeKey });
  assert.equal(out.handled, true);
  assert.equal(out.staledFeatures, 2);
  assert.equal(calls.skipFeatures.length, 0);
  assert.equal(calls.stale[0].postId, "77");
  assert.equal(calls.safety[0].safetyState, null);
});

run("non-post subject is a no-op", async () => {
  const { featureModel, signalModel, calls } = makeModels();
  const out = await cleanupSelfVerseTargetOnModeration({ subjectType: "comment", subjectId: "1", action: "remove" }, { featureModel, signalModel });
  assert.equal(out.handled, false);
  assert.equal(out.reason, "not_a_post");
  assert.equal(calls.skipFeatures.length, 0);
});

run("non-numeric post id is a no-op", async () => {
  const { featureModel, signalModel } = makeModels();
  const out = await cleanupSelfVerseTargetOnModeration({ subjectType: "post", subjectId: "abc", action: "remove" }, { featureModel, signalModel });
  assert.equal(out.handled, false);
  assert.equal(out.reason, "non_numeric_post");
});

run("numeric post whose lookup has no verse (main post) is a no-op", async () => {
  const { featureModel, signalModel } = makeModels();
  const out = await cleanupSelfVerseTargetOnModeration({ subjectType: "post", subjectId: "999", action: "remove" }, { featureModel, signalModel });
  assert.equal(out.handled, false);
  assert.equal(out.reason, "no_verse");
});

run("unknown action (e.g. escalate) is ignored", async () => {
  const { featureModel, signalModel } = makeModels();
  const out = await cleanupSelfVerseTargetOnModeration({ subjectType: "post", subjectId: "9", action: "escalate" }, { featureModel, signalModel, resolveRecipeKey: async () => "discovery_loop" });
  assert.equal(out.handled, false);
  assert.equal(out.reason, "action_ignored");
});

run("feature store absent → no throw, still handled with zero counts", async () => {
  const { featureModel, signalModel, resolveRecipeKey } = makeModels({ absent: true });
  const out = await cleanupSelfVerseTargetOnModeration({ subjectType: "post", subjectId: "1", action: "remove" }, { featureModel, signalModel, resolveRecipeKey });
  assert.equal(out.handled, true);
  assert.equal(out.skippedFeatures, 0);
});

run("throwing post lookup fails safe (no throw, not handled)", async () => {
  const { featureModel, signalModel } = makeModels({ throwFetch: true });
  const out = await cleanupSelfVerseTargetOnModeration({ subjectType: "post", subjectId: "1", action: "remove" }, { featureModel, signalModel });
  assert.equal(out.handled, false);
  assert.equal(out.reason, "no_verse");
});

run("no recipe resolver → features/jobs still skipped, safety skipped honestly", async () => {
  const { featureModel, signalModel, calls } = makeModels();
  const out = await cleanupSelfVerseTargetOnModeration({ subjectType: "post", subjectId: "1", action: "remove" }, { featureModel, signalModel });
  assert.equal(out.handled, true);
  assert.equal(out.skippedFeatures, 2);
  assert.equal(out.safetyUpdated, 0);
  assert.equal(out.safetyReason, "recipe_unresolved");
  assert.equal(calls.safety.length, 0);
});

process.on("exit", () => {
  if (process.exitCode) console.error(`\nDiscovery Loop moderation cleanup contract: FAILED`);
  else console.log(`\nDiscovery Loop moderation cleanup contract: ${passed} checks passed`);
});
