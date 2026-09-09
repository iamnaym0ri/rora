import { supabase } from '../../shared/db.js';

// No positive cache: acceptance of a deletion must affect existing sessions and
// already selected feed/AI packets. Failure stops delivery, including for staff
// in ordinary product routes; evidence access has its own audited authority.
export async function hiddenSubjectIds(subjectType, ids, db = supabase) {
  const unique = [...new Set(ids.filter((id) => id != null).map(String))];
  const hidden = new Set();
  for (let start = 0; start < unique.length; start += 200) {
    const { data, error } = await db.rpc('lifecycle_hidden_subjects', {
      p_type: subjectType, p_ids: unique.slice(start, start + 200),
    });
    if (error) throw Object.assign(new Error('Content availability cannot be verified'), { code: 'lifecycle_state_unavailable' });
    for (const row of data || []) hidden.add(String(row.subject_id));
  }
  return hidden;
}

export async function filterLifecycleContent(items, subjectType, getId = (item) => item.id, db = supabase) {
  if (!items?.length) return [];
  const hidden = await hiddenSubjectIds(subjectType, items.map(getId), db);
  return items.filter((item) => !hidden.has(String(getId(item))));
}

export async function getAccountLifecycle(userId) {
  const { data, error } = await supabase.from('account_deletion_requests')
    .select('status,requested_at,purge_after,forced,reason_code').eq('cleanup_user_id', userId)
    .in('status', ['pending', 'purging']).maybeSingle();
  if (error) throw Object.assign(new Error('Account availability cannot be verified'), { code: 'lifecycle_state_unavailable' });
  if (!data) return null;
  const { reason_code: reason, ...publicStatus } = data;
  return { ...publicStatus, eligibilityClosure: data.forced === true && ['confirmed_under_13', 'confirmed_under_16'].includes(reason) };
}
