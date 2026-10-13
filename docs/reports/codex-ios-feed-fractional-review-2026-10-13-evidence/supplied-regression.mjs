// Desired behavior, reproduces the physical Android R8 failure without a phone/API.
import assert from 'node:assert/strict';
import {createFriendsScrollRestore} from 'file:///Users/josh/Projects/rora-ios-feed1-c87a/rora-frontend/src/main/feed/friendsScrollRestore.js';
const saved=10.311111450195312;
const list={isConnected:true,clientHeight:208,clientWidth:349,scrollHeight:218,scrollTop:0};
const controller=createFriendsScrollRestore({scrollTop:saved,current:()=>true});
const restored=controller.restore(()=>list);
process.stdout.write(JSON.stringify({saved,integerRange:list.scrollHeight-list.clientHeight,restored,actual:list.scrollTop})+'\n');
assert.equal(list.scrollTop,saved,'A feasible fractional scroll position must not remain at zero because integer layout dimensions round down');
