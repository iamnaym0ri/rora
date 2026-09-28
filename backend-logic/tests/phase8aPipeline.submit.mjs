// Real Main handler, model, Supabase transport, gate, trigger, normalizer and queue.
// Upload preparation and unrelated fan-out are deterministic fixture boundaries.
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { createClient } from '@supabase/supabase-js';
if(process.env.PROOF_FIXTURE_MARKER!=='phase8a-disposable' || new URL(process.env.SUPABASE_URL).hostname!=='127.0.0.1')throw Error('disposable harness required');
const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
mock.module('../shared/db.js',{namedExports:{supabase:db,query:()=>{throw Error('unexpected legacy SQL');}}});
mock.module('../shared/mediaUpload.js',{namedExports:{uploadToBucket:async({file})=>({publicUrl:`https://api.fixture.invalid/media/v1/o/fixture-${file.originalname[0]}`,objectKey:file.originalname})}});
mock.module('../mediaArch/mediaRestrictions.js',{namedExports:{recordPostMediaRestriction:async()=>{}}});
mock.module('../mediaArch/mediaInvalidation.js',{namedExports:{dispatchMediaInvalidation:async()=>{}}});
mock.module('../roraArch/services/inboxService.js',{namedExports:Object.fromEntries([
 'emitPostLiked','emitPostUnliked','emitCommentCreated','emitMentionsFromText','emitModerationNotice'].map(name=>[name,async()=>{}]))});
mock.module('../roraArch/services/friendActivityService.js',{namedExports:{emitPostedMainContent:()=>{}}});
const {createContent}=await import('../roraArch/services/mainContentService.js');
let status,body;
const res={status(value){status=value;return this;},json(value){body=value;return this;}};
await createContent({body:{postType:'post',caption:'Harmless fixture caption'},session:{user:{id:42,username:'fixture'}},
 files:[{originalname:'a.jpg',mimetype:'image/jpeg',size:32},{originalname:'b.mp4',mimetype:'video/mp4',size:32}],headers:{}},res);
assert.equal(status,201,JSON.stringify(body));
const {data:posts,error}=await db.from('rora_posts').select('*');assert.ifError(error);assert.equal(posts.length,1);
const post=posts[0];
let jobs=[];
for(let i=0;i<50;i++) { const result=await db.from('moderation_media_jobs').select('*');assert.ifError(result.error);jobs=result.data;if(jobs.length===2)break;await new Promise(r=>setTimeout(r,20)); }
assert.deepEqual(jobs.map(j=>j.media_type).sort(),['image','video']);
const {data:state}=await db.from('moderation_subject_state').select('*').eq('subject_id',String(post.id)).single();
assert.equal(state.visibility_state,'soft_hidden');assert.equal(state.decision_state,'pending_review');
assert.match(state.metadata.publicationGate.checks.sourceRevision,/^[0-9a-f]{64}$/);
// Actual ordinary PostgREST identity has no table access.
assert.equal((await fetch(`${process.env.SUPABASE_URL}/rest/v1/rora_posts`)).status,401);
const {gateBlockFor,screenForPublication}=await import('../moderationArch/moderation/publicationGate.js');
// A Verse-shaped row uses the same genuine gate + DB trigger, rather than Main's wrapper.
const media=[{url:'https://api.fixture.invalid/media/v1/o/fixture-verse',kind:'image'}];
const gate=await screenForPublication({text:'Verse fixture',mediaUrls:media});
const verse=await db.from('rora_posts').insert({user_id:42,verse_type:'aesthetics',text_content:'Verse fixture',media,
 metadata:{moderationGate:gateBlockFor(gate)}}).select().single();assert.ifError(verse.error);
const {normalizeVersePost}=await import('../moderationArch/moderation/subjectNormalizer.js');
const {queueForMediaReview}=await import('../moderationArch/moderation/asyncMediaReview.js');
await queueForMediaReview(normalizeVersePost(verse.data));
process.stdout.write('PASS real Main handler → PostgreSQL insert trigger → preserved hold → PostgREST enqueue (image/video); Verse gate/normalizer enqueue; anonymous denial\n');
