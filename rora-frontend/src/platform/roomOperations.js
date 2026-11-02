import { describeAttachment, sameAttachmentSource } from '../main/messages/lib/mainAttachmentActions.js';
import { nativeMessageUuid } from './roomFailureRemoval.js';
import { createComposerStages } from './composerStages.js';

const VERSION = 'cs6-room-retry-2026-11-01.4';
const unknown = () => Error('Delivery is not confirmed. The saved message is kept.');
export const roomCommittedUnavailable = row => row?.state === 'operation_committed_unavailable';
// A receipt supersedes the local draft. Never reconstruct content that the
// server's current moderation/read projection withheld.
export function roomRecoveryText(row) {
  if (roomCommittedUnavailable(row)) return '';
  if (!row?.receipt) return row?.fields?.content || '';
  const message = row.receipt.message;
  if (['removed_notice', 'stripped'].includes(message?._moderation?.viewerVisibility)) return '';
  return message?.content || '';
}
const unavailable = () => Error('This message is no longer available.');
export async function finishRoomReplacement({ http, store, operations, account, key, target, sourceId, current }) {
  const row = operations.get(account, key);
  if (!nativeMessageUuid(sourceId) || row?.fields?.replacesMessageId !== sourceId || row.receipt?.operation?.id !== row.id
    || row.receipt.operation.replacesMessageId !== sourceId || !nativeMessageUuid(row.receipt.message?.id)
    || row.receipt.message.id === sourceId || !current()) throw unknown();
  if (!await store.flush() || !current()) throw unknown();
  const { data } = await http.delete(`/verses/chat/messages/${sourceId}`, { data: target, timeout: 30000 });
  if (data?.ok !== true || data.deleted !== true || data.messageId !== sourceId) throw unknown();
  if (!current()) return false;
  return operations.clear(account, key);
}
export const roomOperationScope = target => JSON.stringify(Object.fromEntries(Object.entries(target).filter(([, value]) => value != null).sort(([a], [b]) => a.localeCompare(b))));
export const roomOperationKey = (target, suffix = 'draft') => `room-operation:${roomOperationScope(target)}:${suffix}`;
export async function roomSnapshot(body) {
  const fields = {}, files = [];
  if (body instanceof FormData) {
    for (const [key, value] of body) {
      if (value instanceof File) files.push(value);
      else fields[key] = value;
    }
  } else Object.assign(fields, body);
  for (const key of Object.keys(fields)) {
    if (fields[key] == null || fields[key] === '') delete fields[key];
    else fields[key] = String(fields[key]);
  }
  return { fields, sources: await Promise.all(files.map(describeAttachment)), files };
}
export function createRoomOperations({ http, store, boundary, now = Date.now, uuid = () => crypto.randomUUID() }) {
  const flights = new Set();
  const stages = createComposerStages({ http, store, boundary, now, uuid });
  const stageTarget = fields => ({ kind: 'verse_room', verseType: String(fields.verseType), ...(fields.verseId != null ? { verseId: String(fields.verseId) } : {}) });
  const get = (account, key) => store.get(account, key);
  async function execute(account, key, { body, files, mode = 'send', current = () => true } = {}) {
    const generation = boundary.capture(), flight = `${account}:${key}`;
    const owned = () => boundary.current(generation) && String(boundary.account()) === String(account);
    const guard = () => { if (!owned() || !current()) throw unknown(); };
    guard(); if (flights.has(flight)) throw unknown(); flights.add(flight);
    let row = get(account, key);
    const save = async () => {
      if (!owned() || !store.put(account, key, row, 'action') || !await store.flush() || !owned()) throw unknown();
    };
    const accept = async response => {
      const data = response?.data, message = data?.message, op = data?.operation;
      if (!nativeMessageUuid(message?.id) || op?.kind !== 'verse_chat_message' || op.id !== row.id
        || (op.replacesMessageId || null) !== (row.fields.replacesMessageId || null)) throw unknown();
      row.receipt = response.data; row.state = 'committed'; await save(); return response;
    };
    async function status() {
      let response;
      try { response = await http.get(`/verses/chat/operations/${row.id}`, { timeout: 30000, headers: { 'Cache-Control': 'no-store' } }); }
      catch (error) {
        const data = error?.response?.data;
        if (error?.response?.status === 410 && data?.code === 'operation_committed_unavailable'
          && data.committed === true && data.operationId === row.id) {
          row.state = data.code; await save(); throw unavailable();
        }
        if (error?.response?.status === 404 && data?.code === 'operation_not_found' && data.operationId === row.id && !row.held && !row.receipt) return null;
        if ((error?.response?.status === 410 && data?.code === 'operation_expired')
          || error?.response?.status === 404 && data?.code === 'operation_cancelled') {
          row.state = data.code; await save();
        }
        throw unknown();
      }
      const data = response.data;
      if (data?.contract !== VERSION || data.operationId !== row.id) throw unknown();
      if (data.state === 'committed' && data.committed === true && data.result?.message?.id === data.messageId
        && (data.replacesMessageId || null) === (row.fields.replacesMessageId || null)) {
        return accept({ status: 200, data: { ...data.result, operation: { kind: 'verse_chat_message', id: row.id, replayed: true, replacesMessageId: data.replacesMessageId || null } } });
      }
      if (data.held && data.held.operationId === row.id) {
        row.held = data.held; row.state = data.state; await save();
      }
      throw unknown(); // Held/refused/unknown never authorizes another send.
    }
    try {
      if (!row) {
        if (!body || mode !== 'send') throw unknown();
        const snapshot = await roomSnapshot(body); guard();
        files = snapshot.files;
        const stagedMedia = files.length ? await stages.select(account, key, stageTarget(snapshot.fields), files, { retry: true }) : null;
        guard();
        row = { v: 1, id: stagedMedia?.operationId || uuid(), at: now(), attempts: 0,
          fields: { ...snapshot.fields, ...(stagedMedia ? { stagedMedia: JSON.stringify(stagedMedia) } : {}) },
          sources: snapshot.sources, staged: Boolean(stagedMedia), state: 'saved' };
        await save(); // Exact payload and bytes' identities before first write.
      } else if (body) {
        const snapshot = await roomSnapshot(body); guard();
        const originalFields = { ...row.fields }; if (row.staged) delete originalFields.stagedMedia;
        if (JSON.stringify(snapshot.fields) !== JSON.stringify(originalFields) || JSON.stringify(snapshot.sources) !== JSON.stringify(row.sources)) throw Error('A previous message is saved. Check it before sending this draft.');
        files = snapshot.files;
      }
      if (row.v !== 1 || !nativeMessageUuid(row.id) || !Array.isArray(row.sources)) throw unknown();
      // A terminal outcome carries no readable content or cleanup receipt.
      // Keep it across reloads; even a later absent status cannot permit replay.
      if (roomCommittedUnavailable(row)) { await save(); throw unavailable(); }
      if (row.receipt) { await store.flush().then(ok => { if (!ok) throw unknown(); }); return { status: 200, data: row.receipt }; }
      if (mode === 'cancel') {
        const { data } = await http.post(`/verses/chat/operations/${row.id}/cancel`, {}, { timeout: 30000 });
        if (data?.contract !== VERSION || data.operationId !== row.id) throw unknown();
        if (data.state === 'committed' && data.committed === true) return await status();
        if (data.state !== 'cancelled' || data.committed !== false) throw unknown();
        row.state = 'cancelled'; await save(); return { cancelled: true };
      }
      if (row.attempts || mode === 'check') {
        const result = await status();
        if (result) return result;
        if (mode === 'check') return null;
      }
      if (row.held || row.state === 'refused' || /cancelled|expired|unavailable/.test(row.state) || now() - row.at > 86400000 || row.attempts >= 6) throw unknown();
      guard();
      files = row.staged ? [] : typeof files === 'function' ? await files() : files;
      files ||= [];
      if (!row.staged && files.length !== row.sources.length) throw Error('Reselect the original files to retry the saved message.');
      const form = new FormData();
      for (const [key, value] of Object.entries(row.fields)) form.append(key, value);
      for (const [index, source] of (row.staged ? [] : row.sources).entries()) {
        if (!sameAttachmentSource(await describeAttachment(files[index]), source)) throw Error('Reselect the original files to retry the saved message.');
        form.append('attachments', files[index], source.name);
      }
      guard(); row.attempts++; row.state = 'uploading'; await save(); guard();
      let response;
      try { response = await http.post('/verses/chat/send', form, { timeout: 900000, headers: { 'Idempotency-Key': row.id } }); }
      catch (error) {
        const code = error?.response?.data?.code;
        if (error?.response?.status === 410 && code === 'operation_committed_unavailable'
          && error.response.data.committed === true && error.response.data.operationId === row.id) {
          row.state = code; await save(); throw unavailable();
        }
        row.state = 'unknown';
        if (code?.startsWith('replacement_') || code === 'operation_cancelled' || code === 'content_refused'
          || row.attempts === 1 && [400, 403, 404, 413, 415, 422].includes(error?.response?.status)) row.state = 'refused';
        await save(); throw error;
      }
      if (response?.status === 202 && response.data?.code === 'content_held') {
        row.held = response.data; row.state = 'held'; await save(); return response;
      }
      return await accept(response);
    } finally { flights.delete(flight); }
  }
  return { get, execute,
    stage(account, key, target, files) {
      if (get(account, key)) return Promise.reject(unknown());
      return stages.select(account, key, stageTarget(target), files);
    },
    async clear(account, key) {
      const row = get(account, key);
      if (flights.has(`${account}:${key}`) || String(boundary.account()) !== String(account) || !row || !['committed', 'cancelled', 'refused', 'operation_committed_unavailable', 'operation_expired'].includes(row.state)) return false;
      if (row.staged) await stages.consumed(account, key, stageTarget(row.fields), row.id);
      return store.removeAndFlush(account, key);
    },
  };
}
