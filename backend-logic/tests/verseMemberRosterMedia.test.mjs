// Owner, 28 Oct: pictures missing in the Command Panel's People in older
// Verses. A Verse profile saved before Storage went private holds the direct
// Storage URL, which no longer loads. The roster (GET /verses/:id/members and
// the entry rail) now hands out the Media Gateway URL for it, like every other
// profile picture, and the retired default hotlink becomes the client default.
import { beforeAll, expect, test, vi } from 'vitest';

vi.hoisted(() => {
  process.env.SUPABASE_URL = 'https://roster-test.supabase.co';
  process.env.RORA_MEDIA_REFERENCE_SECRET = 'roster-media-test-secret';
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = 'https://api.roster-test.example';
});
vi.mock('../shared/db.js', async () => {
  const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
  return { supabase: createMemoryTables({}).client };
});
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));

const STORAGE = 'https://roster-test.supabase.co/storage/v1/object/public/rora-media';
const RETIRED_DEFAULT = 'https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg';
const RESOURCE_ID = '0d4f6a52-8c1e-4b7a-9f3d-2a6b8c9d0e1f';

let verseModel;
beforeAll(async () => { verseModel = await import('../verseArch/verseModel.js'); });

const pictures = {
  1: { pfp: `${STORAGE}/legacy/users/1/pfp.jpg`, banner: `${STORAGE}/legacy/users/1/banner.jpg` },
  2: { pfp: 'https://api.roster-test.example/media/v1/o/already.sig.jpg' },
  3: { pfp: RETIRED_DEFAULT },
  4: {},
  5: { pfp: { resourceId: RESOURCE_ID, renditionKey: 'avatar.sq' } },
  6: { pfp: 'javascript:alert(1)' },
};
const makeDb = () => ({
  from(table) {
    let rows = table === 'verse_memberships'
      ? Object.keys(pictures).map((id) => ({ id: Number(id), verse_id: 9, user_id: Number(id), subaccount_id: 100 + Number(id), role: 'member', status: 'active', joined_at: `2026-10-0${id}` }))
      : Object.entries(pictures).map(([id, media]) => ({ id: 100 + Number(id), user_id: Number(id), verse_id: 9, profiledata: { username: `u${id}`, ...media } }));
    const query = {
      select() { return query; },
      eq(column, value) { rows = rows.filter((row) => String(row[column]) === String(value)); return query; },
      in(column, values) { rows = rows.filter((row) => values.map(String).includes(String(row[column]))); return query; },
      order() { return query; },
      then(resolve, reject) { return Promise.resolve({ data: rows, error: null }).then(resolve, reject); },
    };
    return query;
  },
});

test('roster pictures are browser values: gateway for Storage, local default for the retired hotlink', async () => {
  const rows = await verseModel.listVerseMembershipsForRail({ verseId: 9 }, makeDb());
  const by = Object.fromEntries(rows.map((row) => [row.id, row]));

  expect(by[1].avatar_url).toMatch(/^https:\/\/api\.roster-test\.example\/media\/v1\/o\//);
  expect(by[1].banner_url).toMatch(/^https:\/\/api\.roster-test\.example\/media\/v1\/o\//);
  expect(JSON.stringify(rows)).not.toContain('supabase.co');

  expect(by[2].avatar_url).toBe('https://api.roster-test.example/media/v1/o/already.sig.jpg');
  expect(by[3].avatar_url).toBeNull();
  expect(by[4].avatar_url).toBeNull();
  expect(by[4].banner_url).toBeNull();
  expect(by[5].avatar_url).toBe(`/verses/9/resources/${RESOURCE_ID}/renditions/avatar.sq`);
  expect(by[6].avatar_url).toBeNull();
});
