import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

const snapshot = { visibility_state: 'visible', decision_state: 'clean', owner_user_id: 42, updated_at: 'fixture-revision' };
let allowed, events, count;
mock.module('../moderationArch/moderation/postReportTarget.js', { namedExports: {
  resolvePostReportTarget: async (subjectId) => ({ subjectId, originArchitecture: 'verse', verseType: 'aesthetics', reporterSubaccountId: null }),
} });
mock.module('../shared/db.js', { namedExports: { supabase: {} } });
mock.module('../moderationArch/moderation/repository.js', { namedExports: {
  hasUserReported: async () => false,
  getSubjectState: async () => snapshot,
  createReport: async () => ({ id: 'accepted-report' }),
  countOpenReportsForSubject: async () => count,
  updateAutomatedSubjectState: async (_type, _id, current, updates) => {
    assert.equal(current, snapshot);
    return allowed ? updates : null;
  },
} });
mock.module('../moderationArch/moderation/policyService.js', { namedExports: {
  getActivePolicyId: async () => null,
  getAutoQuarantineThresholds: async () => ({ reportCount: 5 }),
  getAutoFlagThresholds: async () => ({ reportCount: 2 }),
} });
mock.module('../moderationArch/shared/audit.js', { namedExports: {
  recordUserEvent: async () => {}, recordSystemEvent: async row => { events.push(row); },
} });
const { submitReport } = await import('../moderationArch/moderation/reportingService.js');
test('hard reports and threshold escalation preserve the accepted report when a guarded write loses its race', async () => {
  for (const [reasonCode, reports] of [['illegal_content', 1], ['spam', 5], ['spam', 2]]) {
    count = reports;
    for (allowed of [false, true]) {
      events = [];
      const result = await submitReport({ reporterUserId: 7, subjectType: 'post', subjectId: '1', originArchitecture: 'main', reasonCode });
      assert.equal(result.report.id, 'accepted-report');
      assert.equal(result.autoActioned, allowed);
      assert.equal(events.length, allowed ? 1 : 0);
    }
  }
});
