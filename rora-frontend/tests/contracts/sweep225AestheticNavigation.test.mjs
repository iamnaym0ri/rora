import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sealAestheticBack } from '../../src/verses/aestheticPhone/aestheticBackBoundary.js';
import { sourceFunction, stateStore } from './cpSourceHarness.mjs';
import { canonicalAestheticPostId, resolveAestheticFeedItems } from '../../src/verses/aestheticPhone/curatedPosts.js';

function boundary() {
  const listeners = new Map(), pushes = [];
  const win = { location: { href:'https://app.rorasocial.com/verse/aesthetics/feed',pathname:'/verse/aesthetics/feed' },
    history:{state:{idx:3,usr:{draft:'keep'}},pushState(state,title,url){pushes.push({state,url});}},
    addEventListener(name,fn,capture){assert.equal(capture,true);listeners.set(name,fn);},removeEventListener(name){listeners.delete(name);} };
  let exit = false;
  const release = sealAestheticBack(win,{basePath:'/verse/aesthetics',allowExit:()=>exit});
  return {win,pushes,release,listeners,exit:()=>{exit=true;},pop(path){win.location.pathname=path;win.location.href='https://app.rorasocial.com'+path;let stopped=false;listeners.get('popstate')({stopImmediatePropagation(){stopped=true;}});return stopped;}};
}
test('Aesthetic boundary restores exact router state on Back to Main, repeatedly',()=>{
  const b=boundary();for(let n=0;n<3;n++)assert.equal(b.pop('/main/feed'),true);
  assert.equal(b.pushes.length,3);assert.deepEqual(b.pushes[0].state,{idx:3,usr:{draft:'keep'}});
  assert.equal(b.pushes[0].url,'https://app.rorasocial.com/verse/aesthetics/feed');b.release();assert.equal(b.listeners.size,0);
});
test('internal post/profile routes pass; sibling Verse and prefix spoof do not',()=>{
  const b=boundary();assert.equal(b.pop('/verse/aesthetics/profile'),false);assert.equal(b.pop('/verse/aesthetics/feed/item'),false);
  assert.equal(b.pop('/verse/aesthetics-other/feed'),true);assert.equal(b.pushes.at(-1).url,'https://app.rorasocial.com/verse/aesthetics/feed/item');
});
test('explicit Exit alone may cross the boundary',()=>{const b=boundary();b.exit();assert.equal(b.pop('/main/verses'),false);assert.equal(b.pushes.length,0);});

function feedHarness(status, hold=false){
  let resolve;
  const store=stateStore({items:[{id:71}],error:'',loading:false,loadingMore:false,hasMore:true});
  const controller={current:null},scope={current:'scope-a'};
  const bindings={verseId:81,verseType:'aesthetics',activeAestheticId:null,verseSettings:{},hiddenIds:[],feedSeed:null,
    requestControllerRef:controller,requestSequenceRef:{current:0},requestKey:'scope-a',requestScopeRef:scope,cursorRef:{current:null},
    axios:{get:async()=>hold?new Promise(r=>{resolve=r;}):Promise.reject({response:{status}})},
    buildSeedParams:()=>({}),normalizeItem:x=>x,canonicalAestheticPostId,resolveAestheticFeedItems,
    ...Object.fromEntries(['items','error','loading','loadingMore','hasMore'].map(key=>['set'+key[0].toUpperCase()+key.slice(1),store.set(key)]))};
  return {state:store.state,scope,controller,release:()=>resolve({data:{items:[{id:99}]}}),load:sourceFunction('verses/aestheticPhone/AestheticPhoneFeed.jsx','fetchPage',bindings)};
}
for(const status of [401,403,404])test(`feed ${status} refresh removes previous rows`,async()=>{const h=feedHarness(status);await h.load({reset:true});assert.deepEqual(h.state.items,[]);});
for(const status of [500,503,undefined])test(`feed transient ${status} retains last-known rows`,async()=>{const h=feedHarness(status);await h.load({reset:true});assert.deepEqual(h.state.items,[{id:71}]);assert.ok(h.state.error);});
test('feed response from departed render scope cannot replace rows',async()=>{const h=feedHarness(0,true);const work=h.load({reset:true});h.scope.current='scope-b';h.release();await work;assert.deepEqual(h.state.items,[{id:71}]);});
test('feed aborted response cannot replace rows',async()=>{const h=feedHarness(0,true);const work=h.load({reset:true});h.controller.current.abort();h.release();await work;assert.deepEqual(h.state.items,[{id:71}]);});
