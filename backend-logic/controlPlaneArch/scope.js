// RORA CONTROL PLANE — Phase 2, Core C. THE SCOPE MODEL.
//
// "What is an operation allowed to affect?"
//
// Phase 1's authority model answered only "which tier may call this action?".
// That question is global by construction: `erase_user` is root, everywhere,
// for every user. The moment the control plane grows past the platform-global
// screens, a tier answer stops being an authority answer — `root` would come to
// mean "every resource everywhere", and the Verse moat would be collapsed by
// arithmetic rather than by decision.
//
// So authority is decided over a pair, never a tier alone:
//
//     (capability, scope)
//
// and this module owns the scope half. It is deliberately the smallest module
// in the control plane and depends on NOTHING — no database, no registry, no
// clock — so the containment rules below can be proven by a pure test.
//
// ─── THE ONE RULE THIS FILE EXISTS TO ENFORCE ───────────────────────────────
//
//     verse-envelope:<id>   DOES NOT IMPLY   verse-internal:<id>
//
// The platform may quarantine a Verse, hide it, disconnect it, throttle it —
// that is the ENVELOPE, and Admin owns it. The owner's configuration, content,
// participants, layouts and resources are the INTERNALS, and no platform tier
// reaches them. Not `admin`. Not `root`.
//
// This is not enforced by remembering to check. It is enforced by the shape:
// `PLATFORM_SUBSUMES` does not contain `verse-internal`, and `relate()` returns
// `cross_plane` rather than `contains` for every platform-plane scope compared
// against an owner-plane one. A caller that wants owner-internal authority must
// present a scope the platform plane cannot cover, and Phase 2 mints no such
// grant. Phase 4's owner-authorized support bridge is the only thing that ever
// will — `requiresAdditionalAuthority()` below is the declared hole it fits.
//
// ─── AND WHY THIS IS NOT STRING PREFIXING ───────────────────────────────────
//
// §8.1 forbids "vague string-prefix authorization", and it is right to: with
// prefixes, `verse-internal:12` is covered by `verse-` and so is
// `verse-envelope:12`, which is precisely the collapse above. Scopes here are
// PARSED into a typed pair, compared by type first, and only then by id. The
// canonical string exists for serialization, hashing and audit — never for
// authorization.

/** Every scope type the control plane can talk about. The token IS the wire spelling. */
export const SCOPE_TYPE = Object.freeze({
  /** The whole platform. The broadest PLATFORM-PLANE scope; still not owner-plane. */
  PLATFORM: "platform",
  /** One registered system from the system registry. */
  SYSTEM: "system",
  /** One end-user account in the product. */
  USER: "user",
  /** One privileged (operator) account. */
  PRIVILEGED_ACCOUNT: "privileged-account",
  /** One privileged portal session. */
  PRIVILEGED_SESSION: "privileged-session",
  /** One recipe/archetype identifier. */
  RECIPE: "recipe",
  /** One background worker / scheduler identity. */
  WORKER: "worker",
  /** One queued or durable job. */
  JOB: "job",
  /** One Resource Core resource. */
  RESOURCE: "resource",
  /** One external provider integration. */
  PROVIDER: "provider",
  /** A Verse's PLATFORM ENVELOPE: exposure, availability, containment. Admin's side. */
  VERSE_ENVELOPE: "verse-envelope",
  /** A Verse's OWNER INTERNALS: configuration, content, members, layouts. Owner's side. */
  VERSE_INTERNAL: "verse-internal",
});

const SCOPE_TYPES = new Set(Object.values(SCOPE_TYPE));

/**
 * The authority PLANE a scope type belongs to.
 *
 * Two planes, and the whole moat is the statement that one does not contain the
 * other. A third (`owner_delegated`) is deliberately NOT declared here: Phase 4
 * introduces a delegated actor, not a third plane — a support grant lets a
 * non-owner act on the OWNER plane, it does not invent a new one.
 */
export const SCOPE_PLANE = Object.freeze({
  PLATFORM: "platform",
  VERSE_OWNER: "verse_owner",
});

const PLANE_OF = Object.freeze({
  [SCOPE_TYPE.PLATFORM]: SCOPE_PLANE.PLATFORM,
  [SCOPE_TYPE.SYSTEM]: SCOPE_PLANE.PLATFORM,
  [SCOPE_TYPE.USER]: SCOPE_PLANE.PLATFORM,
  [SCOPE_TYPE.PRIVILEGED_ACCOUNT]: SCOPE_PLANE.PLATFORM,
  [SCOPE_TYPE.PRIVILEGED_SESSION]: SCOPE_PLANE.PLATFORM,
  [SCOPE_TYPE.RECIPE]: SCOPE_PLANE.PLATFORM,
  [SCOPE_TYPE.WORKER]: SCOPE_PLANE.PLATFORM,
  [SCOPE_TYPE.JOB]: SCOPE_PLANE.PLATFORM,
  [SCOPE_TYPE.RESOURCE]: SCOPE_PLANE.PLATFORM,
  [SCOPE_TYPE.PROVIDER]: SCOPE_PLANE.PLATFORM,
  [SCOPE_TYPE.VERSE_ENVELOPE]: SCOPE_PLANE.PLATFORM,
  [SCOPE_TYPE.VERSE_INTERNAL]: SCOPE_PLANE.VERSE_OWNER,
});

/**
 * What the bare `platform` scope contains.
 *
 * Every PLATFORM-plane type, and nothing else. `verse-internal` is absent and
 * its absence is the moat. A reviewer checking "can root reach an owner's
 * config?" reads exactly this list and gets a yes/no answer without tracing a
 * single call site.
 */
const PLATFORM_SUBSUMES = Object.freeze(new Set(
  Object.values(SCOPE_TYPE).filter((type) => PLANE_OF[type] === SCOPE_PLANE.PLATFORM),
));

/** How two scopes stand to one another. */
export const SCOPE_RELATION = Object.freeze({
  EQUAL: "equal",
  CONTAINS: "contains",
  CONTAINED_BY: "contained_by",
  DISJOINT: "disjoint",
  /**
   * Same estate, different authority plane.
   *
   * DISTINCT FROM `disjoint` ON PURPOSE. `verse-internal:9` and
   * `verse-envelope:9` are about the same Verse; `verse-internal:9` and
   * `verse-internal:12` are about different ones. Both deny, but only the first
   * is a moat crossing, and an operator reading a denial reason deserves to
   * know which refusal they just hit.
   */
  CROSS_PLANE: "cross_plane",
});

export class ScopeError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ScopeError";
    this.code = code;
    this.status = 400;
  }
}

function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === "";
}

/**
 * Build a canonical scope. Throws rather than guessing.
 *
 * `platform` takes no id and REFUSES one: `platform:everything` would be a
 * second spelling of the broadest scope, and two spellings of one authority is
 * how scope hashes drift apart between the intent that was issued and the
 * request that consumes it.
 */
export function makeScope(type, id = null) {
  const t = String(type || "").trim();
  if (!SCOPE_TYPES.has(t)) {
    throw new ScopeError("scope_type_unknown", `Unknown scope type: ${type}`);
  }
  if (t === SCOPE_TYPE.PLATFORM) {
    if (!isBlank(id)) throw new ScopeError("scope_platform_takes_no_id", "The platform scope takes no id.");
    return Object.freeze({ type: t, id: null, plane: PLANE_OF[t] });
  }
  if (isBlank(id)) {
    throw new ScopeError("scope_id_required", `Scope type ${t} requires an id.`);
  }
  const normalizedId = String(id).trim();
  if (normalizedId.includes(":")) {
    // A colon inside an id would make `serialize`/`parse` ambiguous, and an
    // ambiguous canonical form is an intent that can be re-parsed as a
    // different scope than the one an operator approved.
    throw new ScopeError("scope_id_invalid", "Scope ids may not contain ':'.");
  }
  return Object.freeze({ type: t, id: normalizedId, plane: PLANE_OF[t] });
}

/** The canonical wire/audit/hash spelling. One scope, one string, always. */
export function serializeScope(scope) {
  const s = assertScope(scope);
  return s.type === SCOPE_TYPE.PLATFORM ? SCOPE_TYPE.PLATFORM : `${s.type}:${s.id}`;
}

/** Parse the canonical spelling back. Strict: an unparseable string is an error, never `platform`. */
export function parseScope(value) {
  const raw = String(value ?? "").trim();
  if (!raw) throw new ScopeError("scope_missing", "Scope is required.");
  if (raw === SCOPE_TYPE.PLATFORM) return makeScope(SCOPE_TYPE.PLATFORM);
  const idx = raw.indexOf(":");
  if (idx <= 0 || idx === raw.length - 1) {
    throw new ScopeError("scope_malformed", `Malformed scope: ${raw}`);
  }
  return makeScope(raw.slice(0, idx), raw.slice(idx + 1));
}

/** Accept either a scope object or its canonical string; always return the object. */
export function coerceScope(value) {
  if (value && typeof value === "object" && "type" in value) return assertScope(value);
  return parseScope(value);
}

function assertScope(scope) {
  if (!scope || typeof scope !== "object") throw new ScopeError("scope_missing", "Scope is required.");
  if (!SCOPE_TYPES.has(scope.type)) throw new ScopeError("scope_type_unknown", `Unknown scope type: ${scope.type}`);
  if (scope.type === SCOPE_TYPE.PLATFORM) return scope;
  if (isBlank(scope.id)) throw new ScopeError("scope_id_required", `Scope type ${scope.type} requires an id.`);
  return scope;
}

export function scopesEqual(a, b) {
  const left = coerceScope(a);
  const right = coerceScope(b);
  return left.type === right.type && String(left.id ?? "") === String(right.id ?? "");
}

/** The plane a scope belongs to. */
export function planeOf(scope) {
  return coerceScope(scope).plane;
}

/**
 * How `outer` stands to `inner`.
 *
 * The order of the checks is the argument:
 *   1. identical scopes are `equal`;
 *   2. anything comparing ACROSS planes is `cross_plane` — checked BEFORE
 *      containment, so no containment rule can ever be written that quietly
 *      spans the moat;
 *   3. only then does `platform` subsume the platform-plane types;
 *   4. everything else is `disjoint`. There is no transitive
 *      system→worker→job containment: a worker belonging to a system is a
 *      REGISTRY fact, not a scope-string fact, and inferring it here would make
 *      authority depend on naming conventions.
 */
export function relate(outer, inner) {
  const a = coerceScope(outer);
  const b = coerceScope(inner);

  if (scopesEqual(a, b)) return SCOPE_RELATION.EQUAL;
  if (a.plane !== b.plane) return SCOPE_RELATION.CROSS_PLANE;

  if (a.type === SCOPE_TYPE.PLATFORM && PLATFORM_SUBSUMES.has(b.type)) return SCOPE_RELATION.CONTAINS;
  if (b.type === SCOPE_TYPE.PLATFORM && PLATFORM_SUBSUMES.has(a.type)) return SCOPE_RELATION.CONTAINED_BY;

  return SCOPE_RELATION.DISJOINT;
}

/** True only for `equal` or `contains`. The single predicate authorization may use. */
export function scopeCovers(granted, requested) {
  const relation = relate(granted, requested);
  return relation === SCOPE_RELATION.EQUAL || relation === SCOPE_RELATION.CONTAINS;
}

/** Same estate, different plane — the moat crossing, named. */
export function scopesConflict(a, b) {
  return relate(a, b) === SCOPE_RELATION.CROSS_PLANE;
}

/** The grant source a scope needs beyond a platform tier. Declared, not implemented. */
export const ADDITIONAL_AUTHORITY = Object.freeze({
  VERSE_OWNER_GRANT: "verse_owner_grant",
});

/**
 * Does reaching this scope require authority no platform tier can supply?
 *
 * Phase 2 answers `true` for exactly one scope type and mints ZERO grants that
 * satisfy it. That is the difference between a hole and a hole with a shape:
 * Phase 4 fills this in without renegotiating what a scope is.
 */
export function requiresAdditionalAuthority(scope) {
  const s = coerceScope(scope);
  if (s.type === SCOPE_TYPE.VERSE_INTERNAL) {
    return {
      required: true,
      source: ADDITIONAL_AUTHORITY.VERSE_OWNER_GRANT,
      implementedPhase: null,
      declaredForPhase: 4,
      reason: "verse_internal_requires_owner_grant",
    };
  }
  return { required: false, source: null, implementedPhase: null, declaredForPhase: null, reason: null };
}

/** Convenience constructors, so call sites never hand-build a scope literal. */
export const scopes = Object.freeze({
  platform: () => makeScope(SCOPE_TYPE.PLATFORM),
  system: (id) => makeScope(SCOPE_TYPE.SYSTEM, id),
  user: (id) => makeScope(SCOPE_TYPE.USER, id),
  privilegedAccount: (id) => makeScope(SCOPE_TYPE.PRIVILEGED_ACCOUNT, id),
  privilegedSession: (id) => makeScope(SCOPE_TYPE.PRIVILEGED_SESSION, id),
  recipe: (id) => makeScope(SCOPE_TYPE.RECIPE, id),
  worker: (id) => makeScope(SCOPE_TYPE.WORKER, id),
  job: (id) => makeScope(SCOPE_TYPE.JOB, id),
  resource: (id) => makeScope(SCOPE_TYPE.RESOURCE, id),
  provider: (id) => makeScope(SCOPE_TYPE.PROVIDER, id),
  verseEnvelope: (id) => makeScope(SCOPE_TYPE.VERSE_ENVELOPE, id),
  verseInternal: (id) => makeScope(SCOPE_TYPE.VERSE_INTERNAL, id),
});
