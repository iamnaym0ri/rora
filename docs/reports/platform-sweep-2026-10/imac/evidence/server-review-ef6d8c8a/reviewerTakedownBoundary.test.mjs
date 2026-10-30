/**
 * PS-SAFE-API-012 copy removal: the REAL copy finder, owner resolver and
 * removal orchestration against memory tables. Fixture rows only (generated
 * keys and fake hashes); nothing is removed anywhere.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/takedownCopyRemoval.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({ store: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const copies = await import("../moderationArch/privilege/takedownCopyRemoval.js");
const { decideTakedownRequest } = await import("../roraArch/services/takedownRequestService.js");

const H = "a".repeat(64), OTHER = "b".repeat(64);
const B = "rora-media";
// The image of named post 101 (object o1) is also uploaded as o2 and o3 (same hash):
// o2 shows in post 102, a Verse profile 501 and a Verse resource r9; o3 is deleted.
// o4 has another hash; o5 is historical (no admission hash). A Channel Hub
// attachment carries the same hash on message 77.
function seed() {
  h.store = createMemoryTables({
    media_upload_stages: [
      { id: "s1", object_id: "o1", bucket: B, object_key: "u/1.jpg", sha256: H },
      { id: "s2", object_id: "o2", bucket: B, object_key: "u/2.jpg", sha256: H },
      { id: "s3", object_id: "o3", bucket: B, object_key: "u/3.jpg", sha256: H },
      { id: "s4", object_id: "o4", bucket: B, object_key: "u/4.jpg", sha256: OTHER },
      { id: "s6", object_id: null, bucket: B, object_key: "u/6.jpg", sha256: H },
    ],
    owned_media_objects: [
      { id: "o1", bucket: B, object_key: "u/1.jpg", deleted_at: null },
      { id: "o2", bucket: B, object_key: "u/2.jpg", deleted_at: null },
      { id: "o3", bucket: B, object_key: "u/3.jpg", deleted_at: "2026-10-01T00:00:00Z" },
      { id: "o4", bucket: B, object_key: "u/4.jpg", deleted_at: null },
      { id: "o5", bucket: B, object_key: "h/5.jpg", deleted_at: null },
    ],
    media_storage_references: [
      { bucket: B, object_key: "u/1.jpg", source_table: "rora_posts", source_id: "101", active: true },
      { bucket: B, object_key: "u/2.jpg", source_table: "rora_posts", source_id: "102", active: true },
      { bucket: B, object_key: "u/2.jpg", source_table: "verse_sub_accounts", source_id: "501", active: true },
      { bucket: B, object_key: "u/2.jpg", source_table: "verse_resources", source_id: "r9", active: true },
      { bucket: B, object_key: "u/2.jpg", source_table: "rora_posts", source_id: "103", active: false },
      { bucket: B, object_key: "u/3.jpg", source_table: "rora_posts", source_id: "104", active: true },
      { bucket: B, object_key: "u/4.jpg", source_table: "rora_posts", source_id: "105", active: true },
    ],
    channel_hub_message_attachments: [{ id: "c1", message_id: 77, sha256: H }, { id: "c2", message_id: 78, sha256: OTHER }],
    main_messages: [{ id: 900, sender_id: 30 }],
    dm_messages: [{ id: "11111111-1111-4111-8111-111111111111", sender_subaccount_id: 501 }],
    verse_sub_accounts: [{ id: 501, user_id: 28 }],
    user_profiles: [{ user_id: 30 }],
    takedown_requests: [],
  });
}
beforeEach(seed);

// The named subject's live objects, as subjectReviewObjects returns them.
const objectsOf = (map) => async (type, id) => ({ items: (map[`${type}:${id}`] || []).map((objectKey, index) => ({ index, bucket: B, objectKey })) });


describe('Reviewer R3 completion boundary (REPRO means defect present)',()=>{
  const named=[{subjectType:'post',subjectId:'101'}],reference='TD-ABCDEFGH23',actor={id:'44444444-4444-4444-8444-444444444444'};
  test('failed and manual copies close permanently with outstanding work',async()=>{
    const out=await copies.removeTakedownContent({reference,named,
      findCopies:n=>copies.findIdenticalCopies(n,{objectsOf:objectsOf({'post:101':['u/1.jpg']})}),
      removeSubject:async s=>s.subjectId==='101'?{outcome:'removed'}:{outcome:'failed',code:'fixture_outage'}});
    expect(out.complete).toBe(true);
    expect(out.record.copiesOutstanding).toBe(4);
    h.store.tables.takedown_requests.push({reference,status:'received'});
    expect(await decideTakedownRequest({reference,decision:'removed',note:'[sweep-test] fixture',actor,removalRecord:out.record})).toMatchObject({status:'removed'});
    await expect(decideTakedownRequest({reference,decision:'removed',note:'[sweep-test] retry remaining copies',actor,removalRecord:out.record})).rejects.toMatchObject({status:409,code:'takedown_request_closed'});
  });
  test('201 matching copies: 200 removed, truncated true, outstanding 0; next decision refused',async()=>{
    h.store.tables.media_storage_references=Array.from({length:201},(_,i)=>({bucket:B,object_key:'u/2.jpg',source_table:'rora_posts',source_id:String(1000+i),active:true}));
    h.store.tables.channel_hub_message_attachments=[];
    const out=await copies.removeTakedownContent({reference,named,
      findCopies:n=>copies.findIdenticalCopies(n,{objectsOf:objectsOf({'post:101':['u/1.jpg']})}),removeSubject:async()=>({outcome:'removed'})});
    expect(out).toMatchObject({complete:true,record:{copiesTruncated:true,copiesRemoved:200,copiesOutstanding:0}});
    h.store.tables.takedown_requests.push({reference,status:'received'});
    await decideTakedownRequest({reference,decision:'removed',note:'[sweep-test] batch',actor,removalRecord:out.record});
    await expect(decideTakedownRequest({reference,decision:'removed',note:'[sweep-test] next batch',actor,removalRecord:out.record})).rejects.toMatchObject({status:409,code:'takedown_request_closed'});
  });
});
