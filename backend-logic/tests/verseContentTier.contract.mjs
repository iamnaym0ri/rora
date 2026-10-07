// The tier contract: the floor is unreachable, and MATURE is inert while the
// switch is off. Both are load-bearing, so both are asserted rather than
// assumed from reading the module.

import assert from "node:assert/strict";
import {
  CONTENT_TIERS, FLOOR_REASON_CODES, applyTier, isFloorViolation,
  matureVersesEnabled, resolveTier,
} from "../moderationArch/moderation/verseContentTier.js";

const checks = [];
const check = (name, fn) => {
  try { fn(); checks.push(true); console.log(`  PASS  ${name}`); }
  catch (error) { checks.push(false); console.log(`  FAIL  ${name}\n        ${error.message}`); }
};

const OFF = {};
const ON = { RORA_MATURE_VERSES_ENABLED: "true" };

// ── the switch ───────────────────────────────────────────────────────────────
check("the switch is off by default", () => {
  assert.equal(matureVersesEnabled(OFF), false);
  assert.equal(matureVersesEnabled({ RORA_MATURE_VERSES_ENABLED: "" }), false);
  assert.equal(matureVersesEnabled({ RORA_MATURE_VERSES_ENABLED: "1" }), false, "only the literal 'true' enables it");
});

check("with the switch off, a Verse that already says mature is still STANDARD", () => {
  assert.equal(resolveTier({ contentTier: "mature" }, OFF), CONTENT_TIERS.STANDARD);
});

check("with the switch on, a mature Verse resolves to MATURE", () => {
  assert.equal(resolveTier({ contentTier: "mature" }, ON), CONTENT_TIERS.MATURE);
});

check("an unset or unknown tier is STANDARD, switch on or off", () => {
  for (const env of [OFF, ON]) {
    assert.equal(resolveTier(null, env), CONTENT_TIERS.STANDARD);
    assert.equal(resolveTier({}, env), CONTENT_TIERS.STANDARD);
    assert.equal(resolveTier({ contentTier: "anything-else" }, env), CONTENT_TIERS.STANDARD);
  }
});

// ── the floor ────────────────────────────────────────────────────────────────
check("every floor code is a floor violation", () => {
  for (const code of FLOOR_REASON_CODES) assert.equal(isFloorViolation([code]), true, code);
});

check("the floor removes in a MATURE Verse, with the switch on", () => {
  for (const code of FLOOR_REASON_CODES) {
    const out = applyTier("review", [code], CONTENT_TIERS.MATURE);
    assert.equal(out.action, "remove", `${code} must remove`);
    assert.equal(out.floor, true);
  }
});

check("a floor code mixed with a relaxable one still removes", () => {
  const out = applyTier("review", ["adult_policy_violation", "csam_suspected_derived"], CONTENT_TIERS.MATURE);
  assert.equal(out.action, "remove");
  assert.equal(out.floor, true);
});

// ── the standard tier, which is every Verse today ────────────────────────────
check("STANDARD does not soften anything", () => {
  assert.equal(applyTier("remove", ["adult_policy_violation"], CONTENT_TIERS.STANDARD).action, "remove");
  assert.equal(applyTier("review", ["adult_policy_violation"], CONTENT_TIERS.STANDARD).action, "review");
});

// ── the mature tier, when it is eventually reachable ─────────────────────────
// Changed deliberately (media-safety M09.3): a relaxation is an UPWARD
// classification, never a pass. `pass` would publish unclassified material.
check("MATURE turns a purely adult-content verdict into classify_mature, never pass", () => {
  const out = applyTier("remove", ["adult_policy_violation"], CONTENT_TIERS.MATURE);
  assert.equal(out.action, "classify_mature");
  assert.notEqual(out.action, "pass");
  assert.equal(out.relaxedBy, CONTENT_TIERS.MATURE);
});

check("MATURE does not permit a verdict resting on anything else", () => {
  assert.equal(applyTier("remove", ["credible_threat"], CONTENT_TIERS.MATURE).action, "remove");
  assert.equal(applyTier("remove", ["adult_policy_violation", "credible_threat"], CONTENT_TIERS.MATURE).action, "remove");
});

check("MATURE never turns unscreened into clean", () => {
  assert.equal(applyTier("manual", [], CONTENT_TIERS.MATURE).action, "manual");
  assert.equal(applyTier("review", ["screening_unavailable"], CONTENT_TIERS.MATURE).action, "review");
});

// ── the whole point: with the switch off, behaviour is uniform ───────────────
check("with the switch off, no Verse can host adult material", () => {
  for (const governance of [null, {}, { contentTier: "mature" }, { contentTier: "standard" }]) {
    const tier = resolveTier(governance, OFF);
    assert.equal(applyTier("remove", ["adult_policy_violation"], tier).action, "remove");
  }
});

console.log(`\n${checks.filter(Boolean).length}/${checks.length} verse content-tier checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
