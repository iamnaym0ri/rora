// held-text-2026-10-30.6. A review receipt is not a published comment.
export const HELD_TEXT_PATH = '/rora/main/held-text';
export const HELD_TEXT_COPY = "This message can't be sent until it's reviewed.";
export const HELD_TEXT_UNKNOWN_COPY = 'Delivery could not be confirmed. Check the conversation before sending again.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function commentHeldTarget(resource) {
  const path = resource?.endpoint || '';
  let match = /^\/rora\/main\/(?:feed\/posts|posts|content)\/([^/]+)\/interaction$/.exec(path);
  if (match) return { surface: 'main_comment', target: { type: 'post', id: decodeURIComponent(match[1]) }, context: { postId: decodeURIComponent(match[1]) } };
  match = /^\/rora\/main\/(?:profile\/)?verses\/([^/]+)\/comments$/.exec(path);
  if (match) return { surface: 'verse_card_comment', target: { type: 'verse_card', id: decodeURIComponent(match[1]) }, context: { verseId: decodeURIComponent(match[1]) } };
  match = /^\/verses\/([^/]+)\/(reader|showcase)\/works\/([^/]+)\/discussion$/.exec(path);
  if (match) return { surface: `${match[2]}_comment`, target: { type: `${match[2]}_work`, id: decodeURIComponent(match[3]) }, context: { verseId: decodeURIComponent(match[1]), workId: decodeURIComponent(match[3]) } };
  return null;
}
export const commentHeldEditTarget = (scope, commentId) => scope && commentId != null ? {
  ...scope, target: { type: scope.surface, id: String(commentId) }, context: { ...scope.context, commentId: String(commentId) },
} : null;
const contextMatches = (item, scope) => Object.entries(scope.context || {}).every(([key, value]) => item?.context?.[key] === value);
const matches = (item, scope) => scope && item?.surface === scope.surface
  && item.target?.type === scope.target.type && typeof item.target?.id === 'string' && item.target.id === scope.target.id && contextMatches(item, scope);
const identity = (item, scope) => matches(item, scope) && typeof item.heldId === 'string' && UUID.test(item.heldId);
// Keep the exact operation namespace and field receipt across ACKs and reads.
// Older unkeyed receipts remain readable; present metadata must be well formed.
function metadata(data) {
  const result = {};
  if (data.context != null) result.context = { ...data.context };
  for (const field of ['heldFields', 'notApplied']) {
    if (data[field] == null) continue;
    if (!Array.isArray(data[field]) || data[field].some(value => typeof value !== 'string' || !value)
      || new Set(data[field]).size !== data[field].length) throw Error('Review details are unavailable.');
    result[field] = [...data[field]];
  }
  if (data.operation != null) {
    const { scope, id } = data.operation;
    if (typeof scope !== 'string' || !scope || (id !== null && !UUID.test(id || ''))
      || (data.operationId != null && data.operationId !== id)) throw Error('Review operation could not be matched.');
    result.operation = { scope, id };
    result.operationId = id;
  }
  if (Object.hasOwn(data, 'committed')) {
    if (![true, false, null].includes(data.committed)) throw Error('Review outcome is unavailable.');
    const expected = data.state === 'released' ? true : ['refused', 'release_failed', 'expired', 'cancelled'].includes(data.state) ? false : null;
    if (data.committed !== expected) throw Error('Review outcome could not be matched.');
    result.committed = data.committed;
  }
  if (data.reason != null) {
    if (typeof data.reason !== 'string') throw Error('Review outcome is unavailable.');
    result.reason = data.reason;
  }
  if (data.deliveryUnconfirmed != null) {
    if (typeof data.deliveryUnconfirmed !== 'boolean') throw Error('Review outcome is unavailable.');
    result.deliveryUnconfirmed = data.deliveryUnconfirmed;
  }
  return result;
}
// .6 final decisions fence every later write. Older ambiguous projections
// remain unknown; a missing record or matching canonical text proves nothing.
export function heldTextDisposition(item) {
  if (item?.committed === true || item?.state === 'released') return 'sent';
  if (item?.reason === 'operation_committed') return 'unknown';
  if (item?.committed === false && ['refused', 'release_failed', 'expired', 'cancelled'].includes(item.state)) return 'unsent';
  return 'unknown';
}
export function heldTextReceipt(response, scope, { recovered = false, text = '', kind = 'create', now = () => new Date() } = {}) {
  const data = response?.data;
  if (data?.code !== 'content_held') return null;
  if ((!recovered && response.status !== 202) || (recovered && response.status != null && ![200, 202].includes(response.status))
    || data.ok !== true || data.held !== true || !identity(data, scope) || !['create', 'edit'].includes(kind)
    || (data.kind != null && data.kind !== kind) || typeof text !== 'string' || !text.trim()) {
    throw Error('The review receipt could not be matched. Your saved text is kept.');
  }
  return { heldId: data.heldId, ...scope, ...metadata(data), kind, text, state: 'held', createdAt: now().toISOString() };
}
// Surface-only server reads contain multiple discussions and edited-item
// targets. Fence by parent context before accepting any text into this view.
export function commentHeldItems(data, scope) {
  if (!scope || data?.ok !== true || !Array.isArray(data.items)) throw Error('Review status is unavailable.');
  const items = data.items.filter(item => item?.surface === scope.surface && contextMatches(item, scope));
  if (new Set(items.map(item => item.heldId)).size !== items.length) throw Error('Review status is unavailable.');
  return items.flatMap(item => heldTextItems({ ok: true, items: [item] }, item.kind === 'edit'
    ? commentHeldEditTarget(scope, item.context?.commentId) : scope));
}

// The action-status route returns a root 202 envelope, without `ok` or
// `result`. Normalize only after matching its original operation identity.
// Published receipts keep their existing wrapper and semantics.
export function heldOperationResult(response, operationId) {
  const data = response?.data;
  if (response?.status === 202 || data?.held === true || data?.code === 'content_held') {
    if (response?.status !== 202 || data?.code !== 'content_held' || data.held !== true || data.state !== 'held'
      || data.operationId !== operationId || !UUID.test(data.heldId || '') || !['create', 'edit'].includes(data.kind)) {
      throw Error('The review status could not be matched. Your saved submission is kept.');
    }
    return { status: 202, data: { ...data, ok: true }, reconciled: true };
  }
  return { data: data?.result, reconciled: true };
}
export function heldTextItems(data, scope) {
  if (data?.ok !== true || !Array.isArray(data.items)
    || data.items.some(item => !identity(item, scope) || item.state !== 'held' || !['create', 'edit'].includes(item.kind)
      || typeof item.text !== 'string' || typeof item.createdAt !== 'string' || !Number.isFinite(Date.parse(item.createdAt)))) throw Error('Review status is unavailable.');
  if (new Set(data.items.map(item => item.heldId)).size !== data.items.length) throw Error('Review status is unavailable.');
  return data.items.map(item => ({ heldId: item.heldId, ...scope, ...metadata(item), kind: item.kind, text: item.text, state: 'held', createdAt: item.createdAt }));
}

// Atomic read: an incomplete/looping chain must never erase earlier holds or
// masquerade as a decision. The caller retains its old view on any failure.
export async function readHeldTextPages(http, params, { signal, current = () => true } = {}) {
  const items = [], cursors = new Set(), ids = new Set();
  let cursor;
  do {
    if (signal?.aborted || !current()) throw Error('Review read retired.');
    const response = await http.get(HELD_TEXT_PATH, { params: { ...params, limit: 50, ...(cursor ? { cursor } : {}) }, signal });
    if (signal?.aborted || !current()) throw Error('Review read retired.');
    const data = response.data;
    if (data?.ok !== true || !Array.isArray(data.items) || !(data.nextCursor === null || typeof data.nextCursor === 'string' && data.nextCursor)) throw Error('Incomplete review status.');
    for (const item of data.items) {
      if (!UUID.test(item?.heldId || '') || ids.has(item.heldId)) throw Error('Review records could not be matched.');
      ids.add(item.heldId); items.push(item);
    }
    cursor = data.nextCursor;
    if (cursor && (cursors.has(cursor) || cursors.size >= 99 || items.length > 10000)) throw Error('Incomplete review status.');
    cursors.add(cursor);
  } while (cursor);
  return { ok: true, items };
}

// Exact held identity only. A missing held record cannot prove that a normal
// unreceipted edit did not commit. In particular, never replay a native edit.
export async function readHeldOperation(http, operation, scope, options = {}) {
  if (!operation?.scope || !UUID.test(operation.id || '')) throw Error('Review operation is unavailable.');
  const response = await http.get(`${HELD_TEXT_PATH}/operation`, { ...options, params: { scope: operation.scope, operationId: operation.id } });
  const item = response?.data?.item;
  if (response.status !== 200 || response.data.ok !== true || !identity(item, scope)
    || item.operation?.scope !== operation.scope || item.operation?.id !== operation.id
    || !['held', 'released', 'refused', 'release_failed', 'expired', 'cancelled', 'unresolved'].includes(item.state)) throw Error('Review operation could not be matched.');
  const detail = metadata(item);
  if (item.state === 'held') return heldTextItems({ ok: true, items: [item] }, scope)[0];
  // Keep the database decision with the exact identity. It never authorizes
  // replay under this operation; a deliberate new submission needs a new ID.
  return { heldId: item.heldId, ...scope, ...detail, kind: item.kind, state: item.state, reason: item.reason };
}
