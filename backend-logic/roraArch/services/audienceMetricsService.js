// Protected audience readings. A historical birthday population cannot be
// reconstructed from today's surviving accounts. Collection happens only in
// the database's fixed monthly release, with durable cumulative budget.
import {
  DEFAULT_INACTIVE_AFTER_DAYS, DEFAULT_RANGE_DAYS, MAX_RANGE_DAYS, SESSION_WINDOW_DAYS,
  dayKey, dayRange, describeSeries, fillSeries, summariseRange,
} from '../contracts/audienceMetrics.js';
import { AUDIENCE_PROCESSING_APPROVED, assertAudienceProcessingApproved, AUDIENCE_AVAILABILITY_NOTE } from '../contracts/audiencePrivacy.js';
import * as model from '../models/audienceDailyModel.js';
import { assertLegalReleaseReady } from '../../../shared/legal/releaseGuard.mjs';

export async function getAudienceRange({ from, to, inactiveAfterDays = DEFAULT_INACTIVE_AFTER_DAYS } = {}) {
  assertLegalReleaseReady();
  const end = dayKey(to) || dayKey(new Date());
  const start = dayKey(from) || dayKey(new Date(Date.parse(`${end}T00:00:00Z`) - (DEFAULT_RANGE_DAYS - 1) * 86400000));
  const days = dayRange(start, end);
  if (!days.length || days.length > MAX_RANGE_DAYS) throw Object.assign(new Error('Use a valid range of at most 365 days.'), { status: 400, code: 'invalid_range' });
  const snapshots = AUDIENCE_PROCESSING_APPROVED ? await model.readProtectedSnapshots(start, end) : [];
  const available = snapshots.filter(row => row.available);
  const series = fillSeries(available, days);
  const latest = available.at(-1);
  return {
    range: { from: start, to: end, days: days.length }, series,
    coverage: describeSeries(series), summary: summariseRange(series),
    ageDistribution: latest ? { day: latest.day, bands: latest.age_bands, averageAge: null, coverage: null, approximate: true } : null,
    availability: {
      processingEnabled: AUDIENCE_PROCESSING_APPROVED,
      recordTableExists: true, recordReadError: null,
      activityAvailable: available.some(row => row.activity_recorded), inactiveAfterDays, sessionWindowDays: SESSION_WINDOW_DAYS,
      cadence: 'monthly', approximate: true, historicalReconstruction: false,
      note: AUDIENCE_PROCESSING_APPROVED
        ? 'Approximate snapshots of currently eligible surviving accounts, frozen once per UTC month. Last-observed session activity is a limited observation, not a complete activity history. The date is the actual collection date. Exact age averages and birthday coverage are not released. Suppressed and unmeasured dates remain unavailable.'
        : AUDIENCE_AVAILABILITY_NOTE,
      suppressedDates: snapshots.filter(row => !row.available).map(row => row.day),
    },
  };
}
export async function computeDay(day, { backfill = false, dryRun = false } = {}) {
  assertLegalReleaseReady();
  assertAudienceProcessingApproved();
  const target = dayKey(day);
  if (!target) throw Object.assign(new Error('Use a valid date.'), { status: 400, code: 'invalid_day' });
  if (backfill || dryRun || target !== dayKey(new Date())) {
    const rows = await model.readProtectedSnapshots(target, target);
    return { row: rows[0] || null, activity: null, persisted: false, reason: 'read_existing_only' };
  }
  // The RPC atomically freezes the result and spends its privacy budget.
  // Concurrent workers and refreshes receive the same persisted result.
  return { row: await model.releaseProtectedSnapshot(target), activity: null, persisted: true };
}
export async function getLiveToday() {
  assertLegalReleaseReady();
  // A live/repeated view would undermine the fixed-snapshot guarantee.
  return null;
}
