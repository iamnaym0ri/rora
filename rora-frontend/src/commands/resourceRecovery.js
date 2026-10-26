// C6-S2-RES-OPS. Reads never resend. An explicit retry repeats the journaled
// body and UUID, and uploads only reuse the exact File held by that operation.
export async function recoverResourceAddition({ api, verseId, pending, heldFile, retry = false, live = () => true }) {
  if (pending.keyed !== true) return { state: 'legacy', message: 'This older addition was sent without a recovery key. Check the library; it cannot be retried safely here.' };
  const { operation } = await api.getResourceOperation(verseId, pending.operationId);
  if (!live()) return { state: 'stale' };
  if (operation?.id !== pending.operationId) throw new Error('unconfirmed operation');
  if (operation.state === 'committed_removed') return { state: 'removed', message: 'This addition was saved, then removed from the library. Nothing was resent.' };
  if (operation.state === 'committed' && operation.resource?.id) {
    const held = operation.resource.moderationStatus !== 'clean';
    return { state: 'settled', result: { resource: operation.resource, pending: held, _moderation: operation._moderation },
      message: held ? 'The upload was received. Its review state is shown in the library.' : 'The saved addition is confirmed.' };
  }
  if (operation.state !== 'not_found') throw new Error('unconfirmed operation');
  const upload = ['file', 'image', 'pdf'].includes(pending.body.resource_type);
  const file = heldFile?.operationId === pending.operationId ? heldFile.file : null;
  if (upload && !file) return { state: 'missing_file', message: 'No saved addition was found. The file is no longer held on this page. Keep the text as a draft, then choose the file again.' };
  if (!retry) return { state: 'retry', message: 'No saved addition was found. You can retry the same addition.' };
  let result;
  try {
    result = upload
      ? await api.uploadResource(verseId, { ...pending.body, file }, pending.operationId)
      : await api.createResource(verseId, pending.body, pending.operationId);
  } catch (error) {
    if (live() && error.response?.data?.code === 'operation_committed_unavailable') return { state: 'removed', message: 'This addition was saved, then removed from the library. Nothing new was added.' };
    throw error;
  }
  if (!live()) return { state: 'stale' };
  if (!result?.resource?.id) throw new Error('unconfirmed addition');
  return { state: 'settled', result };
}
