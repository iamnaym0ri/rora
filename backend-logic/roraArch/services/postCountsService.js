// W-04: fresh, reader-scoped counts. No cache, bodies, media URLs or mutations.
import { supabase } from '../../shared/db.js';
import { logger } from '../../shared/logger.js';
import { visiblePostReferences } from './mainPostAccess.js';
import { filterContentList } from '../../moderationArch/moderation/readFilter.js';
import { buildEngagement, verseOffersShare } from './postEngagement.js';

const MAX_IDS = 50;
const invalid = () => Object.assign(new Error('Invalid post IDs'), { status: 400, code: 'invalid_post_ids' });
export function parsePostCountIds(value) {
  if (typeof value !== 'string' || value.length > MAX_IDS * 17) throw invalid();
  const ids = value.split(',');
  if (!ids.length || ids.length > MAX_IDS || new Set(ids).size !== ids.length
    || ids.some(id => !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)))) throw invalid();
  return ids;
}

const strictModeration = (items, viewerUserId) => filterContentList(items, {
  subjectType: 'post', viewerUserId, failOnUnavailable: true,
});
const unavailable = () => Object.assign(new Error('Counts unavailable'), { code: 'post_counts_unavailable' });
function count(value) {
  if (!(typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value)))) throw unavailable();
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) throw unavailable();
  return n;
}

export function makePostCountsService({ database = supabase, visible = visiblePostReferences,
  moderate = strictModeration, now = () => new Date() } = {}) {
  async function read(postIds, userId, eligibility = null) {
    const ids = parsePostCountIds(Array.isArray(postIds) ? postIds.join(',') : postIds);
    if (!Number.isSafeInteger(Number(userId)) || Number(userId) <= 0) throw unavailable();
    const options = { database, moderate, eligibility, accessOnly: true };
    const allowed = await visible(ids, userId, options);
    const keys = ids.filter(id => allowed.has(id));
    const measuredAt = now().toISOString();
    const counts = new Map();
    if (keys.length) {
      // 2.2.19k S1.1: the one engagement read; 2.2.19n S6/S7 (migration 66) v2 first (comments with their visible
      // replies, viewerViewed), then migration 60's v1, then migration 36's read.
      let { data, error } = await database.rpc('post_engagement_v2', { p_viewer: Number(userId), p_ids: keys });
      if (error) ({ data, error } = await database.rpc('post_engagement_v1', { p_viewer: Number(userId), p_ids: keys }));
      if (error) ({ data, error } = await database.rpc('post_counts_for_reader_v1', { p_viewer: Number(userId), p_ids: keys }));
      if (error || !Array.isArray(data)) throw unavailable();
      // Only migration 60's rows carry views and saves; migration 36's keep the 2.2.19j shape.
      const engagementRead = data.length > 0 && data.every(row => row && 'view_count' in row && 'save_count' in row);
      const verseIds = [...new Set(keys.map(id => Number(allowed.get(id)?.verse_id)).filter(id => Number.isSafeInteger(id) && id > 0))];
      let verses = new Map();
      if (engagementRead && verseIds.length && typeof database.from === 'function') {
        try {
          const { data: verseRows } = await database.from('verses')
            .select('verse_id, visibility, is_predefined, key:compiled_payload->manifest->recipe->>key').in('verse_id', verseIds);
          verses = new Map((verseRows || []).map(row => [Number(row.verse_id), row]));
        } catch { verses = new Map(); }
      }
      for (const row of data) {
        const id = String(row.post_id);
        if (!keys.includes(id) || counts.has(id)) throw unavailable();
        const entry = { postId: id, likeCount: count(row.like_count), commentCount: count(row.comment_count),
          shareCount: count(row.share_count), measuredAt };
        if (engagementRead) {
          const post = allowed.get(id) || {};
          const verse = verses.get(Number(post.verse_id)) || null;
          const engagement = buildEngagement(post, row, { shareable: verseOffersShare(verse, verse?.key || null) });
          Object.assign(entry, { viewCount: count(row.view_count), saveCount: count(row.save_count),
            likedByMe: row.liked_by_me === true, savedByMe: row.saved_by_me === true,
            ...(typeof row.viewed_by_me === 'boolean' ? { viewerViewed: row.viewed_by_me } : {}), engagement });
        }
        counts.set(id, entry);
      }
      // Access may have been revoked while the aggregate ran. Never serve a
      // previous permission decision as current. This does not cache authority.
      const current = await visible(keys, userId, options);
      for (const id of counts.keys()) if (!current.has(id)) counts.delete(id);
    }
    return { items: ids.map(postId => ({ postId, counts: counts.get(postId) || null })), measuredAt };
  }

  async function get(req, res) {
    res.set('Cache-Control', 'private, no-store');
    let ids;
    try { ids = parsePostCountIds(req.query.postIds); }
    catch { return res.status(400).json({ code: 'invalid_post_ids' }); }
    const userId = req.session?.user?.id;
    if (!Number.isSafeInteger(Number(userId)) || Number(userId) <= 0) return res.status(401).json({ code: 'unauthorized' });
    try { return res.json(await read(ids, userId, req.viewerEligibility)); }
    catch (error) {
      logger.warn({ code: error?.code, context: 'postCounts.read' }, 'Post counts unavailable');
      return res.status(503).json({ code: 'post_counts_unavailable' });
    }
  }
  return { read, get };
}

export const postCounts = makePostCountsService();
