// Synthetic records only. Passing REPRO assertions demonstrate the stated defect.
import { expect, test, vi } from 'vitest';
import fs from 'node:fs';
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { getTakedownRequest, loadRemovalHashes } = await import('../roraArch/services/takedownRequestService.js');
const { findIdenticalCopies, removeTakedownContent } = await import('../moderationArch/privilege/takedownCopyRemoval.js');
const reference = 'TD-ABCDEFGH23';
const notice = { id: 'fixture-notice', reference, status: 'in_review' };
test('REPRO R3 detail: 5000 settled records hide the outstanding manual item and report zero outstanding', async () => {
  const rows = Array.from({ length: 5001 }, (_, i) => ({ request_id: notice.id,
    item_key: `manual:verse_resources:r${String(i).padStart(5, '0')}`, kind: 'manual',
    detail: { sourceTable: 'verse_resources', sourceId: `r${String(i).padStart(5, '0')}` },
    state: i === 5000 ? 'outstanding' : 'attested', first_seen_at: '2026-10-30T00:00:00Z' }));
  const store = createMemoryTables({ takedown_requests: [notice], takedown_removal_runs: [], takedown_removal_work: rows });
  const actual = await getTakedownRequest(reference, { db: store.client });
  expect(store.tables.takedown_removal_work.filter(w => w.state === 'outstanding')).toHaveLength(1);
  expect(actual.removal_work).toEqual({ counts: { total: 5000, outstanding: 0, attested: 5000 }, outstanding: [] });
});
test('REPRO R3 seeds: loadRemovalHashes silently drops stored hashes after 10000; retry completes while a copy of an omitted hash remains live', async () => {
  const hashes = Array.from({ length: 10001 }, (_, i) => (i + 1).toString(16).padStart(64, '0'));
  const objectId = '00000000-0000-4000-8000-000000000001';
  const store = createMemoryTables({ takedown_requests: [notice],
    takedown_removal_hashes: hashes.map(sha256 => ({ request_id: notice.id, sha256 })),
    media_upload_stages: [{ object_id: objectId, bucket: 'rora-media', object_key: 'fixture/last.jpg', sha256: hashes.at(-1) }],
    owned_media_objects: [{ id: objectId, bucket: 'rora-media', object_key: 'fixture/last.jpg', deleted_at: null }],
    media_storage_references: [{ bucket: 'rora-media', object_key: 'fixture/last.jpg', source_table: 'rora_posts', source_id: '20', active: true }],
    moderation_subject_state: [], channel_hub_message_attachments: [] });
  const knownHashes = await loadRemovalHashes(reference, { db: store.client });
  expect(knownHashes).toHaveLength(10000);
  const named = [{ subjectType: 'user_profile', subjectId: '10' }];
  const find = (n, hs) => findIdenticalCopies(n, { db: store.client, objectsOf: async () => ({ items: [] }), knownHashes: hs });
  const removed = [];
  const work = [{ itemKey: 'user_profile:10', kind: 'named', detail: named[0], state: 'removed' }];
  const out = await removeTakedownContent({ reference, named, knownHashes, findCopies: find,
    plan: async ({ items }) => { expect(items).toHaveLength(1); return work; },
    removeSubject: async s => { removed.push(s); return { outcome: 'removed' }; } });
  expect(out.record).toMatchObject({ complete: true, copiesOutstanding: 0, scanLimited: false });
  expect(removed).toEqual([]);
  fs.writeFileSync(new URL('./reviewer-copy-run.json', import.meta.url), JSON.stringify(out.record, null, 2));
  // Control: the complete durable seed set finds the still-live post.
  expect((await find(named, hashes)).copies).toEqual([{ subjectType: 'post', subjectId: '20' }]);
});
