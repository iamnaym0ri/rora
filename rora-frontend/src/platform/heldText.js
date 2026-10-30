// held-text-2026-10-30.4. A review receipt is not a published comment.
export const HELD_TEXT_PATH = '/rora/main/held-text';
export const HELD_TEXT_COPY = "This message can't be sent until it's reviewed.";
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
export function heldTextReceipt(response, scope, { recovered = false, text = '', kind = 'create', now = () => new Date() } = {}) {
  const data = response?.data;
  if (data?.code !== 'content_held') return null;
  if ((!recovered && response.status !== 202) || (recovered && response.status != null && ![200, 202].includes(response.status))
    || data.ok !== true || data.held !== true || !identity(data, scope) || !['create', 'edit'].includes(kind)
    || (data.kind != null && data.kind !== kind) || typeof text !== 'string' || !text.trim()) {
    throw Error('The review receipt could not be matched. Your saved text is kept.');
  }
  return { heldId: data.heldId, ...scope, kind, text, state: 'held', createdAt: now().toISOString() };
}
// Surface-only server reads contain multiple discussions and edited-item
// targets. Fence by parent context before accepting any text into this view.
export function commentHeldItems(data, scope) {
  if (!scope || data?.ok !== true || !Array.isArray(data.items) || data.items.length > 50) throw Error('Review status is unavailable.');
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
  if (data?.ok !== true || !Array.isArray(data.items) || data.items.length > 50
    || data.items.some(item => !identity(item, scope) || item.state !== 'held' || !['create', 'edit'].includes(item.kind)
      || typeof item.text !== 'string' || typeof item.createdAt !== 'string' || !Number.isFinite(Date.parse(item.createdAt)))) throw Error('Review status is unavailable.');
  if (new Set(data.items.map(item => item.heldId)).size !== data.items.length) throw Error('Review status is unavailable.');
  return data.items.map(({ heldId, kind, text, createdAt }) => ({ heldId, ...scope, kind, text, state: 'held', createdAt }));
}
