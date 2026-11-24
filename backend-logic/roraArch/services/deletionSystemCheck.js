// REFINEMENT #2752 (owner, 24 Nov 2026): the automatic deletion verification. "Please let the system do that check and
// flag explicit ones." A completed erasure is checked by the system in every copy category; only an exception (a copy
// still present, a check it cannot read, a legal hold or a child-safety record) is left for a person. Waiting for a
// documented copy window to pass is normal and never alerts.
//
// The database side (migration 73) does the reads: deletion_system_evidence_v1 returns counts and booleans only (the
// erased account's id never leaves the database), record_system_deletion_verification_v1 records the outcome as a
// SYSTEM actor with an audit entry. This module decides, from that evidence and the documented windows.
import { supabase } from '../../shared/db.js';
import { flattenManifest } from '../contracts/accountDeletion.js';

const DAY_MS = 86_400_000;
export const CATEGORIES = Object.freeze(['managed_media', 'staff_records', 'backups', 'provider_derivatives', 'historical_copies']);
// Privacy Policy r19, "Retention, deletion and remaining copies" (Backups) and "Service providers and other recipients".
export const COPY_WINDOW_DAYS = Object.freeze({
  // At most one recovery copy per day for the last seven days, on the server and off-host (the off-host provider's
  // 7-day lifecycle rule). One more day covers the daily 04:15 UTC run and the provider's lifecycle pass.
  backups: 8,
  // The longest provider record window below.
  provider_derivatives: 30,
});
// Days a provider can keep data that may relate to an erased account (0: it stores nothing). Cloudflare's CDN copies
// are covered by the account's media purge (managed_media); OpenAI receives nothing since November 2026.
export const PROVIDER_RETENTION_DAYS = Object.freeze({
  resend_email_records: 30, sentry_error_reports: 30, anthropic_setup_drafts: 30, firebase_undelivered_push: 28,
  google_cloud_vision: 0, arachnid_shield: 0, livekit: 0,
});
export const LONGEST_WINDOW_DAYS = Math.max(...Object.values(COPY_WINDOW_DAYS));
// The verify path in SQL refuses before 30 days; a small margin keeps the two clocks from disagreeing.
const WINDOW_MARGIN_MS = 10 * 60_000;
// The recovery job publishes after each daily run; an older listing is not evidence of today's backups.
export const LISTING_FRESH_MS = 36 * 3_600_000;
const EXCEPTION_RECHECK_MS = DAY_MS;
const BATCH = 50;

const iso = (ms) => new Date(ms).toISOString();
const count = (value) => (Number.isSafeInteger(Number(value)) && Number(value) >= 0 ? Number(value) : null);
const pass = (evidence) => ({ status: 'pass', ...evidence });
const exception = (reason, evidence = {}) => ({ status: 'exception', reason, ...evidence });

function backupsCategory(completedMs, listing, nowMs) {
  const until = completedMs + COPY_WINDOW_DAYS.backups * DAY_MS;
  if (nowMs < until) return { status: 'waiting', until: iso(until) };
  if (!listing || listing.state === 'unreadable') return exception('backup_listing_unreadable');
  // Before the data VPS publishes its listing, the documented retention window is the evidence.
  if (listing.state === 'not_published') return pass({ basis: 'retention_window', listing: 'not_published', window_days: COPY_WINDOW_DAYS.backups });
  const row = listing.row || {};
  const reported = Date.parse(row.reported_at);
  if (!Number.isFinite(reported) || nowMs - reported > LISTING_FRESH_MS) return exception('backup_listing_stale', { reported_at: row.reported_at || null });
  if (row.offhost_state === 'unreadable') return exception('offhost_listing_unreadable', { reported_at: row.reported_at });
  const before = (value) => value != null && Date.parse(value) <= completedMs;
  const localOldest = row.local_oldest_at ?? null;
  const offhostOldest = row.offhost_state === 'listed' ? row.offhost_oldest_at ?? null : null;
  // A recovery copy made before the erasure finished can still hold the account (kept while backups fail).
  if (before(localOldest) || before(offhostOldest)) {
    return exception('pre_erasure_backup_retained', { reported_at: row.reported_at, local_oldest_at: localOldest, offhost_oldest_at: offhostOldest });
  }
  return pass({ basis: 'listing', reported_at: row.reported_at, local_points: count(row.local_points), local_oldest_at: localOldest,
    offhost: row.offhost_state, offhost_oldest_at: offhostOldest });
}

/**
 * Classify one completed deletion. `evidence` is deletion_system_evidence_v1's answer; `listing` is
 * { state: 'published', row } | { state: 'not_published' } | { state: 'unreadable' }.
 * Returns { outcome: waiting|exception|copies_found|verified, record, dueAt, findings }.
 */
export function classifyDeletion({ completedAt, evidence, listing, now }) {
  const nowMs = Number(now);
  const completedMs = Date.parse(completedAt);
  if (!Number.isFinite(completedMs) || !evidence || typeof evidence !== 'object') return unreadable(nowMs);
  const media = evidence.media || {};
  const categories = {};
  const findings = {};
  const stillStored = count(media.still_stored);
  if (stillStored === null || count(media.objects) === null) categories.managed_media = exception('media_inventory_unreadable');
  else if (stillStored > 0) { categories.managed_media = { status: 'copies_found', still_stored: stillStored, objects: count(media.objects) }; findings.managed_media = stillStored; }
  else if (media.step !== 'completed') categories.managed_media = exception('media_removal_incomplete', { step: media.step ?? null });
  else if (media.cdn_purged !== true) categories.managed_media = exception('cdn_purge_unconfirmed');
  else categories.managed_media = pass({ objects: count(media.objects), still_stored: 0, cdn_purged: true });

  const refs = evidence.references || {};
  const staff = evidence.staff || {};
  const historical = evidence.historical || {};
  if (evidence.subject !== true) {
    categories.staff_records = exception('erasure_ledger_missing');
    categories.historical_copies = exception('erasure_ledger_missing');
  } else {
    const remaining = count(refs.remaining);
    const notAllowed = count(staff.not_allowed);
    if (remaining === null || notAllowed === null || count(refs.unknown) !== 0) categories.staff_records = exception('reference_check_unreadable', { unknown: count(refs.unknown) });
    else if (remaining + notAllowed > 0) {
      categories.staff_records = { status: 'copies_found', references_remaining: remaining, records_not_allowed: notAllowed };
      findings.staff_records = Math.min(remaining + notAllowed, 1_000_000);
    } else {
      // Allowed to remain: the erasure ledger (proof of erasure; a restore re-applies it) and staff audit/rights
      // records inside their policy retention. A legal hold is allowed too but is flagged under historical copies.
      categories.staff_records = pass({ references_checked: count(refs.checked), references_remaining: 0, records_not_allowed: 0,
        allowed: { erasure_ledger: 1, security_30_days: count(staff.security_30_days), rights_90_days: count(staff.rights_90_days) } });
    }
    const holds = count(historical.legal_hold);
    if (holds === null || typeof historical.child_safety !== 'boolean') categories.historical_copies = exception('historical_check_unreadable');
    else if (holds > 0) categories.historical_copies = exception('legal_hold', { legal_hold: holds });
    else if (historical.child_safety) categories.historical_copies = exception('child_safety_record');
    else categories.historical_copies = pass({ legal_hold: 0, child_safety: 'none' });
  }

  categories.backups = backupsCategory(completedMs, listing, nowMs);
  const providerUntil = completedMs + COPY_WINDOW_DAYS.provider_derivatives * DAY_MS + WINDOW_MARGIN_MS;
  if (nowMs < providerUntil) categories.provider_derivatives = { status: 'waiting', until: iso(providerUntil) };
  else if (categories.managed_media.status !== 'pass') categories.provider_derivatives = exception('cdn_purge_unconfirmed');
  else categories.provider_derivatives = pass({ basis: 'retention_window', window_days: COPY_WINDOW_DAYS.provider_derivatives, cdn_purged: true });

  const statuses = CATEGORIES.map((name) => categories[name].status);
  let outcome = 'verified';
  let dueAt = null;
  if (statuses.includes('copies_found')) outcome = 'copies_found';
  else if (statuses.includes('exception')) { outcome = 'exception'; dueAt = iso(nowMs + EXCEPTION_RECHECK_MS); }
  else if (statuses.includes('waiting')) {
    outcome = 'waiting';
    dueAt = iso(Math.max(...CATEGORIES.filter((name) => categories[name].status === 'waiting').map((name) => Date.parse(categories[name].until))));
  }
  const ordered = Object.fromEntries(CATEGORIES.map((name) => [name, categories[name]]));
  return { outcome, dueAt, findings: outcome === 'copies_found' ? findings : null,
    record: { version: 'system-check-v1', checked_at: iso(nowMs), outcome, categories: ordered } };
}

function unreadable(nowMs) {
  const categories = Object.fromEntries(CATEGORIES.map((name) => [name, exception('evidence_unreadable')]));
  return { outcome: 'exception', dueAt: iso(nowMs + EXCEPTION_RECHECK_MS), findings: null,
    record: { version: 'system-check-v1', checked_at: iso(nowMs), outcome: 'exception', categories } };
}

export async function readRecoveryListing(db = supabase) {
  try {
    const { data, error } = await db.from('recovery_point_listing')
      .select('reported_at,local_points,local_oldest_at,local_newest_at,offhost_state,offhost_objects,offhost_oldest_at,review_required')
      .eq('id', 1).maybeSingle();
    if (error) return { state: 'unreadable' };
    return data ? { state: 'published', row: data } : { state: 'not_published' };
  } catch { return { state: 'unreadable' }; }
}

/**
 * Check every open completed deletion that is due (never checked, or its window or recheck time has come), oldest
 * first, at most BATCH per run. Then (2.2.19z.5, #2780) re-check every copies_found item whose copies were fixed and the
 * fix recorded (record_deletion_remediation_v1 makes it due): the same evidence and the same classification, recorded
 * by record_system_deletion_recheck_v1. Returns counts per outcome; no ids. A person's concurrent decision wins (the
 * record call refuses a changed item and it is skipped).
 */
export async function runSystemDeletionChecks({ db = supabase, now = Date.now, manifest = flattenManifest(), readListing = readRecoveryListing } = {}) {
  const result = { checked: 0, waiting: 0, exception: 0, copies_found: 0, verified: 0, skipped: 0, unrecorded: 0, rechecked: 0 };
  const due = iso(now());
  const { data, error } = await db.from('account_deletion_verifications').select('request_id,revision,completed_at')
    .not('completed_at', 'is', null).eq('state', 'pending')
    .or(`system_check_due_at.is.null,system_check_due_at.lte."${due}"`)
    .order('completed_at').limit(BATCH);
  if (error) throw Object.assign(new Error('Deletion verification check unavailable'), { code: 'deletion_verification_unavailable' });
  // Only an item the system itself found copies on carries a due time while copies_found: the recorded fix set it.
  const fixed = await db.from('account_deletion_verifications').select('request_id,revision,completed_at')
    .not('completed_at', 'is', null).eq('state', 'copies_found').eq('system_outcome', 'copies_found')
    .not('system_check_due_at', 'is', null).lte('system_check_due_at', due)
    .order('completed_at').limit(BATCH);
  if (fixed.error) throw Object.assign(new Error('Deletion verification check unavailable'), { code: 'deletion_verification_unavailable' });
  const items = [...(data || []).map((item) => ({ item, record: 'record_system_deletion_verification_v1' })),
    ...(fixed.data || []).map((item) => ({ item, record: 'record_system_deletion_recheck_v1' }))];
  if (!items.length) return result;
  const listing = await readListing(db);
  for (const { item, record } of items) {
    // A failed read is retried on the next run (the job reports it), not recorded: a database hiccup is not an
    // exception for the owner. Evidence that arrives but cannot be read is an exception.
    const evidence = await db.rpc('deletion_system_evidence_v1', { p_request: item.request_id, p_manifest: manifest });
    if (evidence.error) { result.unrecorded += 1; continue; }
    const check = classifyDeletion({ completedAt: item.completed_at, evidence: evidence.data, listing, now: now() });
    const recorded = await db.rpc(record, {
      p_request: item.request_id, p_revision: item.revision, p_outcome: check.outcome, p_check: check.record,
      p_due_at: check.dueAt, p_findings: check.findings,
    });
    if (recorded.error) {
      if (/deletion_verification_(changed|not_found)/.test(String(recorded.error.message || ''))) result.skipped += 1;
      else result.unrecorded += 1;
      continue;
    }
    result.checked += 1;
    result[check.outcome] += 1;
    if (record === 'record_system_deletion_recheck_v1') result.rechecked += 1;
  }
  return result;
}
