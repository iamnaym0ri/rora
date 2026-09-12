import test from 'node:test';
import assert from 'node:assert/strict';
import { sortVerseHubRows } from '../../src/main/utils/verseHubOrder.js';
import { changesVerseHub } from '../../src/api/verseHubInvalidation.js';
const row=(id,date,extra={})=>({verse_id:id,created_at:date,joinedAt:date,...extra});
const ids=rows=>rows.map(r=>r.verse_id);
test('default and explicit pins retain order, favourite precedes newer ordinary rows',()=>{
  const rows=[row(1,'2020-01-01'),row(2,'2026-02-01'),row(3,'2026-03-01'),row(4,null),row(5,null)];
  assert.deepEqual(ids(sortVerseHubRows(rows,{defaultVerseId:4,pinnedVerseIds:[5],favouriteVerseIds:[1,4]})),[4,5,1,3,2]);
});
test('favourites use creation recency; legacy service-managed favourite order is not a manual override',()=>{
  const rows=[row(1,'2020-01-01'),row(2,'2026-01-01')];
  assert.deepEqual(ids(sortVerseHubRows(rows,{favouriteVerseIds:[1,2],favouriteOrder:['verse:1','verse:2']})),[2,1]);
});
test('joined order uses membership join time, ignores update/persona creation time',()=>{
  const rows=[row(1,'2020-01-01',{joinedAt:'2026-02-01'}),row(2,'2026-01-01')];
  assert.deepEqual(ids(sortVerseHubRows(rows,{recency:'joined'})),[1,2]);
});
test('missing/invalid dates sort last and ties use IDs; predefined is not synonymous with pinned',()=>{
  const rows=[row(9,null,{is_predefined:true,template_key:'z'}),row(4,null),row(3,'bad'),row(2,'2026-01-01'),row(1,'2026-01-01')];
  assert.deepEqual(ids(sortVerseHubRows(rows)),[1,2,3,4,9]);
});
test('whole logical result retains an old favourite beyond a transport page without duplicates',()=>{
  const rows=Array.from({length:1005},(_,i)=>row(i+1,new Date(2026,0,1,i).toISOString()));
  assert.deepEqual(ids(sortVerseHubRows([...rows,rows[0]],{favouriteVerseIds:[1]})).slice(0,3),[1,1005,1004]);
  assert.equal(sortVerseHubRows([...rows,rows[0]]).length,1005);
  assert.equal(sortVerseHubRows(rows)[0].verse_id,1005);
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
