// REFINEMENT List 03 S2 ("updates win over caches"): a Verse's NEW hero, background or banner is admitted at once.
// The listing-picture gate caches each Verse's current pictures for 30 s. Before this change a picture set inside that
// window was refused (404) to a signed-in non-member until the entry expired, on every instance, whichever write path
// changed it (nothing ever called forgetListingVisuals). Now a miss on a cached list older than 1 s is read again once.
// Real: mediaArch/verseListingVisuals.js. Faked: the database (a Verse row the test can change, the listing rule).
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('../shared/logger.js', () => ({ logger: { warn() {}, error() {}, info() {} } }));
process.env.RORA_PUBLIC_MEDIA_ORIGIN = 'https://api.rorasocial.com';
process.env.RORA_MEDIA_REFERENCE_SECRET = 'list03-listing-update-secret-0123456789abcdef';
const ref = await import('../mediaArch/mediaReference.js');
ref.resetMediaReferenceKeys();
const lv = await import('../mediaArch/verseListingVisuals.js');

const url = (objectKey) => ref.mediaUrlForObject({ bucket: 'rora-media', objectKey });
const OLD_HERO = 'verse/330/design/hero/1780855697284-2abbdad4-35f1-4c80-9b5c-639d9f38f225.jpg';
const NEW_HERO = 'verse/330/design/hero/1780855799999-7f0e2d1c-3b4a-4c5d-8e6f-708192a3b4c5.jpg';
const OLD_RID = 'cccccccc-0000-4000-8000-000000000001';
const NEW_RID = 'dddddddd-0000-4000-8000-000000000002';

let verse; let reads;
const owned = [OLD_HERO, NEW_HERO].map((key, i) => ({ id: `o${i}`, bucket: 'rora-media', object_key: key, deleted_at: null }));
const resources = [OLD_RID, NEW_RID].map((id) => ({ id, verse_id: 330, storage_bucket: 'rora-resource-private',
  storage_object_key: `verse/330/resources/${id}.webp`, status: 'active', moderation_status: 'clean', deleted_at: null }));
const db = {
  rpc: async () => ({ data: true, error: null }),
  from(table) {
    const filters = [];
    const q = {
      select() { return q; },
      eq(col, val) { filters.push((row) => String(row[col]) === String(val)); return q; },
      maybeSingle() { q.single = true; return q; },
      then(resolve) {
        if (table === 'verses') reads += 1;
        const rows = (table === 'verses' ? [verse] : table === 'owned_media_objects' ? owned : resources).filter((r) => filters.every((f) => f(r)));
        return Promise.resolve({ data: q.single ? rows[0] || null : rows, error: null }).then(resolve);
      },
    };
    return q;
  },
};
const verseRow = ({ hero, bannerRid }) => ({ verse_id: 330, status: 'active', is_predefined: false, builder_config: null, heroUi: null,
  manifest: { configAuthority: 'canonical', builderSurface: { showcase: { heroImageUrl: url(hero),
    browseAnimationUrl: `/verses/330/resources/${bannerRid}/content` } } } });
const admitHero = (key) => lv.admitListingVisualObject({ bucket: 'rora-media', objectKey: key, viewerId: 9 }, { supabase: db });
const bannerOk = (rid) => lv.isListingVisualResource({ verseId: 330, row: resources.find((r) => r.id === rid), viewerId: 9 }, { supabase: db });

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-22T20:00:00Z'));
  lv.forgetListingVisuals(330); reads = 0;
  verse = verseRow({ hero: OLD_HERO, bannerRid: OLD_RID });
});
afterEach(() => vi.useRealTimers());

test('a new hero is admitted on the next request after the change, not 30 s later', async () => {
  expect(await admitHero(OLD_HERO)).toMatchObject({ listingVisual: 'hero' });             // caches [OLD_HERO]
  verse = verseRow({ hero: NEW_HERO, bannerRid: OLD_RID });                               // the owner sets a new hero
  vi.advanceTimersByTime(2_000);                                                         // well inside the 30 s entry
  const admitted = await admitHero(NEW_HERO);
  console.log('L03 new hero admitted 2 s after the change:', Boolean(admitted), 'verse reads', reads);
  expect(admitted).toMatchObject({ object_key: NEW_HERO, listingVisual: 'hero' });
  expect(reads).toBe(2);                                                                  // one re-read, on the miss
});

test('a new banner Resource (/resources/:rid/content) is admitted at once too', async () => {
  expect(await bannerOk(OLD_RID)).toBe(true);
  verse = verseRow({ hero: OLD_HERO, bannerRid: NEW_RID });
  vi.advanceTimersByTime(5_000);
  expect(await bannerOk(NEW_RID)).toBe(true);
});

test('a match costs no extra read; refusals re-read at most once a second per Verse', async () => {
  for (let i = 0; i < 5; i += 1) expect(await admitHero(OLD_HERO)).toBeTruthy();
  expect(reads).toBe(1);
  vi.advanceTimersByTime(1_500);
  const stranger = 'verse/330/design/hero/not-a-current-picture.jpg';
  for (let i = 0; i < 5; i += 1) expect(await admitHero(stranger)).toBeNull();           // still refused (rule unchanged)
  expect(reads).toBe(2);                                                                  // one re-read for five refusals
});

test('the rule is unchanged: a picture that is not current is refused after the re-read', async () => {
  await admitHero(OLD_HERO);
  verse = verseRow({ hero: NEW_HERO, bannerRid: OLD_RID });
  vi.advanceTimersByTime(31_000);                                                         // entry expired: fresh read
  expect(await admitHero(OLD_HERO)).toBeNull();
  expect(await admitHero(NEW_HERO)).toBeTruthy();
});
