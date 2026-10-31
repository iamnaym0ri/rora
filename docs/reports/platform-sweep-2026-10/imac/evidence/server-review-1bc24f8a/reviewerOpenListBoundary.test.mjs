// Synthetic notices only. Passing REPRO documents a gap in the newly expanded open list.
import { expect, test, vi } from 'vitest';
vi.mock('../shared/db.js',()=>({supabase:{}}));
vi.mock('../shared/logger.js',()=>({logger:{info(){},warn(){},error(){},debug(){}}}));
const {createMemoryTables}=await import('./helpers/memoryTables.mjs');
const {listTakedownRequests}=await import('../roraArch/services/takedownRequestService.js');
test('REPRO R3 open list: closing the first page moves an unchanged open notice behind the next offset',async()=>{
 const refs=['TD-ABCDEFGH23','TD-ABCDEFGH24','TD-ABCDEFGH25'];
 const store=createMemoryTables({takedown_requests:refs.map(reference=>({reference,status:'received',due_at:'2026-11-01T12:00:00Z',received_at:'2026-10-30T12:00:00Z',content_locations:['fixture']}))},{maxRows:1});
 let reads=0;
 const db={from(t){if(t==='takedown_requests'&&++reads===2)store.tables.takedown_requests[0].status='invalid'; return store.client.from(t);}};
 const result=await listTakedownRequests({db});
 expect(result.truncated).toBe(false);
 expect(result.requests.map(r=>r.reference)).toEqual([refs[0],refs[2]]);
 expect(store.tables.takedown_requests[1].status).toBe('received');
 expect((await listTakedownRequests({db:store.client})).requests.map(r=>r.reference)).toContain(refs[1]);
});
