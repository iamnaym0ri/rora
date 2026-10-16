// Audited pre-recipe identities, not `!recipe_key`. See MAIN-B4 catalog inventory.
// Numeric ID + slug prevents new/malformed recipe rows being labelled legacy.
// A recipe instance/manifest always supersedes this historical mapping.
const legacy = new Map([
  [1, 'aesthetics'], [2, 'tech'], [3, 'anime'], [4, 'car'],
  [11, 'phase8-intimate-1775434347968'], [12, 'phase8-electric-1775434347968'],
  [13, 'phase8-public-1775434347968'], [14, 'phase8-multi-1775434347968'],
  [137, 'joshua-verse'], [138, 'grunge-v'], [139, 'music-verse'],
  [140, 'rora-verse'], [145, 'spiders'],
]);
export function catalogGeneration(row, recipeKey) {
  if (recipeKey) return 'recipe';
  return legacy.get(Number(row.verse_id)) === row.slug ? 'first_generation' : 'unknown';
}
