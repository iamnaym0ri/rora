// MAIN-B5 C5-2.2 / C5-16.7 (background refresh) and C5-8.1 (native title font):
// the read routes a background refresh re-reads answer a repeated read of
// unchanged content with 304 and no body, and the Library catalog does so even
// though its body carries a per-request traceId. Also: the Library route
// accepts the Predefined shelf (C5-12 correction), and Joined-feed packets
// carry the Verse's own title font. Isolated rows; nothing real is read.
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, catalog: null }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../verseArch/designStudio/designStudioService.js', () => ({ designStudioService: {} }));
vi.mock('../verseArch/controlPlane/supportPolicyStore.js', () => ({ loadSupportPolicy: async () => ({}) }));
vi.mock('../verseArch/verseModel.js', async (original) => ({ ...await original(),
  fetchDiscoverUserVerses: async (options) => ({ verses: h.catalog.filter((row) => !options.section || row.library_section === options.section),
    total: h.catalog.length, offset: 0, limit: 100, nextOffset: null, catalogVersion: 1,
    librarySections: ['predefined', 'public', 'invite_only', 'first_generation'] }) }));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({ outreachDraftGuard: { hidesVerse: async () => false, filterRows: async (rows) => rows } }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { discoverVerses } = await import('../verseArch/verseService.js');
const profile = await import('../roraArch/services/profileVerseLibraryService.js');
const { buildContentPacket } = await import('../roraArch/contracts/contentPacket.js');
const { nativeFontFamilyOf } = await import('../roraArch/contracts/verseNativeFont.js');

const app = express();
app.use((req, _res, next) => { req.user = { id: 30 }; req.session = { user: { id: 30 } }; next(); });
app.get('/verses/discover', discoverVerses);
app.get('/profile/verses/:verseId/comments', profile.listComments);

beforeEach(() => {
  h.catalog = [{ verse_id: 2, slug: 'tech', library_section: 'predefined' }, { verse_id: 303, slug: 'my-liblary', library_section: 'public' }];
  h.store = createMemoryTables({
    verses: [{ verse_id: 303, owner_user_id: 30, slug: 'my-liblary', status: 'active', is_predefined: false, publication: [{ audience: 'public', status: 'published' }] }],
    profile_verse_comments: [{ id: 21, verse_id: 303, user_id: 30, body: 'first', created_at: '2026-10-10T00:00:00Z' }],
    rora: [{ id: 30, username: 'fixture_member', name: 'Member' }], user_profiles: [], user_blocks: [],
  });
});

describe('C5-2.2 Library catalog refresh', () => {
  test('a repeated read of an unchanged catalog is 304 with no body, although every 200 carries its own traceId', async () => {
    const first = await request(app).get('/verses/discover?limit=100&offset=0').set('x-request-id', 'trace-a');
    expect(first.status).toBe(200);
    expect(first.body.traceId).toBe('trace-a');
    const etag = first.headers.etag;
    expect(etag).toMatch(/^W\/"c5-/);
    const again = await request(app).get('/verses/discover?limit=100&offset=0').set('x-request-id', 'trace-b').set('If-None-Match', etag);
    expect(again.status).toBe(304);
    expect(again.text).toBe('');
    h.catalog.push({ verse_id: 1, slug: 'aesthetics', library_section: 'public' });
    const changed = await request(app).get('/verses/discover?limit=100&offset=0').set('If-None-Match', etag);
    expect(changed.status).toBe(200);
    expect(changed.headers.etag).not.toBe(etag);
  });
  test('C5-12 correction: the route accepts the Predefined shelf (it answered 400 before)', async () => {
    const response = await request(app).get('/verses/discover?section=predefined');
    expect(response.status).toBe(200);
    expect(response.body.verses.map((row) => row.slug)).toEqual(['tech']);
    expect((await request(app).get('/verses/discover?section=invented')).status).toBe(400);
  });
});

describe('C5-2.2 comment refresh', () => {
  test('Profile Verse comments: unchanged list is 304; a new comment changes the ETag', async () => {
    const first = await request(app).get('/profile/verses/303/comments');
    expect(first.status).toBe(200);
    const again = await request(app).get('/profile/verses/303/comments').set('If-None-Match', first.headers.etag);
    expect(again.status).toBe(304);
    h.store.tables.profile_verse_comments.push({ id: 22, verse_id: 303, user_id: 30, body: 'second', created_at: '2026-10-11T00:00:00Z' });
    const changed = await request(app).get('/profile/verses/303/comments').set('If-None-Match', first.headers.etag);
    expect(changed.status).toBe(200);
    expect(changed.body.comments).toHaveLength(2);
  });
});

describe('C5-8.1 native title font in the packet', () => {
  test('the packet carries verse.identity.nativeFontFamily from the compiled design tokens, else null', () => {
    const verseRow = { compiled_payload: { manifest: { runtime: { designTokens: { fontDisplay: '"Source Serif Pro", Georgia, serif' } } } } };
    expect(nativeFontFamilyOf(verseRow)).toBe('"Source Serif Pro", Georgia, serif');
    expect(nativeFontFamilyOf({ compiled_payload: { manifest: { runtime: { themeTokens: { fontDisplay: 'Inter' } } } } })).toBe('Inter');
    const packet = buildContentPacket({ verseKey: 'self_verse', verseName: 'My Library', contentId: 1, contentType: 'post', nativeFontFamily: nativeFontFamilyOf(verseRow) });
    expect(packet.verse.identity).toEqual({ nativeFontFamily: '"Source Serif Pro", Georgia, serif' });
    expect(buildContentPacket({ verseKey: 'aesthetics', verseName: 'Aesthetics', contentId: 2, contentType: 'post', fontClass: 'verse-font-aesthetics' }).verse)
      .toMatchObject({ fontClass: 'verse-font-aesthetics', identity: { nativeFontFamily: null } });
  });
});
