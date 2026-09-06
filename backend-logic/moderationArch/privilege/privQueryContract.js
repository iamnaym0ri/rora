// PRIVILEGED QUERY CONTRACT — what a list endpoint will accept, and what it
// promises about the answer.
//
// R3. The portal's filters were half server-side and half not, and nothing on
// screen said which. Selecting "Origin: Verse" filtered the fifty rows already
// loaded and then reported "3 items loaded"; the Audit log's dropdowns were
// built from `new Set(events.map(...))` over the current page, so an action
// that happened yesterday was not merely unfound — it was not offered.
//
// Making those predicates real means accepting parameters from a browser, so
// this module is where every one of them is validated: allowed fields only,
// enums checked against a closed list, ranges clamped, and nothing
// interpolated. The Supabase client parameterises values; what it cannot do is
// stop a caller naming a column, so the caller never names one — it names a
// SORT KEY from a fixed table and this module maps it.
//
// It also fixes the vocabulary problem at the source: a facet list comes from
// the declared vocabulary (`PRIV_AUDIT_ACTIONS`, `PRIV_AUDIT_TARGETS`,
// `REASON_CODES`), which is every value the system can emit, rather than from
// whatever happens to be on the page in front of you.

import { PRIV_AUDIT_ACTIONS, PRIV_AUDIT_TARGETS } from "../shared/contracts.js";

export const MAX_PAGE_SIZE = 200;
export const DEFAULT_PAGE_SIZE = 50;

/** A bounded, integral page window. Never trusts the caller's arithmetic. */
export function parsePage(query = {}, { defaultLimit = DEFAULT_PAGE_SIZE, maxLimit = MAX_PAGE_SIZE } = {}) {
  const rawLimit = Number.parseInt(query.limit, 10);
  const rawOffset = Number.parseInt(query.offset, 10);
  return {
    limit: Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, maxLimit) : defaultLimit,
    offset: Number.isInteger(rawOffset) && rawOffset > 0 ? rawOffset : 0,
  };
}

/** A value from a closed set, or null. Never the caller's string verbatim. */
export function parseEnum(value, allowed, fallback = null) {
  const candidate = String(value ?? "").trim();
  if (!candidate) return fallback;
  return allowed.includes(candidate) ? candidate : fallback;
}

/** An ISO instant, or null. Rejects anything Date cannot read. */
export function parseInstant(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * An opaque identifier used as an equality predicate.
 *
 * Bounded and character-restricted because it reaches a query filter. Anything
 * outside the set is refused rather than sanitised: a target id with a comma or
 * a parenthesis in it is not a target id this system ever issued, and quietly
 * stripping characters would turn a malformed lookup into a WRONG one.
 */
export function parseIdentifier(value, { maxLength = 128 } = {}) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (raw.length > maxLength) return null;
  return /^[A-Za-z0-9._:@+-]+$/.test(raw) ? raw : null;
}

export const AUDIT_ACTION_VOCABULARY = Object.freeze([...new Set(Object.values(PRIV_AUDIT_ACTIONS))].sort());
export const AUDIT_TARGET_VOCABULARY = Object.freeze([...new Set(Object.values(PRIV_AUDIT_TARGETS))].sort());
export const ACTOR_TIER_VOCABULARY = Object.freeze(["mod", "admin", "root"]);
export const QUEUE_ORIGIN_VOCABULARY = Object.freeze(["main", "verse"]);
export const QUEUE_SORT_VOCABULARY = Object.freeze(["time-desc", "time-asc"]);

/**
 * Describe a page of results so its numbers cannot be misread.
 *
 * `total` is the size of the MATCHING set, not of the page, and it is `null`
 * rather than 0 when the store could not supply one — an unknown total and an
 * empty result are different facts and the recon found the portal presenting
 * them identically.
 */
export function describePage({ items, total, limit, offset }) {
  const returned = Array.isArray(items) ? items.length : 0;
  const known = typeof total === "number" && Number.isFinite(total);
  return {
    returned,
    total: known ? total : null,
    totalIsKnown: known,
    offset,
    limit,
    hasMore: known ? offset + returned < total : returned === limit,
  };
}
