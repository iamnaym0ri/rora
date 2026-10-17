// C-10.1 full-collection order. The route adapter supplies the normalized
// view model; never sort an individual transport page.
// identity must be canonical (for example verse:219), not a display name.
export function buildVerseCollectionComparator({ collection = 'joined', locale = 'en' } = {}) {
  if (!['joined', 'owned'].includes(collection)) throw new Error('Unknown Verse collection');
  const names = new Intl.Collator(locale, { usage: 'sort', sensitivity: 'base', numeric: false });
  const timestamp = row => {
    const value = row.favouritedAt;
    if (value == null || value === '') return Infinity;
    const time = typeof value === 'number' ? value : Date.parse(value);
    return Number.isFinite(time) ? time : Infinity;
  };
  const rank = row => collection === 'joined' && row.isDefault === true ? 0 : row.isFavourite === true ? 1 : 2;
  return (left, right) => {
    const priority = rank(left) - rank(right);
    if (priority) return priority;
    if (left.isFavourite === true && right.isFavourite === true) {
      const a = timestamp(left), b = timestamp(right);
      // Known chronology first; legacy undated favourites use name/identity.
      // Pairwise fallback against a dated row would make ordering non-transitive.
      if (a !== b) return a < b ? -1 : 1;
    }
    const title = names.compare(String(left.name || ''), String(right.name || ''));
    if (title) return title;
    const id = row => Number(row.verseId ?? /^verse:(\d+)$/.exec(row.identity)?.[1]) || 0;
    return id(left) - id(right) || String(left.preferenceToken || left.identity).localeCompare(String(right.preferenceToken || right.identity), 'en');
  };
}

export function sortCompleteVerseCollection(rows, { complete = false, ...options } = {}) {
  if (complete !== true) throw new Error('Verse ordering requires a complete collection');
  const unique = new Map();
  for (const row of rows) {
    if (typeof row?.identity !== 'string' || !row.identity.trim()) throw new Error('Canonical Verse identity required');
    if (!unique.has(row.identity)) unique.set(row.identity, row);
  }
  return [...unique.values()].sort(buildVerseCollectionComparator(options));
}
