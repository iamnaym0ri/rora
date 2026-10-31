import { senderMediaView } from './admissionState.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const unavailable = () => Error("This message couldn't be checked. Refresh the conversation before retrying.");
export const nativeRetrySubmission = id => `scan_retry_${id}`;
export const nativeRetrySource = scope => {
  const id = String(scope).split(':').at(-1)?.replace(/^scan_retry_/, '');
  return String(scope).split(':').at(-1)?.startsWith('scan_retry_') && UUID.test(id) ? id : null;
};
function identity(target, sourceId) {
  if (!UUID.test(sourceId) || !UUID.test(target?.threadId) || !/^[a-z][a-z0-9_]{0,49}$/.test(target?.verseKey)
    || target?.verseId != null && (!Number.isSafeInteger(Number(target.verseId)) || Number(target.verseId) < 1)
    || target?.verseKey === 'aesthetic_club' && target?.verseId == null
    || target?.surfaceKind && target.surfaceKind !== 'direct_message') throw unavailable();
  return { verseType: target.verseKey, ...(target.verseId != null ? { verseId: Number(target.verseId) } : {}), threadId: target.threadId };
}
export function nativeRetryKey(target, sourceId) {
  identity(target, sourceId);
  return `native-media-retry:${target.verseKey}:${target.verseId || ''}:${target.threadId}:${sourceId}`;
}
export async function deleteNativeFailedCopy(http, target, sourceId) {
  const data = identity(target, sourceId);
  const result = await http.delete(`/verses/dm/messages/${sourceId}`, { data, timeout: 15000 });
  if (result?.data?.ok !== true || result.data.deleted !== true || result.data.messageId !== sourceId) {
    throw Error('Removal is not confirmed. Keep the saved submission and check again.');
  }
}

// Look Into's cursor is a delivery cursor and excludes held/failed rows.
// Native history reads use the existing creation-time 'before' route instead.
// At most four pages; an omitted/filtered/timestamp-boundary row is UNKNOWN.
export async function readFailedNativeDm({ http, target, sourceId, self, current }) {
  const params = identity(target, sourceId);
  if (!current() || !Number.isSafeInteger(Number(self)) || Number(self) < 1) throw unavailable();
  let before;
  for (let page = 0; page < 4; page++) {
    const response = await http.get('/verses/dm/messages', { params: { ...params, limit: 100, ...(before ? { before } : {}) },
      timeout: 15000, headers: { 'Cache-Control': 'no-store' } });
    if (!current() || !Array.isArray(response.data?.messages)) throw unavailable();
    const rows = response.data.messages;
    const row = rows.find(item => String(item.id) === String(sourceId));
    if (row) {
      if (String(row.thread_id || row.threadId) !== target.threadId
        || String(row.sender_subaccount_id || row.senderSubaccountId) !== String(self)
        || !senderMediaView(row).failed || senderMediaView(row).removed) throw unavailable();
      return row;
    }
    const stamps = rows.map(item => item.created_at || item.createdAt).filter(stamp => typeof stamp === 'string' && Number.isFinite(Date.parse(stamp)));
    const oldest = stamps.sort((a, b) => Date.parse(a) - Date.parse(b))[0];
    if (!oldest || before && Date.parse(oldest) >= Date.parse(before)) break;
    before = oldest;
  }
  throw unavailable();
}

// Native receipts contain UUIDs, not Main integer message IDs. Store the exact
// replacement receipt before touching the failed copy. A lost DELETE or reload
// can then only repeat cleanup, never create another replacement operation.
export async function finishNativeDmRetry({ http, store, account, target, sourceId, handle, result, owned, current }) {
  const key = nativeRetryKey(target, sourceId);
  if (!owned()) return false;
  let saved = store.get(account, key);
  if (!saved) {
    const op = result?.data?.operation, row = handle.get();
    const fields = row?.snapshot?.fields;
    if (op?.state !== 'committed' || op.operationId !== row?.id || !UUID.test(op.resultId)
      || op.resultId === sourceId || op.refreshThread !== true || !Number.isFinite(Date.parse(op.createdAt))
      || fields?.threadId !== target.threadId || fields?.verseKey !== target.verseKey
      || String(fields?.verseId || '') !== String(target.verseId || '') || nativeRetrySource(handle.scope) !== sourceId) throw unavailable();
    saved = { sourceId, operationId: op.operationId, replacementId: op.resultId };
    if (!store.put(account, key, saved, 'mutation')) throw Error('The replacement receipt could not be saved. Keep this screen open.');
  }
  if (saved.sourceId !== sourceId || !UUID.test(saved.operationId) || !UUID.test(saved.replacementId) || saved.replacementId === sourceId
    || handle.get() && handle.get().id !== saved.operationId) throw unavailable();
  if (!await store.flush()) throw Error('The replacement receipt could not be saved. Keep this screen open.');
  if (!owned() || !current()) return false;
  await deleteNativeFailedCopy(http, target, sourceId);
  if (!owned()) return false;
  if (!handle.clear() || !await store.flush()) throw Error('The replacement is saved. Finish removing the earlier copy.');
  if (!owned()) return false;
  if (!await store.removeAndFlush(account, key)) throw Error('The replacement is saved. Finish removing the earlier copy.');
  return owned();
}
