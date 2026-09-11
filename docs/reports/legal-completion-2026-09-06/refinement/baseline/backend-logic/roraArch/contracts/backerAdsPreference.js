/**
 * Backer Ads Preference Contract
 *
 * Permanent ad-toggle privilege for verified Kickstarter backers.
 * Pairs with the `rora.backer_ads_disabled` column from migration 052.
 *
 * The privilege is gated on the CANONICAL backer entitlement (`is_backer`),
 * not on any badge visibility/display flag, so a user hiding their badge
 * still keeps the preference they set.
 */
import { normalizeBackerBadgeEntitlement } from "./backerBadge.js";

/**
 * Is this row entitled to toggle ads? Accepts a raw user row or a session
 * user object — both shapes are normalized the same way.
 */
export function canToggleBackerAds(row = {}) {
  const entitlement = normalizeBackerBadgeEntitlement(row || {});
  return entitlement.isBacker === true;
}

/**
 * Pull the persisted preference off a row (DB or session shape). Non-backers
 * always read `false` regardless of what the column stores, so a revoked
 * backer automatically re-sees ads without any migration.
 */
export function readBackerAdsDisabled(row = {}) {
  if (!canToggleBackerAds(row)) return false;
  if (row?.backerAdsDisabled === true) return true;
  if (row?.backer_ads_disabled === true) return true;
  return false;
}

/**
 * Decide whether ad surfaces should render for this session user.
 * Other suppression rules (consent, feature flags, etc.) can layer on top of
 * this; treat this as the backer-privilege-only gate.
 */
export function shouldRenderAdsForSessionUser(sessionUser = {}) {
  if (readBackerAdsDisabled(sessionUser)) return false;
  return true;
}
