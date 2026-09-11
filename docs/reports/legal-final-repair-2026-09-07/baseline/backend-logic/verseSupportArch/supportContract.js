// RORA — Phase 4. THE VERSE SUPPORT CONTRACT.
//
// The vocabulary of the drawbridge, and the one function that decides whether a
// grant is live. Pure: no database, no clock of its own, no Verse. Everything
// the model, the service, the authority resolver and the owner-facing routes
// need to agree on lives here so they cannot drift apart.
//
// ─── WHY `deriveGrantState` AND NOT A STORED `active` ───────────────────────
//
// A stored `active` is a claim that goes stale the instant the clock moves past
// `expires_at`, and keeping it true would need a sweeper job that can fail. §26
// requires expiry to be enforced SERVER-SIDE at check time, and to hold even
// when "the Admin page remains open", "the session remains active" or "the
// operator has Root tier". So the durable row records only what somebody DID —
// granted, revoked — and liveness is computed from `now()` on every single
// authority resolution.
//
// Four states, because collapsing them loses the operator's next action:
//
//   not_yet_effective   the owner scheduled it; wait
//   active              use it
//   expired             ask the owner for a new one
//   revoked             the owner took it back; do not ask again without cause
//
// ─── AND WHY EVERY CAPABILITY HERE IS A READ ────────────────────────────────
//
// §25: "A support grant that does not explicitly say write must be incapable of
// write", and "prefer positive capability grants". Both are satisfied
// structurally rather than by convention: this vocabulary contains no write
// capability, the database CHECK admits no other value, and `posture` has
// exactly one legal value. A write grant is not disabled — it is
// unrepresentable, and making one representable is a migration with a review.

/** The closed capability vocabulary. Mirrors the CHECK on both capability child tables. */
export const SUPPORT_CAPABILITY = Object.freeze({
  /** A bounded owner-internal operational summary: counts, revisions, states. */
  SUPPORT_READ: "verse.internal.support_read",
  /** The Verse's Configuration Core document and its revision history metadata. */
  CONFIG_READ: "verse.internal.config_read",
  /** Resource metadata — titles, types, storage state. Never file contents. */
  RESOURCE_READ: "verse.internal.resource_read",
  /** Attached platform service bindings and their outcome state. */
  BINDING_READ: "verse.internal.binding_read",
});

export const SUPPORT_CAPABILITY_IDS = Object.freeze(Object.values(SUPPORT_CAPABILITY));

/**
 * Owner-facing wording, chosen BY TOKEN.
 *
 * §51: "The owner should understand what access is being granted. Use plain
 * language." An owner approving `verse.internal.config_read` has not been told
 * anything; an owner approving "Read your Verse's configuration" has. No
 * sentence is assembled at runtime, so nothing can describe a permission
 * differently from the permission it grants.
 */
export const SUPPORT_CAPABILITY_TEXT = Object.freeze({
  [SUPPORT_CAPABILITY.SUPPORT_READ]: {
    label: "Read a summary of your Verse's internal state",
    detail: "Counts and status only — how many members, resources and services your Verse has, and whether they look healthy. No messages, no posts, no member identities.",
  },
  [SUPPORT_CAPABILITY.CONFIG_READ]: {
    label: "Read your Verse's configuration",
    detail: "The layout, recipe and settings document your Verse runs on, and when it last changed. No content, no member data.",
  },
  [SUPPORT_CAPABILITY.RESOURCE_READ]: {
    label: "Read your resource list",
    detail: "Titles, types and upload status of the resources in your Verse. Files themselves are never opened or downloaded.",
  },
  [SUPPORT_CAPABILITY.BINDING_READ]: {
    label: "Read which Rora services your Verse uses",
    detail: "Which platform services you have attached and whether they are working. No results, no analytics content.",
  },
});

/** Every support capability is a read. Stated as data so a test can assert it. */
export const SUPPORT_POSTURE = Object.freeze({ READ_ONLY: "read_only" });
export const SUPPORT_POSTURES = Object.freeze([SUPPORT_POSTURE.READ_ONLY]);

/** §53 — bounded durations. The database enforces the same two numbers. */
export const GRANT_DURATION = Object.freeze({
  MIN_SECONDS: 3600,          // 1 hour
  MAX_SECONDS: 7 * 24 * 3600, // 7 days
  /** What an owner is offered. A long grant should be a visible, deliberate choice. */
  PRESETS: Object.freeze([
    { seconds: 3600, label: "1 hour" },
    { seconds: 4 * 3600, label: "4 hours" },
    { seconds: 24 * 3600, label: "24 hours" },
    { seconds: 7 * 24 * 3600, label: "7 days", exceptional: true },
  ]),
});

/** How long an unanswered request stays actionable before it stops looking live. */
export const REQUEST_TTL_SECONDS = 7 * 24 * 3600;

export const REQUEST_STATUS = Object.freeze({
  PENDING: "pending",
  APPROVED: "approved",
  DENIED: "denied",
  WITHDRAWN: "withdrawn",
  EXPIRED: "expired",
});

export const GRANT_STATUS = Object.freeze({
  GRANTED: "granted",
  REVOKED: "revoked",
});

/** The DERIVED liveness of a grant. Only `active` authorizes anything. */
export const GRANT_STATE = Object.freeze({
  NOT_YET_EFFECTIVE: "not_yet_effective",
  ACTIVE: "active",
  EXPIRED: "expired",
  REVOKED: "revoked",
});

export const GRANT_STATE_TEXT = Object.freeze({
  [GRANT_STATE.NOT_YET_EFFECTIVE]: "This grant has been created but has not started yet.",
  [GRANT_STATE.ACTIVE]: "This grant is live and can be used until it expires.",
  [GRANT_STATE.EXPIRED]: "This grant reached its expiry time. It authorizes nothing.",
  [GRANT_STATE.REVOKED]: "The owner revoked this grant. It authorizes nothing.",
});

export class SupportContractError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = "SupportContractError";
    this.code = code;
    this.status = status;
  }
}

export function isSupportCapability(capabilityId) {
  return SUPPORT_CAPABILITY_IDS.includes(capabilityId);
}

/**
 * Validate and normalize a requested capability set.
 *
 * Refuses an empty set: a grant that authorizes nothing is a row that looks
 * like access and is not, which is precisely the kind of decorative control
 * Phase 1 spent its whole budget removing.
 */
export function normalizeCapabilities(input) {
  const list = Array.isArray(input) ? input : [];
  const seen = new Set();
  for (const raw of list) {
    const id = String(raw || "").trim();
    if (!isSupportCapability(id)) {
      throw new SupportContractError("support_capability_unknown", `Not a Verse support capability: ${id}`);
    }
    seen.add(id);
  }
  if (!seen.size) {
    throw new SupportContractError("support_capability_required", "A support grant must name at least one capability.");
  }
  // Sorted so two grants for the same set hash and read identically.
  return [...seen].sort();
}

/** Clamp a requested duration into the bounded window. Never silently extends. */
export function normalizeDurationSeconds(input) {
  const seconds = Math.floor(Number(input));
  if (!Number.isFinite(seconds)) {
    throw new SupportContractError("support_duration_invalid", "A support grant needs a duration in seconds.");
  }
  if (seconds < GRANT_DURATION.MIN_SECONDS || seconds > GRANT_DURATION.MAX_SECONDS) {
    throw new SupportContractError(
      "support_duration_out_of_bounds",
      `A support grant lasts between ${GRANT_DURATION.MIN_SECONDS / 3600} hour and ${GRANT_DURATION.MAX_SECONDS / 86400} days.`,
    );
  }
  return seconds;
}

/** A purpose an owner can actually evaluate. The database enforces the same floor. */
export function normalizePurpose(input) {
  const purpose = String(input || "").trim();
  if (purpose.length < 12) {
    throw new SupportContractError("support_purpose_required",
      "A support request must say what it is for, in at least a dozen characters.");
  }
  return purpose.slice(0, 2000);
}

/**
 * THE LIVENESS FUNCTION. Every authority check calls it; nothing caches it.
 *
 * Order matters. Revocation is checked BEFORE expiry so a revoked grant reads
 * as revoked rather than as "expired" once its window passes — the owner took
 * it back, and the history should say so forever.
 */
export function deriveGrantState(grant, now = new Date()) {
  if (!grant) return GRANT_STATE.REVOKED;
  const at = now instanceof Date ? now : new Date(now);
  if (grant.status === GRANT_STATUS.REVOKED || grant.revoked_at) return GRANT_STATE.REVOKED;
  const effective = new Date(grant.effective_at);
  const expires = new Date(grant.expires_at);
  if (Number.isNaN(effective.getTime()) || Number.isNaN(expires.getTime())) return GRANT_STATE.REVOKED;
  if (at < effective) return GRANT_STATE.NOT_YET_EFFECTIVE;
  if (at >= expires) return GRANT_STATE.EXPIRED;
  return GRANT_STATE.ACTIVE;
}

export function isGrantLive(grant, now = new Date()) {
  return deriveGrantState(grant, now) === GRANT_STATE.ACTIVE;
}

/**
 * Build the DELEGATION object authority resolution consumes.
 *
 * This is the only thing that crosses from the support domain into the control
 * plane's authorization path, and it is deliberately a plain, already-decided
 * value rather than a lookup: `resolveCapability` stays synchronous and pure,
 * so a contract test can drive every expiry/revocation/wrong-Verse case with no
 * database at all, and so no authorization decision can depend on an ambient
 * query that might be stale, slow or absent.
 */
export function toDelegation(grant, capabilityIds, now = new Date()) {
  if (!grant) return null;
  const state = deriveGrantState(grant, now);
  return Object.freeze({
    grantId: String(grant.id),
    verseId: String(grant.verse_id),
    delegateAccountId: String(grant.delegate_account_id),
    grantedByUserId: grant.granted_by_user_id != null ? String(grant.granted_by_user_id) : null,
    purpose: grant.purpose,
    posture: grant.posture,
    capabilities: Object.freeze(new Set(capabilityIds || [])),
    effectiveAt: grant.effective_at,
    expiresAt: grant.expires_at,
    revokedAt: grant.revoked_at || null,
    status: grant.status,
    state,
    active: state === GRANT_STATE.ACTIVE,
  });
}

/** The operator/owner-facing projection of a grant. No internal ids beyond the grant's own. */
export function projectGrant(grant, capabilityIds, now = new Date()) {
  const state = deriveGrantState(grant, now);
  return {
    grantId: String(grant.id),
    verseId: String(grant.verse_id),
    purpose: grant.purpose,
    posture: grant.posture,
    capabilities: (capabilityIds || []).map((id) => ({
      capabilityId: id,
      ...SUPPORT_CAPABILITY_TEXT[id],
    })),
    status: grant.status,
    state,
    stateText: GRANT_STATE_TEXT[state],
    createdAt: grant.created_at,
    effectiveAt: grant.effective_at,
    expiresAt: grant.expires_at,
    revokedAt: grant.revoked_at || null,
    revocationReason: grant.revocation_reason || null,
    requestId: grant.request_id != null ? String(grant.request_id) : null,
  };
}
