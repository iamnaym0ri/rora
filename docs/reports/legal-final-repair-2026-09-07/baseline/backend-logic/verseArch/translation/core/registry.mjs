// Translation Layer V2 — the recipe adapter registry.
//
// The one place that knows which recipes are generatable. Core reaches for an
// adapter through here and never by name; a route, a planner or a resolver that
// spelled a recipe id would be the exact leak `translationCoreIsolation` exists
// to catch.
//
// This file is the SINGLE sanctioned exception to "core names no recipe": it is
// the registry, and a registry that cannot name its entries is a list of
// nothing. It names them by IMPORT only — no recipe identifier is written as a
// literal, no bound is restated, no step ordering is decided here.

import readerAdapter from "../recipes/reader/index.mjs";
import showcaseAdapter from "../recipes/showcase/index.mjs";
import channelHubAdapter from "../recipes/channelHub/index.mjs";

const ADAPTERS = Object.freeze([readerAdapter, showcaseAdapter, channelHubAdapter]);

const REQUIRED_ADAPTER_SHAPE = Object.freeze([
  "id", "templateKey", "label", "classification",
  "buildChoiceSpace", "catalogDefaults", "buildBuilderConfig",
  "promptCopy", "steps", "summarize",
]);

for (const adapter of ADAPTERS) {
  for (const key of REQUIRED_ADAPTER_SHAPE) {
    if (adapter[key] === undefined) {
      throw new Error(`translation registry: adapter ${adapter?.id || "(unnamed)"} is missing "${key}"`);
    }
  }
}

const BY_ID = new Map(ADAPTERS.map((adapter) => [adapter.id, adapter]));

export function listAdapters() {
  return ADAPTERS;
}

export function adapterFor(recipeId) {
  return BY_ID.get(String(recipeId || "")) || null;
}

export function recipeIds() {
  return ADAPTERS.map((adapter) => adapter.id);
}

/**
 * The closed menu the recipe classifier chooses from.
 *
 * Built from each adapter's own `classification` block, so adding a fourth
 * recipe widens the classifier with no edit here — the same property the choice
 * space has within a recipe.
 */
export function serializeRecipeMenuForPrompt() {
  const lines = ["RECIPES — choose exactly one `recipeId`:"];
  for (const adapter of ADAPTERS) {
    lines.push("", `  ${adapter.id}`);
    lines.push(`    "${adapter.label}" — ${adapter.classification.summary}`);
    for (const line of adapter.classification.suitedTo) lines.push(`      suits: ${line}`);
    for (const line of adapter.classification.notSuitedTo) lines.push(`      not:   ${line}`);
  }
  return lines.join("\n");
}
