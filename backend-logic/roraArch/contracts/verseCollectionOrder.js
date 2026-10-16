// Full-collection ordering for Main Joined/Owned. Names never identify a Verse.
const names = new Intl.Collator('en', { sensitivity: 'base', numeric: false });
const clean = value => String(value || '').trim().toLowerCase();
export function versePreferenceToken(row) {
  const id = Number(row.verseId ?? row.verse_id);
  if (row.isPredefined !== true && row.is_predefined !== true && Number.isSafeInteger(id) && id > 0) return `verse:${id}`;
  return `predefined:${clean(row.templateKey || row.verseType || row.verseKey || row.template_key || row.slug)}`;
}
export function compareVerseNames(a, b) {
  return names.compare(String(a.name || a.title || a.slug || ''), String(b.name || b.title || b.slug || ''))
    || (Number(a.verseId ?? a.verse_id) || 0) - (Number(b.verseId ?? b.verse_id) || 0)
    || versePreferenceToken(a).localeCompare(versePreferenceToken(b), 'en');
}
export function orderVerseCollection(rows, settings = {}, { owned = false } = {}) {
  const prefs = settings.verses || settings;
  const ids = new Set((prefs.favouriteVerseIds || []).map(Number));
  const keys = new Set((prefs.favouriteVerses || []).map(clean));
  const times = prefs.favouriteVerseTimestamps || {};
  const defaultId = Number(prefs.defaultVerseId);
  const seen = new Set();
  return rows.filter(row => {
    const key = row.verseId ?? row.verse_id ?? versePreferenceToken(row);
    if (seen.has(String(key))) return false;
    seen.add(String(key)); return true;
  }).map(row => {
    const token = versePreferenceToken(row);
    const id = Number(row.verseId ?? row.verse_id);
    const predefined = token.startsWith('predefined:');
    const key = token.slice('predefined:'.length);
    const numericFavourite = ids.has(id);
    const isFavourite = numericFavourite || (predefined && keys.has(key));
    const raw = numericFavourite ? times[`verse:${id}`] : times[token] ?? (predefined ? times[key] : null);
    const time = typeof raw === 'string' ? Date.parse(raw) : NaN;
    return { ...row, isDefault: !owned && (defaultId > 0 ? id === defaultId : predefined && clean(prefs.defaultVerse) === key),
      isFavourite, favouritedAt: isFavourite && Number.isFinite(time) ? new Date(time).toISOString() : null };
  }).sort((a, b) => {
    const bucket = row => row.isDefault && !owned ? 0 : row.isFavourite ? 1 : 2;
    const priority = bucket(a) - bucket(b);
    if (priority) return priority;
    if (a.isFavourite && b.isFavourite) {
      // Unknown legacy dates form a deterministic trailing alphabetical group.
      const at = a.favouritedAt ? Date.parse(a.favouritedAt) : Infinity;
      const bt = b.favouritedAt ? Date.parse(b.favouritedAt) : Infinity;
      if (at !== bt) return at < bt ? -1 : 1;
    }
    return compareVerseNames(a, b);
  });
}
