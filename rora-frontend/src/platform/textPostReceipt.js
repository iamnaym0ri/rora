import { boundedStageTask } from './stageTransport.js';

export const TEXT_POST_RECEIPT_VERSION = 'verse-text-post-2026-11-05.1';
const positiveId = value => /^[1-9]\d*$/.test(String(value ?? ''));
const verseType = value => {
  const type = String(value ?? '').trim().toLowerCase();
  return type === 'aesthetic' ? 'aesthetics' : type;
};
const verseId = value => value == null ? null : positiveId(value) ? String(value) : undefined;
export const sameTextPostTarget = (a, b) => a?.kind === 'verse_post' && b?.kind === 'verse_post'
  && !!verseType(a.verseType) && verseType(a.verseType) === verseType(b.verseType)
  && verseId(a.verseId) !== undefined && verseId(a.verseId) === verseId(b.verseId);

// Identity and authority come from the authenticated, scoped server response.
// Never turn an untyped error, missing operation or mismatched receipt into a
// publication, an absence verdict or permission for a second Create.
export function textPostReceipt(response, row, account, { creation = false } = {}) {
  const data = response?.data, op = data?.operation;
  const base = { state: 'unknown', textOnly: true, receiptUnavailable: true,
    operationId: row.id, draftSnapshot: row.draftSnapshot };
  // Only the direct Create response (or its already validated durable receipt)
  // can use the legacy shape. An untyped status response is never a receipt.
  if (creation && !Object.hasOwn(data || {}, 'operation')) {
    const post = data?.post;
    if (response?.status === 422 && data?.ok === false && data?.code === 'content_refused') {
      return { ...base, state: 'text_refused' };
    }
    if (response?.status === 200 && data?.ok === true && positiveId(data.postId)
      && post && String(post.id) === String(data.postId)
      && (post.user_id == null || String(post.user_id) === String(account))
      && (post.verse_subaccount_id == null || !row.personaId || String(post.verse_subaccount_id) === String(row.personaId))
      && (post.verse_type == null || verseType(post.verse_type) === verseType(row.target.verseType))
      && (post.verse_id == null || verseId(post.verse_id) === verseId(row.target.verseId))) {
      return { ...base, state: 'published', receiptUnavailable: false,
        receipt: { status: response.status, data }, personaId: post.verse_subaccount_id || row.personaId };
    }
    return base;
  }
  if (op?.version !== TEXT_POST_RECEIPT_VERSION || typeof op.id !== 'string' || op.id.toLowerCase() !== row.id.toLowerCase()
    || op.canReplay !== false || !sameTextPostTarget(op.target, row.target)) return base;
  if (['committed', 'committed_unavailable', 'refused', 'expired'].includes(op.state)
    && (!positiveId(op.personaId) || row.personaId && String(row.personaId) !== String(op.personaId))) return base;
  if (response.status === 422 && data.ok === false && data.code === 'content_refused' && op.state === 'refused') {
    return { ...base, state: 'text_refused' };
  }
  if (response.status === 410 && data.ok === false && op.state === 'expired') return { ...base, state: 'text_expired' };
  if (response.status !== 200 || data.ok !== true || data.committed !== true || !positiveId(data.postId)) return base;
  if (op.state === 'committed_unavailable') {
    if (data.post != null) return base;
  } else if (op.state === 'committed') {
    const post = data.post;
    if (!post || String(post.id) !== String(data.postId)
      || post.user_id != null && String(post.user_id) !== String(account)
      || post.verse_subaccount_id != null && String(post.verse_subaccount_id) !== String(op.personaId)
      || post.verse_type != null && verseType(post.verse_type) !== verseType(row.target.verseType)
      || post.verse_id != null && verseId(post.verse_id) !== verseId(row.target.verseId)) return base;
  } else return base;
  return { ...base, state: 'published', receiptUnavailable: false,
    receipt: { status: response.status, data }, personaId: op.personaId };
}

export async function readTextPostReceipt(http, row, account, timeout = 30_000) {
  let response;
  try {
    response = await boundedStageTask(options => http.get(
      `/verses/aesthetic/posts/operations/${encodeURIComponent(row.id)}`, {
        ...options, params: { verseType: row.target.verseType,
          ...(row.target.verseId == null ? {} : { verseId: row.target.verseId }) },
        headers: { 'Cache-Control': 'no-store' },
      }), { timeout });
  } catch (error) { response = error?.response; }
  if (response?.status === 404) return { state: 'unsupported', textOnly: true, receiptUnavailable: true,
    operationId: row.id, draftSnapshot: row.draftSnapshot };
  return textPostReceipt(response, row, account);
}
