import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeLinkOwner } from './nativeLinkOwner.js';
import { parseInternalDestination } from './urlPolicy.js';
import { dispatchProductDestination } from './linkDelivery.js';

const siteOrigin = 'https://rorasocial.com', linkOrigins = ['https://app.rorasocial.com'];
const tick = () => new Promise(resolve => setImmediate(resolve));
function harness(options = {}) {
  let serial = 0, now = 0;
  const owner = createNativeLinkOwner({ siteOrigin, linkOrigins, now: () => now, token: () => `tap-${++serial}`, ...options });
  return { owner, time: value => { now = value; } };
}
function ready(owner, extra = {}) {
  const p = owner.getSnapshot().pending;
  return owner.ready({ token: p.token, id: p.id, type: p.type, ...extra }, '30');
}
test('LINK-02 post query survives both validation passes, remains an opaque string, and invalid IDs fail closed', async () => {
  for (const path of ['/main/feed?post=42', '/profile/name?post=9223372036854775807', '/main/feed?sharedPost=81']) {
    const calls = [];
    const safe = parseInternalDestination(`${linkOrigins[0]}${path}`, siteOrigin, linkOrigins);
    assert.equal(safe, path);
    assert.equal(await dispatchProductDestination(safe, { siteOrigin, navigate: (path, options) => calls.push({path, options}), state: {nativeLinkToken:'tap'} }), true);
    assert.deepEqual(calls, [{path, options:{state:{nativeLinkToken:'tap'}}}]);
  }
  for (const path of ['/main/feed?post=0', '/main/feed?post=-1', '/main/feed?post=1e3', '/main/feed?post=1&post=2', '/main/feed?post=1&sharedPost=2', '/s/post/NaN', '/s/post/42/extra']) {
    assert.equal(parseInternalDestination(path, siteOrigin), null, path);
  }
});
test('event before delayed launch snapshot: one native listener, one launch read, no replay on bridge remount', async () => {
  const {owner, time} = harness(); let handler, resolveLaunch, listens = 0, launches = 0;
  const app = {addListener(name, cb) { assert.equal(name,'appUrlOpen'); handler=cb; listens++; return Promise.resolve({remove(){throw Error('document listener must remain');}}); }, getLaunchUrl() { launches++; return new Promise(resolve=>{resolveLaunch=resolve;}); }};
  owner.start(app); await tick();
  handler({url:`${siteOrigin}/s/post/42`});
  const first = owner.getSnapshot().pending; owner.bind(first.token,'30'); assert.equal(ready(owner), true);
  time(6000); resolveLaunch({url:`${siteOrigin}/s/post/42`}); await tick();
  assert.equal(owner.getSnapshot().pending, null);
  const unsubscribe = owner.subscribe(()=>{}); unsubscribe(); owner.subscribe(()=>{}); owner.start(app);
  assert.equal(listens,1); assert.equal(launches,1);
  assert.equal(owner.getSnapshot().bootstrapping,false);
  handler({url:`${siteOrigin}/s/post/42`}); assert.notEqual(owner.getSnapshot().pending.token,first.token, 'a later intentional tap works'); owner.close();
});
test('launch first and alias duplicate, then remount, keep one pending target until its exact content acknowledges', async () => {
  const {owner} = harness(); let handler;
  owner.start({addListener:(_name,cb)=>{handler=cb;return Promise.resolve({});}, getLaunchUrl:async()=>({url:`${siteOrigin}/s/verse-post/88`})}); await tick();
  const token = owner.getSnapshot().pending.token;
  handler({url:`${linkOrigins[0]}/s/verse-post/88`});
  owner.bind(token,'30');
  assert.equal(owner.getSnapshot().pending.token,token);
  assert.equal(ready(owner,{token:'old'}),false); assert.equal(ready(owner,{id:'89'}),false); assert.equal(ready(owner,{type:'post'}),false);
  assert.equal(owner.ready({token,id:'88',type:'verse-post'},'28'),false);
  assert.ok(owner.getSnapshot().pending,'pathname change has no authority to release');
  assert.equal(ready(owner),true); assert.equal(owner.getSnapshot().pending,null);
});
test('profile/read errors keep an explicit retry screen, retry invalidates stale completion, session change cannot release it', () => {
  const {owner} = harness(); owner.receive(`${siteOrigin}/s/profile/fixture`); owner.bind('tap-1','30');
  ready(owner,{error:'This profile could not be opened.'}); assert.match(owner.getSnapshot().pending.error,/profile/);
  owner.retry(); assert.equal(owner.getSnapshot().pending.token,'tap-2'); owner.bind('tap-2','30');
  assert.equal(ready(owner,{token:'tap-1'}),false);
  owner.sessionChanged('30','28'); assert.match(owner.getSnapshot().pending.error,/session changed/);
  assert.equal(ready(owner),false); owner.close();
});
test('unrestored auth does not consume the read deadline; a settled read times out safely', async () => {
  const {owner} = harness({timeoutMs:20}); owner.receive(`${siteOrigin}/main/feed?tab=joined&post=42`);
  assert.equal(owner.getSnapshot().pending.path,'/s/post/42');
  await new Promise(resolve=>setTimeout(resolve,25)); assert.equal(owner.getSnapshot().pending.error,null);
  owner.bind('tap-1','30'); await new Promise(resolve=>setTimeout(resolve,25));
  assert.match(owner.getSnapshot().pending.error,/taking too long/); owner.close();
});
test('browser escape and OAuth stay in their own delivery paths; no link can choose an untrusted origin', async () => {
  const {owner} = harness(); const token='a'.repeat(43);
  owner.receive(`${siteOrigin}/s/profile/fixture?rora_web=1`);
  assert.equal(owner.getSnapshot().pending,null);
  const delivery=owner.take(), calls=[];
  assert.equal(delivery.path,'/s/profile/fixture?rora_web=1');
  await dispatchProductDestination(delivery.path,{siteOrigin,navigate:()=>{throw Error('browser only');},openBrowser:url=>calls.push(url)});
  assert.deepEqual(calls,[`${siteOrigin}/s/profile/fixture?rora_web=1`]);
  owner.receive(`roratrial://oauth/return?attempt=${token}&state=${token}&code=${token}`);
  assert.equal(owner.take().kind,'oauth');
  owner.receive('https://evil.invalid/s/post/42'); owner.receive('https://u:p@rorasocial.com/s/post/42');
  assert.equal(owner.take(),undefined); assert.equal(owner.getSnapshot().pending,null);
});
