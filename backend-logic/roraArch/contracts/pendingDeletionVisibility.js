// Round 2.2.6 S-08 (PS-LEGAL-API-DEL-HOLD): an account that asked to be deleted is hidden from other people for the
// whole recovery hold. The request tells the person "Your content is hidden and your owned Verses are closed", and
// the Terms (t16) say "During recovery, your content is hidden from ordinary Rora access". A hidden account must
// therefore not be found in search, opened as a profile (with its Subaccounts/Verses counts) or sent a friend
// request by anyone else, and a request it sent earlier cannot be accepted. Restoring the account undoes all of it,
// because nothing is written here: the hold itself (account_deletion_requests pending|purging) is the only state.
//
// Dependency-light (db only) and total: callers decide how a failed read fails closed.
import { supabase } from "../../shared/db.js";

export const HOLD_STATUSES = Object.freeze(["pending", "purging"]);

function normaliseIds(userIds) {
  return [...new Set((userIds || []).map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))];
}

/** The subset of `userIds` whose accounts are in a deletion hold. Throws on a failed read. */
export async function pendingDeletionUserIds(userIds, db = supabase) {
  const ids = normaliseIds(userIds);
  if (!ids.length) return new Set();
  const { data, error } = await db.from("account_deletion_requests").select("cleanup_user_id")
    .in("cleanup_user_id", ids).in("status", HOLD_STATUSES);
  if (error) throw error;
  return new Set((data || []).map((row) => Number(row.cleanup_user_id)).filter((id) => ids.includes(id)));
}

/** Whether one account is in a deletion hold. Throws on a failed read. */
export async function isPendingDeletion(userId, db = supabase) {
  return (await pendingDeletionUserIds([userId], db)).size > 0;
}
