import { senderMediaView } from '../../../../../main/messages/lib/admissionState.js';
import { attachmentRules } from '../../../../../main/messages/lib/attachmentTypes.js';
import { unusableFileCode } from '../../../../../platform/mediaRefusal.js';
import { hubTerminalState } from './hubTerminalRecovery.js';
import { createHubSendAction, parseHubAttachmentStageReceipt, parseHubReliableSendReceipt } from '../../contracts/sendRetryContract.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const unknown = () => Error('The outcome is not confirmed. Your saved submission is kept.');
const flights = new Set();
const coordinates = target => {
  if (target?.verseType !== 'channel_hub' || !['verseId', 'roomId', 'channelId'].every(key => Number.isSafeInteger(target[key]) && target[key] > 0)) throw unknown();
  return { verseId: target.verseId, roomId: target.roomId, channelId: target.channelId };
};
export function channelRetryPrefix(target) {
  const { verseId, roomId, channelId } = coordinates(target);
  return `channel-media-retry:${verseId}:${roomId}:${channelId}:`;
}
export function channelRetryKey(target, sourceId) {
  if (!UUID.test(sourceId)) throw unknown();
  return channelRetryPrefix(target) + sourceId;
}
const query = target => ({ verseType: target.verseType, verseId: target.verseId, room_id: target.roomId, channel_id: target.channelId });
export const channelReleasedWithoutReceipt = row => Boolean(row?.action && !row.receipt
  && row.review?.state === 'released' && row.review.committed === true);

// CH-HIST-1: use the server's opaque cursor, even on an empty filtered page.
// An absent/denied row, routing mismatch or exhausted bound is UNKNOWN.
export async function readFailedChannel({ http, target, sourceId, self, current }) {
  channelRetryKey(target, sourceId);
  if (!Number.isSafeInteger(self) || self <= 0) throw unknown();
  let cursor;
  const seen = new Set();
  for (let page = 0; page < 4; page++) {
    if (!current()) throw unknown();
    const { data } = await http.get('/verses/chat/messages', { params: { ...query(target), limit: 100, ...(cursor ? { cursor } : {}) },
      timeout: 15000, headers: { 'Cache-Control': 'no-store' } });
    if (!current() || !Array.isArray(data?.messages) || data.routing?.room_id !== target.roomId || data.routing?.channel_id !== target.channelId) throw unknown();
    const row = data.messages.find(item => item.id === sourceId);
    if (row) {
      if (Number(row.sender_subaccount_id) !== self || row.room_id !== target.roomId || row.channel_id !== target.channelId
        || !senderMediaView(row).failed || senderMediaView(row).removed) throw unknown();
      return row;
    }
    if (data.hasMore !== true || typeof data.nextCursor !== 'string' || !data.nextCursor || seen.has(data.nextCursor)) break;
    cursor = data.nextCursor; seen.add(cursor);
  }
  throw unknown();
}
export async function deleteFailedChannel(http, target, sourceId) {
  channelRetryKey(target, sourceId);
  const { data } = await http.delete(`/verses/chat/messages/${sourceId}`, { data: query(target), timeout: 15000 });
  if (data?.ok !== true || data.deleted !== true || data.messageId !== sourceId) throw unknown();
}
async function fingerprints(files) {
  const rule = attachmentRules('channelHub');
  if (!files?.length || files.length > rule.maxFiles || files.some(file => !rule.mimes.includes(file.type) || file.size <= 0 || file.size > rule.maxBytes)) {
    throw Error('Select the original attachments to retry this message.');
  }
  return Promise.all(files.map(async file => ({ name: file.name, type: file.type, size: file.size,
    digest: [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))].map(byte => byte.toString(16).padStart(2, '0')).join('') })));
}
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const sourceFields = row => ({ body: row.content === '[attachment]' ? '' : row.content || '', replyToMessageId: row.reply_to_message_id || null,
  files: (row.attachments || []).map(file => ({ name: file.name, type: file.mimeType, size: file.sizeBytes })) });

// Separate from the current composer. One durable replacement per source UUID;
// receipt is flushed BEFORE deleting that failed source. Late replies may save
// a receipt in the original account, but cannot continue in a different view.
export async function recoverFailedChannel({ http, transport, store, account, target, sourceId, self, owned, current,
  chooseFiles, restoreDraft, mode = 'retry', now = Date.now, uuid = () => crypto.randomUUID(), onChange = () => {} }) {
  const key = channelRetryKey(target, sourceId), flight = `${account}:${key}`;
  if (!owned() || !current() || flights.has(flight)) return false;
  flights.add(flight);
  let row = store.get(account, key);
  const save = async () => {
    if (!owned() || !store.put(account, key, row, 'action') || !await store.flush() || !owned()) throw unknown();
    onChange();
  };
  const active = () => owned() && current();
  try {
    let files;
    if (!row) {
      const original = await readFailedChannel({ http, target, sourceId, self, current: active });
      if (mode === 'remove') { await deleteFailedChannel(http, target, sourceId); return active(); }
      if (mode !== 'retry') return false;
      files = await chooseFiles();
      if (!active() || !files?.length) return false;
      const descriptors = await fingerprints(files), fields = sourceFields(original);
      if (!same(descriptors.map(({ name, type, size }) => ({ name, type, size })), fields.files)) throw Error('Select the original attachments to retry this message.');
      const latest = await readFailedChannel({ http, target, sourceId, self, current: active });
      if (!same(sourceFields(latest), fields)) throw unknown();
      if (!active() || store.get(account, key)) return false;
      row = { version: 1, sourceId, self, target: { ...target }, actionKey: uuid(), createdAt: now(), attempts: 0,
        body: fields.body, replyToMessageId: fields.replyToMessageId, files: descriptors, stages: [] };
      await save();
    }
    if (row.version !== 1 || row.sourceId !== sourceId || row.self !== self || !same(row.target, target) || !UUID.test(row.actionKey)
      || !Array.isArray(row.stages) || !Array.isArray(row.files) || !row.files.length
      || row.stages.length > row.files.length
      || !Number.isSafeInteger(row.attempts) || row.attempts < 0 || !Number.isFinite(row.createdAt)) throw unknown();
    const expectedAction = () => createHubSendAction({ actionKey: row.actionKey, ...coordinates(target), body: row.body, replyToMessageId: row.replyToMessageId,
      attachments: row.stages.map((stage, ordinal) => {
        parseHubAttachmentStageReceipt(stage, { actionKey: row.actionKey, ...coordinates(target), ordinal });
        return { clientAttachmentId: stage.stageId, name: stage.attachment.name, mediaType: stage.attachment.mimeType };
      }) });
    if (row.action && (row.stages.length !== row.files.length || !same(row.action, expectedAction()))) throw unknown();
    if (row.receipt && !row.action) throw unknown();
    if (mode === 'dismiss') {
      const terminal = hubTerminalState(row);
      if (!terminal || !active()) return false;
      if (terminal !== 'committed_unavailable' && (!await restoreDraft?.({ text: row.body, replyToMessageId: row.replyToMessageId }) || !active())) return false;
      if (!await store.removeAndFlush(account, key)) throw unknown();
      onChange(); return active(); // Local only: the failed original still has its separate Remove.
    }
    if (row.refusal || row.stopped) return false;
    if (!row.receipt) {
      if (!active()) return false;
      if (row.action) {
        // Receipt lookup never proves that a previous send did not commit.
        // Preserve unknown submissions; no same-key replay or original cleanup.
        const outcome = await transport.readReceipt(row.action);
        if (!active()) return false;
        if (outcome.state === 'committed') {
          row.receipt = parseHubReliableSendReceipt(outcome.receipt, row.action);
          if (row.receipt.messageId === sourceId) throw unknown();
          await save();
        } else {
          row.outcome = outcome.state;
          if (['cancelled', 'refused', 'committed_unavailable'].includes(outcome.state)) row.stopped = outcome.state;
          await save();
          if (mode === 'discard' && outcome.state === 'unknown' && !row.review) {
            // The user chose to forget this uncertain replacement locally.
            // Preserve text before retiring it; never delete the failed original here.
            if (!active() || !await restoreDraft?.({ text: row.body, replyToMessageId: row.replyToMessageId }) || !active()) return false;
            if (!await store.removeAndFlush(account, key)) throw unknown();
            onChange(); return active();
          }
          return false;
        }
      } else if (mode !== 'retry') return false;
      if (!row.receipt) {
      if (row.attempts >= 6 || now() - row.createdAt > 86400000) throw Error('This saved submission needs support. It has not been sent again.');
      if (row.retryAt && now() < row.retryAt) throw Error('This saved submission cannot be retried yet.');
      if (row.stages.length < row.files.length) {
        files ||= await chooseFiles();
        if (!active() || !files?.length) return false;
        if (!same(await fingerprints(files), row.files)) throw Error('Select the same files used for this saved submission.');
      }
      if (!active()) return false;
      row.attempts++; await save();
      for (let ordinal = 0; ordinal < row.files.length; ordinal++) {
        if (!active()) return false;
        const expected = { actionKey: row.actionKey, ...coordinates(target), ordinal };
        if (!row.stages[ordinal]) {
          const result = await transport.stageAttachment({ actionKey: row.actionKey, target: coordinates(target), ordinal, file: files[ordinal] });
          row.stages[ordinal] = parseHubAttachmentStageReceipt(result, expected);
          await save();
        } else parseHubAttachmentStageReceipt(row.stages[ordinal], expected);
      }
      if (!row.action) {
        row.action = expectedAction();
        await save();
      }
      if (!active()) return false;
      const result = await transport.send(row.action);
      if (result.held) { row.review = result.held; await save(); return false; }
      row.receipt = parseHubReliableSendReceipt(result, row.action);
      if (row.receipt.messageId === sourceId) throw unknown();
      await save();
      }
    }
    if (parseHubReliableSendReceipt(row.receipt, row.action).messageId === sourceId) throw unknown();
    // Flush also on reload: an in-memory put whose disk acknowledgement failed
    // is not permission to delete the only visible failed copy.
    if (!await store.flush() || !active()) return false;
    await deleteFailedChannel(http, target, sourceId);
    if (!owned()) return false;
    if (!await store.removeAndFlush(account, key)) throw unknown();
    return active();
  } catch (error) {
    if (row && owned() && error?.retryAfterMs > 0) { row.retryAt = now() + error.retryAfterMs; await save(); }
    if (row && owned() && unusableFileCode(error?.category)) { row.refusal = error.category; await save(); }
    if (row && owned() && error?.category === 'content_refused') { row.stopped = 'content_refused'; await save(); }
    if (row && owned() && error?.category === 'committed_unavailable') { row.stopped = 'committed_unavailable'; await save(); }
    throw error;
  } finally { flights.delete(flight); }
}
