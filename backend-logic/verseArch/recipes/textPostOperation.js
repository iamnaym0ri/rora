// PS-FUNC-IOS-722: a text post and its receipt commit together. No absence is
// permission to mint another key. Receipts contain identifiers, not draft text.
import { supabase } from '../../shared/db.js';
import { requestOperation, OPERATION_RETENTION_MS } from '../../roraArch/reliability/operationIdentity.js';
import { verifierDigest, parseVerifier, constantTimeEqual } from '../../shared/protectedData.js';
export const TEXT_POST_OPERATION_VERSION = 'verse-text-post-2026-11-05.1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const textOperationError = (status, code) => Object.assign(new Error(code), { status, code });
export function textOperationIdentity(id, scope) {
  if (!UUID.test(String(id || ''))) throw textOperationError(400, 'invalid_operation_identity');
  return { id: String(id).toLowerCase(), userId: Number(scope.userId), personaId: Number(scope.personaId),
    target: { kind: 'verse_post', verseType: scope.verseType, verseId: scope.verseId ?? null } };
}
export async function requestTextPostOperation(req, scope) {
  const id = req.get?.('Idempotency-Key') || req.headers?.['idempotency-key'];
  if (!id) return null; // Unkeyed older clients keep their contract.
  const identity = textOperationIdentity(id, scope);
  const fingerprint = await requestOperation({ headers: { 'idempotency-key': id },
    body: { fields: req.body, scope: identity.target, personaId: identity.personaId }, params: {}, files: [] }, scope.userId, 'main_post');
  return { ...fingerprint, ...identity };
}
export async function readTextPostReceipt(op, db = supabase) {
  const { data, error } = await db.from('verse_text_post_operations').select('*')
    .eq('user_id', op.userId).eq('operation_id', op.id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (Number(data.persona_id) !== op.personaId || data.verse_type !== op.target.verseType
    || String(data.verse_id ?? '') !== String(op.target.verseId ?? '')) throw textOperationError(409, 'text_post_operation_conflict');
  if (op.requestHash) {
    const kid = parseVerifier(data.request_hash)?.kid;
    const expected = kid ? verifierDigest({ purpose: 'client-operation', context: op.context, secret: op.secret, kid }) : op.requestHash;
    if (!constantTimeEqual(data.request_hash, expected)) throw textOperationError(409, 'text_post_operation_conflict');
  }
  return data;
}
export async function commitTextPost(op, row, db = supabase) {
  const { data, error } = await db.rpc('commit_verse_text_post_v1', {
    p_user: op.userId, p_operation: op.id, p_persona: op.personaId,
    p_verse_type: op.target.verseType, p_verse_id: op.target.verseId == null ? null : String(op.target.verseId),
    p_request_hash: op.requestHash, p_post: row,
  });
  if (error) {
    if (error.message === 'text_post_operation_conflict') throw textOperationError(409, error.message);
    throw error;
  }
  if (!data || !['committed', 'refused', 'expired'].includes(data.state)) throw textOperationError(503, 'text_post_operation_unavailable');
  // A competing request may have refused/expired, or the post was deleted.
  if (!data.post) return { operationReplayed: true };
  Object.defineProperty(data.post, 'operationReplayed', { value: data.replayed === true });
  return data.post;
}
export async function textPostOutcome(op, project, db = supabase, now = Date.now()) {
  const receipt = await readTextPostReceipt(op, db);
  const operation = { version: TEXT_POST_OPERATION_VERSION, id: op.id, target: op.target,
    personaId: String(op.personaId), state: 'unknown', canReplay: false };
  if (!receipt) return { status: 200, body: { ok: false, operation } };
  if (!Number.isFinite(Date.parse(receipt.created_at))) throw textOperationError(503, 'text_post_operation_unavailable');
  if (Date.parse(receipt.created_at) + OPERATION_RETENTION_MS <= now) {
    return { status: 410, body: { ok: false, operation: { ...operation, state: 'expired' } } };
  }
  if (receipt.state === 'refused') return { status: 422, body: { ok: false, code: 'content_refused',
    error: 'This post cannot be published.', operation: { ...operation, state: 'refused' } } };
  if (receipt.state !== 'committed' || !receipt.post_id) throw textOperationError(503, 'text_post_operation_unavailable');
  const post = await project(String(receipt.post_id));
  return { status: 200, body: { ok: true, committed: true, postId: String(receipt.post_id),
    ...(post ? { post } : {}), operation: { ...operation, state: post ? 'committed' : 'committed_unavailable' } } };
}
export function sendTextPostError(res, error, op = null) {
  const known = ['invalid_operation_identity', 'text_post_operation_conflict', 'text_post_operation_denied'].includes(error?.code);
  return res.status(known ? error.status : 503).json({ ok: false,
    code: known ? error.code : 'text_post_operation_unavailable',
    ...(op ? { operation: { version: TEXT_POST_OPERATION_VERSION, id: op.id, target: op.target,
      state: known ? (error.status === 409 ? 'conflict' : 'denied') : 'unavailable', canReplay: false } } : {}) });
}
