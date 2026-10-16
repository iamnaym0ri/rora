import { supabase } from '../../shared/db.js';
import { logger } from '../../shared/logger.js';
import { resolveProfilePicture } from '../contracts/profileDefaults.js';
import { canViewAtVisibility, getEffectiveProfileVisibilityMany } from '../contracts/profileVisibility.js';

const MAX_LIMIT = 50;
const CURSOR_AGE_MS = 15 * 60_000;
const invalid = code => Object.assign(new Error(code), { status: 400, code });
const validId = value => Number.isSafeInteger(Number(value)) && Number(value) > 0;

export function parseShareRecipientQuery(query = {}, userId, now = Date.now()) {
  const q = String(query.q ?? '').trim().replace(/^@+/, '').toLowerCase();
  if (q.length > 30) throw invalid('invalid_share_recipient_query');
  const limit = query.limit == null ? 20 : Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw invalid('invalid_share_recipient_limit');
  let cursor = null;
  if (query.cursor) {
    try {
      if (typeof query.cursor !== 'string' || query.cursor.length > 1024) throw Error();
      cursor = JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8'));
      if (cursor.v !== 1 || cursor.userId !== Number(userId) || cursor.q !== q || !validId(cursor.id)
        || !Number.isSafeInteger(cursor.count) || cursor.count < 0 || typeof cursor.username !== 'string'
        || cursor.username.length > 100 || !Number.isFinite(Date.parse(cursor.asOf))) throw Error();
      const age = now - Date.parse(cursor.asOf);
      if (age < -60_000 || age > CURSOR_AGE_MS) throw Error();
    } catch { throw invalid('invalid_share_recipient_cursor'); }
  }
  return { q, limit, asOf: cursor?.asOf || new Date(now).toISOString(), cursor };
}

// Decorate only the already-authorized page, never a whole Friends collection
// or the pagination sentinel. Main profile identity is separate from a Verse
// persona. The media gateway still rechecks byte authority on every delivery.
async function recipientPictures(page) {
  const ids = [...new Set(page.map(row => Number(row.user_id)).filter(validId))];
  const pictures = new Map();
  if (!ids.length) return pictures;
  try {
    const { data, error } = await supabase.from('user_profiles')
      .select('user_id, profile_picture, privacy_settings').in('user_id', ids);
    if (error) throw error;
    const profiles = new Map((data || []).map(row => [Number(row.user_id), row]));
    const visibility = await getEffectiveProfileVisibilityMany(ids, {
      legacyByUserId: new Map([...profiles].map(([id, row]) => [id, row.privacy_settings || {}])),
    });
    for (const id of ids) {
      const picture = profiles.get(id)?.profile_picture;
      // The RPC admitted mutual friends; profile visibility remains an
      // independent restriction. A failed privacy lookup stays closed.
      if (typeof picture !== 'string' || !picture.trim() || !canViewAtVisibility({
        visibility: visibility.get(id) || 'private', isFriend: true,
      })) continue;
      pictures.set(id, resolveProfilePicture(picture));
    }
  } catch (error) {
    logger.warn({ code: error?.code, context: 'feedShareRecipients.pictures' }, 'Share recipient pictures withheld');
  }
  return pictures;
}

/** Own-account read; the service-only RPC filters before limiting. No fallback
 * to a capped Friends page, unbounded downloads, or local guessed rankings. */
export async function getFeedShareRecipients(req, res) {
  const userId = Number(req.session?.user?.id || req.user?.id);
  if (!validId(userId)) return res.status(401).json({ code: 'unauthenticated' });
  try {
    const { q, limit, asOf, cursor } = parseShareRecipientQuery(req.query, userId);
    const { data, error } = await supabase.rpc('feed_share_recipients_v1', {
      p_user: userId, p_query: q, p_limit: limit + 1, p_as_of: asOf,
      p_after_count: cursor?.count ?? null, p_after_username: cursor?.username ?? null, p_after_id: cursor?.id ?? null,
    });
    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    const page = rows.slice(0, limit);
    const hasMore = rows.length > limit;
    const last = page.at(-1);
    const nextCursor = hasMore && last ? Buffer.from(JSON.stringify({ v: 1, userId, q, asOf,
      count: Number(last.sort_count), username: last.sort_username, id: Number(last.user_id) })).toString('base64url') : null;
    const pictures = await recipientPictures(page);
    res.set?.('Cache-Control', 'private, no-store');
    return res.json({ friends: page.map(row => ({ userId: Number(row.user_id), username: row.username,
      displayName: row.username, profilePicture: pictures.get(Number(row.user_id)) || null, shareCount: Number(row.share_count) })),
    hasMore, nextCursor, query: q, order: q ? 'username_id' : 'share_count_desc_username_id', asOf });
  } catch (error) {
    if (error?.status === 400) return res.status(400).json({ code: error.code });
    logger.warn({ code: error?.code, context: 'feedShareRecipients' }, 'Share recipients unavailable');
    res.set?.('Retry-After', '3');
    return res.status(503).json({ code: 'share_recipients_unavailable', error: 'Friends for sharing are temporarily unavailable.' });
  }
}
