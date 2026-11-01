// Synthetic tables only. Passing REPRO assertions demonstrate an omitted live copy.
import { expect, test, vi } from 'vitest';
import fs from 'node:fs';
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { findIdenticalCopies, removeTakedownContent } = await import('../moderationArch/privilege/takedownCopyRemoval.js');
const H = 'a'.repeat(64), B = 'rora-media';
const named = [{ subjectType: 'user_profile', subjectId: '10' }];
for (const count of [2, 501]) test(`REPRO R3: ${count} references, first-page row leaves before empty next page; omitted copy is reported complete`, async () => {
  const cap = count === 2 ? 1 : undefined;
  const store = createMemoryTables({
    media_upload_stages: [{ id: 's1', object_id: 'o1', bucket: B, object_key: 'fixture.jpg', sha256: H }],
    owned_media_objects: [{ id: 'o1', bucket: B, object_key: 'fixture.jpg', deleted_at: null }],
    media_storage_references: Array.from({length: count}, (_,i) => ({bucket:B, object_key:'fixture.jpg', source_table:'rora_posts', source_id:String(1000+i), active:true})),
    channel_hub_message_attachments: [], moderation_subject_state: []
  }, { maxRows: cap });
  let reads = 0;
  const db = { from(t) {
    if (t === 'media_storage_references' && ++reads === 2) store.tables.media_storage_references.splice(0,1);
    return store.client.from(t);
  }};
  const found = await findIdenticalCopies(named, {db, objectsOf:async()=>({items:[]}), knownHashes:[H]});
  expect(found.scanLimited).toBe(false);
  const missing = String(1000+count-1);
  expect(found.copies.map(x=>x.subjectId)).not.toContain(missing);
  expect(store.tables.media_storage_references.map(x=>x.source_id)).toContain(missing);
  expect(reads).toBe(2); // one nonempty page followed by empty; stable() skips its verification pass
  // The tiny case proves closure. In the 501 case the existing copy-removal batch bound remains active.
  if (count === 2) {
    const out = await removeTakedownContent({ reference:'TD-ABCDEFGH23', named, knownHashes:[H], findCopies:async()=>found,
      plan:async({items})=>items.map(w=>({...w,state:w.kind==='named'?'removed':'outstanding'})),
      removeSubject:async()=>({outcome:'not_found'}) });
    expect(out.record).toMatchObject({complete:true, scanLimited:false, imageHashes:1, copiesOutstanding:0});
    fs.writeFileSync(new URL('./reviewer-reference-run.json',import.meta.url),JSON.stringify(out.record,null,2));
  }
  const control = await findIdenticalCopies(named,{db:store.client,objectsOf:async()=>({items:[]}),knownHashes:[H]});
  expect(control.copies.map(x=>x.subjectId)).toContain(missing);
});
