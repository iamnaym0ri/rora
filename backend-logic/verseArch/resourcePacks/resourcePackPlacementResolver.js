// CROSS-VERSE RESOURCE PACKS — XR-R1 Placement Resolver + Compatibility (PURE)
// Owner: the pure mapping from a pack PLACEMENT INTENT to a concrete Resource
// Core scope (scope_type + scope_id) against a pre-resolved target-Verse
// placement context, plus the pack↔Verse compatibility policy (parking2 §8/§9).
//
// No DB, no IO. The service builds the placement context (active cadence id,
// default channel, channels-by-slug) from live reads and passes it in, so this
// module stays unit-testable and never silently drops an unresolved placement —
// every intent comes back either `resolved` with a scope, or unresolved with a
// human warning.

import {
  parseChannelNamedSlug,
  COMPATIBILITY_WILDCARD,
} from "./resourcePackSchemas.js";

function lower(value) {
  return String(value == null ? "" : value).trim().toLowerCase();
}

// ─── Compatibility policy ────────────────────────────────────────────────────
// Generic pack = compatibleRecipeKeys contains the wildcard (or is empty AND
// compatibleArchetypes is wildcard/empty). A generic pack imports anywhere.
// Recipe-specific pack = its recipe key must match the target recipe; when
// compatibleArchetypes is present (non-empty, non-wildcard) the archetype must
// match too.
export function evaluatePackCompatibility(pack, { archetypeKey = null, recipeKey = null } = {}) {
  const recipes = Array.isArray(pack?.compatibleRecipeKeys) ? pack.compatibleRecipeKeys.map(lower) : [];
  const archetypes = Array.isArray(pack?.compatibleArchetypes) ? pack.compatibleArchetypes.map(lower) : [];
  const targetRecipe = lower(recipeKey);
  const targetArchetype = lower(archetypeKey);

  const recipeWildcard = recipes.includes(COMPATIBILITY_WILDCARD) || recipes.length === 0;
  const archetypeWildcard = archetypes.includes(COMPATIBILITY_WILDCARD) || archetypes.length === 0;

  // A fully generic pack (recipe + archetype both wildcard) is always compatible.
  if (recipeWildcard && archetypeWildcard) {
    return { compatible: true, generic: true, reason: "Generic pack — compatible with any Verse." };
  }

  // Recipe-specific: the target recipe must be in the list.
  if (!recipeWildcard) {
    if (!targetRecipe) {
      return { compatible: false, generic: false, reason: "This pack requires a recipe-specific Verse." };
    }
    if (!recipes.includes(targetRecipe)) {
      return {
        compatible: false,
        generic: false,
        reason: `This pack is for ${pack.compatibleRecipeKeys.join(", ")} Verses, not "${recipeKey}".`,
      };
    }
  }

  // Archetype gate only when the pack declares a concrete archetype set.
  if (!archetypeWildcard && !archetypes.includes(targetArchetype)) {
    return {
      compatible: false,
      generic: false,
      reason: `This pack is for ${pack.compatibleArchetypes.join(", ")} Verses.`,
    };
  }

  return { compatible: true, generic: false, reason: "Compatible with this Verse's recipe." };
}

// ─── Placement intent → scope ────────────────────────────────────────────────
// `context` shape (built by the service from live reads):
//   { recipeKey, archetypeKey,
//     activeCadenceId: string|null,
//     defaultChannel: { id, slug, name }|null,
//     channels: [{ id, slug, name }] }
//
// Returns: { intent, resolved, scope: { scopeType, scopeId }|null, warning|null,
//            reason }. `verse.library` ALWAYS resolves.
export function resolvePlacement(intent, context = {}) {
  const raw = String(intent || "").trim();
  const recipeKey = lower(context.recipeKey);

  const out = (patch) => ({ intent: raw, resolved: false, scope: null, warning: null, reason: null, ...patch });

  if (raw === "verse.library") {
    return out({ resolved: true, scope: { scopeType: "verse", scopeId: null }, reason: "Verse library" });
  }

  if (raw === "open_hours.main") {
    if (recipeKey !== "open_hours") {
      return out({ warning: "Open Hours placement skipped — this Verse is not an Open Hours Verse." });
    }
    return out({ resolved: true, scope: { scopeType: "open_hours", scopeId: "main" }, reason: "Open Hours" });
  }

  if (raw === "open_hours.active_cadence") {
    if (recipeKey !== "open_hours") {
      return out({ warning: "Cadence placement skipped — this Verse is not an Open Hours Verse." });
    }
    const cadenceId = context.activeCadenceId != null && String(context.activeCadenceId).trim()
      ? String(context.activeCadenceId)
      : null;
    if (!cadenceId) {
      return out({ warning: "Cadence placement skipped — no active Open Hours cadence to attach to." });
    }
    return out({ resolved: true, scope: { scopeType: "open_hours_cadence", scopeId: cadenceId }, reason: "Active cadence" });
  }

  if (raw === "hearth.main") {
    if (recipeKey !== "hearth") {
      return out({ warning: "Hearth placement skipped — this Verse is not a Hearth Verse." });
    }
    return out({ resolved: true, scope: { scopeType: "hearth", scopeId: "main" }, reason: "Hearth" });
  }

  if (raw === "channel.default") {
    const channel = context.defaultChannel || null;
    if (!channel || channel.id == null) {
      return out({ warning: "Channel placement skipped — this Verse has no live channel." });
    }
    return out({ resolved: true, scope: { scopeType: "channel", scopeId: String(channel.id) }, reason: `Channel #${channel.slug || channel.name || channel.id}` });
  }

  const namedSlug = parseChannelNamedSlug(raw);
  if (namedSlug) {
    const channels = Array.isArray(context.channels) ? context.channels : [];
    const match = channels.find((c) => lower(c?.slug) === lower(namedSlug) || lower(c?.name) === lower(namedSlug));
    if (!match || match.id == null) {
      return out({ warning: `Channel placement skipped — no channel named "${namedSlug}".` });
    }
    return out({ resolved: true, scope: { scopeType: "channel", scopeId: String(match.id) }, reason: `Channel #${match.slug || match.name || namedSlug}` });
  }

  return out({ warning: `Unknown placement "${raw}" — skipped.` });
}

// Resolve EVERY placement of one item against the context for a given import
// mode. In `library_only` mode the item collapses to a single verse.library
// placement (recipe placements are intentionally skipped, surfaced as warnings).
//
// Returns: {
//   resolvedScopes: [{ scopeType, scopeId, intent }],   // dedup'd, importable
//   resolvedIntents: [resolved...],
//   unresolvedIntents: [unresolved...],
//   warnings: [string],
//   importable: bool   // resource gets created (true if any scope resolves)
// }
export function resolveItemPlacements(item, context = {}, { mode = "default" } = {}) {
  const placements = Array.isArray(item?.placements) ? item.placements : [];
  const resolvedIntents = [];
  const unresolvedIntents = [];
  const warnings = [];
  const scopeSeen = new Set();
  const resolvedScopes = [];

  const push = (res) => {
    if (res.resolved && res.scope) {
      const key = `${res.scope.scopeType}:${res.scope.scopeId ?? ""}`;
      if (!scopeSeen.has(key)) {
        scopeSeen.add(key);
        resolvedScopes.push({ scopeType: res.scope.scopeType, scopeId: res.scope.scopeId, intent: res.intent });
      }
      resolvedIntents.push(res);
    } else {
      unresolvedIntents.push(res);
      if (res.warning) warnings.push(res.warning);
    }
  };

  if (mode === "library_only") {
    // Force the library placement; record every declared recipe placement as an
    // explicit skip so the UI shows what was intentionally not placed.
    push(resolvePlacement("verse.library", context));
    for (const placement of placements) {
      const intent = String(placement?.intent || "").trim();
      if (intent && intent !== "verse.library") {
        unresolvedIntents.push({
          intent,
          resolved: false,
          scope: null,
          warning: "Skipped — library-only import.",
          reason: "library_only",
        });
        warnings.push(`"${item?.title || item?.key || "item"}": ${intent} skipped (library-only import).`);
      }
    }
  } else {
    for (const placement of placements) {
      push(resolvePlacement(placement?.intent, context));
    }
    // Safety net: an item with no resolvable placement still belongs in the
    // library so it is editable/visible (parking2 §12 step 8).
    if (resolvedScopes.length === 0) {
      push(resolvePlacement("verse.library", context));
    }
  }

  return {
    resolvedScopes,
    resolvedIntents,
    unresolvedIntents,
    warnings,
    importable: resolvedScopes.length > 0,
  };
}
