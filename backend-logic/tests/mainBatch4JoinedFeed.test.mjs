import { beforeEach, expect, test, vi } from 'vitest';

// Exercise the real handler, packet projection and Main access authority. Only
// persistence and unrelated enrichment are isolated; no sessions or writes.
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
const timestamp = '2026-10-01T00:00:00.123456Z';
// Real persona rows always carry purged_at; Main's facts loader selects it (B4-S18-R1).
const persona = (id, user_id, verse_id) => ({ id, user_id, verse_id, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {}, profiledata: {} });
const verse = verse_id => ({ verse_id, owner_user_id: 7, slug: `same-name-${verse_id}`, status: 'active', visibility: 'public',
  template_key: 'aesthetic_club', is_predefined: false, compiled_payload: { name: 'Same name', manifest: { recipe: { key: 'reader' } } } });
const post = (id, extra = {}) => ({ id, user_id: 7, verse_id: '11', verse_type: 'self_verse', verse_subaccount_id: 71,
  visibility: 'public', archived_at: null, post_type: 'verse_post', created_at: timestamp, text_content: `Work ${id}`,
  metadata: { reader: { kind: 'work', title: `Work ${id}`, discussionEnabled: true } }, ...extra });
let tables;
beforeEach(() => {
  h.hiddenOwners = []; h.hiddenPosts = []; h.heldPosts = []; h.freshPosts = null; h.failTable = null; h.reads = [];
  tables = {
    verses: [verse(11), verse(12)],
    verse_sub_accounts: [persona(71, 7, 11), persona(72, 7, 12), persona(81, 8, 11), persona(82, 8, 12)],
    verse_memberships: [{ user_id: 8, verse_id: 11, subaccount_id: 81, status: 'active' }, { user_id: 8, verse_id: 12, subaccount_id: 82, status: 'active' }],
    rora_posts: [post(1)], friends: [], rora: [{ id: 7, username: 'Owner' }, { id: 8, birth_date: '1990-01-01' }],
  };
  h.db = database(tables);
});
async function feed({ user = 8, limit = 30, before } = {}) {
  const res = { statusCode: 200, status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; } };
  await getJoinedVerseFeed({ session: { user: { id: user } }, query: { limit, ...(before ? { before } : {}) } }, res);
  return res;
}
const ids = res => res.body.packets.map(packet => Number(packet.content.contentId));

test('private works leave both global and representative feeds for a member; owner still reads their own', async () => {
  tables.rora_posts = [post(4, { visibility: 'private' }), post(3), post(2, { visibility: 'private', verse_id: '12', verse_subaccount_id: 72 }), post(1, { verse_id: '12', verse_subaccount_id: 72 })];
  const member = await feed({ limit: 1 });
  expect(member.statusCode).toBe(200);
  expect(ids(member)).toEqual([3, 1]);
  expect(member.body.packets.map(packet => packet.verse.verseId)).toEqual([11, 12]);
  expect(ids(await feed({ user: 7 }))).toEqual([4, 3, 2, 1]);
});

test.each(['archive', 'owner hidden', 'quarantine', 'held post', 'blocked author', 'prohibited', 'minor', 'stale membership', 'wrong persona'])('%s is withheld before packet construction', async condition => {
  if (condition === 'archive') tables.rora_posts[0].metadata.reader.archivedAt = timestamp;
  if (condition === 'owner hidden') h.hiddenOwners = [7];
  if (condition === 'quarantine') tables.verse_platform_containment = [{ verse_id: 11, state: 'quarantined' }];
  if (condition === 'held post') h.heldPosts = [1];
  if (condition === 'blocked author') h.hiddenPosts = [1];
  if (condition === 'prohibited') tables.rora_posts[0].metadata.contentClassification = 'prohibited';
  if (condition === 'minor') { tables.rora_posts[0].metadata.contentWarning = true; tables.rora[1].birth_date = '2020-01-01'; }
  if (condition === 'stale membership') tables.verse_memberships = [];
  if (condition === 'wrong persona') tables.rora_posts[0].verse_subaccount_id = 72;
  const result = await feed();
  expect(result.statusCode).toBe(200);
  expect(ids(result)).toEqual([]);
});

test('member-only work is visible to its active exact seat, including an invite-only Verse', async () => {
  tables.verses[0].visibility = 'invite_only'; tables.rora_posts[0].visibility = 'followers';
  expect(ids(await feed())).toEqual([1]);
  tables.verse_memberships[0].subaccount_id = 82;
  expect(ids(await feed())).toEqual([]);
});

test('current self-Verse author privacy uses mutual follows in that same Verse', async () => {
  tables.verse_sub_accounts[0].acc_settings = { settings: { privacy: { accountPrivate: true } }, following: [81] };
  expect(ids(await feed())).toEqual([]);
  tables.verse_sub_accounts[2].acc_settings.following = [71];
  expect(ids(await feed())).toEqual([1]);
});

test('empty filtered pages advance through the bounded scan without pretending the collection ended', async () => {
  tables.rora_posts = Array.from({ length: 12 }, (_, n) => post(12 - n, { visibility: n < 10 ? 'private' : 'public' }));
  const first = await feed({ limit: 1 });
  expect(ids(first)).toEqual([]);
  expect(first.body).toMatchObject({ hasMore: true, nextCursor: `${timestamp}|3` });
  expect(h.reads.filter(read => read.table === 'rora_posts' && read.limit === 3)).toHaveLength(5);
  const next = await feed({ limit: 1, before: first.body.nextCursor });
  expect(ids(next)).toEqual([2]);
  expect(next.body.nextCursor).toBe(`${timestamp}|2`);
  const last = await feed({ limit: 1, before: next.body.nextCursor });
  expect(ids(last)).toEqual([1]);
  expect(last.body).toMatchObject({ hasMore: false, nextCursor: null });
});

test('an additive representative from an older Verse never moves the global cursor', async () => {
  tables.rora_posts = [post(5), post(4), post(3), post(1, { verse_id: '12', verse_subaccount_id: 72 })];
  const first = await feed({ limit: 1 });
  expect(ids(first)).toContain(1);
  expect(first.body.nextCursor).toBe(`${timestamp}|5`);
  expect(ids(await feed({ limit: 1, before: first.body.nextCursor }))).toEqual([4]);
});

test('returned payload is the current authorized row, never the earlier candidate snapshot', async () => {
  h.freshPosts = [post(1, { text_content: 'Current body' })];
  const result = await feed();
  expect(result.body.packets[0].payload.text).toBe('Current body');
  h.freshPosts[0].visibility = 'private';
  expect(ids(await feed())).toEqual([]);
});

test('a candidate concurrently moved to another joined Verse is not rebound under stale metadata', async () => {
  h.freshPosts = [post(1, { verse_id: '12', verse_subaccount_id: 72 })];
  expect(ids(await feed())).toEqual([]);
});

test('failed membership authority read returns an error without any packet body', async () => {
  h.failTable = 'verse_memberships';
  const result = await feed();
  expect(result.statusCode).toBe(500);
  expect(result.body).toEqual({ error: 'Failed to fetch joined-verse feed' });
});

test('predefined legacy seats retain access and their exact persona follow privacy', async () => {
  tables.verses = [{ ...verse(21), is_predefined: true, template_key: 'aesthetics' }];
  tables.verse_sub_accounts = [{ ...persona(71, 7, null), versetype: 'aesthetics' }, { ...persona(81, 8, null), versetype: 'aesthetics' }];
  tables.verse_memberships = [];
  tables.media_legacy_context_aliases = [{ context_label: 'aesthetics', verse_type: 'aesthetics' }];
  tables.rora_posts = [post(1, { verse_id: 'aesthetics', verse_type: 'aesthetics' })];
  expect(ids(await feed())).toEqual([1]);
  tables.verse_user_settings = [{ user_id: 7, verse_type: 'aesthetics', settings: { privacy: { accountPrivate: true } } }];
  expect(ids(await feed())).toEqual([]);
  tables.verse_sub_accounts[0].acc_settings.following = [81];
  tables.verse_sub_accounts[1].acc_settings.following = [71];
  expect(ids(await feed())).toEqual([1]);
});
