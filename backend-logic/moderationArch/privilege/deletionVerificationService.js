import { supabase } from '../../shared/db.js';

export const COPY_CATEGORIES = Object.freeze(['managed_media', 'staff_records', 'backups', 'provider_derivatives', 'historical_copies']);
const fail = (status, code) => Object.assign(new Error('Deletion verification unavailable; refresh and try again'), { status, code });
export function verificationDecision(body = {}) {
  const revision = Number(body.revision);
  if (!Number.isSafeInteger(revision) || revision < 0) throw fail(400, 'invalid_verification');
  if (revision > 0 && body.action === 'verified' && body.category == null && body.count == null) return { revision, action: 'verified', category: null, count: null };
  const count = Number(body.count);
  if (body.action === 'copies_found' && COPY_CATEGORIES.includes(body.category) && Number.isSafeInteger(count) && count >= 1 && count <= 1000000) {
    return { revision, action: 'copies_found', category: body.category, count };
  }
  throw fail(400, 'invalid_verification');
}

export async function listDeletionVerifications({ db = supabase, after = null, state = 'open' } = {}) {
  let query = db.from('account_deletion_verifications')
    .select('request_id,completed_at,inventory,state,copy_findings,revision,verified_by,verified_at,system_outcome,system_check,system_check_due_at')
    .not('completed_at', 'is', null).order('request_id').limit(101);
  if (state !== 'all') query = query.neq('state', 'verified');
  if (after != null) query = query.gt('request_id', after);
  const { data, error } = await query;
  if (error) throw fail(503, 'deletion_verification_unavailable');
  const items = (data || []).slice(0, 100);
  return { items, next: data?.length > 100 ? items.at(-1).request_id : null };
}

export async function recordDeletionVerification({ actor, requestId, decision, db = supabase }) {
  const { data, error } = await db.rpc('record_deletion_verification_v1', {
    p_actor: actor.id, p_request: requestId, p_revision: decision.revision,
    p_action: decision.action, p_category: decision.category, p_count: decision.count,
  });
  if (error) {
    const match = String(error.message || '').match(/deletion_verification_(not_authorized|not_found|changed|invalid)/);
    if (match) throw fail({ not_authorized: 403, not_found: 404, changed: 409, invalid: 400 }[match[1]], match[0]);
    throw fail(503, 'deletion_verification_unavailable');
  }
  return data;
}
