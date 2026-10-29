// PLATFORM-SWEEP iMac cross-check §3.2 (PS-SAFE-API-011): one isolated boundary proof.
// The SAME baseline phrase ("dox them", a doxxing rule, chosen because it is benign) is
// run through (a) the publication gate used by posts and Showcase works and (b) the
// write-time decision used by DMs, comments, bios and Verse chat, under the LIVE policy
// shape: baselinePolicyConfig() (textBlocklist = plain strings, quarantine 0.9, flag 0.6).
// No database, no network: policyService is replaced through node's module mocks.
//   cd backend-logic && node --experimental-test-module-mocks --test <this file>
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { baselinePolicyConfig } from "../../../../../../backend-logic/moderationArch/moderation/policyBaseline.js";

const live = baselinePolicyConfig();
const policy = {
  getActivePolicyId: async () => "baseline-shape",
  getAutoRemovePatterns: async () => live.autoRemovePatterns,
  getTextBlocklist: async () => live.textBlocklist,
  isClassifierEnabled: async (name) => name === "textPatternMatching",
  getAutoQuarantineThresholds: async () => live.autoQuarantineThresholds,
  getAutoFlagThresholds: async () => live.autoFlagThresholds,
  getRateLimits: async () => live.rateLimits,
};
mock.module("../../../../../../backend-logic/moderationArch/moderation/policyService.js", { namedExports: policy });

const gate = await import("../../../../../../backend-logic/moderationArch/moderation/publicationGate.js");
const decision = await import("../../../../../../backend-logic/moderationArch/moderation/decisionService.js");
const TEXT = "[sweep-test] we should dox them tonight";

test("live blocklist entries are plain strings", () => {
  assert.ok(live.textBlocklist.includes("dox them"));
  assert.ok(live.textBlocklist.every((t) => typeof t === "string"));
});

test("posts and Showcase works: the publication gate HOLDS a baseline hit before publication", async () => {
  const r = await gate.screenForPublication({ text: TEXT, surface: "main_post", policy });
  assert.equal(r.outcome, gate.GATE_OUTCOMES.HELD);
  assert.equal(r.holdReason, gate.HOLD_REASONS.AWAITING_HUMAN_REVIEW);
});

test("DMs, comments, bios, Verse chat: the write-time decision leaves the same hit VISIBLE (flagged only)", async () => {
  const r = await decision.evaluate({ subject_type: "main_dm_message", subject_id: "1", content_kind: "dm",
    text_payload: TEXT, user_id: 1 }, { platformFloorOnly: false });
  assert.equal(r.decision, "flagged");
  assert.equal(r.visibility, "visible");
  assert.equal(Object.values(r.confidenceScores)[0], 0.7, "string entries get the 0.7 default, below quarantine 0.9");
});
