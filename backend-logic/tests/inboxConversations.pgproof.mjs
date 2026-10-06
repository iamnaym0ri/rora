/** Isolated current-schema clone, real PostgREST + Main routes + identity/media
 * authority. Only requireAuth is doubled; synthetic cookie sessions identify
 * fixture accounts. No production mutation, provider send or shared UI edit.
 * RORA_PROOF_STATE=/private/state.json node --experimental-test-module-mocks
 *   --test tests/inboxConversations.pgproof.mjs
 */
import { test, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';
import { writeFileSync } from 'node:fs';
import { startMessagesProofStack, sqlText } from './helpers/messagesProofStack.mjs';
import { proofEnvironment, proofPeople, mockRequireAuth, startMessagesApp, proofProvenance } from './helpers/messagesProofApp.mjs';
let stack, app, people, producer, inbox, messaging;
const migration='TRACK_B_2026-10-05_inbox_conversations';
const evidence={...proofProvenance(),cases:[]};
const record=(name,detail={})=>evidence.cases.push({name,...detail});
before(async()=>{
  stack=await startMessagesProofStack({state:process.env.RORA_PROOF_STATE,database:'msg_inbox_acceptance',productionState:false});
  // A newer recovery point already contains these additive functions. Start
  // this disposable clone at the migration's pre-state before rollback proof.
  evidence.recoveryFunctionBaseline=await catalog();
  await q(sqlText(`${migration}.rollback.sql`));
  evidence.functionBaseline=await catalog();
  evidence.migrationSha256=createHash("sha256").update(sqlText(`${migration}.sql`)).digest("hex");
  evidence.rollbackSha256=createHash("sha256").update(sqlText(`${migration}.rollback.sql`)).digest("hex");
  await q(sqlText(`${migration}.sql`));
  await proofEnvironment(stack);mockRequireAuth(mock);
  app=await startMessagesApp();people=proofPeople(stack,{firstPerson:9490001,firstThread:9490001});
  producer=await import('../pushArch/dmNotificationProducer.js');inbox=await import('../roraArch/models/inboxModel.js');
  messaging=await import('../roraArch/models/messagingModel.js');
});
after(async()=>{app?.close();await stack?.stop();if(process.env.RORA_PROOF_EVIDENCE)writeFileSync(process.env.RORA_PROOF_EVIDENCE,JSON.stringify(evidence,null,2)+'\n');});
const q=(text,params=[])=>stack.query(text,params);
const catalog=()=>q(`SELECT p.oid::regprocedure::text signature,md5(pg_get_functiondef(p.oid)) definition_md5,
  p.prosecdef,p.proconfig,p.proacl,pg_get_userbyid(p.proowner) owner
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'
    AND p.proname IN ('main_thread_unread_counts_v1','main_unread_message_count_v1','inbox_conversation_snapshot_v2','mutate_inbox_presentation_v2')
  ORDER BY p.proname`);
async function client(userId){
  const r=await fetch(`${app.base}/test/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({userId})});
  const cookie=r.headers.get('set-cookie').split(';')[0];
  return async(method,path,body)=>{const r=await fetch(`${app.base}/rora/main${path}`,{method,headers:{cookie,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
    return {status:r.status,body:await r.json(),cache:r.headers.get('cache-control')};};
}
async function fixture(kind='dm'){
  const owner=await people.person('inbox-owner'),peer=await people.person('inbox-peer');
  const users=kind==='group'?[owner,peer,await people.person('inbox-third')]:[owner,peer];
  const thread=await people.thread(kind,users);return{owner,peer,users,thread,request:await client(owner)};
}
async function messages(f,n=1,{sender=f.peer,produce=false}={}){
  const rows=await q(`INSERT INTO main_messages(thread_id,sender_id,body,created_at)
    SELECT $1,$2,'private proof body',clock_timestamp()+i*interval '1 microsecond' FROM generate_series(1,$3::int)i RETURNING id::text,created_at::text`,[f.thread,sender,n]);
  if(produce){for(const m of rows)await producer.recoverDmNotifications({messageId:m.id});}
  else await q(`INSERT INTO inbox_events(user_id,actor_id,event_type,status,message,target_type,target_id,nav_target,idempotency_key,created_at,bucket,source_domain)
    SELECT $1::int,m.sender_id,'direct_message_received','read','You have a new message.','main_message',m.id::text,
      jsonb_build_object('route','messages','threadId',m.thread_id::text),'dm:'||m.id||':'||$1::int,m.created_at,'social','main'
    FROM main_messages m WHERE m.id=ANY($2::bigint[])`,[f.owner,rows.map(m=>m.id)]);
  return rows;
}
async function list(f,query=''){const r=await f.request('GET',`/inbox/v2${query}`);assert.equal(r.status,200,JSON.stringify(r.body));assert.match(r.cache,/no-store/);return r.body;}
async function pendingFriendRequest(f){
  await q("INSERT INTO notifications(user_id,sender_id,type,friend_status) VALUES($1,$2,'friend_request',NULL)",[f.owner,f.peer]);
  return inbox.createInboxEvent({userId:f.owner,actorId:f.peer,eventType:'friend_request_received',status:'actionable',message:'A request'});
}
async function action(f,verb,snapshot,itemIds){const r=await f.request('POST',`/inbox/v2/${verb}`,{snapshotToken:snapshot.snapshotToken,...(itemIds?{itemIds}:{})});assert.equal(r.status,200,JSON.stringify(r.body));return r.body;}
const threadCount=async f=>Number((await q('SELECT main_unread_message_count_v1($1) count',[f.owner]))[0].count);

test('forward twice, rollback additive functions, reapply; runtime roles denied',async()=>{
  const before=(await q("SELECT md5(pg_get_functiondef('mark_main_thread_read(bigint,bigint)'::regprocedure)) hash"))[0].hash;
  await q(sqlText(`${migration}.sql`));evidence.functionForward=await catalog();await q(sqlText(`${migration}.rollback.sql`));
  evidence.functionRollback=await catalog();assert.deepEqual(evidence.functionRollback,evidence.functionBaseline);
  assert.equal((await q("SELECT to_regprocedure('inbox_conversation_snapshot_v2(bigint,bigint,bigint[])') value"))[0].value,null);
  assert.equal((await q("SELECT md5(pg_get_functiondef('mark_main_thread_read(bigint,bigint)'::regprocedure)) hash"))[0].hash,before);
  await q(sqlText(`${migration}.sql`));
  assert.deepEqual(await catalog(),evidence.functionForward);
  for(const role of ['anon','authenticated']){await q(`SET ROLE ${role}`);try{
    await assert.rejects(q('SELECT inbox_conversation_snapshot_v2(1)'),/permission denied/);
    await assert.rejects(q("SELECT mutate_inbox_presentation_v2(1,'read',0,'{}','{}','{}')"),/permission denied/);
    await assert.rejects(q('SELECT main_unread_message_count_v1(1)'),/permission denied/);
  }finally{await q('RESET ROLE');}}
  assert.equal((await fetch(`${app.base}/rora/main/inbox/v2`)).status,401);
  record('migration-repeat-rollback-reapply-ACL',{legacyWriterUnchanged:true,unauthenticated:401});
});
test('real producer retry: resolved peer identity, one row, canonical unread',async()=>{
  const f=await fixture();const rows=await messages(f,3,{produce:true});for(const m of rows)await producer.recoverDmNotifications({messageId:m.id});
  assert.equal(Number((await q('SELECT count(*) count FROM inbox_events WHERE user_id=$1',[f.owner]))[0].count),3);
  const page=await list(f);assert.equal(page.events.length,1);const row=page.events[0];
  assert.equal(row.id,`dm:${f.thread}`);assert.equal(row.unreadCount,3);assert.equal(row.actor_id,f.peer);assert.match(row.actor_username,/inbox-peer/);
  assert.equal(row.actor_pfp,null);assert.equal(row.body_preview,null);assert.equal(row.senderSummary.senderCount,1);assert.equal(row.senderSummary.senders[0].id,f.peer);
  assert.doesNotMatch(JSON.stringify(page),/private proof body|last_read_at|lastReadAt|body_enc/);
  assert.deepEqual(page.counts,{activity:0,messages:3,count:3});assert.equal(await messaging.countUnreadThreads(f.owner),3);
  assert.equal(await inbox.getUnreadCount(f.owner),0,'carrier never double counted');
  assert.equal((await list({request:await client(f.peer)})).events.length,0);
  record('producer-retry-current-identity',{messages:3,deliveryEvents:3,rows:1,unread:3});
});
test('full grouping of 3108 events before pagination, exact count past old 500 cap',async()=>{
  const f=await fixture();await messages(f,3105);const peer=await people.person('second-peer');
  const second={...f,peer,thread:await people.thread('dm',[f.owner,peer])};await messages(second,2);
  const first=await list(f,'?limit=1');assert.equal(first.events.length,1);assert.equal(first.events[0].id,`dm:${second.thread}`);
  assert.equal(first.hasMore,true);assert.ok(first.nextCursor.length<2000,'practical cursor URL size');assert.ok(first.snapshotToken.length<2000,'delta-compressed full action snapshot');evidence.largeSnapshot={cursorBytes:first.nextCursor.length,actionBytes:first.snapshotToken.length,observed:3107};assert.equal(first.counts.messages,3107);assert.equal(await messaging.countUnreadThreads(f.owner),3107);
  const rail=await f.request('GET','/messages/threads');assert.equal(rail.status,200);
  assert.equal(rail.body.threads.find(t=>Number(t.id)===f.thread).unreadCount,3105);
  assert.equal(rail.body.threads.find(t=>Number(t.id)===second.thread).unreadCount,2);
  await messages(second,1);
  const next=await list(f,`?limit=1&cursor=${encodeURIComponent(first.nextCursor)}`);
  assert.deepEqual(next.events.map(x=>x.id),[`dm:${f.thread}`]);assert.equal(next.events[0].unreadCount,3105);assert.equal(next.events[0].countLabel,'9+');
  assert.equal(next.hasMore,false);assert.equal(next.counts.messages,3108);assert.equal((await list(f)).events[0].unreadCount,3);
  assert.equal((await f.request('GET',`/inbox/v2?filter=unread&cursor=${encodeURIComponent(first.nextCursor)}`)).body.code,'inbox_cursor_filter_changed');
  const stranger=await client(await people.person('outsider'));
  assert.equal((await stranger('GET',`/inbox/v2?cursor=${encodeURIComponent(first.nextCursor)}`)).status,400);
  assert.equal((await stranger('POST','/inbox/v2/read-all',{snapshotToken:first.snapshotToken})).status,400);
  record('full-grouping-stable-pagination',{deliveryEvents:3108,conversations:2,exactMessages:3108,display:'9+',foreignTokenStatus:400});
});
test('group two senders: honest conversation row, unavailable/blocked identity privacy',async()=>{
  const f=await fixture('group');await messages(f,2);await messages(f,1,{sender:f.users[2]});
  await q("INSERT INTO user_profiles(user_id,profile_picture) VALUES($1,'https://untrusted.invalid/profile-secret.png') ON CONFLICT(user_id) DO UPDATE SET profile_picture=excluded.profile_picture",[f.peer]);
  let page=await list(f);const row=page.events[0];assert.equal(row.conversation.kind,'group');assert.equal(row.conversation.title,'Proof group');
  assert.equal(row.actor_id,null);assert.equal(row.unreadCount,3);assert.equal(row.senderSummary.senderCount,2);
  assert.deepEqual(row.senderSummary.senders.map(s=>s.id).sort(),[f.peer,f.users[2]].sort());assert.equal(row.senderSummary.senders[0].avatar,null);
  await q('UPDATE rora SET eligibility_review_required=true WHERE id=$1',[f.peer]);page=await list(f);
  assert.ok(!page.events[0].senderSummary.senders.some(s=>s.id===f.peer));assert.doesNotMatch(JSON.stringify(page),/untrusted\.invalid|profile-secret/);
  await q("INSERT INTO user_blocks(user_id,blocked_user_id,kind) VALUES($1,$2,'block')",[f.owner,f.users[2]]);
  page=await list(f);assert.equal(page.events[0].senderSummary.senders.length,0);
  await q('UPDATE main_message_participants SET closed_at=now() WHERE thread_id=$1 AND user_id=$2',[f.thread,f.owner]);assert.equal((await list(f)).events.length,0);
  record('group-authorized-sender-summary',{senders:2,rows:1,unavailableIdentitySuppressed:true,closedSeatSuppressed:true});
});
test('ack/old mark-all preserve DM unread; explicit read-all covers unloaded rows, later messages stay unread',async()=>{
  const f=await fixture();await messages(f,3);const peer=await people.person('read-second');
  const other={...f,peer,thread:await people.thread('dm',[f.owner,peer])};await messages(other,2);
  assert.equal((await f.request('POST','/inbox/read-all',{})).status,200);
  assert.equal(await threadCount(f),5);assert.equal(await inbox.getUnreadCount(f.owner),0);
  const activity=await inbox.createInboxEvent({userId:f.owner,actorId:f.peer,eventType:'post_liked',status:'unread',message:'A like'});
  const request=await pendingFriendRequest(f);
  const page=await list(f,'?filter=social&limit=1');assert.equal(page.hasMore,true);assert.deepEqual(page.counts,{activity:2,messages:5,count:7});
  const count=await f.request('GET','/inbox/v2/unread-count');
  assert.equal(count.status,200);assert.match(count.cache,/no-store/);
  assert.deepEqual(count.body,{version:2,account:f.owner,activity:2,messages:5,count:7});
  assert.equal((await fetch(`${app.base}/rora/main/inbox/v2/unread-count`)).status,401);
  await action(f,'ack',page,[`dm:${f.thread}`]);assert.equal(await threadCount(f),5);
  assert.equal((await list(f)).events.find(r=>r.id===`dm:${f.thread}`).acknowledged,true);
  await messages(f,1);await action(f,'read-all',page);assert.equal(await threadCount(f),1);
  assert.equal((await q('SELECT status FROM inbox_events WHERE id=$1',[activity.id]))[0].status,'read','global read-all covers non-DM content outside the social filter');
  await action(f,'read-all',page);assert.equal(await threadCount(f),1,'retry cannot absorb successor');
  assert.equal((await q('SELECT status FROM inbox_events WHERE id=$1',[request.id]))[0].status,'actionable');
  await action(f,'read-all',await list(f));assert.equal(await threadCount(f),0);assert.equal((await list(f)).counts.count,1);
  record('ack-legacy-read-explicit-mark-all',{unloadedRowsIncluded:true,otherFiltersIncluded:true,countRouteMatches:true,before:5,newerPreserved:1,afterFreshRead:0,actionableRetained:true});
});
test('dismiss observed events only; later activity restores stable row without read credit',async()=>{
  const f=await fixture();await messages(f,2);const page=await list(f);await messages(f,1);await action(f,'dismiss',page,[`dm:${f.thread}`]);
  let fresh=await list(f);assert.equal(fresh.events.length,1);assert.equal(fresh.events[0].id,`dm:${f.thread}`);assert.equal(fresh.events[0].unreadCount,3);
  await action(f,'dismiss',page,[`dm:${f.thread}`]);assert.equal((await list(f)).events.length,1);
  await action(f,'dismiss',fresh,[`dm:${f.thread}`]);assert.equal((await list(f)).events.length,0);assert.equal(await threadCount(f),3);
  await messages(f,1);fresh=await list(f);assert.equal(fresh.events[0].id,`dm:${f.thread}`);assert.equal(fresh.events[0].unreadCount,4);
  record('dismiss-watermark-reappearance',{retrySafe:true,canonicalUnreadPreserved:4});
});
test('equal-time unseen successor and preexisting newer read mark stay safe',async()=>{
  const f=await fixture();const first=(await messages(f,1))[0];const page=await list(f);
  const second=(await messages(f,1))[0];await q('UPDATE main_messages SET created_at=$1 WHERE id=$2',[first.created_at,second.id]);
  await action(f,'read',page,[`dm:${f.thread}`]);assert.equal(await threadCount(f),2,'conservative tie cutoff');
  await action(f,'read-all',await list(f));assert.equal(await threadCount(f),0,'highest observed id clears tied set');
  await q("UPDATE main_message_participants SET last_read_at=now()+interval '1 hour' WHERE thread_id=$1 AND user_id=$2",[f.thread,f.owner]);
  const before=(await q('SELECT last_read_at::text FROM main_message_participants WHERE thread_id=$1 AND user_id=$2',[f.thread,f.owner]))[0].last_read_at;
  await action(f,'read',page,[`dm:${f.thread}`]);assert.equal((await q('SELECT last_read_at::text FROM main_message_participants WHERE thread_id=$1 AND user_id=$2',[f.thread,f.owner]))[0].last_read_at,before);
  record('equal-time-successor-monotonic-read',{unseenTieUnread:true,freshCompleteSnapshotClears:true,noReadRegression:true});
});
test('forged item/token, expiry, removed membership and empty mark-all',async()=>{
  const f=await fixture();await messages(f);const page=await list(f);
  assert.equal((await f.request('POST','/inbox/v2/read',{snapshotToken:page.snapshotToken,itemIds:['dm:1']})).status,400);
  assert.equal((await f.request('POST','/inbox/v2/read-all',{snapshotToken:page.snapshotToken+'x'})).status,400);
  const unicode=page.snapshotToken.split('.')[0]+'.'+'é'.repeat(43);
  assert.equal((await f.request('POST','/inbox/v2/read-all',{snapshotToken:unicode})).status,400);
  const {issueInboxToken}=await import('../roraArch/contracts/inboxV2.js');
  const expired=issueInboxToken({kind:'action',account:f.owner,items:[],threads:{},eventMax:'0'},{now:Date.now()-3600000});
  assert.equal((await f.request('POST','/inbox/v2/read-all',{snapshotToken:expired})).status,409);
  await q('DELETE FROM main_message_participants WHERE thread_id=$1 AND user_id=$2',[f.thread,f.owner]);
  await action(f,'read-all',page);assert.equal((await list(f)).events.length,0);
  const empty=await fixture();await action(empty,'read-all',await list(empty));
  record('action-authority-expiry',{foreignItems:400,forged:400,expired:409,membershipRechecked:true,emptyReadAllSafe:true});
});

test('documented validation errors and expiry reject without broadening observed actions',async()=>{
  const f=await fixture();await messages(f);const page=await list(f);
  for(const query of ['?filter=unknown','?bucket=unknown']){
    const response=await f.request('GET',`/inbox/v2${query}`);
    assert.equal(response.status,400);assert.deepEqual(response.body,{code:'invalid_inbox_filter'});
  }
  const invalidToken=await f.request('POST','/inbox/v2/read',{itemIds:[`dm:${f.thread}`]});
  assert.equal(invalidToken.status,400);assert.deepEqual(invalidToken.body,{code:'invalid_inbox_token'});
  for(const itemIds of [undefined,[],[f.thread],['dm:1']]){
    const response=await f.request('POST','/inbox/v2/read',{snapshotToken:page.snapshotToken,...(itemIds?{itemIds}:{})});
    assert.equal(response.status,400);assert.deepEqual(response.body,{code:'invalid_inbox_items'});
  }
  await messages(f);const {inboxConversationDeps}=await import('../roraArch/services/inboxConversationService.js');
  const originalNow=inboxConversationDeps.now;
  try{
    inboxConversationDeps.now=()=>originalNow()+15*60*1000;
    const response=await f.request('POST','/inbox/v2/read',{snapshotToken:page.snapshotToken,itemIds:[`dm:${f.thread}`]});
    assert.equal(response.status,409);assert.deepEqual(response.body,{code:'inbox_snapshot_expired'});
    assert.equal(await threadCount(f),2,'expiry must not mutate original or newer messages');
  }finally{inboxConversationDeps.now=originalNow;}
  await action(f,'read',page,[`dm:${f.thread}`]);assert.equal(await threadCount(f),1,'same-token retry retains its original boundary');
  const refreshed=await list(f);assert.equal(await threadCount(f),1,'refresh is read-only');
  await action(f,'read',refreshed,[`dm:${f.thread}`]);assert.equal(await threadCount(f),0,'fresh token requires renewed intent because it includes newer messages');
  record('documented-errors-safe-expiry-recovery',{invalidFilter:400,invalidToken:400,invalidItems:400,expired:409,expiryWrites:0,sameTokenPreservesNewer:true,refreshReadOnly:true});
});

test('late committed lower event id stays outside old cursors and dismissal',async()=>{
  const f=await fixture();
  const rows=await q("INSERT INTO main_messages(thread_id,sender_id,body) VALUES($1,$2,'late carrier'),($1,$2,'visible carrier') RETURNING id::text",[f.thread,f.peer]);
  const late=new pg.Client({host:stack.db.connectionParameters.host,user:'postgres',database:stack.database});await late.connect();
  const insert=`INSERT INTO inbox_events(user_id,actor_id,event_type,status,message,target_type,target_id,nav_target,bucket,source_domain)
   VALUES($1,$2,'direct_message_received','read','New message','main_message',$3,jsonb_build_object('route','messages','threadId',$4::text),'social','main') RETURNING id::text`;
  try{
    await late.query('BEGIN');
    const lower=(await late.query(insert,[f.owner,f.peer,rows[0].id,f.thread])).rows[0].id;
    const higher=(await q(insert,[f.owner,f.peer,rows[1].id,f.thread]))[0].id;assert.ok(BigInt(lower)<BigInt(higher));
    await pendingFriendRequest(f);
    const first=await list(f,'?limit=1');assert.equal(first.hasMore,true);
    await late.query('COMMIT');
    const resumed=await list(f,`?limit=1&cursor=${encodeURIComponent(first.nextCursor)}`);
    const {readInboxToken,unpackInboxEventIds}=await import('../roraArch/contracts/inboxV2.js');
    const pinned=unpackInboxEventIds(readInboxToken(resumed.snapshotToken,{account:f.owner,kind:'action'}).observed);
    assert.ok(!pinned.includes(lower));assert.ok(pinned.includes(higher));
    await action(f,'dismiss',first,[`dm:${f.thread}`]);
    const statuses=await q('SELECT id::text,status,read_at FROM inbox_events WHERE id=ANY($1::bigint[]) ORDER BY id',[[lower,higher]]);
    assert.equal(statuses[0].status,'read');assert.equal(statuses[0].read_at,null);assert.equal(statuses[1].status,'dismissed');
    assert.equal((await list(f)).events.filter(r=>r.id===`dm:${f.thread}`).length,1);
    record('late-commit-snapshot-isolation',{lowerIdExcluded:true,lateCarrierNotDismissed:true,refreshRetainsConversation:true});
  }finally{await late.query('ROLLBACK').catch(()=>{});await late.end();}
});

test('1/2/10 display, sections, read elsewhere and new activity reuse one row',async()=>{
  const f=await fixture();
  for(const [increment,total,label]of [[1,1,'1'],[1,2,'2'],[8,10,'9+']]){await messages(f,increment);const page=await list(f);assert.equal(page.events.length,1);assert.equal(page.events[0].unreadCount,total);assert.equal(page.events[0].countLabel,label);}
  for(const [eventType,bucket]of [['friend_request_received','requests'],['post_liked','content'],['mention','mentions']]){
    if(bucket==='requests'){await pendingFriendRequest(f);continue;}
    await q("INSERT INTO inbox_events(user_id,actor_id,event_type,status,message,bucket) VALUES($1,$2,$3,$4,'Section fixture',$5)",[f.owner,f.peer,eventType,bucket==='requests'?'actionable':'unread',bucket]);
  }
  assert.equal((await list(f,'?filter=all')).events.length,4);
  for(const section of ['requests','content','mentions','social'])assert.equal((await list(f,`?filter=${section}`)).events.length,1);
  assert.equal((await list(f,'?filter=unread')).events.length,4);
  assert.equal((await f.request('POST',`/messages/threads/${f.thread}/read`,{})).status,200);
  assert.equal((await list(f,'?filter=unread')).events.length,3);assert.equal((await list(f)).events.find(r=>r.id===`dm:${f.thread}`).unreadCount,0);
  await messages(f,1);const fresh=await list(f);assert.equal(fresh.events.filter(r=>r.id===`dm:${f.thread}`).length,1);assert.equal(fresh.events.find(r=>r.id===`dm:${f.thread}`).unreadCount,1);
  record('count-labels-filters-read-elsewhere',{labels:['1','2','9+'],sections:6,newActivityReusesId:true});
});

test('deleted actor snapshots are redacted while real system notices retain attribution',async()=>{
  const f=await fixture();
  const e=await inbox.createInboxEvent({userId:f.owner,actorId:f.peer,eventType:'post_liked',status:'unread',message:'@old_private_name liked your post',actorUsername:'old_private_name',actorDisplayName:'Old Private Name',actorPfp:'https://untrusted.invalid/old-avatar.png',bodyPreview:'old_private_name private copy'});
  await q('UPDATE inbox_events SET actor_id=NULL WHERE id=$1',[e.id]);
  await q("INSERT INTO inbox_events(user_id,event_type,status,message,bucket) VALUES($1,'post_liked','unread','old_private_name remained only in copy','content')",[f.owner]);
  await inbox.createInboxEvent({userId:f.owner,actorId:null,eventType:'platform_notice',status:'unread',message:'Useful platform notice',actorUsername:'Rora',actorDisplayName:'Rora'});
  await inbox.createInboxEvent({userId:f.owner,actorId:null,eventType:'moderation_notice',status:'unread',message:'Useful moderation notice',actorUsername:'Rora Moderation',actorDisplayName:'Rora Moderation'});
  const page=await list(f);assert.doesNotMatch(JSON.stringify(page),/old_private_name|Old Private Name|old-avatar/);
  const unavailable=page.events.find(r=>r.eventId===e.id);assert.equal(unavailable.identityState,'unavailable');
  assert.equal(page.events.find(r=>r.event_type==='platform_notice').message,'Useful platform notice');
  assert.equal(page.events.find(r=>r.event_type==='moderation_notice').identityState,'system');
  record('historical-unavailable-identity-and-system-copy',{deletedActorRedacted:true,systemNoticesPreserved:true});
});

test('historical request stays stored while unavailable; both actions refuse and eligibility restoration recovers it',async()=>{
  const f=await fixture();const event=await pendingFriendRequest(f);
  const beforeEvent=(await q('SELECT * FROM inbox_events WHERE id=$1',[event.id]))[0];
  const beforeRequest=await q("SELECT * FROM notifications WHERE user_id=$1 AND sender_id=$2 AND type='friend_request'",[f.owner,f.peer]);
  const beforeAge=(await q('SELECT birth_date,birth_date_enc FROM rora WHERE id=$1',[f.peer]))[0];
  await q('UPDATE rora SET birth_date=NULL,birth_date_enc=NULL WHERE id=$1',[f.peer]);
  const page=await list(f),row=page.events[0];
  assert.equal(row.status,'unavailable');assert.equal(row.identityState,'unavailable');assert.equal(row.actor_id,null);
  assert.equal(row.message,'This friend request is currently unavailable.');
  assert.deepEqual(row.action_payload,{actions:[]});assert.deepEqual(row.nav_target,{});assert.equal(row.target_id,null);
  assert.deepEqual(page.counts,{activity:0,messages:0,count:0});
  assert.equal((await list(f,'?filter=requests')).events.length,1);
  assert.equal((await list(f,'?filter=unread')).events.length,0);
  assert.deepEqual((await f.request('GET','/inbox/v2/unread-count')).body,{version:2,account:f.owner,activity:0,messages:0,count:0});
  for(const action of ['accept','reject']){
    const response=await f.request('POST','/inbox/action',{eventId:event.id,action});
    assert.equal(response.status,409);assert.equal(response.body.code,'friend_request_unavailable');
  }
  assert.deepEqual((await q('SELECT * FROM inbox_events WHERE id=$1',[event.id]))[0],beforeEvent);
  assert.deepEqual(await q("SELECT * FROM notifications WHERE user_id=$1 AND sender_id=$2 AND type='friend_request'",[f.owner,f.peer]),beforeRequest);
  assert.equal(Number((await q('SELECT count(*) count FROM friends WHERE user_id=$1 OR user_id=$2',[f.owner,f.peer]))[0].count),0);
  // Explicit Read-all may stamp read_at on pending requests under r2; it
  // never resolves them. Merely listing and the refused actions above wrote nothing.
  await action(f,'read-all',page);
  const afterReadAll=(await q('SELECT * FROM inbox_events WHERE id=$1',[event.id]))[0];
  assert.ok(afterReadAll.read_at);assert.deepEqual({...afterReadAll,read_at:beforeEvent.read_at},beforeEvent);
  await q('UPDATE rora SET birth_date=$2,birth_date_enc=$3 WHERE id=$1',[f.peer,beforeAge.birth_date,beforeAge.birth_date_enc]);
  const restored=await list(f,'?filter=unread');assert.equal(restored.events[0].id,`event:${event.id}`);
  assert.equal(restored.events[0].status,'actionable');assert.equal(restored.events[0].identityState,'available');assert.equal(restored.counts.activity,1);
  record('historical-friend-request-recoverable-unavailability',{unavailableActions:409,historyUnchanged:true,friendshipsCreated:0,countsDuringUnavailable:0,restoredActionable:true});
});

test('withdrawn request rejects an older actionable view without creating friendship or resolving history',async()=>{
  const f=await fixture();const event=await pendingFriendRequest(f);
  assert.equal((await list(f)).events[0].status,'actionable');
  await q("UPDATE notifications SET friend_status='removed' WHERE user_id=$1 AND sender_id=$2 AND type='friend_request'",[f.owner,f.peer]);
  for(const action of ['accept','reject'])assert.equal((await f.request('POST','/inbox/action',{eventId:event.id,action})).status,409);
  assert.equal((await list(f)).events[0].status,'unavailable');
  assert.equal((await q('SELECT status FROM inbox_events WHERE id=$1',[event.id]))[0].status,'actionable');
  assert.equal(Number((await q('SELECT count(*) count FROM friends WHERE user_id=$1 OR user_id=$2',[f.owner,f.peer]))[0].count),0);
  record('withdrawn-friend-request-stale-action',{staleActions:409,historyUnchanged:true,friendshipsCreated:0});
});

test('real protected avatar authority preserves private, blocked and unavailable fallback',async()=>{
  const f=await fixture();await messages(f,1);
  const {projectStorageObject}=await import('../mediaArch/mediaProjection.js');
  const objectKey=`inbox-avatar-proof/${f.peer}.png`,url=projectStorageObject({bucket:'rora-media',objectKey});assert.ok(url);
  const stored=`https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/${objectKey}`;
  await q("INSERT INTO owned_media_objects(id,bucket,object_key,owner_user_id,provenance,legacy_urls) VALUES($1,'rora-media',$2,$3,'upload',array[$4])",[randomUUID(),objectKey,f.peer,stored]);
  await q('INSERT INTO user_profiles(user_id,profile_picture) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET profile_picture=excluded.profile_picture',[f.peer,stored]);
  await q("INSERT INTO rora_main_settings(user_id,settings) VALUES($1,'{\"privacy\":{\"profileVisibility\":\"public\"}}') ON CONFLICT(user_id) DO UPDATE SET settings=excluded.settings",[f.peer]);
  let page=await list(f);assert.equal(page.events[0].actor_pfp,url);assert.match(url,/\/media\/v1\/o\//);
  await q("INSERT INTO rora_main_settings(user_id,settings) VALUES($1,'{\"privacy\":{\"profileVisibility\":\"private\"}}') ON CONFLICT(user_id) DO UPDATE SET settings=excluded.settings",[f.peer]);
  page=await list(f);assert.equal(page.events[0].actor_pfp,null);assert.equal(page.events[0].actor_id,f.peer);
  await q("INSERT INTO user_blocks(user_id,blocked_user_id,kind) VALUES($1,$2,'block')",[f.owner,f.peer]);assert.equal((await list(f)).events.length,0);
  record('protected-avatar-live-authority-on-clone',{authorizedGateway:true,privateAvatarNull:true,blockedConversationHidden:true});
});
