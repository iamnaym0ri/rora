import { isUnusableFileMessage } from '../../../platform/mediaRefusal.js';
import { stoppedSendLabel } from "../../../platform/reliableSendPolicy.js";
import { MEDIA_REMOVED_MESSAGE } from './admissionState.js';

/**
 * Messages that stopped "Not sent" (MessagesSection's DM send queue).
 *
 * Owner, iPhone, C5 6 Oct: a refused video and the plain text sent after it
 * vanished from their conversation once another conversation had been opened.
 * "They shouldn't just vanish because they weren't sent." A stopped message
 * now stays in its own conversation until its sender retries or deletes it:
 * across another conversation opened, Messages left, and a restart.
 *
 * On screen, a send's row travels with its job (MessagesSection), and
 * `liveSendRows` gives a conversation those rows back whenever its rows are
 * replaced. What must outlive the screen is kept here, in the recovery store
 * (rora.recovery.v1), one row per account and conversation:
 *  - a message the server refused, or one held back behind an earlier message:
 *    once a refusal released its operation the journal holds nothing of it,
 *    so its words are kept here, shown "Not sent", and a tap sends it again as
 *    a new message;
 *  - a refusal the journal keeps (409/410, or a refusal after an unanswered
 *    try), with its operation ID: after a restart it still shows "Not sent"
 *    and is never posted again by itself (the journal alone would resume it).
 * A message whose outcome is unknown is not kept here: its journal row brings
 * it back, checked and resumed under the same operation (the leftover send).
 *
 * Never file bytes or object URLs: an attachment is kept by name. After a
 * restart such a message says to attach the same files again, and it is never
 * sent without them. Another account never reads it, and the store's session
 * boundary forgets it with the drafts (recoveryStore.js).
 */
export const UNSENT_KEY_PREFIX = "unsent:message:main:";
// A conversation keeps its latest stopped messages; older ones give way.
export const UNSENT_PER_CONVERSATION = 20;
export const FILES_NOT_KEPT = "Attach the same files again to send this.";

const keyFor = (threadId) => `${UNSENT_KEY_PREFIX}${threadId}`;
const isEntry = (entry) => Boolean(entry) && typeof entry.id === "string" && entry.id !== "" && Array.isArray(entry.files);

export function createUnsentSends(store) {
  const list = (account, threadId) => {
    if (account == null || threadId == null) return [];
    const value = store.get(account, keyFor(threadId));
    return value?.v === 1 && Array.isArray(value.rows) ? value.rows.filter(isEntry) : [];
  };
  const write = (account, threadId, rows) => (rows.length > 0
    ? store.put(account, keyFor(threadId), { v: 1, rows }, "unsent")
    : store.remove(account, keyFor(threadId)));
  return {
    /** This conversation's kept messages, oldest first. */
    list,
    /** Keeps one, in place of an earlier copy of it (the same row, or the same operation). */
    keep(account, threadId, entry) {
      if (account == null || threadId == null || !isEntry(entry)) return false;
      const others = list(account, threadId).filter((row) => row.id !== entry.id && !(entry.op && row.op === entry.op));
      return write(account, threadId, [...others, entry].slice(-UNSENT_PER_CONVERSATION));
    },
    /** Forgets one: retried, deleted, or found sent after all. */
    drop(account, threadId, id) {
      const rows = list(account, threadId);
      const rest = rows.filter((row) => row.id !== String(id));
      return rest.length === rows.length || write(account, threadId, rest);
    },
  };
}

// A payload field: FormData (attachments or a GIF) or the JSON body.
function field(payload, name) {
  const value = typeof payload?.get === "function" ? payload.get(name) : payload?.[name];
  return value == null || value === "" ? null : value;
}

/**
 * What is kept of a stopped send: its words, the message it replies to, its
 * GIF, and its files by name only. `outcome` is "refused" or "blocked"; a
 * "blocked" one keeps no reason (the earlier message it waited for may be
 * long settled by the time it is seen again).
 */
export function unsentEntry({ optimisticId, threadId, payload, files = [], row = null }, { outcome = "refused", reason = null, op = null } = {}) {
  let gif = field(payload, "gif");
  if (typeof gif === "string") {
    try {
      gif = JSON.parse(gif);
    } catch {
      gif = null;
    }
  }
  const meta = row?.meta || {};
  const replyTo = field(payload, "replyToMessageId");
  return {
    id: String(optimisticId),
    op: op ? String(op) : null,
    threadId,
    createdAt: row?.createdAt || new Date().toISOString(),
    text: String(field(payload, "text") ?? ""),
    replyTo: replyTo == null ? null : { messageId: String(replyTo), name: meta.replyToName || null, snippet: meta.replyToSnippet || null },
    gif: gif && typeof gif === "object" ? gif : null,
    files: (files || []).map((file) => ({ name: String(file?.name || "attachment"), type: String(file?.type || ""), size: Number(file?.size) || null })),
    outcome: outcome === "blocked" ? "blocked" : "refused",
    reason: outcome === "blocked" ? null : reason || null,
  };
}

/** A kept message's attachments and reply, as its row's meta (files by name, no link). */
export function unsentMeta(entry) {
  const attachments = [
    ...entry.files.map((file) => ({ name: file.name, type: file.type, size: file.size })),
    ...(entry.gif ? [{
      name: "GIF",
      type: "gif",
      url: entry.gif.url,
      provider: entry.gif.provider,
      providerId: entry.gif.providerId,
      previewUrl: entry.gif.previewUrl || null,
    }] : []),
  ];
  return {
    ...(attachments.length > 0 ? { attachments } : {}),
    ...(entry.replyTo ? {
      replyToMessageId: entry.replyTo.messageId,
      replyToName: entry.replyTo.name,
      replyToSnippet: entry.replyTo.snippet,
    } : {}),
  };
}

/**
 * The row a kept message shows when its conversation is back (Messages left,
 * a restart). Its files did not survive: it says so, and offers no tap, since
 * it is never sent without them. `retry: false` for one whose operation the
 * journal no longer holds: it can be read and deleted, not sent.
 */
export function unsentRow(entry, senderId, { retry = true } = {}) {
  const filesLost = entry.files.length > 0;
  const removed = entry.reason === MEDIA_REMOVED_MESSAGE;
  const canRetry = retry && !removed && !filesLost && !isUnusableFileMessage(entry.reason);
  return {
    id: entry.id,
    threadId: entry.threadId,
    senderId,
    body: entry.text || "[attachment]",
    createdAt: entry.createdAt,
    pending: false,
    failed: true,
    mediaRemoved: removed,
    failLabel: filesLost && !isUnusableFileMessage(entry.reason)
      ? stoppedSendLabel("refused", FILES_NOT_KEPT, { retry: false })
      : stoppedSendLabel(entry.outcome, entry.reason, { retry: canRetry }),
    failRetry: canRetry,
    meta: unsentMeta(entry),
  };
}

/** A kept message to submit again, as a new message (never one with files: they did not survive). */
export function unsentPayload(entry) {
  const replyToMessageId = entry.replyTo?.messageId || null;
  if (!entry.gif) return { threadId: entry.threadId, text: entry.text, ...(replyToMessageId ? { replyToMessageId } : {}) };
  const form = new FormData();
  form.append("threadId", String(entry.threadId));
  if (entry.text) form.append("text", entry.text);
  if (replyToMessageId) form.append("replyToMessageId", replyToMessageId);
  form.append("gif", JSON.stringify(entry.gif));
  return form;
}

/**
 * The rows of a conversation's sends still on their way or stopped, as they
 * last stood (each travels with its job), oldest first. A conversation's rows
 * are replaced when another one is opened or it is reloaded, and these are
 * not the server's to bring back.
 */
export function liveSendRows(jobs, threadId) {
  return (jobs || [])
    .filter((job) => job?.row && String(job.threadId) === String(threadId))
    .map((job) => job.row)
    .sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0));
}
