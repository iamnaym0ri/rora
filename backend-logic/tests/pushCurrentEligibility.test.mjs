import test from 'node:test';
import assert from 'node:assert/strict';
import { reliableCommentAccess } from '../roraArch/reliability/reliableCommentAccess.js';
import { checkCurrentEvent, strictVersePreference } from '../pushArch/pushEligibility.js';
// Query boundary double: tests exercise the real authority function, including
// the distinction between an empty successful read and a failed read.
function fixture() {
  const now=Date.now(), tables={rora:[1,2,3].map(id=>({id,birth_date:'1995-04-12'})),
    account_deletion_requests:[],moderation_subject_state:[],user_blocks:[],
    rora_main_settings:[],verse_memberships:[],verses:[{verse_id:77,owner_user_id:1,status:'active',visibility:'public'}],
    verse_join_requests:[],verse_ownership_transfer_requests:[],rora_posts:[],friends:[],notifications:[],profile_verse_comments:[],profile_verse_likes:[]};
  let failTable=null;
  const db={from(table){let rows=[...(tables[table]||[])],single=false;const q={
    select(){return q;},eq(k,v){rows=rows.filter(r=>String(r[k])===String(v));return q;},in(k,v){rows=rows.filter(r=>v.map(String).includes(String(r[k])));return q;},
    is(k,v){rows=rows.filter(r=>(r[k] ?? null)===v);return q;},
    order(){return q;},limit(n){rows=rows.slice(0,n);return q;},maybeSingle(){single=true;return q;},or(){return q;},
    then(resolve,reject){return Promise.resolve(table===failTable?{error:{code:'08006'}}:{data:single?rows[0]||null:rows}).then(resolve,reject);}};return q;}};
  const event={id:10,user_id:1,actor_id:2,event_type:'verse_join_requested',created_at:new Date(now).toISOString(),status:'actionable',nav_target:{verseId:77,route:'verse_preview'},action_payload:{requestId:9}};
  const options={db,now,publishedVerse:async()=>({verse_id:77})};
  return {tables,event,options,fail:value=>{failTable=value;}};
}
test('lookup failure throws; absent explicit preference allows, mute denies',async()=>{
  const f=fixture();assert.equal((await strictVersePreference({userId:1,verseId:77,category:'verseMembership'},f.options.db)).allowed,true);
  f.fail('verse_memberships');await assert.rejects(strictVersePreference({userId:1,verseId:77,category:'verseMembership'},f.options.db));
  f.fail(null);f.tables.verse_memberships.push({verse_id:77,user_id:1,subaccount:{acc_settings:{verse_settings:{notifications:{muted:true}}}}});
  assert.equal((await checkCurrentEvent(f.event,f.options)).reason,'verse_muted');
});
test('pending join request targets its current owner without requiring a membership',async()=>{
  const f=fixture();f.tables.verse_join_requests.push({id:9,status:'pending',verse_id:77,requester_user_id:2});
  assert.equal((await checkCurrentEvent(f.event,f.options)).ok,true);
  f.tables.verses[0].owner_user_id=3;assert.equal((await checkCurrentEvent(f.event,f.options)).reason,'request_unavailable');
  f.tables.verses[0].owner_user_id=1;f.tables.verse_join_requests[0].status='declined';assert.equal((await checkCurrentEvent(f.event,f.options)).reason,'request_unavailable');
});
test('blocks, account restrictions, expired/removed targets and failed reads refuse or retry',async()=>{
  const f=fixture(); f.event.event_type='platform_notice';f.event.nav_target={};
  assert.equal((await checkCurrentEvent(f.event,f.options)).ok,true);
  f.tables.user_blocks.push({user_id:1,kind:'block'});assert.equal((await checkCurrentEvent(f.event,f.options)).reason,'blocked');
  f.tables.user_blocks=[];f.tables.rora[0].eligibility_review_required=true;assert.equal((await checkCurrentEvent(f.event,f.options)).reason,'account_restricted');
  f.tables.rora[0].eligibility_review_required=false;f.fail('moderation_subject_state');await assert.rejects(checkCurrentEvent(f.event,f.options));
  f.fail(null); f.event.created_at=new Date(f.options.now-25*3600_000).toISOString();assert.equal((await checkCurrentEvent(f.event,f.options)).reason,'event_expired');
});
test('public profile Verse engagement uses publication access; changed access and deleted comment refuse',async()=>{
  const f=fixture();f.event.event_type='verse_post_commented';f.event.nav_target={route:'profile_verse',verseId:77,commentId:40};
  f.tables.profile_verse_comments.push({id:40,verse_id:77});assert.equal((await checkCurrentEvent(f.event,f.options)).ok,true);
  assert.equal((await checkCurrentEvent(f.event,{...f.options,publishedVerse:async()=>null})).reason,'publication_unavailable');
  f.tables.profile_verse_comments=[];assert.equal((await checkCurrentEvent(f.event,f.options)).reason,'comment_unavailable');
});
test('removed Verse notice remains available; ownership offer requires pending recipient and current owner',async()=>{
  const f=fixture();f.event.event_type='verse_removed';f.tables.verses=[];assert.equal((await checkCurrentEvent(f.event,f.options)).ok,true);
  f.event.event_type='verse_ownership_transfer_requested';f.event.nav_target={};f.event.action_payload={transferRequestId:9};
  f.tables.verse_ownership_transfer_requests.push({id:9,recipient_user_id:1,from_owner_user_id:2,verse_ids:[77],status:'pending'});
  assert.equal((await checkCurrentEvent(f.event,f.options)).reason,'transfer_unavailable');
  f.tables.verses.push({verse_id:77,owner_user_id:2,status:'active'});assert.equal((await checkCurrentEvent(f.event,f.options)).ok,true);
});
test('friend request withdrawal and friendship removal are current target refusals',async()=>{
  const f=fixture();f.event.nav_target={route:'profile',userId:2};f.event.event_type='friend_request_received';
  assert.equal((await checkCurrentEvent(f.event,f.options)).reason,'request_unavailable');
  f.tables.notifications.push({user_id:1,sender_id:2,type:'friend_request',friend_status:null});assert.equal((await checkCurrentEvent(f.event,f.options)).ok,true);
  f.event.event_type='friend_request_accepted';assert.equal((await checkCurrentEvent(f.event,f.options)).reason,'friendship_ended');
});

test('restored Verse comments recheck exact membership and current recipe after access', async () => {
  const f=fixture(), verse=f.tables.verses[0];
  verse.compiled_payload={manifest:{recipe:{key:'future_recipe'}}};
  f.tables.verse_sub_accounts=[{id:8,user_id:1,verse_id:77,acc_settings:{}}];
  const req={installedClient:{declared:true,capabilities:new Set(['reader'])}};
  const post={id:11,verse_id:77,verse_type:'aesthetic',user_id:2,visibility:'public'};
  await assert.rejects(reliableCommentAccess(req,post,1,{db:f.options.db}), error=>error.code==='update_required');
  verse.owner_user_id=3;
  await assert.rejects(reliableCommentAccess(req,post,1,{db:f.options.db}), error=>error.code==='operation_target_unavailable');
  f.tables.verse_memberships=[{id:4,verse_id:77,user_id:1,status:'active'}];
  const allowed=await reliableCommentAccess({},post,1,{db:f.options.db}); assert.equal(allowed.subaccountId,8);
  f.fail('verse_memberships'); await assert.rejects(reliableCommentAccess({},post,1,{db:f.options.db}));
});
