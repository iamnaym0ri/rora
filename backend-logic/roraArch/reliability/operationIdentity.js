import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { supabase } from '../../shared/db.js';
import { verifierDigest, parseVerifier, constantTimeEqual } from '../../shared/protectedData.js';
// MAIN-B5 C5-1.4 adds comment edits and Profile Verse comments. An edit's
// receipt names the edited comment; its row is read back like a create's.
export const OPERATION_TABLES = Object.freeze({
  main_message: 'main_messages', main_post: 'rora_posts', main_comment: 'rora_comments',
  main_comment_edit: 'rora_comments', profile_verse_comment: 'profile_verse_comments',
  profile_verse_comment_edit: 'profile_verse_comments',
});
export const OPERATION_RETENTION_MS = 30 * 24 * 3600_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (status,code) => Object.assign(new Error(code),{status,code});
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value==='object') return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
  return value;
}
export async function requestOperation(req,userId,kind) {
  const key = req.get?.('Idempotency-Key') || req.headers?.['idempotency-key'];
  if (!key) return null; // Older clients retain their existing request contract.
  if (!UUID.test(String(key)) || !OPERATION_TABLES[kind]) throw fail(400,'invalid_operation_identity');
  const files=[];
  for (const file of req.files || []) {
    const bytes=file.buffer || (file.path && await readFile(file.path));
    if (!bytes) throw fail(400,'attachment_unavailable');
    files.push({name:file.originalname,type:file.mimetype,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
  }
  // Keyed fingerprint: low-entropy private draft text is not exposed to an
  // offline dictionary attack by copying a plain content hash into the ledger.
  const secret=JSON.stringify(canonical({kind,body:req.body,params:req.params || {},files}));
  const context=`${Number(userId)}:${kind}:${String(key).toLowerCase()}`;
  const requestHash=verifierDigest({purpose:'client-operation',context,secret});
  return {id:String(key).toLowerCase(),userId:Number(userId),kind,requestHash,secret,context};
}
export async function operationReceipt(operation,db=supabase) {
  if (!operation) return null;
  const {data,error}=await db.from('client_operation_receipts').select('result_id,request_hash,created_at')
    .eq('user_id',operation.userId).eq('kind',operation.kind).eq('operation_id',operation.id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (operation.requestHash) {
    const kid=parseVerifier(data.request_hash)?.kid;
    const expected=kid ? verifierDigest({purpose:'client-operation',context:operation.context,secret:operation.secret,kid}) : operation.requestHash;
    if (!constantTimeEqual(data.request_hash,expected)) throw fail(409,'idempotency_conflict');
  }
  if (Date.parse(data.created_at)+OPERATION_RETENTION_MS<=Date.now()) throw fail(410,'operation_expired');
  return data;
}
export async function readOperationResult(operation,db=supabase) {
  const receipt=await operationReceipt(operation,db);
  if (!receipt) return null;
  const {data,error}=await db.from(OPERATION_TABLES[operation.kind]).select('*').eq('id',receipt.result_id).maybeSingle();
  if (error) throw error;
  if (!data) throw Object.assign(fail(410,'operation_committed_unavailable'),{committed:true});
  Object.defineProperty(data,'operationReplayed',{value:true});
  return data;
}
export function operationColumns(operation) {
  return operation ? {client_operation_id:operation.id,client_request_hash:operation.requestHash} : {};
}
export async function insertOperationRow(table,payload,operation,{db=supabase,select='*'}={}) {
  const {data,error}=await db.from(table).insert({...payload,...operationColumns(operation)}).select(select).single();
  if (error?.code==='23505' && operation) {
    const existing=await readOperationResult(operation,db);
    if (existing) return existing;
  }
  if (error) throw error;
  return data;
}
export function operationError(error) {
  return ['operation_target_unavailable','invalid_operation_identity','idempotency_conflict','operation_expired','operation_committed_unavailable','attachment_unavailable','reliable_operation_unavailable'].includes(error?.code)
    ? {status:error.status,body:{code:error.code,message:error.code==='idempotency_conflict'?'This retry differs from the original submission. Recover the original before sending again.'
      :error.code==='reliable_operation_unavailable'?'This change could not be saved reliably right now. Nothing was changed; try again shortly.':'This submission cannot be retried.',...(error.committed?{committed:true}:{})}} : null;
}

// ─── Cancellation (IMPLEMENTATION-CONTRACTS §3.7, §4.2) ─────────────────────
// A tombstone is written by `cancel_client_operation_v1` under the same
// advisory lock as the receipt trigger and the main_messages insert guard, so a
// cancelled operation can never commit later, and an operation that already
// committed is answered `committed` (never "recalled"). Only main_message
// inserts are guarded in the database, so only they can be cancelled.
export const CANCELLABLE_OPERATION_KINDS = Object.freeze(new Set(['main_message']));
const missingSchema = error => ['42P01','42883','PGRST202','PGRST205'].includes(String(error?.code || ''))
  || /does not exist|could not find the (function|table)/i.test(String(error?.message || ''));

/** True when this operation is tombstoned. A schema without tombstones has none. */
export async function operationTombstoned(operation, db = supabase) {
  if (!operation) return false;
  const { data, error } = await db.from('client_operation_tombstones').select('operation_id')
    .eq('user_id', operation.userId).eq('kind', operation.kind).eq('operation_id', operation.id).maybeSingle();
  if (error) {
    if (missingSchema(error)) return false;
    throw error;
  }
  return Boolean(data);
}

/**
 * Cancel an operation: `{state:'cancelled'}` or `{state:'committed', resultId}`.
 * Throws `operation_cancel_unavailable` when the database cannot cancel.
 * `reason` (optional) is recorded on the tombstone; the client's cancel keeps
 * the function's default ('client_cancelled').
 */
export async function cancelOperation({ userId, kind, id, reason = null }, db = supabase) {
  const args = { p_user: Number(userId), p_kind: kind, p_operation: id };
  if (reason) args.p_reason = String(reason).slice(0, 80);
  const { data, error } = await db.rpc('cancel_client_operation_v1', args);
  if (error) {
    throw Object.assign(new Error('operation_cancel_unavailable'), {
      code: 'operation_cancel_unavailable', status: 503, schemaMissing: missingSchema(error), cause: error,
    });
  }
  const row = Array.isArray(data) ? data[0] : data;
  const state = String((typeof row === 'string' ? row : row?.state ?? row?.result ?? row?.cancel_client_operation_v1) || '').toLowerCase();
  const resultId = row && typeof row === 'object' ? (row.result_id ?? row.resultId ?? row.message_id ?? row.messageId ?? null) : null;
  if (state === 'cancelled' || state === 'committed') return { state, resultId: resultId == null ? null : String(resultId) };
  throw Object.assign(new Error('operation_cancel_unavailable'), { code: 'operation_cancel_unavailable', status: 503 });
}
