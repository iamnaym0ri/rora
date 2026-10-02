import { collectSharedPostMedia } from "../contracts/sharedPostMedia.js";
import { supabase } from '../../shared/db.js';
import { canReadMainPost, mainPostAudience } from '../contracts/mainPostAudience.js';
import { filterPosts } from '../../moderationArch/moderationHooks.js';

// A Verse post with a numeric `verse_id` belongs to a row in `verses`; one
// with a name (`aesthetics`, `grunge`) belongs to a predefined, template-keyed
// Verse with no such row.
const NUMERIC_VERSE_ID = /^[1-9]\d{0,17}$/;

/**
 * Verse posts this viewer may reach through a Main route.
 *
 * These rows used to pass through untouched, on the assumption that a Verse
 * caller had already applied Verse authority. The Main routes that call this
 * helper (comments and their list, likes and their list, saves, DM shares,
 * reliable actions) never did, so any signed-in account could read the
 * comments and likers of a post inside an invite-only Verse, and comment on it,
 * by its id (8B profile-path trace, 2026-10-02). This applies the rule the
 * media authority already applies to the same posts' bytes
 * (`authorize_owned_media_v4`): an active Verse, and either public or the
 * viewer is its owner or an active member. Unlisted is not public there and is
 * not public here. It only ever REMOVES rows: public Verses and the
 * predefined, name-keyed ones are exactly as reachable as before.
 */
async function readableVersePosts(rows, viewerId, database) {
  if (!rows.length) return [];
  const numericIds = [...new Set(rows.map((row) => String(row.verse_id ?? "")).filter((id) => NUMERIC_VERSE_ID.test(id)))];
  if (!numericIds.length) return rows;
  const { data: verses, error } = await database.from('verses')
    .select('verse_id, owner_user_id, status, visibility').in('verse_id', numericIds.map(Number));
  if (error) throw error;
  const byId = new Map((verses || []).map((verse) => [String(verse.verse_id), verse]));
  const viewer = Number(viewerId);
  const membersOnly = numericIds.filter((id) => byId.has(id) && byId.get(id).visibility !== 'public');
  let memberOf = new Set();
  if (membersOnly.length && Number.isSafeInteger(viewer) && viewer > 0) {
    const { data: memberships, error: membershipError } = await database.from('verse_memberships')
      .select('verse_id').eq('user_id', viewer).eq('status', 'active').in('verse_id', membersOnly.map(Number));
    if (membershipError) throw membershipError;
    memberOf = new Set((memberships || []).map((row) => String(row.verse_id)));
  }
  return rows.filter((row) => {
    const id = String(row.verse_id ?? "");
    if (!NUMERIC_VERSE_ID.test(id)) return true;
    const verse = byId.get(id);
    if (!verse || String(verse.status || '').toLowerCase() !== 'active') return false;
    if (verse.visibility === 'public') return true;
    return Number(verse.owner_user_id) === viewer || memberOf.has(id);
  });
}

// Always reload the persisted source. Snapshots, client contentType flags and
// old share/save rows are not audience authority. No permission-result cache.
export async function visiblePostReferences(ids, viewerId, { database = supabase, moderate = filterPosts } = {}) {
  const keys = [...new Set(ids.map(Number).filter(id => Number.isSafeInteger(id) && id > 0))];
  const result = new Map();
  if (!keys.length) return result;
  const audience = await mainPostAudience(viewerId, database);
  for (let offset = 0; offset < keys.length; offset += 150) {
    const { data, error } = await database.from('rora_posts').select('*').in('id', keys.slice(offset, offset + 150));
    if (error) throw error;
    const rows = data || [];
    // Existing Verse callers retain their own authority. For Verse posts this
    // helper applies only the admission floor above, which can remove a row
    // and never adds one; it is not a second Verse authorization path.
    for (const row of await readableVersePosts(rows.filter(r => r.verse_type != null), viewerId, database)) {
      result.set(String(row.id), row);
    }
    const permitted = rows.filter(r => canReadMainPost(r, audience));
    for (const row of await moderate(permitted, viewerId)) {
      if (row._moderation?.moderationState && row._moderation.moderationState !== 'visible') continue;
      result.set(String(row.id), row);
    }
  }
  return result;
}

export async function accessiblePostReference(id, viewerId) {
  return (await visiblePostReferences([id], viewerId)).get(String(Number(id))) || null;
}

export async function filterPostReferences(items, viewerId, getPostId) {
  const ids = items.map(getPostId).filter(Boolean);
  const visible = await visiblePostReferences(ids, viewerId);
  return items.filter(item => !getPostId(item) || visible.has(String(Number(getPostId(item)))));
}

const POST_TYPES = new Set(['post', 'tweet', 'main_post', 'main_tweet', 'verse_post', 'verse-post', 'verse_media']);
export function savedPostId(row) {
  return POST_TYPES.has(row.content_type) ? Number(row.content_id) || -1 : null;
}
export function sharedPostId(message) {
  const ref = message?.meta?.sharedContent;
  return ref && (ref.source === 'main' || POST_TYPES.has(ref.contentType)) ? Number(ref.contentId) || -1 : null;
}

// Historical DM cards carry copied post bodies. Re-resolve Main cards on every
// read, including thread previews; never return their old snapshot after an
// audience/moderation/deletion change. The message itself remains in history.
export async function refreshSharedPostMessages(messages, viewerId) {
  const visible = await visiblePostReferences(messages.map(sharedPostId).filter(Boolean), viewerId);
  return messages.map(message => {
    const id = sharedPostId(message);
    if (!id) return message;
    const row = visible.get(String(id));
    if (row?.verse_type != null) return message;
    if (!row) return { ...message, body: 'Shared content is unavailable.', attachments: [],
      meta: { type: 'shared_content', sharedContent: { contentId: String(id), contentType: 'post', unavailable: true } } };
    return { ...message, body: 'Shared a post with you.', attachments: [], meta: {
      type: 'shared_content', sharedContent: { contentId: String(row.id), contentType: 'post', source: 'main',
        postType: row.post_type, authorUserId: row.user_id, text: row.text_content || row.media?.caption || null,
        media: collectSharedPostMedia(row.media), likeCount: row.like_count || 0, commentCount: row.comment_count || 0,
        navTarget: { surface: 'post', params: { postId: row.id } } },
    } };
  });
}
