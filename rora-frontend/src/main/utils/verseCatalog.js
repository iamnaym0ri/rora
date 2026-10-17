import { RECIPE_LABELS, recipeUserFacingLabel } from '../../commands/providers/recipeProviderRegistry.js';

export function catalogQuery(search = '', filter = '') {
  const q = String(search).trim().slice(0, 64);
  const value = String(filter).trim();
  return { ...(q ? { q } : {}), ...(value.startsWith('recipe:') ? { recipe_key: value.slice(7) }
    : value.startsWith('section:') ? { section: value.slice(8) } : value ? { template_key: value } : {}) };
}

// C-11.1 is a live catalog. Validate cursor progress, merge by exact ID and
// never turn an old-server response or dependency failure into an empty success.
export function catalogPage(data, offset) {
  if (data?.catalogVersion !== 1 || !Array.isArray(data.verses) || data.offset !== offset
    || !Number.isSafeInteger(data.total) || data.total < 0
    || !(data.nextOffset === null || Number.isSafeInteger(data.nextOffset) && data.nextOffset > offset)
    || data.verses.some(row => !Number.isSafeInteger(Number(row.verse_id)) || Number(row.verse_id) <= 0 || !row.slug)) {
    throw new Error('The Verse library could not be loaded completely. Try again.');
  }
  return { rows: data.verses, nextOffset: data.nextOffset, total: data.total };
}

export function mergeCatalogRows(previous, incoming) {
  const rows = new Map(previous.map(row => [String(row.verse_id), row]));
  for (const row of incoming) rows.set(String(row.verse_id), row);
  return [...rows.values()];
}

// Owner section 11 decision: legacy generation is explicit metadata, never
// inferred from a missing recipe. Unlisted changes catalog placement only.
export const isFirstGeneration = row => (row?.catalog_generation || row?.catalogGeneration) === 'first_generation';
export const catalogAccessSection = row => isFirstGeneration(row) || row?.visibility === 'invite_only' ? 'invite_only'
  : ['public', 'unlisted'].includes(row?.visibility) ? 'public' : null;
export const catalogInviteOnly = row => catalogAccessSection(row) === 'invite_only';

export function buildDiscoverShelves(rows = []) {
  const recipes = new Set([...Object.keys(RECIPE_LABELS), ...rows.map(row => row.recipe_key).filter(Boolean)]);
  return [
    ...[...recipes].map(recipe => ({ key: `recipe-${recipe.replaceAll('_', '-')}`, label: `${recipeUserFacingLabel(recipe)} Verses`, rows: rows.filter(row => row.recipe_key === recipe) })),
    { key: 'public-verses', label: 'Public Verses', rows: rows.filter(row => catalogAccessSection(row) === 'public') },
    { key: 'invite-only', label: 'Invite-only Verses', rows: rows.filter(row => catalogAccessSection(row) === 'invite_only') },
    { key: 'first-generation', label: 'First generation verses', rows: rows.filter(row => row.catalog_generation === 'first_generation') },
  ].filter(shelf => shelf.rows.length);
}

export const catalogIdentityLabel = row => `${row.slug} · #${row.verse_id}`;
