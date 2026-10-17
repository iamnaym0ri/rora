import { sortCompleteVerseCollection } from './verseCollectionOrder.js';

const clean = value => String(value || '').trim().toLowerCase();
// Only C-10.1 complete /hub and /mine collections enter this adapter. Flags and
// timestamps on projected rows outrank cached settings, including explicit false/null.
export function sortVerseHubRows(rows, options = {}) {
  const ids = new Set((options.favouriteVerseIds || []).map(Number));
  const keys = new Set((options.favouriteVerses || []).map(clean));
  const dates = options.favouriteVerseTimestamps || {};
  const normalized = (rows || []).map(row => {
    const verseId = Number(row.verseId ?? row.verse_id) || null;
    const key = clean(row.templateKey || row.verseType || row.verseKey || row.template_key || row.slug);
    const predefined = row.isPredefined === true || row.is_predefined === true;
    const token = predefined ? `predefined:${key}` : `verse:${verseId}`;
    const numericFavourite = ids.has(verseId);
    return { row, verseId, identity: verseId ? `verse:${verseId}` : token, preferenceToken: token,
      name: row.name || row.title || row.slug || options.titleOf?.(row) || '',
      isDefault: typeof row.isDefault === 'boolean' ? row.isDefault : typeof row.is_default === 'boolean' ? row.is_default
        : Number(options.defaultVerseId) > 0 ? verseId === Number(options.defaultVerseId) : predefined && clean(options.defaultVerse) === key,
      isFavourite: typeof row.isFavourite === 'boolean' ? row.isFavourite : typeof row.is_favourite === 'boolean' ? row.is_favourite
        : numericFavourite || predefined && keys.has(key),
      favouritedAt: Object.hasOwn(row, 'favouritedAt') ? row.favouritedAt
        : numericFavourite ? dates[`verse:${verseId}`] : dates[token] ?? (predefined ? dates[key] : null),
    };
  });
  const query = clean(options.query);
  return sortCompleteVerseCollection(normalized, { complete: true, collection: options.collection || 'joined', locale: 'en' })
    .map(item => item.row)
    .filter(row => !query || [row.title, row.name, row.showcaseTitle, row.slug, row.description, row.showcaseDescription].some(value => clean(value).includes(query)));
}
