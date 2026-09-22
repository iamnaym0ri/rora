import { collectSharedPostMedia } from "../contracts/sharedPostMedia.js";
import { supabase } from '../../shared/db.js';
import { canReadMainPost, mainPostAudience } from '../contracts/mainPostAudience.js';
import { filterPosts } from '../../moderationArch/moderationHooks.js';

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
    // Existing Verse callers retain their own authority. This helper only
    // tightens Main posts; it must not become a new Verse authorization path.
    for (const row of rows.filter(r => r.verse_type != null)) result.set(String(row.id), row);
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
