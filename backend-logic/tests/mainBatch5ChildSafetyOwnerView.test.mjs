// MAIN-B5 C5-6.7 (owner option A, part 5): the uploader is not told. The owner
// of removed or held content never sees a child-safety reason code; privileged
// viewers still do, and ordinary reasons are unchanged. Isolated rows only.
import { beforeEach, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ state: null }));
vi.mock('../moderationArch/moderation/repository.js', () => ({
  getSubjectState: async () => h.state, hasUserReported: async () => false,
  getSubjectModerationMap: async (_type, ids) => new Map(ids.map((id) => [id, h.state])), getUserReportedSubjectIds: async () => new Set(),
}));
vi.mock('../roraArch/models/lifecycleVisibility.js', () => ({ filterLifecycleContent: async (items) => items }));
vi.mock('../roraArch/services/contactBoundary.js', () => ({ filterContactContent: async (items) => items }));
vi.mock('../moderationArch/moderation/publicationGate.js', () => ({ holdStageOf: () => 'human' }));

const { filterSingleItem, annotateContentPackets, describeAdmission } = await import('../moderationArch/moderation/readFilter.js');
const { ownerAdmissionView, initialOwnerAdmissionView } = await import('../shared/mediaAdmission.js');

const removed = (code) => ({ subject_type: 'post', subject_id: '1950', visibility_state: 'removed', decision_state: 'actioned',
  reason_codes: [code], owner_user_id: 28, actioned_by: 'operator', metadata: { admission: { state: 'awaiting_review' } } });
const post = { id: 1950, user_id: 28, text_content: 'fixture' };
beforeEach(() => { h.state = null; });

test('removed for CSAM: the owner sees the removal but no reason; a moderator sees csam', async () => {
  h.state = removed('csam');
  const owner = await filterSingleItem(post, { subjectType: 'post', viewerUserId: 28 });
  expect(owner._moderation.viewerVisibility).toBe('removed_notice');
  expect(owner._moderation.removalReasonCode).toBeNull();
  expect(owner._moderation.admission).not.toHaveProperty('reasonCode');
  const moderator = await filterSingleItem(post, { subjectType: 'post', viewerUserId: 99, viewerTier: 'mod' });
  expect(moderator._moderation.removalReasonCode).toBe('csam');
  expect(moderator._moderation.admission.reasonCode).toBe('csam');
});

test('removed for spam: the owner still sees the reason (unchanged)', async () => {
  h.state = removed('spam');
  expect((await filterSingleItem(post, { subjectType: 'post', viewerUserId: 28 }))._moderation.removalReasonCode).toBe('spam');
});

test('Joined-feed packets mask the code for the owner too', async () => {
  h.state = removed('csam_match');
  const [packet] = await annotateContentPackets([{ content: { contentId: 1950 }, meta: { authorUserId: 28 } }], { viewerUserId: 28 });
  expect(packet.moderation.removalReasonCode).toBeNull();
  expect(describeAdmission(removed('csam'), { privileged: false }).admission).not.toHaveProperty('reasonCode');
  expect(describeAdmission(removed('csam')).admission.reasonCode).toBe('csam');
});

test('media admission views (the owner only) never name a child-safety hold', () => {
  expect(ownerAdmissionView({ state: 'awaiting_review', hold_reason: 'csam_match', admitted_at: 'x' }).admission).not.toHaveProperty('reasonCode');
  expect(ownerAdmissionView({ state: 'awaiting_review', hold_reason: 'nudity', admitted_at: 'x' }).admission.reasonCode).toBe('nudity');
  expect(initialOwnerAdmissionView({ hold: { reason: 'child_safety_review_priority' } }, 'x').admission).not.toHaveProperty('reasonCode');
});
