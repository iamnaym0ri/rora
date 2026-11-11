import { buildDiscoverShelves } from '../main/utils/verseCatalog.js';

// Presentation only: keep server admission, membership and IDs unchanged.
// Aesthetic is live, so its server shelf differs from the three future core
// Verses. Collect all four platform Verses in one desktop shelf.
export function desktopLibraryShelves(rows, shelves) {
  const predefined = rows.filter(row => row.library_section === 'predefined' || row.library_shelves?.includes('predefined')
    || (Number(row.verse_id) === 1 && ['aesthetic', 'aesthetics'].includes(row.slug)));
  const ids = new Set(predefined.map(row => String(row.verse_id)));
  const rest = buildDiscoverShelves(rows, shelves).map(shelf => ({
    ...shelf, rows: shelf.rows.filter(row => !ids.has(String(row.verse_id))),
  })).filter(shelf => shelf.rows.length);
  predefined.sort((a, b) => String(a.display_name || a.name || a.slug).localeCompare(String(b.display_name || b.name || b.slug)));
  return predefined.length ? [{ key: 'desktop-predefined', label: 'Predefined Verses', rows: predefined }, ...rest] : rest;
}
