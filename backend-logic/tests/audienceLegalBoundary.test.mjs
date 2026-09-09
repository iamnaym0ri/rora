import { afterEach, expect, test, vi } from 'vitest';
import * as releaseGuard from '../../shared/legal/releaseGuard.mjs';

// Do not initialize the workspace database client or read its environment.
const database = vi.hoisted(() => ({ from: vi.fn(() => { throw new Error('Unexpected database access'); }) }));
vi.mock('../shared/db.js', () => ({ supabase: database }));
vi.mock('../shared/logger.js', () => ({ logger: { warn: vi.fn() } }));
import * as model from '../roraArch/models/audienceDailyModel.js';
import * as service from '../roraArch/services/audienceMetricsService.js';

afterEach(() => { vi.restoreAllMocks(); database.from.mockClear(); });

test.each([
  ['dashboard history', () => service.getAudienceRange()],
  ['live dashboard', () => service.getLiveToday()],
  ['daily worker computation', () => service.computeDay('2026-09-07')],
  ['historical backfill / dry-run computation', () => service.computeDay('2026-09-06', { backfill: true })],
  ['direct daily persistence', () => model.upsertDaily({ day: '2026-09-07' })],
])('%s stops before database access while the actual release is blocked', async (_name, action) => {
  await expect(action()).rejects.toMatchObject({ code: 'legal_release_not_ready' });
  expect(database.from).not.toHaveBeenCalled();
});

test('a ready legal release still cannot start unapproved audience processing', async () => {
  vi.spyOn(releaseGuard, 'assertLegalReleaseReady').mockReturnValue({ activationAllowed: true });
  await expect(service.computeDay('2026-09-07')).rejects.toMatchObject({ code: 'audience_processing_not_approved' });
  await expect(model.readLiveSessionActivity()).rejects.toMatchObject({ code: 'audience_processing_not_approved' });
  const result = await service.getAudienceRange({ from: '2026-09-01', to: '2026-09-07' });
  expect(result.availability.processingEnabled).toBe(false);
  expect(result.series.every(day => day.totalUsers === null)).toBe(true);
  expect(await service.getLiveToday()).toBeNull();
  expect(database.from).not.toHaveBeenCalled();
});
