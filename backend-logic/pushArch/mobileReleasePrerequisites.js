import { supabase } from '../shared/db.js';
// Always enforced before the production listener, irrespective of push flags.
// The RPC only reads pg_catalog; it never invokes purge, claim or send.
export async function assertMobileSchemaReady(db = supabase) {
  // `phase7-recovery-v1` is `phase6-actions-v1` plus the fair-recovery read
  // the dispatcher now calls. A database carrying only the Phase 6 migration
  // answers `schema_contract` here and blocks the rollout, which is the point.
  const { data, error } = await db.rpc('mobile_release_prerequisites_v1', { required_contract: 'phase7-recovery-v1' });
  if (error || !Array.isArray(data) || data.length) {
    const missing = error ? ['mobile_release_prerequisites_v1 unavailable'] : data || ['invalid preflight response'];
    throw Object.assign(new Error(`Mobile schema prerequisite failed: ${missing.join(', ')}. Apply reviewed migrations before code rollout.`),
      { code: 'mobile_schema_prerequisite', missing });
  }
  return { ready: true };
}
