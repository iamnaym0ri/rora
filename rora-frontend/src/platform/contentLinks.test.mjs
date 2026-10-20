import test from 'node:test';
import assert from 'node:assert/strict';
import { contentSharePath, contentHandoffUrl, parseContentHandoff, contentDestination } from './contentLinks.js';
import { parseInternalDestination, parseOAuthReturn } from './urlPolicy.js';
import { createNativeLinkOwner } from './nativeLinkOwner.js';
import { sharedPostReadPath, validateSharedPostRead } from '../main/messages/lib/sharedPostRead.js';
import { atScrollBoundary } from '../main/mobile/containScroll.js';
import { performExternalShare } from './sharePolicy.js';
const siteOrigin = 'https://rorasocial.com';
test('all four content types dispatch cold/warm separately from OAuth and acknowledge exact account/target', () => {
  for (const path of ['/s/verse/19','/s/verse-post/21','/s/post/22','/s/profile/friend']) {
    const url = contentHandoffUrl(path);
    assert.equal(parseContentHandoff(url),path);
    assert.equal(parseOAuthReturn(url),null);
    assert.equal(parseInternalDestination(url,siteOrigin),path);
    const owner = createNativeLinkOwner({siteOrigin,token:()=>path});
    owner.receive(url,'launch'); const pending = owner.getSnapshot().pending;
    owner.bind(pending.token,'30');
    assert.equal(owner.ready({...pending},'31'),false);
    assert.equal(owner.ready({...pending},'30'),true);
    owner.close();
  }
  assert.equal(contentSharePath('/s/verse/19/decorative-slug'),'/s/verse/19');
});
test('malformed handoffs never enter product routing or OAuth', () => {
  for (const url of ['roratrial://oauth/return','roratrial://link/s/post/0','roratrial://link/s/post/1?next=/evil',
    'roratrial://link/s/post/1#x','roratrial://link:80/s/post/1','roratrial://x@link/s/post/1','roratrial://link/s/post/1/slug',
    'roratrial://link/s/verse/1/slug','roratrial://link/s/profile/%2fadmin','roratrial://link/s/profile/%00',
    'roratrial://link/s/profile/..','roratrial://link/s/post/99999999999999999999','roratrial://link/s/profile/'+ 'a'.repeat(193)]) {
    assert.equal(parseContentHandoff(url),null,url);
    assert.equal(parseInternalDestination(url,siteOrigin),null,url);
  }
});
test('authenticated destinations use published routes; no signed-out profile mode or guessed Verse slug', () => {
  assert.equal(contentDestination('verse-post','1'),'/main/feed?sharedPost=1');
  assert.equal(contentDestination('post','1',{creator:{username:'friend'}}),'/profile/friend?post=1');
  assert.equal(contentDestination('profile','friend'),'/profile/friend');
  assert.equal(contentDestination('verse','1',{destination:{inAppPath:'/main/fixture/preview'}}),'/main/fixture/preview');
  assert.equal(contentDestination('verse','1',{destination:{inAppPath:'https://evil.test'}}),null);
});
test('DM-bound reads never fall back to a by-ID route when message binding is malformed', () => {
  assert.equal(sharedPostReadPath({threadId:3,messageId:4,contentId:5}),'/rora/main/messages/threads/3/messages/4/shared-post');
  assert.throws(()=>sharedPostReadPath({threadId:3,contentId:5}));
  assert.throws(()=>sharedPostReadPath({threadId:'../3',messageId:4,contentId:5}));
  assert.throws(()=>validateSharedPostRead({access:'member',packet:{content:{contentId:6}}},5));
  assert.equal(validateSharedPostRead({access:'joinable',canSelfJoin:false,packet:{content:{contentId:5}}},5).canSelfJoin,false);
});
test('inner scroll only cancels native movement at an edge, not within its scroll range', () => {
  assert.equal(atScrollBoundary(-10,0,500,300),true);
  assert.equal(atScrollBoundary(10,200,500,300),true);
  assert.equal(atScrollBoundary(10,0,500,300),false);
  assert.equal(atScrollBoundary(-10,200,500,300),false);
});
test('iOS X retains prefilled web composer and copies before handoff; completion is not delivery', async () => {
  const calls=[];
  const result=await performExternalShare('x',`${siteOrigin}/s/post/1`,{platform:'ios',native:{copyLink:async()=>calls.push('copy'),openApp:async()=>{calls.push('composer');return {destination:'web',completed:true};},share:async()=>calls.push('sheet')},copied:()=>calls.push('toast'),paint:async()=>calls.push('paint')});
  assert.deepEqual(calls,['copy','toast','paint','composer']); assert.equal(result.completed,true); assert.equal(result.sent,undefined);
});
