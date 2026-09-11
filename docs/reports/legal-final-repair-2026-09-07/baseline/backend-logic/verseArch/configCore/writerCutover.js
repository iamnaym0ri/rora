// =====================================================================
// Variant Layer — Config Core — Writer cutover routing (Phase 3, §16–18)
// =====================================================================
//
// The authority-aware ROUTING DECISIONS for the three builder_config writer
// classes (D-016): W-1 owner/admin config PATCH, W-2 creation, W-3 recipe
// migration. This module is PURE + unit-tested; the verseService writers consult
// it behind the VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED flag. When the flag is
// OFF (default, and the state during the deferred cutover), the writers keep
// EXACTLY their legacy behavior — this module is only consulted when ON.
//
// The database write-guard trigger is the independent safety net: even if a
// writer path is missed, a raw builder_config write to a canonical Verse is
// rejected by the DB (VL018). Application routing makes that graceful.

export const WRITER_ROUTE = Object.freeze({
  CONFIG_CORE: "config_core",             // route through Config Core mutation
  CONFIG_CORE_MIGRATION: "config_core_migration", // recipe migration class
  CONFIG_CORE_INIT: "config_core_init",   // creation -> canonical init
  LEGACY: "legacy",                        // legacy builder_config write (eligible)
  LEGACY_PINNED: "legacy_pinned",          // pinned-legacy compatibility lane
  LEGACY_PREDEFINED: "legacy_predefined",  // predefined isolation
  REJECT_PINNED_RECOVERY: "reject_pinned_recovery", // recipe migration on pinned
});

function classifyAuthority({ authority, isPredefined, isPinnedLegacy }) {
  if (isPredefined) return "predefined";
  if (authority === "canonical") return "canonical";
  if (isPinnedLegacy) return "pinned_legacy";
  return "legacy";
}

// W-1: owner/admin config PATCH (design -> instant; behaviors -> transactional).
export function routeAdminPatch({ authority, isPredefined, isPinnedLegacy }) {
  switch (classifyAuthority({ authority, isPredefined, isPinnedLegacy })) {
    case "canonical": return WRITER_ROUTE.CONFIG_CORE;
    case "predefined": return WRITER_ROUTE.LEGACY_PREDEFINED;
    case "pinned_legacy": return WRITER_ROUTE.LEGACY_PINNED;
    default: return WRITER_ROUTE.LEGACY; // eligible legacy — unchanged until its own cutover
  }
}

// Classify an admin patch into a Config Core mutation class. Backed bounded
// design changes commit instantly; behaviorOverrides are transactional; identity
// changes are migration-only; unsupported fields are rejected upstream (L0).
export function classifyAdminPatchMutation(patch = {}) {
  const keys = Object.keys(patch || {});
  const touchesBehaviors = keys.includes("behaviorOverrides");
  const touchesIdentity = keys.some((k) => ["archetype", "recipe", "mode"].includes(k));
  if (touchesIdentity) return { mutationClass: "migration", sideEffectClass: "compensable" };
  if (touchesBehaviors) return { mutationClass: "transactional", sideEffectClass: "compensable" };
  return { mutationClass: "instant", sideEffectClass: "none" };
}

// W-2: creation. New eligible self-verses initialize canonical config (legacy_open)
// once authority-aware creation is enabled; otherwise legacy (builder_config).
export function routeCreation({ authorityAwareEnabled, hasRecipeIdentity }) {
  if (authorityAwareEnabled && hasRecipeIdentity) return WRITER_ROUTE.CONFIG_CORE_INIT;
  return WRITER_ROUTE.LEGACY;
}

// W-3: recipe migration.
export function routeRecipeMigration({ authority, isPredefined, isPinnedLegacy }) {
  switch (classifyAuthority({ authority, isPredefined, isPinnedLegacy })) {
    case "canonical": return WRITER_ROUTE.CONFIG_CORE_MIGRATION;
    case "predefined": return WRITER_ROUTE.LEGACY_PREDEFINED;
    case "pinned_legacy": return WRITER_ROUTE.REJECT_PINNED_RECOVERY; // needs explicit recovery flow
    default: return WRITER_ROUTE.LEGACY;
  }
}

export const PINNED_LEGACY_RECOVERY_REASON = "pinned_legacy_recovery_required";
