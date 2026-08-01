// =====================================================================
// Variant Layer — Config Core — Resolver v1 (Phase 3)
// =====================================================================
//
// The deterministic effective-configuration resolver (blueprint §7.2, §9;
// DECISIONS D-014 L1, D-018). Resolver v1 turns *stored canonical intent*
// (`verse_configs.config`, the L0-valid shape produced by the translator or an
// owner mutation) into *resolved effective state*, and produces the
// `effective_hash` (D-018) that is distinct from `config_hash`.
//
// HARD RULES (brief §9):
//   - PURE: no DB, no auth, no clock, no randomness, no request-local/viewer
//     data. Same inputs => byte-identical output => identical effective_hash.
//   - Active validation layers at Phase 3 are L0 (already run upstream) + L1
//     (relationship structure / envelope). L2 (recipe Shape Contract) and L3
//     (capability delegation) are NOT active and must never be faked.
//   - Only `legacy_open` is a valid relationship contract for migrated Verses
//     and Verses created through the old Creator. Any other (real) key fails
//     explicitly until Phase 8 provides the envelopes.
//   - `legacy_open` is a permit-all compatibility superset: it may not reject
//     or clamp anything that currently works.
//   - `activeClamps` is normally EMPTY. A clamp is emitted only for a real,
//     explicitly-supplied platform constraint. No fake clamps.
//   - No L3 capability delegation is claimed; capabilities reflect the current
//     owner-only enforcement model only.
//   - No layout slot disposition is fabricated; `layoutProfile` is carried as a
//     RESERVED COMPATIBILITY identifier only (Phase 6 builds the registry).
//   - Operational timestamps / provenance are NEVER placed inside the hashed
//     effective object (they live in the revision impact/provenance instead).
//
// The effective object is intentionally a resolver-DERIVED shape (it contains
// resolverVersion, the resolved relationship envelope, capabilities,
// availability, and normalized design/overrides), so `effective_hash` is
// naturally different from `config_hash` even when nothing was clamped.

import { canonicalize, configHash, CanonicalJsonError } from "./canonicalJson.js";

// Bump this string when the resolver's effective-output contract changes. It
// participates in the hashed effective object, so a version bump deterministically
// changes every effective_hash (brief §7.3 "resolver input versions participate").
export const RESOLVER_VERSION = "resolver_v1.0.0";

// The four REAL relationship envelopes are known-by-name but INACTIVE at Phase 3
// (Phase 8 activates them). They must fail explicitly rather than silently pass.
export const REAL_RELATIONSHIP_CONTRACTS = Object.freeze([
  "owner_observer",
  "owner_usable",
  "managed_collaboration",
  "shared_control",
]);

// The ONLY relationship contract that resolves at Phase 3.
export const LEGACY_OPEN = "legacy_open";

export class ResolverError extends Error {
  constructor(code, message, detail) {
    super(message || code);
    this.name = "ResolverError";
    this.code = code; // typed code surfaced through configCoreErrors mapping
    this.detail = detail || null;
  }
}

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

// Deep clone into the supported value domain, dropping `undefined` members and
// proving there is no unsupported value. Throws ResolverError('resolver_unsupported_value')
// if a value cannot be canonicalized (so the resolver never emits a config that
// the hash layer would later reject).
function normalizeValue(value, path) {
  if (value === undefined) return undefined; // caller drops the key
  if (value === null) return null;
  const t = typeof value;
  if (t === "boolean" || t === "string") return value;
  if (t === "number") {
    if (!Number.isFinite(value) || !Number.isInteger(value) || !Number.isSafeInteger(value)) {
      throw new ResolverError(
        "resolver_unsupported_value",
        `non-integer/non-finite number is not a supported effective value at ${path || "$"}`,
        { path }
      );
    }
    return Object.is(value, -0) ? 0 : value;
  }
  if (Array.isArray(value)) {
    return value.map((el, i) => {
      const nv = normalizeValue(el, `${path}/${i}`);
      // arrays keep position; undefined element becomes null (arrays cannot hold holes here)
      return nv === undefined ? null : nv;
    });
  }
  if (isPlainObject(value)) {
    const out = {};
    for (const key of Object.keys(value)) {
      const nv = normalizeValue(value[key], `${path}/${key}`);
      if (nv !== undefined) out[key] = nv;
    }
    return out;
  }
  throw new ResolverError(
    "resolver_unsupported_value",
    `unsupported effective value of type ${Object.prototype.toString.call(value)} at ${path || "$"}`,
    { path }
  );
}

// Build the resolved relationship envelope. L1 lives here.
function resolveRelationshipEnvelope(config) {
  const key = config.relationshipContractKey;
  if (key === undefined || key === null || key === "") {
    // Migrated / old-Creator Verses ALWAYS carry legacy_open (translator stamps
    // it). A canonical config without it is a structural error the resolver
    // refuses to paper over.
    throw new ResolverError(
      "missing_relationship_contract",
      "canonical config has no relationshipContractKey (expected legacy_open at Phase 3)"
    );
  }
  if (typeof key !== "string") {
    throw new ResolverError("invalid_relationship_contract", "relationshipContractKey must be a string");
  }
  if (key === LEGACY_OPEN) {
    // Permit-all compatibility superset. No clamp, no restriction.
    return {
      key: LEGACY_OPEN,
      envelope: "permit_all",
      migrationOnly: true,
      // L1 is active but behavior-neutral for legacy_open (D-014 / brief §9.3).
      validationLayer: "L1",
    };
  }
  if (REAL_RELATIONSHIP_CONTRACTS.includes(key)) {
    // Real envelopes are Phase 8 work — explicitly not active yet.
    throw new ResolverError(
      "relationship_contract_not_active",
      `relationship contract '${key}' is not active until Phase 8`,
      { key }
    );
  }
  throw new ResolverError(
    "unknown_relationship_contract",
    `unknown relationship contract '${key}'`,
    { key }
  );
}

// Participation policy resolution. legacy_open is permit-all: preserve whatever
// backed policy exists, defaulting to the permit-all compatibility representation
// when none is stored. No restrictive policy is ever inferred (brief §10.1).
function resolveParticipationPolicy(config, envelope) {
  const stored = isPlainObject(config.participationPolicy) ? config.participationPolicy : null;
  if (envelope.key === LEGACY_OPEN) {
    if (stored && Object.keys(stored).length > 0) {
      return { ...normalizeValue(stored, "/participationPolicy"), envelope: "permit_all" };
    }
    return { envelope: "permit_all", inferred: false };
  }
  // (unreachable at Phase 3 — real envelopes throw above)
  return stored ? normalizeValue(stored, "/participationPolicy") : {};
}

// Effective capabilities under the CURRENT owner-only enforcement model. This
// is NOT L3 delegation — it states the single fact the backend actually
// enforces today: only the owner may configure. No administrator/moderator
// delegation is claimed (Phase 8).
function resolveCapabilities() {
  return {
    model: "owner_only",
    configure: "owner_only",
    // Explicitly false so a reader cannot mistake this for delegated authority.
    delegatedRoles: false,
    l3Active: false,
  };
}

// Feature availability with machine-readable reasons. At Phase 3 the only
// availability facts are the ones the resolver can honestly assert: the
// relationship envelope is the permit-all compatibility superset, and the
// higher validation/enforcement layers are not active. Sorted deterministically.
function resolveAvailability(envelope) {
  const entries = [
    { feature: "l1_relationship_envelope", available: true, reason: "active" },
    { feature: "l2_recipe_contract", available: false, reason: "not_active_until_recipe_contract_phase" },
    { feature: "l3_capability_delegation", available: false, reason: "not_active_until_phase_8" },
    {
      feature: "relationship_restrictions",
      available: false,
      reason: envelope.key === LEGACY_OPEN ? "legacy_open_permit_all" : "envelope_pending",
    },
  ];
  entries.sort((a, b) => (a.feature < b.feature ? -1 : a.feature > b.feature ? 1 : 0));
  return entries;
}

// Active clamps: ONLY from real, explicitly-supplied platform constraints.
// Deterministically ordered. Empty is the normal Phase 3 result.
function resolveActiveClamps(platformConstraints) {
  if (!Array.isArray(platformConstraints) || platformConstraints.length === 0) return [];
  const clamps = platformConstraints
    .filter((c) => isPlainObject(c) && typeof c.clampKey === "string" && c.clampKey)
    .map((c) => ({
      clampKey: c.clampKey,
      reason: typeof c.reason === "string" && c.reason ? c.reason : "platform_constraint",
      // constraints are structural facts, never free-form request data
    }));
  clamps.sort((a, b) => (a.clampKey < b.clampKey ? -1 : a.clampKey > b.clampKey ? 1 : 0));
  return clamps;
}

// Resolve the design values that are actually backed today (brief §9.1/§10.1):
// preserve the stored designProfile/tokens; the compiler applies its own
// defaults downstream. The resolver does not invent tokens.
function resolveDesign(config) {
  const dp = isPlainObject(config.designProfile) ? config.designProfile : null;
  if (!dp) return { source: "recipe_default" };
  const out = { source: "stored" };
  if (typeof dp.key === "string") out.key = dp.key;
  if (dp.version !== undefined) out.version = dp.version;
  if (isPlainObject(dp.instanceTokens)) out.instanceTokens = normalizeValue(dp.instanceTokens, "/designProfile/instanceTokens");
  return out;
}

/**
 * Resolve stored canonical intent into effective state + effective_hash.
 *
 * @param {object} params
 * @param {object} params.config           L0-valid canonical config (stored intent)
 * @param {Array}  [params.platformConstraints]  real platform constraints (default none)
 * @returns {{
 *   effective: object,        // the hashed effective object (pure, deterministic)
 *   effectiveHash: string,    // sha256 hex over canonicalize(effective) — distinct from config_hash
 *   resolverVersion: string,
 *   relationshipContractKey: string,
 *   participationPolicy: object,
 *   activeClamps: Array,
 *   availability: Array,
 *   capabilities: object,
 * }}
 * @throws {ResolverError} on L1 failure or unsupported value.
 */
export function resolveEffectiveConfig({ config, platformConstraints } = {}) {
  if (!isPlainObject(config)) {
    throw new ResolverError("invalid_config", "resolver requires a canonical config object");
  }

  const envelope = resolveRelationshipEnvelope(config);
  const participationPolicy = resolveParticipationPolicy(config, envelope);
  const capabilities = resolveCapabilities();
  const availability = resolveAvailability(envelope);
  const activeClamps = resolveActiveClamps(platformConstraints);
  const design = resolveDesign(config);

  // Identity is carried through verbatim (immutable outside migration).
  const identity = normalizeValue(config.identity, "/identity");

  // Reserved compatibility layout id (Phase 6 registry not built): carry as a
  // pure identifier, never a slot disposition.
  const layout = isPlainObject(config.layoutProfile)
    ? {
        profileKey: config.layoutProfile.key,
        ...(config.layoutProfile.version !== undefined ? { profileVersion: config.layoutProfile.version } : {}),
        source: "reserved_compat",
        certified: false,
      }
    : { source: "reserved_compat", certified: false };

  const origin = isPlainObject(config.origin) ? normalizeValue(config.origin, "/origin") : {};
  const overrides = isPlainObject(config.overrides) ? normalizeValue(config.overrides, "/overrides") : {};
  const presentationOverrides = config.presentationOverrides === undefined
    ? undefined
    : normalizeValue(config.presentationOverrides, "/presentationOverrides");
  const recipeMode = typeof config.recipeModeKey === "string" && config.recipeModeKey
    ? { key: config.recipeModeKey }
    : { key: null };

  // The hashed effective object. Keys are stable; canonicalize() sorts them.
  // NOTHING request-local, viewer-private, or time-based enters here.
  const effective = normalizeValue(
    {
      resolverVersion: RESOLVER_VERSION,
      schemaVersion: config.schemaVersion,
      identity,
      relationshipContract: envelope,
      participationPolicy,
      recipeMode,
      layout,
      design,
      origin,
      overrides,
      ...(presentationOverrides === undefined ? {} : { presentationOverrides }),
      capabilities,
      availability,
      activeClamps,
    },
    ""
  );

  let effectiveHash;
  try {
    effectiveHash = configHash(effective);
  } catch (err) {
    if (err instanceof CanonicalJsonError) {
      throw new ResolverError("resolver_unsupported_value", err.message, { path: err.path });
    }
    throw err;
  }

  return {
    effective,
    effectiveHash,
    resolverVersion: RESOLVER_VERSION,
    relationshipContractKey: envelope.key,
    participationPolicy,
    activeClamps,
    availability,
    capabilities,
  };
}

// Convenience: just the effective_hash for the stored config (used by the
// mutation/init/rollback service and the drift/parity harness).
export function computeEffectiveHash(config, platformConstraints) {
  return resolveEffectiveConfig({ config, platformConstraints }).effectiveHash;
}

// Expose the canonical effective string (for parity debugging / golden tests).
export function canonicalEffectiveString(config, platformConstraints) {
  return canonicalize(resolveEffectiveConfig({ config, platformConstraints }).effective);
}
