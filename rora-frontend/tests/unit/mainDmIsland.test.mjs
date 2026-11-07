import test from 'node:test';
import assert from 'node:assert/strict';
import { mainDmPreview, mainDmNotice, mainDmIslandView, createMainDmIslandController } from '../../src/main/messages/notifications/mainDmIsland.js';
import { createSessionBoundary, nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { activeMainConversation } from '../../src/main/messages/notifications/activeMainConversation.js';

const start = Date.parse('2026-11-04T03:00:00Z');
const row = (id = 'm1', overrides = {}) => ({ id: 't1', kind: 'dm', unreadCount: 1,
  participantProfiles: [{ id: 900002, name: 'Fixture Sender', pfp: '/fixture-shapes.svg' }],
  lastMessage: { id, senderId: 900002, body: 'Hello', visibleAt: new Date(start + 1000).toISOString(), _moderation: { viewerVisibility: 'full' } }, ...overrides });
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); return { promise, resolve, reject }; };
const settle = () => new Promise(resolve => setImmediate(resolve));
function harness(options = {}) {
  const boundary = createSessionBoundary(); boundary.reset(900001);
  const state = { rows: [], enabled: true, active: null, visible: true, allowed: true, calls: 0, checks: 0, clock: start + 2000 };
  const events = [];
  const controller = createMainDmIslandController({ accountId: 900001, boundary,
    load: async () => { state.calls++; return { threads: state.rows, enabled: state.enabled }; },
    checkSender: async () => { state.checks++; return state.allowed; }, onNotice: value => events.push(value),
    visible: () => state.visible, activeThread: () => state.active, now: () => state.clock, ...options });
  return { state, events, boundary, controller, async prime() { state.clock = start; await controller.refresh(); state.clock = start+2000; } };
}
test('authorized incoming text and sender profile; shared snapshots never supply preview text/images', () => {
  assert.equal(mainDmNotice(row(),900001).name,'Fixture Sender');
  assert.equal(mainDmNotice(row(),900001).preview,'Hello');
  // Owner, 7 Nov: people are named by @username when they have one.
  assert.equal(mainDmNotice(row('m1',{participantProfiles:[{id:900002,name:'Fixture Sender',username:'@fixture.one'}]}),900001).name,'@fixture.one');
  // Owner, 6 Nov: what was shared and from which Verse, never the post's text.
  assert.equal(mainDmPreview({ body: 'private snapshot', meta:{sharedContent:{contentType:'verse_post',text:'secret'}} }), 'Sent a post from a Verse');
  assert.equal(mainDmPreview({ meta:{sharedContent:{contentType:'verse_post',source:'verse',verseType:'aesthetics',text:'secret'}} }), 'Sent a post from Aesthetic Verse');
  assert.equal(mainDmPreview({ meta:{sharedContent:{contentType:'verse_post',source:'verse',recipeKey:'reader',verseSlug:'broadr',verseName:'Broad Reader'}} }), 'Sent a work from Broad Reader');
  assert.equal(mainDmPreview({ meta:{sharedContent:{contentType:'verse_post',source:'verse',verseSlug:'clips',media:[{type:'video'}]}} }), 'Sent a video from clips');
  assert.equal(mainDmPreview({ meta:{sharedContent:{contentType:'post',source:'main',text:'secret'}} }), 'Sent a post');
  assert.equal(mainDmPreview({ meta:{sharedContent:{contentType:'verse_post',access:'locked'}} }), 'Shared a post');
  assert.equal(mainDmPreview({meta:{sharedContent:{contentType:'profile'}}}), 'Shared a profile');
  assert.equal(mainDmPreview({meta:{sharedContent:{contentType:'verse'}}}), 'Shared a Verse');
});
test('media labels use projected type, never filenames or URL content', () => {
  for (const [type,label] of [['image/gif','Sent a GIF'],['image/png','Sent a photo'],['video/mp4','Sent a video'],['audio/ogg','Sent audio'],['application/pdf','Sent a file']]) {
    assert.equal(mainDmPreview({body:'[attachment]',meta:{attachments:[{type,name:'private name'}]}}),label);
  }
  assert.equal(mainDmPreview({body:'caption',attachments:[{type:'image/png'}]}),'caption');
  assert.equal(mainDmPreview({body:'a\nb'}),'a b');
  assert.equal(mainDmPreview({body:'a'.repeat(500)}).length,240);
});
test('only Main dm/group incoming, unread, fully visible messages qualify', () => {
  for (const overrides of [{kind:'verse_dm'}, {kind:'lookInto'}, {verseId:1}, {verseKey:'x'}, {restricted:true}, {closedAt:'now'}, {unreadCount:0}, {participantProfiles:[]}]) {
    assert.equal(mainDmNotice(row('m1',overrides),900001),null,JSON.stringify(overrides));
  }
  for (const overrides of [{senderId:900001},{id:null},{visibleAt:null},{visibleAt:'bad'},{pending:true},{failed:true},{_moderation:{viewerVisibility:'stripped'}},{_moderation:{viewerVisibility:'full_audit'}},{_moderation:{viewerVisibility:'removed_notice'}}]) {
    const item=row(); Object.assign(item.lastMessage,overrides); assert.equal(mainDmNotice(item,900001),null,JSON.stringify(overrides));
  }
  assert.ok(mainDmNotice(row('m1',{kind:'group'}),900001));
});
test('initial and resumed history stay silent; one fresh incoming message displays once', async () => {
  const h=harness(); h.state.rows=[row('old')]; await h.prime(); assert.equal(h.events.filter(Boolean).length,0);
  h.state.rows=[row('fresh')]; await h.controller.refresh(); await h.controller.refresh();
  assert.equal(h.events.filter(Boolean).length,1); assert.equal(h.state.checks,2);
  h.controller.suspend(); h.state.rows=[row('resumed')]; await h.controller.refresh(); assert.equal(h.events.filter(Boolean).length,1);
});
test('current conversation suppressed without suppressing another Main thread', async () => {
  const h=harness(); await h.prime(); h.state.active='t1'; h.state.rows=[row()]; await h.controller.refresh(); assert.equal(h.state.checks,0);
  h.state.rows=[row('m2',{id:'t2'})]; await h.controller.refresh(); assert.equal(h.events.at(-1).threadId,'t2');
  h.state.active='t2'; h.controller.activeChanged(); assert.equal(h.events.at(-1),null);
  h.state.active=null; await h.controller.refresh(); assert.equal(h.events.at(-1),null);
});
test('mute consumes arrivals silently, no history burst on re-enable', async () => {
  const h=harness(); await h.prime(); h.state.enabled=false; h.state.rows=[row()]; await h.controller.refresh();
  h.state.enabled=true; await h.controller.refresh(); assert.equal(h.events.filter(Boolean).length,0);
  h.state.rows=[row('m2')]; await h.controller.refresh(); assert.equal(h.events.filter(Boolean).length,1);
});
test('blocked/restricted sender and failed relationship read never display', async () => {
  const h=harness(); await h.prime(); h.state.allowed=false; h.state.rows=[row()]; await h.controller.refresh(); assert.equal(h.events.filter(Boolean).length,0);
  const x=harness({checkSender: async()=>{throw Error('denied');}}); await x.prime(); x.state.rows=[row()]; await x.controller.refresh(); assert.equal(x.events.filter(Boolean).length,0);
});
test('edited/removed/read message clears a visible preview', async () => {
  for (const transform of [x=>{x.lastMessage.body='Edited';},x=>{x.lastMessage._moderation.viewerVisibility='stripped';},x=>{x.unreadCount=0;}]) {
    const h=harness(); await h.prime(); h.state.rows=[row()]; await h.controller.refresh(); transform(h.state.rows[0]); await h.controller.refresh(); assert.equal(h.events.at(-1),null);
  }
});
test('old and implausibly future unseen rows do not announce', async () => {
  const h=harness(); await h.prime();
  for (const at of [start-1,start+90000]) { const item=row(String(at)); item.lastMessage.visibleAt=new Date(at).toISOString(); h.state.rows=[item]; await h.controller.refresh(); }
  assert.equal(h.events.filter(Boolean).length,0);
});
test('burst chooses newest only; no queue after dismissal', async () => {
  const h=harness(); await h.prime(); const newer=row('newer',{id:'t2'}); newer.lastMessage.visibleAt=new Date(start+1500).toISOString();
  h.state.rows=[row(),newer]; await h.controller.refresh(); assert.equal(h.events.at(-1).messageId,'newer');
  h.controller.dismiss(); await h.controller.refresh(); assert.equal(h.events.filter(Boolean).length,1);
});
test('hidden refresh does not read; suspend aborts late snapshot and resets baseline', async () => {
  const d=deferred(); let signal; const h=harness({load: s=>{signal=s;return d.promise;}});
  const pending=h.controller.refresh(); h.controller.suspend(); assert.equal(signal.aborted,true);
  d.resolve({threads:[row()],enabled:true}); await pending; assert.equal(h.events.filter(Boolean).length,0);
  const x=harness(); x.state.visible=false; await x.controller.refresh(); assert.equal(x.state.calls,0);
});
test('late relationship after account boundary, stop or active-thread change cannot display', async () => {
  for (const finish of [h=>h.boundary.reset(900003),h=>h.controller.stop(),h=>{h.state.active='t1';}]) {
    const d=deferred(); const h=harness({checkSender:()=>d.promise}); await h.prime(); h.state.rows=[row()];
    const pending=h.controller.refresh(); await settle(); finish(h); d.resolve(true); await pending; assert.equal(h.events.filter(Boolean).length,0);
  }
});
test('coalesced reads keep one active job and one owed reread', async () => {
  const ds=[deferred(),deferred()]; let calls=0;
  const h=harness({load:()=>ds[calls++].promise}); const first=h.controller.refresh();
  for(let i=0;i<10;i++) void h.controller.refresh(); assert.equal(calls,1);
  ds[0].resolve({threads:[],enabled:true}); await first; assert.equal(calls,2);
  ds[1].resolve({threads:[row()],enabled:true}); await settle(); assert.equal(calls,2);
});
test('malformed/failing read clears preview and recovered snapshot is a silent baseline', async () => {
  let fail=false; const h=harness({load:async()=>fail?{}:{threads:[row()],enabled:true}}); await h.prime();
  fail=true; await h.controller.refresh(); fail=false; await h.controller.refresh(); assert.equal(h.events.filter(Boolean).length,0);
});
test('visible owner cleanup cannot erase a newer owner; reset clears visibility', () => {
  nativeSessionBoundary.reset(900001); const a=activeMainConversation.claim('one'); const b=activeMainConversation.claim('two');
  a(); assert.equal(activeMainConversation.get(),'two'); b(); assert.equal(activeMainConversation.get(),null);
  activeMainConversation.claim('three'); nativeSessionBoundary.reset(null); assert.equal(activeMainConversation.get(),null);
});

test('a later sender restriction clears an already visible preview', async () => {
  const h=harness(); await h.prime(); h.state.rows=[row()]; await h.controller.refresh();
  h.state.allowed=false; await h.controller.refresh(); assert.equal(h.events.at(-1),null);
});

test('old expiry cannot dismiss a replacement notice', async () => {
 const h=harness(); await h.prime(); h.state.rows=[row()]; await h.controller.refresh(); const old=h.events.at(-1);
 h.state.rows=[row('m2')]; await h.controller.refresh(); h.controller.dismiss(old); assert.equal(h.events.at(-1).messageId,'m2');
});

// Owner, 7 Nov: messages that arrive together share one island.
const person = (thread, sender, name, at, unread = 1) => row(`m-${thread}`, { id: thread, unreadCount: unread,
  participantProfiles: [{ id: sender, name, pfp: `/p${sender}.png` }],
  lastMessage: { id: `m-${thread}`, senderId: sender, body: `from ${name}`, visibleAt: new Date(start + at).toISOString(), _moderation: { viewerVisibility: 'full' } } });
test('one island: one person shows their message, two or more read as one grouped island', async () => {
  const one = mainDmIslandView([mainDmNotice(person('t1', 7, 'Ana', 1000, 3), 900001)], 900001);
  assert.equal(one.multi, false); assert.equal(one.name, 'Ana'); assert.equal(one.preview, 'from Ana'); assert.equal(one.threadId, 't1');
  const two = mainDmIslandView([person('t1', 7, 'Ana', 1000, 2), person('t2', 8, 'Bo', 1500, 1)].map(x => mainDmNotice(x, 900001)), 900001);
  assert.equal(two.multi, true); assert.equal(two.name, 'Bo and Ana messaged'); assert.equal(two.preview, '3 new messages');
  assert.equal(two.threadId, null); assert.deepEqual(two.senders.map(x => x.name), ['Bo', 'Ana']); assert.equal(two.extra, 0);
  const five = mainDmIslandView([1, 2, 3, 4, 5].map(n => mainDmNotice(person(`t${n}`, n, `P${n}`, 1000 + n), 900001)), 900001);
  assert.equal(five.name, 'P5, P4 and others messaged'); assert.equal(five.preview, '5 new messages'); assert.equal(five.extra, 2);
  const h = harness(); await h.prime(); h.state.rows = [person('t1', 7, 'Ana', 1000)]; await h.controller.refresh();
  assert.equal(h.events.at(-1).name, 'Ana');
  h.state.rows = [person('t1', 7, 'Ana', 1000), person('t2', 8, 'Bo', 1500)]; await h.controller.refresh();
  assert.equal(h.events.filter(Boolean).length, 2); assert.equal(h.events.at(-1).name, 'Bo and Ana messaged');
  h.state.active = 't2'; h.controller.activeChanged(); assert.equal(h.events.at(-1).name, 'Ana');
  h.controller.dismiss(); await h.controller.refresh(); assert.equal(h.events.at(-1), null);
});
