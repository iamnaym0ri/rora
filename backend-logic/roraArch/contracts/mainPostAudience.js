import { supabase } from '../../shared/db.js';

// Main request vocabulary is public/friends/private. The persisted post CHECK
// uses followers, whose existing media authority requires mutual friendship.
// Preserve the request contract by translating only at Main's write boundary.
// Null remains a historical public fallback; current schema is NOT NULL.
export const persistedMainVisibility = value => value === 'friends' ? 'followers' : (value || 'public');
export function mainPostVisibility(value) {
  return value == null ? 'public' : String(value);
}
export function canReadMainPost(row, { viewerId = null, friendAuthorIds = new Set() } = {}) {
  if (!row || row.verse_type != null) return false;
  const owner = Number(row.user_id);
  if (viewerId && owner === Number(viewerId)) return true;
  const visibility = mainPostVisibility(row.visibility);
  return visibility === 'public' || (['friends', 'followers'].includes(visibility) && friendAuthorIds.has(owner));
}

export async function mainPostAudience(viewerId, database = supabase) {
  const id = Number(viewerId);
  if (!Number.isSafeInteger(id) || id <= 0) return { viewerId: null, friendAuthorIds: new Set() };
  const [incoming, outgoing] = await Promise.all([
    database.from('friends').select('user_id').eq('friend_id', id),
    database.from('friends').select('friend_id').eq('user_id', id),
  ]);
  if (incoming.error) throw incoming.error;
  if (outgoing.error) throw outgoing.error;
  const accepted = new Set((outgoing.data || []).map(r => Number(r.friend_id)));
  return { viewerId: id, friendAuthorIds: new Set((incoming.data || []).map(r => Number(r.user_id))
    .filter(n => Number.isSafeInteger(n) && n > 0 && accepted.has(n))) };
}

// Apply BEFORE limit/count/cursor derivation. All interpolated IDs originate
// from authenticated identity or database rows and are validated integers.
export function restrictMainPostQuery(query, audience, { includeVerse = false } = {}) {
  const terms = ['visibility.eq.public', 'visibility.is.null'];
  if (audience.viewerId) terms.push(`user_id.eq.${audience.viewerId}`);
  const friends = [...audience.friendAuthorIds];
  if (friends.length) terms.push(`and(visibility.in.(friends,followers),user_id.in.(${friends.join(',')}))`);
  return includeVerse
    ? query.or(`verse_type.not.is.null,and(verse_type.is.null,or(${terms.join(',')}))`)
    : query.is('verse_type', null).or(terms.join(','));
}
