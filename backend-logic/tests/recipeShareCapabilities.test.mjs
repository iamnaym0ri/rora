import { beforeEach, expect, test, vi } from 'vitest';
const h = vi.hoisted(() => ({ guard: vi.fn(), read: vi.fn(), origin: 'https://rorasocial.example' }));
vi.mock('../shareArch/shareService.js', () => ({ requirePublicPreviewVerse: h.guard }));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({ visiblePostReferences: h.read }));
vi.mock('../shareArch/publicOrigin.js', () => ({ publicSiteOrigin: () => h.origin }));
vi.mock('../shared/logger.js', () => ({ logger: { debug: vi.fn() } }));
const { canShareRecipeVerse, recipeWorkShareMap, recipeWorkShareProjection } = await import('../verseArch/recipes/recipeShareCapabilities.js');
const verse = () => ({ verse_id: 41, visibility: 'public', status: 'active' });
const row = (id = 501, patch = {}) => ({ id, verse_type: 'self_verse', verse_id: '41', visibility: 'public', metadata: { reader: { kind: 'work', title: 'Private draft title not used in slug' } }, ...patch });
const context = () => ({ verseId: 41, verse: verse() });
beforeEach(() => { vi.resetAllMocks(); h.origin = 'https://rorasocial.example'; h.guard.mockResolvedValue(undefined); h.read.mockResolvedValue(new Map([['501', row()]])); });
test('public active Verse uses the crawler guard; capability itself never grants access', async () => {
  expect(await canShareRecipeVerse(verse())).toBe(true);
  expect(h.guard).toHaveBeenCalledWith(41);
});
test.each([{ visibility: 'private' }, { visibility: 'invite_only' }, { status: 'archived' }, { status: null }, { verse_id: 'bad' }])('Verse negative gate %j', async patch => {
  expect(await canShareRecipeVerse({ ...verse(), ...patch })).toBe(false); expect(h.guard).not.toHaveBeenCalled();
});
test.each(['contained', 'owner lifecycle', 'moderation unknown', 'catalog unavailable'])('fresh guard failure (%s) is false, not an optimistic link', async reason => {
  h.guard.mockRejectedValue(new Error(reason)); expect(await canShareRecipeVerse(verse())).toBe(false);
  expect(await recipeWorkShareMap(context(), [row()])).toEqual(new Map()); expect(h.read).not.toHaveBeenCalled();
});
test('missing origin does not advertise sharing', async () => { h.origin = null; expect(await canShareRecipeVerse(verse())).toBe(false); });
test('one anonymous batched reread uses canonical post IDs, not persona IDs or owner-only titles', async () => {
  h.read.mockResolvedValue(new Map([['501', row()], ['502', row(502)]]));
  const result = await recipeWorkShareMap(context(), [row(), row(502)]);
  expect(h.read).toHaveBeenCalledExactlyOnceWith([501, 502], null, { accessOnly: true });
  expect(result.get('501')).toEqual({ type: 'verse-post', id: '501', url: 'https://rorasocial.example/s/verse-post/501/work' });
  expect(recipeWorkShareProjection(result.get('502')).capabilities.canShare).toBe(true);
});
test.each([
  { visibility: 'members' }, { visibility: 'private' }, { visibility: undefined }, { verse_id: '42' }, { id: 0 },
  { metadata: { reader: { archivedAt: '2026-11-04' } } }, { metadata: { showcase: { archivedAt: '2026-11-04' } } },
  { _moderation: { moderationState: 'quarantined' } }, { _moderation: { moderationState: 'removed' } },
  { _moderation: { viewerVisibility: 'own_content' } }, { _moderation: { viewerVisibility: 'under_review_notice' } },
])('private/terminal/owner-held input %j has no share and is not mutated', async patch => {
  const input = row(501, patch); const before = structuredClone(input);
  expect(await recipeWorkShareMap(context(), [input])).toEqual(new Map());
  expect(h.read).not.toHaveBeenCalled(); expect(input).toEqual(before);
});
test.each([null, { verse_id: '42' }, { verse_type: null }, { visibility: 'private' }, { metadata: { reader: { archivedAt: 'now' } } }, { _moderation: { moderationState: 'soft_hidden' } }])('anonymous reread declines %j even when caller had a public-looking row', async patch => {
  h.read.mockResolvedValue(patch === null ? new Map() : new Map([['501', row(501, patch)]]));
  expect(await recipeWorkShareMap(context(), [row()])).toEqual(new Map());
});
test('read failure preserves original content, with false/null capability', async () => {
  h.read.mockRejectedValue(new Error('unavailable')); const input = row();
  expect(await recipeWorkShareMap(context(), [input])).toEqual(new Map());
  expect(input.metadata.reader.title).toContain('Private draft');
  expect(recipeWorkShareProjection()).toEqual({ capabilities: { canShare: false }, share: null });
});
