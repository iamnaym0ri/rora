import { expect, it, vi } from 'vitest';
const f=vi.hoisted(()=>({calls:[],rows:[]}));
vi.mock('../shared/logger.js',()=>({logger:{warn:vi.fn()}}));
vi.mock('../roraArch/models/socialModel.js',()=>({}));
vi.mock('../shared/db.js',()=>({supabase:{from(table){
 const q={select:()=>q,eq:(key,value)=>{f.calls.push([table,key,value]);return q;},is:()=>q,order:()=>q,
 range:async(start,end)=>({data:f.rows.slice(start,end+1),error:null})};return q;
}}}));
import { getJoinedMemberships, getOwnedActiveVerseIds, getJoinedVerseSubaccounts } from '../roraArch/models/verseHubModel.js';
it('fetches every user-scoped transport page and retains current joins while excluding archived/deactivated rows',async()=>{
 f.rows=Array.from({length:1007},(_,i)=>({verse_id:i+1,user_id:42,subaccount_id:i+1,joined_at:'2026-09-12',subaccount:{id:i+1,versetype:'aesthetic_club'},verse:{status:'active'}}));
 f.rows[0].verse.status='archived';f.rows[1].subaccount.deactivated_at='2026-09-01';
 const rows=await getJoinedMemberships(42);expect(rows).toHaveLength(1005);expect(rows.at(-1).verseId).toBe(1007);expect(rows.at(-1).joinedAt).toBe('2026-09-12');
 expect(f.calls).toContainEqual(['verse_memberships','user_id',42]);expect(f.calls).toContainEqual(['verse_memberships','status','active']);
 f.rows=Array.from({length:1007},(_,i)=>({verse_id:i+1,id:i+1,user_id:42}));
 expect(await getOwnedActiveVerseIds(42)).toHaveLength(1007);expect(await getJoinedVerseSubaccounts(42)).toHaveLength(1007);
 expect(f.calls).toContainEqual(['verses','owner_user_id',42]);
});
