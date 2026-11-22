import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { emitInboxChanged, emitMessagesUnreadChanged } from "../../realtimeArch/realtimeEmit.js";

/**
 * The Messages badge doorbell (`2026-08-25_message_unread_signals.sql`).
 *
 * A signal says "user X has something new in thread Y" and carries no message
 * content. The client re-reads `/rora/main/messages/unread-summary` when one
 * arrives — that endpoint is the authority for the number and is proven exact
 * against SQL ground truth, so realtime only removes latency here. It never
 * becomes a second, drifting source of truth.
 *
 * Every function is best-effort by design: a failed doorbell must never fail
 * the message that was already delivered. The 15-20s poll is the floor.
 */

export const SIGNAL_SOURCES = { DIRECT: "direct", LOOK_INTO: "look_into" };

/**
 * Ring the badge for everyone in a thread except the sender.
 *
 * @param {object}   params
 * @param {number[]} params.recipientUserIds - already excludes the sender
 * @param {string}   params.source - SIGNAL_SOURCES value
 * @param {string}   params.threadId
 * @returns {Promise<number>} rows written
 */
export async function signalUnread({ recipientUserIds = [], source, threadId }) {
  const recipients = [...new Set(
    (recipientUserIds || []).map(Number).filter((id) => Number.isFinite(id) && id > 0)
  )];
  if (recipients.length === 0 || !threadId || !source) return 0;

  const { data, error } = await supabase
    .from("message_unread_signals")
    .insert(recipients.map((userId) => ({
      user_id: userId,
      source,
      thread_id: String(threadId),
    })))
    .select("id");

  if (error) {
    logger.warn(
      { err: error, source, threadId, recipients: recipients.length },
      "Message unread signal write failed; badge will fall back to polling"
    );
    return 0;
  }
  // Realtime doorbell, one per recipient. Deliberately content-free: the row
  // carries `source` and `thread_id`, but the badge rereads the summary because
  // a signal can dedupe against an idempotency key and write nothing at all.
  emitMessagesUnreadChanged(recipients);
  return (data || []).length;
}

/**
 * REFINEMENT List 02 S4: a message was unsent. The unread count is computed from
 * the messages themselves and the unsent one is gone, so the number is already
 * right; what was missing is the doorbell. Without it the recipient's badge and
 * inbox kept the old number until a poll or until they opened the thread.
 * Content-free, like the send-side ring, and to the same audience.
 *
 * @param {number[]} recipientUserIds - already excludes the sender (and anyone the send would not have rung)
 * @returns {number} doorbells handed to the bus
 */
export function signalUnsent({ recipientUserIds = [] }) {
  const recipients = [...new Set(
    (recipientUserIds || []).map(Number).filter((id) => Number.isFinite(id) && id > 0)
  )];
  let delivered = emitMessagesUnreadChanged(recipients);
  for (const userId of recipients) delivered += emitInboxChanged(userId);
  return delivered;
}

/**
 * Clear a user's signals for one thread when they read it.
 *
 * This is what keeps the table small: rows exist only while something is
 * genuinely unread, so the table tracks unread messages rather than all
 * messages ever sent.
 */
export async function clearUnreadSignals({ userId, source, threadId }) {
  if (!userId || !threadId || !source) return 0;

  const { data, error } = await supabase
    .from("message_unread_signals")
    .delete()
    .eq("user_id", Number(userId))
    .eq("source", source)
    .eq("thread_id", String(threadId))
    .select("id");

  if (error) {
    logger.warn(
      { err: error, userId, source, threadId },
      "Message unread signal clear failed; stale signal rows may remain"
    );
    return 0;
  }
  return (data || []).length;
}

/** Thread participants other than the sender, for the `direct` rail. */
export async function directRecipients(threadId, senderUserId) {
  const { data, error } = await supabase
    .from("main_message_participants")
    .select("user_id")
    .eq("thread_id", threadId);
  if (error) throw error;
  return (data || [])
    .map((row) => Number(row.user_id))
    .filter((id) => Number.isFinite(id) && id !== Number(senderUserId));
}

/**
 * Thread members other than the sender, for the `look_into` rail.
 *
 * Look Into threads are keyed by SUBACCOUNT, so this resolves back to the
 * owning user — the badge is per person, not per Verse seat. A user holding
 * two seats in one thread is deduped by `signalUnread`.
 */
export async function lookIntoRecipients(threadId, senderSubaccountId) {
  const { data: members, error: memberError } = await supabase
    .from("dm_members")
    .select("subaccount_id")
    .eq("thread_id", threadId);
  if (memberError) throw memberError;

  const subaccountIds = (members || [])
    .map((row) => Number(row.subaccount_id))
    .filter((id) => Number.isFinite(id) && id !== Number(senderSubaccountId));
  if (subaccountIds.length === 0) return [];

  const { data: owners, error: ownerError } = await supabase
    .from("verse_sub_accounts")
    .select("user_id")
    .in("id", subaccountIds);
  if (ownerError) throw ownerError;

  return (owners || []).map((row) => Number(row.user_id)).filter(Boolean);
}
