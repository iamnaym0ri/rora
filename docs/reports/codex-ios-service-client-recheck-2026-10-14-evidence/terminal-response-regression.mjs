import test from 'node:test';
import assert from 'node:assert/strict';
import {createServiceNoticeStore} from '/Users/josh/Projects/rora-ios-service-error-c2/rora-frontend/src/api/serviceNoticeStore.js';
import {classifyServiceError} from '/Users/josh/Projects/rora-ios-service-error-c2/rora-frontend/src/api/serviceError.js';
for(const status of [403,422,429]) test(`newer owned HTTP ${status} retires stale service failure without clearing unrelated outage`,async()=>{
 const s=createServiceNoticeStore();
 s.registerRead('/feed',async()=>{
   const ticket=s.begin({path:'/feed'});
   s.fail(ticket,classifyServiceError({response:{status,data:{code:status===429?'rate_limited':'forbidden'}},config:{method:'get'}}));
 });
 const outage=classifyServiceError({response:{status:503,data:{code:'database_unavailable'}}});
 s.fail(s.begin({path:'/feed'}),outage);
 s.registerRead('/legal',async()=>{});
 s.fail(s.begin({path:'/legal'}),outage);
 await s.retry(async()=>{throw Error('Unexpected fallback');});
 assert.deepEqual(s.getSnapshot().failures.map(f=>f.ticket.path),['/legal']);
});
test('older outage cannot revive after a newer owned definitive denial',()=>{
 const s=createServiceNoticeStore();s.registerRead('/feed',async()=>{});
 const older=s.begin({path:'/feed'}),newer=s.begin({path:'/feed'});
 s.fail(newer,classifyServiceError({response:{status:403,data:{code:'forbidden'}}}));
 s.fail(older,classifyServiceError({response:{status:503,data:{code:'database_unavailable'}}}));
 assert.equal(s.getSnapshot().failures.length,0);
});
