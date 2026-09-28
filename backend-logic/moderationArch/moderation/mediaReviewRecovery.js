import { supabase } from '../../shared/db.js';

// The worker can sleep between requests. Main enqueues do not create embedding
// work, so they need an independent durable scheduler tick to reach the consumer.
export async function recoverMediaReview({ db = supabase, fetchImpl = fetch, env = process.env, now = Date.now() } = {}) {
  const stale = new Date(now - 10 * 60_000).toISOString();
  const { data, error } = await db.from('moderation_media_jobs').select('id')
    .or(`status.eq.pending,and(status.eq.claimed,claimed_at.lt.${stale})`).limit(1).maybeSingle();
  if (error) throw error;
  if (!data) return { completed: 0 };
  const base = String(env.EMBED_WORKER_URL || env.RORA_EMBED_WORKER_URL || '').replace(/\/$/, '');
  const token = env.EMBED_WORKER_TOKEN || env.EMBED_TOKEN || env.AUTH_TOKEN;
  if (!base || !token) throw Object.assign(new Error('media_worker_unconfigured'), { code: 'media_worker_unconfigured' });
  const response = await fetchImpl(`${base}/moderation/scan-media?max_jobs=1`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }, redirect: 'error', signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw Object.assign(new Error('media_worker_unavailable'), { code: 'media_worker_unavailable' });
  const result = await response.json();
  if (result.ok !== true || result.errors > 0) throw Object.assign(new Error('media_worker_failed'), { code: 'media_worker_failed' });
  return { completed: Number(result.passed || 0) + Number(result.removed || 0) + Number(result.flagged || 0) };
}
