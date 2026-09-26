import test from 'node:test';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const docker=(args,input)=>execFileSync('docker',args,{encoding:'utf8',input,stdio:['pipe','pipe','pipe']}).trim();
const sql=text=>docker(['exec','-i','rora-b2-trial-db-1','psql','-U','supabase_admin','-d','postgres','-v','ON_ERROR_STOP=1','-q','-t','-A','-c',text]);
const gateway=docker(['inspect','rora-b2-trial-gateway-1','--format','{{index .NetworkSettings.Networks "rora-b2-trial_default" "IPAddress"}}']);
assert.match(gateway,/^172\./,'only the known isolated gateway');
for (const line of readFileSync('/home/iamnaym0ri/projects/rora-p2-auth-networking/docs/mobile/staging/.local/backend.env','utf8').split('\n')) {
  const match=/^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (match) process.env[match[1]]=match[1]==='SUPABASE_URL'?`http://${gateway}:8000`:match[2];
}
process.env.RORA_PUSH_ENABLED='1'; process.env.RORA_PUSH_ENVIRONMENT='development';
const content=await import('../roraArch/services/mainContentService.js');
const feed=await import('../roraArch/services/feedInteractionService.js');
const {getOperationResult}=await import('../roraArch/reliability/operationService.js');
const messaging=await import('../roraArch/services/messagingService.js');
const model=await import('../roraArch/models/messagingModel.js');
const {recoverDmNotifications}=await import('../pushArch/dmNotificationProducer.js');
const dispatch=await import('../pushArch/pushDispatchService.js');
const install=await import('../pushArch/pushInstallationModel.js');
const {checkCurrentEvent}=await import('../pushArch/pushEligibility.js');
const {resolveTap,registrationDeps}=await import('../pushArch/pushRegistrationService.js');
const {attachmentTag}=await import('../pushArch/pushIdentity.js');
const {assertMobileSchemaReady}=await import('../pushArch/mobileReleasePrerequisites.js');
const ids=[926101,926102,926103], threads=[];
const invoke=async(handler,body,userId=ids[0],options={})=>{
  const result={status:200,body:null},res={status(code){result.status=code;return this;},json(body){result.body=body;return this;}};
  const user={id:userId,username:`p6proof${userId}`,name:'Phase Six'};
  await handler({user,session:{user},body,files:[],params:options.params || {},headers:options.headers || {},get:name=>options.headers?.[name.toLowerCase()] || null},res);return result;
};
async function settle(messageId) {
  for(let i=0;i<30;i++) {
    await recoverDmNotifications({messageId});
    if(sql(`select state from main_message_notification_jobs where message_id=${Number(messageId)}`)==='done')return;
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  assert.fail('producer did not settle');
}
function cleanup() {
  for(const thread of threads) sql(`delete from main_messages where thread_id='${thread}'; delete from main_message_participants where thread_id='${thread}'; delete from main_message_threads where id='${thread}';`);
  sql(`delete from client_operation_receipts where user_id in (${ids});
    delete from rora_comments where user_id in (${ids}); delete from rora_posts where user_id in (${ids});
    delete from user_blocks where user_id in (${ids}) or blocked_user_id in (${ids});
    delete from inbox_events where user_id in (${ids}); delete from push_deliveries where user_id in (${ids});
    delete from push_installations where app_namespace='com.rorasocial.phase6proof';
    delete from message_unread_signals where user_id in (${ids});
    delete from friends where user_id in (${ids}) or friend_id in (${ids});
    delete from moderation_subject_state where subject_type='user_profile' and subject_id in ('${ids.join("','")}');
    delete from rora_main_settings where user_id in (${ids}); delete from rora where id in (${ids});`);
}
test('real Main/group send → producer → inbox → fake provider, eligibility and recovery',async()=>{
  cleanup();
  try {
    await assertMobileSchemaReady();
    for(const id of ids) sql(`insert into rora(id,username,name,password,email,birth_date) values(${id},'p6proof${id}','Phase Six','x','p6-${id}@example.invalid','1995-04-12');
      insert into rora_main_settings(user_id,settings) values(${id},'{"privacy":{"directMessagePolicy":"everyone"},"notifications":{"push":{"enabled":true}}}');`);
    const registration=await install.createAttachedInstallation({platform:'android',provider:'fcm',appNamespace:'com.rorasocial.phase6proof',environment:'development',token:'p6fake-'+ 'x'.repeat(140),userId:ids[1]});
    const sent=[],deps={...dispatch.defaultDeps,providerStatus:()=>({enabled:true,environment:'development',fcm:{ready:true,appNamespace:'com.rorasocial.phase6proof'},apns:{ready:false},available:{android:true,ios:false}}),
      sendFcm:async args=>{sent.push(args);return {accepted:true,messageId:'fake-only',uncertain:false};}};
    const thread=await model.findOrCreateDirectThread(ids[0],ids[1]); threads.push(thread.id);
    const operationId=randomUUID(), headers={'idempotency-key':operationId};
    const original={threadId:thread.id,text:'private synthetic message'};
    const response=await invoke(messaging.sendMessage,original,ids[0],{headers});
    assert.equal(response.status,201,JSON.stringify(response.body));
    const messageId=response.body.payload.id;
    const repeats=await Promise.all([1,2].map(()=>invoke(messaging.sendMessage,original,ids[0],{headers})));
    repeats.forEach(repeat=>{assert.equal(repeat.status,201,JSON.stringify(repeat.body));assert.equal(repeat.body.payload.id,messageId);});
    assert.equal(sql(`select count(*) from main_messages where client_operation_id='${operationId}'`),'1');
    assert.equal((await invoke(messaging.sendMessage,{...original,text:'changed'},ids[0],{headers})).status,409);
    const outcome=await invoke(getOperationResult,{},ids[0],{params:{kind:'main_message',operationId}});
    assert.equal(outcome.status,200,JSON.stringify(outcome.body)); assert.equal(outcome.body.result.payload.id,messageId);
    assert.equal((await invoke(getOperationResult,{},ids[1],{params:{kind:'main_message',operationId}})).status,404);

    await settle(messageId);
    const event=JSON.parse(sql(`select row_to_json(e) from inbox_events e where idempotency_key='dm:${messageId}:${ids[1]}'`));
    assert.equal(event.event_type,'direct_message_received');assert.equal(event.status,'read');
    assert.equal(sql(`select count(*) from inbox_events where idempotency_key='dm:${messageId}:${ids[0]}'`),'0');
    sql(`update main_message_notification_jobs set state='pending',next_attempt_at=now() where message_id=${messageId}`);
    await recoverDmNotifications({messageId});
    assert.equal(sql(`select count(*) from inbox_events where idempotency_key='dm:${messageId}:${ids[1]}'`),'1');
    await dispatch.enqueueForInboxEvent(event,deps); await dispatch.enqueueForInboxEvent(event,deps);
    await dispatch.runDispatchPass({worker:'p6-fake',batch:100},deps);
    assert.equal(sent.length,1);assert.equal(JSON.stringify(sent[0].payload).includes('private synthetic'),false);
    const binding={installationId:registration.installation_id,tag:attachmentTag({installationId:registration.installation_id,revision:registration.attachment_revision})};
    assert.equal((await resolveTap({userId:ids[1],eventId:event.id,...binding})).body.destination,`/main/messages?threadId=${thread.id}`);
    assert.equal((await resolveTap({userId:ids[1],eventId:event.id,...binding,tag:'f'.repeat(32)})).status,404);
    for(const kind of ['block','restrict']) {
      sql(`insert into user_blocks(user_id,blocked_user_id,kind) values(${ids[1]},${ids[0]},'${kind}') on conflict(user_id,blocked_user_id) do update set kind=excluded.kind;`);
      assert.equal((await checkCurrentEvent(event)).suppress,true);
      assert.equal((await resolveTap({userId:ids[1],eventId:event.id,...binding})).status,404);
      sql(`delete from user_blocks where user_id=${ids[1]}`);
    }
    sql(`update rora_main_settings set settings=jsonb_set(settings,'{notifications,directMessages}','false') where user_id=${ids[1]}`);
    assert.equal((await checkCurrentEvent(event)).reason,'category_off');
    sql(`update rora_main_settings set settings=jsonb_set(settings,'{notifications,directMessages}','true') where user_id=${ids[1]}`);
    sql(`update main_message_participants set last_read_at=now() where thread_id='${thread.id}' and user_id=${ids[1]}`);
    assert.equal((await checkCurrentEvent(event)).reason,'message_read');
    assert.equal((await checkCurrentEvent(event,{mode:'tap'})).ok,true);
    const lost=sql(`insert into main_messages(thread_id,sender_id,body,meta) values('${thread.id}',${ids[0]},'recovery','{}') returning id`);
    const failed=await recoverDmNotifications({messageId:lost,emit:async()=>{throw Error('simulated write interruption');}});
    assert.equal(failed.retried,1);
    sql(`update main_message_notification_jobs set next_attempt_at=now() where message_id=${lost}`);
    await recoverDmNotifications({messageId:lost});
    assert.equal(sql(`select count(*) from inbox_events where idempotency_key='dm:${lost}:${ids[1]}'`),'1');
    const lostEvent=JSON.parse(sql(`select row_to_json(e) from inbox_events e where idempotency_key='dm:${lost}:${ids[1]}'`));
    await dispatch.enqueueForInboxEvent(lostEvent,deps);
    sql(`insert into user_blocks(user_id,blocked_user_id,kind) values(${ids[1]},${ids[0]},'block')`);
    const changed=await dispatch.runDispatchPass({worker:'p6-changed-authority',batch:100},deps);
    assert.equal(changed.suppressed,1);assert.equal(sent.length,1,'changed block prevents a queued send');
    sql(`delete from user_blocks where user_id=${ids[1]}`);
    for(const a of ids)for(const b of ids)if(a!==b)sql(`insert into friends(user_id,friend_id) values(${a},${b}) on conflict do nothing`);
    const group=await model.createThreadWithParticipants({kind:'group',participantUserIds:ids,roleByUserId:{[ids[0]]:'owner',[ids[1]]:'member',[ids[2]]:'member'}});threads.push(group.id);
    sql(`insert into user_blocks(user_id,blocked_user_id,kind) values(${ids[2]},${ids[0]},'restrict')`);
    const groupSend=await invoke(messaging.sendMessage,{threadId:group.id,text:'group fixture'});
    assert.equal(groupSend.status,201,JSON.stringify(groupSend.body));await settle(groupSend.body.payload.id);
    assert.equal(sql(`select count(*) from inbox_events where target_type='main_message' and target_id='${groupSend.body.payload.id}'`),'1');
    const postKey=randomUUID(),postHeaders={'idempotency-key':postKey};
    const postBody={postType:'tweet',textContent:'local reliability proof',visibility:'public'};
    const posts=await Promise.all([1,2].map(()=>invoke(content.createContent,postBody,ids[0],{headers:postHeaders})));
    posts.forEach(post=>assert.equal(post.status,201,JSON.stringify(post.body)));
    assert.equal(sql(`select count(*) from rora_posts where client_operation_id='${postKey}'`),'1');
    const postId=sql(`select id from rora_posts where client_operation_id='${postKey}'`);
    const commentKey=randomUUID(), commentOptions={headers:{'idempotency-key':commentKey},params:{postId}};
    const comments=await Promise.all([1,2].map(()=>invoke(feed.createInteractionV2,{text:'retry safely'},ids[0],commentOptions)));
    comments.forEach(comment=>assert.equal(comment.status,201,JSON.stringify(comment.body)));
    assert.equal(comments[0].body.comment.id,comments[1].body.comment.id);
    assert.equal(sql(`select comment_count from rora_posts where id=${postId}`),'1');
    assert.equal((await invoke(feed.createInteractionV2,{text:'conflicting text'},ids[0],commentOptions)).status,409);
    assert.equal((await invoke(getOperationResult,{},ids[0],{params:{kind:'main_comment',operationId:commentKey}})).status,200);
    sql(`delete from rora_comments where id=${comments[0].body.comment.id}`);
    const tombstone=await invoke(feed.createInteractionV2,{text:'retry safely'},ids[0],commentOptions);
    assert.equal(tombstone.status,410,JSON.stringify(tombstone.body));assert.equal(tombstone.body.committed,true);
    sql(`delete from main_messages where id=${messageId}`);
    const deletedRetry=await invoke(messaging.sendMessage,original,ids[0],{headers});
    assert.equal(deletedRetry.status,410,JSON.stringify(deletedRetry.body));

    assert.equal((await resolveTap({userId:ids[1],eventId:event.id,...binding})).status,404);
    assert.equal((await resolveTap({userId:ids[1],eventId:event.id},{...registrationDeps,checkCurrentEvent:async()=>{throw Error('authority unavailable');}})).status,503);
  } finally { await new Promise(resolve=>setTimeout(resolve,100)); cleanup(); }
});
