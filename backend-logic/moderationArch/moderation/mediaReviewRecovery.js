import { supabase } from '../../shared/db.js';
import { queueForMediaReview } from './asyncMediaReview.js';
import { fetchAndNormalize } from './subjectNormalizer.js';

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

/**
 * PS-SAFE-API-002 (owner, 29 Oct: "re-create missing jobs for held subjects").
 * A gate-held subject (pending_review, media check required) whose review job
 * was never created (its enqueue failed) would stay held forever: the dispatch
 * above only wakes EXISTING jobs. This rebuilds each such subject from its
 * stored row and queues its media again (idempotent: one job per subject and
 * URL). Bounded per tick; a failure is reported, never swallowed.
 */
export async function recreateMissingMediaJobs({ db = supabase, normalize = fetchAndNormalize, queue = queueForMediaReview,
  pageSize = 200, maxPages = 5 } = {}) {
  let recreated = 0, checked = 0;
  const failures = [];
  for (let page = 0; page < maxPages; page += 1) {
    const { data: held, error } = await db.from('moderation_subject_state').select('subject_type,subject_id')
      .eq('decision_state', 'pending_review').eq('metadata->publicationGate->checks->media->>required', 'true')
      .order('subject_type').order('subject_id').range(page * pageSize, page * pageSize + pageSize - 1);
    if (error) throw error;
    if (!held?.length) break;
    checked += held.length;
    const { data: jobs, error: jobError } = await db.from('moderation_media_jobs').select('subject_type,subject_id')
      .in('subject_id', [...new Set(held.map((row) => String(row.subject_id)))]);
    if (jobError) throw jobError;
    const withJob = new Set((jobs || []).map((job) => `${job.subject_type}:${job.subject_id}`));
    for (const row of held) {
      if (withJob.has(`${row.subject_type}:${row.subject_id}`)) continue;
      try {
        const subject = await normalize(row.subject_type, row.subject_id);
        if (!subject) continue; // gone since: nothing left to review
        await queue(subject, { throwOnError: true });
        recreated += 1;
      } catch (err) {
        failures.push({ subjectType: row.subject_type, code: err?.code || 'requeue_failed' });
      }
    }
    if (held.length < pageSize) break;
  }
  if (failures.length) {
    throw Object.assign(new Error('missing_media_jobs_not_recreated'), { code: 'missing_media_jobs_not_recreated', recreated, failures: failures.length });
  }
  return { checked, recreated };
}
