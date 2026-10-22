// PHASE control-plane/command-provider-architecture — Recipe provider registry.
//
// Before this phase `commandRegistry.js` hard-coded the recipe provider to
// `channelHubCommands` and only ran it when `ctx.recipeKey === "channel_hub"`.
// That left Hybrid Club (Hearth / Open Hours) owners with global + runtime
// commands only, even though the compiled manifest advertised a full owner
// control surface.
//
// This registry replaces that single gate with a key → provider map. Adding a
// future recipe is now "write a provider file + add one line here", never an
// edit to the core composition walk. Each provider has the same contract as
// `channelHubCommands.buildCommands(ctx)` → array of loose command objects that
// `commandNormalize.normalizeCommand` finishes.

import { buildCommands as channelHubCommands }     from "./channelHubCommands.js";
import { buildCommands as hearthCommands }         from "./hearthCommands.js";
import { buildCommands as openHoursCommands }      from "./openHoursCommands.js";
import { buildCommands as readerCommands }         from "./readerCommands.js";
import { buildCommands as showcaseCommands }       from "./showcaseCommands.js";
import { buildCommands as collectionAtlasCommands } from "./collectionAtlasCommands.js";
import { buildCommands as discoveryLoopCommands }   from "./discoveryLoopCommands.js";

// recipeKey → provider. Keys match the compiler's `manifest.recipe.key` /
// `manifest.runtime.commandPanel.recipeKey` values (see compiler.cjs).
export const RECIPE_COMMAND_PROVIDERS = Object.freeze({
  channel_hub:      channelHubCommands,
  hearth:           hearthCommands,
  open_hours:       openHoursCommands,
  reader:           readerCommands,
  showcase_wall:    showcaseCommands,
  collection_atlas: collectionAtlasCommands,
  discovery_loop:   discoveryLoopCommands,
});

// User-facing recipe names. Providers MUST use these (never the internal
// `aesthetic_club` template key, never the raw recipeKey slug) so command
// titles/subtitles read as product language. See the §13.7 identity contract.
export const RECIPE_LABELS = Object.freeze({
  channel_hub:      "Channel Hub",
  hearth:           "Hearth",
  open_hours:       "Open Hours",
  reader:           "Reader",
  showcase_wall:    "Showcase Wall",
  collection_atlas: "Collection Atlas",
  discovery_loop:   "Discovery Loop",
});

function normalizeKey(recipeKey) {
  return String(recipeKey || "").trim().toLowerCase();
}

// Returns the provider fn for a recipe key, or `null` when no recipe provider
// is registered (e.g. a recipe-less Verse or an unknown key). Callers treat
// `null` as "skip the recipe layer" — the rest of the provider chain still runs.
export function getRecipeCommandProvider(recipeKey) {
  const key = normalizeKey(recipeKey);
  if (!key) return null;
  return RECIPE_COMMAND_PROVIDERS[key] || null;
}

// Friendly name for a recipe key, falling back to the key itself so an
// unregistered recipe never crashes a label. Never returns `aesthetic_club`.
export function recipeUserFacingLabel(recipeKey) {
  const key = normalizeKey(recipeKey);
  if (!key) return "this Verse";
  return RECIPE_LABELS[key] || key;
}

// Completion authority is recipe policy, not panel presentation. The observed
// setup projection includes durable share completion and live content checks.
export function usesObservedSetupCompletion(recipeKey) {
  return normalizeKey(recipeKey) === 'reader';
}
