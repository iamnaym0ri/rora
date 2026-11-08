// Reviewer fixture for 0bbc5f51. Copy to the exported backend/tests directory and run with Vitest.
// Real outcome writer, owner-log reader and owner API; in-memory database, closed network address.
import { beforeEach, expect, test, vi } from 'vitest';
const w = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = '/nonexistent/imac-227.env';
  process.env.SUPABASE_URL = 'http://127.0.0.1:9';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture';
  return { db: null };
});
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => w.db.client.from(...a), rpc: (...a) => w.db.client.rpc(...a) }, query: () => { throw Error('unexpected SQL'); } }));
vi.mock('../shared/logger.js', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
import { createMemoryTables } from './helpers/memoryTables.mjs';
import { noteVersePostRemoved, recordVersePostOutcome } from '../verseArch/services/versePostOutcomeLog.js';
import { getVerseOwnerAudit } from '../verseArch/verseService.js';

beforeEach(() => {
  w.db = createMemoryTables({
    verses: [{ verse_id: 77, owner_user_id: 30, status: 'active' }],
    verse_owner_audit_events: [],
    rora_posts: [{ id: 501, verse_id: '77', user_id: 28, verse_subaccount_id: 13, metadata: {} }],
  });
});

test('DEFECT 767: concurrent notices for the same removed post insert two audit rows', async () => {
  await Promise.all([noteVersePostRemoved(501), noteVersePostRemoved(501)]);
  expect(w.db.tables.verse_owner_audit_events.map(r => r.target_id)).toEqual(['501', '501']);
});

test('CONTROL: sequential notices still deduplicate', async () => {
  await noteVersePostRemoved(501);
  await noteVersePostRemoved(501);
  expect(w.db.tables.verse_owner_audit_events).toHaveLength(1);
});

test('CONTROL: owner can read the new row; another member and an absent user cannot', async () => {
  await noteVersePostRemoved(501);
  const read = async user => {
    const res = { statusCode: 200, status(n) { this.statusCode = n; return this; }, json(b) { this.body = b; return this; }, set() {} };
    await getVerseOwnerAudit({ user, params: { id: '77' }, query: {}, headers: {}, get() {} }, res);
    return res;
  };
  const owner = await read({ id: 30 });
  expect(owner.statusCode).toBe(200);
  expect(owner.body.audit.entries).toHaveLength(1);
  expect((await read({ id: 28 })).statusCode).toBe(403);
  expect((await read(undefined)).statusCode).toBe(401);
});

// New .2 boundary: an operation key does not provide atomic deduplication either.
test('DEFECT 767 extension: concurrent identical operation refusals insert two rows', async () => {
  const args = { verseId: 77, userId: 28, personaId: 13, outcome: 'refused', operation: '6f1d2c3b-4a59-4e6f-8a7b-9c0d1e2f3a4b' };
  await Promise.all([recordVersePostOutcome(args), recordVersePostOutcome(args)]);
  const rows = w.db.tables.verse_owner_audit_events;
  expect(rows).toHaveLength(2);
  expect(rows[0].metadata.operation).toBe(rows[1].metadata.operation);
  expect(rows.map(r => r.action_type)).toEqual(['verse.post.refused', 'verse.post.refused']);
});
