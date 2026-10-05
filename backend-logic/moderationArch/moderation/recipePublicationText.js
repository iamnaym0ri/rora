/** Public, author-written recipe prose. Never walk arbitrary metadata: recipe,
 * layout, resource identities and source/configuration code are not prose.
 * Keep the ordered Python mirror in post_source_revision in sync; cross-runtime
 * tests bind the worker's verdict to precisely these persisted fields.
 */
export const RECIPE_PUBLIC_TEXT_FIELDS = Object.freeze({
  reader: ["title", "excerpt", "topic", "sourceLabel"],
  collectionAtlas: ["title", "note", "sectionLabel", "tags", "sourceLabel", "sourceUrl", "credit"],
  discoveryLoop: ["title", "caption", "promptLabel", "dropLabel", "tags", "moodTags", "interestTags", "sourceLabel", "sourceUrl", "credit"],
  showcase: ["title", "statement", "medium", "year", "series", "credits", "client", "location", "dimensions", "processNote"],
});

export function recipePublicationText(metadata) {
  // The shipped Aesthetics composer also accepts freeform display tags.
  const out = Array.isArray(metadata?.vibeTags)
    ? metadata.vibeTags.filter((value) => typeof value === "string" && value)
    : [];
  for (const [namespace, fields] of Object.entries(RECIPE_PUBLIC_TEXT_FIELDS)) {
    const recipe = metadata?.[namespace];
    if (!recipe || typeof recipe !== "object" || Array.isArray(recipe)) continue;
    for (const key of fields) {
      const values = Array.isArray(recipe[key]) ? recipe[key] : [recipe[key]];
      for (const value of values) {
        if (typeof value === "string" && value) out.push(value);
      }
    }
  }
  return out;
}
