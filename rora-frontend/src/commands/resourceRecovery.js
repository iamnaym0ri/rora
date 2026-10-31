import { unusableFileError, unusableFileMessage } from '../platform/mediaRefusal.js';
// C6-S2-RES-OPS S2-23. Only an explicit retry can send, after a fresh read.
// Upload retries reuse the journaled UUID/body and the exact File still held.
export async function recoverResourceAddition({ api, verseId, pending, heldFile, retry = false, live = () => true }) {
  if (pending.keyed !== true) return { state: 'legacy', message: 'This older addition was sent without a recovery key. Check the library; it cannot be retried safely here.' };
  let operation;
  try { ({ operation } = await api.getResourceOperation(verseId, pending.operationId)); }
  catch (error) {
    if (!live()) return { state: 'stale' };
    if (error.response?.status === 403) return { state: 'refused_permission', message: 'Your access has changed. We couldn’t confirm the addition. Your text is kept as a draft; nothing was resent.' };
    if (error.response?.status === 404) return { state: 'inaccessible', message: 'We couldn’t confirm the addition with your current access. Nothing was resent.' };
    throw error;
  }
  if (!live()) return { state: 'stale' };
  if (operation?.id !== pending.operationId) throw new Error('unconfirmed operation');
  if (operation.state === 'committed_removed') return { state: 'removed', message: 'This addition was saved, then removed from the library. Nothing was resent.' };
  const upload = ['file', 'image', 'pdf'].includes(pending.body.resource_type);
  const file = heldFile?.operationId === pending.operationId ? heldFile.file : null;
  if (operation.state === 'committed' && operation.resource?.id) {
    const admission = operation.admission?.state;
    const held = operation.resource.moderationStatus && operation.resource.moderationStatus !== 'clean';
    if (admission === 'not_queued') {
      if (!upload || !file || !retry) return { state: file && upload ? 'retry' : 'stored_no_file', resourceId: operation.resource.id,
        message: file && upload ? 'The file is stored and held. Its check has not started. Retry the same upload to start the check.'
          : 'The file is stored and held, but its check has not started. This page no longer holds the file for a safe retry. You can open the saved upload to remove it.' };
    } else {
      if (held && !['queued', 'decided', 'withdrawn'].includes(admission)) throw new Error('unconfirmed admission');
      return { state: 'settled', result: { resource: operation.resource, pending: admission === 'queued', admission: operation.admission,
        _moderation: operation._moderation, outcome: operation.outcome, links: operation.links, changedScopes: operation.changedScopes } };
    }
  } else if (operation.state !== 'not_found') throw new Error('unconfirmed operation');
  if (upload && !file) return { state: 'missing_file', message: 'No saved addition was found. The file is no longer held on this page. Keep the text as a draft, then choose the file again.' };
  if (!retry) return { state: 'retry', message: 'No saved addition was found. You can retry the same addition.' };
  let result;
  try {
    result = upload ? await api.uploadResource(verseId, { ...pending.body, file }, pending.operationId)
      : await api.createResource(verseId, pending.body, pending.operationId);
  } catch (error) {
    if (live() && error.response?.data?.code === 'operation_committed_unavailable') return { state: 'removed', message: 'This addition was saved, then removed from the library. Nothing new was added.' };
    // A previous uncertain write still owns the journal. Stop sending these
    // bytes, but leave its status available for a later read-only check.
    if (live() && unusableFileError(error)) return { state: 'file_refused', message: unusableFileMessage(error.response.data.code) };
    throw error;
  }
  if (!live()) return { state: 'stale' };
  if (!result?.resource?.id) throw new Error('unconfirmed addition');
  if (result.resource.moderationStatus && result.resource.moderationStatus !== 'clean'
    && !['queued', 'decided', 'withdrawn'].includes(result.admission?.state)) throw new Error('unconfirmed admission');
  return { state: 'settled', result };
}
