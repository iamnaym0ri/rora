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
 *   Built, and deliberately unreachable: see the switch below.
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

export const CONTENT_TIERS = Object.freeze({
  STANDARD: "standard",
  MATURE: "mature",
});

/**
 * Reason codes that are the floor. Never tier-dependent.
 *
 * `csam_suspected_derived` is here on purpose. It is a suspicion raised from a
 * general sexual-content classifier rather than a child-abuse determination,
 * and it still belongs on the floor: the action it triggers is removal plus a
 * human case, and that must not become optional because a Verse is MATURE.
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

export function matureVersesEnabled(env = process.env) {
  return String(env.RORA_MATURE_VERSES_ENABLED || "").trim().toLowerCase() === "true";
}

/**
 * The tier actually in force for a Verse.
 *
 * `governance` is the Verse's stored jsonb. A null Verse — Main — is STANDARD:
 * Main is not somebody's room and has no owner to exercise a judgement call.
 */
export function resolveTier(governance, env = process.env) {
  if (!matureVersesEnabled(env)) return CONTENT_TIERS.STANDARD;
  const stored = String(governance?.contentTier || "").trim().toLowerCase();
  return stored === CONTENT_TIERS.MATURE ? CONTENT_TIERS.MATURE : CONTENT_TIERS.STANDARD;
}

export function isFloorViolation(reasonCodes = []) {
  return reasonCodes.some((code) => FLOOR_REASON_CODES.includes(code));
}

/**
 * Given what a scan found and which tier the Verse is on, what should happen.
 *
 * `scanAction` is the screener's verdict — remove / review / manual / pass.
 * The tier can only ever SOFTEN a non-floor verdict, and only in a MATURE
 * Verse. It can never harden the floor away, and it can never turn `manual`
 * into `pass`: unscreened is not clean, whatever tier the Verse is on.
 */
export function applyTier(scanAction, reasonCodes = [], tier = CONTENT_TIERS.STANDARD) {
  if (isFloorViolation(reasonCodes)) return { action: "remove", floor: true, reasonCodes };

  if (tier !== CONTENT_TIERS.MATURE) return { action: scanAction, floor: false, reasonCodes };

  // MATURE: the owner has accepted legal adult material, so a verdict resting
  // ONLY on adult-content codes is theirs to allow. A verdict that also rests
  // on anything else is not.
  const relaxable = reasonCodes.length > 0 && reasonCodes.every((c) => TIER_RELAXABLE.includes(c));
  if ((scanAction === "remove" || scanAction === "review") && relaxable) {
    return { action: "pass", floor: false, reasonCodes, relaxedBy: CONTENT_TIERS.MATURE };
  }
  return { action: scanAction, floor: false, reasonCodes };
}
