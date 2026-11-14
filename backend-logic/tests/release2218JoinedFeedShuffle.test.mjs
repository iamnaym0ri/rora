/**
 * Release 2.2.18 (owner item 22): shuffle on reload, joined Verse feed (contracts/joinedFeedShuffle.js).
 *   - Without a seed: today's order exactly (newest first, representative rows after, today's cursor).
 *   - With a seed: page 1 is a mix of the over-fetched window plus the representative rows; later pages are the same
 *     raw segments as without a seed, mixed; the cursor is the raw scan's and carries the seed. Across all pages every
 *     readable post comes exactly once (no duplicates, no gaps); the same seed gives the same order, two seeds two.
 * REAL: getJoinedVerseFeed, packet projection and Main access authority (the harness of mainBatch4JoinedFeed.test.mjs).
 * Run: npx vitest run tests/release2218JoinedFeedShuffle.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ db: null, hiddenOwners: [], hiddenPosts: [], heldPosts: [], freshPosts: null, failTable: null, reads: [] }));
vi.mock('../shared/db.js', () => ({ supabase: {
  from: (...args) => h.db.from(...args), rpc: (...args) => h.db.rpc(...args),
} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {}, error() {}, info() {} } }));
vi.mock('../roraArch/contracts/verseMetadataRegistry.js', () => ({ getVerseMetadataBatch: async () => [] }));
vi.mock('../roraArch/contracts/rendererRegistry.js', () => ({ resolveRenderer: () => null }));
vi.mock('../roraArch/services/savedContentService.js', () => ({ checkSavedBatch: async () => new Set() }));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({ outreachDraftGuard: { filterRows: async rows => rows } }));
vi.mock('../moderationArch/moderationHooks.js', () => ({
  filterPosts: async rows => rows.filter(row => !h.hiddenPosts.includes(row.id)).map(row => h.heldPosts.includes(row.id)
    ? { ...row, _moderation: { moderationState: 'quarantined' } } : row),
  annotatePacketsForFeed: async packets => packets,
}));
vi.mock('../mediaArch/mediaProjection.js', () => ({ projectMediaDeep: value => value }));
import { getJoinedVerseFeed } from '../roraArch/services/contentDeliveryService.js';

function splitTop(value) {
  const parts = []; let depth = 0, current = '';
  for (const ch of value) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { parts.push(current); current = ''; } else current += ch;
  }
  if (current) parts.push(current);
  return parts;
}
function term(value) {
  if (value.startsWith('and(')) { const parts = splitTop(value.slice(4, -1)).map(term); return row => parts.every(fn => fn(row)); }
  const [key, op, ...rest] = value.split('.'), wanted = rest.join('.');
  if (op === 'in') return row => wanted.slice(1, -1).split(',').includes(String(row[key]));
  if (op === 'eq') return row => String(row[key]) === wanted;
  if (op === 'is') return row => wanted === 'null' ? row[key] == null : String(row[key]) === wanted;
  if (op === 'lt') return row => key === 'id' ? Number(row[key]) < Number(wanted) : row[key] < wanted;
  throw new Error(`Unsupported fixture filter: ${value}`);
}
function database(tables) {
  return {
    from(table) {
      const filters = [], orders = []; let maximum = Infinity, single = false;
      const read = { table, columns: null, limit: null, ids: null };
      const query = {
        select(columns) { read.columns = columns; return this; },
        eq(key, value) { filters.push(row => String(row[key]) === String(value)); return this; },
        neq(key, value) { filters.push(row => String(row[key]) !== String(value)); return this; },
        is(key, value) { filters.push(row => (row[key] ?? null) === value); return this; },
        in(key, values) { if (key === 'id') read.ids = values; filters.push(row => values.map(String).includes(String(row[key]))); return this; },
        not(key, op, value) { const fn = term(`${key}.${op}.${value}`); filters.push(row => !fn(row)); return this; },
        lt(key, value) { filters.push(term(`${key}.lt.${value}`)); return this; },
        or(value) { const parts = splitTop(value).map(term); filters.push(row => parts.some(fn => fn(row))); return this; },
        order(key, { ascending }) { orders.push([key, ascending]); return this; },
        limit(value) { maximum = value; read.limit = value; return this; },
        maybeSingle() { single = true; return this; },
        then(resolve, reject) {
          h.reads.push(read);
          const source = table === 'rora_posts' && read.ids && h.freshPosts ? h.freshPosts : tables[table] || [];
          const rows = source.filter(row => filters.every(fn => fn(row))).sort((a, b) => {
            for (const [key, ascending] of orders) {
              if (a[key] !== b[key]) return (a[key] < b[key] ? -1 : 1) * (ascending ? 1 : -1);
            }
            return 0;
          }).slice(0, maximum);
          return Promise.resolve({ data: structuredClone(single ? rows[0] || null : rows),
            error: table === h.failTable ? new Error('Isolated authority read failed') : null }).then(resolve, reject);
        },
      };
      return query;
    },
    async rpc(name, args) {
      if (name !== 'account_content_hidden_v1') throw new Error(`Unexpected fixture RPC ${name}`);
      return { data: h.hiddenOwners.includes(args.p_user_id), error: null };
    },
  };
}
let tables;
const at = (n) => new Date(Date.parse('2026-11-01T00:00:00Z') + n * 60_000).toISOString().replace('Z', '123Z');
const persona = (id, user_id, verse_id) => ({ id, user_id, verse_id, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {}, profiledata: {} });
const verse = verse_id => ({ verse_id, owner_user_id: 7, slug: `v-${verse_id}`, status: 'active', visibility: 'public',
  template_key: 'aesthetic_club', is_predefined: false, compiled_payload: { name: 'V', manifest: { recipe: { key: 'reader' } } } });
const post = (id, minute, extra = {}) => ({ id, user_id: 7, verse_id: '11', verse_type: 'self_verse', verse_subaccount_id: 71,
  visibility: 'public', archived_at: null, post_type: 'verse_post', created_at: at(minute), text_content: `Work ${id}`,
  metadata: { reader: { kind: 'work', title: `Work ${id}`, discussionEnabled: true } }, ...extra });
const BUSY = 70, QUIET = 6;
beforeEach(() => {
  h.hiddenOwners = []; h.hiddenPosts = []; h.heldPosts = []; h.freshPosts = null; h.failTable = null; h.reads = [];
  tables = {
    verses: [verse(11), verse(12)],
    verse_sub_accounts: [persona(71, 7, 11), persona(72, 7, 12), persona(81, 8, 11), persona(82, 8, 12)],
    verse_memberships: [{ user_id: 8, verse_id: 11, subaccount_id: 81, status: 'active' }, { user_id: 8, verse_id: 12, subaccount_id: 82, status: 'active' }],
    // A busy Verse (newest) and a quiet one whose posts are all older, so its representative rows sit below page 1.
    rora_posts: [
      ...Array.from({ length: BUSY }, (_, n) => post(1000 + n, 1000 + n)),
      ...Array.from({ length: QUIET }, (_, n) => post(100 + n, 100 + n, { verse_id: '12', verse_subaccount_id: 72 })),
    ],
    friends: [], rora: [{ id: 7, username: 'Owner' }, { id: 8, birth_date: '1990-01-01' }],
  };
  h.db = database(tables);
});
async function feed({ limit = 10, before, seed } = {}) {
  const res = { statusCode: 200, status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; } };
  await getJoinedVerseFeed({ session: { user: { id: 8 } }, query: { limit, ...(before ? { before } : {}), ...(seed != null ? { seed: String(seed) } : {}) } }, res);
  return res;
}
const ids = res => res.body.packets.map(packet => Number(packet.content.contentId));
async function allPages(opts) {
  const pages = [];
  let before;
  for (let i = 0; i < 40; i++) {
    const res = await feed({ ...opts, before });
    expect(res.statusCode).toBe(200);
    pages.push(ids(res));
    if (!res.body.hasMore) break;
    before = res.body.nextCursor;
    expect(before).toBeTruthy();
  }
  return pages;
}
const everyPost = () => [...Array.from({ length: BUSY }, (_, n) => 1000 + n), ...Array.from({ length: QUIET }, (_, n) => 100 + n)].sort((a, b) => a - b);

describe('without a seed: today exactly', () => {
  test('newest first, representative rows after, today\'s cursor', async () => {
    const first = await feed({ limit: 10 });
    expect(ids(first)).toEqual([...Array.from({ length: 10 }, (_, n) => 1069 - n), 105, 104, 103, 102]);
    expect(first.body.nextCursor).toBe(`${at(1060)}|1060`);
  });
});

describe('with a seed', () => {
  test('every readable post comes exactly once across the pages: no duplicates, no gaps', async () => {
    const pages = await allPages({ limit: 10, seed: 123456789 });
    const seen = pages.flat();
    expect(new Set(seen).size).toBe(seen.length);
    expect([...seen].sort((a, b) => a - b)).toEqual(everyPost());
  });

  // Release 2.2.19 (owner item 11): restated. A seeded page 1 now DRAWS two pages' worth from a deeper window (six
  // pages' worth) with a flatter recency weight, so a reload can bring older posts; its cursor starts at the top of the
  // feed and names what page 1 showed; later pages are the next unshown posts in the raw order.
  test('page 1 draws two pages from a deeper window, plus the representative rows; it is not newest-first', async () => {
    const first = await feed({ limit: 10, seed: 42 });
    const page = ids(first);
    expect(page).toHaveLength(20 + 4);
    const busy = page.filter((id) => id >= 1000);
    expect(busy).toHaveLength(20);
    expect(busy.every((id) => id >= 1010)).toBe(true); // within the newest 60 (the deeper window)
    expect(page.filter((id) => id < 1000).sort()).toEqual([102, 103, 104, 105]);
    expect(page).not.toEqual([...page].sort((a, b) => b - a));
    // The cursor starts at the top of the feed (the newest row, id + 1), with the seed and what page 1 showed.
    expect(first.body.nextCursor.startsWith(`${at(1069)}|1070|s42|r`)).toBe(true);
  });

  test('later pages are the next unshown posts in the raw order, mixed', async () => {
    const seeded = await allPages({ limit: 10, seed: 7 });
    const shown = new Set(seeded[0]);
    for (const page of seeded.slice(1)) {
      const unshown = everyPost().filter((id) => !shown.has(id)).sort((a, b) => b - a);
      expect([...page].sort((a, b) => b - a)).toEqual(unshown.slice(0, page.length));
      for (const id of page) shown.add(id);
    }
  });

  test('the same seed gives the same order; two seeds give two', async () => {
    const a = ids(await feed({ limit: 10, seed: 1001 }));
    const again = ids(await feed({ limit: 10, seed: 1001 }));
    const b = ids(await feed({ limit: 10, seed: 2002 }));
    expect(again).toEqual(a);
    expect(b).not.toEqual(a);
  });

  test('a reload can bring older posts, and newer ones stay likelier', async () => {
    let reachedOlder = 0, drawnSum = 0, drawnCount = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const busy = ids(await feed({ limit: 10, seed })).filter((id) => id >= 1000);
      if (busy.some((id) => id < 1050)) reachedOlder += 1; // older than the newest 2x window 2.2.18 always showed
      drawnSum += busy.reduce((acc, id) => acc + id, 0); drawnCount += busy.length;
    }
    expect(reachedOlder).toBeGreaterThan(25);
    // The deeper window is 1010-1069 (mean 1039.5): the draw leans newer.
    expect(drawnSum / drawnCount).toBeGreaterThan(1042);
  });

  test('the cursor alone carries the seed; a bad seed is today\'s order', async () => {
    const first = await feed({ limit: 10, seed: 99 });
    const viaParam = ids(await feed({ limit: 10, seed: 99, before: first.body.nextCursor }));
    const viaCursor = ids(await feed({ limit: 10, before: first.body.nextCursor }));
    expect(viaCursor).toEqual(viaParam);
    for (const bad of ['0', '-3', '2147483648', 'abc', '1.5']) {
      expect(ids(await feed({ limit: 10, seed: bad }))).toEqual(ids(await feed({ limit: 10 })));
    }
  });
});
