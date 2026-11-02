// Diagnostic metadata only. Never retain prose, provider details, credentials
// or URLs. The explicit stage is needed to distinguish machine and human holds.
const keep = new Set(['id', 'postId', 'uploadId', 'operationId', 'messageId', 'threadId', 'senderId', 'slot', 'state', 'status', 'code', 'createdAt', 'visibleAt', 'moderationState', 'viewerVisibility', 'admissionStatus', 'visibility', 'publicationState', 'released', 'pending', 'failed', 'ok']);
export function responseMetadata(value) {
  if (Array.isArray(value)) return value.map(responseMetadata);
  if (!value || typeof value !== 'object') return undefined;
  return Object.fromEntries(Object.entries(value).flatMap(([key, item]) => {
    if (key === 'stage') return ['automated', 'human', 'uncertain'].includes(item) ? [[key, item]] : [];
    if (keep.has(key) && ['string', 'number', 'boolean'].includes(typeof item)) return [[key, item]];
    if (item && typeof item === 'object') return [[key, responseMetadata(item)]];
    return [];
  }));
}
