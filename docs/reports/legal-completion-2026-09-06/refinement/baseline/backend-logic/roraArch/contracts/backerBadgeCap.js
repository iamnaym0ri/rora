import { supabase } from "../../shared/db.js";

export const BACKER_BADGE_HARD_CAP = 1000;
export const BACKER_CODE_CAP_ERROR_CODE = "backer_code_cap_reached";
export const BACKER_BADGE_CAP_ERROR_CODE = "backer_badge_cap_reached";

function toSafeCount(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.floor(num);
}

function matchesCapError(error, code) {
  const haystack = [
    error?.code,
    error?.message,
    error?.details,
    error?.hint,
  ]
    .map((value) => String(value || "").trim().toLowerCase())
    .filter(Boolean)
    .join(" ");

  return haystack.includes(code);
}

export function isBackerCodeCapError(error) {
  return matchesCapError(error, BACKER_CODE_CAP_ERROR_CODE);
}

export function isBackerBadgeCapError(error) {
  return matchesCapError(error, BACKER_BADGE_CAP_ERROR_CODE);
}

export function buildBackerCodeCapError({ requestedCount = 0, remaining = 0 } = {}) {
  const safeRequested = toSafeCount(requestedCount);
  const safeRemaining = toSafeCount(remaining);
  const message = safeRemaining <= 0
    ? `All ${BACKER_BADGE_HARD_CAP} lifetime backer codes have already been issued. New backer code generation is permanently disabled.`
    : safeRequested > safeRemaining
      ? `Only ${safeRemaining} lifetime backer code slot${safeRemaining === 1 ? "" : "s"} remain before Rora reaches its permanent ${BACKER_BADGE_HARD_CAP}-code cap.`
      : `Rora backer codes are permanently capped at ${BACKER_BADGE_HARD_CAP} total lifetime codes.`;

  const err = new Error(message);
  err.status = 409;
  err.code = BACKER_CODE_CAP_ERROR_CODE;
  err.requestedCount = safeRequested;
  err.remaining = safeRemaining;
  return err;
}

export function buildBackerBadgeCapError() {
  const err = new Error(
    `Rora has reached its permanent hard cap of ${BACKER_BADGE_HARD_CAP} backer badge accounts. No additional accounts can receive backer privileges.`,
  );
  err.status = 409;
  err.code = BACKER_BADGE_CAP_ERROR_CODE;
  return err;
}

export function normalizeBackerCodeCapError(error, context = {}) {
  if (!isBackerCodeCapError(error)) return error;
  return buildBackerCodeCapError({
    requestedCount: context.requestedCount,
    remaining: context.remaining,
  });
}

export function normalizeBackerBadgeCapError(error) {
  if (!isBackerBadgeCapError(error)) return error;
  return buildBackerBadgeCapError();
}

export async function getIssuedBackerCodeCount() {
  const { count, error } = await supabase
    .from("backer_claim_codes")
    .select("id", { count: "exact", head: true });

  if (error) throw error;
  return count || 0;
}

export async function getGrantedBackerBadgeCount() {
  const { count, error } = await supabase
    .from("rora")
    .select("id", { count: "exact", head: true })
    .eq("is_backer", true);

  if (error) throw error;
  return count || 0;
}

export async function getBackerCapacitySnapshot() {
  const [issuedTotal, grantedTotal] = await Promise.all([
    getIssuedBackerCodeCount(),
    getGrantedBackerBadgeCount(),
  ]);

  return {
    hardCap: BACKER_BADGE_HARD_CAP,
    issuedTotal,
    codesRemaining: Math.max(0, BACKER_BADGE_HARD_CAP - issuedTotal),
    grantedTotal,
    badgeSlotsRemaining: Math.max(0, BACKER_BADGE_HARD_CAP - grantedTotal),
  };
}

export async function assertBackerCodeGenerationAllowed(requestedCount) {
  const safeRequested = toSafeCount(requestedCount);
  const issuedTotal = await getIssuedBackerCodeCount();
  const remaining = Math.max(0, BACKER_BADGE_HARD_CAP - issuedTotal);

  if (safeRequested > remaining) {
    throw buildBackerCodeCapError({ requestedCount: safeRequested, remaining });
  }

  return {
    hardCap: BACKER_BADGE_HARD_CAP,
    issuedTotal,
    remaining,
  };
}

export async function assertBackerBadgeGrantAllowed({ userId = null } = {}) {
  const parsedUserId = Number.parseInt(userId, 10);

  if (Number.isFinite(parsedUserId) && parsedUserId > 0) {
    const { data, error } = await supabase
      .from("rora")
      .select("is_backer")
      .eq("id", parsedUserId)
      .maybeSingle();

    if (error) throw error;
    if (data?.is_backer === true) {
      return {
        alreadyBacker: true,
        hardCap: BACKER_BADGE_HARD_CAP,
      };
    }
  }

  const grantedTotal = await getGrantedBackerBadgeCount();
  if (grantedTotal >= BACKER_BADGE_HARD_CAP) {
    throw buildBackerBadgeCapError();
  }

  return {
    alreadyBacker: false,
    hardCap: BACKER_BADGE_HARD_CAP,
    grantedTotal,
    remaining: BACKER_BADGE_HARD_CAP - grantedTotal,
  };
}
