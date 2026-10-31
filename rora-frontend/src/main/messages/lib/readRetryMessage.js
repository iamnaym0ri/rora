import { buildCursor } from './cursorUtils.js';

const ID = /^[1-9][0-9]{0,18}$/;
const STAMP = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}(?::?\d{2})?)$/;
const key = row => {
  const stamp = row?.createdAt || row?.created_at;
  if (typeof row?.id === 'number' && !Number.isSafeInteger(row.id)) return null;
  if (!ID.test(String(row?.id)) || !STAMP.test(String(stamp)) || !Number.isFinite(Date.parse(stamp))) return null;
  // Preserve sub-millisecond precision when choosing a loaded history anchor.
  const fraction = /\.(\d{1,6})/.exec(stamp)?.[1] || '';
  return { stamp, micros: BigInt(Date.parse(stamp)) * 1000n + BigInt(fraction.padEnd(6, '0').slice(3)), id: BigInt(row.id) };
};
const compare = (a, b) => a.micros === b.micros ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.micros < b.micros ? -1 : 1;

// A cached failed row is only a locator, never permission to resend. Re-read
// it from the same authorized thread. For older rows, jump from the nearest
// newer *loaded* row's history key; never synthesize a delivery/since cursor.
// Bound both page count and each request. Missing/changed rows stay unsent.
export async function readRetryMessage({ http, threadId, message, history = [], current }) {
  const target = key(message);
  if (!current() || !ID.test(String(threadId)) || typeof threadId === 'number' && !Number.isSafeInteger(threadId) || !target) return null;
  const candidates = history.filter(row => String(row?.threadId || row?.thread_id) === String(threadId))
    .map(key).filter(value => value && compare(value, target) > 0).sort(compare);
  const anchor = candidates[0];
  let before = null;
  const seen = new Set();
  for (let page = 0; page < 4; page++) {
    if (!current()) return null;
    const response = await http.get(`/rora/main/messages/threads/${threadId}`, {
      params: { limit: 200, ...(before ? { before } : {}) },
      timeout: 15000, headers: { 'Cache-Control': 'no-store' },
    });
    if (!current()) return null;
    const rows = response.data?.messages;
    if (!Array.isArray(rows)) return null;
    const found = rows.find(row => String(row?.id) === String(message.id));
    if (found) return String(found.threadId || found.thread_id) === String(threadId) ? found : null;
    // Start near the already displayed old message, rather than walking all
    // intervening history. Later pages consume the server's cursor verbatim.
    const pagination = response.data?.pagination;
    const next = page === 0 && anchor ? buildCursor(anchor.stamp, anchor.id.toString())
      : pagination?.hasMore === true && pagination.nextBefore;
    if (typeof next !== 'string' || !next || next.length > 256 || seen.has(next)) return null;
    seen.add(next); before = next;
  }
  return null;
}
