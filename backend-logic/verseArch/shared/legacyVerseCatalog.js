// Audited pre-recipe identities, not `!recipe_key`. See MAIN-B4 catalog inventory.
// Immutable audited IDs preserve generation across renames. Slugs pin data-proposal preflight.
// A recipe instance/manifest always supersedes this historical mapping.
export const FIRST_GENERATION_VERSES = Object.freeze([
  [1, 'aesthetics'], [2, 'tech'], [3, 'anime'], [4, 'car'],
  [11, 'phase8-intimate-1775434347968'], [12, 'phase8-electric-1775434347968'],
  [13, 'phase8-public-1775434347968'], [14, 'phase8-multi-1775434347968'],
  [137, 'joshua-verse'], [138, 'grunge-v'], [139, 'music-verse'],
  [140, 'rora-verse'], [145, 'spiders'],
].map(([verseId, slug]) => Object.freeze({ verseId, slug })));
const legacy = new Map(FIRST_GENERATION_VERSES.map(row => [row.verseId, row.slug]));
export function catalogGeneration(row, recipeKey) {
  if (recipeKey) return 'recipe';
  return legacy.has(Number(row.verse_id)) ? 'first_generation' : 'unknown';
}

// Owner decision 2026-10-17: formerly unlisted Verses are listed with catalog
// identification metadata only (name, recipe, banner/hero, section). The
// operator's data change moves 139 from unlisted to invite_only for admission;
// that must not widen its catalog presentation, so 139 stays narrow by identity.
const CATALOG_ONLY_VERSE_IDS = new Set([139]);
export function catalogOnlyListing(row) {
  return !['public', 'invite_only'].includes(row?.visibility) || CATALOG_ONLY_VERSE_IDS.has(Number(row?.verse_id));
}
