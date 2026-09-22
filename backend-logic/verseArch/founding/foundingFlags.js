/**
 * Founding marker flags (Track A / A2c, R1).
 *
 * A founding Verse is one of the first communities Rora onboarded. The marker
 * is a DATE ON THE VERSE and nothing else:
 * - it grants no capability, no role, no API access and no entitlement;
 * - it is not part of recipe shape, configuration or role enums;
 * - it is not the user backer badge (`roraArch/contracts/backerBadge.js`),
 *   which is a paid entitlement belonging to a USER. A user backer badge and
 *   a Verse founding marker are different facts and never read each other.
 *
 * Who may set it: the operator, through the SAME server-side allowlist A2a
 * introduced (`RORA_OUTREACH_OPERATOR_USER_IDS`). Reused rather than copied,
 * so there is one list of operator ids in the system, not two.
 */
import { isOutreachOperator } from "../outreach/outreachDraftFlags.js";

export const FOUNDING_FLAG = "RORA_FOUNDING_ENABLED";

/** Safe-off: only an explicit 1/true/on turns it on. */
export function foundingEnabled(env = process.env) {
  const raw = String(env[FOUNDING_FLAG] ?? "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "on";
}

/** The operator gate for setting or clearing the marker. Both gates required. */
export function canManageFounding(userId, env = process.env) {
  return foundingEnabled(env) && isOutreachOperator(userId, env);
}

/**
 * Whether a Verse's founding marker may be SHOWN. With the flag off the
 * marker is invisible everywhere, even if a date is already in the column.
 */
export function foundingVisible(env = process.env) {
  return foundingEnabled(env);
}
