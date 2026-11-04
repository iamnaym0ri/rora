// W-04: fresh, reader-scoped counts. No cache, bodies, media URLs or mutations.
import { supabase } from '../../shared/db.js';
import { logger } from '../../shared/logger.js';
import { visiblePostReferences } from './mainPostAccess.js';
import { filterContentList } from '../../moderationArch/moderation/readFilter.js';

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
      const { data, error } = await database.rpc('post_counts_for_reader_v1', { p_viewer: Number(userId), p_ids: keys });
      if (error || !Array.isArray(data)) throw unavailable();
      for (const row of data) {
        const id = String(row.post_id);
        if (!keys.includes(id) || counts.has(id)) throw unavailable();
        counts.set(id, { postId: id, likeCount: count(row.like_count), commentCount: count(row.comment_count),
          shareCount: count(row.share_count), measuredAt });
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
