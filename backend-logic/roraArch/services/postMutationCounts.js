import { logger } from '../../shared/logger.js';
import { signalVersePostStats } from '../../realtimeArch/verseStatsSignal.js';

// Resolve lazily: native recipe services are themselves dependencies of the
// Main reference reader. Counts are an optional read AFTER a committed write,
// never a prerequisite for loading or executing a mutation handler.
const readCurrentCounts = async (...args) => (await import('./postCountsService.js')).postCounts.read(...args);

export async function withPostMutationCounts(body, postId, userId, eligibility = null, read = readCurrentCounts) {
  // REFINEMENT List 02 S1: every like/star and comment writer answers through here once its write has committed,
  // so this is where an open Verse learns the post's stats changed (a Main post is ignored by the receiver).
  signalVersePostStats(postId);
  let counts = null;
  let failed = false;
  try {
    const result = await read([String(postId)], userId, eligibility);
    const item = result.items.find(row => row.postId === String(postId));
    if (!item || item.counts === undefined) throw Object.assign(new Error('Counts unavailable'), { code:'post_counts_unavailable' });
    counts = item.counts;
  } catch (error) {
    failed = true;
    logger.warn({ code:error?.code, context:'postCounts.afterCommit' }, 'Committed action counts unavailable');
  }
  // Do not keep an old snapshot or availability flag from a receipt/envelope.
  const { counts: _oldCounts, countsUnavailable: _oldUnavailable, ...result } = body;
  if (Object.hasOwn(result, 'likeCount')) result.likeCount = counts?.likeCount ?? null;
  if (Object.hasOwn(result, 'like_count')) result.like_count = counts?.likeCount ?? null;
  if (result.payload && Object.hasOwn(result.payload, 'like_count')) {
    result.payload = { ...result.payload, like_count: counts?.likeCount ?? null };
  }
  return { ...result, counts, ...(counts?.engagement ? { engagement: counts.engagement } : {}), ...(failed ? { countsUnavailable:true } : {}) };
}
