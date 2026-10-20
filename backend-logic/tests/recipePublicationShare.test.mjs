import { beforeEach, expect, test, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ row: null, permitted: null, unavailable: false, creator: vi.fn(async () => null), authority: vi.fn() }));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({ accessiblePostReference: async (...args) => {
  mocks.authority(...args);
  if (mocks.unavailable) throw Object.assign(new Error('Moderation state unavailable'), { code: 'moderation_state_unavailable' });
  return mocks.permitted;
}, outreachHiddenVerseIds: async () => new Set() })); // MAIN-B5 R4 follow-up: no draft Verse in these fixtures
vi.mock('../shareArch/shareModel.js', () => ({
  getVersePostForShare: async () => mocks.row,
  getCreatorForSubaccount: mocks.creator,
}));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({ containmentFor: async () => ({ contained: false }) }));
// MAIN-B5 C5-2.09 (G2): the anonymous-owner rule has its own suites; these Verses are not anonymous.
vi.mock('../roraArch/services/verseEngagementService.js', () => ({ loadVerseCard: async () => null }));
vi.mock('../mediaArch/mediaProjection.js', () => ({ projectMediaDeep: value => value, projectMediaItem: value => value, projectMediaUrl: value => value, projectStorageObject: value => value }));
const { resolveShare } = await import('../shareArch/shareService.js');
const row = metadata => ({ id: 42, user_id: 7, verse_type: 'self_verse', verse_id: '41', verse_subaccount_id: 91,
  visibility: 'public', text_content: 'Benign body', media: [], metadata });
const resolve = () => resolveShare({ type: 'verse-post', id: '42' });
beforeEach(() => { mocks.row = row({}); mocks.permitted = null; mocks.unavailable = false; mocks.authority.mockClear(); mocks.creator.mockClear(); });
for (const recipe of ['reader', 'showcase', 'collectionAtlas', 'discoveryLoop']) {
  test.each(['held', 'removed', 'quarantined'])(`${recipe} %s cannot appear in public JSON or crawler share payload`, async () => {
    mocks.row = row({ [recipe]: { kind: recipe === 'reader' || recipe === 'showcase' ? 'work' : 'entry', title: 'Must not leak' } });
    await expect(resolve()).rejects.toMatchObject({ code: 'verse_post_not_found', status: 404 });
    expect(mocks.authority).toHaveBeenCalledWith('42', null);
    expect(mocks.creator).not.toHaveBeenCalled();
  });
  test(`${recipe} accepted public prose still builds a preview`, async () => {
    mocks.row = mocks.permitted = row({ [recipe]: { kind: recipe === 'reader' || recipe === 'showcase' ? 'work' : recipe === 'discoveryLoop' ? 'media_post' : 'entry', title: 'Allowed title' } });
    expect((await resolve()).title).toBe('Allowed title');
    expect(mocks.authority).toHaveBeenCalledWith('42', null);
  });
}
test('required authority failure cannot fall back to raw recipe preview', async () => {
  mocks.row = row({ reader: { kind: 'work', title: 'Must not leak' } });
  mocks.unavailable = true;
  await expect(resolve()).rejects.toMatchObject({ code: 'moderation_state_unavailable' });
  expect(mocks.creator).not.toHaveBeenCalled();
});
test('preview uses the authoritative reread, never a superseded held snapshot', async () => {
  mocks.row = row({ reader: { kind: 'work', title: 'Superseded held title' } });
  mocks.permitted = row({ reader: { kind: 'work', title: 'Current approved title' } });
  const payload = await resolve();
  expect(payload.title).toBe('Current approved title');
  expect(JSON.stringify(payload)).not.toContain('Superseded held');
});
