import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

let writes = [];
let state;
let refuseWrite = false;
mock.module('../moderationArch/moderation/repository.js', {
  namedExports: {
    getSubjectState: async () => state,
    upsertSubjectState: async (row) => { writes.push(row); return refuseWrite ? null : row; },
  },
});
mock.module('../moderationArch/moderation/policyService.js', {
  namedExports: {
    getActivePolicyId: async () => 'synthetic-policy',
    getAutoRemovePatterns: async () => [],
    isClassifierEnabled: async () => false,
  },
});
mock.module('../mediaArch/mediaInvalidation.js', {
  namedExports: { dispatchMediaInvalidation: async () => {} },
});
mock.module('../moderationArch/shared/audit.js', {
  namedExports: { recordSystemEvent: async () => {} },
});

const { moderateAtWriteTime } = await import('../moderationArch/moderation/decisionService.js');
const subject = {
  subject_type: 'post', subject_id: '70001', user_id: 1,
  origin_architecture: 'main', text_payload: 'A harmless caption',
  metadata_snapshot: { metadata: { moderationGate: {
    hold: true, holdReason: 'uncertain_result', reasonCodes: [],
  } } },
};

test('a clean text result cannot erase the publication hold or a later human decision', async () => {
  for (const [visibility, decision] of [
    ['soft_hidden', 'pending_review'], ['removed', 'actioned'],
    ['quarantined', 'pending_review'], ['visible', 'clean'],
  ]) {
    writes = [];
    state = { visibility_state: visibility, decision_state: decision,
      actioned_by: visibility === 'soft_hidden' ? null : 'synthetic-moderator',
      reason_codes: ['fixture'], confidence_scores: {}, policy_version: 'synthetic-policy' };
    const result = await moderateAtWriteTime(subject);
    assert.deepEqual(writes, [], `must preserve ${visibility}/${decision}`);
    assert.equal(result.visibility, visibility);
    assert.equal(result.decision, decision);
  }
});

test('an ordinary post still gets its clean baseline', async () => {
  writes = [];
  state = null;
  const result = await moderateAtWriteTime({ ...subject, metadata_snapshot: {} });
  assert.equal(result.visibility, 'visible');
  assert.equal(writes.length, 1);
});

test('a raced human decision is returned instead of the discarded clean evaluation', async () => {
  state = { visibility_state: 'removed', decision_state: 'actioned', actioned_by: 'fixture' };
  refuseWrite = true;
  try {
    const result = await moderateAtWriteTime({ ...subject, metadata_snapshot: {} });
    assert.equal(result.visibility, 'removed');
    assert.equal(result.decision, 'actioned');
  } finally { refuseWrite = false; }
});

test('an observed hold retains the existing write-time behavior', async () => {
  writes = [];
  state = null;
  await moderateAtWriteTime({ ...subject,
    metadata_snapshot: { metadata: { moderationGate: { hold: false, wouldHold: true } } },
  });
  assert.equal(writes.length, 1);
});

test('a missing trigger result is an error, never a new visible baseline', async () => {
  writes = [];
  state = null;
  await assert.rejects(moderateAtWriteTime(subject), /Publication hold state is unavailable/);
  assert.deepEqual(writes, []);
});

test('non-boolean holds retain the trigger\'s fail-closed semantics', async () => {
  for (const hold of ['true', 0, {}, []]) {
    writes = [];
    state = { visibility_state: 'soft_hidden', decision_state: 'pending_review' };
    const result = await moderateAtWriteTime({ ...subject,
      metadata_snapshot: { metadata: { moderationGate: { hold } } },
    });
    assert.equal(result.visibility, 'soft_hidden');
    assert.deepEqual(writes, []);
  }
});
