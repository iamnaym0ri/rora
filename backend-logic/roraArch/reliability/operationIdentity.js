import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { supabase } from '../../shared/db.js';
import { verifierDigest, parseVerifier, constantTimeEqual } from '../../shared/protectedData.js';
export const OPERATION_TABLES = Object.freeze({ main_message: 'main_messages', main_post: 'rora_posts', main_comment: 'rora_comments' });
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
  return ['operation_target_unavailable','invalid_operation_identity','idempotency_conflict','operation_expired','operation_committed_unavailable','attachment_unavailable'].includes(error?.code)
    ? {status:error.status,body:{code:error.code,message:error.code==='idempotency_conflict'?'This retry differs from the original submission. Recover the original before sending again.':'This submission cannot be retried.',...(error.committed?{committed:true}:{})}} : null;
}
