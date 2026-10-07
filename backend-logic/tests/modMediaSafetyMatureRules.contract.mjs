// DORMANT MATURE RULES (media-safety M09.3).
//
//   node tests/modMediaSafetyMatureRules.contract.mjs
//
// Mature-space support stays disabled at the SFW-only launch. What is proved:
//   - a MATURE relaxation never returns `pass`; it returns `classify_mature`,
//     which the launch disposition holds;
//   - the tier comes only from the authoritative Verse row named by the
//     content's numeric verse id;
//   - suitability, specialist child safety and audience eligibility are three
//     separate axes, and a restricted child-safety state wins over all others;
//   - mature distribution is off whatever the tier switch says, and no setting
//     can override a restricted hold.
// No database, no network, no .env.

import assert from "node:assert/strict";
import {
  CONTENT_TIERS, TIER_ACTIONS, applyTier, launchDisposition, resolveAuthoritativeTier,
  evaluateMatureEligibility, matureDistributionEnabled, matureVersesEnabled,
  ALWAYS_SFW_SURFACES, MATURE_CAPABLE_SURFACES, isRestrictedChildSafety,
} from "../moderationArch/moderation/verseContentTier.js";
import { CHILD_SAFETY_RESTRICTED_CODES } from "../moderationArch/shared/contracts.js";

const results = [];
const check = (name, fn) => {
  try { fn(); results.push(true); console.log(`  PASS  ${name}`); }
  catch (error) { results.push(false); console.log(`  FAIL  ${name}\n        ${error.message}`); }
};
const OFF = {};
const ON = { RORA_MATURE_VERSES_ENABLED: "true" };
const adult = { verdict: "refuse", reasonCodes: ["adult_policy_violation"] };
const eligibleViewer = { mayViewMature: true };

check("no tier relaxation ever produces pass", () => {
  for (const tier of Object.values(CONTENT_TIERS)) {
    for (const action of ["remove", "review", "manual"]) {
      for (const codes of [[], ["adult_policy_violation"], ["violent_imagery"], ["screening_unavailable"]]) {
        assert.notEqual(applyTier(action, codes, tier).action, TIER_ACTIONS.PASS, `${tier}/${action}/${codes}`);
      }
    }
  }
});

check("the SFW launch holds classify_mature and manual; only a screener pass publishes", () => {
  const relaxed = applyTier("remove", ["adult_policy_violation"], CONTENT_TIERS.MATURE);
  assert.equal(relaxed.action, TIER_ACTIONS.CLASSIFY_MATURE);
  const out = launchDisposition(relaxed);
  assert.equal(out.publish, false);
  assert.equal(out.action, TIER_ACTIONS.REVIEW);
  assert.equal(out.reason, "mature_distribution_disabled");
  assert.equal(launchDisposition({ action: "manual" }).publish, false);
  assert.equal(launchDisposition({ action: "pass" }).publish, true);
  assert.equal(launchDisposition({ action: "anything-unknown" }).publish, false, "an unknown verdict is held");
});

check("mature distribution is disabled even with the tier switch on", () => {
  assert.equal(matureVersesEnabled(ON), true);
  assert.equal(matureDistributionEnabled(ON), false);
  const out = evaluateMatureEligibility({
    suitability: adult, env: ON,
    audience: { surface: "verse_post", tier: CONTENT_TIERS.MATURE, viewerEligibility: eligibleViewer, websiteOptIn: true },
  });
  assert.equal(out.distribute, false);
  assert.equal(out.reason, "mature_distribution_disabled");
});

check("the tier comes only from the authoritative Verse row for the content's numeric verse id", () => {
  const row = { verse_id: 42, status: "active", governance: { contentTier: "mature" } };
  assert.equal(resolveAuthoritativeTier({ contentVerseId: 42, verseRow: row }, ON), CONTENT_TIERS.MATURE);
  assert.equal(resolveAuthoritativeTier({ contentVerseId: 42, verseRow: row }, OFF), CONTENT_TIERS.STANDARD, "switch off");
  assert.equal(resolveAuthoritativeTier({ contentVerseId: 43, verseRow: row }, ON), CONTENT_TIERS.STANDARD, "a different Verse's row");
  assert.equal(resolveAuthoritativeTier({ contentVerseId: "aesthetics", verseRow: row }, ON), CONTENT_TIERS.STANDARD, "a slug is not an id");
  assert.equal(resolveAuthoritativeTier({ contentVerseId: null, verseRow: row }, ON), CONTENT_TIERS.STANDARD, "Main / no Verse");
  assert.equal(resolveAuthoritativeTier({ contentVerseId: 42, verseRow: { ...row, status: "archived" } }, ON), CONTENT_TIERS.STANDARD);
  assert.equal(resolveAuthoritativeTier({ contentVerseId: true, verseRow: { ...row, verse_id: 1 } }, ON), CONTENT_TIERS.STANDARD, "boolean coercion refused");
});

check("every restricted child-safety code is unrelaxable in every tier", () => {
  for (const code of CHILD_SAFETY_RESTRICTED_CODES) {
    for (const tier of Object.values(CONTENT_TIERS)) {
      const out = applyTier("review", ["adult_policy_violation", code], tier);
      assert.ok(["remove", "review"].includes(out.action), `${code} in ${tier} → ${out.action}`);
      assert.notEqual(out.action, TIER_ACTIONS.CLASSIFY_MATURE);
    }
    assert.equal(isRestrictedChildSafety([code]), true);
  }
});

check("a restricted child-safety state wins over every other axis and setting", () => {
  const audience = { surface: "verse_post", tier: CONTENT_TIERS.MATURE, viewerEligibility: eligibleViewer, websiteOptIn: true };
  for (const childSafety of [
    { status: "match" }, { status: "suspicion" }, { status: "unknown", restrictedReview: true },
  ]) {
    const out = evaluateMatureEligibility({
      suitability: { verdict: "pass", reasonCodes: [] }, childSafety, audience, env: ON, distributionEnabled: true,
    });
    assert.equal(out.distribute, false, JSON.stringify(childSafety));
    assert.equal(out.reason, "child_safety_restricted");
  }
  const priority = evaluateMatureEligibility({
    suitability: { verdict: "review", reasonCodes: ["child_safety_review_priority"] }, audience, env: ON, distributionEnabled: true,
  });
  assert.equal(priority.reason, "child_safety_restricted");
});

check("suitability, child safety and audience are reported as separate axes", () => {
  const out = evaluateMatureEligibility({
    suitability: adult, childSafety: { status: "not_screened" },
    audience: { surface: "verse_dm", tier: CONTENT_TIERS.MATURE }, env: ON,
  });
  assert.deepEqual(Object.keys(out.axes).sort(), ["audience", "childSafety", "suitability"]);
  assert.equal(out.axes.childSafety.restricted, false);
  assert.equal(out.axes.suitability.verdict, "refuse");
  assert.equal(out.axes.audience.matureCapableSurface, false);
});

check("SFW surfaces never carry mature material, even with distribution forced on", () => {
  for (const surface of ALWAYS_SFW_SURFACES) {
    assert.equal(MATURE_CAPABLE_SURFACES.includes(surface), false, surface);
    const out = evaluateMatureEligibility({
      suitability: adult, env: ON, distributionEnabled: true,
      audience: { surface, tier: CONTENT_TIERS.MATURE, viewerEligibility: eligibleViewer, websiteOptIn: true },
    });
    assert.equal(out.distribute, false, surface);
    assert.equal(out.reason, "sfw_surface", surface);
  }
});

check("a minor or a viewer without the website opt-in never receives mature material", () => {
  for (const audienceExtra of [
    { viewerEligibility: { mayViewMature: false }, websiteOptIn: true },
    { viewerEligibility: eligibleViewer, websiteOptIn: false },
    {},
  ]) {
    const out = evaluateMatureEligibility({
      suitability: adult, env: ON, distributionEnabled: true,
      audience: { surface: "verse_post", tier: CONTENT_TIERS.MATURE, ...audienceExtra },
    });
    assert.equal(out.distribute, false);
    assert.equal(out.reason, "audience_ineligible");
  }
});

check("a client-asserted mature tier is STANDARD while the switch is off", () => {
  const out = evaluateMatureEligibility({
    suitability: adult, env: OFF, distributionEnabled: true,
    audience: { surface: "verse_post", tier: CONTENT_TIERS.MATURE, viewerEligibility: eligibleViewer, websiteOptIn: true },
  });
  assert.equal(out.axes.audience.tier, CONTENT_TIERS.STANDARD);
  assert.equal(out.distribute, false);
  assert.equal(out.reason, "standard_tier");
});

check("refusals that are not purely adult stay refused; an unscreened item is never general", () => {
  const out = evaluateMatureEligibility({ suitability: { verdict: "refuse", reasonCodes: [] }, env: ON });
  assert.equal(out.reason, "suitability_refused");
  const floor = evaluateMatureEligibility({ suitability: { verdict: "review", reasonCodes: ["extreme_gore"] }, env: ON });
  assert.equal(floor.reason, "suitability_refused");
  const unscreened = evaluateMatureEligibility({});
  assert.equal(unscreened.distribute, false, "the default suitability is review, not pass");
});

console.log(`\n${results.filter(Boolean).length}/${results.length} mature-rule checks passed`);
process.exit(results.every(Boolean) ? 0 : 1);
