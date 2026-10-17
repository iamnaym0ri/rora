import test from 'node:test';
import assert from 'node:assert/strict';
import { sortVerseHubRows } from '../../src/main/utils/verseHubOrder.js';
import { changesVerseHub } from '../../src/api/verseHubInvalidation.js';
const row=(id,date,extra={})=>({verse_id:id,created_at:date,joinedAt:date,...extra});
const ids=rows=>rows.map(r=>r.verse_id);
test('C-10.1 default/favourites/alphabetical order overrides pins and activity',()=>{
  const rows=[row(1,'2020-01-01',{name:'Zebra'}),row(2,'2026-02-01',{name:'Bravo'}),row(3,'2026-03-01',{name:'Alpha'}),row(4,null,{name:'Default'}),row(5,null,{name:'Pinned'})];
  assert.deepEqual(ids(sortVerseHubRows(rows,{defaultVerseId:4,pinnedVerseIds:[5],favouriteVerseIds:[1,4]})),[4,1,3,2,5]);
  assert.deepEqual(ids(sortVerseHubRows(rows,{collection:'owned',defaultVerseId:4,pinnedVerseIds:[5],favouriteVerseIds:[1]})),[1,3,2,4,5]);
});
test('projected timestamps and false/null flags outrank stale preference order and caches',()=>{
  const rows=[row(1,'2026-01-01',{name:'Z',isFavourite:true,favouritedAt:'2020-01-01'}),row(2,'2020-01-01',{name:'A',isFavourite:true,favouritedAt:null}),row(3,null,{name:'B',isFavourite:false})];
  assert.deepEqual(ids(sortVerseHubRows(rows,{favouriteVerseIds:[1,2,3],favouriteOrder:['verse:2','verse:1'],favouriteVerseTimestamps:{'verse:2':'2019-01-01'}})),[1,2,3]);
});
test('numeric ID ties and predefined numeric preference precedence match server',()=>{
  const rows=[row(20,null,{name:'same',is_predefined:true,template_key:'a'}),row(3,null,{name:'Same'}),row(4,null,{name:'Other',is_predefined:true,template_key:'b'})];
  assert.deepEqual(ids(sortVerseHubRows(rows)),[4,3,20]);
  assert.deepEqual(ids(sortVerseHubRows(rows,{favouriteVerseIds:[20,4],favouriteVerses:['a'],favouriteVerseTimestamps:{'verse:20':'2025-01-01','predefined:a':'2020-01-01','verse:4':'2024-01-01'}})),[4,20,3]);
});
test('whole collection sorts before filtering and deduplicates exact IDs beyond a transport page',()=>{
  const rows=Array.from({length:1005},(_,i)=>row(i+1,null,{name:'Duplicate'}));
  assert.deepEqual(ids(sortVerseHubRows([...rows,rows[0]],{favouriteVerseIds:[1005]})).slice(0,3),[1005,1,2]);
  assert.equal(sortVerseHubRows([...rows,rows[0]]).length,1005);
  assert.equal(sortVerseHubRows(rows)[0].verse_id,1);
});
test('all creation/lifecycle writes invalidate, failed calls and unrelated mutations do not publish',()=>{
  for(const url of ['/verses/create','/verses/generate','/rora/main/inbox/action','/rora/main/cockpit/deactivate','/rora/main/cockpit/reactivate','/rora/main/verses/join','/rora/main/verses/leave','/verses/1/archive','/verses/1/restore','/rora/main/verses/1/transfer','/rora/main/verses/ownership-transfers','/verses/join/fixture']) assert.equal(changesVerseHub({method:'post',url}),true,url);
  for(const url of ['/verses/mine','/verses/1/channels/2','/rora/main/verses/favourite']) assert.equal(changesVerseHub({method:'post',url}),false,url);
  assert.equal(changesVerseHub({method:'get',url:'/verses/create'}),false);
});
test('predefined instance preferences work by ID without treating every predefined Verse as pinned; search uses the same result',()=>{
 const rows=[row(1,'2020-01-01',{isPredefined:true,verseType:'aesthetics',title:'Old favourite'}),row(2,'2026-01-01',{title:'New ordinary'})];
 assert.deepEqual(ids(sortVerseHubRows(rows,{favouriteVerseIds:[1]})),[1,2]);
 assert.deepEqual(ids(sortVerseHubRows(rows,{defaultVerseId:1})),[1,2]);
 assert.deepEqual(ids(sortVerseHubRows(rows,{query:'ordinary',favouriteVerseIds:[1]})),[2]);
});
