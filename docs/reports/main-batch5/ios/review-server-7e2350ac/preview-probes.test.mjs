// MAIN-B5 round 2, C5-2.04 part 2 (B5-2.04.2–04.4, 2.05.4, 2.06.4): Verse
// links, server-generated preview images, preview privacy (G1, G2), the person
// path and the link held through sign-up. The real share service, controller,
// card rule and renderer over in-memory rows; containment, the draft guard and
// profile visibility are injected; image fetches are stubbed and recorded.
// Nothing real is read, written or fetched.
import express from 'express';
import request from 'supertest';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, visibility: new Map(), contained: new Set(), fetched: [] }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock('../roraArch/contracts/profileVisibility.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getEffectiveProfileVisibilityMany: async (ids) => new Map(ids.map((id) => [Number(id), h.visibility.get(Number(id)) || 'public'])),
}));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({
  containedVerseIds: async () => new Set([...h.contained].map(String)),
  containmentFor: async (verseId) => ({ contained: h.contained.has(Number(verseId)), state: 'quarantined' }),
}));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({
  outreachDraftGuard: { filterRows: async (rows) => rows, hidesVerse: async () => false, exclusion: async () => null,
    exclusionForOwner: async () => ({ all: false, ids: [] }) },
  verseIdInList: (ids) => `(${ids.join(',')})`,
}));
vi.mock('../roraArch/contracts/verseMetadataRegistry.js', () => ({
  getAllVerseMetadata: async () => new Map([['aesthetics', { verseKey: 'aesthetics', displayName: 'Aesthetic', description: 'Rora aesthetic' }]]),
  getVerseMetadata: async () => null, getVerseMetadataBatch: async () => [],
}));

process.env.FRONTEND_ORIGIN = 'https://rorasocial.com';
process.env.RORA_PUBLIC_MEDIA_ORIGIN = 'https://api.rorasocial.com';
const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const service = await import('../shareArch/shareService.js');
const { publicEntryRouter, apiRouter } = await import('../shareArch/shareController.js');
const preview = await import('../shareArch/sharePreviewImage.js');
const { resolveFrontendRedirectTarget } = await import('../roraArch/contracts/oauthRedirects.js');

const OWNER = 30;
const DISCORD = 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const app = express(); app.use('/s', publicEntryRouter); app.use('/api/share', apiRouter);
let png;

function seed() {
  h.visibility = new Map(); h.contained = new Set(); h.fetched = [];
  h.store = createMemoryTables({
    verses: [
      { verse_id: 303, owner_user_id: OWNER, slug: 'my-liblary', template_key: 'aesthetic_club', visibility: 'public', status: 'active', is_predefined: false,
        compiledName: 'My Library', recipeKey: 'reader', builder_config: { description: 'Long reads', showcase: { heroImageUrl: 'https://api.rorasocial.com/media/v1/o/hero-303' } } },
      { verse_id: 304, owner_user_id: OWNER, slug: 'inner-circle', template_key: 'aesthetic_club', visibility: 'invite_only', status: 'active', is_predefined: false,
        compiledName: 'Inner Circle', recipeKey: 'channel_hub', builder_config: { showcase: { heroImageUrl: 'https://api.rorasocial.com/media/v1/o/hero-304' } } },
      { verse_id: 1, slug: 'aesthetics', template_key: 'aesthetics', visibility: 'public', status: 'active', is_predefined: true, owner_user_id: null, builder_config: {} },
    ],
    verse_recipe_instances: [{ verse_id: 303, recipe_key: 'reader', status: 'active' }, { verse_id: 304, recipe_key: 'channel_hub', status: 'active' }],
    profile_verse_publications: [
      { verse_id: 303, owner_user_id: OWNER, audience: 'public', status: 'published' },
      { verse_id: 304, owner_user_id: OWNER, audience: 'friends', status: 'published' },
    ],
    verse_engagement_settings: [{ verse_id: 304, comments_members_only: false, anonymous_name: 'Night Owl', anonymous_picture: null }],
    rora: [{ id: OWNER, username: 'fixture_owner', name: 'Fixture Owner' }],
    user_profiles: [{ user_id: OWNER, profile_picture: null, banner_picture: null, privacy_settings: {} }],
    friends: [], verse_sub_accounts: [], verse_memberships: [], rora_main_settings: [], rora_posts: [],
  }, { rpc: {
    get_profile_verse_engagement_counts: ({ p_verse_ids }) => p_verse_ids.map((id) => ({ verse_id: id, like_count: 4, comment_count: 2,
      share_count: 1, member_count: id === 304 ? 9 : 120, viewer_liked: false })),
    lifecycle_hidden_subjects: async () => [], account_content_hidden_v1: async () => false, account_is_hidden: async () => false,
  } });
}
beforeEach(async () => {
  seed();
  png ??= await sharp({ create: { width: 64, height: 48, channels: 3, background: '#7a2a8c' } }).png().toBuffer();
  vi.stubGlobal('fetch', async (url) => {
    h.fetched.push(String(url));
    return new Response(png, { status: 200, headers: { 'content-type': 'image/png', 'content-length': String(png.length) } });
  });
  preview.resetPreviewImageCache();
});
afterEach(() => vi.unstubAllGlobals());


describe('independent review: real share resolver and anonymous-author rule', () => {
  test('anonymous owner never appears in a blank post canonical URL or OG page', async () => {
    h.store.tables.profile_verse_publications[0].status = 'hidden';
    h.store.tables.rora[0].username = 'hidden_owner_marker';
    h.store.tables.rora[0].name = 'Hidden Owner Marker';
    h.store.tables.verse_sub_accounts.push({ id: 900, user_id: OWNER, verse_id: 303, versetype: 'aesthetic_club', acc_settings: {} });
    h.store.tables.rora_posts.push({ id: 5001, user_id: OWNER, verse_id: '303', verse_type: 'self_verse', verse_subaccount_id: 900,
      visibility: 'public', text_content: '', media: [], metadata: {} });
    const payload = await service.resolveShare({ type: 'verse-post', id: '5001' });
    expect(payload.creator).toMatchObject({ userId: null, anonymous: true, username: 'username' });
    const page = await request(app).get('/s/verse-post/5001').set('User-Agent', DISCORD);
    expect(page.status).toBe(200);
    process.stdout.write(JSON.stringify({creator:payload.creator,canonical:payload.canonicalUrl,slug:payload.slug,
      ogUrl:page.text.match(/<meta property="og:url"[^>]*>/)?.[0]})+'\n');
    expect(/hidden[_ -]owner[_ -]marker/i.test(JSON.stringify(payload) + page.text)).toBe(false);
  });
  test('source stream stops at 8 MiB even without Content-Length', async () => {
    let chunks = 0, cancelled = false;
    const stream = new ReadableStream({ pull(controller) { if(chunks === 32) return controller.close();
      chunks++; controller.enqueue(new Uint8Array(1024*1024)); }, cancel() { cancelled = true; } });
    expect(await preview.fetchSourceImage('https://api.rorasocial.com/media/fixture', {
      fetchImpl: async () => new Response(stream, {headers:{'content-type':'image/png'}}) })).toBeNull();
    process.stdout.write(JSON.stringify({chunksConsumedMiB:chunks,cancelled})+'\n');
    expect(chunks).toBeLessThanOrEqual(10);
    expect(cancelled).toBe(true);
  });
});

describe('independent preview/redirect controls', () => {
  test.each(['invite_only','first_gen'])('G1 %s does not expose post text, media or owner in OG/model', async (visibility) => {
    h.store.tables.verses[1].visibility = 'invite_only';
    if (visibility === 'first_gen') {
      h.store.tables.verses[1].verse_id = 140;
      h.store.tables.verses[1].recipeKey = null;
      h.store.tables.verse_recipe_instances = h.store.tables.verse_recipe_instances.filter(x=>x.verse_id!==304);
      h.store.tables.profile_verse_publications[1].verse_id = 140;
      h.store.tables.verse_engagement_settings[0].verse_id = 140;
    }
    const verseId = h.store.tables.verses[1].verse_id;
    h.store.tables.verse_sub_accounts.push({ id: 901, user_id: OWNER, verse_id: verseId, versetype: 'aesthetic_club', acc_settings: {} });
    h.store.tables.rora_posts.push({ id: 5002, user_id: OWNER, verse_id: String(verseId), verse_type: 'self_verse', verse_subaccount_id: 901,
      visibility: 'public', text_content: 'PRIVATE_POST_MARKER', media: [{url:'https://api.rorasocial.com/private_marker.jpg',type:'image'}], metadata: {} });
    const model = await service.previewForLink({type:'verse-post',id:'5002'});
    expect(model).toMatchObject({kind:'verse',model:{notice:'Join to see this post',author:{kind:'anonymous'}}});
    const page=await request(app).get('/s/verse-post/5002').set('User-Agent',DISCORD);
    expect(page.status).toBe(200);
    expect(JSON.stringify(model)+page.text).not.toMatch(/PRIVATE_POST_MARKER|private_marker|fixture_owner|Fixture Owner/);
  });
  test.each(['/s/post/1?x=1#p','//evil.example/x','/\\evil.example/x','\\\\evil.example/x',
    'https://rorasocial.com@evil.example/x','https://evil.example/x','javascript:alert(1)',
    'https://rorasocial.com/s/verse/303','/%2f%2fevil.example/x'])('next keeps destination on configured origin: %s',(target)=>{
    const result=resolveFrontendRedirectTarget(target,'/app');
    expect(new URL(result).origin).toBe('https://rorasocial.com');
  });
});
