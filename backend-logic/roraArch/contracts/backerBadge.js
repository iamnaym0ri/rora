import crypto from "crypto";

export const KICKSTARTER_BACKER_BADGE_TIER = "kickstarter_gradient";
export const KICKSTARTER_BACKER_BADGE_SOURCE = "kickstarter_key_v1";

function cleanString(value) {
  return String(value || "").trim();
}

function timingSafeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) return false;
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

export function normalizeBackerBadgeEntitlement(row = {}) {
  return {
    isBacker: row?.is_backer === true || row?.isBacker === true,
    backerBadgeTier: cleanString(row?.backer_badge_tier || row?.backerBadgeTier) || null,
    backerBadgeGrantedAt: cleanString(row?.backer_badge_granted_at || row?.backerBadgeGrantedAt) || null,
    backerBadgeSource: cleanString(row?.backer_badge_source || row?.backerBadgeSource) || null,
  };
}

export function deriveBackerBadgeDisplayState({ entitlement = null, userRow = null, showBackerBadge = true } = {}) {
  const normalized = entitlement || normalizeBackerBadgeEntitlement(userRow || {});
  const visibleOnProfile = showBackerBadge !== false;

  return {
    ...normalized,
    showBackerBadge: visibleOnProfile,
    shouldShowBackerBadge: normalized.isBacker && visibleOnProfile,
  };
}

export function buildKickstarterBackerBadgeGrantValues(grantedAt = new Date()) {
  const grantedAtIso =
    grantedAt instanceof Date
      ? grantedAt.toISOString()
      : cleanString(grantedAt) || new Date().toISOString();

  return {
    is_backer: true,
    backer_badge_tier: KICKSTARTER_BACKER_BADGE_TIER,
    backer_badge_granted_at: grantedAtIso,
    backer_badge_source: KICKSTARTER_BACKER_BADGE_SOURCE,
  };
}

export function validateKickstarterBackerKey(rawBackerKey, configuredBackerKey = process.env.KICKSTARTER_BACKER_KEY) {
  const submittedKey = cleanString(rawBackerKey);
  if (!submittedKey) {
    return {
      ok: true,
      provided: false,
      grantValues: null,
    };
  }

  const expectedKey = cleanString(configuredBackerKey);
  if (!expectedKey) {
    return {
      ok: false,
      code: "backer_key_unavailable",
      message: "Backer badge claims are unavailable right now. Clear the field or try again later.",
    };
  }

  if (!timingSafeEqual(submittedKey, expectedKey)) {
    return {
      ok: false,
      code: "invalid_backer_key",
      message: "That backer key is not valid. Double-check it or leave the field blank to continue without the badge.",
    };
  }

  return {
    ok: true,
    provided: true,
    grantValues: buildKickstarterBackerBadgeGrantValues(),
  };
}
