// MAIN-B5 round 2 (C5-2.11.3; iMac review #428 R6): the shared-post packet and
// the Showcase cover need an OPEN seat on every request, the same seat rule as
// D9 (`media_post_shared_with_v1`: closed_at IS NULL). Adopted from the iMac's
// independent probe (docs/reports/main-batch5/ios/review-server-00f5ff39/
// shared-cover-seat.test.mjs at b55aeafd), unchanged in its fixtures: the REAL
// messaging lookup, moderation and contact filters, post policy and the Verse
// resource resolver over isolated in-memory rows. Only the byte transport is
// recorded; the lifecycle RPC returns no erasure and the contact RPC mirrors
// scripts/riskBlockSql.mjs. Nothing real is read, written or sent.
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, held: new Set(), contained: new Set(), guard: null, messages: new Map(), dmHidden: new Set(), streamed: null, resolved: null }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({ containedVerseIds: async () => new Set(h.contained),
  containmentFor: async (verseId) => ({ contained: h.contained.has(Number(verseId)) }) }));
vi.mock('../roraArch/contracts/verseMetadataRegistry.js', () => ({
  getVerseMetadataBatch: async (keys) => keys.filter((key) => key === 'aesthetics').map(() => ({ verseKey: 'aesthetics', displayName: 'Aesthetic', fontClass: 'font-aesthetic' })),
}));
// The real guard factory with fixture inputs (R4): inert by default, or
// excluding fixture coordinates, or failing over to the operator fallback.
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({ outreachDraftGuard: {
  exclusion: (...a) => h.guard.exclusion(...a), filterRows: (...a) => h.guard.filterRows(...a), hidesVerse: (...a) => h.guard.hidesVerse(...a),
} }));
vi.mock('../roraArch/services/savedContentService.js', () => ({ checkSavedBatch: async () => new Set() }));
// C5-2.11.3 Showcase cover: the Verse's resolver and the byte streamer are injected and recorded.
vi.mock('../mediaArch/storageObjectStream.js', async (importOriginal) => ({ ...(await importOriginal()),
  streamStorageObject: async ({ res, bucket, objectKey }) => { h.streamed = `${bucket}/${objectKey}`; res.status(200).type('image/jpeg').send(Buffer.from('jpeg')); } }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { makeOutreachDraftGuard } = await import('../verseArch/outreach/outreachDraftGuard.js');
const quietLogger = { error() {}, warn() {}, info() {} };
const inertGuard = () => makeOutreachDraftGuard({ loadCoordinates: async () => [], findDraft: async () => null, enabled: () => false, operatorIds: () => new Set(), logger: quietLogger });
const { getSharedMessagePostPacket, getSharedMessagePostCover } = await import('../roraArch/services/contentDeliveryService.js');
const { findMessageForParticipant } = await import('../roraArch/models/messagingModel.js');

const OWNER = 28, MEMBER = 30, STRANGER = 41;
const reader = (recipeKey) => ({ name: recipeKey === 'reader' ? 'My Library' : 'Hidden Circle',
  manifest: { recipe: { key: recipeKey }, runtime: { defaultSurface: 'shelf' }, builderSurface: { showcase: { heroImageUrl: '/media/hero-303.jpg' } }, configAuthority: 'canonical' } });
function seed() {
  h.held = new Set(); h.contained = new Set(); h.guard = inertGuard();
  h.store = createMemoryTables({
    friends: [{ user_id: MEMBER, friend_id: STRANGER }, { user_id: STRANGER, friend_id: MEMBER }],
    rora: [{ id: OWNER, username: 'fixture_owner' }, { id: MEMBER, username: 'fixture_member' }, { id: STRANGER, username: 'fixture_stranger' }],
    user_profiles: [],
    rora_post_likes: [],
    verses: [
      { verse_id: 303, owner_user_id: OWNER, slug: 'my-liblary', template_key: 'aesthetic_club', visibility: 'public', status: 'active', is_predefined: false, compiled_payload: reader('reader'), builder_config: {} },
      { verse_id: 140, owner_user_id: OWNER, slug: 'hidden-circle', template_key: 'aesthetic_club', visibility: 'invite_only', status: 'active', is_predefined: false, compiled_payload: reader('channel_hub'), builder_config: {} },
      { verse_id: 160, owner_user_id: OWNER, slug: 'the-wall', template_key: 'aesthetic_club', visibility: 'invite_only', status: 'active', is_predefined: false,
        compiled_payload: { name: 'The Wall', manifest: { recipe: { key: 'showcase_wall' }, runtime: { defaultSurface: 'wall' } } }, builder_config: {} },
    ],
    verse_sub_accounts: [
      { id: 90, user_id: OWNER, verse_id: 303, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {} },
      { id: 91, user_id: MEMBER, verse_id: 303, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {} },
      { id: 92, user_id: OWNER, verse_id: 140, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {} },
      { id: 93, user_id: MEMBER, verse_id: 140, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {} },
      { id: 94, user_id: OWNER, verse_id: 160, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {} },
    ],
    verse_memberships: [
      { verse_id: 303, user_id: OWNER, subaccount_id: 90, role: 'owner', status: 'active' },
      { verse_id: 303, user_id: MEMBER, subaccount_id: 91, role: 'member', status: 'active' },
      { verse_id: 140, user_id: OWNER, subaccount_id: 92, role: 'owner', status: 'active' },
      { verse_id: 140, user_id: MEMBER, subaccount_id: 93, role: 'member', status: 'active' },
      { verse_id: 160, user_id: OWNER, subaccount_id: 94, role: 'owner', status: 'active' },
    ],
    verse_user_settings: [],
    moderation_subject_state: [],
    media_legacy_context_aliases: [],
    rora_posts: [
      { id: 3452, user_id: OWNER, verse_id: '303', verse_type: 'self_verse', verse_subaccount_id: 90, visibility: 'followers', post_type: 'post',
        text_content: 'MEMBERS ONLY WORK', metadata: { reader: { kind: 'work', title: 'MEMBERS ONLY TITLE' } }, media: [], created_at: '2026-10-10T00:00:00Z', like_count: 2, comment_count: 1 },
      { id: 3460, user_id: OWNER, verse_id: '303', verse_type: 'self_verse', verse_subaccount_id: 90, visibility: 'public', post_type: 'post',
        text_content: 'PUBLIC WORK', metadata: { reader: { kind: 'work', title: 'Public title' } }, media: [], created_at: '2026-10-11T00:00:00Z' },
      { id: 1600, user_id: OWNER, verse_id: '160', verse_type: 'self_verse', verse_subaccount_id: 94, visibility: 'followers', post_type: 'post',
        text_content: null, metadata: { showcase: { kind: 'work', title: 'Wall work', coverResourceId: 'aaaaaaaa-0000-4000-8000-000000000160' } }, media: [], created_at: '2026-10-13T00:00:00Z' },
      { id: 1400, user_id: OWNER, verse_id: '140', verse_type: 'self_verse', verse_subaccount_id: 92, visibility: 'public', post_type: 'post',
        text_content: 'INVITE ONLY BODY', metadata: {}, media: [{ url: '/media/INVITE_ONLY.jpg', type: 'image' }], created_at: '2026-10-12T00:00:00Z' },
    ],
  }, { rpc: { account_content_hidden_v1: async () => false, account_is_hidden: async () => false,
    lifecycle_hidden_subjects: async () => [],
    allowed_contact_content_v1: async ({p_viewer, p_kind, p_ids}, tables) => p_ids.filter(id => {
      // Mirrors scripts/riskBlockSql.mjs: contact checks sender/author blocks, not seats.
      const row=(tables[p_kind==='main_dm_message'?'main_messages':'rora_posts']||[]).find(r=>String(r.id)===id);
      const actor=row?.sender_id??row?.user_id;
      return actor!=null && !(tables.user_blocks||[]).some(b=>b.kind==='block' &&
        ((b.user_id===p_viewer && b.blocked_user_id===actor)||(b.user_id===actor && b.blocked_user_id===p_viewer)));
    }) } });
}
beforeEach(seed);

const shared = (contentId) => ({ id: 700 + Number(contentId) % 100, body: 'Shared a post with you.', attachments: [],
  meta: { type: 'shared_content', sharedContent: { contentId: String(contentId), contentType: 'verse_post', source: 'verse', verseSlug: 'STORED SNAPSHOT' } } });


const resourceId='aaaaaaaa-0000-4000-8000-000000000160';
const route='/messages/threads/77/messages/806/shared-post/cover';
const app=express(); app.use((req,_res,next)=>{req.session={user:{id:STRANGER}};next();});
app.get('/messages/threads/:threadId/messages/:messageId/shared-post/cover',getSharedMessagePostCover);
app.get('/messages/threads/:threadId/messages/:messageId/shared-post',getSharedMessagePostPacket);
beforeEach(()=>{
 h.streamed=null;
 h.store.tables.main_message_threads=[{id:77}];
 h.store.tables.main_message_participants=[{thread_id:77,user_id:MEMBER,closed_at:null},{thread_id:77,user_id:STRANGER,closed_at:null}];
 h.store.tables.main_messages=[{...shared(1600),id:806,thread_id:77,sender_id:MEMBER,created_at:'2026-10-19T00:00:00Z',visible_at:'2026-10-19T00:00:00Z'}];
 h.store.tables.verse_resources=[{id:resourceId,verse_id:160,resource_type:'image',status:'active',moderation_status:'clean',
   metadata:{authority:'gallery_showcase.work'},storage_bucket:'verse-resources',storage_object_key:'cover.jpg',mime_type:'image/jpeg'}];
});
test('control: an open participant can receive the cover',async()=>{
 const response=await request(app).get(route); expect(response.status).toBe(200); expect(h.streamed).toBe('verse-resources/cover.jpg');
});
test('a closed seat no longer authorizes the shared cover',async()=>{
 h.store.tables.main_message_participants[1].closed_at='2026-10-19T01:00:00Z';
 const response=await request(app).get(route);
 process.stdout.write(JSON.stringify({case:'closed-seat',status:response.status,streamed:h.streamed})+'\n');
 expect(response.status).toBe(404); expect(h.streamed).toBeNull();
});
test.each(['no-seat','sender-blocked','message-held','message-pending','resource-moderated','resource-other-verse','resource-removed'])(
 'deny %s before streaming',async(kind)=>{
 if(kind==='no-seat')h.store.tables.main_message_participants.pop();
 if(kind==='sender-blocked')h.store.tables.user_blocks=[{user_id:STRANGER,blocked_user_id:MEMBER,kind:'block'}];
 if(kind==='message-held'){h.store.tables.main_messages[0].visible_at=null;h.store.tables.main_messages[0].meta.mediaAdmission={admissionId:'fixture'};}
 if(kind==='message-pending')h.store.tables.moderation_subject_state=[{subject_type:'main_dm_message',subject_id:'806',owner_user_id:MEMBER,visibility_state:'visible',decision_state:'pending_review'}];
 if(kind==='resource-moderated')h.store.tables.verse_resources[0].moderation_status='quarantined';
 if(kind==='resource-other-verse')h.store.tables.verse_resources[0].verse_id=999;
 if(kind==='resource-removed')h.store.tables.verse_resources[0].status='removed';
 const response=await request(app).get(route);expect(response.status).toBe(404);expect(h.streamed).toBeNull();
});

test('#428 R6: a successful read, then the reader closes the conversation: packet and cover refuse; reopening restores them', async () => {
  expect((await request(app).get('/messages/threads/77/messages/806/shared-post')).status).toBe(200);
  expect((await request(app).get(route)).status).toBe(200);
  h.store.tables.main_message_participants[1].closed_at = '2026-10-19T01:00:00Z';
  h.streamed = null;
  const packet = await request(app).get('/messages/threads/77/messages/806/shared-post');
  expect(packet.status).toBe(404);
  expect(JSON.stringify(packet.body)).not.toMatch(/Wall work|coverResourceId/);
  expect((await request(app).head(route)).status).toBe(404);
  expect((await request(app).get(route)).status).toBe(404);
  expect(h.streamed).toBeNull();
  // A new message reopens the seat (reopenAllSeats): the share reads again.
  h.store.tables.main_message_participants[1].closed_at = null;
  expect((await request(app).get(route)).status).toBe(200);
});

test('the existing participant lookup keeps its contract for its other callers (forward, reply): a closed seat still finds the message', async () => {
  h.store.tables.main_message_participants[1].closed_at = '2026-10-19T01:00:00Z';
  expect(await findMessageForParticipant({ userId: STRANGER, threadId: 77, messageId: 806 })).toMatchObject({ id: 806 });
});
