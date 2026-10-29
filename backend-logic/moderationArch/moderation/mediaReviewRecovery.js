import { supabase } from '../../shared/db.js';
import { queueForMediaReview } from './asyncMediaReview.js';
import { fetchAndNormalize } from './subjectNormalizer.js';
import { logger } from '../../shared/logger.js';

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
 *
 * The iMac's review of bd51af75: paging the held set from page zero every tick
 * and dropping subjects with jobs AFTER the limit let a stable first 1,000
 * held-with-job subjects starve a later one forever. Now:
 *   - migration 08's held_subjects_missing_media_jobs_v1 applies "no job"
 *     BEFORE the limit (a recreated subject drops out of the next answer);
 *   - the keyset cursor below carries across ticks and wraps at the end, so a
 *     subject that keeps failing never holds the ones after it back;
 *   - before migration 08 exists, a bounded scan whose page also rotates
 *     across ticks (so it, too, reaches every held subject eventually).
 */
const MISSING_JOBS_FUNCTION = 'held_subjects_missing_media_jobs_v1';
const functionMissing = (error) => ['PGRST202', '42883'].includes(String(error?.code || ''));
/** Where the next tick starts, for this process. Rotates; resets at the end of the set. */
export const recoveryCursor = { after: null, page: 0 };
let fallbackLogged = false;

export async function recreateMissingMediaJobs({ db = supabase, normalize = fetchAndNormalize, queue = queueForMediaReview,
  pageSize = 200, maxPages = 5, cursor = recoveryCursor, log = logger } = {}) {
  const tally = { checked: 0, recreated: 0, failures: [] };
  const recreate = async (row) => {
    try {
      const subject = await normalize(row.subject_type, row.subject_id);
      if (!subject) return; // gone since: nothing left to review
      await queue(subject, { throwOnError: true });
      tally.recreated += 1;
    } catch (err) {
      tally.failures.push({ subjectType: row.subject_type, code: err?.code || 'requeue_failed' });
    }
  };

  let fallback = false;
  for (let page = 0; page < maxPages; page += 1) {
    const { data, error } = await db.rpc(MISSING_JOBS_FUNCTION, {
      p_after_type: cursor.after?.subjectType ?? null, p_after_id: cursor.after?.subjectId ?? null, p_limit: pageSize,
    });
    if (error && functionMissing(error)) { fallback = true; break; }
    if (error) throw error;
    const rows = data || [];
    tally.checked += rows.length;
    for (const row of rows) await recreate(row);
    if (rows.length < pageSize) { cursor.after = null; break; }
    const last = rows[rows.length - 1];
    cursor.after = { subjectType: last.subject_type, subjectId: last.subject_id };
  }
  if (fallback) {
    if (!fallbackLogged) {
      fallbackLogged = true;
      log.warn({ context: 'mediaReviewRecovery' }, 'Missing-job function absent (migration 08); using the rotating bounded scan');
    }
    await scanHeldSubjects({ db, pageSize, maxPages, cursor, recreate, tally });
  }

  if (tally.failures.length) {
    throw Object.assign(new Error('missing_media_jobs_not_recreated'), { code: 'missing_media_jobs_not_recreated', recreated: tally.recreated, failures: tally.failures.length });
  }
  return { checked: tally.checked, recreated: tally.recreated };
}

/** Before migration 08: page the held set (subjects with jobs dropped per page), starting where the last tick stopped. */
async function scanHeldSubjects({ db, pageSize, maxPages, cursor, recreate, tally }) {
  for (let i = 0; i < maxPages; i += 1) {
    const page = cursor.page;
    const { data: held, error } = await db.from('moderation_subject_state').select('subject_type,subject_id')
      .eq('decision_state', 'pending_review').eq('metadata->publicationGate->checks->media->>required', 'true')
      .order('subject_type').order('subject_id').range(page * pageSize, page * pageSize + pageSize - 1);
    if (error) throw error;
    if (!held?.length) { cursor.page = 0; break; }
    tally.checked += held.length;
    const { data: jobs, error: jobError } = await db.from('moderation_media_jobs').select('subject_type,subject_id')
      .in('subject_id', [...new Set(held.map((row) => String(row.subject_id)))]);
    if (jobError) throw jobError;
    const withJob = new Set((jobs || []).map((job) => `${job.subject_type}:${job.subject_id}`));
    for (const row of held) if (!withJob.has(`${row.subject_type}:${row.subject_id}`)) await recreate(row);
    cursor.page = held.length < pageSize ? 0 : page + 1;
    if (cursor.page === 0) break;
  }
}

/**
 * The essential `moderation_media` job. The dispatch of EXISTING jobs runs even
 * when re-creation fails (one subject's failure must not stall healthy jobs);
 * the run still fails truthfully afterwards, so the heartbeat records it.
 */
export async function runModerationMediaMaintenance({ recreate = recreateMissingMediaJobs, recover = recoverMediaReview } = {}) {
  let recreated = 0, recreateError = null;
  try { ({ recreated } = await recreate()); }
  catch (error) { recreateError = error; recreated = Number(error?.recreated || 0); }
  let result = null, dispatchError = null;
  try { result = await recover(); }
  catch (error) { dispatchError = error; }
  if (recreateError) throw recreateError;
  if (dispatchError) throw dispatchError;
  return { ...result, recreated };
}
