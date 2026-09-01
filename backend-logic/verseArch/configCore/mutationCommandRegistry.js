// =====================================================================
// Variant Layer — Config Core — Server-owned mutation-command registry (D-023)
// =====================================================================
//
// D-023 makes `builderSurface` an IMMUTABLE, internal compatibility ENVELOPE:
// owner/public requests may NEVER directly patch it, arbitrary legacy builder
// keys are rejected, and only a migration-class operation may replace the
// baseline. This module is the single server-owned allowlist that decides which
// owner-facing Command Panel controls may touch the canonical compatibility
// surface, and it hard-rejects every authority/document/wrapper key that would
// (directly or indirectly) let an owner seize projection/config authority.
//
// It is PURE (no DB / no auth / no clock) and unit-tested in isolation. It is
// consulted by the W-1 admin-patch edge (verseService.updateVerseAdminConfig)
// BEFORE the merge, and by the Config Core owner routes (Gate J), so an
// unregistered or direct-surface key can never enter the canonical config.
//
// GROUNDING (Phase 3 recovery): the only live frontend `/admin/config` senders
// send `builder_config: { designProfile: {...} }`. `designProfile` is therefore
// an explicit owner command here even though it is not in `CONTROL_REGISTRY`
// (the control-room taxonomy predates it). Removing it would break the one
// currently-wired owner mutation — forbidden by the brief ("do not silently
// remove a currently working control").

import {
  CONTROL_REGISTRY,
  CONTROL_ROLES,
  CONTROL_EXPRESSIONS,
  SAFETY_CLASSES,
} from "../controlPlane/controlTaxonomy.js";

// ── Forbidden owner-patch roots ──────────────────────────────────────
// Keys that would hand an owner authority over the compiled projection, the
// canonical document, the compatibility envelope, or recipe identity. These are
// NEVER acceptable in `req.body.builder_config` (D-023 + D-026). Identity keys
// are migration-only (the recipe instance is the strongest authority, Phase-1).
export const FORBIDDEN_OWNER_PATCH_KEYS = Object.freeze([
  // envelope / whole-document authority
  "builderSurface",
  "builder_config",
  "afterConfig",
  "config",
  // recipe identity — migration-only, fail-closed
  "identity",
  "archetype",
  "recipe",
  "recipeVersion",
  "recipeContractVersion",
  "schemaVersion",
  // structured canonical roots the owner may not set directly (derived server-side)
  "relationshipContractKey",
  "participationPolicy",
  "layoutProfile",
  "origin",
  "overrides",
  "presentationOverrides",
  "provenance",
  // projection / hash / version authority (server-derived only)
  "compiledPayload",
  "compiled_payload",
  "payloadVersion",
  "payload_version",
  "configHash",
  "config_hash",
  "effectiveHash",
  "effective_hash",
]);

const FORBIDDEN_SET = new Set(FORBIDDEN_OWNER_PATCH_KEYS);

// ── Mutation classes for a builder_config command (D-023 / writerCutover) ──
// design/cosmetic + identity copy → instant; capability toggles → transactional
// (they add/remove live rooms/channels); privacy/slug have a relational twin.
function commandMutationClass(topLevelKey) {
  if (topLevelKey === "features") return "transactional";
  if (topLevelKey === "behaviorOverrides") return "transactional";
  return "instant";
}

// A control has a RELATIONAL TWIN when its canonical/config change must also be
// mirrored onto a dedicated `verses` column (slug/visibility) atomically, else
// routing/access columns diverge from the compiled config (D-023 §).
const RELATIONAL_TWIN = Object.freeze({
  slug: "slug",
  privacy: "visibility",
});

// ── Build the owner-command allowlist ────────────────────────────────
// Derived from CONTROL_REGISTRY (owner-mutable, CONTROL expression,
// pathRoot=builder_config) + the explicit design/showcase surface that the
// taxonomy predates. Keyed by TOP-LEVEL builder_config key (the unit an owner
// PATCH may carry). Nested content (features.*, showcase.*, designProfile
// tokens) is validated shallowly by `validateOwnerBuilderPatch`.
function buildOwnerCommandMap() {
  const map = new Map();

  for (const ctrl of CONTROL_REGISTRY) {
    if (ctrl.pathRoot !== "builder_config") continue;
    const ownerMutable =
      ctrl.expression === CONTROL_EXPRESSIONS.CONTROL &&
      (ctrl.role === CONTROL_ROLES.OWNER || ctrl.role === CONTROL_ROLES.OWNER_REQUESTS);
    if (!ownerMutable) continue;
    const topLevel = String(ctrl.path).split(".")[0];
    if (FORBIDDEN_SET.has(topLevel)) continue; // never allowlist a forbidden root
    if (!map.has(topLevel)) {
      map.set(topLevel, {
        key: topLevel,
        canonicalDomain: "builderSurface", // compatibility envelope field (until Phase 4 extraction)
        controlIds: [],
        mutationClass: commandMutationClass(topLevel),
        relationalTwin: RELATIONAL_TWIN[topLevel] || null,
        source: "control_registry",
      });
    }
    map.get(topLevel).controlIds.push(ctrl.id);
  }

  // Explicit additions the control-room taxonomy predates but that are real,
  // currently-exercised owner surfaces.
  const explicit = [
    { key: "designProfile", source: "explicit_live", note: "design tokens — an established /admin/config owner sender" },
    { key: "authorDescription", source: "explicit_identity", note: "optional public author copy shown on Verse previews" },
    { key: "showcase", source: "explicit_recipe", note: "showcase_wall owner content (title/description); moderated in W-1" },
    // editorial_journal.reader archive display identity. It carries ONLY the
    // archive's own display name — the official Verse name stays `name`, which
    // the Reader's identity flow never writes, so an archive can be renamed
    // without renaming the Verse.
    { key: "reader", source: "explicit_recipe", note: "reader archive display identity (displayName); Verse name stays `name`" },
    { key: "behaviorOverrides", source: "explicit_behaviors", note: "folded from req.body.behaviors via the behaviors classifier" },
  ];
  for (const e of explicit) {
    if (FORBIDDEN_SET.has(e.key)) continue;
    if (!map.has(e.key)) {
      map.set(e.key, {
        key: e.key,
        canonicalDomain: "builderSurface",
        controlIds: [],
        mutationClass: commandMutationClass(e.key),
        relationalTwin: RELATIONAL_TWIN[e.key] || null,
        source: e.source,
        note: e.note,
      });
    }
  }

  return map;
}

export const OWNER_COMMAND_MAP = buildOwnerCommandMap();

// The set of top-level builder_config keys an owner PATCH may carry.
export const ALLOWED_OWNER_PATCH_KEYS = Object.freeze([...OWNER_COMMAND_MAP.keys()].sort());

export function getOwnerCommand(topLevelKey) {
  return OWNER_COMMAND_MAP.get(topLevelKey) || null;
}

/**
 * Validate an owner builder_config PATCH against the D-023 allowlist.
 *
 * Rejects (typed): any FORBIDDEN authority/document/envelope key, and any
 * top-level key that is not an allowlisted owner command. Accepts a patch that
 * carries only allowlisted owner commands. PURE.
 *
 * @param {object} incomingConfig  req.body.builder_config
 * @returns {{ ok: true, keys: string[], mutationClass: string,
 *             relationalTwins: string[] }
 *          | { ok: false, code: string, message: string,
 *              forbiddenKeys: string[], unknownKeys: string[] }}
 */
export function validateOwnerBuilderPatch(incomingConfig) {
  if (incomingConfig === undefined || incomingConfig === null) {
    return { ok: true, keys: [], mutationClass: "instant", relationalTwins: [] };
  }
  if (typeof incomingConfig !== "object" || Array.isArray(incomingConfig)) {
    return {
      ok: false,
      code: "invalid_owner_patch",
      message: "builder_config patch must be a JSON object",
      forbiddenKeys: [],
      unknownKeys: [],
    };
  }

  const keys = Object.keys(incomingConfig);
  const forbiddenKeys = [];
  const unknownKeys = [];
  const relationalTwins = [];
  let highestClass = "instant";

  for (const key of keys) {
    if (FORBIDDEN_SET.has(key)) {
      forbiddenKeys.push(key);
      continue;
    }
    const cmd = OWNER_COMMAND_MAP.get(key);
    if (!cmd) {
      unknownKeys.push(key);
      continue;
    }
    if (cmd.relationalTwin) relationalTwins.push(key);
    if (cmd.mutationClass === "transactional") highestClass = "transactional";
  }

  if (forbiddenKeys.length > 0) {
    return {
      ok: false,
      code: "forbidden_owner_patch_key",
      message:
        "owner configuration may not directly patch the compatibility envelope, " +
        "recipe identity, projection, or hashes: " + forbiddenKeys.join(", "),
      forbiddenKeys,
      unknownKeys,
    };
  }
  if (unknownKeys.length > 0) {
    return {
      ok: false,
      code: "unknown_owner_patch_key",
      message:
        "owner configuration contains keys with no server-recognized command: " +
        unknownKeys.join(", "),
      forbiddenKeys,
      unknownKeys,
    };
  }

  return { ok: true, keys, mutationClass: highestClass, relationalTwins };
}

/**
 * Aggregate-safe registry summary for the closure report / control overview.
 */
export function summarizeMutationCommandRegistry() {
  return {
    allowedKeys: ALLOWED_OWNER_PATCH_KEYS,
    forbiddenKeys: [...FORBIDDEN_OWNER_PATCH_KEYS],
    commands: [...OWNER_COMMAND_MAP.values()].map((c) => ({
      key: c.key,
      canonicalDomain: c.canonicalDomain,
      mutationClass: c.mutationClass,
      relationalTwin: c.relationalTwin,
      controlIds: c.controlIds,
      source: c.source,
    })),
  };
}
