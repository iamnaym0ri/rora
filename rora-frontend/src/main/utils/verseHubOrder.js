// Hub lists sort the complete eligible result before rendering a carousel or
// filtered shelf. Legacy unknown dates sort last; IDs make ties deterministic.
const key = value => String(value || '').trim().toLowerCase();
const id = row => Number(row.verseId ?? row.verse_id) || null;
const identity = row => id(row) != null && row.isPredefined !== true && row.is_predefined !== true
  ? `verse:${id(row)}` : key(row.verseType || row.verseKey || row.template_key || row.slug);
const time = value => Number.isFinite(Date.parse(value)) ? Date.parse(value) : -Infinity;

export function sortVerseHubRows(rows, options = {}) {
  const pinned = (options.pinnedVerses || []).map(key);
  const pinnedIds = (options.pinnedVerseIds || []).map(Number);
  const favourites = new Set([
    ...(options.favouriteVerses || []).map(key),
    ...(options.favouriteVerseIds || []).map(value => `verse:${Number(value)}`),
  ]);
  const pinRank = row => {
    const token = identity(row);
    const instance = token.startsWith('verse:');
    if ((Number(options.defaultVerseId) > 0 && id(row) === Number(options.defaultVerseId))
      || (!instance && token === key(options.defaultVerse) && !!token)) return 0;
    const idIndex = pinnedIds.indexOf(id(row));
    const index = idIndex >= 0 ? idIndex : !instance ? pinned.indexOf(token) : -1;
    if (index >= 0) return index + 1;
    // Preserve flags from the authoritative server, never pin all predefined rows.
    if (row.isDefault || row.is_default) return 0;
    if (row.isPinned || row.is_pinned) return 1 + pinned.length + pinnedIds.length;
    return Infinity;
  };
  const favourite = row => favourites.has(identity(row)) || favourites.has(`verse:${id(row)}`);
  const date = row => options.recency === 'joined'
    ? time(row.joinedAt ?? row.joined_at)
    : time(row.created_at ?? row.createdAt);
  const query = key(options.query);
  const matching = (rows || []).filter(row => !query || [row.title, row.name, row.showcaseTitle, row.slug, row.description, row.showcaseDescription].some(value => key(value).includes(query)));
  return [...new Map(matching.map(row => [identity(row), row])).values()].sort((a, b) => {
    const pa = pinRank(a), pb = pinRank(b);
    if (pa !== pb) return pa < pb ? -1 : 1;
    if (pa !== Infinity) return 0; // stable server order for otherwise tied system pins
    if (favourite(a) !== favourite(b)) return favourite(a) ? -1 : 1;
    const ta = date(a), tb = date(b);
    if (ta !== tb) return ta > tb ? -1 : 1;
    return identity(a).localeCompare(identity(b), 'en', { numeric: true });
  });
}
