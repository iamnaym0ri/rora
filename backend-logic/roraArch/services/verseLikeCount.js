import { logger } from '../../shared/logger.js';

// A count is optional after a committed toggle. Losing this read must neither
// fabricate zero nor turn the successful write into a retryable failure.
export async function readVerseLikeCount(read, context) {
  try {
    const { count, error } = await read();
    if (error || !(typeof count === 'number' || (typeof count === 'string' && /^\d+$/.test(count)))) {
      throw new Error('unavailable');
    }
    const value = Number(count);
    if (!Number.isSafeInteger(value) || value < 0) throw new Error('unavailable');
    return value;
  } catch {
    logger.warn({ context }, 'Verse like count unavailable');
    return null;
  }
}
