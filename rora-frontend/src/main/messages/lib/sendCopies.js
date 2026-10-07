/**
 * One send, one row (MessagesSection; 8B product readiness, W-A on the A16).
 *
 * A DM shows at once as a pending row and becomes the server's copy when its
 * send is settled by ID: by its answer, or by the operation check
 * (reconcileSends). When the answer is lost or late, the open conversation's
 * reread brings the server's copy first, and both rows showed until the check
 * answered (about 0.9 s on the A16). The thread's rows carry no operation ID
 * (the send keeps it in a column no read returns), so a row cannot say which
 * send it is.
 *
 * Until the send is settled, its pending row stands for its copy: the copy
 * stays in the list but is not shown, so the row on screen keeps its words,
 * place, attachments and state, and the copy takes over in the render that
 * settles the send. A message is taken as a send's copy only when it is
 *  - ours, in that conversation, and neither forwarded nor shared;
 *  - newer, in the server's (created_at, id) order, than every message the
 *    conversation showed when the send was posted (`postedAfter`): the server
 *    stamps a message as it stores it, after the POST, so after every message
 *    already on screen (TRACK_B_2026-10-03_message_commit_order.sql makes the
 *    order strict); an older identical message is never taken;
 *  - the same words, reply and number of attachments;
 *  - not taken already by an earlier pending row.
 *
 * Twins stay two. A conversation may have several sends on their way at once
 * (each submission has its own journal entry, and a text goes on while a media
 * send waits out a retry: lib/sendQueues.js), so a copy already settled by ID
 * to its own send (`settled`, the ids MessagesSection's settleSentMessage
 * recorded) is that send's and never stands for another; every pending row
 * takes a different copy; and a send not posted yet stands for nothing. Nothing is
 * dropped: a copy is only hidden while its pending row is in the list, so if
 * the send settles as another message, both show. A send stopped unconfirmed
 * keeps standing for its copy, its row saying so, until a check or a retry
 * settles it; one the server refused outright stands for nothing
 * (`postedAfter` null).
 */

// The server's order (messageCursor.js); ids are bigint.
function newer(row, after) {
  if (after.createdAt == null) return true;
  const ta = Date.parse(row?.createdAt || "");
  const tb = Date.parse(after.createdAt);
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return false;
  return ta !== tb ? ta > tb : Number(row.id) > Number(after.id);
}

/**
 * What a send posted now comes after: the newest server row of its
 * conversation in `rows` (`createdAt` null when there is none), or null when
 * those rows cannot be ordered.
 */
export function newestShown(rows, threadId) {
  let newest = { createdAt: null, id: null };
  for (const row of rows || []) {
    if (!row || row.pending || row.failed || String(row.threadId ?? threadId) !== String(threadId)) continue;
    if (!Number.isFinite(Date.parse(row.createdAt || ""))) return null;
    if (newer(row, newest)) newest = { createdAt: row.createdAt, id: row.id };
  }
  return newest;
}

function attachmentCount(row) {
  const listed = Array.isArray(row.attachments) && row.attachments.length > 0 ? row.attachments : row.meta?.attachments;
  return Array.isArray(listed) ? listed.length : 0;
}

/** Whether a server row can be the copy of a pending (or stopped unconfirmed) send. */
export function isSendCopy(row, send, viewerId, { settled = null } = {}) {
  if (!row || row.pending || row.failed || !send?.postedAfter) return false;
  if (settled?.has?.(String(row.id))) return false;
  if (viewerId == null || Number(row.senderId) !== Number(viewerId)) return false;
  if (String(row.threadId ?? send.threadId) !== String(send.threadId)) return false;
  if (!newer(row, send.postedAfter)) return false;
  const meta = row.meta || {};
  const sent = send.meta || {};
  if (meta.forwarded || meta.type === "shared_content") return false;
  return String(row.body ?? "") === String(send.body ?? "")
    && String(meta.replyToMessageId ?? "") === String(sent.replyToMessageId ?? "")
    && attachmentCount(row) === attachmentCount(send);
}

/** The rows to show: every send's server copy is left out while its pending row is there. */
export function withoutSendCopies(rows, viewerId, { settled = null } = {}) {
  if (!Array.isArray(rows) || !rows.some((row) => (row?.pending || row?.failed) && row.postedAfter)) return rows;
  const taken = new Set();
  for (const send of rows) {
    if (!(send?.pending || send?.failed) || !send.postedAfter) continue;
    const copy = rows.find((row) => !taken.has(String(row?.id)) && isSendCopy(row, send, viewerId, { settled }));
    if (copy) taken.add(String(copy.id));
  }
  return taken.size === 0 ? rows : rows.filter((row) => row?.pending || row?.failed || !taken.has(String(row?.id)));
}
