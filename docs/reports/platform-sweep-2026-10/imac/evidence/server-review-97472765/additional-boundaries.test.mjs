// Reviewer fixture for 97472765. Copy to the exported backend/tests directory and run with Vitest.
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
import { noteVersePostRemoved } from '../verseArch/services/versePostOutcomeLog.js';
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
