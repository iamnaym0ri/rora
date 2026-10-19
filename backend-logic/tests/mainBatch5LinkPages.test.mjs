// MAIN-B5 §9.15/9.16/10.1 (C5-9.15): link pages that unfurl. The public share
// entry route over isolated inputs: a readable public item is a full card; a
// public Verse's members-only post is that Verse's card; anything else is one
// generic Rora card. Plus the video-safe preview image, the account lifecycle
// rule for profiles and literal username matching. Nothing real is read.
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ resolve: null, position: null, opens: 0, store: null }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../roraArch/services/mainPostAccess.js', async () => ({
  ...(await vi.importActual('../roraArch/services/mainPostAccess.js')),
  sharedVersePostAccess: async (ids) => new Map(ids.map((id) => [String(id), h.position(id)])),
}));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const service = await import('../shareArch/shareService.js');
const { ApiError } = await import('../shared/apiError.js');
const { publicEntryRouter } = await import('../shareArch/shareController.js');
vi.spyOn(service, 'recordShareOpen');

process.env.FRONTEND_ORIGIN = 'https://rorasocial.com';
const app = express(); app.use('/s', publicEntryRouter);
const DISCORD = 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';

describe('C5-9.15 crawler cards', () => {
  beforeEach(() => { h.store = createMemoryTables({}); h.position = () => ({ access: 'locked', lockReason: 'invite_only' }); });

  test('a readable public post: full card with image, App Links data, no meta refresh, a loop-free web link', async () => {
    const resolveSpy = vi.spyOn(service, 'resolveShare').mockResolvedValue({ type: 'verse-post', id: 3460, title: 'Public title',
      description: 'An excerpt', canonicalUrl: 'https://rorasocial.com/s/verse-post/3460/public-title', previewImage: 'https://api.rorasocial.com/media/o/abc' });
    const response = await request(app).get('/s/verse-post/3460/public-title').set('User-Agent', DISCORD);
    expect(response.status).toBe(200);
    const html = response.text;
    expect(html).toContain('<meta property="og:title" content="Public title" />');
    expect(html).toContain('<meta property="og:type" content="article" />');
    expect(html).toContain('<meta property="og:image" content="https://api.rorasocial.com/media/o/abc" />');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(html).toContain('<meta property="og:url" content="https://rorasocial.com/s/verse-post/3460/public-title" />');
    expect(html).toContain('<meta property="al:android:package" content="com.rorasocial.app" />');
    expect(html).toContain('https://rorasocial.com/s/verse-post/3460/public-title?rora_web=1');
    expect(html).not.toContain('http-equiv="refresh"');
    expect(html).not.toContain('noindex');
    resolveSpy.mockRestore();
  });

  test('card=1 serves the card whatever the user agent; an ordinary visitor still gets the redirect', async () => {
    const resolveSpy = vi.spyOn(service, 'resolveShare').mockResolvedValue({ type: 'profile', id: 28, title: '@fixture · Rora', description: 'Bio',
      canonicalUrl: 'https://rorasocial.com/s/profile/fixture/fixture', previewImage: null });
    const forced = await request(app).get('/s/profile/fixture/fixture?card=1').set('User-Agent', SAFARI);
    expect(forced.status).toBe(200); expect(forced.text).toContain('<meta property="og:type" content="profile" />');
    expect(forced.text).toContain('<meta property="og:image" content="https://rorasocial.com/favi1.png" />');
    expect(forced.text).toContain('<meta name="twitter:card" content="summary" />');
    const human = await request(app).get('/s/profile/fixture/fixture').set('User-Agent', SAFARI);
    expect(human.status).toBe(302); expect(human.headers.location).toBe('https://rorasocial.com/s/profile/fixture/fixture');
    resolveSpy.mockRestore();
  });

  // C5-2.04.4 (G1, supersedes C5-9.15's generic card for invite-only): a Verse
  // post the visitor may not read previews as its Verse's generic card —
  // name, member count, the generated image — and "Join to see this post".
  test.each([['public', 303], ['invite_only', 140]])('a %s Verse\'s unreadable post: the Verse\'s card with "Join to see this post", never the post', async (visibility, verseId) => {
    process.env.RORA_PUBLIC_MEDIA_ORIGIN = 'https://api.rorasocial.com';
    h.store = createMemoryTables({
      verses: [{ verse_id: verseId, owner_user_id: 28, slug: 'my-liblary', template_key: 'aesthetic_club', visibility, status: 'active',
        is_predefined: false, compiledName: 'My Library', builder_config: {} }],
      verse_recipe_instances: [], profile_verse_publications: [], verse_engagement_settings: [], verse_platform_containment: [],
      rora: [{ id: 28, username: 'fixture_owner' }], user_profiles: [], friends: [], rora_main_settings: [],
    }, { rpc: { get_profile_verse_engagement_counts: ({ p_verse_ids }) => p_verse_ids.map((id) => ({ verse_id: id, like_count: 0,
      comment_count: 0, share_count: 0, member_count: 12, viewer_liked: false })) } });
    const resolveSpy = vi.spyOn(service, 'resolveShare').mockRejectedValue(new ApiError('verse_post_not_found', 'Post not found.', 404));
    h.position = () => ({ access: 'joinable', readable: false, verseId, verse: { verseId, name: 'My Library', slug: 'my-liblary' } });
    const response = await request(app).get('/s/verse-post/3452/x').set('User-Agent', DISCORD);
    expect(response.status).toBe(200);
    expect(response.text).toContain('<meta property="og:title" content="My Library on Rora" />');
    expect(response.text).toContain('<meta property="og:description" content="Join to see this post" />');
    expect(response.text).toMatch(/<meta property="og:image" content="https:\/\/api\.rorasocial\.com\/api\/share\/preview\/verse-post\/3452\.jpg\?v=[0-9a-f]{16}" \/>/);
    expect(response.text).toContain('<meta property="og:image:width" content="1080" />');
    expect(response.text).toContain('<meta name="robots" content="noindex" />');
    // G2: the owner's profile post is not public, so the visitor sees the anonymous author, not the owner.
    const preview = await service.previewFromResolution({ type: 'verse-post', id: '3452', error: new ApiError('verse_post_not_found', 'x', 404) });
    expect(preview).toMatchObject({ kind: 'verse', locked: true, model: { name: 'My Library', memberCount: 12, notice: 'Join to see this post',
      author: { kind: 'anonymous', username: 'username' }, stats: null, description: null } });
    expect(JSON.stringify(preview)).not.toContain('fixture_owner');
    resolveSpy.mockRestore();
    delete process.env.RORA_PUBLIC_MEDIA_ORIGIN;
  });

  test.each([
    ['verse-post', '1400', { access: 'locked', lockReason: 'invite_only' }],
    ['verse-post', '9999', { access: 'unavailable' }],
    ['profile', 'private-person', null],
    ['post', '77', null],
  ])('%s %s that the anonymous rule refuses: one generic card, identical for missing and locked', async (type, id, position) => {
    const resolveSpy = vi.spyOn(service, 'resolveShare').mockRejectedValue(new ApiError(`${type}_not_found`, 'Not found.', 404));
    h.position = () => position || { access: 'unavailable' };
    const response = await request(app).get(`/s/${type}/${id}/slug`).set('User-Agent', DISCORD);
    expect(response.status).toBe(200);
    expect(response.text).toContain('<meta property="og:title" content="Rora" />');
    expect(response.text).toContain('<meta property="og:description" content="Open this link in Rora." />');
    expect(response.text).toContain('<meta name="robots" content="noindex" />');
    expect(response.text).not.toMatch(/not_found|Hidden|1400 on/);
    resolveSpy.mockRestore();
  });

  test('an unclassified failure is not dressed up as a card', async () => {
    const resolveSpy = vi.spyOn(service, 'resolveShare').mockRejectedValue(new Error('database down'));
    const response = await request(app).get('/s/verse-post/3460/x').set('User-Agent', DISCORD);
    expect(response.status).toBe(500);
    resolveSpy.mockRestore();
  });
});

describe('C5-9.15 payload rules', () => {
  test('a video item is never the card image; its poster is, and an image is as before', () => {
    expect(service.pickPreviewImage([{ kind: 'video', url: 'https://m.example/v.mp4' }])).toBeNull();
    expect(service.pickPreviewImage([{ kind: 'video', url: 'https://m.example/v.mp4', posterUrl: 'https://m.example/p.jpg' }])).toBe('https://m.example/p.jpg');
    expect(service.pickPreviewImage(['https://m.example/v.mov', 'https://m.example/i.jpg'])).toBe('https://m.example/i.jpg');
    expect(service.pickPreviewImage([{ kind: 'image', url: 'https://m.example/i.jpg' }])).toBe('https://m.example/i.jpg');
  });

  test('a hidden (deleted, banned, suspended) account\'s profile does not resolve', async () => {
    h.store = createMemoryTables({ rora: [{ id: 28, username: 'fixture_owner', name: 'Owner' }], user_profiles: [{ user_id: 28, privacy_settings: {} }],
      rora_main_settings: [] }, { rpc: { account_content_hidden_v1: async () => true } });
    await expect(service.resolveShare({ type: 'profile', id: 'fixture_owner' })).rejects.toMatchObject({ code: 'profile_not_found', status: 404 });
    // Control: the same public profile resolves when the account is not hidden.
    h.store = createMemoryTables({ rora: [{ id: 28, username: 'fixture_owner', name: 'Owner' }], user_profiles: [{ user_id: 28, privacy_settings: {} }],
      rora_main_settings: [], rora_posts: [], friends: [], verse_sub_accounts: [] }, { rpc: { account_content_hidden_v1: async () => false } });
    expect(await service.resolveShare({ type: 'profile', id: 'fixture_owner' })).toMatchObject({ type: 'profile', title: '@fixture_owner · Rora' });
  });

  test('`%` and `_` in a profile link are literal, not a pattern that finds someone else', async () => {
    h.store = createMemoryTables({ rora: [{ id: 41, username: 'fixtureXowner' }, { id: 42, username: 'another' }], user_profiles: [] });
    const { getProfileForShare } = await import('../shareArch/shareModel.js');
    expect(await getProfileForShare('fixture_owner')).toBeNull();
    expect(await getProfileForShare('an%')).toBeNull();
    expect((await getProfileForShare('FIXTUREXOWNER'))?.user?.id).toBe(41);
  });
});
