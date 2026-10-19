import { expect, test, vi } from 'vitest';
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {} } }));
vi.mock('../moderationArch/moderationHooks.js', () => ({ filterPosts: vi.fn() }));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({ containedVerseIds: vi.fn() }));
const { sharedPostId, refreshSharedPostMessages } = await import('../roraArch/services/mainPostAccess.js');
// MAIN-B5 C5-9.2: the card also depends on the viewer's position. These B3
// cases are a member who may read the post, or a viewer for whom it is
// unavailable; the joinable and locked positions are covered in
// mainBatch5ShareAccess.test.mjs.
const access = async (ids, _viewer, { access, readPosts }) => {
  const visible = await readPosts();
  return new Map(ids.map((id) => [String(id), visible.get(String(id)) ? { access: 'member', row: visible.get(String(id)) } : { access: 'unavailable' }]));
};
const message = (type = 'reader_work') => ({ id: 55, body: 'PRIVATE OLD BODY', attachments: [{ url: 'PRIVATE OLD MEDIA' }],
  meta: { type: 'shared_content', sharedContent: { contentId: '100', contentType: type, source: 'verse', text: 'PRIVATE SNAPSHOT',
    media: [{ url: 'PRIVATE OLD MEDIA' }], navTarget: { enterVerseUrl: '/forged', params: { postId: 999 } } } } });
const database = recipe => ({ from: () => ({ select() { return this; }, in: async () => ({ data: [{ verse_id: 41, slug: 'native-verse',
  template_key: recipe, compiled_payload: { manifest: { recipe: { key: recipe }, runtime: { defaultSurface: 'feed' } } } }] }) }) });
test.each(['reader_work', 'showcase_work', 'verse_post', 'unknown_native_display_label'])('%s canonical Verse source is always gated', type => {
  expect(sharedPostId(message(type))).toBe(100);
});
test.each(['removed membership', 'blocked', 'deleted', 'withheld moderation'])('%s removes all copied private preview/media without deleting the committed message', async () => {
  const readPosts = vi.fn(async () => new Map());
  const [result] = await refreshSharedPostMessages([message()], 9, { access, readPosts });
  expect(readPosts).toHaveBeenCalledWith([100], 9);
  expect(result.id).toBe(55); expect(result.meta.sharedContent.unavailable).toBe(true);
  expect(JSON.stringify(result)).not.toContain('PRIVATE');
});
test.each(['reader', 'showcase_wall', 'aesthetic_club'])('%s reread rebuilds canonical current preview and route', async recipe => {
  const row = { id: 100, verse_id: 41, verse_type: 'self_verse', user_id: 7, verse_subaccount_id: 18, text_content: 'CURRENT',
    metadata: recipe === 'showcase_wall' ? { showcase: { kind: 'work', coverResourceId: '12345678-1234-4234-8234-123456789abc' } } : {} };
  const [result] = await refreshSharedPostMessages([message()], 9, { access, readPosts: async () => new Map([['100', row]]), database: database(recipe) });
  expect(result.meta.sharedContent).toMatchObject({ contentId: '100', source: 'verse', text: 'CURRENT', recipeKey: recipe });
  expect(result.meta.sharedContent.enterVerseUrl).toBe(`/verse/native-verse/feed?${recipe === 'reader' || recipe === 'showcase_wall' ? 'work' : 'focusPostId'}=100`);
  expect(JSON.stringify(result)).not.toMatch(/PRIVATE|forged|999/);
});
test('permission lookup failure has no permissive snapshot fallback', async () => {
  await expect(refreshSharedPostMessages([message()], 9, { access, readPosts: async () => { throw new Error('isolated dependency'); } })).rejects.toThrow('isolated dependency');
});
test('ordinary text and independent invite messages are unchanged', async () => {
  const ordinary = { id: 1, body: 'Text', meta: {} };
  expect(await refreshSharedPostMessages([ordinary], 9, { access, readPosts: async () => new Map() })).toEqual([ordinary]);
});
test('read refresh cannot restore a moderated message snapshot', async () => {
  const held = { ...message(), body: 'Under review', _moderation: { viewerVisibility: 'under_review_notice' } };
  expect(sharedPostId(held)).toBeNull();
  const readPosts = vi.fn(async () => new Map());
  expect(await refreshSharedPostMessages([held], 9, { access, readPosts })).toEqual([held]);
  expect(readPosts).toHaveBeenCalledWith([], 9);
});
test.each([true,false])('forwarding attribution survives authorized=%s refresh without retaining private snapshots or arbitrary metadata', async allowed => {
  const source=message(); source.meta.forwarded=true;
  source.meta.forwardedFrom={messageId:'30',threadId:'12',senderUserId:7,privateName:'PRIVATE SOURCE'};
  source.meta.attachments=[{url:'PRIVATE ATTACHMENT'}]; source.meta.extra='PRIVATE EXTRA';
  const row={id:100,verse_id:41,verse_type:'self_verse',text_content:'CURRENT'};
  const [result]=await refreshSharedPostMessages([source],9,{access,readPosts:async()=>allowed?new Map([['100',row]]):new Map(),database:database('reader')});
  expect(result.meta).toMatchObject({forwarded:true,forwardedFrom:{messageId:'30',threadId:'12',senderUserId:7}});
  expect(JSON.stringify(result)).not.toContain('PRIVATE'); expect(result.meta).not.toHaveProperty('extra');
});
