// W-05 actual resolver over deliberately different initial/authorized rows.
import { beforeEach, expect, test, vi } from 'vitest';
const h = vi.hoisted(() => ({ initial: null, current: null }));
vi.mock('../shareArch/shareModel.js', () => ({
  getMainPostForShare: async () => h.initial,
  getProfileForShare: async () => ({ user: { id: 5, username: 'fixture' }, profile: {} }),
}));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({ accessiblePostReference: async () => h.current, outreachHiddenVerseIds: async () => new Set() }));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({ containmentFor: async () => ({ contained: false }) }));
const { resolveShare } = await import('../shareArch/shareService.js');
beforeEach(() => {
  h.initial = { id: 10, user_id: 5, verse_type: null, visibility: 'public', text_content: 'superseded', media: [] };
  h.current = { ...h.initial, text_content: 'approved', media: [{ kind: 'image', url: 'https://api.rorasocial.com/media/current' }] };
});
test.each([false, true])('fresh approved row supplies every field, JSON and crawler publicPreview=%s', async publicPreview => {
  const result = await resolveShare({ type: 'post', id: '10', publicPreview });
  expect(result.text).toBe('approved'); expect(result.previewImage).toBe('https://api.rorasocial.com/media/current');
  expect(JSON.stringify(result)).not.toContain('superseded');
});
test.each(['denied', 'became-private', 'became-verse'])('no old-row fallback when authority %s', async state => {
  if (state === 'denied') h.current = null;
  if (state === 'became-private') h.current.visibility = 'private';
  if (state === 'became-verse') h.current.verse_type = 'self_verse';
  await expect(resolveShare({ type: 'post', id: '10', publicPreview: true })).rejects.toMatchObject({ code: 'post_not_found' });
});
