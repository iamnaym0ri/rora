// Release 2.2.19k (owner brief S4, G1-G4): a listed Verse's pictures for everyone who can see the listing, and no card
// that requests a picture nobody can be served. Owner, 19 Nov: "show them" (posts, rooms and members stay private).
// Unit level: mediaArch/verseListingVisuals.js. Migration 62 (the banner reference walker and the listing rule) is
// verified on production by its verify file and rehearsed before apply.
import { beforeAll, describe, expect, test, vi } from 'vitest';

vi.mock('../shared/logger.js', () => ({ logger: { warn() {}, error() {}, info() {} } }));
process.env.RORA_PUBLIC_MEDIA_ORIGIN = 'https://api.rorasocial.com';
process.env.RORA_MEDIA_REFERENCE_SECRET = 'listing-pictures-test-secret-0123456789abcdef';
const ref = await import('../mediaArch/mediaReference.js');
ref.resetMediaReferenceKeys();
const lv = await import('../mediaArch/verseListingVisuals.js');

const url = (objectKey) => ref.mediaUrlForObject({ bucket: 'rora-media', objectKey });
const HERO = 'verse/330/design/hero/aaaa.jpg';
const BG = 'verse/330/design/background/bbbb.jpg';
const BANNER = 'verse/330/resources/cccccccc-0000-4000-8000-000000000001.webp';
const ROUTE_ID = 'dddddddd-0000-4000-8000-000000000002';

function fakeDb({ verse = null, owned = [], resources = [], ruleOk = true, ruleError = false } = {}) {
  const rpc = vi.fn(async () => (ruleError ? { error: { code: '42883' } } : { data: ruleOk, error: null }));
  const from = vi.fn((table) => {
    const filters = [];
    const q = {
      select() { return q; },
      eq(col, val) { filters.push((row) => String(row[col]) === String(val)); return q; },
      in(col, vals) { filters.push((row) => vals.map(String).includes(String(row[col]))); return q; },
      maybeSingle() { q.single = true; return q; },
      then(resolve) {
        const rows = (table === 'verses' ? (verse ? [verse] : []) : table === 'owned_media_objects' ? owned : resources)
          .filter((row) => filters.every((f) => f(row)));
        return Promise.resolve({ data: q.single ? rows[0] || null : rows, error: null }).then(resolve);
      },
    };
    return q;
  });
  return { rpc, from };
}
const verseRow = (pictures = {}) => ({
  verse_id: 330, status: 'active', is_predefined: false, builder_config: null,
  manifest: { configAuthority: 'canonical', builderSurface: { showcase: {
    heroImageUrl: url(HERO), backgroundImageUrl: url(BG), browseAnimationUrl: url(BANNER), ...pictures } } },
  heroUi: null,
});

describe('coordinates', () => {
  test('the Verse comes from the object key, never from the request', () => {
    expect(lv.verseIdFromObjectKey(HERO)).toBe(330);
    expect(lv.verseIdFromObjectKey('user/7/avatar.jpg')).toBeNull();
    expect(lv.verseIdFromObjectKey('verse/0/x.jpg')).toBeNull();
  });
  test('gateway URLs and the resource route both decode; anything else does not', () => {
    expect(lv.decodeVisualUrl(url(HERO))).toEqual({ bucket: 'rora-media', objectKey: HERO });
    expect(lv.decodeVisualUrl(`/verses/330/resources/${ROUTE_ID}/content`)).toEqual({ verseId: 330, resourceId: ROUTE_ID });
    expect(lv.decodeVisualUrl('https://example.com/a.jpg')).toBeNull();
    expect(lv.decodeVisualUrl('/assets/template-hero.webp')).toBeNull();
  });
});

describe('admitting a listed Verse picture to a signed-in viewer', () => {
  test('an owned hero and a Resource banner of the Verse are admitted; the rule is asked', async () => {
    const db = fakeDb({ verse: verseRow(), owned: [{ id: 'o1', bucket: 'rora-media', object_key: HERO, deleted_at: null }],
      resources: [{ id: 'r1', verse_id: 330, storage_bucket: 'rora-media', storage_object_key: BANNER, status: 'active', moderation_status: 'clean', deleted_at: null }] });
    expect(await lv.admitListingVisualObject({ bucket: 'rora-media', objectKey: HERO, viewerId: 9 }, { supabase: db }))
      .toMatchObject({ bucket: 'rora-media', object_key: HERO, listingVisual: 'hero' });
    lv.forgetListingVisuals(330);
    expect(await lv.admitListingVisualObject({ bucket: 'rora-media', objectKey: BANNER, viewerId: 9 }, { supabase: db }))
      .toMatchObject({ listingVisual: 'banner' });
    expect(db.rpc).toHaveBeenCalledWith('verse_listing_visual_ok_v1', expect.objectContaining({ p_verse_id: 330 }));
  });
  test('refused: signed out, not a current picture, deleted, unscreened, or the Verse is not listable', async () => {
    const owned = [{ id: 'o1', bucket: 'rora-media', object_key: HERO, deleted_at: null }];
    const cases = [
      [{ viewerId: null }, fakeDb({ verse: verseRow(), owned })],
      [{}, fakeDb({ verse: verseRow({ heroImageUrl: url('verse/330/design/hero/other.jpg') }), owned })],
      [{}, fakeDb({ verse: verseRow(), owned: [{ ...owned[0], deleted_at: '2026-11-01' }] })],
      [{}, fakeDb({ verse: verseRow(), owned, ruleOk: false })],
      [{}, fakeDb({ verse: verseRow(), owned, ruleError: true })],
      [{}, fakeDb({ verse: { ...verseRow(), status: 'archived' }, owned })],
      [{}, fakeDb({ verse: null, owned })],
    ];
    for (const [over, db] of cases) {
      lv.forgetListingVisuals(330);
      expect(await lv.admitListingVisualObject({ bucket: 'rora-media', objectKey: HERO, viewerId: 9, ...over }, { supabase: db })).toBeNull();
    }
    lv.forgetListingVisuals(330);
    const unscreened = fakeDb({ verse: verseRow(), resources: [{ id: 'r1', verse_id: 330, storage_bucket: 'rora-media', storage_object_key: BANNER,
      status: 'active', moderation_status: 'removed', deleted_at: null }] });
    expect(await lv.admitListingVisualObject({ bucket: 'rora-media', objectKey: BANNER, viewerId: 9 }, { supabase: unscreened })).toBeNull();
  });
  test('a Resource read through the route: only the Verse\'s own current picture, only when clean', async () => {
    lv.forgetListingVisuals(330);
    const db = fakeDb({ verse: verseRow({ heroImageUrl: `/verses/330/resources/${ROUTE_ID}/content` }) });
    const row = { id: ROUTE_ID, verse_id: 330, status: 'active', moderation_status: 'clean', deleted_at: null };
    expect(await lv.isListingVisualResource({ verseId: 330, row, viewerId: 9 }, { supabase: db })).toBe(true);
    expect(await lv.isListingVisualResource({ verseId: 330, row, viewerId: null }, { supabase: db })).toBe(false);
    expect(await lv.isListingVisualResource({ verseId: 330, row: { ...row, moderation_status: 'removed' }, viewerId: 9 }, { supabase: db })).toBe(false);
    expect(await lv.isListingVisualResource({ verseId: 331, row, viewerId: 9 }, { supabase: db })).toBe(false);
    expect(await lv.isListingVisualResource({ verseId: 330, row: { ...row, id: 'eeeeeeee-0000-4000-8000-000000000003' }, viewerId: 9 }, { supabase: db })).toBe(false);
  });
});

describe('dead references are sent as null', () => {
  test('refused, deleted and unknown objects are dead; clean ones and template art are kept', async () => {
    const db = fakeDb({
      owned: [{ bucket: 'rora-media', object_key: HERO, deleted_at: null }, { bucket: 'rora-media', object_key: BG, deleted_at: '2026-11-01' }],
      resources: [{ id: 'r1', storage_bucket: 'rora-media', storage_object_key: BANNER, status: 'active', moderation_status: 'removed', deleted_at: null }],
    });
    const rows = [{ verse_id: 330, hero_type: 'image', hero_value: url('verse/330/design/hero/gone.jpg'),
      showcase: { heroImageUrl: url(HERO), backgroundImageUrl: url(BG), browseAnimationUrl: url(BANNER) } },
      { verse_id: 2, showcase: { heroImageUrl: '/assets/template.webp' } }];
    const [one, two] = await lv.withoutDeadListingVisuals(rows, { supabase: db });
    expect(one.showcase).toEqual({ heroImageUrl: url(HERO), backgroundImageUrl: null, browseAnimationUrl: null });
    expect(one.hero_value).toBeNull();
    expect(two).toBe(rows[1]);
    expect(rows[0].showcase.backgroundImageUrl).toBe(url(BG)); // input untouched
  });
  test('a failed state read changes nothing (fails open to the previous behaviour)', async () => {
    const db = { from: () => ({ select() { return this; }, in() { return Promise.resolve({ data: null, error: { code: 'XX' } }); } }) };
    const rows = [{ showcase: { heroImageUrl: url(HERO) } }];
    expect(await lv.withoutDeadListingVisuals(rows, { supabase: db })).toBe(rows);
  });
});
