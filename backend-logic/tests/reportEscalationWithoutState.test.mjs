import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

// Content that nothing has moderated yet has no moderation_subject_state row.
// A hard-policy or threshold report must still act on it, through a race-safe
// insert that never replaces a row a trigger or person created concurrently.
let inserted, count, events, lose = false;
mock.module('../moderationArch/moderation/postReportTarget.js', { namedExports: {
  resolvePostReportTarget: async (subjectId) => ({ subjectId, originArchitecture: 'verse', verseType: 'aesthetics', reporterSubaccountId: null }),
} });
mock.module('../shared/db.js', { namedExports: { supabase: {} } });
mock.module('../moderationArch/moderation/repository.js', { namedExports: {
  hasUserReported: async () => false,
  getSubjectState: async () => null,
  createReport: async () => ({ id: 'accepted-report' }),
  countOpenReportsForSubject: async () => count,
  updateAutomatedSubjectState: async () => { throw new Error('guarded update needs an existing row'); },
  upsertSubjectState: async (row) => { inserted.push(row); return lose ? null : { ...row }; },
} });
mock.module('../moderationArch/moderation/policyService.js', { namedExports: {
  getActivePolicyId: async () => 'policy-fixture',
  getAutoQuarantineThresholds: async () => ({ reportCount: 5 }),
  getAutoFlagThresholds: async () => ({ reportCount: 2 }),
} });
mock.module('../moderationArch/shared/audit.js', { namedExports: {
  recordUserEvent: async () => {}, recordSystemEvent: async row => { events.push(row); },
} });
const { submitReport } = await import('../moderationArch/moderation/reportingService.js');

test('a hard-policy or threshold report on unmoderated content inserts its state instead of doing nothing', async () => {
  for (const [reasonCode, reports, visibility, decision] of [
    ['illegal_content', 1, 'quarantined', 'pending_review'],
    ['spam', 5, 'quarantined', 'pending_review'],
    ['spam', 2, undefined, 'flagged'],
  ]) {
    inserted = []; events = []; count = reports;
    const result = await submitReport({ reporterUserId: 7, subjectType: 'post', subjectId: '1',
      originArchitecture: 'verse', verseType: 'aesthetics', reasonCode });
    assert.equal(result.report.id, 'accepted-report');
    assert.equal(result.autoActioned, true);
    assert.equal(inserted.length, 1);
    const [row] = inserted;
    assert.equal(row.automatic, true, 'uses the insert-if-absent writer, never a blind upsert');
    assert.equal(row.ownerUserId, null, 'no owner is known, so no owner notice is sent');
    assert.deepEqual([row.subjectType, row.subjectId, row.originArchitecture, row.verseType], ['post', '1', 'verse', 'aesthetics']);
    assert.equal(row.visibilityState, visibility);
    assert.equal(row.decisionState, decision);
    assert.deepEqual(row.reasonCodes, [reasonCode]);
    assert.equal(row.policyVersion, 'policy-fixture');
    assert.equal(events.length, 1);
  }
});

test('a concurrent insert wins: the report is kept and nothing claims to have acted', async () => {
  lose = true; inserted = []; events = []; count = 1;
  const result = await submitReport({ reporterUserId: 7, subjectType: 'post', subjectId: '1',
    originArchitecture: 'main', reasonCode: 'credible_threat' });
  lose = false;
  assert.equal(result.report.id, 'accepted-report');
  assert.equal(result.autoActioned, false);
  assert.equal(inserted.length, 1);
  assert.equal(events.length, 0);
});
