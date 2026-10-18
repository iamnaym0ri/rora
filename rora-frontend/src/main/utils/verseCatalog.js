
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
    || data.verses.some(row => !Number.isSafeInteger(Number(row.verse_id)) || Number(row.verse_id) <= 0 || !row.slug
      || !['predefined', 'public', 'invite_only'].includes(row.catalog_section)
      || row.library_section != null && !['predefined', 'public', 'invite_only', 'first_generation'].includes(row.library_section)
      || !['public', 'link', 'invite_only'].includes(row.join_mode))) {
    throw new Error('The Verse library could not be loaded completely. Try again.');
  }
  return { rows: data.verses, nextOffset: data.nextOffset, total: data.total };
}

export function mergeCatalogRows(previous, incoming) {
  const rows = new Map(previous.map(row => [String(row.verse_id), row]));
  for (const row of incoming) rows.set(String(row.verse_id), row);
  return [...rows.values()];
}

// C-11.1 separates shelf placement from admission. Stored visibility and
// generation never override these fields. Link/unknown admission uses preview.
export const catalogAccessSection = row => row?.catalog_section;
export const catalogInviteOnly = row => row?.join_mode === 'invite_only';
export const catalogCanSelfJoin = row => row?.join_mode === 'public';

export function buildDiscoverShelves(rows = []) {
  const section = row => row.library_section || (row.catalog_section === 'predefined' ? 'predefined'
    : row.catalog_generation === 'first_generation' ? 'first_generation' : row.catalog_section);
  return [
    ['predefined', 'Predefined'], ['public', 'Public'],
    ['invite_only', 'Invite-only'], ['first_generation', 'First generation'],
  ].map(([key, label]) => ({ key: key === 'public' ? 'public-verses' : key.replaceAll('_', '-'), label, rows: rows.filter(row => section(row) === key)
    .sort((a, b) => String(a.display_name || a.name || a.slug).localeCompare(String(b.display_name || b.name || b.slug), 'en', { sensitivity: 'base', numeric: true }) || Number(a.verse_id) - Number(b.verse_id))
  })).filter(shelf => shelf.rows.length);
}

export const catalogIdentityLabel = row => `${row.slug} · #${row.verse_id}`;
