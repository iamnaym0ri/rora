import { supabase } from '../../shared/db.js';
import { logger } from '../../shared/logger.js';

// A legacy display cache is maintained only after the interaction committed.
// Failure cannot revoke that write or invite an unsafe toggle/insert retry.
export async function adjustPostCounterAfterCommit(args, database = supabase) {
  try {
    const { error } = await database.rpc('adjust_post_counter', args);
    if (error) throw error;
  } catch (error) {
    logger.warn({ code:error?.code, context:'postCounterCache.afterCommit' }, 'Committed interaction counter cache unavailable');
  }
}
