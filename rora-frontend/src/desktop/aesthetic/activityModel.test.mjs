import test from 'node:test';
import assert from 'node:assert/strict';
import { activityActors, actorAvatar, avatarUrl, activityDestination } from './activityModel.js';
const scope = { verseId: 501, verseType: 'aesthetics' };
const uuid = 'c48eb8f0-87d2-4d1a-a6e6-c6f47c8de990';

for (const [type, view] of [['like_post','stats'],['like','stats'],['comment_post','comments'],['comment','comments'],['comment_reply','comments'],['reply_comment','comments'],['mention_post','comments'],['board_save','saves']]) {
  test(`${type}: an opaque post ID reaches the correct post view`, () => {
    const next = activityDestination({ activity_type: type, object_type: 'post', object_id: uuid }, scope);
    assert.equal(next.type, 'OPEN_POST_FOCUS');
    assert.deepEqual(next.payload, { postId: uuid, initialLeftView: view, ...scope });
  });
}
for (const type of ['follow','follow_user','follow_request','follow_request_result']) {
  test(`${type}: use the explicit profile target rather than an unrelated object`, () => {
    const next = activityDestination({ activity_type: type, object_type:'post', object_id:'wrong', payload:{actor:{id:'stale'},intent:{type:'OPEN_USER_OVERLAY',payload:{subAccId:'9002'}}} }, scope);
    assert.equal(next.type, 'OPEN_USER_OVERLAY'); assert.equal(next.payload.subAccId, '9002');
  });
}
test('DM and board identifiers cannot become post identifiers', () => {
  assert.equal(activityDestination({activity_type:'dm_message',object_type:'dm_thread',object_id:uuid},scope).payload.threadId,uuid);
  assert.equal(activityDestination({activity_type:'board_save',object_type:'board',object_id:uuid},scope).type,'DESKTOP_ACTIVITY_BOARD');
  assert.equal(activityDestination({activity_type:'like_post',object_type:'dm_thread',object_id:uuid},scope),null);
});
test('canonical embedded post target takes priority over stale legacy fields', () => {
  const next=activityDestination({activity_type:'comment_post',object_type:'post',object_id:'old',payload:{postId:'old',intent:{type:'OPEN_POST_FOCUS',payload:{postId:uuid}}}},scope);
  assert.equal(next.payload.postId,uuid); assert.equal(next.payload.initialLeftView,'comments');
});
test('unsupported or missing destinations never execute action intents', () => {
  assert.equal(activityDestination({activity_type:'unknown',id:'notification-id',payload:{intent:{type:'DELETE_POST',payload:{postId:uuid}}}},scope),null);
  assert.equal(activityDestination({activity_type:'like_post',object_type:'post',object_id:'null'},scope),null);
});
test('supported generic navigation and room links keep the current verse coordinate', () => {
  const next=activityDestination({payload:{intent:{type:'ENTER_CHAT_ROOM',payload:{roomId:7,verseId:999}}}},scope);
  assert.deepEqual(next.payload,{roomId:'7',roomKey:null,roomLabel:undefined,...scope});
});
test('actor snapshots accept empty rollups, nested profiles and projected media paths', () => {
  const [actor]=activityActors({payload:{actors:[null],actor:{id:'9002',profiledata:JSON.stringify({pfp:{url:'/media/v1/o/avatar.png'}})}}});
  assert.equal(actorAvatar(actor),'/media/v1/o/avatar.png');
  assert.equal(avatarUrl(actorAvatar(actor),'https://api.example.com/rora'),'https://api.example.com/media/v1/o/avatar.png');
  assert.equal(avatarUrl('/brand/default-avatar.png','https://api.example.com'),'/brand/default-avatar.png');
  assert.equal(avatarUrl('javascript:alert(1)','https://api.example.com'),'');
  assert.deepEqual(activityActors({actor_sub_acc_id:9002,payload:{}}),[{subAccId:'9002'}]);
});
