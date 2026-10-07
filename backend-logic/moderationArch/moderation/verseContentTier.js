/**
 * WHAT A GIVEN VERSE IS ALLOWED TO HOST.
 *
 * Two tiers, one floor.
 *
 *   FLOOR — illegal material. Child sexual abuse material, non-consensual
 *   sexual content, extreme gore. Removed in every Verse, always. No owner
 *   setting reaches it, no tier relaxes it, and `matureVersesEnabled` does not
 *   touch it. It is the floor precisely because it is not configurable.
 *
 *   STANDARD — the MVP tier, and the tier every Verse is on today. Sexual,
 *   explicit and gory material is moderated by default on top of the floor.
 *
 *   MATURE — legal adult material is the owner's call; the floor still applies.
 *   Built, and deliberately unreachable: see the switch below. Even when
 *   reachable, a MATURE relaxation yields `classify_mature` (an upward
 *   classification gated by audience), never `pass`, and the SFW-only launch
 *   holds it (`launchDisposition`). Mature DISTRIBUTION is a separate switch
 *   that is hard-wired off (`matureDistributionEnabled`).
 *
 * ─── WHY MATURE EXISTS BUT IS OFF ──────────────────────────────────────────
 *
 * The owner's direction for the MVP is that sexual content stays off and every
 * Verse is STANDARD, but that Rora is heading toward adult Verses and the tier
 * machinery should exist now rather than be retrofitted later. So this is the
 * same shape as the CSAM provider switch: the permissive path is written,
 * tested and inert, and enabling it is a configuration change rather than a
 * rewrite.
 *
 * `RORA_MATURE_VERSES_ENABLED` is the single switch. While it is off — its
 * default — `resolveTier` returns STANDARD for every Verse no matter what is
 * stored on the Verse itself. A Verse whose governance already says `mature`
 * is still treated as STANDARD, so setting the field early cannot quietly
 * loosen moderation before the platform is ready for it.
 *
 * ─── WHAT MUST BE TRUE BEFORE THE SWITCH IS FLIPPED ────────────────────────
 *
 * Recorded here because the switch is the moment these stop being theoretical,
 * and whoever flips it should not have to reconstruct the list:
 *
 *   1. The served Terms must permit it. `terms:2026-03-12` prohibits only
 *      "Illegal content, sexual content involving minors, or non-consensual
 *      sexual content", so it does allow adult material — but the queued draft
 *      `terms:2026-09-08.r5` says explicit material is outside the MVP's scope
 *      and that an NSFW label does not make it permitted. Activating r5 as
 *      written would forbid MATURE. The two have to agree first.
 *   2. Age assurance. Rora admits 16- and 17-year-olds, and the age gate today
 *      enforces a RECORDED birthday — a false one is not detected. An adult
 *      tier reachable by a minor who mistyped a year is not an adult tier.
 *   3. Store ratings. Both stores treat hosted adult content as a rating and
 *      review question, not a setting.
 */

import { CHILD_SAFETY_RESTRICTED_CODES, reasonCodeList } from "../shared/contracts.js";

export const CONTENT_TIERS = Object.freeze({
  STANDARD: "standard",
  MATURE: "mature",
});

/**
 * Tier verdicts. `classify_mature` is the ONLY thing a MATURE relaxation may
 * produce. It is never `pass`: a relaxed adult verdict means "this is adult
 * material, classify it upward and gate the audience", not "this is clean". At
 * the SFW-only launch `launchDisposition` turns it into a hold, so even a
 * misconfigured switch cannot publish it.
 */
export const TIER_ACTIONS = Object.freeze({
  PASS: "pass",
  REVIEW: "review",
  REMOVE: "remove",
  MANUAL: "manual",
  CLASSIFY_MATURE: "classify_mature",
});

/**
 * Reason codes that are the floor. Never tier-dependent.
 *
 * `csam_suspected_derived` is here on purpose, as a LEGACY code: it was raised
 * from a general sexual-content classifier, which is not a child-abuse
 * determination and is never emitted again (contract §2). Historic subjects
 * keep it, and they stay removed and withheld, so it stays on the floor. No
 * historical row is relabelled.
 */
export const FLOOR_REASON_CODES = Object.freeze([
  "csam_match",
  "csam_suspected_derived",
  "csam_uncertain",
  "non_consensual_sexual_content",
  "extreme_gore",
  "illegal_content",
]);

/** Reason codes a MATURE Verse's owner may permit. Everything else is not theirs to permit. */
const TIER_RELAXABLE = Object.freeze(["adult_policy_violation"]);

/**
 * Surfaces that stay SFW in every tier, including a future mature phase
 * (investigation §5.7): DMs keep sexual media refused until per-recipient age,
 * opt-in and a byte fence exist; profiles are always general; Verse chat stays
 * SFW in the first mature phase; discovery and search exclude mature Verses;
 * Main is nobody's room. Only a post whose authoritative context is a MATURE
 * Verse may ever carry a mature classification.
 */
export const MATURE_CAPABLE_SURFACES = Object.freeze(["verse_post"]);
export const ALWAYS_SFW_SURFACES = Object.freeze([
  "main_post", "main_dm", "look_into_dm", "verse_dm", "verse_chat", "channel_hub",
  "user_profile", "verse_profile", "board_cover", "verse_visual", "verse_resource",
  "discovery", "search", "comment",
]);

export function matureVersesEnabled(env = process.env) {
  return String(env.RORA_MATURE_VERSES_ENABLED || "").trim().toLowerCase() === "true";
}

/**
 * Whether mature DISTRIBUTION is possible at all. Disabled everywhere at launch.
 *
 * Distribution needs more than the tier switch: an authoritative MATURE Verse,
 * an adult viewer who opted in on the website, and a byte fence for the
 * surface. None of those is wired, so this answers false regardless of the
 * switch. It is a separate function so the day it changes is one reviewed edit
 * with its own test, not a side effect of flipping the tier switch.
 */
export function matureDistributionEnabled(/* env = process.env */) {
  return false;
}

/**
 * The tier actually in force for a Verse.
 *
 * `governance` is the Verse's stored jsonb. A null Verse — Main — is STANDARD:
 * Main is not somebody's room and has no owner to exercise a judgement call.
 *
 * Callers that have a ROW should use `resolveAuthoritativeTier`, which also
 * proves the row is the Verse the content belongs to.
 */
export function resolveTier(governance, env = process.env) {
  if (!matureVersesEnabled(env)) return CONTENT_TIERS.STANDARD;
  const stored = String(governance?.contentTier || "").trim().toLowerCase();
  return stored === CONTENT_TIERS.MATURE ? CONTENT_TIERS.MATURE : CONTENT_TIERS.STANDARD;
}

function positiveVerseId(value) {
  if (value === null || value === undefined || value === "" || typeof value === "boolean") return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/**
 * The tier from the AUTHORITATIVE Verse only.
 *
 * The content's own `verse_id` (a numeric id, never a slug or a `verse_type`:
 * the Mode-1 ambiguity means two Verses can share a template key) must name the
 * row whose governance is read. Anything else — a missing id, a slug, a row for
 * a different Verse, a governance blob supplied by the client — is STANDARD.
 * Joining a mature Verse never relaxes anything outside it.
 */
export function resolveAuthoritativeTier({ contentVerseId = null, verseRow = null } = {}, env = process.env) {
  const id = positiveVerseId(contentVerseId);
  if (id === null || !verseRow || typeof verseRow !== "object") return CONTENT_TIERS.STANDARD;
  if (positiveVerseId(verseRow.verse_id) !== id) return CONTENT_TIERS.STANDARD;
  if (String(verseRow.status || "active").toLowerCase() !== "active") return CONTENT_TIERS.STANDARD;
  return resolveTier(verseRow.governance, env);
}

export function isFloorViolation(reasonCodes = []) {
  return reasonCodeList(reasonCodes).some((code) => FLOOR_REASON_CODES.includes(code));
}

/** Any code in the shared restricted child-safety set. Never relaxable, never cleared by a tier. */
export function isRestrictedChildSafety(reasonCodes = []) {
  return reasonCodeList(reasonCodes).some((code) => CHILD_SAFETY_RESTRICTED_CODES.has(code));
}

/**
 * Given what a scan found and which tier the Verse is on, what should happen.
 *
 * `scanAction` is the screener's verdict — remove / review / manual / pass.
 * The tier can only ever SOFTEN a non-floor verdict, only in a MATURE Verse,
 * and only to `classify_mature` — never to `pass`. It can never soften the
 * floor or a restricted child-safety code, and it can never turn `manual` into
 * anything but `manual`: unscreened is not clean, whatever tier the Verse is on.
 */
export function applyTier(scanAction, reasonCodes = [], tier = CONTENT_TIERS.STANDARD) {
  const codes = reasonCodeList(reasonCodes);
  if (isFloorViolation(codes)) return { action: TIER_ACTIONS.REMOVE, floor: true, reasonCodes: codes };
  // A restricted child-safety code that is not itself a floor removal (a
  // priority band, a member's `csam` report) goes to restricted review. No tier
  // and no setting may lower it.
  if (isRestrictedChildSafety(codes)) {
    const action = scanAction === TIER_ACTIONS.REMOVE ? TIER_ACTIONS.REMOVE : TIER_ACTIONS.REVIEW;
    return { action, floor: false, restricted: true, reasonCodes: codes };
  }

  if (tier !== CONTENT_TIERS.MATURE) return { action: scanAction, floor: false, reasonCodes: codes };

  // MATURE: the owner has accepted legal adult material, so a verdict resting
  // ONLY on adult-content codes becomes an upward classification. A verdict that
  // also rests on anything else is not theirs to change.
  const relaxable = codes.length > 0 && codes.every((c) => TIER_RELAXABLE.includes(c));
  if ((scanAction === TIER_ACTIONS.REMOVE || scanAction === TIER_ACTIONS.REVIEW) && relaxable) {
    return { action: TIER_ACTIONS.CLASSIFY_MATURE, floor: false, reasonCodes: codes, relaxedBy: CONTENT_TIERS.MATURE };
  }
  return { action: scanAction, floor: false, reasonCodes: codes };
}

/**
 * What the SFW-only launch does with a tier verdict.
 *
 * `classify_mature` is held for review (never published) while mature
 * distribution is disabled, which is everywhere today. `manual` stays held.
 * Only `pass` publishes, and `pass` is only ever the screener's own verdict.
 */
export function launchDisposition(tierResult, { distributionEnabled = matureDistributionEnabled() } = {}) {
  const action = tierResult?.action;
  if (action === TIER_ACTIONS.PASS) return { action: TIER_ACTIONS.PASS, publish: true };
  if (action === TIER_ACTIONS.REMOVE) return { action: TIER_ACTIONS.REMOVE, publish: false };
  if (action === TIER_ACTIONS.CLASSIFY_MATURE) {
    return distributionEnabled
      ? { action: TIER_ACTIONS.CLASSIFY_MATURE, publish: false, classification: "mature", audienceGate: true }
      : { action: TIER_ACTIONS.REVIEW, publish: false, reason: "mature_distribution_disabled" };
  }
  return { action: action === TIER_ACTIONS.MANUAL ? TIER_ACTIONS.MANUAL : TIER_ACTIONS.REVIEW, publish: false };
}

/**
 * THREE AXES, KEPT APART (handoff §7, investigation §5.7).
 *
 *   suitability    — what the general classifier said (pass / review / refuse
 *                    and its reason codes). Adult material is a suitability
 *                    question.
 *   childSafety    — what a SPECIALIST capability or a person said (match /
 *                    suspicion / no_match / unknown / not_screened, and whether
 *                    restricted review is required). A general classifier never
 *                    writes this axis.
 *   audience       — who may receive the item: the surface, the authoritative
 *                    Verse tier, and the viewer's recorded age and website
 *                    opt-in.
 *
 * The result answers each axis separately and then the one question that
 * matters at launch: may this be distributed, and as what. A restricted
 * child-safety state wins over every other input; no tier, setting, opt-in or
 * suitability pass reaches past it. Mature distribution is disabled.
 */
export function evaluateMatureEligibility({
  suitability = { verdict: "review", reasonCodes: [] },
  childSafety = { status: "not_screened", restrictedReview: false },
  audience = {},
  env = process.env,
  distributionEnabled = matureDistributionEnabled(env),
} = {}) {
  const surface = String(audience.surface || "");
  const tier = audience.tier === CONTENT_TIERS.MATURE && matureVersesEnabled(env)
    ? CONTENT_TIERS.MATURE : CONTENT_TIERS.STANDARD;
  const suitabilityCodes = reasonCodeList(suitability.reasonCodes);

  const childSafetyRestricted = childSafety.restrictedReview === true
    || ["match", "suspicion"].includes(String(childSafety.status || ""))
    || isRestrictedChildSafety(suitabilityCodes);
  const axes = {
    suitability: { verdict: suitability.verdict || "review", reasonCodes: suitabilityCodes },
    childSafety: {
      status: childSafety.status || "not_screened",
      restricted: childSafetyRestricted,
    },
    audience: {
      surface,
      tier,
      matureCapableSurface: MATURE_CAPABLE_SURFACES.includes(surface),
      viewerMayViewMature: audience.viewerEligibility?.mayViewMature === true,
      viewerOptedIn: audience.websiteOptIn === true,
    },
  };

  if (childSafetyRestricted) {
    return { axes, distribute: false, as: null, reason: "child_safety_restricted" };
  }
  const adultOnly = suitabilityCodes.length > 0 && suitabilityCodes.every((c) => TIER_RELAXABLE.includes(c));
  if (isFloorViolation(suitabilityCodes) || (suitability.verdict === "refuse" && !adultOnly)) {
    return { axes, distribute: false, as: null, reason: "suitability_refused" };
  }
  if (suitability.verdict === "pass" && suitabilityCodes.length === 0) {
    return { axes, distribute: true, as: "general", reason: null };
  }
  if (!adultOnly) return { axes, distribute: false, as: null, reason: "suitability_review" };
  if (!axes.audience.matureCapableSurface) return { axes, distribute: false, as: null, reason: "sfw_surface" };
  if (tier !== CONTENT_TIERS.MATURE) return { axes, distribute: false, as: null, reason: "standard_tier" };
  if (!distributionEnabled) return { axes, distribute: false, as: null, reason: "mature_distribution_disabled" };
  if (!axes.audience.viewerMayViewMature || !axes.audience.viewerOptedIn) {
    return { axes, distribute: false, as: "mature", reason: "audience_ineligible" };
  }
  return { axes, distribute: true, as: "mature", reason: null };
}
