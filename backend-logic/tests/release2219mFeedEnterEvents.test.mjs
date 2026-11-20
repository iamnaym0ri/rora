// Release 2.2.19m (iMac 2.2.19l report 5): an "enter" event from a Joined-feed card's Enter names a user-made Verse
// by its id, without `isPredefined`. It used to take the predefined path and answer 400 "Unknown verse"; the Verse's
// own row now decides. The real recordEvent and instance-context rules run; storage and settings are stubbed.
import { beforeEach, expect, test, vi } from 'vitest';

const f = vi.hoisted(() => ({ rows: {}, lookups: [], metadataKeys: [], inserts: [] }));

vi.mock('../shared/logger.js', () => ({ logger: { error() {}, warn() {}, info() {}, debug() {} } }));
vi.mock('../roraArch/models/verseEventModel.js', () => ({
  isValidEventType: type => ['impression', 'click', 'enter', 'join', 'dwell', 'return', 'like', 'unlike', 'dismiss', 'undismiss'].includes(type),
  insertEvent: async (userId, verseKey, eventType, surface, context) => { f.inserts.push({ userId, verseKey, eventType, surface, context }); return { ok: true }; },
  upsertGlobalStatsDaily: async () => ({}),
  upsertUserVerseStats: async () => ({}),
  updateTagWeights: async () => ({}),
}));
vi.mock('../roraArch/models/settingsModel.js', () => ({ getSettingsRow: async () => null }));
vi.mock('../roraArch/contracts/verseMetadataRegistry.js', () => ({
  getVerseMetadata: async key => {
    f.metadataKeys.push(key);
    return key === 'aesthetic' ? { isEnabled: true, tags: ['art'], displayName: 'Aesthetic Verse' } : null;
  },
}));
vi.mock('../roraArch/services/verseActivityService.js', () => ({ recordProfileActivitySafe: async () => {} }));
vi.mock('../roraArch/services/friendActivityService.js', () => ({ emitEnteredVerse: async () => {}, emitJoinedVerse: async () => {} }));
vi.mock('../roraArch/services/recommendationService.js', () => ({ invalidateSnapshotCache() {} }));
vi.mock('../roraArch/services/minorModeRules.js', () => ({ minorModeOrDefault: async () => ({ tasteLearning: true }) }));
vi.mock('../verseArch/verseModel.js', () => ({
  fetchVerseById: async id => { f.lookups.push(['id', id]); return f.rows[id] || null; },
  fetchVerseBySlug: async slug => { f.lookups.push(['slug', slug]); return Object.values(f.rows).find(row => row.slug === slug) || null; },
}));

const { recordEvent } = await import('../roraArch/services/verseEventService.js');

const showcase = { verse_id: 329, slug: 'wonders', template_key: 'showcase_wall', is_predefined: false, status: 'active', visibility: 'public', builder_config: { name: 'Worth the Journey' } };
const aesthetic = { verse_id: 1, slug: 'aesthetic', template_key: 'aesthetic', is_predefined: true, status: 'active', visibility: 'public' };
const feedEnter = (verseKey, context) => ({ verseKey, eventType: 'enter', surface: 'feed', context: { source: 'feed', ui: 'packetCard', ...context } });

beforeEach(() => {
  f.rows = { 329: showcase, 1: aesthetic };
  f.lookups = [];
  f.metadataKeys = [];
  f.inserts = [];
});

test('a feed Enter into a user-made Verse is recorded: its row says it is not predefined', async () => {
  const result = await recordEvent(28, feedEnter('wonders', { verseId: 329, slug: 'wonders', packetId: 'p1' }));
  expect(result.ok).toBe(true);
  expect(f.metadataKeys).toEqual([]); // never the predefined registry
  expect(f.lookups).toEqual([['id', 329]]); // one read, reused by the self-Verse path
  expect(f.inserts).toHaveLength(1);
  expect(f.inserts[0]).toMatchObject({ userId: 28, eventType: 'enter', surface: 'feed' });
});

test('a feed Enter into the Aesthetic Verse (an id, and predefined) keeps the predefined path', async () => {
  const result = await recordEvent(28, feedEnter('aesthetic', { verseId: 1, slug: 'aesthetic' }));
  expect(result.ok).toBe(true);
  expect(f.metadataKeys).toEqual(['aesthetic']);
  expect(f.inserts).toHaveLength(1);
});

test('an explicit isPredefined is trusted as before: no row read to decide', async () => {
  await recordEvent(28, feedEnter('aesthetic', { verseId: 1, isPredefined: true }));
  expect(f.lookups).toEqual([]);
  expect(f.metadataKeys).toEqual(['aesthetic']);
});

test('without a row (unknown id) nothing changes: the predefined gate still refuses an unknown key', async () => {
  await expect(recordEvent(28, feedEnter('nowhere', { verseId: 9999 }))).rejects.toThrow('Unknown verse: nowhere');
  expect(f.lookups).toEqual([['id', 9999]]);
  expect(f.inserts).toHaveLength(0);
});
