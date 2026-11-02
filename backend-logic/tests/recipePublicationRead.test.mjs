import { beforeEach, expect, test, vi } from 'vitest';
const state = vi.hoisted(() => ({ disposition: null, unavailable: false }));
vi.mock('../moderationArch/moderation/repository.js', () => ({
  getSubjectState: async () => {
    if (state.unavailable) throw Object.assign(new Error("offline"), { code: "moderation_state_unavailable" });
    return state.disposition;
  },
  getSubjectModerationMap: async () => {
    if (state.unavailable) throw Object.assign(new Error('offline'), { code: 'moderation_state_unavailable' });
    return state.disposition ? new Map([['1', state.disposition]]) : new Map();
  },
  getUserReportedSubjectIds: async () => new Set(),
}));
vi.mock('../roraArch/models/lifecycleVisibility.js', () => ({ filterLifecycleContent: async rows => rows }));
vi.mock('../roraArch/services/contactBoundary.js', () => ({ filterContactContent: async rows => rows }));
vi.mock('../moderationArch/moderationHooks.js', async () => {
  const { filterContentList } = await import('../moderationArch/moderation/readFilter.js');
  return { filterPosts: (rows, viewerUserId) => filterContentList(rows, { subjectType: 'post', viewerUserId }) };
});
const { filterRecipePublicationRows, getRecipePublicationReview } = await import('../verseArch/recipes/recipePublicationRead.js');
const row = { id: 1, user_id: 7, metadata: { reader: { title: 'Held title', excerpt: 'Held excerpt' }, showcase: { series: 'Held facet' } } };
beforeEach(() => {
  state.disposition = { visibility_state: 'soft_hidden', decision_state: 'pending_review', owner_user_id: 7 };
  state.unavailable = false;
});
test.each([null, 8])('held metadata never enters anonymous/member projection (%s)', async (viewer) => {
  expect(await filterRecipePublicationRows([row], viewer)).toEqual([]);
});
test('author management retains existing under-review notice and accepted data', async () => {
  const [shown] = await filterRecipePublicationRows([row], 7);
  expect(shown.metadata).toEqual(row.metadata);
  expect(shown._moderation.viewerVisibility).toBe('under_review_notice');
});
test('removed metadata cannot survive as a recipe title or facet even to author', async () => {
  state.disposition.visibility_state = 'removed';
  expect(await filterRecipePublicationRows([row], 7)).toEqual([]);
});
// PS-FUNC-API-736 (release 2.2.3, owner rule #286): a quarantined work (a person's review) is the author's own
// held work: the author keeps it, rendered as posted; nobody else receives it. (It was dropped for its author too.)
test('quarantined work stays with its author only (#286)', async () => {
  state.disposition.visibility_state = 'quarantined';
  const [shown] = await filterRecipePublicationRows([row], 7);
  expect(shown.metadata).toEqual(row.metadata);
  expect(shown._moderation.viewerVisibility).toBe('under_review_notice');
  expect(await filterRecipePublicationRows([row], 8)).toEqual([]);
  expect(await filterRecipePublicationRows([row], null)).toEqual([]);
});
test('unavailable required moderation lookup withholds all metadata', async () => {
  state.unavailable = true;
  expect(await filterRecipePublicationRows([row], 8)).toEqual([]);
});
test('accepted unmodified row remains readable with shared moderation annotation', async () => {
  state.disposition = { visibility_state: 'visible', decision_state: 'clean', owner_user_id: 7 };
  const [shown] = await filterRecipePublicationRows([row], 8);
  expect(shown.metadata).toEqual(row.metadata);
  expect(shown._moderation.moderationState).toBe('visible');
});

test('retry feedback propagates unavailable decision state instead of implying publication', async () => {
  state.unavailable = true;
  await expect(getRecipePublicationReview(1)).rejects.toMatchObject({ code: 'moderation_state_unavailable' });
});
