// Owner-log contract verse-post-outcome-log-2026-11-08.3. Display the server's
// generic summary; never derive an outcome from transport or moderation detail.
export async function readVersePostOutcomes(http, verseId, cursor, signal) {
  const { data } = await http.get(`/verses/${encodeURIComponent(String(verseId))}/admin/audit`, {
    params: { kind: 'post_outcomes', limit: 25, ...(cursor ? { cursor } : {}) }, signal, roraLocalVerseRead: true,
  });
  const audit = data?.audit;
  if (audit?.available !== true || !Array.isArray(audit.entries)
    || !(audit.nextCursor === null || typeof audit.nextCursor === 'string' && audit.nextCursor.length > 0)
    || audit.entries.some(row => typeof row?.id !== 'string' || !row.id || typeof row.summary !== 'string')
    || cursor && audit.nextCursor === cursor) throw Error('Post activity could not be loaded.');
  return audit;
}

export function appendVersePostOutcomes(entries, page) {
  const known = new Set(entries.map(row => row.id));
  return [...entries, ...page.filter(row => {
    if (known.has(row.id)) return false;
    known.add(row.id); return true;
  })];
}
