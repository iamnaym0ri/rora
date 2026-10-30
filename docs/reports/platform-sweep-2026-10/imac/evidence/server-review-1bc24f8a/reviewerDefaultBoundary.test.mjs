// Default source PAGE=500; no simulated API row cap. All media are fixture keys/hashes, no bytes.
import {expect,test,vi} from 'vitest';
import fs from 'node:fs';
vi.mock('../shared/db.js',()=>({supabase:{}}));
vi.mock('../shared/logger.js',()=>({logger:{info(){},warn(){},error(){},debug(){}}}));
const {createMemoryTables}=await import('./helpers/memoryTables.mjs');
const {findIdenticalCopies,removeTakedownContent}=await import('../moderationArch/privilege/takedownCopyRemoval.js');
test('REPRO R3 default 500-row boundary: 100 posts with five identical-image references plus a last copy; deleting one earlier post hides the last copy and run completes',async()=>{
 const B='rora-media',H='a'.repeat(64),named=[{subjectType:'user_profile',subjectId:'10'}];
 const objects=Array.from({length:5},(_,i)=>({id:`o${i}`,bucket:B,object_key:`fixture/k${i}.jpg`,deleted_at:null}));
 const refs=objects.flatMap(o=>Array.from({length:100},(_,i)=>({bucket:B,object_key:o.object_key,source_table:'rora_posts',source_id:String(1000+i),active:true})));
 refs.push({bucket:B,object_key:objects[4].object_key,source_table:'rora_posts',source_id:'9999',active:true});
 const store=createMemoryTables({media_upload_stages:objects.map((o,i)=>({id:`s${i}`,object_id:o.id,bucket:B,object_key:o.object_key,sha256:H})),owned_media_objects:objects,media_storage_references:refs,moderation_subject_state:[],channel_hub_message_attachments:[]});
 let reads=0;
 const db={from(t){if(t==='media_storage_references'&&++reads===2)store.tables.media_storage_references=store.tables.media_storage_references.filter(r=>r.source_id!=='1000');return store.client.from(t);}};
 const found=await findIdenticalCopies(named,{db,objectsOf:async()=>({items:[]}),knownHashes:[H]});
 expect(reads).toBe(2);expect(found.copies).toHaveLength(100);expect(found.copies.map(c=>c.subjectId)).not.toContain('9999');expect(found.scanLimited).toBe(false);
 let planned=[];const removed=[];
 const out=await removeTakedownContent({reference:'TD-ABCDEFGH23',named,knownHashes:[H],findCopies:async()=>found,
 plan:async({items})=>{planned=items;return items.map(w=>({...w,state:w.kind==='named'?'removed':'outstanding'}));},
 removeSubject:async(s)=>{removed.push(s.subjectId);return {outcome:s.subjectId==='1000'?'not_found':'removed'};}});
 expect(out.record).toMatchObject({complete:true,scanLimited:false,imageHashes:1,copiesOutstanding:0,copiesRemaining:0,copiesTruncated:false});
 expect(removed).toHaveLength(100);expect(removed).not.toContain('9999');
 expect(store.tables.media_storage_references.some(r=>r.source_id==='9999')).toBe(true);
 const control=await findIdenticalCopies(named,{db:store.client,objectsOf:async()=>({items:[]}),knownHashes:[H]});expect(control.copies.map(c=>c.subjectId)).toContain('9999');
 fs.writeFileSync(new URL('./reviewer-default-boundary-run.json',import.meta.url),JSON.stringify({record:out.record,settle:out.settle,planned},null,2));
});
