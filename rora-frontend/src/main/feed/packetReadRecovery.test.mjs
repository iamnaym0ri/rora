import test from 'node:test';
import assert from 'node:assert/strict';
import {createPacketActionVersions,preserveNewerPacketActions} from './packetReconciliation.js';
const packet=(saved,liked,count)=>({packetId:'p',meta:{isSaved:saved},payload:{text:'old',actions:[{key:'save',active:saved},{key:'like',active:liked}],stats:{likeCount:liked?4:3,commentCount:count}}});
test('service retry read preserves a save acknowledgment without masking fresh likes/comments',()=>{
 const v=createPacketActionVersions(),snapshot=v.snapshot(),fresh=packet(false,true,5),current=packet(true,false,3);
 v.advance(current,'save');const merged=preserveNewerPacketActions(fresh,current,v,snapshot);
 assert.equal(merged.meta.isSaved,true);assert.equal(merged.payload.actions.find(x=>x.key==='like').active,true);assert.equal(merged.payload.stats.commentCount,5);
});
test('concurrent like/save/comments updates and uncertainty survive an older view read',()=>{
 const v=createPacketActionVersions(),snapshot=v.snapshot(),fresh=packet(false,false,0),current=packet(true,true,7);current.meta.likeUncertain=true;
 for(const action of ['like','save','comments'])v.advance(current,action);
 const merged=preserveNewerPacketActions(fresh,current,v,snapshot);
 assert.equal(merged.meta.isSaved,true);assert.equal(merged.meta.likeUncertain,true);assert.equal(merged.payload.stats.likeCount,4);assert.equal(merged.payload.stats.commentCount,7);
});
test('fresh read without overlapping action can replace old projection',()=>{
 const v=createPacketActionVersions(),snapshot=v.snapshot(),fresh=packet(false,false,2),current=packet(true,true,7);
 assert.equal(preserveNewerPacketActions(fresh,current,v,snapshot),fresh);
});
