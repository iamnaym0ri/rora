// User-facing recipe names. Providers MUST use these (never the internal
// `aesthetic_club` template key, never the raw recipeKey slug) so command
// titles/subtitles read as product language. See the §13.7 identity contract.
// Release 2.2.19k: kept in this light module (re-exported by the provider
// registry) so a card can name a Verse's kind without loading every command
// provider. A link preview showed the raw "showcase_wall" before.
export const RECIPE_LABELS = Object.freeze({
  channel_hub:      "Channel Hub",
  hearth:           "Hearth",
  open_hours:       "Open Hours",
  reader:           "Reader",
  showcase_wall:    "Showcase Wall",
  collection_atlas: "Collection Atlas",
  discovery_loop:   "Discovery Loop",
});

export function normalizeRecipeKey(recipeKey) {
  return String(recipeKey || "").trim().toLowerCase();
}

// Friendly name for a recipe key, falling back to the key itself so an
// unregistered recipe never crashes a label. Never returns `aesthetic_club`.
export function recipeUserFacingLabel(recipeKey) {
  const key = normalizeRecipeKey(recipeKey);
  if (!key) return "this Verse";
  return RECIPE_LABELS[key] || key;
}

// A Verse's kind for a card chip: the registered name, else the key in words
// ("aesthetic_club" -> "Aesthetic"), never a raw slug.
export function verseKindLabel(recipeKey, templateKey) {
  const key = normalizeRecipeKey(recipeKey) || normalizeRecipeKey(templateKey);
  if (!key) return "";
  if (RECIPE_LABELS[key]) return RECIPE_LABELS[key];
  if (/^aesthetics?(?:[_-]club)?$/.test(key)) return "Aesthetic";
  return key.split(/[_\-\s]+/).filter(Boolean).map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");
}
