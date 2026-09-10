import test from 'node:test';
import assert from 'node:assert/strict';
import { receiveCopyrightCase, advanceCopyrightCase, copyrightCounterWindow } from '../shared/copyrightCaseWorkflow.js';
const actorId = 'synthetic-operator', receivedAt = '2026-09-10T17:00:00.000Z';
const now = new Date(receivedAt), reviewAt = '2026-10-01T17:00:00.000Z';
const common = { actorId, assessmentRef: 'restricted/review', reviewAt };
const notice = Object.fromEntries(['signature','work','location','contact','goodFaith','accuracyAndAuthority'].map(k => [k,true]));
const counter = Object.fromEntries(['signature','removedMaterialAndLocation','perjuryMistakeStatement','nameAddressPhone','jurisdictionAndService'].map(k => [k,true]));
const calendar = { holidays: [], calendarRef: 'restricted/US-calendar-2026' };
async function fixture() {
  const effects = [], captured = [];
  const authority = { restrict: async (...args) => { effects.push(['restrict',...args]); return { generation: 7 }; }, release: async (...args) => { effects.push(['release',...args]); return { generation: 8 }; },
    send: async draft => { captured.push(draft); return { reference: 'captured/' + captured.length, sentAt: receivedAt }; }, progress: async () => ({ complete: true }) };
  let item = receiveCopyrightCase({ actorId, receivedAt, contactRef: 'private/claimant', messageRef: 'private/notice' }, now);
  item = await advanceCopyrightCase(item,'restrict',{...common,assessment:notice,validReceivedAt:receivedAt,use:{sourceTable:'rora_posts',sourceId:'1'}},authority,now);
  item = await advanceCopyrightCase(item,'notify_uploader',common,authority,now);
  return { item, authority, effects, captured };
}
test('incomplete notices do not restrict; information requests need actual delivery', async () => {
  const item = receiveCopyrightCase({ actorId, receivedAt, contactRef:'private/c', messageRef:'private/m' },now);
  let invoked = false;
  await assert.rejects(advanceCopyrightCase(item,'restrict',{...common,assessment:{}},{restrict:async()=>{invoked=true;}},now),/complete_operator/);
  assert.equal(invoked,false);
  await assert.rejects(advanceCopyrightCase(item,'request_information',common,{},now),/recorded_delivery/);
});
test('captured notification, forwarding and 10–14-day window; no timer or early release', async () => {
  let { item, authority, effects, captured } = await fixture();
  assert.equal(captured[0].state,'draft_not_sent'); assert.ok(item.uploaderNotifiedAt);
  item = await advanceCopyrightCase(item,'counter_notice',{...common,assessment:counter,validReceivedAt:receivedAt,messageRef:'private/counter',calendar},authority,now);
  assert.equal(item.counter.earliest,'2026-09-24T17:00:00.000Z'); assert.equal(item.counter.latest,'2026-09-30T17:00:00.000Z');
  await assert.rejects(advanceCopyrightCase(item,'review_restoration',common,authority,new Date('2026-09-24')),/restoration_not_available/);
  item = await advanceCopyrightCase(item,'forward_counter',common,authority,now);
  assert.equal(captured.length,2);
  const assessment = {courtInboxChecked:true,currentAudienceChecked:true,independentRestrictionsChecked:true};
  await assert.rejects(advanceCopyrightCase(item,'review_restoration',{...common,assessment},authority,now),/restoration_not_available/);
  item = await advanceCopyrightCase(item,'review_restoration',{...common,assessment},authority,new Date(item.counter.earliest));
  assert.equal(item.status,'copyright_released'); assert.equal(effects.filter(e=>e[0]==='release').length,1);
});
test('court action blocks release and counter receipt cannot be restarted', async () => {
  let {item,authority} = await fixture();
  const input = {...common,assessment:counter,validReceivedAt:receivedAt,messageRef:'private/counter',calendar};
  item = await advanceCopyrightCase(item,'counter_notice',input,authority,now);
  await assert.rejects(advanceCopyrightCase(item,'counter_notice',input,authority,now),/new_counter/);
  item = await advanceCopyrightCase(item,'forward_counter',common,authority,now);
  item = await advanceCopyrightCase(item,'court_action',{...common,messageRef:'private/court',receivedAt,assessment:{filedAction:true,seeksOrderAgainstChallengedActivity:true,sameSubscriberAndUse:true}},authority,now);
  await assert.rejects(advanceCopyrightCase(item,'review_restoration',common,authority,new Date('2026-09-29')),/restoration_not_available/);
});
test('business days exclude reviewed holidays and keep local receipt time across DST',()=>{
  const window=copyrightCounterWindow('2026-10-23T17:00:00.000Z',{holidays:['2026-11-11'],calendarRef:'private/calendar'});
  assert.equal(window.earliest,'2026-11-06T18:00:00.000Z');
  assert.equal(window.latest,'2026-11-13T18:00:00.000Z');
});
test('closure minimizes copyright correspondence and uses bounded existing rights retention',async()=>{
  let {item,authority}=await fixture();item={...item,purge:{complete:true}};
  item=await advanceCopyrightCase(item,'close',{...common,outcomeRef:'private/outcome',responseRef:'private/sent',removalRef:'private/HTTP-absence',copiesRef:'private/copies',minimizationRef:'private/mailbox-minimized',preservationRef:'private/retention-reviewed',reviewAt:'2026-10-01T17:00:00Z'},authority,now);
  assert.equal(item.retentionPolicy,'closed_copyright_v1');assert.equal(item.contactRef,undefined);assert.equal(item.messageRef,undefined);assert.equal(item.events.length,1);
  assert.equal(item.expiresAt,'2026-12-09T17:00:00.000Z');
});
test('invalid review dates have no side effects; late court action requires fresh purge evidence', async () => {
  let {item,authority,effects}=await fixture();
  const before=effects.length;
  await assert.rejects(advanceCopyrightCase(item,'court_action',{...common,reviewAt:receivedAt,messageRef:'private/court',receivedAt,assessment:{filedAction:true,seeksOrderAgainstChallengedActivity:true,sameSubscriberAndUse:true}},authority,now),/bounded_review/);
  assert.equal(effects.length,before);
  item=await advanceCopyrightCase(item,'counter_notice',{...common,assessment:counter,validReceivedAt:receivedAt,messageRef:'private/counter',calendar},authority,now);
  item=await advanceCopyrightCase(item,'forward_counter',common,authority,now);
  item=await advanceCopyrightCase(item,'record_purge',common,authority,now);
  const later=new Date(item.counter.earliest);
  item=await advanceCopyrightCase(item,'review_restoration',{...common,assessment:{courtInboxChecked:true,currentAudienceChecked:true,independentRestrictionsChecked:true}},authority,later);
  assert.equal(item.purge,null);
  item=await advanceCopyrightCase(item,'request_information',common,authority,later);
  assert.equal(item.status,'copyright_released');
  item=await advanceCopyrightCase(item,'court_action',{...common,messageRef:'private/court',receivedAt:later.toISOString(),assessment:{filedAction:true,seeksOrderAgainstChallengedActivity:true,sameSubscriberAndUse:true}},authority,later);
  assert.equal(item.status,'court_action_hold');assert.equal(item.copyrightReleasedAt,null);
  assert.equal(effects.filter(e=>e[0]==='restrict').length,2);assert.equal(item.purge,null);
});
